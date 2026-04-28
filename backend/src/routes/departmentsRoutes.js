const express = require('express');
const {
  getDepartments,
  getDepartmentById,
  createDepartment,
  updateDepartment,
  deleteDepartment,
} = require('../controllers/departmentsController');
const { authenticateToken, requireRole } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/', getDepartments);
router.get('/:id', authenticateToken, getDepartmentById);
router.post('/', authenticateToken, requireRole('admin'), createDepartment);
router.put('/:id', authenticateToken, requireRole('admin'), updateDepartment);
router.delete('/:id', authenticateToken, requireRole('admin'), deleteDepartment);

module.exports = router;
