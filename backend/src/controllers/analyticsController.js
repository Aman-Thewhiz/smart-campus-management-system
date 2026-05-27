const pool = require('../config/db');
const { sendResponse } = require('../utils/response');

function toDateOnly(value) {
  return value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10);
}

function toFixedNumber(value, digits = 2) {
  const parsed = Number(value || 0);
  return Number(parsed.toFixed(digits));
}

function getGradeCaseExpression() {
  return `
    CASE UPPER(r.grade)
      WHEN 'A+' THEN 10
      WHEN 'A' THEN 9
      WHEN 'A-' THEN 8.7
      WHEN 'B+' THEN 8.3
      WHEN 'B' THEN 8
      WHEN 'B-' THEN 7
      WHEN 'C+' THEN 6.3
      WHEN 'C' THEN 6
      WHEN 'C-' THEN 5
      WHEN 'D' THEN 4
      WHEN 'F' THEN 0
      ELSE 0
    END
  `;
}

  function createLastNDatesMap(days) {
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);

  const entries = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const date = new Date(today);
    date.setUTCDate(today.getUTCDate() - offset);
    entries.push({
      date: date.toISOString().slice(0, 10),
      totalSessions: 0,
      attendedSessions: 0,
      attendanceRate: 0,
    });
  }

  return entries;
}

async function getAnalyticsOverview(req, res, next) {
  try {
    const gradeCase = getGradeCaseExpression();

    const [studentCountRows] = await pool.query(
      'SELECT COUNT(*) AS total_students FROM students WHERE is_active = 1'
    );
    const [facultyCountRows] = await pool.query(
      'SELECT COUNT(*) AS total_faculty FROM faculty WHERE is_active = 1'
    );
    const [courseCountRows] = await pool.query('SELECT COUNT(*) AS total_courses FROM courses');
    const [departmentCountRows] = await pool.query(
      'SELECT COUNT(*) AS total_departments FROM departments'
    );
    const [attendanceRows] = await pool.query(
      `
      SELECT
        COUNT(*) AS total_sessions,
        SUM(CASE WHEN status IN ('present', 'late') THEN 1 ELSE 0 END) AS attended_sessions
      FROM attendance
      `
    );
    const [avgGpaRows] = await pool.query(
      `
      SELECT AVG(student_gpa) AS average_gpa
      FROM (
        SELECT
          s.student_id,
          COALESCE(
            SUM((${gradeCase}) * c.credits) / NULLIF(SUM(c.credits), 0),
            0
          ) AS student_gpa
        FROM students s
        LEFT JOIN results r ON r.student_id = s.student_id
        LEFT JOIN courses c ON c.course_id = r.course_id
        WHERE s.is_active = 1
        GROUP BY s.student_id
      ) gpa_by_student
      `
    );
    const [noticeCountRows] = await pool.query('SELECT COUNT(*) AS active_notices FROM notices');
    const [hostelCountRows] = await pool.query(
      'SELECT COUNT(*) AS hostel_occupancy_count FROM hostels'
    );

    const totalSessions = Number(attendanceRows[0].total_sessions || 0);
    const attendedSessions = Number(attendanceRows[0].attended_sessions || 0);
    const overallAttendanceRate = totalSessions
      ? toFixedNumber((attendedSessions / totalSessions) * 100)
      : 0;

    return sendResponse(res, {
      success: true,
      data: {
        totalStudents: Number(studentCountRows[0].total_students || 0),
        totalFaculty: Number(facultyCountRows[0].total_faculty || 0),
        totalCourses: Number(courseCountRows[0].total_courses || 0),
        totalDepartments: Number(departmentCountRows[0].total_departments || 0),
        overallAttendanceRate,
        averageGpa: toFixedNumber(avgGpaRows[0].average_gpa || 0),
        activeNoticesCount: Number(noticeCountRows[0].active_notices || 0),
        currentHostelOccupancyCount: Number(hostelCountRows[0].hostel_occupancy_count || 0),
      },
      message: 'Analytics overview fetched successfully.',
      statusCode: 200,
    });
  } catch (error) {
    return next(error);
  }
}

async function getAttendanceTrend(req, res, next) {
  try {
    const [rows] = await pool.query(
      `
      SELECT
        date,
        COUNT(*) AS total_sessions,
        SUM(CASE WHEN status IN ('present', 'late') THEN 1 ELSE 0 END) AS attended_sessions
      FROM attendance
      WHERE date >= DATE_SUB(CURDATE(), INTERVAL 29 DAY)
      GROUP BY date
      ORDER BY date ASC
      `
    );

    const trend = createLastNDatesMap(30);
    const trendByDate = new Map(trend.map((entry) => [entry.date, entry]));

    rows.forEach((row) => {
      const date = toDateOnly(row.date);
      const existing = trendByDate.get(date);

      if (!existing) {
        return;
      }

      const totalSessions = Number(row.total_sessions || 0);
      const attendedSessions = Number(row.attended_sessions || 0);

      existing.totalSessions = totalSessions;
      existing.attendedSessions = attendedSessions;
      existing.attendanceRate = totalSessions
        ? toFixedNumber((attendedSessions / totalSessions) * 100)
        : 0;
    });

    return sendResponse(res, {
      success: true,
      data: trend,
      message: 'Attendance trend fetched successfully.',
      statusCode: 200,
    });
  } catch (error) {
    return next(error);
  }
}

