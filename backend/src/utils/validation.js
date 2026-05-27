const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ATTENDANCE_STATUSES = ['present', 'absent', 'late'];
const GRADE_VALUES = ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D', 'F'];
const NOTICE_TARGET_ROLES = ['all', 'student', 'faculty'];
const LIBRARY_STATUSES = ['borrowed', 'returned', 'overdue'];

function addValidationError(errors, field, message) {
  errors[field] = message;
}

function hasValidationErrors(errors) {
  return Object.keys(errors).length > 0;
}

function isBlank(value) {
  return value === undefined || value === null || String(value).trim() === '';
}

function getBodyValue(body, candidateKeys) {
  for (const key of candidateKeys) {
    if (body[key] !== undefined) {
      return body[key];
    }
  }

  return undefined;
}

function toInteger(value) {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }

  const parsed = Number(value);

  if (!Number.isInteger(parsed)) {
    return NaN;
  }

  return parsed;
}

function toFloat(value) {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }

  const parsed = Number(value);

  if (!Number.isFinite(parsed)) {
    return NaN;
  }

  return parsed;
}

function isValidISODateString(value) {
  if (typeof value !== 'string') {
    return false;
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime());
}

function isValidTimeString(value) {
  if (typeof value !== 'string') {
    return false;
  }

  return /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(value.trim());
}

function parseStudentPayload(body) {
  return {
    rollNumber: getBodyValue(body, ['rollNumber', 'roll_number']),
    name: getBodyValue(body, ['name']),
    email: getBodyValue(body, ['email']),
    phone: getBodyValue(body, ['phone']),
    departmentId: getBodyValue(body, ['departmentId', 'department_id']),
    isActive: getBodyValue(body, ['isActive', 'is_active']),
  };
}

function parseFacultyPayload(body) {
  return {
    name: getBodyValue(body, ['name']),
    email: getBodyValue(body, ['email']),
    departmentId: getBodyValue(body, ['departmentId', 'department_id']),
    isActive: getBodyValue(body, ['isActive', 'is_active']),
  };
}

function parseDepartmentPayload(body) {
  return {
    deptName: getBodyValue(body, ['deptName', 'dept_name']),
  };
}

function parseCoursePayload(body) {
  return {
    courseName: getBodyValue(body, ['courseName', 'course_name']),
    departmentId: getBodyValue(body, ['departmentId', 'department_id']),
    facultyId: getBodyValue(body, ['facultyId', 'faculty_id']),
    credits: getBodyValue(body, ['credits']),
    scheduleInfo: getBodyValue(body, ['scheduleInfo', 'schedule_info']),
  };
}

function parseEnrollmentPayload(body) {
  return {
    studentId: getBodyValue(body, ['studentId', 'student_id']),
    courseId: getBodyValue(body, ['courseId', 'course_id']),
  };
}

function parseAttendanceMarkPayload(body) {
  return {
    courseId: getBodyValue(body, ['courseId', 'course_id']),
    date: getBodyValue(body, ['date']),
    records: getBodyValue(body, ['records']),
  };
}

function parseResultPayload(body) {
  return {
    studentId: getBodyValue(body, ['studentId', 'student_id']),
    courseId: getBodyValue(body, ['courseId', 'course_id']),
    marks: getBodyValue(body, ['marks']),
    grade: getBodyValue(body, ['grade']),
    semester: getBodyValue(body, ['semester']),
  };
}

function parseNoticePayload(body) {
  return {
    title: getBodyValue(body, ['title']),
    body: getBodyValue(body, ['body']),
    targetRole: getBodyValue(body, ['targetRole', 'target_role']),
  };
}

function parseHostelPayload(body) {
  return {
    studentId: getBodyValue(body, ['studentId', 'student_id']),
    roomNumber: getBodyValue(body, ['roomNumber', 'room_number']),
    building: getBodyValue(body, ['building']),
    checkInDate: getBodyValue(body, ['checkInDate', 'check_in_date']),
  };
}

