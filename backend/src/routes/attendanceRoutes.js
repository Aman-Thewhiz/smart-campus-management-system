const express = require('express');
const {
  markAttendance,
  getAttendance,
  getMyAttendanceSummary,
  getCourseAttendanceSummary,
} = require('../controllers/attendanceController');
const { authenticateToken, requireRole } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticateToken);

router.post('/mark', requireRole('faculty'), markAttendance);
router.get('/my-summary', requireRole('student'), getMyAttendanceSummary);
router.get('/course-summary/:courseId', requireRole('admin', 'faculty'), getCourseAttendanceSummary);
router.get('/', requireRole('admin', 'faculty'), getAttendance);

module.exports = router;
