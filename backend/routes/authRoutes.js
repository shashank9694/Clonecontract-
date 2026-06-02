const express = require('express');
const router = express.Router();
const controller = require('../controllers/authController');
const { protect } = require('../middleware/auth');

router.get('/nonce/:address', controller.getNonce);
router.post('/verify', controller.verifySignature);
router.get('/profile', protect, controller.getProfile);

module.exports = router;
