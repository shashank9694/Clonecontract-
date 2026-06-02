const solcCompiler   = require('../services/solcCompiler');
const cloneGenerator = require('../services/cloneGenerator');
const { flatten }    = require('../services/solcFlattener');
const { ERC1967_PROXY, buildMinimalProxyBytecode } = require('../services/proxyArtifacts');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

/**
 * POST /api/compile
 * Compile raw Solidity source → ABI + bytecode.
 */
exports.compileClone = async (req, res, next) => {
  try {
    const { source, contractName } = req.body;
    if (!source) throw new AppError('Solidity source required', 400);

    const result = await solcCompiler.compileForDeploy(source, contractName);
    if (!result.success) return res.status(422).json({ success: false, error: result.error });

    res.json({
      success: true,
      data: {
        ...result,
        proxy: ERC1967_PROXY  // frontend uses this to deploy the proxy
      }
    });
  } catch (err) {
    next(err);
  }
};

/**
 * POST /api/compile/generate-and-compile
 * Full pipeline: analysis + options → Solidity → compile → ABI + bytecode + proxy artifact.
 */
exports.generateAndCompile = async (req, res, next) => {
  try {
    const { analysis, options } = req.body;
    if (!analysis) throw new AppError('Analysis data required', 400);

    const cloneData = cloneGenerator.generate(analysis, options || {});
    const compiled  = await solcCompiler.compileForDeploy(cloneData.source, cloneData.contractName);

    if (!compiled.success) {
      return res.status(422).json({
        success: false,
        error: `Compilation failed: ${compiled.error}`,
        source: cloneData.source
      });
    }

    // Also generate flattened source for easy explorer verification
    let flattenedSource = null;
    try { flattenedSource = flatten(cloneData.source); } catch {}

    res.json({
      success: true,
      data: {
        ...cloneData,
        abi:             compiled.abi,
        bytecode:        compiled.bytecode,
        warnings:        compiled.warnings,
        flattenedSource,                     // ← ready to paste into BSCScan/Etherscan
        proxy:           ERC1967_PROXY,
        deployScript:    cloneGenerator.generateHardhatScript(cloneData, analysis.chainId),
        proxyFactory:    cloneGenerator.generateProxyFactory()
      }
    });
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/compile/proxy-artifact
 * Returns ERC1967Proxy ABI + bytecode (useful for frontend-only proxy re-deployment).
 */
exports.getProxyArtifact = (req, res) => {
  res.json({ success: true, data: ERC1967_PROXY });
};

/**
 * POST /api/compile/minimal-proxy-bytecode
 * Returns EIP-1167 minimal proxy bytecode for a given implementation address.
 */
exports.getMinimalProxyBytecode = (req, res, next) => {
  try {
    const { implementationAddress } = req.body;
    const { ethers } = require('ethers');
    if (!ethers.isAddress(implementationAddress)) throw new AppError('Invalid address', 400);
    const bytecode = buildMinimalProxyBytecode(implementationAddress);
    res.json({ success: true, data: { bytecode } });
  } catch (err) {
    next(err);
  }
};
