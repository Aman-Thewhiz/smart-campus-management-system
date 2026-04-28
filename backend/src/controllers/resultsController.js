const pool = require('../config/db');
const { sendResponse } = require('../utils/response');
const {
  hasValidationErrors,
  toInteger,
  toFloat,
  parseResultPayload,
  validateResultUpsertPayload,
} = require('../utils/validation');

const GRADE_POINTS_BY_VALUE = Object.freeze({
  'A+': 10,
  A: 9,
  'A-': 8.7,
  'B+': 8.3,
  B: 8,
  'B-': 7,
  'C+': 6.3,
  C: 6,
  'C-': 5,
  D: 4,
  F: 0,
});

function getGradePoint(grade) {
  return GRADE_POINTS_BY_VALUE[String(grade).toUpperCase()] ?? null;
}

function calculateWeightedGpa(rows) {
  let totalCredits = 0;
  let totalQualityPoints = 0;
  let gradedCourses = 0;

  rows.forEach((row) => {
    const credits = Number(row.credits || 0);
    const gradePoint = getGradePoint(row.grade);

    if (gradePoint === null || credits <= 0) {
      return;
    }

    totalCredits += credits;
    totalQualityPoints += gradePoint * credits;
    gradedCourses += 1;
  });

  return {
    gpa: totalCredits > 0 ? Number((totalQualityPoints / totalCredits).toFixed(2)) : 0,
    totalCredits,
    gradedCourses,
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
      c.credits,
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

async function getMyResults(req, res, next) {
  try {
    const studentId = req.user.userId;

    const [rows] = await pool.query(
      `
      SELECT
        r.result_id,
        r.student_id,
        r.course_id,
        r.marks,
        r.grade,
        r.semester,
        r.created_at,
        r.updated_at,
        c.course_name,
        c.credits,
        c.department_id,
        d.dept_name,
        c.faculty_id,
        f.name AS faculty_name
      FROM results r
      INNER JOIN courses c ON c.course_id = r.course_id
      INNER JOIN departments d ON d.department_id = c.department_id
      INNER JOIN faculty f ON f.faculty_id = c.faculty_id
      WHERE r.student_id = ?
      ORDER BY r.semester DESC, c.course_name ASC
      `,
      [studentId]
    );

    const semesterMap = new Map();

    rows.forEach((row) => {
      const semesterKey = row.semester;
      const existing =
        semesterMap.get(semesterKey) || {
          semester: semesterKey,
          results: [],
        };

      existing.results.push({
        id: row.result_id,
        marks: Number(row.marks),
        grade: row.grade,
        gradePoint: getGradePoint(row.grade),
        course: {
          id: row.course_id,
          courseName: row.course_name,
          credits: Number(row.credits),
          departmentId: row.department_id,
          departmentName: row.dept_name,
          facultyId: row.faculty_id,
          facultyName: row.faculty_name,
        },
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      });

      semesterMap.set(semesterKey, existing);
    });

    const semesters = [...semesterMap.values()].map((semesterEntry) => {
      const gpaInfo = calculateWeightedGpa(
        semesterEntry.results.map((item) => ({
          credits: item.course.credits,
          grade: item.grade,
        }))
      );

      return {
        semester: semesterEntry.semester,
        gpa: gpaInfo.gpa,
        totalCredits: gpaInfo.totalCredits,
        gradedCourses: gpaInfo.gradedCourses,
        results: semesterEntry.results,
      };
    });

    const cumulativeGpa = calculateWeightedGpa(rows);

    return sendResponse(res, {
      success: true,
      data: {
        semesters,
        cumulative: {
          gpa: cumulativeGpa.gpa,
          totalCredits: cumulativeGpa.totalCredits,
          gradedCourses: cumulativeGpa.gradedCourses,
        },
      },
      message: 'Student results fetched successfully.',
      statusCode: 200,
    });
  } catch (error) {
    return next(error);
  }
}

async function getResultsByCourse(req, res, next) {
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
        message: 'You can only view results for your assigned courses.',
        statusCode: 403,
      });
    }

    const [rows] = await pool.query(
      `
      SELECT
        r.result_id,
        r.student_id,
        r.course_id,
        r.marks,
        r.grade,
        r.semester,
        r.created_at,
        r.updated_at,
        s.roll_number,
        s.name AS student_name,
        s.email AS student_email
      FROM results r
      INNER JOIN students s ON s.student_id = r.student_id
      WHERE r.course_id = ?
      ORDER BY r.semester DESC, s.name ASC
      `,
      [courseId]
    );

    return sendResponse(res, {
      success: true,
      data: {
        course: {
          id: course.course_id,
          courseName: course.course_name,
          credits: Number(course.credits),
          departmentId: course.department_id,
          departmentName: course.dept_name,
          facultyId: course.faculty_id,
          facultyName: course.faculty_name,
        },
        results: rows.map((row) => ({
          id: row.result_id,
          marks: Number(row.marks),
          grade: row.grade,
          gradePoint: getGradePoint(row.grade),
          semester: row.semester,
          student: {
            id: row.student_id,
            rollNumber: row.roll_number,
            name: row.student_name,
            email: row.student_email,
          },
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        })),
      },
      message: 'Course results fetched successfully.',
      statusCode: 200,
    });
  } catch (error) {
    return next(error);
  }
}

