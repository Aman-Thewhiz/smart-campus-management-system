const bcrypt = require('bcrypt');
const pool = require('../config/db');
const env = require('../config/env');
const { sendResponse } = require('../utils/response');
const {
  hasValidationErrors,
  toInteger,
  parseFacultyPayload,
  validateFacultyCreatePayload,
  validateFacultyUpdatePayload,
} = require('../utils/validation');

function getSaltRounds() {
  const parsed = Number(env.BCRYPT_SALT_ROUNDS);
  if (Number.isInteger(parsed) && parsed > 3) {
    return parsed;
  }

  return 10;
}

function parsePagination(query) {
  const rawPage = toInteger(query.page);
  const rawLimit = toInteger(query.limit);

  const page = rawPage && rawPage > 0 ? rawPage : 1;
  const limit = rawLimit && rawLimit > 0 ? Math.min(rawLimit, 100) : 10;

  return {
    page,
    limit,
    offset: (page - 1) * limit,
  };
}

async function departmentExists(departmentId) {
  const [rows] = await pool.query(
    'SELECT department_id FROM departments WHERE department_id = ? LIMIT 1',
    [departmentId]
  );

  return rows.length > 0;
}

async function getFaculty(req, res, next) {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const search = req.query.search ? String(req.query.search).trim() : '';
    const departmentId = toInteger(req.query.departmentId);

    const whereClauses = ['1 = 1'];
    const whereParams = [];

    if (departmentId !== undefined && !Number.isNaN(departmentId) && departmentId > 0) {
      whereClauses.push('f.department_id = ?');
      whereParams.push(departmentId);
    }

    if (search) {
      whereClauses.push('(f.name LIKE ? OR f.email LIKE ?)');
      whereParams.push(`%${search}%`, `%${search}%`);
    }

    const whereSql = `WHERE ${whereClauses.join(' AND ')}`;

    const countQuery = `
      SELECT COUNT(*) AS total
      FROM faculty f
      ${whereSql}
    `;

    const listQuery = `
      SELECT
        f.faculty_id,
        f.name,
        f.email,
        f.department_id,
        f.is_active,
        d.dept_name,
        COUNT(c.course_id) AS assigned_course_count
      FROM faculty f
      INNER JOIN departments d ON d.department_id = f.department_id
      LEFT JOIN courses c ON c.faculty_id = f.faculty_id
      ${whereSql}
      GROUP BY f.faculty_id
      ORDER BY f.faculty_id DESC
      LIMIT ? OFFSET ?
    `;

    const [countRows] = await pool.query(countQuery, whereParams);
    const [rows] = await pool.query(listQuery, [...whereParams, limit, offset]);

    return sendResponse(res, {
      success: true,
      data: {
        items: rows.map((row) => ({
          id: row.faculty_id,
          name: row.name,
          email: row.email,
          departmentId: row.department_id,
          departmentName: row.dept_name,
          assignedCourseCount: Number(row.assigned_course_count || 0),
          isActive: Boolean(row.is_active),
        })),
        pagination: {
          page,
          limit,
          total: countRows[0].total,
          totalPages: Math.ceil(countRows[0].total / limit),
        },
      },
      message: 'Faculty records fetched successfully.',
      statusCode: 200,
    });
  } catch (error) {
    return next(error);
  }
}

async function getFacultyById(req, res, next) {
  try {
    const facultyId = toInteger(req.params.id);

    if (Number.isNaN(facultyId) || facultyId < 1) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Faculty ID must be a positive integer.',
        statusCode: 400,
      });
    }

    if (req.user.role === 'faculty' && req.user.userId !== facultyId) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'You can only access your own faculty profile.',
        statusCode: 403,
      });
    }

    const [profileRows] = await pool.query(
      `
      SELECT
        f.faculty_id,
        f.name,
        f.email,
        f.department_id,
        f.is_active,
        f.created_at,
        f.updated_at,
        d.dept_name
      FROM faculty f
      INNER JOIN departments d ON d.department_id = f.department_id
      WHERE f.faculty_id = ?
      LIMIT 1
      `,
      [facultyId]
    );

    if (!profileRows.length) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Faculty member not found.',
        statusCode: 404,
      });
    }

    const [courseRows] = await pool.query(
      `
      SELECT
        course_id,
        course_name,
        department_id,
        credits,
        schedule_info
      FROM courses
      WHERE faculty_id = ?
      ORDER BY course_id DESC
      `,
      [facultyId]
    );

    const profile = profileRows[0];

    return sendResponse(res, {
      success: true,
      data: {
        id: profile.faculty_id,
        name: profile.name,
        email: profile.email,
        departmentId: profile.department_id,
        departmentName: profile.dept_name,
        isActive: Boolean(profile.is_active),
        assignedCourses: courseRows.map((course) => ({
          id: course.course_id,
          courseName: course.course_name,
          departmentId: course.department_id,
          credits: course.credits,
          scheduleInfo: course.schedule_info,
        })),
        createdAt: profile.created_at,
        updatedAt: profile.updated_at,
      },
      message: 'Faculty profile fetched successfully.',
      statusCode: 200,
    });
  } catch (error) {
    return next(error);
  }
}

