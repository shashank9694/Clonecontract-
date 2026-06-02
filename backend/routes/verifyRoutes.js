const express = require('express');
const router  = express.Router();
const rateLimit = require('express-rate-limit');
const controller = require('../controllers/verifyController');

const verifyLimiter = rateLimit({ windowMs: 60 * 1000, max: 10 });

router.post('/contract',      verifyLimiter, controller.verifyImplementation);
router.post('/proxy',         verifyLimiter, controller.verifyProxy);
router.post('/deployment/:id',verifyLimiter, controller.verifyDeployment);
router.get('/status/:guid',   controller.checkStatus);

module.exports = router;
