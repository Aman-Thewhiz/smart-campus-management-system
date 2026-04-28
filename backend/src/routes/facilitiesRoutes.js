const express = require('express');
const {
  getHostelAllocations,
  createHostelAllocation,
  updateHostelAllocation,
  deleteHostelAllocation,
  getLibraryBorrows,
  createLibraryBorrow,
  returnLibraryBorrow,
  getOverdueLibraryBorrows,
  getTransportRoutes,
  createTransportRoute,
  updateTransportRoute,
  deleteTransportRoute,
} = require('../controllers/facilitiesController');
const { authenticateToken, requireRole } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticateToken);

router.get('/hostel', requireRole('admin', 'student'), getHostelAllocations);
router.post('/hostel', requireRole('admin'), createHostelAllocation);
router.put('/hostel/:id', requireRole('admin'), updateHostelAllocation);
router.delete('/hostel/:id', requireRole('admin'), deleteHostelAllocation);

router.get('/library/overdue', requireRole('admin'), getOverdueLibraryBorrows);
router.get('/library', requireRole('admin', 'student'), getLibraryBorrows);
router.post('/library', requireRole('admin'), createLibraryBorrow);
router.put('/library/:id', requireRole('admin'), returnLibraryBorrow);

router.get('/transport', getTransportRoutes);
router.post('/transport', requireRole('admin'), createTransportRoute);
router.put('/transport/:id', requireRole('admin'), updateTransportRoute);
router.delete('/transport/:id', requireRole('admin'), deleteTransportRoute);

module.exports = router;