async function upsertResult(req, res, next) {
  try {
    const payload = parseResultPayload(req.body);
    const validationErrors = validateResultUpsertPayload(payload);

    if (hasValidationErrors(validationErrors)) {
      return sendResponse(res, {
        success: false,
        data: { errors: validationErrors },
        message: 'Validation failed.',
        statusCode: 422,
      });
    }

    const studentId = toInteger(payload.studentId);
    const courseId = toInteger(payload.courseId);
    const marks = toFloat(payload.marks);
    const grade = String(payload.grade).trim().toUpperCase();
    const semester = String(payload.semester).trim();

    const [studentRows] = await pool.query(
      `
      SELECT
        student_id,
        roll_number,
        name,
        email,
        is_active
      FROM students
      WHERE student_id = ?
      LIMIT 1
      `,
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

    const course = await getCourseById(courseId);

    if (!course) {
      return sendResponse(res, {
        success: false,
        data: { errors: { courseId: 'Course does not exist.' } },
        message: 'Validation failed.',
        statusCode: 422,
      });
    }

    if (req.user.role === 'faculty' && Number(course.faculty_id) !== Number(req.user.userId)) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'You can only publish results for your assigned courses.',
        statusCode: 403,
      });
    }

    const [enrollmentRows] = await pool.query(
      'SELECT enrollment_id FROM enrollments WHERE student_id = ? AND course_id = ? LIMIT 1',
      [studentId, courseId]
    );

    if (!enrollmentRows.length) {
      return sendResponse(res, {
        success: false,
        data: {
          errors: {
            studentId: 'Student is not enrolled in this course.',
          },
        },
        message: 'Validation failed.',
        statusCode: 422,
      });
    }

    const [upsertMeta] = await pool.query(
      `
      INSERT INTO results (student_id, course_id, marks, grade, semester)
      VALUES (?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        marks = VALUES(marks),
        grade = VALUES(grade),
        updated_at = CURRENT_TIMESTAMP
      `,
      [studentId, courseId, marks, grade, semester]
    );

    const [resultRows] = await pool.query(
      `
      SELECT
        r.result_id,
        r.student_id,
        r.course_id,
        r.marks,
        r.grade,
        r.semester,
        r.created_at,
        r.updated_at,
        s.roll_number,
        s.name AS student_name,
        s.email AS student_email,
        c.course_name,
        c.credits,
        c.department_id,
        d.dept_name,
        c.faculty_id,
        f.name AS faculty_name
      FROM results r
      INNER JOIN students s ON s.student_id = r.student_id
      INNER JOIN courses c ON c.course_id = r.course_id
      INNER JOIN departments d ON d.department_id = c.department_id
      INNER JOIN faculty f ON f.faculty_id = c.faculty_id
      WHERE r.student_id = ?
        AND r.course_id = ?
        AND r.semester = ?
      LIMIT 1
      `,
      [studentId, courseId, semester]
    );

    const result = resultRows[0];
    const created = Number(upsertMeta.insertId || 0) > 0;

    return sendResponse(res, {
      success: true,
      data: {
        id: result.result_id,
        marks: Number(result.marks),
        grade: result.grade,
        gradePoint: getGradePoint(result.grade),
        semester: result.semester,
        student: {
          id: result.student_id,
          rollNumber: result.roll_number,
          name: result.student_name,
          email: result.student_email,
        },
        course: {
          id: result.course_id,
          courseName: result.course_name,
          credits: Number(result.credits),
          departmentId: result.department_id,
          departmentName: result.dept_name,
          facultyId: result.faculty_id,
          facultyName: result.faculty_name,
        },
        createdAt: result.created_at,
        updatedAt: result.updated_at,
      },
      message: created ? 'Result created successfully.' : 'Result updated successfully.',
      statusCode: created ? 201 : 200,
    });
  } catch (error) {
    return next(error);
  }
}

