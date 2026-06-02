# CloneContract — Smart Contract Clone & Proxy Redeployment Platform

Clone any deployed ERC20, ERC721, or ERC1155 contract with all features preserved (permit, votes, flash loans, royalties), deploy via UUPS/Transparent proxy, and manage upgrades from a dashboard.

## Features

- **Contract Analysis** — Fetch ABI, detect type, proxy pattern, and all features
- **ERC20 Clone** — Mint, burn, pause, EIP-2612 permit, votes, snapshot, flash loans
- **ERC721 Clone** — Enumerable, URI storage, pausable, burnable, ERC-2981 royalties
- **ERC1155 Clone** — Batch mint, airdrop, per-token URI, pausable, supply tracking
- **UUPS Proxy** — Upgrade logic without changing contract address
- **Transparent Proxy** — Standard OpenZeppelin proxy admin pattern
- **EIP-1167 Minimal Clone** — Cheapest deployment for immutable clones
- **Multi-chain** — Ethereum, Polygon, BNB, Base, Arbitrum, Optimism + testnets
- **Auto Verification** — Etherscan/Polygonscan/BscScan API integration
- **Dashboard** — Track all deployments and upgrades with full history
- **JWT Auth** — Sign-in with MetaMask using EIP-712 message signing

## Quick Start

### 1. Environment Setup

```bash
cp .env.example .env
# Fill in your API keys, RPC URLs, JWT_SECRET
```

### 2. Backend

```bash
cd backend
npm install
npm run dev
```

### 3. Frontend

```bash
cd frontend
npm install
npm run dev
```

### 4. Hardhat (Contracts)

```bash
cd hardhat
npm install

# Local development
npx hardhat node
npx hardhat run scripts/deploy.js --network localhost

# Testnet deployment
npx hardhat run scripts/deploy.js --network sepolia

# Run tests
npx hardhat test
```

### 5. Docker (Full Stack)

```bash
cp .env.example .env
docker-compose up -d
# Frontend: http://localhost:5173
# Backend:  http://localhost:5000
# MongoDB:  localhost:27017
```

## API Reference

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/contracts/analyze` | Analyze a contract by address |
| POST | `/api/contracts/generate` | Generate Solidity clone code |
| POST | `/api/contracts/deploy` | Save a completed deployment |
| POST | `/api/contracts/upgrade` | Record a proxy upgrade |
| GET | `/api/contracts/history/:address` | Get deployment history |
| GET | `/api/contracts/stats/:address` | Get user statistics |
| POST | `/api/contracts/verify` | Submit contract for verification |
| POST | `/api/contracts/estimate-cost` | Estimate deployment cost |
| GET | `/api/contracts/chains` | Get supported chains |
| GET | `/api/auth/nonce/:address` | Get sign-in nonce |
| POST | `/api/auth/verify` | Verify signature and get JWT |

## Contract Architecture

```
contracts/
- ERC20Clone.sol    — Full ERC20 with permit + votes + flash loans + access control
- ERC721Clone.sol   — Full ERC721 with enumerable + URIStorage + royalties + access control
- ERC1155Clone.sol  — Full ERC1155 with supply + per-token URI + access control
- ProxyFactory.sol  — Deploy UUPS, minimal, and CREATE2 proxies
- CloneFactory.sol  — EIP-1167 minimal proxy factory
```

## Tech Stack

**Frontend**: React 18, Vite, Tailwind CSS, RainbowKit, wagmi v2, ethers v6, React Query
**Backend**: Node.js, Express, MongoDB, ethers v6, express-validator, JWT
**Contracts**: Solidity 0.8.20, OpenZeppelin Contracts v5, Hardhat, UUPS upgradeable
**Infrastructure**: Docker, nginx, MongoDB

## Security

- JWT authentication with MetaMask signature verification
- Rate limiting (global + per-endpoint)
- Input validation with express-validator
- Helmet.js HTTP security headers
- Ownable + AccessControl on all contracts
- ReentrancyGuard on ProxyFactory
- _disableInitializers() in all implementation constructors
