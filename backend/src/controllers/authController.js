const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');
const env = require('../config/env');
const { sendResponse } = require('../utils/response');
const { getRoleConfig, isValidRole } = require('../utils/roleConfig');
const {
  hasValidationErrors,
  validateLoginPayload,
  validateChangePasswordPayload,
} = require('../utils/validation');

function logAuthDebug(message, details = {}) {
  if (env.NODE_ENV === 'production') {
    return;
  }

  console.log(`[Auth][Login] ${message}`, details);
}

function getSaltRounds() {
  const parsed = Number(env.BCRYPT_SALT_ROUNDS);
  if (Number.isInteger(parsed) && parsed > 3) {
    return parsed;
  }

  return 10;
}

function normalizeBcryptHash(hashValue) {
  if (!hashValue) {
    return '';
  }

  return String(hashValue)
    .trim()
    .replace(/^\$2y\$/, '$2b$')
    .replace(/^\$2x\$/, '$2b$');
}

function buildTokenPayload(userRow, role, roleConfig) {
  const payload = {
    userId: userRow[roleConfig.idColumn],
    role,
    name: userRow.name,
    email: userRow.email,
  };

  if (roleConfig.departmentColumn) {
    payload.departmentId = userRow[roleConfig.departmentColumn];
  }

  return payload;
}

async function fetchUserForLogin(role, email) {
  const roleConfig = getRoleConfig(role);

  if (!roleConfig) {
    return null;
  }

  const query = `
    SELECT *
    FROM ${roleConfig.tableName}
    WHERE LOWER(TRIM(email)) = LOWER(TRIM(?))
    LIMIT 1
  `;

  const [rows] = await pool.query(query, [email]);
  return rows[0] || null;
}

async function login(req, res, next) {
  try {
    const rawPayload = {
      email: req.body.email,
      password: req.body.password,
      role: req.body.role,
    };

    const payload = {
      email: typeof rawPayload.email === 'string' ? rawPayload.email.trim().toLowerCase() : rawPayload.email,
      password: rawPayload.password,
      role: typeof rawPayload.role === 'string' ? rawPayload.role.trim().toLowerCase() : rawPayload.role,
    };

    logAuthDebug('Incoming request payload', {
      email: payload.email,
      role: payload.role,
      passwordProvided: Boolean(payload.password),
    });

    const validationErrors = validateLoginPayload(payload);
    if (hasValidationErrors(validationErrors)) {
      logAuthDebug('Validation failed', { errors: validationErrors });
      return sendResponse(res, {
        success: false,
        data: { errors: validationErrors },
        message: 'Validation failed.',
        statusCode: 422,
      });
    }

    if (!isValidRole(payload.role)) {
      logAuthDebug('Invalid role value received', {
        rawRole: rawPayload.role,
        normalizedRole: payload.role,
      });
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Invalid role provided.',
        statusCode: 401,
      });
    }

    logAuthDebug('Role/table selection', {
      role: payload.role,
      roleConfig: getRoleConfig(payload.role),
    });

    const user = await fetchUserForLogin(payload.role, payload.email);

    logAuthDebug('Fetched user row', {
      found: Boolean(user),
      id:
        user?.student_id ||
        user?.faculty_id ||
        user?.admin_id ||
        null,
      email: user?.email || null,
      isActive: user?.is_active,
      hasPasswordHash: Boolean(user?.password_hash),
      passwordHashMeta: user?.password_hash
        ? {
            length: user.password_hash.length,
            startsWith: user.password_hash.slice(0, 4),
          }
        : null,
    });

    if (!user || !user.password_hash) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: "That email and password combination doesn't match any account.",
        statusCode: 401,
      });
    }

    if (!user.is_active) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'This account is inactive.',
        statusCode: 401,
      });
    }

    const normalizedHash = normalizeBcryptHash(user.password_hash);

    logAuthDebug('Password hash normalization', {
      originalPrefix: String(user.password_hash || '').slice(0, 4),
      normalizedPrefix: normalizedHash.slice(0, 4),
      normalizedLength: normalizedHash.length,
    });
    
      console.log("USER FROM DB:", user);
      console.log("HASH FROM DB:", user.password_hash);
      console.log("PASSWORD ENTERED:", payload.password);

    const isPasswordValid = await bcrypt.compare(String(payload.password), normalizedHash);

    logAuthDebug('bcrypt.compare result', {
      role: payload.role,
      email: payload.email,
      isPasswordValid,
    });

    if (!isPasswordValid) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: "That email and password combination doesn't match any account.",
        statusCode: 401,
      });
    }

    const roleConfig = getRoleConfig(payload.role);
    const tokenPayload = buildTokenPayload(user, payload.role, roleConfig);
    const token = jwt.sign(tokenPayload, env.JWT_SECRET, {
      expiresIn: env.JWT_EXPIRES_IN,
    });

    return sendResponse(res, {
      success: true,
      data: {
        token,
        user: {
          id: tokenPayload.userId,
          role: tokenPayload.role,
          name: tokenPayload.name,
          email: tokenPayload.email,
          departmentId: tokenPayload.departmentId || null,
        },
      },
      message: 'Login successful.',
      statusCode: 200,
    });
  } catch (error) {
    return next(error);
  }
}