async function getDepartmentStats(req, res, next) {
  try {
    const [rows] = await pool.query(
      `
      SELECT
        d.department_id,
        d.dept_name,
        COALESCE(s.student_count, 0) AS student_count,
        COALESCE(f.faculty_count, 0) AS faculty_count,
        COALESCE(c.course_count, 0) AS course_count,
        COALESCE(
          ROUND((att.attended_sessions / NULLIF(att.total_sessions, 0)) * 100, 2),
          0
        ) AS average_attendance_rate
      FROM departments d
      LEFT JOIN (
        SELECT department_id, COUNT(*) AS student_count
        FROM students
        WHERE is_active = 1
        GROUP BY department_id
      ) s ON s.department_id = d.department_id
      LEFT JOIN (
        SELECT department_id, COUNT(*) AS faculty_count
        FROM faculty
        WHERE is_active = 1
        GROUP BY department_id
      ) f ON f.department_id = d.department_id
      LEFT JOIN (
        SELECT department_id, COUNT(*) AS course_count
        FROM courses
        GROUP BY department_id
      ) c ON c.department_id = d.department_id
      LEFT JOIN (
        SELECT
          c.department_id,
          COUNT(a.attendance_id) AS total_sessions,
          SUM(CASE WHEN a.status IN ('present', 'late') THEN 1 ELSE 0 END) AS attended_sessions
        FROM attendance a
        INNER JOIN courses c ON c.course_id = a.course_id
        GROUP BY c.department_id
      ) att ON att.department_id = d.department_id
      ORDER BY d.department_id ASC
      `
    );

    return sendResponse(res, {
      success: true,
      data: rows.map((row) => ({
        departmentId: row.department_id,
        departmentName: row.dept_name,
        studentCount: Number(row.student_count || 0),
        facultyCount: Number(row.faculty_count || 0),
        courseCount: Number(row.course_count || 0),
        averageAttendanceRate: toFixedNumber(row.average_attendance_rate || 0),
      })),
      message: 'Department analytics fetched successfully.',
      statusCode: 200,
    });
  } catch (error) {
    return next(error);
  }
}

async function getTopPerformers(req, res, next) {
  try {
    const gradeCase = getGradeCaseExpression();

    const [studentRows] = await pool.query(
      `
      SELECT
        s.student_id,
        s.roll_number,
        s.name,
        s.email,
        s.department_id,
        d.dept_name,
        COALESCE(
          ROUND(SUM((${gradeCase}) * c.credits) / NULLIF(SUM(c.credits), 0), 2),
          0
        ) AS gpa,
        COUNT(r.result_id) AS graded_records
      FROM students s
      INNER JOIN departments d ON d.department_id = s.department_id
      LEFT JOIN results r ON r.student_id = s.student_id
      LEFT JOIN courses c ON c.course_id = r.course_id
      WHERE s.is_active = 1
      GROUP BY s.student_id
      HAVING graded_records > 0
      ORDER BY gpa DESC, s.name ASC
      LIMIT 5
      `
    );

    const [courseRows] = await pool.query(
      `
      SELECT
        c.course_id,
        c.course_name,
        c.department_id,
        d.dept_name,
        c.faculty_id,
        f.name AS faculty_name,
        COUNT(a.attendance_id) AS total_sessions,
        SUM(CASE WHEN a.status IN ('present', 'late') THEN 1 ELSE 0 END) AS attended_sessions,
        COALESCE(
          ROUND(
            (SUM(CASE WHEN a.status IN ('present', 'late') THEN 1 ELSE 0 END) / NULLIF(COUNT(a.attendance_id), 0)) * 100,
            2
          ),
          0
        ) AS attendance_rate
      FROM courses c
      INNER JOIN departments d ON d.department_id = c.department_id
      INNER JOIN faculty f ON f.faculty_id = c.faculty_id
      LEFT JOIN attendance a ON a.course_id = c.course_id
      GROUP BY c.course_id
      HAVING total_sessions > 0
      ORDER BY attendance_rate DESC, total_sessions DESC, c.course_name ASC
      LIMIT 5
      `
    );

    return sendResponse(res, {
      success: true,
      data: {
        topStudents: studentRows.map((row) => ({
          id: row.student_id,
          rollNumber: row.roll_number,
          name: row.name,
          email: row.email,
          departmentId: row.department_id,
          departmentName: row.dept_name,
          gpa: toFixedNumber(row.gpa || 0),
          gradedRecords: Number(row.graded_records || 0),
        })),
        topCourses: courseRows.map((row) => ({
          id: row.course_id,
          courseName: row.course_name,
          departmentId: row.department_id,
          departmentName: row.dept_name,
          facultyId: row.faculty_id,
          facultyName: row.faculty_name,
          totalSessions: Number(row.total_sessions || 0),
          attendedSessions: Number(row.attended_sessions || 0),
          attendanceRate: toFixedNumber(row.attendance_rate || 0),
        })),
      },
      message: 'Top performers fetched successfully.',
      statusCode: 200,
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getAnalyticsOverview,
  getAttendanceTrend,
  getDepartmentStats,
  getTopPerformers,
};
