const axios = require('axios');
const { ethers } = require('ethers');
const { getProvider, getChainConfig } = require('../blockchain/provider');
const logger = require('../utils/logger');

// Minimal read-only ABI used as fallback when explorer returns no ABI
const FALLBACK_ERC20_ABI = [
  'function name() view returns (string)',
  'function symbol() view returns (string)',
  'function decimals() view returns (uint8)',
  'function totalSupply() view returns (uint256)',
  'function balanceOf(address) view returns (uint256)',
  'function allowance(address,address) view returns (uint256)',
  'function owner() view returns (address)',
  'function paused() view returns (bool)',
  'function nonces(address) view returns (uint256)',
  'function DOMAIN_SEPARATOR() view returns (bytes32)'
];
const FALLBACK_ERC721_ABI = [
  'function name() view returns (string)',
  'function symbol() view returns (string)',
  'function totalSupply() view returns (uint256)',
  'function tokenURI(uint256) view returns (string)',
  'function ownerOf(uint256) view returns (address)',
  'function owner() view returns (address)',
  'function paused() view returns (bool)'
];
const FALLBACK_ERC1155_ABI = [
  'function uri(uint256) view returns (string)',
  'function balanceOf(address,uint256) view returns (uint256)',
  'function owner() view returns (address)'
];

// Function selectors for feature detection from raw bytecode
// keccak256(sig).slice(0,4) as hex
const SELECTOR = (sig) => ethers.id(sig).slice(2, 10);

const FEATURE_SELECTORS = {
  mintable:      [SELECTOR('mint(address,uint256)'), SELECTOR('mint(address,uint256,bytes)')],
  burnable:      [SELECTOR('burn(uint256)'), SELECTOR('burnFrom(address,uint256)'), SELECTOR('burn(address,uint256)')],
  pausable:      [SELECTOR('pause()'), SELECTOR('unpause()')],
  permit:        [SELECTOR('permit(address,address,uint256,uint256,uint8,bytes32,bytes32)')],
  votes:         [SELECTOR('delegate(address)'), SELECTOR('getVotes(address)')],
  accessControl: [SELECTOR('grantRole(bytes32,address)'), SELECTOR('revokeRole(bytes32,address)')],
  ownable:       [SELECTOR('transferOwnership(address)'), SELECTOR('owner()')],
  upgradeable:   [SELECTOR('upgradeToAndCall(address,bytes)')],
  flashLoans:    [SELECTOR('flashLoan(address,address,uint256,bytes)')],
  royalties:     [SELECTOR('royaltyInfo(uint256,uint256)')],
};

const ERC20_SELECTORS  = ['transfer(address,uint256)', 'balanceOf(address)', 'allowance(address,address)', 'approve(address,uint256)', 'transferFrom(address,address,uint256)', 'totalSupply()'];
const ERC721_SELECTORS = ['ownerOf(uint256)', 'tokenURI(uint256)', 'safeTransferFrom(address,address,uint256)'];
const ERC1155_SELECTORS = ['balanceOf(address,uint256)', 'safeTransferFrom(address,address,uint256,uint256,bytes)', 'uri(uint256)'];

const IMPL_SLOT  = '0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc';
const ADMIN_SLOT = '0xb53127684a568b3173ae13b9f8a6016e243e63b6e8ee1178d6a717850b5d6103';

class ContractAnalyzer {
  async analyze(address, chainId) {
    const provider    = getProvider(chainId);
    const chainConfig = getChainConfig(chainId);

    const bytecode = await provider.getCode(address);
    if (!bytecode || bytecode === '0x') throw new Error('No contract found at this address');

    // Try to get ABI + source from explorer
    const { abi: explorerAbi, source, contractName, compilerVersion } =
      await this._fetchFromExplorer(address, chainConfig);

    const proxyInfo    = await this._detectProxy(address, provider, bytecode);
    const contractType = this._detectContractType(explorerAbi, bytecode);
    const features     = this._detectFeatures(explorerAbi, bytecode);

    // Use explorer ABI if available, otherwise use fallback ABI for metadata reads
    const readAbi = explorerAbi.length > 0 ? explorerAbi : this._fallbackAbi(contractType);
    const metadata = await this._fetchMetadata(address, contractType, readAbi, provider);

    const gasEstimate = await this._estimateDeploymentGas(bytecode, provider);

    return {
      address,
      chainId,
      contractName: contractName || metadata.name || 'Unknown',
      contractType,
      bytecode,
      abi:             explorerAbi,  // may be empty if no API key
      hasExplorerAbi:  explorerAbi.length > 0,
      source,
      compilerVersion,
      proxyInfo,
      features,
      metadata,
      gasEstimate,
      bytecodeSizeKB: (bytecode.length / 2 / 1024).toFixed(2)
    };
  }

