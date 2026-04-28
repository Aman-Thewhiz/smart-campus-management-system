const pool = require('../config/db');
const { sendResponse } = require('../utils/response');
const {
  hasValidationErrors,
  toInteger,
  isValidISODateString,
  parseAttendanceMarkPayload,
  validateAttendanceMarkPayload,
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

function normalizeStatus(value) {
  return String(value).trim().toLowerCase();
}

function toDateOnly(value) {
  return value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10);
}

function parseDateFilters(query) {
  const startDate =
    query.startDate !== undefined
      ? String(query.startDate).trim()
      : query.fromDate !== undefined
      ? String(query.fromDate).trim()
      : '';

  const endDate =
    query.endDate !== undefined
      ? String(query.endDate).trim()
      : query.toDate !== undefined
      ? String(query.toDate).trim()
      : '';

  if (startDate && !isValidISODateString(startDate)) {
    return {
      error: 'startDate must be a valid YYYY-MM-DD value.',
    };
  }

  if (endDate && !isValidISODateString(endDate)) {
    return {
      error: 'endDate must be a valid YYYY-MM-DD value.',
    };
  }

  if (startDate && endDate && startDate > endDate) {
    return {
      error: 'startDate must be less than or equal to endDate.',
    };
  }

  return {
    startDate: startDate || undefined,
    endDate: endDate || undefined,
  };
}

async function getCourseById(courseId) {
  const [rows] = await pool.query(
    `
    SELECT
      c.course_id,
      c.course_name,
      c.faculty_id,
      c.department_id,
      c.schedule_info,
      f.name AS faculty_name,
      d.dept_name
    FROM courses c
    INNER JOIN faculty f ON f.faculty_id = c.faculty_id
    INNER JOIN departments d ON d.department_id = c.department_id
    WHERE c.course_id = ?
    LIMIT 1
    `,
    [courseId]
  );

  return rows[0] || null;
}

function getSqlPlaceholders(values) {
  return values.map(() => '?').join(', ');
}

