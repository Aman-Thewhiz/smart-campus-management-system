const pool = require('../config/db');
const { sendResponse } = require('../utils/response');
const {
  hasValidationErrors,
  toInteger,
  parseCoursePayload,
  validateCourseCreatePayload,
  validateCourseUpdatePayload,
} = require('../utils/validation');

const DAY_INDEX_BY_NAME = {
  sun: 0,
  mon: 1,
  tue: 2,
  wed: 3,
  thu: 4,
  fri: 5,
  sat: 6,
};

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

    const day = match[1][0].toUpperCase() + match[1].slice(1, 3).toLowerCase();
    const dayIndex = DAY_INDEX_BY_NAME[day.toLowerCase()];

    return {
      day,
      dayIndex,
      startTime: match[2],
      endTime: match[3],
      location: match[4] ? match[4].trim() : null,
      raw: segment,
    };
  });
}

function parseFilters(query) {
  const departmentId = toInteger(query.departmentId);
  const rawFacultyId =
    query.facultyId !== undefined && query.facultyId !== null
      ? String(query.facultyId).trim()
      : undefined;

  let facultyId;
  let facultyMe = false;

  if (rawFacultyId !== undefined && rawFacultyId !== '') {
    if (rawFacultyId.toLowerCase() === 'me') {
      facultyMe = true;
    } else {
      facultyId = toInteger(rawFacultyId);
    }
  }

  const search = query.search ? String(query.search).trim() : '';

  return {
    departmentId,
    facultyId,
    facultyMe,
    search,
  };
}

async function departmentExists(departmentId) {
  const [rows] = await pool.query(
    'SELECT department_id FROM departments WHERE department_id = ? LIMIT 1',
    [departmentId]
  );

  return rows.length > 0;
}

async function getFacultyById(facultyId) {
  const [rows] = await pool.query(
    'SELECT faculty_id, department_id, name, email FROM faculty WHERE faculty_id = ? LIMIT 1',
    [facultyId]
  );

  return rows[0] || null;
}

async function getCourseWithRelations(courseId) {
  const [rows] = await pool.query(
    `
    SELECT
      c.course_id,
      c.course_name,
      c.department_id,
      c.faculty_id,
      c.credits,
      c.schedule_info,
      c.created_at,
      c.updated_at,
      d.dept_name,
      f.name AS faculty_name,
      f.email AS faculty_email,
      COUNT(e.enrollment_id) AS enrollment_count
    FROM courses c
    INNER JOIN departments d ON d.department_id = c.department_id
    INNER JOIN faculty f ON f.faculty_id = c.faculty_id
    LEFT JOIN enrollments e ON e.course_id = c.course_id
    WHERE c.course_id = ?
    GROUP BY c.course_id
    LIMIT 1
    `,
    [courseId]
  );

  return rows[0] || null;
}

function mapCourseRow(row) {
  return {
    id: row.course_id,
    courseName: row.course_name,
    departmentId: row.department_id,
    departmentName: row.dept_name,
    facultyId: row.faculty_id,
    facultyName: row.faculty_name,
    facultyEmail: row.faculty_email || null,
    credits: Number(row.credits),
    scheduleInfo: row.schedule_info,
    scheduleSessions: parseScheduleSessions(row.schedule_info),
    enrollmentCount: Number(row.enrollment_count || 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function getCourses(req, res, next) {
  try {
    const { departmentId, facultyId, facultyMe, search } = parseFilters(req.query);

    if (departmentId !== undefined && Number.isNaN(departmentId)) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'departmentId must be an integer.',
        statusCode: 400,
      });
    }

    if (facultyId !== undefined && Number.isNaN(facultyId)) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'facultyId must be an integer.',
        statusCode: 400,
      });
    }

    const whereClauses = ['1 = 1'];
    const params = [];

    if (departmentId !== undefined) {
      whereClauses.push('c.department_id = ?');
      params.push(departmentId);
    }

    if (req.user.role === 'faculty') {
      whereClauses.push('c.faculty_id = ?');
      params.push(req.user.userId);
    } else if (facultyMe) {
      whereClauses.push('c.faculty_id = ?');
      params.push(req.user.userId);
    } else if (facultyId !== undefined) {
      whereClauses.push('c.faculty_id = ?');
      params.push(facultyId);
    }

    if (search) {
      whereClauses.push('(c.course_name LIKE ? OR d.dept_name LIKE ? OR f.name LIKE ?)');
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }

    const [rows] = await pool.query(
      `
      SELECT
        c.course_id,
        c.course_name,
        c.department_id,
        c.faculty_id,
        c.credits,
        c.schedule_info,
        c.created_at,
        c.updated_at,
        d.dept_name,
        f.name AS faculty_name,
        f.email AS faculty_email,
        COUNT(e.enrollment_id) AS enrollment_count
      FROM courses c
      INNER JOIN departments d ON d.department_id = c.department_id
      INNER JOIN faculty f ON f.faculty_id = c.faculty_id
      LEFT JOIN enrollments e ON e.course_id = c.course_id
      WHERE ${whereClauses.join(' AND ')}
      GROUP BY c.course_id
      ORDER BY c.course_id DESC
      `,
      params
    );

    return sendResponse(res, {
      success: true,
      data: rows.map(mapCourseRow),
      message: 'Courses fetched successfully.',
      statusCode: 200,
    });
  } catch (error) {
    return next(error);
  }
}