  _fallbackAbi(contractType) {
    if (contractType === 'ERC721')  return FALLBACK_ERC721_ABI;
    if (contractType === 'ERC1155') return FALLBACK_ERC1155_ABI;
    return FALLBACK_ERC20_ABI;
  }

  async _fetchFromExplorer(address, chainConfig) {
    try {
      const apiKey = chainConfig.apiKey || '';
      if (!apiKey) {
        logger.warn(`No API key for chain ${chainConfig.name} — skipping ABI fetch`);
        return { abi: [], source: '', contractName: '', compilerVersion: '' };
      }

      // Etherscan V2 unified endpoint: ?chainid=<n>&module=...
      const chainIdParam = chainConfig.chainIdParam || '';
      const url = chainIdParam
        ? `${chainConfig.explorer}?chainid=${chainIdParam}&module=contract&action=getsourcecode&address=${address}&apikey=${apiKey}`
        : `${chainConfig.explorer}?module=contract&action=getsourcecode&address=${address}&apikey=${apiKey}`;

      const { data } = await axios.get(url, { timeout: 15000 });

      if (data.status === '1' && data.result?.[0]) {
        const result = data.result[0];
        if (!result.ABI || result.ABI === 'Contract source code not verified') {
          return { abi: [], source: '', contractName: result.ContractName || '', compilerVersion: '' };
        }
        let abi = [];
        try { abi = JSON.parse(result.ABI); } catch { abi = []; }
        abi = Array.isArray(abi) ? abi : [];
        return {
          abi,
          source:          result.SourceCode     || '',
          contractName:    result.ContractName   || '',
          compilerVersion: result.CompilerVersion || ''
        };
      }

      // V2 may return status 0 with a message
      logger.warn(`Explorer returned status ${data.status} for ${address}: ${data.message || data.result}`);
    } catch (err) {
      logger.warn(`Explorer fetch failed for ${address}: ${err.message}`);
    }
    return { abi: [], source: '', contractName: '', compilerVersion: '' };
  }

  async _detectProxy(address, provider, bytecode) {
    const info = { isProxy: false, proxyType: null, implementationAddress: null };
    try {
      // EIP-1967 implementation slot
      const implSlot = await provider.getStorage(address, IMPL_SLOT);
      const implAddr = '0x' + implSlot.slice(-40);
      if (implAddr !== '0x0000000000000000000000000000000000000000') {
        const code = await provider.getCode(implAddr);
        if (code && code !== '0x') {
          info.isProxy = true;
          info.implementationAddress = ethers.getAddress(implAddr);
          const adminSlot = await provider.getStorage(address, ADMIN_SLOT);
          const adminAddr = '0x' + adminSlot.slice(-40);
          info.proxyType   = adminAddr !== '0x0000000000000000000000000000000000000000' ? 'transparent' : 'uups';
          info.adminAddress = adminAddr !== '0x0000000000000000000000000000000000000000' ? ethers.getAddress(adminAddr) : null;
        }
      }
      // EIP-1167 minimal proxy
      if (bytecode.startsWith('0x363d3d373d3d3d363d73') && bytecode.length === 90) {
        info.isProxy = true;
        info.proxyType = 'minimal';
        info.implementationAddress = ethers.getAddress('0x' + bytecode.slice(22, 62));
      }
    } catch (err) {
      logger.warn(`Proxy detection failed: ${err.message}`);
    }
    return info;
  }

  _detectContractType(abi, bytecode) {
    // When a full ABI is available from the explorer, trust it for type detection
    if (abi.length > 0) {
      const funcNames = new Set(abi.filter(x => x.type === 'function').map(f => f.name));

      // ERC1155: must have uri(uint256) AND safeTransferFrom with 5 params AND balanceOf(address,uint256)
      const hasUri          = funcNames.has('uri');
      const hasBatchBalance = abi.some(f => f.name === 'balanceOf' && f.inputs?.length === 2);
      const hasSafeBatch    = funcNames.has('safeBatchTransferFrom');
      if (hasUri && hasBatchBalance && hasSafeBatch) return 'ERC1155';

      // ERC721: must have ownerOf AND tokenURI
      if (funcNames.has('ownerOf') && funcNames.has('tokenURI')) return 'ERC721';

      // ERC20: must have transfer, balanceOf, totalSupply, allowance, approve
      const erc20Required = ['transfer', 'balanceOf', 'totalSupply', 'allowance', 'approve'];
      if (erc20Required.every(n => funcNames.has(n))) return 'ERC20';
    }

    // Fallback: bytecode selector matching (used when no ABI)
    const inBytecode = (sig) => bytecode.includes(SELECTOR(sig));

    // ERC1155: require ALL three distinctive selectors in bytecode
    if (ERC1155_SELECTORS.every(inBytecode)) return 'ERC1155';
    // ERC721: require at least two distinctive selectors
    if (ERC721_SELECTORS.filter(inBytecode).length >= 2) return 'ERC721';
    // ERC20: require all core selectors
    if (ERC20_SELECTORS.every(inBytecode)) return 'ERC20';
    // Relaxed ERC20: at least 4 of 6 core selectors
    if (ERC20_SELECTORS.filter(inBytecode).length >= 4) return 'ERC20';

    return 'CUSTOM';
  }

