const mongoose = require('mongoose');

const deploymentSchema = new mongoose.Schema({
  userAddress: { type: String, required: true, lowercase: true, index: true },
  chainId: { type: Number, required: true },
  chainName: { type: String, required: true },
  originalContract: { type: String, lowercase: true },
  contractName: { type: String, required: true },
  contractType: { type: String, enum: ['ERC20', 'ERC721', 'ERC1155', 'CUSTOM'], required: true },
  logicAddress: { type: String, lowercase: true },
  proxyAddress: { type: String, lowercase: true, required: true },
  txHash: { type: String, lowercase: true },
  proxyType: { type: String, enum: ['transparent', 'uups', 'minimal'], default: 'uups' },
  status: { type: String, enum: ['pending', 'deployed', 'failed', 'upgraded'], default: 'pending' },
  verified: { type: Boolean, default: false },
  metadata: {
    symbol: String,
    decimals: Number,
    totalSupply: String,
    baseURI: String,
    features: [String]
  },
  upgrades: [{
    newLogicAddress: String,
    txHash: String,
    upgradedAt: Date
  }],
  ipfsHash: String,
  gasUsed: String,
  deploymentCost: String
}, { timestamps: true });

deploymentSchema.index({ userAddress: 1, chainId: 1 });
deploymentSchema.index({ proxyAddress: 1 });

module.exports = mongoose.model('Deployment', deploymentSchema);