async function markAttendance(req, res, next) {
  try {
    const payload = parseAttendanceMarkPayload(req.body);
    const validationErrors = validateAttendanceMarkPayload(payload);

    if (hasValidationErrors(validationErrors)) {
      return sendResponse(res, {
        success: false,
        data: { errors: validationErrors },
        message: 'Validation failed.',
        statusCode: 422,
      });
    }

    const courseId = toInteger(payload.courseId);
    const attendanceDate = String(payload.date).trim();

    const course = await getCourseById(courseId);

    if (!course) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Course not found.',
        statusCode: 404,
      });
    }

    if (Number(course.faculty_id) !== Number(req.user.userId)) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'You can only mark attendance for your assigned courses.',
        statusCode: 403,
      });
    }

    const normalizedRecords = payload.records.map((record) => ({
      studentId: toInteger(record?.studentId ?? record?.student_id),
      status: normalizeStatus(record?.status),
    }));

    const studentIds = [...new Set(normalizedRecords.map((record) => record.studentId))];

    const [enrollmentRows] = await pool.query(
      `
      SELECT
        e.student_id,
        s.roll_number,
        s.name,
        s.is_active
      FROM enrollments e
      INNER JOIN students s ON s.student_id = e.student_id
      WHERE e.course_id = ?
      AND e.student_id IN (${getSqlPlaceholders(studentIds)})
      `,
      [courseId, ...studentIds]
    );

    const enrolledByStudentId = new Map(
      enrollmentRows.map((row) => [Number(row.student_id), row])
    );

    const missingStudentIds = studentIds.filter((studentId) => !enrolledByStudentId.has(studentId));
    const inactiveStudentIds = studentIds.filter((studentId) => {
      const row = enrolledByStudentId.get(studentId);
      return row && !row.is_active;
    });

    if (missingStudentIds.length || inactiveStudentIds.length) {
      const errors = {};
      const recordErrors = [];

      if (missingStudentIds.length) {
        recordErrors.push(`Students are not enrolled in this course: ${missingStudentIds.join(', ')}.`);
      }

      if (inactiveStudentIds.length) {
        recordErrors.push(`Student accounts are inactive: ${inactiveStudentIds.join(', ')}.`);
      }

      errors.records = recordErrors.join(' ');

      return sendResponse(res, {
        success: false,
        data: { errors },
        message: 'Validation failed.',
        statusCode: 422,
      });
    }

    const connection = await pool.getConnection();

    try {
      await connection.beginTransaction();

      const insertValuesClause = normalizedRecords.map(() => '(?, ?, ?, ?)').join(', ');
      const insertParams = [];

      normalizedRecords.forEach((record) => {
        insertParams.push(record.studentId, courseId, attendanceDate, record.status);
      });

      await connection.query(
        `
        INSERT INTO attendance (student_id, course_id, date, status)
        VALUES ${insertValuesClause}
        ON DUPLICATE KEY UPDATE
          status = VALUES(status),
          updated_at = CURRENT_TIMESTAMP
        `,
        insertParams
      );

      await connection.query(
        `
        DELETE FROM attendance
        WHERE course_id = ?
          AND date = ?
          AND student_id NOT IN (${getSqlPlaceholders(studentIds)})
        `,
        [courseId, attendanceDate, ...studentIds]
      );

      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }

    const [rows] = await pool.query(
      `
      SELECT
        a.attendance_id,
        a.student_id,
        a.course_id,
        a.date,
        a.status,
        s.roll_number,
        s.name
      FROM attendance a
      INNER JOIN students s ON s.student_id = a.student_id
      WHERE a.course_id = ? AND a.date = ?
      ORDER BY s.name ASC
      `,
      [courseId, attendanceDate]
    );

    return sendResponse(res, {
      success: true,
      data: {
        course: {
          id: course.course_id,
          courseName: course.course_name,
          facultyId: course.faculty_id,
          facultyName: course.faculty_name,
          departmentId: course.department_id,
          departmentName: course.dept_name,
        },
        date: attendanceDate,
        records: rows.map((row) => ({
          id: row.attendance_id,
          studentId: row.student_id,
          rollNumber: row.roll_number,
          studentName: row.name,
          status: row.status,
        })),
      },
      message: 'Attendance marked successfully.',
      statusCode: 200,
    });
  } catch (error) {
    return next(error);
  }
}

