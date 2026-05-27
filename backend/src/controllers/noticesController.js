const pool = require('../config/db');
const { sendResponse } = require('../utils/response');
const {
  hasValidationErrors,
  toInteger,
  parseNoticePayload,
  validateNoticeCreatePayload,
  validateNoticeUpdatePayload,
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

function getVisibilityFilter(user) {
  if (user.role === 'admin') {
    return {
      clause: '1 = 1',
      params: [],
    };
  }

  return {
    clause: '(n.target_role = ? OR n.target_role = ?)',
    params: ['all', user.role],
  };
}

function mapNoticeRow(row) {
  return {
    id: row.notice_id,
    title: row.title,
    body: row.body,
    targetRole: row.target_role,
    createdBy: {
      id: row.created_by,
      name: row.admin_name,
      email: row.admin_email,
    },
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function getNoticeByIdFromDb(noticeId) {
  const [rows] = await pool.query(
    `
    SELECT
      n.notice_id,
      n.title,
      n.body,
      n.target_role,
      n.created_by,
      n.created_at,
      n.updated_at,
      a.name AS admin_name,
      a.email AS admin_email
    FROM notices n
    INNER JOIN admins a ON a.admin_id = n.created_by
    WHERE n.notice_id = ?
    LIMIT 1
    `,
    [noticeId]
  );

  return rows[0] || null;
}

function canViewNotice(user, targetRole) {
  if (user.role === 'admin') {
    return true;
  }

  return targetRole === 'all' || targetRole === user.role;
}

async function getNotices(req, res, next) {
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

    const visibility = getVisibilityFilter(req.user);

    const [countRows] = await pool.query(
      `
      SELECT COUNT(*) AS total
      FROM notices n
      WHERE ${visibility.clause}
      `,
      visibility.params
    );

    const [rows] = await pool.query(
      `
      SELECT
        n.notice_id,
        n.title,
        n.body,
        n.target_role,
        n.created_by,
        n.created_at,
        n.updated_at,
        a.name AS admin_name,
        a.email AS admin_email
      FROM notices n
      INNER JOIN admins a ON a.admin_id = n.created_by
      WHERE ${visibility.clause}
      ORDER BY n.created_at DESC, n.notice_id DESC
      LIMIT ? OFFSET ?
      `,
      [...visibility.params, pagination.limit, pagination.offset]
    );

    const total = Number(countRows[0].total || 0);

    return sendResponse(res, {
      success: true,
      data: {
        items: rows.map(mapNoticeRow),
        pagination: {
          page: pagination.page,
          limit: pagination.limit,
          total,
          totalPages: Math.ceil(total / pagination.limit),
        },
      },
      message: 'Notices fetched successfully.',
      statusCode: 200,
    });
  } catch (error) {
    return next(error);
  }
}

async function getNoticesCount(req, res, next) {
  try {
    const visibility = getVisibilityFilter(req.user);

    const [countRows] = await pool.query(
      `
      SELECT COUNT(*) AS total
      FROM notices n
      WHERE ${visibility.clause}
      `,
      visibility.params
    );

    return sendResponse(res, {
      success: true,
      data: {
        count: Number(countRows[0].total || 0),
      },
      message: 'Notice count fetched successfully.',
      statusCode: 200,
    });
  } catch (error) {
    return next(error);
  }
}

async function getNoticeById(req, res, next) {
  try {
    const noticeId = toInteger(req.params.id);

    if (Number.isNaN(noticeId) || noticeId < 1) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Notice ID must be a positive integer.',
        statusCode: 400,
      });
    }

    const row = await getNoticeByIdFromDb(noticeId);

    if (!row) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Notice not found.',
        statusCode: 404,
      });
    }

    if (!canViewNotice(req.user, row.target_role)) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'You do not have permission to view this notice.',
        statusCode: 403,
      });
    }

    return sendResponse(res, {
      success: true,
      data: mapNoticeRow(row),
      message: 'Notice fetched successfully.',
      statusCode: 200,
    });
  } catch (error) {
    return next(error);
  }
}

async function createNotice(req, res, next) {
  try {
    const payload = parseNoticePayload(req.body);
    const validationErrors = validateNoticeCreatePayload(payload);

    if (hasValidationErrors(validationErrors)) {
      return sendResponse(res, {
        success: false,
        data: { errors: validationErrors },
        message: 'Validation failed.',
        statusCode: 422,
      });
    }

    const targetRole = String(payload.targetRole).trim().toLowerCase();

    const [insertResult] = await pool.query(
      `
      INSERT INTO notices (title, body, created_by, target_role)
      VALUES (?, ?, ?, ?)
      `,
      [String(payload.title).trim(), String(payload.body).trim(), req.user.userId, targetRole]
    );

    const created = await getNoticeByIdFromDb(insertResult.insertId);

    return sendResponse(res, {
      success: true,
      data: mapNoticeRow(created),
      message: 'Notice created successfully.',
      statusCode: 201,
    });
  } catch (error) {
    return next(error);
  }
}

async function updateNotice(req, res, next) {
  try {
    const noticeId = toInteger(req.params.id);

    if (Number.isNaN(noticeId) || noticeId < 1) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Notice ID must be a positive integer.',
        statusCode: 400,
      });
    }

    const payload = parseNoticePayload(req.body);
    const validationErrors = validateNoticeUpdatePayload(payload);

    if (hasValidationErrors(validationErrors)) {
      return sendResponse(res, {
        success: false,
        data: { errors: validationErrors },
        message: 'Validation failed.',
        statusCode: 422,
      });
    }

    const existing = await getNoticeByIdFromDb(noticeId);

    if (!existing) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Notice not found.',
        statusCode: 404,
      });
    }

    const fields = [];
    const params = [];

    if (payload.title !== undefined) {
      fields.push('title = ?');
      params.push(String(payload.title).trim());
    }

    if (payload.body !== undefined) {
      fields.push('body = ?');
      params.push(String(payload.body).trim());
    }

    if (payload.targetRole !== undefined) {
      fields.push('target_role = ?');
      params.push(String(payload.targetRole).trim().toLowerCase());
    }

    await pool.query(
      `
      UPDATE notices
      SET ${fields.join(', ')}
      WHERE notice_id = ?
      `,
      [...params, noticeId]
    );

    const updated = await getNoticeByIdFromDb(noticeId);

    return sendResponse(res, {
      success: true,
      data: mapNoticeRow(updated),
      message: 'Notice updated successfully.',
      statusCode: 200,
    });
  } catch (error) {
    return next(error);
  }
}

async function deleteNotice(req, res, next) {
  try {
    const noticeId = toInteger(req.params.id);

    if (Number.isNaN(noticeId) || noticeId < 1) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Notice ID must be a positive integer.',
        statusCode: 400,
      });
    }

    const [existingRows] = await pool.query(
      'SELECT notice_id FROM notices WHERE notice_id = ? LIMIT 1',
      [noticeId]
    );

    if (!existingRows.length) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Notice not found.',
        statusCode: 404,
      });
    }

    await pool.query('DELETE FROM notices WHERE notice_id = ?', [noticeId]);

    return sendResponse(res, {
      success: true,
      data: null,
      message: 'Notice deleted successfully.',
      statusCode: 200,
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getNotices,
  getNoticesCount,
  getNoticeById,
  createNotice,
  updateNotice,
  deleteNotice,
};
