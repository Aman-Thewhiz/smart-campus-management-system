const express = require('express');
const {
  getFaculty,
  getFacultyById,
  createFaculty,
  updateFaculty,
  deleteFaculty,
} = require('../controllers/facultyController');
const { authenticateToken, requireRole } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticateToken);

router.get('/', requireRole('admin'), getFaculty);
router.get('/:id', requireRole('admin', 'faculty'), getFacultyById);
router.post('/', requireRole('admin'), createFaculty);
router.put('/:id', requireRole('admin'), updateFaculty);
router.delete('/:id', requireRole('admin'), deleteFaculty);

module.exports = router;
