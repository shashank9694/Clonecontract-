const { ethers } = require('ethers');
const Deployment = require('../models/Deployment');
const { getProvider, getChainConfig } = require('../blockchain/provider');
const logger = require('../utils/logger');
const axios = require('axios');

// ERC1967 implementation slot
const IMPL_SLOT = '0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc';

class DeploymentService {
  async saveDeployment(data) {
    const deployment = new Deployment({
      userAddress: data.userAddress.toLowerCase(),
      chainId: data.chainId,
      chainName: data.chainName,
      originalContract: data.originalContract?.toLowerCase(),
      contractName: data.contractName,
      contractType: data.contractType,
      logicAddress: data.logicAddress?.toLowerCase(),
      proxyAddress: data.proxyAddress.toLowerCase(),
      txHash: data.txHash?.toLowerCase(),
      proxyType: data.proxyType,
      status: 'deployed',
      metadata: data.metadata || {},
    });
    return deployment.save();
  }

  async getHistory(userAddress, chainId, page = 1, limit = 20) {
    const query = { userAddress: userAddress.toLowerCase() };
    if (chainId) query.chainId = parseInt(chainId);

    const [deployments, total] = await Promise.all([
      Deployment.find(query)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Deployment.countDocuments(query)
    ]);

    return { deployments, total, page, pages: Math.ceil(total / limit) };
  }

  async getDeploymentByProxy(proxyAddress, chainId) {
    return Deployment.findOne({
      proxyAddress: proxyAddress.toLowerCase(),
      chainId: parseInt(chainId)
    }).lean();
  }

  async verifyContract(address, chainId, contractName, sourceCode, compilerVersion, constructorArgs = '') {
    const chainConfig = getChainConfig(chainId);
    const apiKey = chainConfig.apiKey || '';

    try {
      const params = new URLSearchParams({
        apikey: apiKey,
        module: 'contract',
        action: 'verifysourcecode',
        sourceCode,
        contractaddress: address,
        codeformat: 'solidity-single-file',
        contractname: contractName,
        compilerversion: compilerVersion || 'v0.8.20+commit.a1b79de6',
        optimizationUsed: '1',
        runs: '200',
        constructorArguements: constructorArgs,
        licenseType: '3'
      });

      const { data } = await axios.post(chainConfig.explorer, params.toString(), {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
      });

      if (data.status === '1') {
        logger.info(`Verification submitted for ${address}: GUID ${data.result}`);
        return { success: true, guid: data.result };
      }
      return { success: false, error: data.result };
    } catch (err) {
      logger.error(`Verification failed for ${address}: ${err.message}`);
      return { success: false, error: err.message };
    }
  }

  async getImplementationAddress(proxyAddress, chainId) {
    const provider = getProvider(chainId);
    const slot = await provider.getStorage(proxyAddress, IMPL_SLOT);
    return ethers.getAddress('0x' + slot.slice(-40));
  }

  async estimateDeploymentCost(bytecode, chainId) {
    const provider = getProvider(chainId);
    const feeData = await provider.getFeeData();
    const gasEstimate = BigInt(Math.ceil(bytecode.length / 2 * 68 + 21000 + 32000));
    const maxFeePerGas = feeData.maxFeePerGas || feeData.gasPrice || BigInt(0);
    const cost = gasEstimate * maxFeePerGas;

    return {
      estimatedGas: gasEstimate.toString(),
      maxFeePerGas: maxFeePerGas.toString(),
      estimatedCostWei: cost.toString(),
      estimatedCostEth: ethers.formatEther(cost),
      gasPrice: feeData.gasPrice?.toString()
    };
  }

  async upgradeProxy(proxyAddress, newImplementationAddress, userAddress, chainId) {
    const deployment = await Deployment.findOne({
      proxyAddress: proxyAddress.toLowerCase(),
      chainId: parseInt(chainId)
    });

    if (!deployment) throw new Error('Deployment not found');

    deployment.upgrades.push({
      newLogicAddress: newImplementationAddress.toLowerCase(),
      upgradedAt: new Date()
    });
    deployment.logicAddress = newImplementationAddress.toLowerCase();
    deployment.status = 'upgraded';

    return deployment.save();
  }

  async getStats(userAddress) {
    const address = userAddress.toLowerCase();
    const [total, byChain, byType] = await Promise.all([
      Deployment.countDocuments({ userAddress: address }),
      Deployment.aggregate([
        { $match: { userAddress: address } },
        { $group: { _id: '$chainName', count: { $sum: 1 } } }
      ]),
      Deployment.aggregate([
        { $match: { userAddress: address } },
        { $group: { _id: '$contractType', count: { $sum: 1 } } }
      ])
    ]);

    const upgrades = await Deployment.aggregate([
      { $match: { userAddress: address } },
      { $project: { upgradeCount: { $size: '$upgrades' } } },
      { $group: { _id: null, total: { $sum: '$upgradeCount' } } }
    ]);

    return {
      total,
      byChain,
      byType,
      totalUpgrades: upgrades[0]?.total || 0
    };
  }
}

module.exports = new DeploymentService();