function parseLibraryBorrowPayload(body) {
  return {
    studentId: getBodyValue(body, ['studentId', 'student_id']),
    bookTitle: getBodyValue(body, ['bookTitle', 'book_title']),
    borrowDate: getBodyValue(body, ['borrowDate', 'borrow_date']),
    dueDate: getBodyValue(body, ['dueDate', 'due_date']),
    returnDate: getBodyValue(body, ['returnDate', 'return_date']),
    status: getBodyValue(body, ['status']),
  };
}

function parseTransportPayload(body) {
  return {
    routeName: getBodyValue(body, ['routeName', 'route_name']),
    departureTime: getBodyValue(body, ['departureTime', 'departure_time']),
    stopList: getBodyValue(body, ['stopList', 'stop_list']),
  };
}

function validateLoginPayload(payload) {
  const errors = {};

  if (isBlank(payload.email)) {
    addValidationError(errors, 'email', 'Email is required.');
  } else if (!EMAIL_REGEX.test(payload.email)) {
    addValidationError(errors, 'email', 'Email format is invalid.');
  }

  if (isBlank(payload.password)) {
    addValidationError(errors, 'password', 'Password is required.');
  }

  if (isBlank(payload.role)) {
    addValidationError(errors, 'role', 'Role is required.');
  } else if (!['student', 'faculty', 'admin'].includes(payload.role)) {
    addValidationError(errors, 'role', 'Role must be student, faculty, or admin.');
  }

  return errors;
}

function validateChangePasswordPayload(payload) {
  const errors = {};

  if (isBlank(payload.currentPassword)) {
    addValidationError(errors, 'currentPassword', 'Current password is required.');
  }

  if (isBlank(payload.newPassword)) {
    addValidationError(errors, 'newPassword', 'New password is required.');
  } else if (String(payload.newPassword).length < 6) {
    addValidationError(errors, 'newPassword', 'New password must be at least 6 characters.');
  }

  return errors;
}

function validateStudentCreatePayload(payload) {
  const errors = {};

  if (isBlank(payload.rollNumber)) {
    addValidationError(errors, 'rollNumber', 'Roll number is required.');
  }

  if (isBlank(payload.name)) {
    addValidationError(errors, 'name', 'Name is required.');
  }

  if (isBlank(payload.email)) {
    addValidationError(errors, 'email', 'Email is required.');
  } else if (!EMAIL_REGEX.test(payload.email)) {
    addValidationError(errors, 'email', 'Email format is invalid.');
  }

  if (!isBlank(payload.phone) && String(payload.phone).length > 20) {
    addValidationError(errors, 'phone', 'Phone must be 20 characters or fewer.');
  }

  const departmentId = toInteger(payload.departmentId);
  if (departmentId === undefined) {
    addValidationError(errors, 'departmentId', 'Department ID is required.');
  } else if (Number.isNaN(departmentId) || departmentId < 1) {
    addValidationError(errors, 'departmentId', 'Department ID must be a positive integer.');
  }

  return errors;
}

function validateStudentUpdatePayload(payload, rawBody) {
  const errors = {};
  const forbiddenPasswordFields = ['password', 'newPassword', 'password_hash'];

  for (const key of forbiddenPasswordFields) {
    if (rawBody[key] !== undefined) {
      addValidationError(errors, key, 'Password updates are not allowed on this route.');
    }
  }

  const hasAnyField =
    payload.rollNumber !== undefined ||
    payload.name !== undefined ||
    payload.email !== undefined ||
    payload.phone !== undefined ||
    payload.departmentId !== undefined ||
    payload.isActive !== undefined;

  if (!hasAnyField) {
    addValidationError(errors, 'body', 'At least one updatable field is required.');
  }

  if (payload.email !== undefined && !EMAIL_REGEX.test(payload.email)) {
    addValidationError(errors, 'email', 'Email format is invalid.');
  }

  if (payload.phone !== undefined && !isBlank(payload.phone) && String(payload.phone).length > 20) {
    addValidationError(errors, 'phone', 'Phone must be 20 characters or fewer.');
  }

  if (payload.departmentId !== undefined) {
    const departmentId = toInteger(payload.departmentId);
    if (Number.isNaN(departmentId) || departmentId < 1) {
      addValidationError(errors, 'departmentId', 'Department ID must be a positive integer.');
    }
  }

  if (payload.isActive !== undefined && ![0, 1, '0', '1', true, false].includes(payload.isActive)) {
    addValidationError(errors, 'isActive', 'isActive must be a boolean or 0/1 value.');
  }

  return errors;
}

