const express = require('express');
const {
  getNotices,
  getNoticesCount,
  getNoticeById,
  createNotice,
  updateNotice,
  deleteNotice,
} = require('../controllers/noticesController');
const { authenticateToken, requireRole } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticateToken);

router.get('/', getNotices);
router.get('/count', getNoticesCount);
router.get('/:id', getNoticeById);
router.post('/', requireRole('admin'), createNotice);
router.put('/:id', requireRole('admin'), updateNotice);
router.delete('/:id', requireRole('admin'), deleteNotice);

module.exports = router;
