const express = require('express');
const {
  login,
  logout,
  me,
  changePassword,
} = require('../controllers/authController');
const { authenticateToken } = require('../middleware/authMiddleware');

const router = express.Router();

router.post('/login', login);
router.post('/logout', logout);
router.get('/me', authenticateToken, me);
router.post('/change-password', authenticateToken, changePassword);

module.exports = router;
