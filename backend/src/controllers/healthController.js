const pool = require('../config/db');
const { sendResponse } = require('../utils/response');

async function getHealthStatus(req, res, next) {
  try {
    let dbStatus = 'down';

    try {
      await pool.query('SELECT 1 AS is_alive');
      dbStatus = 'up';
    } catch (dbError) {
      dbStatus = 'down';
    }

    const isHealthy = dbStatus === 'up';

    return sendResponse(res, {
      success: isHealthy,
      data: {
        server: 'up',
        database: dbStatus,
        timestamp: new Date().toISOString(),
      },
      message: isHealthy
        ? 'SCMS service is healthy'
        : 'SCMS service is running but database is unavailable',
      statusCode: isHealthy ? 200 : 503,
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getHealthStatus,
};