function validateFacultyCreatePayload(payload) {
  const errors = {};

  if (isBlank(payload.name)) {
    addValidationError(errors, 'name', 'Name is required.');
  }

  if (isBlank(payload.email)) {
    addValidationError(errors, 'email', 'Email is required.');
  } else if (!EMAIL_REGEX.test(payload.email)) {
    addValidationError(errors, 'email', 'Email format is invalid.');
  }

  const departmentId = toInteger(payload.departmentId);
  if (departmentId === undefined) {
    addValidationError(errors, 'departmentId', 'Department ID is required.');
  } else if (Number.isNaN(departmentId) || departmentId < 1) {
    addValidationError(errors, 'departmentId', 'Department ID must be a positive integer.');
  }

  return errors;
}

function validateFacultyUpdatePayload(payload, rawBody) {
  const errors = {};
  const forbiddenPasswordFields = ['password', 'newPassword', 'password_hash'];

  for (const key of forbiddenPasswordFields) {
    if (rawBody[key] !== undefined) {
      addValidationError(errors, key, 'Password updates are not allowed on this route.');
    }
  }

  const hasAnyField =
    payload.name !== undefined ||
    payload.email !== undefined ||
    payload.departmentId !== undefined ||
    payload.isActive !== undefined;

  if (!hasAnyField) {
    addValidationError(errors, 'body', 'At least one updatable field is required.');
  }

  if (payload.email !== undefined && !EMAIL_REGEX.test(payload.email)) {
    addValidationError(errors, 'email', 'Email format is invalid.');
  }

  if (payload.departmentId !== undefined) {
    const departmentId = toInteger(payload.departmentId);
    if (Number.isNaN(departmentId) || departmentId < 1) {
      addValidationError(errors, 'departmentId', 'Department ID must be a positive integer.');
    }
  }

  if (payload.isActive !== undefined && ![0, 1, '0', '1', true, false].includes(payload.isActive)) {
    addValidationError(errors, 'isActive', 'isActive must be a boolean or 0/1 value.');
  }

  return errors;
}

function validateDepartmentPayload(payload) {
  const errors = {};

  if (isBlank(payload.deptName)) {
    addValidationError(errors, 'deptName', 'Department name is required.');
  }

  return errors;
}

function validateCourseCreatePayload(payload) {
  const errors = {};

  if (isBlank(payload.courseName)) {
    addValidationError(errors, 'courseName', 'Course name is required.');
  }

  const departmentId = toInteger(payload.departmentId);
  if (departmentId === undefined) {
    addValidationError(errors, 'departmentId', 'Department ID is required.');
  } else if (Number.isNaN(departmentId) || departmentId < 1) {
    addValidationError(errors, 'departmentId', 'Department ID must be a positive integer.');
  }

  const facultyId = toInteger(payload.facultyId);
  if (facultyId === undefined) {
    addValidationError(errors, 'facultyId', 'Faculty ID is required.');
  } else if (Number.isNaN(facultyId) || facultyId < 1) {
    addValidationError(errors, 'facultyId', 'Faculty ID must be a positive integer.');
  }

  const credits = toInteger(payload.credits);
  if (credits === undefined) {
    addValidationError(errors, 'credits', 'Credits are required.');
  } else if (Number.isNaN(credits) || credits < 1 || credits > 10) {
    addValidationError(errors, 'credits', 'Credits must be an integer between 1 and 10.');
  }

  if (payload.scheduleInfo !== undefined && String(payload.scheduleInfo).trim().length > 500) {
    addValidationError(errors, 'scheduleInfo', 'Schedule info must be 500 characters or fewer.');
  }

  return errors;
}

