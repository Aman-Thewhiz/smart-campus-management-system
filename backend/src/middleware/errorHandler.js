const { sendResponse } = require('../utils/response');

function notFoundHandler(req, res) {
  return sendResponse(res, {
    success: false,
    data: null,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
    statusCode: 404,
  });
}

function errorHandler(err, req, res, next) {
  const statusCode = err.statusCode || 500;
  const message = statusCode === 500 ? 'Internal server error' : err.message;

  if (statusCode === 500) {
    // Keep server-side details in logs and return safe message to clients.
    console.error(err);
  }

  return sendResponse(res, {
    success: false,
    data: null,
    message,
    statusCode,
  });
}

module.exports = {
  notFoundHandler,
  errorHandler,
};
