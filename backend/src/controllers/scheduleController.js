const pool = require('../config/db');
const { sendResponse } = require('../utils/response');

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEK_DAY_ORDER = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function formatLocalDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function toTimeValue(time) {
  const [hours = '0', minutes = '0'] = String(time).split(':');
  return Number(hours) * 60 + Number(minutes);
}

function parseScheduleSessions(scheduleInfo) {
  if (!scheduleInfo || String(scheduleInfo).trim() === '') {
    return [];
  }

  const segments = String(scheduleInfo)
    .split(/[;,]/)
    .map((segment) => segment.trim())
    .filter(Boolean);

  return segments
    .map((segment) => {
      const match = segment.match(
        /^(Sun|Mon|Tue|Wed|Thu|Fri|Sat)\s+([0-2]\d:[0-5]\d)\s*-\s*([0-2]\d:[0-5]\d)(?:\s*\|\s*(.+))?$/i
      );

      if (!match) {
        return null;
      }

      return {
        day: match[1][0].toUpperCase() + match[1].slice(1, 3).toLowerCase(),
        startTime: match[2],
        endTime: match[3],
        location: match[4] ? match[4].trim() : null,
        raw: segment,
      };
    })
    .filter(Boolean);
}

function getWeekWindow(referenceDate) {
  const start = new Date(referenceDate);
  start.setHours(0, 0, 0, 0);

  const currentDay = start.getDay();
  const mondayOffset = currentDay === 0 ? -6 : 1 - currentDay;
  start.setDate(start.getDate() + mondayOffset);

  const end = new Date(start);
  end.setDate(start.getDate() + 6);

  const dayDateMap = {};

  for (let i = 0; i < 7; i += 1) {
    const date = new Date(start);
    date.setDate(start.getDate() + i);
    dayDateMap[DAY_NAMES[date.getDay()]] = formatLocalDate(date);
  }

  return {
    startDate: formatLocalDate(start),
    endDate: formatLocalDate(end),
    dayDateMap,
  };
}

async function getUserCourses(user) {
  if (user.role === 'student') {
    const [rows] = await pool.query(
      `
      SELECT
        c.course_id,
        c.course_name,
        c.credits,
        c.schedule_info,
        c.department_id,
        d.dept_name,
        c.faculty_id,
        f.name AS faculty_name
      FROM enrollments e
      INNER JOIN courses c ON c.course_id = e.course_id
      INNER JOIN departments d ON d.department_id = c.department_id
      INNER JOIN faculty f ON f.faculty_id = c.faculty_id
      WHERE e.student_id = ?
      ORDER BY c.course_name ASC
      `,
      [user.userId]
    );

    return rows;
  }

  const [rows] = await pool.query(
    `
    SELECT
      c.course_id,
      c.course_name,
      c.credits,
      c.schedule_info,
      c.department_id,
      d.dept_name,
      c.faculty_id,
      f.name AS faculty_name,
      COUNT(e.enrollment_id) AS student_count
    FROM courses c
    INNER JOIN departments d ON d.department_id = c.department_id
    INNER JOIN faculty f ON f.faculty_id = c.faculty_id
    LEFT JOIN enrollments e ON e.course_id = c.course_id
    WHERE c.faculty_id = ?
    GROUP BY c.course_id
    ORDER BY c.course_name ASC
    `,
    [user.userId]
  );

  return rows;
}

function buildScheduleItems(courseRows, dayDateMap, options = {}) {
  const includeStudentCount = Boolean(options.includeStudentCount);
  const items = [];

  courseRows.forEach((course) => {
    const sessions = parseScheduleSessions(course.schedule_info);

    sessions.forEach((session) => {
      const sessionDate = dayDateMap ? dayDateMap[session.day] : null;

      items.push({
        date: sessionDate,
        day: session.day,
        startTime: session.startTime,
        endTime: session.endTime,
        location: session.location,
        teacherName: course.faculty_name,
        studentCount: includeStudentCount ? Number(course.student_count || 0) : null,
        course: {
          id: course.course_id,
          courseName: course.course_name,
          credits: Number(course.credits),
          departmentId: course.department_id,
          departmentName: course.dept_name,
          facultyId: course.faculty_id,
          facultyName: course.faculty_name,
        },
        rawSchedule: session.raw,
      });
    });
  });

  return items.sort((a, b) => {
    if (a.date && b.date && a.date !== b.date) {
      return a.date.localeCompare(b.date);
    }

    const startDiff = toTimeValue(a.startTime) - toTimeValue(b.startTime);
    if (startDiff !== 0) {
      return startDiff;
    }

    return String(a.course.courseName).localeCompare(String(b.course.courseName));
  });
}

async function getTodaySchedule(req, res, next) {
  try {
    const today = new Date();
    const todayName = DAY_NAMES[today.getDay()];
    const todayDate = formatLocalDate(today);

    const courseRows = await getUserCourses(req.user);

    const classes = buildScheduleItems(courseRows, { [todayName]: todayDate }, {
      includeStudentCount: req.user.role === 'faculty',
    })
      .filter((item) => item.day === todayName)
      .map((item) => ({
        ...item,
        date: todayDate,
      }));

    return sendResponse(res, {
      success: true,
      data: {
        date: todayDate,
        day: todayName,
        classes,
      },
      message: 'Today schedule fetched successfully.',
      statusCode: 200,
    });
  } catch (error) {
    return next(error);
  }
}

async function getWeekSchedule(req, res, next) {
  try {
    const weekWindow = getWeekWindow(new Date());
    const courseRows = await getUserCourses(req.user);

    const items = buildScheduleItems(courseRows, weekWindow.dayDateMap, {
      includeStudentCount: req.user.role === 'faculty',
    });

    const classesByDay = WEEK_DAY_ORDER.map((day) => ({
      day,
      date: weekWindow.dayDateMap[day],
      classes: items.filter((item) => item.day === day),
    }));

    return sendResponse(res, {
      success: true,
      data: {
        week: {
          startDate: weekWindow.startDate,
          endDate: weekWindow.endDate,
        },
        days: classesByDay,
      },
      message: 'Week schedule fetched successfully.',
      statusCode: 200,
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getTodaySchedule,
  getWeekSchedule,
};