function validateCourseUpdatePayload(payload) {
  const errors = {};

  const hasAnyField =
    payload.courseName !== undefined ||
    payload.departmentId !== undefined ||
    payload.facultyId !== undefined ||
    payload.credits !== undefined ||
    payload.scheduleInfo !== undefined;

  if (!hasAnyField) {
    addValidationError(errors, 'body', 'At least one updatable field is required.');
  }

  if (payload.courseName !== undefined && isBlank(payload.courseName)) {
    addValidationError(errors, 'courseName', 'Course name cannot be empty.');
  }

  if (payload.departmentId !== undefined) {
    const departmentId = toInteger(payload.departmentId);
    if (Number.isNaN(departmentId) || departmentId < 1) {
      addValidationError(errors, 'departmentId', 'Department ID must be a positive integer.');
    }
  }

  if (payload.facultyId !== undefined) {
    const facultyId = toInteger(payload.facultyId);
    if (Number.isNaN(facultyId) || facultyId < 1) {
      addValidationError(errors, 'facultyId', 'Faculty ID must be a positive integer.');
    }
  }

  if (payload.credits !== undefined) {
    const credits = toInteger(payload.credits);
    if (Number.isNaN(credits) || credits < 1 || credits > 10) {
      addValidationError(errors, 'credits', 'Credits must be an integer between 1 and 10.');
    }
  }

  if (payload.scheduleInfo !== undefined && String(payload.scheduleInfo).trim().length > 500) {
    addValidationError(errors, 'scheduleInfo', 'Schedule info must be 500 characters or fewer.');
  }

  return errors;
}

function validateEnrollmentCreatePayload(payload) {
  const errors = {};

  const studentId = toInteger(payload.studentId);
  if (studentId === undefined) {
    addValidationError(errors, 'studentId', 'Student ID is required.');
  } else if (Number.isNaN(studentId) || studentId < 1) {
    addValidationError(errors, 'studentId', 'Student ID must be a positive integer.');
  }

  const courseId = toInteger(payload.courseId);
  if (courseId === undefined) {
    addValidationError(errors, 'courseId', 'Course ID is required.');
  } else if (Number.isNaN(courseId) || courseId < 1) {
    addValidationError(errors, 'courseId', 'Course ID must be a positive integer.');
  }

  return errors;
}

function validateAttendanceMarkPayload(payload) {
  const errors = {};

  const courseId = toInteger(payload.courseId);
  if (courseId === undefined) {
    addValidationError(errors, 'courseId', 'Course ID is required.');
  } else if (Number.isNaN(courseId) || courseId < 1) {
    addValidationError(errors, 'courseId', 'Course ID must be a positive integer.');
  }

  if (isBlank(payload.date)) {
    addValidationError(errors, 'date', 'Date is required in YYYY-MM-DD format.');
  } else if (!isValidISODateString(String(payload.date))) {
    addValidationError(errors, 'date', 'Date must be a valid YYYY-MM-DD value.');
  }

  if (!Array.isArray(payload.records) || payload.records.length === 0) {
    addValidationError(errors, 'records', 'At least one attendance record is required.');
    return errors;
  }

  const seenStudentIds = new Set();

  payload.records.forEach((record, index) => {
    const studentId = toInteger(record?.studentId ?? record?.student_id);
    const status = record?.status;

    if (studentId === undefined || Number.isNaN(studentId) || studentId < 1) {
      addValidationError(
        errors,
        `records[${index}].studentId`,
        'studentId must be a positive integer.'
      );
    } else if (seenStudentIds.has(studentId)) {
      addValidationError(
        errors,
        `records[${index}].studentId`,
        'Duplicate studentId in records is not allowed.'
      );
    } else {
      seenStudentIds.add(studentId);
    }

    if (isBlank(status)) {
      addValidationError(errors, `records[${index}].status`, 'status is required.');
    } else if (!ATTENDANCE_STATUSES.includes(String(status).toLowerCase())) {
      addValidationError(
        errors,
        `records[${index}].status`,
        'status must be one of present, absent, or late.'
      );
    }
  });

  return errors;
}

