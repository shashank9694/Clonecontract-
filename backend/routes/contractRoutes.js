const express = require('express');
const router = express.Router();
const controller = require('../controllers/contractController');
const { analyzeRules, deployRules, upgradeRules } = require('../middleware/validation');
const { optionalAuth } = require('../middleware/auth');
const rateLimit = require('express-rate-limit');

const analyzeLimiter = rateLimit({ windowMs: 60 * 1000, max: 20 });

router.post('/analyze', analyzeLimiter, analyzeRules, controller.analyzeContract);
router.post('/generate', controller.generateClone);
router.post('/deploy', optionalAuth, controller.saveDeployment);
router.post('/upgrade', optionalAuth, controller.upgradeContract);
router.post('/verify', controller.verifyContract);
router.post('/estimate-cost', controller.estimateCost);

router.get('/history/:address', controller.getHistory);
router.get('/history', controller.getHistory);
router.get('/stats/:address', controller.getStats);
router.get('/chains', controller.getSupportedChains);
router.get('/proxy/:proxyAddress', controller.getDeploymentByProxy);
router.get('/implementation/:proxyAddress', controller.getImplementation);

module.exports = router;
