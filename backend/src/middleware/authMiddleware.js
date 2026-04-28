const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { sendResponse } = require('../utils/response');

function authenticateToken(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return sendResponse(res, {
      success: false,
      data: null,
      message: 'Authentication token is missing or malformed.',
      statusCode: 401,
    });
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, env.JWT_SECRET);

    if (!decoded?.userId || !decoded?.role) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Invalid authentication token payload.',
        statusCode: 401,
      });
    }

    req.user = decoded;
    return next();
  } catch (error) {
    return sendResponse(res, {
      success: false,
      data: null,
      message: 'Invalid or expired authentication token.',
      statusCode: 401,
    });
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'Authentication is required.',
        statusCode: 401,
      });
    }

    if (!roles.includes(req.user.role)) {
      return sendResponse(res, {
        success: false,
        data: null,
        message: 'You do not have permission to access this resource.',
        statusCode: 403,
      });
    }

    return next();
  };
}

module.exports = {
  authenticateToken,
  requireRole,
};
