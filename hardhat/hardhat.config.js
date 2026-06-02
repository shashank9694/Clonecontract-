require('@nomicfoundation/hardhat-toolbox');
require('@openzeppelin/hardhat-upgrades');
require('@nomicfoundation/hardhat-verify');
require('dotenv').config({ path: '../.env' });

// Use a valid-length placeholder when no real key is set (tests only — never deploy with this)
const raw = process.env.DEPLOYER_PRIVATE_KEY || '';
const PRIVATE_KEY = /^0x[0-9a-fA-F]{64}$/.test(raw) ? raw : '0x' + '0'.repeat(64);
const ETHERSCAN_API_KEY = process.env.ETHERSCAN_API_KEY || '';
const POLYGONSCAN_API_KEY = process.env.POLYGONSCAN_API_KEY || '';
const BSCSCAN_API_KEY = process.env.BSCSCAN_API_KEY || '';
const BASESCAN_API_KEY = process.env.BASESCAN_API_KEY || '';
const ARBISCAN_API_KEY = process.env.ARBISCAN_API_KEY || '';

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  paths: {
    sources: './contracts',
    tests: './test',
    cache: './cache',
    artifacts: './artifacts'
  },
  solidity: {
    compilers: [
      {
        version: '0.8.26',
        settings: {
          optimizer: { enabled: true, runs: 200 },
          evmVersion: 'cancun'
        }
      }
    ]
  },
  networks: {
    hardhat: { chainId: 31337 },
    localhost: { url: 'http://127.0.0.1:8545', chainId: 31337 },
    sepolia: {
      url: process.env.SEPOLIA_RPC_URL || 'https://rpc.ankr.com/eth_sepolia',
      accounts: [PRIVATE_KEY],
      chainId: 11155111
    },
    goerli: {
      url: process.env.GOERLI_RPC_URL || 'https://rpc.ankr.com/eth_goerli',
      accounts: [PRIVATE_KEY],
      chainId: 5
    },
    mainnet: {
      url: process.env.ETH_RPC_URL || 'https://eth.llamarpc.com',
      accounts: [PRIVATE_KEY],
      chainId: 1
    },
    polygon: {
      url: process.env.POLYGON_RPC_URL || 'https://polygon.llamarpc.com',
      accounts: [PRIVATE_KEY],
      chainId: 137
    },
    mumbai: {
      url: process.env.MUMBAI_RPC_URL || 'https://rpc.ankr.com/polygon_mumbai',
      accounts: [PRIVATE_KEY],
      chainId: 80001
    },
    bnb: {
      url: process.env.BSC_RPC_URL || 'https://bsc-dataseed.bnbchain.org',
      accounts: [PRIVATE_KEY],
      chainId: 56
    },
    bnbTestnet: {
      url: 'https://data-seed-prebsc-1-s1.binance.org:8545',
      accounts: [PRIVATE_KEY],
      chainId: 97
    },
    base: {
      url: process.env.BASE_RPC_URL || 'https://mainnet.base.org',
      accounts: [PRIVATE_KEY],
      chainId: 8453
    },
    arbitrum: {
      url: process.env.ARBITRUM_RPC_URL || 'https://arb1.arbitrum.io/rpc',
      accounts: [PRIVATE_KEY],
      chainId: 42161
    },
    optimism: {
      url: process.env.OPTIMISM_RPC_URL || 'https://mainnet.optimism.io',
      accounts: [PRIVATE_KEY],
      chainId: 10
    }
  },
  etherscan: {
    apiKey: {
      mainnet: ETHERSCAN_API_KEY,
      sepolia: ETHERSCAN_API_KEY,
      goerli: ETHERSCAN_API_KEY,
      polygon: POLYGONSCAN_API_KEY,
      polygonMumbai: POLYGONSCAN_API_KEY,
      bsc: BSCSCAN_API_KEY,
      bscTestnet: BSCSCAN_API_KEY,
      base: BASESCAN_API_KEY,
      arbitrumOne: ARBISCAN_API_KEY,
      optimisticEthereum: ETHERSCAN_API_KEY
    }
  },
  gasReporter: {
    enabled: process.env.REPORT_GAS === 'true',
    currency: 'USD',
    coinmarketcap: process.env.COINMARKETCAP_API_KEY
  }
};
