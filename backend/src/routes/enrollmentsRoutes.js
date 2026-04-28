const express = require('express');
const {
  getEnrollments,
  createEnrollment,
  deleteEnrollment,
  getMyCourses,
} = require('../controllers/enrollmentsController');
const { authenticateToken, requireRole } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticateToken);

router.get('/my-courses', requireRole('student'), getMyCourses);
router.get('/', requireRole('admin', 'faculty', 'student'), getEnrollments);
router.post('/', requireRole('admin', 'student'), createEnrollment);
router.delete('/:id', requireRole('admin'), deleteEnrollment);

module.exports = router;
