const { ethers } = require('ethers');

// Etherscan V2 unified API — one endpoint for all chains, pass chainid param
// https://docs.etherscan.io/v2-migration
const ETHERSCAN_V2 = 'https://api.etherscan.io/v2/api';

const CHAIN_CONFIG = {
  1: {
    name: 'Ethereum',
    rpc: process.env.ETH_RPC_URL || 'https://eth.llamarpc.com',
    explorer: ETHERSCAN_V2,
    chainIdParam: 1,
    apiKey: process.env.ETHERSCAN_API_KEY
  },
  5: {
    name: 'Goerli',
    rpc: process.env.GOERLI_RPC_URL || 'https://rpc.ankr.com/eth_goerli',
    explorer: ETHERSCAN_V2,
    chainIdParam: 5,
    apiKey: process.env.ETHERSCAN_API_KEY
  },
  11155111: {
    name: 'Sepolia',
    rpc: process.env.SEPOLIA_RPC_URL || 'https://rpc.ankr.com/eth_sepolia',
    explorer: ETHERSCAN_V2,
    chainIdParam: 11155111,
    apiKey: process.env.ETHERSCAN_API_KEY
  },
  137: {
    name: 'Polygon',
    rpc: process.env.POLYGON_RPC_URL || 'https://polygon.llamarpc.com',
    explorer: ETHERSCAN_V2,
    chainIdParam: 137,
    apiKey: process.env.POLYGONSCAN_API_KEY || process.env.ETHERSCAN_API_KEY
  },
  80001: {
    name: 'Mumbai',
    rpc: process.env.MUMBAI_RPC_URL || 'https://rpc.ankr.com/polygon_mumbai',
    explorer: ETHERSCAN_V2,
    chainIdParam: 80001,
    apiKey: process.env.POLYGONSCAN_API_KEY || process.env.ETHERSCAN_API_KEY
  },
  56: {
    name: 'BNB Chain',
    rpc: process.env.BSC_RPC_URL || 'https://bsc-dataseed.bnbchain.org',
    explorer: ETHERSCAN_V2,
    chainIdParam: 56,
    apiKey: process.env.BSCSCAN_API_KEY || process.env.ETHERSCAN_API_KEY
  },
  97: {
    name: 'BNB Testnet',
    rpc: 'https://data-seed-prebsc-1-s1.binance.org:8545',
    explorer: ETHERSCAN_V2,
    chainIdParam: 97,
    apiKey: process.env.BSCSCAN_API_KEY || process.env.ETHERSCAN_API_KEY
  },
  8453: {
    name: 'Base',
    rpc: process.env.BASE_RPC_URL || 'https://mainnet.base.org',
    explorer: ETHERSCAN_V2,
    chainIdParam: 8453,
    apiKey: process.env.BASESCAN_API_KEY || process.env.ETHERSCAN_API_KEY
  },
  42161: {
    name: 'Arbitrum',
    rpc: process.env.ARBITRUM_RPC_URL || 'https://arb1.arbitrum.io/rpc',
    explorer: ETHERSCAN_V2,
    chainIdParam: 42161,
    apiKey: process.env.ARBISCAN_API_KEY || process.env.ETHERSCAN_API_KEY
  },
  10: {
    name: 'Optimism',
    rpc: process.env.OPTIMISM_RPC_URL || 'https://mainnet.optimism.io',
    explorer: ETHERSCAN_V2,
    chainIdParam: 10,
    apiKey: process.env.OPTIMISM_API_KEY || process.env.ETHERSCAN_API_KEY
  }
};

const getProvider = (chainId) => {
  const config = CHAIN_CONFIG[chainId];
  if (!config) throw new Error(`Unsupported chain ID: ${chainId}`);
  return new ethers.JsonRpcProvider(config.rpc);
};

const getChainConfig = (chainId) => {
  const config = CHAIN_CONFIG[chainId];
  if (!config) throw new Error(`Unsupported chain ID: ${chainId}`);
  return config;
};

const getSupportedChains = () =>
  Object.entries(CHAIN_CONFIG).map(([id, config]) => ({
    chainId: parseInt(id),
    name:    config.name
  }));

module.exports = { getProvider, getChainConfig, getSupportedChains, CHAIN_CONFIG };