async function getStudentGpa(req, res, next) {
  try {
    const studentId = toInteger(req.params.studentId);

    if (Number.isNaN(studentId) || studentId < 1) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Student ID must be a positive integer.',
        statusCode: 400,
      });
    }

    if (req.user.role === 'student' && Number(req.user.userId) !== studentId) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'You can only view your own GPA.',
        statusCode: 403,
      });
    }

    const [studentRows] = await pool.query(
      `
      SELECT
        student_id,
        roll_number,
        name,
        email,
        department_id,
        is_active
      FROM students
      WHERE student_id = ?
      LIMIT 1
      `,
      [studentId]
    );

    if (!studentRows.length) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Student not found.',
        statusCode: 404,
      });
    }

    const [rows] = await pool.query(
      `
      SELECT
        r.result_id,
        r.semester,
        r.marks,
        r.grade,
        c.course_id,
        c.course_name,
        c.credits
      FROM results r
      INNER JOIN courses c ON c.course_id = r.course_id
      WHERE r.student_id = ?
      ORDER BY r.semester DESC, c.course_name ASC
      `,
      [studentId]
    );

    const cumulative = calculateWeightedGpa(rows);

    const semesterMap = new Map();

    rows.forEach((row) => {
      const semesterKey = row.semester;
      const existing = semesterMap.get(semesterKey) || [];
      existing.push(row);
      semesterMap.set(semesterKey, existing);
    });

    const bySemester = [...semesterMap.entries()].map(([semester, semesterRows]) => {
      const semesterGpa = calculateWeightedGpa(semesterRows);

      return {
        semester,
        gpa: semesterGpa.gpa,
        totalCredits: semesterGpa.totalCredits,
        gradedCourses: semesterGpa.gradedCourses,
      };
    });

    return sendResponse(res, {
      success: true,
      data: {
        student: {
          id: studentRows[0].student_id,
          rollNumber: studentRows[0].roll_number,
          name: studentRows[0].name,
          email: studentRows[0].email,
          departmentId: studentRows[0].department_id,
          isActive: Boolean(studentRows[0].is_active),
        },
        cumulative: {
          gpa: cumulative.gpa,
          totalCredits: cumulative.totalCredits,
          gradedCourses: cumulative.gradedCourses,
        },
        bySemester,
      },
      message: 'GPA computed successfully.',
      statusCode: 200,
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getMyResults,
  getResultsByCourse,
  upsertResult,
  getStudentGpa,
};