async function getAttendance(req, res, next) {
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

    const courseId = toInteger(req.query.courseId);
    const studentId = toInteger(req.query.studentId);

    if (Number.isNaN(courseId)) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'courseId must be an integer.',
        statusCode: 400,
      });
    }

    if (Number.isNaN(studentId)) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'studentId must be an integer.',
        statusCode: 400,
      });
    }

    const dateFilters = parseDateFilters(req.query);

    if (dateFilters.error) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: dateFilters.error,
        statusCode: 400,
      });
    }

    const whereClauses = ['1 = 1'];
    const params = [];

    if (req.user.role === 'faculty') {
      whereClauses.push('c.faculty_id = ?');
      params.push(req.user.userId);
    }

    if (courseId !== undefined) {
      whereClauses.push('a.course_id = ?');
      params.push(courseId);
    }

    if (studentId !== undefined) {
      whereClauses.push('a.student_id = ?');
      params.push(studentId);
    }

    if (dateFilters.startDate) {
      whereClauses.push('a.date >= ?');
      params.push(dateFilters.startDate);
    }

    if (dateFilters.endDate) {
      whereClauses.push('a.date <= ?');
      params.push(dateFilters.endDate);
    }

    const whereSql = `WHERE ${whereClauses.join(' AND ')}`;

    const [countRows] = await pool.query(
      `
      SELECT COUNT(*) AS total
      FROM attendance a
      INNER JOIN courses c ON c.course_id = a.course_id
      ${whereSql}
      `,
      params
    );

    const [rows] = await pool.query(
      `
      SELECT
        a.attendance_id,
        a.student_id,
        a.course_id,
        a.date,
        a.status,
        s.roll_number,
        s.name AS student_name,
        s.email AS student_email,
        c.course_name,
        c.department_id,
        d.dept_name,
        c.faculty_id,
        f.name AS faculty_name
      FROM attendance a
      INNER JOIN students s ON s.student_id = a.student_id
      INNER JOIN courses c ON c.course_id = a.course_id
      INNER JOIN departments d ON d.department_id = c.department_id
      INNER JOIN faculty f ON f.faculty_id = c.faculty_id
      ${whereSql}
      ORDER BY a.date DESC, a.attendance_id DESC
      LIMIT ? OFFSET ?
      `,
      [...params, pagination.limit, pagination.offset]
    );

    const total = Number(countRows[0].total || 0);

    return sendResponse(res, {
      success: true,
      data: {
        items: rows.map((row) => ({
          id: row.attendance_id,
          date: toDateOnly(row.date),
          status: row.status,
          student: {
            id: row.student_id,
            rollNumber: row.roll_number,
            name: row.student_name,
            email: row.student_email,
          },
          course: {
            id: row.course_id,
            courseName: row.course_name,
            departmentId: row.department_id,
            departmentName: row.dept_name,
            facultyId: row.faculty_id,
            facultyName: row.faculty_name,
          },
        })),
        pagination: {
          page: pagination.page,
          limit: pagination.limit,
          total,
          totalPages: Math.ceil(total / pagination.limit),
        },
      },
      message: 'Attendance records fetched successfully.',
      statusCode: 200,
    });
  } catch (error) {
    return next(error);
  }
}

async function getMyAttendanceSummary(req, res, next) {
  try {
    const studentId = req.user.userId;

    const [summaryRows] = await pool.query(
      `
      SELECT
        c.course_id,
        c.course_name,
        c.credits,
        c.schedule_info,
        c.faculty_id,
        f.name AS faculty_name,
        COUNT(a.attendance_id) AS total_sessions,
        SUM(CASE WHEN a.status IN ('present', 'late') THEN 1 ELSE 0 END) AS present_sessions,
        SUM(CASE WHEN a.status = 'late' THEN 1 ELSE 0 END) AS late_sessions,
        SUM(CASE WHEN a.status = 'absent' THEN 1 ELSE 0 END) AS absent_sessions
      FROM enrollments e
      INNER JOIN courses c ON c.course_id = e.course_id
      INNER JOIN faculty f ON f.faculty_id = c.faculty_id
      LEFT JOIN attendance a ON a.student_id = e.student_id AND a.course_id = e.course_id
      WHERE e.student_id = ?
      GROUP BY c.course_id
      ORDER BY c.course_name ASC
      `,
      [studentId]
    );

    const [dailyRows] = await pool.query(
      `
      SELECT
        course_id,
        date,
        status
      FROM attendance
      WHERE student_id = ?
        AND date >= DATE_SUB(CURDATE(), INTERVAL 29 DAY)
      ORDER BY date DESC, attendance_id DESC
      `,
      [studentId]
    );

    const dailyByCourseId = new Map();

    dailyRows.forEach((row) => {
      const key = Number(row.course_id);
      const existing = dailyByCourseId.get(key) || [];
      existing.push({
        date: toDateOnly(row.date),
        status: row.status,
      });
      dailyByCourseId.set(key, existing);
    });

    const courses = summaryRows.map((row) => {
      const totalSessions = Number(row.total_sessions || 0);
      const presentSessions = Number(row.present_sessions || 0);
      const lateSessions = Number(row.late_sessions || 0);
      const absentSessions = Number(row.absent_sessions || 0);

      return {
        course: {
          id: row.course_id,
          courseName: row.course_name,
          credits: Number(row.credits),
          facultyId: row.faculty_id,
          facultyName: row.faculty_name,
          scheduleInfo: row.schedule_info,
        },
        summary: {
          totalSessions,
          sessionsPresent: presentSessions,
          sessionsAbsent: absentSessions,
          sessionsLate: lateSessions,
          percentage:
            totalSessions > 0 ? Number(((presentSessions / totalSessions) * 100).toFixed(2)) : 0,
        },
        last30Days: dailyByCourseId.get(Number(row.course_id)) || [],
      };
    });

    const overallTotal = courses.reduce((acc, item) => acc + item.summary.totalSessions, 0);
    const overallPresent = courses.reduce((acc, item) => acc + item.summary.sessionsPresent, 0);

    return sendResponse(res, {
      success: true,
      data: {
        courses,
        overall: {
          totalSessions: overallTotal,
          sessionsPresent: overallPresent,
          percentage: overallTotal > 0 ? Number(((overallPresent / overallTotal) * 100).toFixed(2)) : 0,
        },
      },
      message: 'Attendance summary fetched successfully.',
      statusCode: 200,
    });
  } catch (error) {
    return next(error);
  }
}

