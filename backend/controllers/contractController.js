const contractAnalyzer = require('../services/contractAnalyzer');
const cloneGenerator = require('../services/cloneGenerator');
const deploymentService = require('../services/deploymentService');
const { getChainConfig, getSupportedChains } = require('../blockchain/provider');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

exports.analyzeContract = async (req, res, next) => {
  try {
    const { address, chainId } = req.body;
    logger.info(`Analyzing contract ${address} on chain ${chainId}`);

    const analysis = await contractAnalyzer.analyze(address, parseInt(chainId));

    res.json({ success: true, data: analysis });
  } catch (err) {
    next(err);
  }
};

exports.generateClone = async (req, res, next) => {
  try {
    const { analysis, options } = req.body;
    if (!analysis) throw new AppError('Analysis data required', 400);

    const cloneData = cloneGenerator.generate(analysis, options || {});
    const deployScript = cloneGenerator.generateHardhatScript(cloneData, analysis.chainId);

    res.json({
      success: true,
      data: {
        ...cloneData,
        deployScript,
        proxyFactory: cloneGenerator.generateProxyFactory()
      }
    });
  } catch (err) {
    next(err);
  }
};

exports.saveDeployment = async (req, res, next) => {
  try {
    const {
      userAddress, chainId, chainName, originalContract,
      contractName, contractType, logicAddress, proxyAddress,
      txHash, proxyType, metadata
    } = req.body;

    const chainConfig = getChainConfig(parseInt(chainId));

    const deployment = await deploymentService.saveDeployment({
      userAddress,
      chainId: parseInt(chainId),
      chainName: chainName || chainConfig.name,
      originalContract,
      contractName,
      contractType,
      logicAddress,
      proxyAddress,
      txHash,
      proxyType,
      metadata
    });

    res.status(201).json({ success: true, data: deployment });
  } catch (err) {
    next(err);
  }
};

exports.getHistory = async (req, res, next) => {
  try {
    const userAddress = req.params.address || req.query.address;
    const { chainId, page, limit } = req.query;

    if (!userAddress) throw new AppError('User address required', 400);

    const result = await deploymentService.getHistory(
      userAddress,
      chainId ? parseInt(chainId) : undefined,
      parseInt(page) || 1,
      parseInt(limit) || 20
    );

    res.json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
};

exports.getDeploymentByProxy = async (req, res, next) => {
  try {
    const { proxyAddress } = req.params;
    const { chainId } = req.query;

    const deployment = await deploymentService.getDeploymentByProxy(proxyAddress, parseInt(chainId));
    if (!deployment) throw new AppError('Deployment not found', 404);

    res.json({ success: true, data: deployment });
  } catch (err) {
    next(err);
  }
};

exports.upgradeContract = async (req, res, next) => {
  try {
    const { proxyAddress, newImplementationAddress, userAddress, chainId, txHash } = req.body;

    const deployment = await deploymentService.upgradeProxy(
      proxyAddress, newImplementationAddress, userAddress, parseInt(chainId)
    );

    res.json({ success: true, data: deployment });
  } catch (err) {
    next(err);
  }
};

exports.verifyContract = async (req, res, next) => {
  try {
    const { address, chainId, contractName, sourceCode, compilerVersion } = req.body;

    const result = await deploymentService.verifyContract(
      address, parseInt(chainId), contractName, sourceCode, compilerVersion
    );

    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
};

exports.estimateCost = async (req, res, next) => {
  try {
    const { bytecode, chainId } = req.body;
    if (!bytecode || !chainId) throw new AppError('bytecode and chainId required', 400);

    const estimate = await deploymentService.estimateDeploymentCost(bytecode, parseInt(chainId));
    res.json({ success: true, data: estimate });
  } catch (err) {
    next(err);
  }
};

exports.getStats = async (req, res, next) => {
  try {
    const { address } = req.params;
    const stats = await deploymentService.getStats(address);
    res.json({ success: true, data: stats });
  } catch (err) {
    next(err);
  }
};

exports.getSupportedChains = (req, res) => {
  res.json({ success: true, data: getSupportedChains() });
};

exports.getImplementation = async (req, res, next) => {
  try {
    const { proxyAddress } = req.params;
    const { chainId } = req.query;
    const implAddress = await deploymentService.getImplementationAddress(proxyAddress, parseInt(chainId));
    res.json({ success: true, data: { implementationAddress: implAddress } });
  } catch (err) {
    next(err);
  }
};