async function getCourseById(req, res, next) {
  try {
    const courseId = toInteger(req.params.id);

    if (Number.isNaN(courseId) || courseId < 1) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Course ID must be a positive integer.',
        statusCode: 400,
      });
    }

    const course = await getCourseWithRelations(courseId);

    if (!course) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Course not found.',
        statusCode: 404,
      });
    }

    let enrolledStudents = null;

    if (req.user.role === 'admin' || req.user.role === 'faculty') {
      const [studentRows] = await pool.query(
        `
        SELECT
          s.student_id,
          s.roll_number,
          s.name,
          s.email,
          s.phone,
          s.department_id,
          d.dept_name,
          e.enrolled_at
        FROM enrollments e
        INNER JOIN students s ON s.student_id = e.student_id
        INNER JOIN departments d ON d.department_id = s.department_id
        WHERE e.course_id = ?
        ORDER BY s.name ASC
        `,
        [courseId]
      );

      enrolledStudents = studentRows.map((row) => ({
        id: row.student_id,
        rollNumber: row.roll_number,
        name: row.name,
        email: row.email,
        phone: row.phone,
        departmentId: row.department_id,
        departmentName: row.dept_name,
        enrolledAt: row.enrolled_at,
      }));
    }

    return sendResponse(res, {
      success: true,
      data: {
        ...mapCourseRow(course),
        enrolledStudents,
      },
      message: 'Course details fetched successfully.',
      statusCode: 200,
    });
  } catch (error) {
    return next(error);
  }
}

async function createCourse(req, res, next) {
  try {
    const payload = parseCoursePayload(req.body);
    const validationErrors = validateCourseCreatePayload(payload);

    if (hasValidationErrors(validationErrors)) {
      return sendResponse(res, {
        success: false,
        data: { errors: validationErrors },
        message: 'Validation failed.',
        statusCode: 422,
      });
    }

    const departmentId = toInteger(payload.departmentId);
    const facultyId = toInteger(payload.facultyId);
    const credits = toInteger(payload.credits);

    if (!(await departmentExists(departmentId))) {
      return sendResponse(res, {
        success: false,
        data: { errors: { departmentId: 'Department does not exist.' } },
        message: 'Validation failed.',
        statusCode: 422,
      });
    }

    const faculty = await getFacultyById(facultyId);

    if (!faculty) {
      return sendResponse(res, {
        success: false,
        data: { errors: { facultyId: 'Faculty member does not exist.' } },
        message: 'Validation failed.',
        statusCode: 422,
      });
    }

    if (Number(faculty.department_id) !== departmentId) {
      return sendResponse(res, {
        success: false,
        data: {
          errors: {
            facultyId: 'Faculty member does not belong to the selected department.',
          },
        },
        message: 'Validation failed.',
        statusCode: 422,
      });
    }

    const normalizedScheduleInfo =
      payload.scheduleInfo !== undefined ? String(payload.scheduleInfo).trim() || null : null;

    const [insertResult] = await pool.query(
      `
      INSERT INTO courses (
        course_name,
        department_id,
        faculty_id,
        credits,
        schedule_info
      )
      VALUES (?, ?, ?, ?, ?)
      `,
      [String(payload.courseName).trim(), departmentId, facultyId, credits, normalizedScheduleInfo]
    );

    const createdCourse = await getCourseWithRelations(insertResult.insertId);

    return sendResponse(res, {
      success: true,
      data: mapCourseRow(createdCourse),
      message: 'Course created successfully.',
      statusCode: 201,
    });
  } catch (error) {
    return next(error);
  }
}

