const express = require('express');
const {
  getMyResults,
  getResultsByCourse,
  upsertResult,
  getStudentGpa,
} = require('../controllers/resultsController');
const { authenticateToken, requireRole } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticateToken);

router.get('/my-results', requireRole('student'), getMyResults);
router.get('/course/:courseId', requireRole('admin', 'faculty'), getResultsByCourse);
router.post('/', requireRole('admin', 'faculty'), upsertResult);
router.get('/gpa/:studentId', requireRole('admin', 'student'), getStudentGpa);

module.exports = router;