function validateResultUpsertPayload(payload) {
  const errors = {};

  const studentId = toInteger(payload.studentId);
  if (studentId === undefined) {
    addValidationError(errors, 'studentId', 'Student ID is required.');
  } else if (Number.isNaN(studentId) || studentId < 1) {
    addValidationError(errors, 'studentId', 'Student ID must be a positive integer.');
  }

  const courseId = toInteger(payload.courseId);
  if (courseId === undefined) {
    addValidationError(errors, 'courseId', 'Course ID is required.');
  } else if (Number.isNaN(courseId) || courseId < 1) {
    addValidationError(errors, 'courseId', 'Course ID must be a positive integer.');
  }

  const marks = toFloat(payload.marks);
  if (marks === undefined) {
    addValidationError(errors, 'marks', 'Marks are required.');
  } else if (Number.isNaN(marks) || marks < 0 || marks > 100) {
    addValidationError(errors, 'marks', 'Marks must be a number between 0 and 100.');
  }

  if (isBlank(payload.grade)) {
    addValidationError(errors, 'grade', 'Grade is required.');
  } else if (!GRADE_VALUES.includes(String(payload.grade).toUpperCase())) {
    addValidationError(
      errors,
      'grade',
      'Grade must be one of A+, A, A-, B+, B, B-, C+, C, C-, D, F.'
    );
  }

  if (isBlank(payload.semester)) {
    addValidationError(errors, 'semester', 'Semester is required.');
  } else if (String(payload.semester).trim().length > 20) {
    addValidationError(errors, 'semester', 'Semester must be 20 characters or fewer.');
  }

  return errors;
}

function validateNoticeCreatePayload(payload) {
  const errors = {};

  if (isBlank(payload.title)) {
    addValidationError(errors, 'title', 'Title is required.');
  } else if (String(payload.title).trim().length > 200) {
    addValidationError(errors, 'title', 'Title must be 200 characters or fewer.');
  }

  if (isBlank(payload.body)) {
    addValidationError(errors, 'body', 'Body is required.');
  }

  if (isBlank(payload.targetRole)) {
    addValidationError(errors, 'targetRole', 'targetRole is required.');
  } else if (!NOTICE_TARGET_ROLES.includes(String(payload.targetRole).toLowerCase())) {
    addValidationError(errors, 'targetRole', 'targetRole must be all, student, or faculty.');
  }

  return errors;
}

function validateNoticeUpdatePayload(payload) {
  const errors = {};

  const hasAnyField =
    payload.title !== undefined || payload.body !== undefined || payload.targetRole !== undefined;

  if (!hasAnyField) {
    addValidationError(errors, 'body', 'At least one updatable field is required.');
  }

  if (payload.title !== undefined) {
    if (isBlank(payload.title)) {
      addValidationError(errors, 'title', 'Title cannot be empty.');
    } else if (String(payload.title).trim().length > 200) {
      addValidationError(errors, 'title', 'Title must be 200 characters or fewer.');
    }
  }

  if (payload.body !== undefined && isBlank(payload.body)) {
    addValidationError(errors, 'body', 'Body cannot be empty.');
  }

  if (payload.targetRole !== undefined) {
    if (isBlank(payload.targetRole)) {
      addValidationError(errors, 'targetRole', 'targetRole cannot be empty.');
    } else if (!NOTICE_TARGET_ROLES.includes(String(payload.targetRole).toLowerCase())) {
      addValidationError(errors, 'targetRole', 'targetRole must be all, student, or faculty.');
    }
  }

  return errors;
}

