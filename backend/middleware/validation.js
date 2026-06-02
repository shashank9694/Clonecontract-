const { body, param, validationResult } = require('express-validator');
const { ethers } = require('ethers');

const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, errors: errors.array() });
  }
  next();
};

const isValidAddress = (value) => {
  if (!ethers.isAddress(value)) throw new Error('Invalid Ethereum address');
  return true;
};

const analyzeRules = [
  body('address').custom(isValidAddress),
  body('chainId').isInt({ min: 1 }).withMessage('Invalid chain ID'),
  validate
];

const deployRules = [
  body('contractType').isIn(['ERC20', 'ERC721', 'ERC1155', 'CUSTOM']),
  body('chainId').isInt({ min: 1 }),
  body('proxyType').isIn(['transparent', 'uups', 'minimal']),
  validate
];

const upgradeRules = [
  body('proxyAddress').custom(isValidAddress),
  body('newImplementationAddress').custom(isValidAddress),
  body('chainId').isInt({ min: 1 }),
  validate
];

module.exports = { validate, analyzeRules, deployRules, upgradeRules };
