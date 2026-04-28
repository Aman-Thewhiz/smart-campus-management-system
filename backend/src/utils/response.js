function sendResponse(res, { success = true, data = null, message = '', statusCode = 200 }) {
  return res.status(statusCode).json({
    success,
    data,
    message,
  });
}

module.exports = {
  sendResponse,
};