async function updateCourse(req, res, next) {
  try {
    const courseId = toInteger(req.params.id);

    if (Number.isNaN(courseId) || courseId < 1) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Course ID must be a positive integer.',
        statusCode: 400,
      });
    }

    const payload = parseCoursePayload(req.body);
    const validationErrors = validateCourseUpdatePayload(payload);

    if (hasValidationErrors(validationErrors)) {
      return sendResponse(res, {
        success: false,
        data: { errors: validationErrors },
        message: 'Validation failed.',
        statusCode: 422,
      });
    }

    const [existingRows] = await pool.query(
      'SELECT course_id, department_id, faculty_id FROM courses WHERE course_id = ? LIMIT 1',
      [courseId]
    );

    if (!existingRows.length) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Course not found.',
        statusCode: 404,
      });
    }

    const existingCourse = existingRows[0];

    const finalDepartmentId =
      payload.departmentId !== undefined ? toInteger(payload.departmentId) : existingCourse.department_id;
    const finalFacultyId =
      payload.facultyId !== undefined ? toInteger(payload.facultyId) : existingCourse.faculty_id;

    if (payload.departmentId !== undefined && !(await departmentExists(finalDepartmentId))) {
      return sendResponse(res, {
        success: false,
        data: { errors: { departmentId: 'Department does not exist.' } },
        message: 'Validation failed.',
        statusCode: 422,
      });
    }

    if (payload.facultyId !== undefined || payload.departmentId !== undefined) {
      const faculty = await getFacultyById(finalFacultyId);

      if (!faculty) {
        return sendResponse(res, {
          success: false,
          data: { errors: { facultyId: 'Faculty member does not exist.' } },
          message: 'Validation failed.',
          statusCode: 422,
        });
      }

      if (Number(faculty.department_id) !== Number(finalDepartmentId)) {
        return sendResponse(res, {
          success: false,
          data: {
            errors: {
              facultyId: 'Faculty member does not belong to the selected department.',
            },
          },
          message: 'Validation failed.',
          statusCode: 422,
        });
      }
    }

    const updates = [];
    const params = [];

    if (payload.courseName !== undefined) {
      updates.push('course_name = ?');
      params.push(String(payload.courseName).trim());
    }

    if (payload.departmentId !== undefined) {
      updates.push('department_id = ?');
      params.push(finalDepartmentId);
    }

    if (payload.facultyId !== undefined) {
      updates.push('faculty_id = ?');
      params.push(finalFacultyId);
    }

    if (payload.credits !== undefined) {
      updates.push('credits = ?');
      params.push(toInteger(payload.credits));
    }

    if (payload.scheduleInfo !== undefined) {
      updates.push('schedule_info = ?');
      const normalizedScheduleInfo = String(payload.scheduleInfo).trim();
      params.push(normalizedScheduleInfo || null);
    }

    params.push(courseId);

    await pool.query(
      `
      UPDATE courses
      SET ${updates.join(', ')}
      WHERE course_id = ?
      `,
      params
    );

    const updatedCourse = await getCourseWithRelations(courseId);

    return sendResponse(res, {
      success: true,
      data: mapCourseRow(updatedCourse),
      message: 'Course updated successfully.',
      statusCode: 200,
    });
  } catch (error) {
    return next(error);
  }
}

async function deleteCourse(req, res, next) {
  try {
    const courseId = toInteger(req.params.id);

    if (Number.isNaN(courseId) || courseId < 1) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Course ID must be a positive integer.',
        statusCode: 400,
      });
    }

    const [courseRows] = await pool.query(
      'SELECT course_id FROM courses WHERE course_id = ? LIMIT 1',
      [courseId]
    );

    if (!courseRows.length) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Course not found.',
        statusCode: 404,
      });
    }

    const [enrollmentRows] = await pool.query(
      'SELECT COUNT(*) AS enrollment_count FROM enrollments WHERE course_id = ?',
      [courseId]
    );

    const enrollmentCount = Number(enrollmentRows[0].enrollment_count || 0);

    if (enrollmentCount > 0) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: `This course has ${enrollmentCount} enrolled students. Remove them before deleting the course.`,
        statusCode: 409,
      });
    }

    await pool.query('DELETE FROM courses WHERE course_id = ?', [courseId]);

    return sendResponse(res, {
      success: true,
      data: null,
      message: 'Course deleted successfully.',
      statusCode: 200,
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getCourses,
  getCourseById,
  createCourse,
  updateCourse,
  deleteCourse,
};