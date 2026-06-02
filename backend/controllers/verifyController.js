const {
  verifyContract,
  checkVerificationStatus,
  encodeProxyConstructorArgs
} = require('../services/verificationService');
const { ERC1967_PROXY } = require('../services/proxyArtifacts');
const Deployment = require('../models/Deployment');
const { AppError } = require('../middleware/errorHandler');
const { ethers } = require('ethers');

/**
 * POST /api/verify/contract
 * Verify implementation contract source on the explorer.
 */
exports.verifyImplementation = async (req, res, next) => {
  try {
    const { address, chainId, source, contractName, constructorArgs } = req.body;
    if (!address || !chainId || !source || !contractName) {
      throw new AppError('address, chainId, source, and contractName are required', 400);
    }

    const result = await verifyContract({
      address,
      chainId: parseInt(chainId),
      source,
      contractName,
      constructorArgs: constructorArgs || ''
    });

    // Update DB if we have this deployment
    if (result.success) {
      await Deployment.findOneAndUpdate(
        { $or: [{ logicAddress: address.toLowerCase() }, { proxyAddress: address.toLowerCase() }], chainId: parseInt(chainId) },
        { verified: true },
        { new: true }
      );
    }

    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
};

/**
 * POST /api/verify/proxy
 * Verify the ERC1967Proxy contract.
 * The proxy bytecode is fixed (OZ ERC1967Proxy v5), so we provide the known source.
 */
exports.verifyProxy = async (req, res, next) => {
  try {
    const { proxyAddress, chainId, implementationAddress, initCalldata } = req.body;
    if (!proxyAddress || !chainId || !implementationAddress) {
      throw new AppError('proxyAddress, chainId, and implementationAddress are required', 400);
    }

    const constructorArgs = encodeProxyConstructorArgs(implementationAddress, initCalldata || '0x');

    // Minimal ERC1967Proxy source for verification
    const proxySrc = `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol";`;

    const result = await verifyContract({
      address:         proxyAddress,
      chainId:         parseInt(chainId),
      source:          proxySrc,
      contractName:    'ERC1967Proxy',
      constructorArgs
    });

    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/verify/status/:guid?chainId=56
 * Poll verification status.
 */
exports.checkStatus = async (req, res, next) => {
  try {
    const { guid } = req.params;
    const { chainId } = req.query;
    if (!guid || !chainId) throw new AppError('guid and chainId are required', 400);

    const status = await checkVerificationStatus({ guid, chainId: parseInt(chainId) });
    res.json({ success: true, data: status });
  } catch (err) {
    next(err);
  }
};

/**
 * POST /api/verify/deployment/:id
 * Convenience: verify a saved deployment by DB id.
 * Requires source to be passed in body (we don't store source in DB by default).
 */
exports.verifyDeployment = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { source } = req.body;
    if (!source) throw new AppError('source (Solidity code) is required', 400);

    const deployment = await Deployment.findById(id);
    if (!deployment) throw new AppError('Deployment not found', 404);

    const result = await verifyContract({
      address:      deployment.logicAddress,
      chainId:      deployment.chainId,
      source,
      contractName: deployment.contractName
    });

    if (result.success) {
      deployment.verified = true;
      await deployment.save();
    }

    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
};