  _detectFeatures(abi, bytecode) {
    const features = new Set();

    // Detect from ABI names first
    const funcNames  = abi.filter(x => x.type === 'function').map(f => f.name?.toLowerCase());
    const eventNames = abi.filter(x => x.type === 'event').map(e => e.name?.toLowerCase());

    if (funcNames.includes('mint'))                             features.add('mintable');
    if (funcNames.includes('burn') || funcNames.includes('burnfrom')) features.add('burnable');
    if (funcNames.includes('pause') || funcNames.includes('unpause')) features.add('pausable');
    if (funcNames.includes('permit'))                          features.add('permit');
    if (funcNames.includes('delegate'))                        features.add('votes');
    if (funcNames.includes('grantrole') || funcNames.includes('grantrole')) features.add('accessControl');
    if (funcNames.includes('owner') || funcNames.includes('transferownership')) features.add('ownable');
    if (funcNames.includes('upgradetoanddcall') || funcNames.includes('upgradeto')) features.add('upgradeable');
    if (funcNames.includes('initialize'))                      features.add('initializable');
    if (funcNames.includes('royaltyinfo'))                     features.add('royalties');
    if (funcNames.includes('flashloan'))                       features.add('flashLoans');

    // Detect from bytecode selectors (works without ABI)
    for (const [feature, selectors] of Object.entries(FEATURE_SELECTORS)) {
      if (selectors.some(sel => bytecode.includes(sel))) {
        features.add(feature);
      }
    }

    if (eventNames.includes('transfer')) features.add('transferEvents');
    if (eventNames.includes('approval')) features.add('approvalEvents');

    return [...features];
  }

  async _fetchMetadata(address, contractType, abi, provider) {
    const metadata = {};
    const contract = new ethers.Contract(address, abi, provider);

    // Always convert BigInt → string to keep responses JSON-serializable
    const tryCall = async (method, args = []) => {
      try {
        const result = await contract[method](...args);
        return typeof result === 'bigint' ? result.toString() : result;
      } catch { return null; }
    };

    if (['ERC20', 'ERC721', 'ERC1155'].includes(contractType)) {
      metadata.name   = await tryCall('name');
      metadata.symbol = await tryCall('symbol');
    }

    if (contractType === 'ERC20') {
      const dec = await tryCall('decimals');
      metadata.decimals    = dec !== null ? Number(dec) : null;
      metadata.totalSupply = await tryCall('totalSupply'); // already stringified
      const paused = await tryCall('paused');
      if (paused !== null) metadata.paused = paused;
      const domSep = await tryCall('DOMAIN_SEPARATOR');
      if (domSep) metadata.hasPermit = true;
    }

    if (contractType === 'ERC721') {
      metadata.baseURI     = await tryCall('baseURI') ?? await tryCall('_baseURI');
      metadata.totalSupply = await tryCall('totalSupply');
      const paused = await tryCall('paused');
      if (paused !== null) metadata.paused = paused;
    }

    metadata.owner = await tryCall('owner');
    return metadata;
  }

  async _estimateDeploymentGas(bytecode, provider) {
    try {
      const feeData   = await provider.getFeeData();
      const deployGas = BigInt(Math.ceil(bytecode.length / 2 * 200 + 32000));
      const gasPrice  = feeData.gasPrice || BigInt(0);
      const totalCost = deployGas * gasPrice;
      return {
        estimatedGas:     deployGas.toString(),
        gasPrice:         gasPrice.toString(),
        estimatedCostWei: totalCost.toString(),
        estimatedCostEth: ethers.formatEther(totalCost)
      };
    } catch { return null; }
  }
}

module.exports = new ContractAnalyzer();
