const pool = require('../config/db');
const { sendResponse } = require('../utils/response');
const {
  hasValidationErrors,
  toInteger,
  parseHostelPayload,
  parseLibraryBorrowPayload,
  parseTransportPayload,
  validateHostelCreatePayload,
  validateHostelUpdatePayload,
  validateLibraryCreatePayload,
  validateLibraryReturnPayload,
  validateTransportCreatePayload,
  validateTransportUpdatePayload,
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
  const limit = rawLimit && rawLimit > 0 ? Math.min(rawLimit, 100) : 10;

  return {
    page,
    limit,
    offset: (page - 1) * limit,
  };
}

function toDateOnly(value) {
  return value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10);
}

function getTodayDateString() {
  return new Date().toISOString().slice(0, 10);
}

function mapHostelRow(row) {
  return {
    id: row.hostel_id,
    roomNumber: row.room_number,
    building: row.building,
    checkInDate: toDateOnly(row.check_in_date),
    student: {
      id: row.student_id,
      rollNumber: row.roll_number,
      name: row.student_name,
      email: row.student_email,
      departmentId: row.department_id,
      departmentName: row.dept_name,
    },
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapLibraryRow(row) {
  const dueDate = toDateOnly(row.due_date);
  const returnDate = row.return_date ? toDateOnly(row.return_date) : null;
  const isOverdue = row.status === 'overdue' || (!returnDate && dueDate < getTodayDateString());

  return {
    id: row.borrow_id,
    bookTitle: row.book_title,
    borrowDate: toDateOnly(row.borrow_date),
    dueDate,
    returnDate,
    status: row.status,
    isOverdue,
    student: {
      id: row.student_id,
      rollNumber: row.roll_number,
      name: row.student_name,
      email: row.student_email,
      departmentId: row.department_id,
      departmentName: row.dept_name,
    },
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function parseStopList(value) {
  if (Array.isArray(value)) {
    return value;
  }

  if (typeof value !== 'string') {
    return value;
  }

  const trimmed = value.trim();

  if (!trimmed) {
    return [];
  }

  try {
    const parsed = JSON.parse(trimmed);
    if (Array.isArray(parsed)) {
      return parsed;
    }
  } catch (error) {
    // Fall back to comma-separated parsing.
  }

  return trimmed
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function mapTransportRow(row) {
  let stopList = row.stop_list;

  if (typeof stopList === 'string') {
    try {
      stopList = JSON.parse(stopList);
    } catch (error) {
      stopList = [];
    }
  }

  if (!Array.isArray(stopList)) {
    stopList = [];
  }

  return {
    id: row.route_id,
    routeName: row.route_name,
    departureTime: row.departure_time,
    stopList,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function syncOverdueBorrows() {
  await pool.query(
    `
    UPDATE library_borrows
    SET status = 'overdue',
        updated_at = CURRENT_TIMESTAMP
    WHERE status = 'borrowed'
      AND return_date IS NULL
      AND due_date < CURDATE()
    `
  );
}

async function getStudentById(studentId) {
  const [rows] = await pool.query(
    `
    SELECT
      s.student_id,
      s.roll_number,
      s.name,
      s.email,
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

  return rows[0] || null;
}

async function getHostelById(hostelId) {
  const [rows] = await pool.query(
    `
    SELECT
      h.hostel_id,
      h.student_id,
      h.room_number,
      h.building,
      h.check_in_date,
      h.created_at,
      h.updated_at,
      s.roll_number,
      s.name AS student_name,
      s.email AS student_email,
      s.department_id,
      d.dept_name
    FROM hostels h
    INNER JOIN students s ON s.student_id = h.student_id
    INNER JOIN departments d ON d.department_id = s.department_id
    WHERE h.hostel_id = ?
    LIMIT 1
    `,
    [hostelId]
  );

  return rows[0] || null;
}

async function getLibraryBorrowById(borrowId) {
  const [rows] = await pool.query(
    `
    SELECT
      lb.borrow_id,
      lb.student_id,
      lb.book_title,
      lb.borrow_date,
      lb.due_date,
      lb.return_date,
      lb.status,
      lb.created_at,
      lb.updated_at,
      s.roll_number,
      s.name AS student_name,
      s.email AS student_email,
      s.department_id,
      d.dept_name
    FROM library_borrows lb
    INNER JOIN students s ON s.student_id = lb.student_id
    INNER JOIN departments d ON d.department_id = s.department_id
    WHERE lb.borrow_id = ?
    LIMIT 1
    `,
    [borrowId]
  );

  return rows[0] || null;
}

async function getTransportRouteById(routeId) {
  const [rows] = await pool.query(
    `
    SELECT
      route_id,
      route_name,
      departure_time,
      stop_list,
      created_at,
      updated_at
    FROM transport_routes
    WHERE route_id = ?
    LIMIT 1
    `,
    [routeId]
  );

  return rows[0] || null;
}

async function getHostelAllocations(req, res, next) {
  try {
    if (req.user.role === 'student') {
      const [rows] = await pool.query(
        `
        SELECT
          h.hostel_id,
          h.student_id,
          h.room_number,
          h.building,
          h.check_in_date,
          h.created_at,
          h.updated_at,
          s.roll_number,
          s.name AS student_name,
          s.email AS student_email,
          s.department_id,
          d.dept_name
        FROM hostels h
        INNER JOIN students s ON s.student_id = h.student_id
        INNER JOIN departments d ON d.department_id = s.department_id
        WHERE h.student_id = ?
        LIMIT 1
        `,
        [req.user.userId]
      );

      return sendResponse(res, {
        success: true,
        data: {
          allocation: rows.length ? mapHostelRow(rows[0]) : null,
        },
        message: 'Hostel allocation fetched successfully.',
        statusCode: 200,
      });
    }

    const [rows] = await pool.query(
      `
      SELECT
        h.hostel_id,
        h.student_id,
        h.room_number,
        h.building,
        h.check_in_date,
        h.created_at,
        h.updated_at,
        s.roll_number,
        s.name AS student_name,
        s.email AS student_email,
        s.department_id,
        d.dept_name
      FROM hostels h
      INNER JOIN students s ON s.student_id = h.student_id
      INNER JOIN departments d ON d.department_id = s.department_id
      ORDER BY h.hostel_id DESC
      `
    );

    return sendResponse(res, {
      success: true,
      data: {
        items: rows.map(mapHostelRow),
      },
      message: 'Hostel allocations fetched successfully.',
      statusCode: 200,
    });
  } catch (error) {
    return next(error);
  }
}

async function createHostelAllocation(req, res, next) {
  try {
    const payload = parseHostelPayload(req.body);
    const validationErrors = validateHostelCreatePayload(payload);

    if (hasValidationErrors(validationErrors)) {
      return sendResponse(res, {
        success: false,
        data: { errors: validationErrors },
        message: 'Validation failed.',
        statusCode: 422,
      });
    }

    const studentId = toInteger(payload.studentId);
    const student = await getStudentById(studentId);

    if (!student) {
      return sendResponse(res, {
        success: false,
        data: { errors: { studentId: 'Student does not exist.' } },
        message: 'Validation failed.',
        statusCode: 422,
      });
    }

    if (!student.is_active) {
      return sendResponse(res, {
        success: false,
        data: { errors: { studentId: 'Student account is inactive.' } },
        message: 'Validation failed.',
        statusCode: 422,
      });
    }

    const [existingRows] = await pool.query(
      'SELECT hostel_id FROM hostels WHERE student_id = ? LIMIT 1',
      [studentId]
    );

    if (existingRows.length) {
      return sendResponse(res, {
        success: false,
        data: { errors: { studentId: 'Student already has a hostel allocation.' } },
        message: 'Validation failed.',
        statusCode: 422,
      });
    }

    const [insertResult] = await pool.query(
      `
      INSERT INTO hostels (student_id, room_number, building, check_in_date)
      VALUES (?, ?, ?, ?)
      `,
      [
        studentId,
        String(payload.roomNumber).trim(),
        String(payload.building).trim(),
        String(payload.checkInDate).trim(),
      ]
    );

    const created = await getHostelById(insertResult.insertId);

    return sendResponse(res, {
      success: true,
      data: mapHostelRow(created),
      message: 'Hostel allocation created successfully.',
      statusCode: 201,
    });
  } catch (error) {
    return next(error);
  }
}

async function updateHostelAllocation(req, res, next) {
  try {
    const hostelId = toInteger(req.params.id);

    if (Number.isNaN(hostelId) || hostelId < 1) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Hostel allocation ID must be a positive integer.',
        statusCode: 400,
      });
    }

    const payload = parseHostelPayload(req.body);
    const validationErrors = validateHostelUpdatePayload(payload);

    if (hasValidationErrors(validationErrors)) {
      return sendResponse(res, {
        success: false,
        data: { errors: validationErrors },
        message: 'Validation failed.',
        statusCode: 422,
      });
    }

    const existing = await getHostelById(hostelId);

    if (!existing) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Hostel allocation not found.',
        statusCode: 404,
      });
    }

    const fields = [];
    const params = [];

    if (payload.roomNumber !== undefined) {
      fields.push('room_number = ?');
      params.push(String(payload.roomNumber).trim());
    }

    if (payload.building !== undefined) {
      fields.push('building = ?');
      params.push(String(payload.building).trim());
    }

    if (payload.checkInDate !== undefined) {
      fields.push('check_in_date = ?');
      params.push(String(payload.checkInDate).trim());
    }

    await pool.query(
      `
      UPDATE hostels
      SET ${fields.join(', ')}
      WHERE hostel_id = ?
      `,
      [...params, hostelId]
    );

    const updated = await getHostelById(hostelId);

    return sendResponse(res, {
      success: true,
      data: mapHostelRow(updated),
      message: 'Hostel allocation updated successfully.',
      statusCode: 200,
    });
  } catch (error) {
    return next(error);
  }
}

async function deleteHostelAllocation(req, res, next) {
  try {
    const hostelId = toInteger(req.params.id);

    if (Number.isNaN(hostelId) || hostelId < 1) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Hostel allocation ID must be a positive integer.',
        statusCode: 400,
      });
    }

    const [existingRows] = await pool.query(
      'SELECT hostel_id FROM hostels WHERE hostel_id = ? LIMIT 1',
      [hostelId]
    );

    if (!existingRows.length) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Hostel allocation not found.',
        statusCode: 404,
      });
    }

    await pool.query('DELETE FROM hostels WHERE hostel_id = ?', [hostelId]);

    return sendResponse(res, {
      success: true,
      data: null,
      message: 'Hostel allocation removed successfully.',
      statusCode: 200,
    });
  } catch (error) {
    return next(error);
  }
}

async function getLibraryBorrows(req, res, next) {
  try {
    await syncOverdueBorrows();

    const pagination = parsePagination(req.query);

    if (pagination.error) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: pagination.error,
        statusCode: 400,
      });
    }

    const statusFilter = req.query.status ? String(req.query.status).trim().toLowerCase() : undefined;

    if (statusFilter && !['borrowed', 'returned', 'overdue'].includes(statusFilter)) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'status must be borrowed, returned, or overdue.',
        statusCode: 400,
      });
    }

    const whereClauses = ['1 = 1'];
    const params = [];

    if (req.user.role === 'student') {
      whereClauses.push('lb.student_id = ?');
      params.push(req.user.userId);
    }

    if (statusFilter) {
      whereClauses.push('lb.status = ?');
      params.push(statusFilter);
    }

    const whereSql = `WHERE ${whereClauses.join(' AND ')}`;

    const [countRows] = await pool.query(
      `
      SELECT COUNT(*) AS total
      FROM library_borrows lb
      ${whereSql}
      `,
      params
    );

    const [rows] = await pool.query(
      `
      SELECT
        lb.borrow_id,
        lb.student_id,
        lb.book_title,
        lb.borrow_date,
        lb.due_date,
        lb.return_date,
        lb.status,
        lb.created_at,
        lb.updated_at,
        s.roll_number,
        s.name AS student_name,
        s.email AS student_email,
        s.department_id,
        d.dept_name
      FROM library_borrows lb
      INNER JOIN students s ON s.student_id = lb.student_id
      INNER JOIN departments d ON d.department_id = s.department_id
      ${whereSql}
      ORDER BY lb.borrow_date DESC, lb.borrow_id DESC
      LIMIT ? OFFSET ?
      `,
      [...params, pagination.limit, pagination.offset]
    );

    const total = Number(countRows[0].total || 0);

    return sendResponse(res, {
      success: true,
      data: {
        items: rows.map(mapLibraryRow),
        pagination: {
          page: pagination.page,
          limit: pagination.limit,
          total,
          totalPages: Math.ceil(total / pagination.limit),
        },
      },
      message: 'Library borrow records fetched successfully.',
      statusCode: 200,
    });
  } catch (error) {
    return next(error);
  }
}

async function createLibraryBorrow(req, res, next) {
  try {
    const payload = parseLibraryBorrowPayload(req.body);
    const validationErrors = validateLibraryCreatePayload(payload);

    if (hasValidationErrors(validationErrors)) {
      return sendResponse(res, {
        success: false,
        data: { errors: validationErrors },
        message: 'Validation failed.',
        statusCode: 422,
      });
    }

    const studentId = toInteger(payload.studentId);
    const student = await getStudentById(studentId);

    if (!student) {
      return sendResponse(res, {
        success: false,
        data: { errors: { studentId: 'Student does not exist.' } },
        message: 'Validation failed.',
        statusCode: 422,
      });
    }

    if (!student.is_active) {
      return sendResponse(res, {
        success: false,
        data: { errors: { studentId: 'Student account is inactive.' } },
        message: 'Validation failed.',
        statusCode: 422,
      });
    }

    const [insertResult] = await pool.query(
      `
      INSERT INTO library_borrows (
        student_id,
        book_title,
        borrow_date,
        due_date,
        return_date,
        status
      )
      VALUES (?, ?, ?, ?, NULL, 'borrowed')
      `,
      [
        studentId,
        String(payload.bookTitle).trim(),
        String(payload.borrowDate).trim(),
        String(payload.dueDate).trim(),
      ]
    );

    const created = await getLibraryBorrowById(insertResult.insertId);

    return sendResponse(res, {
      success: true,
      data: mapLibraryRow(created),
      message: 'Library borrow record created successfully.',
      statusCode: 201,
    });
  } catch (error) {
    return next(error);
  }
}

async function returnLibraryBorrow(req, res, next) {
  try {
    const borrowId = toInteger(req.params.id);

    if (Number.isNaN(borrowId) || borrowId < 1) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Borrow ID must be a positive integer.',
        statusCode: 400,
      });
    }

    const payload = parseLibraryBorrowPayload(req.body || {});
    const validationErrors = validateLibraryReturnPayload(payload);

    if (hasValidationErrors(validationErrors)) {
      return sendResponse(res, {
        success: false,
        data: { errors: validationErrors },
        message: 'Validation failed.',
        statusCode: 422,
      });
    }

    const existing = await getLibraryBorrowById(borrowId);

    if (!existing) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Library borrow record not found.',
        statusCode: 404,
      });
    }

    const returnDate = getTodayDateString();
    const dueDate = toDateOnly(existing.due_date);
    const wasOverdue = returnDate > dueDate;
    const nextStatus = wasOverdue ? 'overdue' : 'returned';

    await pool.query(
      `
      UPDATE library_borrows
      SET return_date = ?,
          status = ?,
          updated_at = CURRENT_TIMESTAMP
      WHERE borrow_id = ?
      `,
        [returnDate, nextStatus, borrowId]
    );

    const updated = await getLibraryBorrowById(borrowId);

    return sendResponse(res, {
      success: true,
      data: {
        ...mapLibraryRow(updated),
        wasOverdue,
      },
      message: 'Book marked as returned successfully.',
      statusCode: 200,
    });
  } catch (error) {
    return next(error);
  }
}

async function getOverdueLibraryBorrows(req, res, next) {
  try {
    await syncOverdueBorrows();

    const [rows] = await pool.query(
      `
      SELECT
        lb.borrow_id,
        lb.student_id,
        lb.book_title,
        lb.borrow_date,
        lb.due_date,
        lb.return_date,
        lb.status,
        lb.created_at,
        lb.updated_at,
        DATEDIFF(CURDATE(), lb.due_date) AS overdue_days,
        s.roll_number,
        s.name AS student_name,
        s.email AS student_email,
        s.department_id,
        d.dept_name
      FROM library_borrows lb
      INNER JOIN students s ON s.student_id = lb.student_id
      INNER JOIN departments d ON d.department_id = s.department_id
      WHERE lb.status = 'overdue'
      ORDER BY lb.due_date ASC, lb.borrow_id ASC
      `
    );

    return sendResponse(res, {
      success: true,
      data: {
        items: rows.map((row) => ({
          ...mapLibraryRow(row),
          overdueDays: Number(row.overdue_days || 0),
        })),
      },
      message: 'Overdue library records fetched successfully.',
      statusCode: 200,
    });
  } catch (error) {
    return next(error);
  }
}

async function getTransportRoutes(req, res, next) {
  try {
    const [rows] = await pool.query(
      `
      SELECT
        route_id,
        route_name,
        departure_time,
        stop_list,
        created_at,
        updated_at
      FROM transport_routes
      ORDER BY route_id DESC
      `
    );

    return sendResponse(res, {
      success: true,
      data: rows.map(mapTransportRow),
      message: 'Transport routes fetched successfully.',
      statusCode: 200,
    });
  } catch (error) {
    return next(error);
  }
}

async function createTransportRoute(req, res, next) {
  try {
    const payload = parseTransportPayload(req.body);
    payload.stopList = parseStopList(payload.stopList);

    const validationErrors = validateTransportCreatePayload(payload);

    if (hasValidationErrors(validationErrors)) {
      return sendResponse(res, {
        success: false,
        data: { errors: validationErrors },
        message: 'Validation failed.',
        statusCode: 422,
      });
    }

    const normalizedStopList = payload.stopList.map((stop) => String(stop).trim());

    const [insertResult] = await pool.query(
      `
      INSERT INTO transport_routes (route_name, departure_time, stop_list)
      VALUES (?, ?, ?)
      `,
      [
        String(payload.routeName).trim(),
        String(payload.departureTime).trim(),
        JSON.stringify(normalizedStopList),
      ]
    );

    const created = await getTransportRouteById(insertResult.insertId);

    return sendResponse(res, {
      success: true,
      data: mapTransportRow(created),
      message: 'Transport route created successfully.',
      statusCode: 201,
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'A transport route with this name already exists.',
        statusCode: 409,
      });
    }

    return next(error);
  }
}

async function updateTransportRoute(req, res, next) {
  try {
    const routeId = toInteger(req.params.id);

    if (Number.isNaN(routeId) || routeId < 1) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Route ID must be a positive integer.',
        statusCode: 400,
      });
    }

    const payload = parseTransportPayload(req.body);
    payload.stopList = parseStopList(payload.stopList);

    const validationErrors = validateTransportUpdatePayload(payload);

    if (hasValidationErrors(validationErrors)) {
      return sendResponse(res, {
        success: false,
        data: { errors: validationErrors },
        message: 'Validation failed.',
        statusCode: 422,
      });
    }

    const existing = await getTransportRouteById(routeId);

    if (!existing) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Transport route not found.',
        statusCode: 404,
      });
    }

    const fields = [];
    const params = [];

    if (payload.routeName !== undefined) {
      fields.push('route_name = ?');
      params.push(String(payload.routeName).trim());
    }

    if (payload.departureTime !== undefined) {
      fields.push('departure_time = ?');
      params.push(String(payload.departureTime).trim());
    }

    if (payload.stopList !== undefined) {
      const normalizedStopList = payload.stopList.map((stop) => String(stop).trim());
      fields.push('stop_list = ?');
      params.push(JSON.stringify(normalizedStopList));
    }

    await pool.query(
      `
      UPDATE transport_routes
      SET ${fields.join(', ')}
      WHERE route_id = ?
      `,
      [...params, routeId]
    );

    const updated = await getTransportRouteById(routeId);

    return sendResponse(res, {
      success: true,
      data: mapTransportRow(updated),
      message: 'Transport route updated successfully.',
      statusCode: 200,
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'A transport route with this name already exists.',
        statusCode: 409,
      });
    }

    return next(error);
  }
}

async function deleteTransportRoute(req, res, next) {
  try {
    const routeId = toInteger(req.params.id);

    if (Number.isNaN(routeId) || routeId < 1) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Route ID must be a positive integer.',
        statusCode: 400,
      });
    }

    const [existingRows] = await pool.query(
      'SELECT route_id FROM transport_routes WHERE route_id = ? LIMIT 1',
      [routeId]
    );

    if (!existingRows.length) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Transport route not found.',
        statusCode: 404,
      });
    }

    await pool.query('DELETE FROM transport_routes WHERE route_id = ?', [routeId]);

    return sendResponse(res, {
      success: true,
      data: null,
      message: 'Transport route deleted successfully.',
      statusCode: 200,
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getHostelAllocations,
  createHostelAllocation,
  updateHostelAllocation,
  deleteHostelAllocation,
  getLibraryBorrows,
  createLibraryBorrow,
  returnLibraryBorrow,
  getOverdueLibraryBorrows,
  getTransportRoutes,
  createTransportRoute,
  updateTransportRoute,
  deleteTransportRoute,
};