function validateHostelCreatePayload(payload) {
  const errors = {};

  const studentId = toInteger(payload.studentId);
  if (studentId === undefined) {
    addValidationError(errors, 'studentId', 'Student ID is required.');
  } else if (Number.isNaN(studentId) || studentId < 1) {
    addValidationError(errors, 'studentId', 'Student ID must be a positive integer.');
  }

  if (isBlank(payload.roomNumber)) {
    addValidationError(errors, 'roomNumber', 'Room number is required.');
  } else if (String(payload.roomNumber).trim().length > 50) {
    addValidationError(errors, 'roomNumber', 'Room number must be 50 characters or fewer.');
  }

  if (isBlank(payload.building)) {
    addValidationError(errors, 'building', 'Building is required.');
  } else if (String(payload.building).trim().length > 120) {
    addValidationError(errors, 'building', 'Building must be 120 characters or fewer.');
  }

  if (isBlank(payload.checkInDate)) {
    addValidationError(errors, 'checkInDate', 'checkInDate is required.');
  } else if (!isValidISODateString(String(payload.checkInDate))) {
    addValidationError(errors, 'checkInDate', 'checkInDate must be a valid YYYY-MM-DD value.');
  }

  return errors;
}

function validateHostelUpdatePayload(payload) {
  const errors = {};

  const hasAnyField =
    payload.roomNumber !== undefined ||
    payload.building !== undefined ||
    payload.checkInDate !== undefined;

  if (!hasAnyField) {
    addValidationError(errors, 'body', 'At least one updatable field is required.');
  }

  if (payload.roomNumber !== undefined) {
    if (isBlank(payload.roomNumber)) {
      addValidationError(errors, 'roomNumber', 'Room number cannot be empty.');
    } else if (String(payload.roomNumber).trim().length > 50) {
      addValidationError(errors, 'roomNumber', 'Room number must be 50 characters or fewer.');
    }
  }

  if (payload.building !== undefined) {
    if (isBlank(payload.building)) {
      addValidationError(errors, 'building', 'Building cannot be empty.');
    } else if (String(payload.building).trim().length > 120) {
      addValidationError(errors, 'building', 'Building must be 120 characters or fewer.');
    }
  }

  if (payload.checkInDate !== undefined) {
    if (isBlank(payload.checkInDate)) {
      addValidationError(errors, 'checkInDate', 'checkInDate cannot be empty.');
    } else if (!isValidISODateString(String(payload.checkInDate))) {
      addValidationError(errors, 'checkInDate', 'checkInDate must be a valid YYYY-MM-DD value.');
    }
  }

  return errors;
}

function validateLibraryCreatePayload(payload) {
  const errors = {};

  const studentId = toInteger(payload.studentId);
  if (studentId === undefined) {
    addValidationError(errors, 'studentId', 'Student ID is required.');
  } else if (Number.isNaN(studentId) || studentId < 1) {
    addValidationError(errors, 'studentId', 'Student ID must be a positive integer.');
  }

  if (isBlank(payload.bookTitle)) {
    addValidationError(errors, 'bookTitle', 'bookTitle is required.');
  } else if (String(payload.bookTitle).trim().length > 255) {
    addValidationError(errors, 'bookTitle', 'bookTitle must be 255 characters or fewer.');
  }

  if (isBlank(payload.borrowDate)) {
    addValidationError(errors, 'borrowDate', 'borrowDate is required.');
  } else if (!isValidISODateString(String(payload.borrowDate))) {
    addValidationError(errors, 'borrowDate', 'borrowDate must be a valid YYYY-MM-DD value.');
  }

  if (isBlank(payload.dueDate)) {
    addValidationError(errors, 'dueDate', 'dueDate is required.');
  } else if (!isValidISODateString(String(payload.dueDate))) {
    addValidationError(errors, 'dueDate', 'dueDate must be a valid YYYY-MM-DD value.');
  }

  if (
    !isBlank(payload.borrowDate) &&
    !isBlank(payload.dueDate) &&
    isValidISODateString(String(payload.borrowDate)) &&
    isValidISODateString(String(payload.dueDate)) &&
    String(payload.dueDate) < String(payload.borrowDate)
  ) {
    addValidationError(errors, 'dueDate', 'dueDate must be on or after borrowDate.');
  }

  if (payload.status !== undefined && !LIBRARY_STATUSES.includes(String(payload.status).toLowerCase())) {
    addValidationError(errors, 'status', 'status must be borrowed, returned, or overdue.');
  }

  return errors;
}