async function createFaculty(req, res, next) {
  try {
    const payload = parseFacultyPayload(req.body);
    const validationErrors = validateFacultyCreatePayload(payload);

    if (hasValidationErrors(validationErrors)) {
      return sendResponse(res, {
        success: false,
        data: { errors: validationErrors },
        message: 'Validation failed.',
        statusCode: 422,
      });
    }

    const departmentId = toInteger(payload.departmentId);

    if (!(await departmentExists(departmentId))) {
      return sendResponse(res, {
        success: false,
        data: { errors: { departmentId: 'Department does not exist.' } },
        message: 'Validation failed.',
        statusCode: 422,
      });
    }

    const derivedDefaultPassword = `${String(payload.email).split('@')[0]}@123`;
    const defaultPassword = env.FACULTY_DEFAULT_PASSWORD || derivedDefaultPassword;
    const passwordHash = await bcrypt.hash(defaultPassword, getSaltRounds());

    const [insertResult] = await pool.query(
      `
      INSERT INTO faculty (
        name,
        email,
        department_id,
        password_hash,
        is_active
      )
      VALUES (?, ?, ?, ?, 1)
      `,
      [String(payload.name).trim(), String(payload.email).trim(), departmentId, passwordHash]
    );

    const [createdRows] = await pool.query(
      `
      SELECT
        f.faculty_id,
        f.name,
        f.email,
        f.department_id,
        f.is_active,
        d.dept_name
      FROM faculty f
      INNER JOIN departments d ON d.department_id = f.department_id
      WHERE f.faculty_id = ?
      LIMIT 1
      `,
      [insertResult.insertId]
    );

    const created = createdRows[0];

    return sendResponse(res, {
      success: true,
      data: {
        id: created.faculty_id,
        name: created.name,
        email: created.email,
        departmentId: created.department_id,
        departmentName: created.dept_name,
        isActive: Boolean(created.is_active),
        initialPassword: defaultPassword,
      },
      message: 'Faculty member created successfully.',
      statusCode: 201,
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'A faculty member with this email already exists.',
        statusCode: 409,
      });
    }

    return next(error);
  }
}

async function updateFaculty(req, res, next) {
  try {
    const facultyId = toInteger(req.params.id);

    if (Number.isNaN(facultyId) || facultyId < 1) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Faculty ID must be a positive integer.',
        statusCode: 400,
      });
    }

    const payload = parseFacultyPayload(req.body);
    const validationErrors = validateFacultyUpdatePayload(payload, req.body);

    if (hasValidationErrors(validationErrors)) {
      return sendResponse(res, {
        success: false,
        data: { errors: validationErrors },
        message: 'Validation failed.',
        statusCode: 422,
      });
    }

    const [existingRows] = await pool.query(
      'SELECT faculty_id FROM faculty WHERE faculty_id = ? LIMIT 1',
      [facultyId]
    );

    if (!existingRows.length) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Faculty member not found.',
        statusCode: 404,
      });
    }

    if (payload.departmentId !== undefined) {
      const departmentId = toInteger(payload.departmentId);

      if (!(await departmentExists(departmentId))) {
        return sendResponse(res, {
          success: false,
          data: { errors: { departmentId: 'Department does not exist.' } },
          message: 'Validation failed.',
          statusCode: 422,
        });
      }
    }

    const updates = [];
    const params = [];

    if (payload.name !== undefined) {
      updates.push('name = ?');
      params.push(String(payload.name).trim());
    }

    if (payload.email !== undefined) {
      updates.push('email = ?');
      params.push(String(payload.email).trim());
    }

    if (payload.departmentId !== undefined) {
      updates.push('department_id = ?');
      params.push(toInteger(payload.departmentId));
    }

    if (payload.isActive !== undefined) {
      const normalizedIsActive =
        payload.isActive === true || payload.isActive === 1 || payload.isActive === '1' ? 1 : 0;

      updates.push('is_active = ?');
      params.push(normalizedIsActive);
    }

    params.push(facultyId);

    await pool.query(
      `
      UPDATE faculty
      SET ${updates.join(', ')}
      WHERE faculty_id = ?
      `,
      params
    );

    const [updatedRows] = await pool.query(
      `
      SELECT
        f.faculty_id,
        f.name,
        f.email,
        f.department_id,
        f.is_active,
        d.dept_name
      FROM faculty f
      INNER JOIN departments d ON d.department_id = f.department_id
      WHERE f.faculty_id = ?
      LIMIT 1
      `,
      [facultyId]
    );

    const updated = updatedRows[0];

    return sendResponse(res, {
      success: true,
      data: {
        id: updated.faculty_id,
        name: updated.name,
        email: updated.email,
        departmentId: updated.department_id,
        departmentName: updated.dept_name,
        isActive: Boolean(updated.is_active),
      },
      message: 'Faculty member updated successfully.',
      statusCode: 200,
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'A faculty member with this email already exists.',
        statusCode: 409,
      });
    }

    return next(error);
  }
}

async function deleteFaculty(req, res, next) {
  try {
    const facultyId = toInteger(req.params.id);

    if (Number.isNaN(facultyId) || facultyId < 1) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Faculty ID must be a positive integer.',
        statusCode: 400,
      });
    }

    const [existingRows] = await pool.query(
      'SELECT faculty_id FROM faculty WHERE faculty_id = ? LIMIT 1',
      [facultyId]
    );

    if (!existingRows.length) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Faculty member not found.',
        statusCode: 404,
      });
    }

    await pool.query('UPDATE faculty SET is_active = 0 WHERE faculty_id = ?', [facultyId]);

    return sendResponse(res, {
      success: true,
      data: null,
      message: 'Faculty member deactivated successfully.',
      statusCode: 200,
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getFaculty,
  getFacultyById,
  createFaculty,
  updateFaculty,
  deleteFaculty,
};
