import { Link } from 'react-router-dom';
import { ConnectButton } from '@rainbow-me/rainbowkit';
import { SUPPORTED_CHAINS } from '../wallet/config';

const FEATURES = [
  { icon: '🔍', title: 'Smart Contract Analysis', desc: 'Detect ERC20, ERC721, ERC1155, and custom contracts. Identify all functions, events, features, and proxy patterns automatically.' },
  { icon: '📋', title: 'Exact Clone Generation', desc: 'Generate production-ready Solidity clones preserving all original functionality — mint, burn, pause, permit, votes, flash loans.' },
  { icon: '🚀', title: 'One-Click Proxy Deploy', desc: 'Deploy UUPS, Transparent, or Minimal proxy clones directly from your browser using MetaMask. No coding required.' },
  { icon: '⬆️', title: 'Upgradeable Contracts', desc: 'Future-proof your deployments with UUPS and Transparent proxy patterns. Upgrade logic without changing the contract address.' },
  { icon: '🛡️', title: 'Security Built-in', desc: 'Every clone includes Ownable, ReentrancyGuard, AccessControl, and OpenZeppelin upgradeable patterns by default.' },
  { icon: '✅', title: 'Auto Verification', desc: 'Automatically verify both implementation and proxy contracts on Etherscan, Polygonscan, BscScan and other explorers.' },
  { icon: '⚡', title: 'EIP-2612 Permit', desc: 'Full permit() function support for gasless approvals. Clones preserve the complete ERC20Permit implementation.' },
  { icon: '📊', title: 'Multi-Chain Dashboard', desc: 'Track all your deployments across Ethereum, Polygon, BNB Chain, Base, Arbitrum, and Optimism from one dashboard.' }
];

const STATS = [
  { value: '10+', label: 'Supported Networks' },
  { value: 'ERC20/721/1155', label: 'Token Standards' },
  { value: 'UUPS + Transparent', label: 'Proxy Patterns' },
  { value: '100%', label: 'OpenZeppelin Compliant' }
];

export default function Landing() {
  return (
    <div className="overflow-hidden">
      {/* Hero */}
      <section className="relative min-h-[90vh] flex items-center">
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute top-20 left-1/4 w-96 h-96 bg-brand-500/5 rounded-full blur-3xl" />
          <div className="absolute bottom-20 right-1/4 w-96 h-96 bg-indigo-500/5 rounded-full blur-3xl" />
        </div>

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 text-center">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-brand-500/10 border border-brand-500/20 text-brand-400 text-sm font-medium mb-8">
            <span className="w-2 h-2 bg-brand-400 rounded-full animate-pulse" />
            Multi-Chain Smart Contract Clone Platform
          </div>

          <h1 className="text-5xl sm:text-6xl lg:text-7xl font-extrabold text-white mb-6 leading-tight">
            Clone Any<br />
            <span className="gradient-text">Smart Contract</span><br />
            in Minutes
          </h1>

          <p className="text-xl text-slate-400 max-w-3xl mx-auto mb-10 leading-relaxed">
            Enter any contract address, analyze its structure, generate an exact clone with all features preserved
            — ERC20 with permit, ERC721 with royalties, ERC1155 — and deploy via proxy pattern using MetaMask.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-4">
            <Link to="/clone" className="btn-primary text-lg px-8 py-4">
              Clone a Contract →
            </Link>
            <Link to="/dashboard" className="btn-secondary text-lg px-8 py-4">
              View Dashboard
            </Link>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 mt-20 max-w-4xl mx-auto">
            {STATS.map(stat => (
              <div key={stat.label} className="text-center">
                <div className="text-2xl font-bold gradient-text">{stat.value}</div>
                <div className="text-slate-400 text-sm mt-1">{stat.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="py-20 border-t border-dark-700">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-4xl font-bold text-white mb-4">Everything You Need</h2>
            <p className="text-slate-400 text-lg max-w-2xl mx-auto">
              A complete platform for analyzing, cloning, deploying, and upgrading smart contracts
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {FEATURES.map(feature => (
              <div key={feature.title} className="card hover:glow-blue group cursor-default">
                <div className="text-3xl mb-3">{feature.icon}</div>
                <h3 className="font-bold text-white mb-2 group-hover:text-brand-400 transition-colors">{feature.title}</h3>
                <p className="text-slate-400 text-sm leading-relaxed">{feature.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Supported Chains */}
      <section className="py-20 border-t border-dark-700">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-4xl font-bold text-white mb-4">Supported Networks</h2>
            <p className="text-slate-400">Deploy across all major EVM-compatible chains</p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-4">
            {SUPPORTED_CHAINS.map(chain => (
              <div key={chain.id}
                className="flex items-center gap-2 px-5 py-3 rounded-xl bg-dark-800 border border-dark-600 hover:border-brand-500/30 transition-all">
                <span className="text-xl">{chain.icon}</span>
                <span className="font-medium text-slate-200">{chain.name}</span>
                <span className="text-slate-500 text-sm">{chain.symbol}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="py-20 border-t border-dark-700">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-4xl font-bold text-white mb-4">How It Works</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
            {[
              { step: '01', title: 'Enter Address', desc: 'Paste any deployed contract address and select the network' },
              { step: '02', title: 'Analyze', desc: 'We fetch the ABI, bytecode, detect type and all features automatically' },
              { step: '03', title: 'Customize Clone', desc: 'Set token name, symbol, supply, and choose proxy pattern' },
              { step: '04', title: 'Deploy', desc: 'MetaMask opens, sign two transactions — implementation + proxy. Done.' }
            ].map((item, i) => (
              <div key={item.step} className="relative">
                {i < 3 && <div className="hidden md:block absolute top-6 left-full w-full h-px bg-gradient-to-r from-brand-500/30 to-transparent z-10" />}
                <div className="card text-center">
                  <div className="text-3xl font-extrabold gradient-text mb-3">{item.step}</div>
                  <h3 className="font-bold text-white mb-2">{item.title}</h3>
                  <p className="text-slate-400 text-sm">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 border-t border-dark-700">
        <div className="max-w-3xl mx-auto px-4 text-center">
          <h2 className="text-4xl font-bold text-white mb-4">Ready to Clone Your First Contract?</h2>
          <p className="text-slate-400 mb-8">Connect your wallet and clone any ERC20, ERC721, or ERC1155 contract in minutes.</p>
          <Link to="/clone" className="btn-primary text-lg px-10 py-4">
            Get Started →
          </Link>
        </div>
      </section>

      <footer className="border-t border-dark-700 py-8 text-center text-slate-500 text-sm">
        <p>CloneContract — Smart Contract Clone & Proxy Redeployment Platform</p>
        <p className="mt-1">Built with OpenZeppelin, ethers.js, and Hardhat</p>
      </footer>
    </div>
  );
}
