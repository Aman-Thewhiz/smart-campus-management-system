const bcrypt = require('bcrypt');
const pool = require('../config/db');
const env = require('../config/env');
const { sendResponse } = require('../utils/response');
const {
  hasValidationErrors,
  toInteger,
  parseStudentPayload,
  validateStudentCreatePayload,
  validateStudentUpdatePayload,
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

async function getStudents(req, res, next) {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const search = req.query.search ? String(req.query.search).trim() : '';
    const departmentId = toInteger(req.query.departmentId);

    const whereClauses = ['1 = 1'];
    const whereParams = [];

    if (departmentId !== undefined && !Number.isNaN(departmentId) && departmentId > 0) {
      whereClauses.push('s.department_id = ?');
      whereParams.push(departmentId);
    }

    if (search) {
      whereClauses.push('(s.name LIKE ? OR s.email LIKE ?)');
      whereParams.push(`%${search}%`, `%${search}%`);
    }

    const whereSql = `WHERE ${whereClauses.join(' AND ')}`;

    const countQuery = `
      SELECT COUNT(*) AS total
      FROM students s
      ${whereSql}
    `;

    const listQuery = `
      SELECT
        s.student_id,
        s.roll_number,
        s.name,
        s.email,
        s.phone,
        s.department_id,
        s.is_active,
        d.dept_name
      FROM students s
      INNER JOIN departments d ON d.department_id = s.department_id
      ${whereSql}
      ORDER BY s.student_id DESC
      LIMIT ? OFFSET ?
    `;

    const [countRows] = await pool.query(countQuery, whereParams);
    const [rows] = await pool.query(listQuery, [...whereParams, limit, offset]);

    return sendResponse(res, {
      success: true,
      data: {
        items: rows.map((row) => ({
          id: row.student_id,
          rollNumber: row.roll_number,
          name: row.name,
          email: row.email,
          phone: row.phone,
          departmentId: row.department_id,
          departmentName: row.dept_name,
          isActive: Boolean(row.is_active),
        })),
        pagination: {
          page,
          limit,
          total: countRows[0].total,
          totalPages: Math.ceil(countRows[0].total / limit),
        },
      },
      message: 'Students fetched successfully.',
      statusCode: 200,
    });
  } catch (error) {
    return next(error);
  }
}

async function getStudentById(req, res, next) {
  try {
    const studentId = toInteger(req.params.id);

    if (Number.isNaN(studentId) || studentId < 1) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Student ID must be a positive integer.',
        statusCode: 400,
      });
    }

    if (req.user.role === 'student' && req.user.userId !== studentId) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'You can only access your own student profile.',
        statusCode: 403,
      });
    }

    const profileQuery = `
      SELECT
        s.student_id,
        s.roll_number,
        s.name,
        s.email,
        s.phone,
        s.department_id,
        s.is_active,
        s.created_at,
        s.updated_at,
        d.dept_name
      FROM students s
      INNER JOIN departments d ON d.department_id = s.department_id
      WHERE s.student_id = ?
      LIMIT 1
    `;

    const [profileRows] = await pool.query(profileQuery, [studentId]);

    if (!profileRows.length) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Student not found.',
        statusCode: 404,
      });
    }

    const [enrollmentRows] = await pool.query(
      'SELECT COUNT(*) AS enrolled_course_count FROM enrollments WHERE student_id = ?',
      [studentId]
    );

    const [attendanceRows] = await pool.query(
      `
      SELECT
        COUNT(*) AS total_sessions,
        SUM(CASE WHEN status IN ('present', 'late') THEN 1 ELSE 0 END) AS attended_sessions
      FROM attendance
      WHERE student_id = ?
      `,
      [studentId]
    );

    const profile = profileRows[0];
    const totalSessions = Number(attendanceRows[0].total_sessions || 0);
    const attendedSessions = Number(attendanceRows[0].attended_sessions || 0);

    const attendancePercentage =
      totalSessions > 0 ? Number(((attendedSessions / totalSessions) * 100).toFixed(2)) : 0;

    return sendResponse(res, {
      success: true,
      data: {
        id: profile.student_id,
        rollNumber: profile.roll_number,
        name: profile.name,
        email: profile.email,
        phone: profile.phone,
        departmentId: profile.department_id,
        departmentName: profile.dept_name,
        isActive: Boolean(profile.is_active),
        enrolledCourseCount: Number(enrollmentRows[0].enrolled_course_count || 0),
        attendanceSummary: {
          totalSessions,
          attendedSessions,
          attendancePercentage,
        },
        createdAt: profile.created_at,
        updatedAt: profile.updated_at,
      },
      message: 'Student profile fetched successfully.',
      statusCode: 200,
    });
  } catch (error) {
    return next(error);
  }
}