async function getCourseAttendanceSummary(req, res, next) {
  try {
    const courseId = toInteger(req.params.courseId);

    if (Number.isNaN(courseId) || courseId < 1) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Course ID must be a positive integer.',
        statusCode: 400,
      });
    }

    const course = await getCourseById(courseId);

    if (!course) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Course not found.',
        statusCode: 404,
      });
    }

    if (req.user.role === 'faculty' && Number(course.faculty_id) !== Number(req.user.userId)) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'You can only view attendance summary for your assigned courses.',
        statusCode: 403,
      });
    }

    const [rows] = await pool.query(
      `
      SELECT
        s.student_id,
        s.roll_number,
        s.name,
        s.email,
        COUNT(a.attendance_id) AS total_sessions,
        SUM(CASE WHEN a.status IN ('present', 'late') THEN 1 ELSE 0 END) AS present_sessions,
        SUM(CASE WHEN a.status = 'late' THEN 1 ELSE 0 END) AS late_sessions,
        SUM(CASE WHEN a.status = 'absent' THEN 1 ELSE 0 END) AS absent_sessions
      FROM enrollments e
      INNER JOIN students s ON s.student_id = e.student_id
      LEFT JOIN attendance a ON a.student_id = e.student_id AND a.course_id = e.course_id
      WHERE e.course_id = ?
      GROUP BY s.student_id
      ORDER BY
        CASE
          WHEN COUNT(a.attendance_id) = 0 THEN 0
          ELSE (SUM(CASE WHEN a.status IN ('present', 'late') THEN 1 ELSE 0 END) / COUNT(a.attendance_id)) * 100
        END ASC,
        s.name ASC
      `,
      [courseId]
    );

    const students = rows.map((row) => {
      const totalSessions = Number(row.total_sessions || 0);
      const sessionsPresent = Number(row.present_sessions || 0);

      return {
        id: row.student_id,
        rollNumber: row.roll_number,
        name: row.name,
        email: row.email,
        totalSessions,
        sessionsPresent,
        sessionsLate: Number(row.late_sessions || 0),
        sessionsAbsent: Number(row.absent_sessions || 0),
        percentage: totalSessions > 0 ? Number(((sessionsPresent / totalSessions) * 100).toFixed(2)) : 0,
      };
    });

    return sendResponse(res, {
      success: true,
      data: {
        course: {
          id: course.course_id,
          courseName: course.course_name,
          departmentId: course.department_id,
          departmentName: course.dept_name,
          facultyId: course.faculty_id,
          facultyName: course.faculty_name,
          scheduleInfo: course.schedule_info,
        },
        students,
      },
      message: 'Course attendance summary fetched successfully.',
      statusCode: 200,
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  markAttendance,
  getAttendance,
  getMyAttendanceSummary,
  getCourseAttendanceSummary,
};
