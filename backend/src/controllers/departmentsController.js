const pool = require('../config/db');
const { sendResponse } = require('../utils/response');
const {
  hasValidationErrors,
  toInteger,
  parseDepartmentPayload,
  validateDepartmentPayload,
} = require('../utils/validation');

async function getDepartments(req, res, next) {
  try {
    const [rows] = await pool.query(`
      SELECT
        d.department_id,
        d.dept_name,
        COALESCE(s.student_count, 0) AS student_count,
        COALESCE(f.faculty_count, 0) AS faculty_count
      FROM departments d
      LEFT JOIN (
        SELECT department_id, COUNT(*) AS student_count
        FROM students
        GROUP BY department_id
      ) s ON s.department_id = d.department_id
      LEFT JOIN (
        SELECT department_id, COUNT(*) AS faculty_count
        FROM faculty
        GROUP BY department_id
      ) f ON f.department_id = d.department_id
      ORDER BY d.department_id ASC
    `);

    return sendResponse(res, {
      success: true,
      data: rows.map((row) => ({
        id: row.department_id,
        deptName: row.dept_name,
        studentCount: Number(row.student_count || 0),
        facultyCount: Number(row.faculty_count || 0),
      })),
      message: 'Departments fetched successfully.',
      statusCode: 200,
    });
  } catch (error) {
    return next(error);
  }
}

async function getDepartmentById(req, res, next) {
  try {
    const departmentId = toInteger(req.params.id);

    if (Number.isNaN(departmentId) || departmentId < 1) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Department ID must be a positive integer.',
        statusCode: 400,
      });
    }

    const [rows] = await pool.query(
      `
      SELECT
        d.department_id,
        d.dept_name,
        COALESCE(s.student_count, 0) AS student_count,
        COALESCE(f.faculty_count, 0) AS faculty_count,
        d.created_at,
        d.updated_at
      FROM departments d
      LEFT JOIN (
        SELECT department_id, COUNT(*) AS student_count
        FROM students
        GROUP BY department_id
      ) s ON s.department_id = d.department_id
      LEFT JOIN (
        SELECT department_id, COUNT(*) AS faculty_count
        FROM faculty
        GROUP BY department_id
      ) f ON f.department_id = d.department_id
      WHERE d.department_id = ?
      LIMIT 1
      `,
      [departmentId]
    );

    if (!rows.length) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Department not found.',
        statusCode: 404,
      });
    }

    const row = rows[0];

    return sendResponse(res, {
      success: true,
      data: {
        id: row.department_id,
        deptName: row.dept_name,
        studentCount: Number(row.student_count || 0),
        facultyCount: Number(row.faculty_count || 0),
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      },
      message: 'Department fetched successfully.',
      statusCode: 200,
    });
  } catch (error) {
    return next(error);
  }
}

async function createDepartment(req, res, next) {
  try {
    const payload = parseDepartmentPayload(req.body);
    const validationErrors = validateDepartmentPayload(payload);

    if (hasValidationErrors(validationErrors)) {
      return sendResponse(res, {
        success: false,
        data: { errors: validationErrors },
        message: 'Validation failed.',
        statusCode: 422,
      });
    }

    const [insertResult] = await pool.query(
      'INSERT INTO departments (dept_name) VALUES (?)',
      [String(payload.deptName).trim()]
    );

    const [createdRows] = await pool.query(
      'SELECT department_id, dept_name FROM departments WHERE department_id = ? LIMIT 1',
      [insertResult.insertId]
    );

    const created = createdRows[0];

    return sendResponse(res, {
      success: true,
      data: {
        id: created.department_id,
        deptName: created.dept_name,
      },
      message: 'Department created successfully.',
      statusCode: 201,
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'A department with this name already exists.',
        statusCode: 409,
      });
    }

    return next(error);
  }
}

async function updateDepartment(req, res, next) {
  try {
    const departmentId = toInteger(req.params.id);

    if (Number.isNaN(departmentId) || departmentId < 1) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Department ID must be a positive integer.',
        statusCode: 400,
      });
    }

    const payload = parseDepartmentPayload(req.body);
    const validationErrors = validateDepartmentPayload(payload);

    if (hasValidationErrors(validationErrors)) {
      return sendResponse(res, {
        success: false,
        data: { errors: validationErrors },
        message: 'Validation failed.',
        statusCode: 422,
      });
    }

    const [existingRows] = await pool.query(
      'SELECT department_id FROM departments WHERE department_id = ? LIMIT 1',
      [departmentId]
    );

    if (!existingRows.length) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Department not found.',
        statusCode: 404,
      });
    }

    await pool.query('UPDATE departments SET dept_name = ? WHERE department_id = ?', [
      String(payload.deptName).trim(),
      departmentId,
    ]);

    const [updatedRows] = await pool.query(
      'SELECT department_id, dept_name FROM departments WHERE department_id = ? LIMIT 1',
      [departmentId]
    );

    const updated = updatedRows[0];

    return sendResponse(res, {
      success: true,
      data: {
        id: updated.department_id,
        deptName: updated.dept_name,
      },
      message: 'Department updated successfully.',
      statusCode: 200,
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'A department with this name already exists.',
        statusCode: 409,
      });
    }

    return next(error);
  }
}

async function deleteDepartment(req, res, next) {
  try {
    const departmentId = toInteger(req.params.id);

    if (Number.isNaN(departmentId) || departmentId < 1) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Department ID must be a positive integer.',
        statusCode: 400,
      });
    }

    const [existingRows] = await pool.query(
      'SELECT department_id FROM departments WHERE department_id = ? LIMIT 1',
      [departmentId]
    );

    if (!existingRows.length) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Department not found.',
        statusCode: 404,
      });
    }

    const [studentCountRows] = await pool.query(
      'SELECT COUNT(*) AS student_count FROM students WHERE department_id = ?',
      [departmentId]
    );

    const [facultyCountRows] = await pool.query(
      'SELECT COUNT(*) AS faculty_count FROM faculty WHERE department_id = ?',
      [departmentId]
    );

    const studentCount = Number(studentCountRows[0].student_count || 0);
    const facultyCount = Number(facultyCountRows[0].faculty_count || 0);

    if (studentCount > 0 || facultyCount > 0) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Cannot delete department with existing students or faculty members.',
        statusCode: 409,
      });
    }

    await pool.query('DELETE FROM departments WHERE department_id = ?', [departmentId]);

    return sendResponse(res, {
      success: true,
      data: null,
      message: 'Department deleted successfully.',
      statusCode: 200,
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getDepartments,
  getDepartmentById,
  createDepartment,
  updateDepartment,
  deleteDepartment,
};