async function createStudent(req, res, next) {
  try {
    const payload = parseStudentPayload(req.body);
    const validationErrors = validateStudentCreatePayload(payload);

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

    const defaultPassword = env.STUDENT_DEFAULT_PASSWORD || String(payload.rollNumber);
    const passwordHash = await bcrypt.hash(defaultPassword, getSaltRounds());

    const insertQuery = `
      INSERT INTO students (
        roll_number,
        name,
        email,
        phone,
        department_id,
        password_hash,
        is_active
      )
      VALUES (?, ?, ?, ?, ?, ?, 1)
    `;

    const [insertResult] = await pool.query(insertQuery, [
      String(payload.rollNumber).trim(),
      String(payload.name).trim(),
      String(payload.email).trim(),
      payload.phone ? String(payload.phone).trim() : null,
      departmentId,
      passwordHash,
    ]);

    const [createdRows] = await pool.query(
      `
      SELECT
        s.student_id,
        s.roll_number,
        s.name,
        s.email,
        s.phone,
        s.department_id,
        s.is_active,
        d.dept_name
      FROM students s
      INNER JOIN departments d ON d.department_id = s.department_id
      WHERE s.student_id = ?
      LIMIT 1
      `,
      [insertResult.insertId]
    );

    const created = createdRows[0];

    return sendResponse(res, {
      success: true,
      data: {
        id: created.student_id,
        rollNumber: created.roll_number,
        name: created.name,
        email: created.email,
        phone: created.phone,
        departmentId: created.department_id,
        departmentName: created.dept_name,
        isActive: Boolean(created.is_active),
        initialPassword: defaultPassword,
      },
      message: 'Student created successfully.',
      statusCode: 201,
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'A student with this roll number or email already exists.',
        statusCode: 409,
      });
    }

    return next(error);
  }
}

async function updateStudent(req, res, next) {
  try {
    const studentId = toInteger(req.params.id);

    if (Number.isNaN(studentId) || studentId < 1) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Student ID must be a positive integer.',
        statusCode: 400,
      });
    }

    const payload = parseStudentPayload(req.body);
    const validationErrors = validateStudentUpdatePayload(payload, req.body);

    if (hasValidationErrors(validationErrors)) {
      return sendResponse(res, {
        success: false,
        data: { errors: validationErrors },
        message: 'Validation failed.',
        statusCode: 422,
      });
    }

    const [existingRows] = await pool.query(
      'SELECT student_id FROM students WHERE student_id = ? LIMIT 1',
      [studentId]
    );

    if (!existingRows.length) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Student not found.',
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

    if (payload.rollNumber !== undefined) {
      updates.push('roll_number = ?');
      params.push(String(payload.rollNumber).trim());
    }

    if (payload.name !== undefined) {
      updates.push('name = ?');
      params.push(String(payload.name).trim());
    }

    if (payload.email !== undefined) {
      updates.push('email = ?');
      params.push(String(payload.email).trim());
    }

    if (payload.phone !== undefined) {
      updates.push('phone = ?');
      params.push(payload.phone ? String(payload.phone).trim() : null);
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

    params.push(studentId);

    const updateQuery = `
      UPDATE students
      SET ${updates.join(', ')}
      WHERE student_id = ?
    `;

    await pool.query(updateQuery, params);

    const [updatedRows] = await pool.query(
      `
      SELECT
        s.student_id,
        s.roll_number,
        s.name,
        s.email,
        s.phone,
        s.department_id,
        s.is_active,
        d.dept_name
      FROM students s
      INNER JOIN departments d ON d.department_id = s.department_id
      WHERE s.student_id = ?
      LIMIT 1
      `,
      [studentId]
    );

    const updated = updatedRows[0];

    return sendResponse(res, {
      success: true,
      data: {
        id: updated.student_id,
        rollNumber: updated.roll_number,
        name: updated.name,
        email: updated.email,
        phone: updated.phone,
        departmentId: updated.department_id,
        departmentName: updated.dept_name,
        isActive: Boolean(updated.is_active),
      },
      message: 'Student updated successfully.',
      statusCode: 200,
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'A student with this roll number or email already exists.',
        statusCode: 409,
      });
    }

    return next(error);
  }
}

async function deleteStudent(req, res, next) {
  try {
    const studentId = toInteger(req.params.id);

    if (Number.isNaN(studentId) || studentId < 1) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Student ID must be a positive integer.',
        statusCode: 400,
      });
    }

    const [existingRows] = await pool.query(
      'SELECT student_id FROM students WHERE student_id = ? LIMIT 1',
      [studentId]
    );

    if (!existingRows.length) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Student not found.',
        statusCode: 404,
      });
    }

    await pool.query('UPDATE students SET is_active = 0 WHERE student_id = ?', [studentId]);

    return sendResponse(res, {
      success: true,
      data: null,
      message: 'Student deactivated successfully.',
      statusCode: 200,
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getStudents,
  getStudentById,
  createStudent,
  updateStudent,
  deleteStudent,
};
