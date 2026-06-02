const solc = require('solc');
const path = require('path');
const fs   = require('fs');
const logger = require('../utils/logger');

// Search paths for Solidity imports — ordered by priority
const SEARCH_ROOTS = [
  path.join(__dirname, '..', 'node_modules'),                    // backend/node_modules
  path.join(__dirname, '..', '..', 'node_modules'),              // repo root node_modules
  path.join(__dirname, '..', '..', 'hardhat', 'node_modules'),   // hardhat/node_modules (has OZ)
  path.join(__dirname, '..', '..', 'frontend', 'node_modules'),  // frontend/node_modules (fallback)
];

function findImport(importPath) {
  for (const root of SEARCH_ROOTS) {
    const candidate = path.join(root, importPath);
    if (fs.existsSync(candidate)) {
      try {
        return { contents: fs.readFileSync(candidate, 'utf8') };
      } catch (e) {
        return { error: `Read error: ${e.message}` };
      }
    }
  }
  return { error: `Import not found: ${importPath}` };
}

class SolcCompiler {
  async compile(source, contractName) {
    const input = {
      language: 'Solidity',
      sources: { 'Contract.sol': { content: source } },
      settings: {
        optimizer: { enabled: true, runs: 200 },
        evmVersion: 'cancun',
        outputSelection: {
          '*': { '*': ['abi', 'evm.bytecode', 'evm.deployedBytecode'] }
        }
      }
    };

    let output;
    try {
      output = JSON.parse(solc.compile(JSON.stringify(input), { import: findImport }));
    } catch (err) {
      throw new Error(`Solc internal error: ${err.message}`);
    }

    const errors   = (output.errors || []).filter(e => e.severity === 'error');
    const warnings = (output.errors || []).filter(e => e.severity === 'warning');

    if (errors.length > 0) {
      throw new Error(`Compilation failed:\n${errors.map(e => e.formattedMessage).join('\n')}`);
    }

    const contracts = output.contracts?.['Contract.sol'];
    if (!contracts) throw new Error('No contracts in compilation output');

    const targetName = contractName || Object.keys(contracts)[0];
    const compiled   = contracts[targetName];
    if (!compiled) {
      throw new Error(
        `Contract "${targetName}" not found. Available: ${Object.keys(contracts).join(', ')}`
      );
    }

    return {
      contractName: targetName,
      abi:              compiled.abi,
      bytecode:         '0x' + compiled.evm.bytecode.object,
      deployedBytecode: '0x' + compiled.evm.deployedBytecode.object,
      warnings:         warnings.map(w => w.formattedMessage)
    };
  }

  async compileForDeploy(source, contractName) {
    try {
      const result = await this.compile(source, contractName);
      logger.info(`Compiled ${result.contractName} (${Math.round(result.bytecode.length / 2)} bytes)`);
      return {
        success:      true,
        contractName: result.contractName,
        abi:          result.abi,
        bytecode:     result.bytecode,
        warnings:     result.warnings
      };
    } catch (err) {
      logger.error(`Compilation failed for "${contractName}": ${err.message}`);
      return { success: false, error: err.message };
    }
  }
}

module.exports = new SolcCompiler();
