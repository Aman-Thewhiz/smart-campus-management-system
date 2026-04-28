const express = require('express');
const { getTodaySchedule, getWeekSchedule } = require('../controllers/scheduleController');
const { authenticateToken, requireRole } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticateToken);

router.get('/today', requireRole('student', 'faculty'), getTodaySchedule);
router.get('/week', requireRole('student', 'faculty'), getWeekSchedule);

module.exports = router;
