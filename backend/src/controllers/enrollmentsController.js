const pool = require('../config/db');
const { sendResponse } = require('../utils/response');
const {
  hasValidationErrors,
  toInteger,
  parseEnrollmentPayload,
  validateEnrollmentCreatePayload,
} = require('../utils/validation');

function parsePagination(query) {
  const rawPage = toInteger(query.page);
  const rawLimit = toInteger(query.limit);

  if (Number.isNaN(rawPage) || Number.isNaN(rawLimit)) {
    return {
      error: 'page and limit must be integers.',
    };
  }

  const page = rawPage && rawPage > 0 ? rawPage : 1;
  const limit = rawLimit && rawLimit > 0 ? Math.min(rawLimit, 100) : 20;

  return {
    page,
    limit,
    offset: (page - 1) * limit,
  };
}

function parseScheduleSessions(scheduleInfo) {
  if (!scheduleInfo || String(scheduleInfo).trim() === '') {
    return [];
  }

  const segments = String(scheduleInfo)
    .split(/[;,]/)
    .map((segment) => segment.trim())
    .filter(Boolean);

  return segments.map((segment) => {
    const match = segment.match(
      /^(Sun|Mon|Tue|Wed|Thu|Fri|Sat)\s+([0-2]\d:[0-5]\d)\s*-\s*([0-2]\d:[0-5]\d)(?:\s*\|\s*(.+))?$/i
    );

    if (!match) {
      return {
        raw: segment,
      };
    }

    return {
      day: match[1][0].toUpperCase() + match[1].slice(1, 3).toLowerCase(),
      startTime: match[2],
      endTime: match[3],
      location: match[4] ? match[4].trim() : null,
      raw: segment,
    };
  });
}

async function getEnrollments(req, res, next) {
  try {
    const pagination = parsePagination(req.query);

    if (pagination.error) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: pagination.error,
        statusCode: 400,
      });
    }

    const studentIdFilter = toInteger(req.query.studentId);
    const courseIdFilter = toInteger(req.query.courseId);

    if (Number.isNaN(studentIdFilter)) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'studentId must be an integer.',
        statusCode: 400,
      });
    }

    if (Number.isNaN(courseIdFilter)) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'courseId must be an integer.',
        statusCode: 400,
      });
    }

    const whereClauses = ['1 = 1'];
    const whereParams = [];

    if (req.user.role === 'student') {
      whereClauses.push('e.student_id = ?');
      whereParams.push(req.user.userId);
    } else {
      if (studentIdFilter !== undefined) {
        whereClauses.push('e.student_id = ?');
        whereParams.push(studentIdFilter);
      }

      if (courseIdFilter !== undefined) {
        whereClauses.push('e.course_id = ?');
        whereParams.push(courseIdFilter);
      }
    }

    const whereSql = `WHERE ${whereClauses.join(' AND ')}`;

    const [countRows] = await pool.query(
      `
      SELECT COUNT(*) AS total
      FROM enrollments e
      INNER JOIN courses c ON c.course_id = e.course_id
      ${whereSql}
      `,
      whereParams
    );

    const [rows] = await pool.query(
      `
      SELECT
        e.enrollment_id,
        e.student_id,
        e.course_id,
        e.enrolled_at,
        s.roll_number,
        s.name AS student_name,
        s.email AS student_email,
        s.department_id,
        d.dept_name,
        c.course_name,
        c.credits,
        c.schedule_info,
        c.faculty_id,
        f.name AS faculty_name
      FROM enrollments e
      INNER JOIN students s ON s.student_id = e.student_id
      INNER JOIN departments d ON d.department_id = s.department_id
      INNER JOIN courses c ON c.course_id = e.course_id
      INNER JOIN faculty f ON f.faculty_id = c.faculty_id
      ${whereSql}
      ORDER BY e.enrollment_id DESC
      LIMIT ? OFFSET ?
      `,
      [...whereParams, pagination.limit, pagination.offset]
    );

    return sendResponse(res, {
      success: true,
      data: {
        items: rows.map((row) => ({
          id: row.enrollment_id,
          enrolledAt: row.enrolled_at,
          student: {
            id: row.student_id,
            rollNumber: row.roll_number,
            name: row.student_name,
            email: row.student_email,
            departmentId: row.department_id,
            departmentName: row.dept_name,
          },
          course: {
            id: row.course_id,
            courseName: row.course_name,
            credits: Number(row.credits),
            facultyId: row.faculty_id,
            facultyName: row.faculty_name,
            scheduleInfo: row.schedule_info,
            scheduleSessions: parseScheduleSessions(row.schedule_info),
          },
        })),
        pagination: {
          page: pagination.page,
          limit: pagination.limit,
          total: Number(countRows[0].total || 0),
          totalPages: Math.ceil(Number(countRows[0].total || 0) / pagination.limit),
        },
      },
      message: 'Enrollments fetched successfully.',
      statusCode: 200,
    });
  } catch (error) {
    return next(error);
  }
}

