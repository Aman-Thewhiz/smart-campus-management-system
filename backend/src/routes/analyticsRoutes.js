const express = require('express');
const {
  getAnalyticsOverview,
  getAttendanceTrend,
  getDepartmentStats,
  getTopPerformers,
} = require('../controllers/analyticsController');
const { authenticateToken, requireRole } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticateToken);
router.use(requireRole('admin'));

router.get('/overview', getAnalyticsOverview);
router.get('/attendance-trend', getAttendanceTrend);
router.get('/department-stats', getDepartmentStats);
router.get('/top-performers', getTopPerformers);

module.exports = router;
