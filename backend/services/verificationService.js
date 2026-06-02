const axios = require('axios');
const path  = require('path');
const fs    = require('fs');
const { ethers } = require('ethers');
const { getChainConfig } = require('../blockchain/provider');
const { flatten } = require('./solcFlattener');
const logger = require('../utils/logger');

// Same search order as solcCompiler
const SEARCH_ROOTS = [
  path.join(__dirname, '..', 'node_modules'),
  path.join(__dirname, '..', '..', 'node_modules'),
  path.join(__dirname, '..', '..', 'hardhat', 'node_modules'),
  path.join(__dirname, '..', '..', 'frontend', 'node_modules'),
];

const IMPORT_REGEX = /^\s*import\s+(?:.*\s+from\s+)?["']([^"']+)["']/gm;

// ── Collect all source files recursively from import graph ──────────────────
function collectSources(entrySource, entryName = 'Contract.sol') {
  const sources = {};
  const queue   = [{ name: entryName, content: entrySource }];
  const visited = new Set();

  while (queue.length > 0) {
    const { name, content } = queue.shift();
    if (visited.has(name)) continue;
    visited.add(name);
    sources[name] = { content };

    let match;
    IMPORT_REGEX.lastIndex = 0;
    while ((match = IMPORT_REGEX.exec(content)) !== null) {
      const importPath = match[1];
      if (visited.has(importPath)) continue;

      // Resolve the file
      let resolved = null;
      for (const root of SEARCH_ROOTS) {
        const candidate = path.join(root, importPath);
        if (fs.existsSync(candidate)) {
          resolved = candidate;
          break;
        }
      }

      if (resolved) {
        const importContent = fs.readFileSync(resolved, 'utf8');
        queue.push({ name: importPath, content: importContent });
      } else {
        logger.warn(`Verification: could not resolve import "${importPath}"`);
      }
    }
  }

  return sources;
}

// ── Submit verification to Etherscan V2 ─────────────────────────────────────
async function verifyContract({ address, chainId, source, contractName, constructorArgs = '' }) {
  const chainConfig = getChainConfig(parseInt(chainId));
  const apiKey      = chainConfig.apiKey || '';

  if (!apiKey) {
    return { success: false, error: `No API key configured for ${chainConfig.name}. Add it to .env.` };
  }

  // Flatten the source — embeds all OZ imports into one file so BSCScan
  // doesn't need to resolve any external paths during compilation.
  let flatSource;
  try {
    flatSource = flatten(source);
    logger.info(`Flattened to ${Math.round(flatSource.length / 1024)} KB, ${flatSource.split('\n').length} lines`);
  } catch (err) {
    logger.warn(`Flatten failed (${err.message}), using raw source`);
    flatSource = source;
  }

  // V2 API: chainid + apikey MUST be URL query params, not POST body
  const url = `${chainConfig.explorer}?chainid=${chainId}&apikey=${apiKey}`;

  const body = new URLSearchParams({
    module:                'contract',
    action:                'verifysourcecode',
    contractaddress:       address,
    sourceCode:            flatSource,
    codeformat:            'solidity-single-file',   // flat file — no external imports
    contractname:          contractName,
    compilerversion:       'v0.8.26+commit.8a97fa7a',
    optimizationUsed:      '1',
    runs:                  '200',
    evmversion:            'cancun',
    constructorArguements: constructorArgs,           // BSCScan intentional typo
    licenseType:           '3'                        // MIT
  });

  try {
    logger.info(`Submitting verification for ${address} on chain ${chainId} (${chainConfig.name})`);
    const { data } = await axios.post(url, body.toString(), {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      timeout: 30000
    });

    if (data.status === '1') {
      logger.info(`Verification submitted — GUID: ${data.result}`);
      return { success: true, guid: data.result };
    }

    logger.warn(`Verification rejected: ${data.result}`);
    return { success: false, error: data.result || data.message };
  } catch (err) {
    logger.error(`Verification request failed: ${err.message}`);
    return { success: false, error: err.message };
  }
}

// ── Poll verification status ─────────────────────────────────────────────────
async function checkVerificationStatus({ guid, chainId }) {
  const chainConfig = getChainConfig(parseInt(chainId));
  const apiKey      = chainConfig.apiKey || '';

  try {
    // V2 API: chainid as query param
    const url = `${chainConfig.explorer}?chainid=${chainId}&apikey=${apiKey}&module=contract&action=checkverifystatus&guid=${guid}`;
    const { data } = await axios.get(url, { timeout: 15000 });

    // Possible results: "Pending in queue", "Pass - Verified", "Fail - ..."
    const status = data.result || '';
    return {
      pending:  status.toLowerCase().includes('pending') || status.toLowerCase().includes('queue'),
      verified: status.toLowerCase().includes('pass') || status.toLowerCase().includes('verified'),
      failed:   status.toLowerCase().includes('fail') || status.toLowerCase().includes('already'),
      message:  status
    };
  } catch (err) {
    return { pending: false, verified: false, failed: true, message: err.message };
  }
}

// ── Encode proxy constructor arguments ──────────────────────────────────────
function encodeProxyConstructorArgs(implementationAddress, initCalldata) {
  try {
    const abiCoder = new ethers.AbiCoder();
    return abiCoder.encode(
      ['address', 'bytes'],
      [implementationAddress, initCalldata || '0x']
    ).slice(2); // strip 0x prefix
  } catch (err) {
    logger.warn(`Failed to encode constructor args: ${err.message}`);
    return '';
  }
}

module.exports = { verifyContract, checkVerificationStatus, encodeProxyConstructorArgs };