function validateLibraryReturnPayload(payload) {
  const errors = {};

  if (payload.returnDate !== undefined) {
    if (isBlank(payload.returnDate)) {
      addValidationError(errors, 'returnDate', 'returnDate cannot be empty.');
    } else if (!isValidISODateString(String(payload.returnDate))) {
      addValidationError(errors, 'returnDate', 'returnDate must be a valid YYYY-MM-DD value.');
    }
  }

  return errors;
}

function validateTransportCreatePayload(payload) {
  const errors = {};

  if (isBlank(payload.routeName)) {
    addValidationError(errors, 'routeName', 'routeName is required.');
  } else if (String(payload.routeName).trim().length > 120) {
    addValidationError(errors, 'routeName', 'routeName must be 120 characters or fewer.');
  }

  if (isBlank(payload.departureTime)) {
    addValidationError(errors, 'departureTime', 'departureTime is required.');
  } else if (!isValidTimeString(String(payload.departureTime))) {
    addValidationError(errors, 'departureTime', 'departureTime must be HH:MM or HH:MM:SS.');
  }

  if (!Array.isArray(payload.stopList) || payload.stopList.length === 0) {
    addValidationError(errors, 'stopList', 'stopList must be a non-empty array.');
  } else {
    payload.stopList.forEach((stop, index) => {
      if (isBlank(stop)) {
        addValidationError(errors, `stopList[${index}]`, 'Each stop must be a non-empty string.');
      }
    });
  }

  return errors;
}

function validateTransportUpdatePayload(payload) {
  const errors = {};

  const hasAnyField =
    payload.routeName !== undefined ||
    payload.departureTime !== undefined ||
    payload.stopList !== undefined;

  if (!hasAnyField) {
    addValidationError(errors, 'body', 'At least one updatable field is required.');
  }

  if (payload.routeName !== undefined) {
    if (isBlank(payload.routeName)) {
      addValidationError(errors, 'routeName', 'routeName cannot be empty.');
    } else if (String(payload.routeName).trim().length > 120) {
      addValidationError(errors, 'routeName', 'routeName must be 120 characters or fewer.');
    }
  }

  if (payload.departureTime !== undefined) {
    if (isBlank(payload.departureTime)) {
      addValidationError(errors, 'departureTime', 'departureTime cannot be empty.');
    } else if (!isValidTimeString(String(payload.departureTime))) {
      addValidationError(errors, 'departureTime', 'departureTime must be HH:MM or HH:MM:SS.');
    }
  }

  if (payload.stopList !== undefined) {
    if (!Array.isArray(payload.stopList) || payload.stopList.length === 0) {
      addValidationError(errors, 'stopList', 'stopList must be a non-empty array.');
    } else {
      payload.stopList.forEach((stop, index) => {
        if (isBlank(stop)) {
          addValidationError(errors, `stopList[${index}]`, 'Each stop must be a non-empty string.');
        }
      });
    }
  }

  return errors;
}

module.exports = {
  hasValidationErrors,
  toInteger,
  toFloat,
  isValidISODateString,
  isValidTimeString,
  parseStudentPayload,
  parseFacultyPayload,
  parseDepartmentPayload,
  parseCoursePayload,
  parseEnrollmentPayload,
  parseAttendanceMarkPayload,
  parseResultPayload,
  parseNoticePayload,
  parseHostelPayload,
  parseLibraryBorrowPayload,
  parseTransportPayload,
  validateLoginPayload,
  validateChangePasswordPayload,
  validateStudentCreatePayload,
  validateStudentUpdatePayload,
  validateFacultyCreatePayload,
  validateFacultyUpdatePayload,
  validateDepartmentPayload,
  validateCourseCreatePayload,
  validateCourseUpdatePayload,
  validateEnrollmentCreatePayload,
  validateAttendanceMarkPayload,
  validateResultUpsertPayload,
  validateNoticeCreatePayload,
  validateNoticeUpdatePayload,
  validateHostelCreatePayload,
  validateHostelUpdatePayload,
  validateLibraryCreatePayload,
  validateLibraryReturnPayload,
  validateTransportCreatePayload,
  validateTransportUpdatePayload,
};
