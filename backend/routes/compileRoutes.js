const express = require('express');
const router = express.Router();
const rateLimit = require('express-rate-limit');
const controller = require('../controllers/compileController');

const compileLimiter = rateLimit({ windowMs: 60 * 1000, max: 10 });

router.post('/',                      compileLimiter, controller.compileClone);
router.post('/generate-and-compile',  compileLimiter, controller.generateAndCompile);
router.get('/proxy-artifact',         controller.getProxyArtifact);
router.post('/minimal-proxy-bytecode', controller.getMinimalProxyBytecode);

module.exports = router;