async function createEnrollment(req, res, next) {
  try {
    const payload = parseEnrollmentPayload(req.body);
    const requestedStudentId = toInteger(payload.studentId);

    if (req.user.role === 'student') {
      if (requestedStudentId !== undefined && requestedStudentId !== req.user.userId) {
        return sendResponse(res, {
          success: false,
          data: null,
          message: 'Students can only enroll themselves.',
          statusCode: 403,
        });
      }
    }

    const normalizedPayload = {
      studentId: req.user.role === 'student' ? req.user.userId : requestedStudentId,
      courseId: payload.courseId,
    };

    const validationErrors = validateEnrollmentCreatePayload(normalizedPayload);

    if (hasValidationErrors(validationErrors)) {
      return sendResponse(res, {
        success: false,
        data: { errors: validationErrors },
        message: 'Validation failed.',
        statusCode: 422,
      });
    }

    const studentId = toInteger(normalizedPayload.studentId);
    const courseId = toInteger(normalizedPayload.courseId);

    const [studentRows] = await pool.query(
      'SELECT student_id, is_active FROM students WHERE student_id = ? LIMIT 1',
      [studentId]
    );

    if (!studentRows.length) {
      return sendResponse(res, {
        success: false,
        data: { errors: { studentId: 'Student does not exist.' } },
        message: 'Validation failed.',
        statusCode: 422,
      });
    }

    if (!studentRows[0].is_active) {
      return sendResponse(res, {
        success: false,
        data: { errors: { studentId: 'Student account is inactive.' } },
        message: 'Validation failed.',
        statusCode: 422,
      });
    }

    const [courseRows] = await pool.query(
      'SELECT course_id, course_name FROM courses WHERE course_id = ? LIMIT 1',
      [courseId]
    );

    if (!courseRows.length) {
      return sendResponse(res, {
        success: false,
        data: { errors: { courseId: 'Course does not exist.' } },
        message: 'Validation failed.',
        statusCode: 422,
      });
    }

    const [insertResult] = await pool.query(
      'INSERT INTO enrollments (student_id, course_id) VALUES (?, ?)',
      [studentId, courseId]
    );

    const [createdRows] = await pool.query(
      `
      SELECT
        e.enrollment_id,
        e.enrolled_at,
        e.student_id,
        e.course_id,
        s.roll_number,
        s.name AS student_name,
        s.email AS student_email,
        c.course_name,
        c.credits,
        c.schedule_info,
        f.name AS faculty_name
      FROM enrollments e
      INNER JOIN students s ON s.student_id = e.student_id
      INNER JOIN courses c ON c.course_id = e.course_id
      INNER JOIN faculty f ON f.faculty_id = c.faculty_id
      WHERE e.enrollment_id = ?
      LIMIT 1
      `,
      [insertResult.insertId]
    );

    const created = createdRows[0];

    return sendResponse(res, {
      success: true,
      data: {
        id: created.enrollment_id,
        enrolledAt: created.enrolled_at,
        student: {
          id: created.student_id,
          rollNumber: created.roll_number,
          name: created.student_name,
          email: created.student_email,
        },
        course: {
          id: created.course_id,
          courseName: created.course_name,
          credits: Number(created.credits),
          facultyName: created.faculty_name,
          scheduleInfo: created.schedule_info,
          scheduleSessions: parseScheduleSessions(created.schedule_info),
        },
      },
      message: 'Enrollment created successfully.',
      statusCode: 201,
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Student is already enrolled in this course.',
        statusCode: 409,
      });
    }

    return next(error);
  }
}

async function deleteEnrollment(req, res, next) {
  try {
    const enrollmentId = toInteger(req.params.id);

    if (Number.isNaN(enrollmentId) || enrollmentId < 1) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Enrollment ID must be a positive integer.',
        statusCode: 400,
      });
    }

    const [rows] = await pool.query(
      'SELECT enrollment_id FROM enrollments WHERE enrollment_id = ? LIMIT 1',
      [enrollmentId]
    );

    if (!rows.length) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Enrollment not found.',
        statusCode: 404,
      });
    }

    await pool.query('DELETE FROM enrollments WHERE enrollment_id = ?', [enrollmentId]);

    return sendResponse(res, {
      success: true,
      data: null,
      message: 'Enrollment removed successfully.',
      statusCode: 200,
    });
  } catch (error) {
    return next(error);
  }
}

async function getMyCourses(req, res, next) {
  try {
    const studentId = req.user.userId;

    const [rows] = await pool.query(
      `
      SELECT
        e.enrollment_id,
        e.enrolled_at,
        c.course_id,
        c.course_name,
        c.credits,
        c.schedule_info,
        c.department_id,
        d.dept_name,
        c.faculty_id,
        f.name AS faculty_name,
        f.email AS faculty_email,
        COUNT(a.attendance_id) AS total_sessions,
        SUM(CASE WHEN a.status IN ('present', 'late') THEN 1 ELSE 0 END) AS attended_sessions
      FROM enrollments e
      INNER JOIN courses c ON c.course_id = e.course_id
      INNER JOIN departments d ON d.department_id = c.department_id
      INNER JOIN faculty f ON f.faculty_id = c.faculty_id
      LEFT JOIN attendance a ON a.student_id = e.student_id AND a.course_id = e.course_id
      WHERE e.student_id = ?
      GROUP BY e.enrollment_id
      ORDER BY c.course_name ASC
      `,
      [studentId]
    );

    return sendResponse(res, {
      success: true,
      data: rows.map((row) => {
        const totalSessions = Number(row.total_sessions || 0);
        const attendedSessions = Number(row.attended_sessions || 0);

        return {
          enrollmentId: row.enrollment_id,
          enrolledAt: row.enrolled_at,
          course: {
            id: row.course_id,
            courseName: row.course_name,
            credits: Number(row.credits),
            departmentId: row.department_id,
            departmentName: row.dept_name,
            facultyId: row.faculty_id,
            facultyName: row.faculty_name,
            facultyEmail: row.faculty_email,
            scheduleInfo: row.schedule_info,
            scheduleSessions: parseScheduleSessions(row.schedule_info),
          },
          attendanceSummary: {
            totalSessions,
            attendedSessions,
            attendancePercentage:
              totalSessions > 0
                ? Number(((attendedSessions / totalSessions) * 100).toFixed(2))
                : 0,
          },
        };
      }),
      message: 'Authenticated student courses fetched successfully.',
      statusCode: 200,
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getEnrollments,
  createEnrollment,
  deleteEnrollment,
  getMyCourses,
};