function logout(req, res) {
  return sendResponse(res, {
    success: true,
    data: null,
    message: 'Logout successful. Remove token on the client side.',
    statusCode: 200,
  });
}

async function me(req, res, next) {
  try {
    const { role, userId } = req.user;
    const roleConfig = getRoleConfig(role);

    if (!roleConfig) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Invalid authenticated role.',
        statusCode: 401,
      });
    }

    let query;

    if (role === 'student') {
      query = `
        SELECT
          s.student_id,
          s.roll_number,
          s.name,
          s.email,
          s.phone,
          s.department_id,
          d.dept_name,
          s.is_active
        FROM students s
        INNER JOIN departments d ON d.department_id = s.department_id
        WHERE s.student_id = ?
        LIMIT 1
      `;
    } else if (role === 'faculty') {
      query = `
        SELECT
          f.faculty_id,
          f.name,
          f.email,
          f.department_id,
          d.dept_name,
          f.is_active
        FROM faculty f
        INNER JOIN departments d ON d.department_id = f.department_id
        WHERE f.faculty_id = ?
        LIMIT 1
      `;
    } else {
      query = `
        SELECT
          a.admin_id,
          a.name,
          a.email,
          a.is_active
        FROM admins a
        WHERE a.admin_id = ?
        LIMIT 1
      `;
    }

    const [rows] = await pool.query(query, [userId]);

    if (!rows.length) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Authenticated user was not found.',
        statusCode: 404,
      });
    }

    const user = rows[0];

    return sendResponse(res, {
      success: true,
      data: {
        id: user[roleConfig.idColumn],
        role,
        name: user.name,
        email: user.email,
        departmentId: roleConfig.departmentColumn ? user.department_id : null,
        departmentName: roleConfig.departmentColumn ? user.dept_name : null,
        rollNumber: role === 'student' ? user.roll_number : null,
        phone: role === 'student' ? user.phone : null,
        isActive: Boolean(user.is_active),
      },
      message: 'Authenticated user profile fetched successfully.',
      statusCode: 200,
    });
  } catch (error) {
    return next(error);
  }
}

async function changePassword(req, res, next) {
  try {
    const payload = {
      currentPassword: req.body.currentPassword,
      newPassword: req.body.newPassword,
    };

    const validationErrors = validateChangePasswordPayload(payload);
    if (hasValidationErrors(validationErrors)) {
      return sendResponse(res, {
        success: false,
        data: { errors: validationErrors },
        message: 'Validation failed.',
        statusCode: 422,
      });
    }

    const { role, userId } = req.user;
    const roleConfig = getRoleConfig(role);

    if (!roleConfig) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Invalid authenticated role.',
        statusCode: 401,
      });
    }

    const fetchQuery = `
      SELECT ${roleConfig.idColumn}, password_hash, is_active
      FROM ${roleConfig.tableName}
      WHERE ${roleConfig.idColumn} = ?
      LIMIT 1
    `;

    const [rows] = await pool.query(fetchQuery, [userId]);

    if (!rows.length) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'User not found.',
        statusCode: 404,
      });
    }

    const user = rows[0];

    if (!user.is_active) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'This account is inactive.',
        statusCode: 403,
      });
    }

    const normalizedCurrentHash = normalizeBcryptHash(user.password_hash);

    const isCurrentPasswordValid = await bcrypt.compare(
      String(payload.currentPassword),
      normalizedCurrentHash
    );

    if (!isCurrentPasswordValid) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Current password is incorrect.',
        statusCode: 401,
      });
    }

    const newPasswordHash = await bcrypt.hash(payload.newPassword, getSaltRounds());

    const updateQuery = `
      UPDATE ${roleConfig.tableName}
      SET password_hash = ?
      WHERE ${roleConfig.idColumn} = ?
    `;

    await pool.query(updateQuery, [newPasswordHash, userId]);

    return sendResponse(res, {
      success: true,
      data: null,
      message: 'Password changed successfully.',
      statusCode: 200,
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  login,
  logout,
  me,
  changePassword,
};
