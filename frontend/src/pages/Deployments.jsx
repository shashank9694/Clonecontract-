import { useState } from 'react';
import { useAccount } from 'wagmi';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ConnectButton } from '@rainbow-me/rainbowkit';
import { contractApi } from '../services/api';
import { SUPPORTED_CHAINS } from '../wallet/config';
import ChainBadge from '../components/ChainBadge';
import VerifyModal from '../components/VerifyModal';

const TYPE_ICONS = { ERC20: '🪙', ERC721: '🖼️', ERC1155: '🎮', CUSTOM: '⚙️' };
const STATUS_CLASSES = { deployed: 'badge-green', pending: 'badge-yellow', failed: 'badge-red', upgraded: 'badge-purple' };

function ExplorerLink({ address, chainId, type = 'address' }) {
  const chainUrls = {
    1: 'https://etherscan.io',
    137: 'https://polygonscan.com',
    56: 'https://bscscan.com',
    8453: 'https://basescan.org',
    42161: 'https://arbiscan.io',
    10: 'https://optimistic.etherscan.io',
    11155111: 'https://sepolia.etherscan.io',
    80001: 'https://mumbai.polygonscan.com',
    97: 'https://testnet.bscscan.com'
  };
  const base = chainUrls[chainId] || 'https://etherscan.io';
  return (
    <a href={`${base}/${type}/${address}`} target="_blank" rel="noopener noreferrer"
      className="font-mono text-brand-400 hover:text-brand-300 text-xs hover:underline">
      {address.slice(0, 8)}...{address.slice(-6)}
    </a>
  );
}

export default function Deployments() {
  const { address, isConnected } = useAccount();
  const [filterChain, setFilterChain] = useState('');
  const [filterType, setFilterType] = useState('');
  const [page, setPage] = useState(1);
  const [expandedId, setExpandedId] = useState(null);
  const [verifyDep, setVerifyDep] = useState(null);  // deployment to verify
  const [verifySource, setVerifySource] = useState('');
  const [sourceInput, setSourceInput] = useState({});

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['deployments', address, filterChain, filterType, page],
    queryFn: () => contractApi.getHistory(address, {
      chainId: filterChain || undefined,
      page,
      limit: 10
    }),
    enabled: !!address
  });

  if (!isConnected) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-20 text-center">
        <div className="text-6xl mb-6">🔒</div>
        <h2 className="text-3xl font-bold text-white mb-4">Connect Wallet</h2>
        <ConnectButton />
      </div>
    );
  }

  const deployments = (data?.deployments || []).filter(d =>
    filterType ? d.contractType === filterType : true
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold text-white">My Deployments</h1>
          <p className="text-slate-400 mt-1">All your deployed clone contracts across chains</p>
        </div>
        <Link to="/clone" className="btn-primary">+ New Clone</Link>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 mb-6">
        <select className="input-field w-auto text-sm" value={filterChain}
          onChange={e => { setFilterChain(e.target.value); setPage(1); }}>
          <option value="">All Chains</option>
          {SUPPORTED_CHAINS.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select className="input-field w-auto text-sm" value={filterType}
          onChange={e => { setFilterType(e.target.value); setPage(1); }}>
          <option value="">All Types</option>
          {['ERC20', 'ERC721', 'ERC1155', 'CUSTOM'].map(t => <option key={t} value={t}>{t}</option>)}
        </select>
        <button onClick={() => refetch()} className="btn-secondary text-sm py-2">Refresh</button>
      </div>

      {isLoading && (
        <div className="card text-center py-16">
          <div className="w-10 h-10 border-2 border-brand-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-slate-400">Loading deployments...</p>
        </div>
      )}

      {!isLoading && deployments.length === 0 && (
        <div className="card text-center py-16">
          <div className="text-5xl mb-4">📭</div>
          <p className="text-slate-300 font-medium mb-2">No deployments found</p>
          <p className="text-slate-400 text-sm mb-6">
            {filterChain || filterType ? 'Try clearing the filters.' : 'Deploy your first clone!'}
          </p>
          <Link to="/clone" className="btn-primary">Clone a Contract</Link>
        </div>
      )}

      {deployments.length > 0 && (
        <div className="space-y-3">
          {deployments.map(dep => (
            <div key={dep._id} className="card hover:border-dark-500 transition-all">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-2xl flex-shrink-0">{TYPE_ICONS[dep.contractType] || '⚙️'}</span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-white">{dep.contractName}</span>
                      {dep.metadata?.symbol && <span className="text-slate-400 text-sm">({dep.metadata.symbol})</span>}
                      <span className={STATUS_CLASSES[dep.status] || 'badge-gray'}>{dep.status}</span>
                      <ChainBadge chainId={dep.chainId} />
                      <span className={`badge ${dep.contractType === 'ERC20' ? 'badge-blue' : dep.contractType === 'ERC721' ? 'badge-purple' : 'badge-yellow'}`}>{dep.contractType}</span>
                      {dep.proxyType && <span className="badge-gray">{dep.proxyType.toUpperCase()}</span>}
                    </div>
                    <div className="flex items-center gap-3 mt-1 flex-wrap">
                      <span className="text-slate-500 text-xs">
                        Proxy: <ExplorerLink address={dep.proxyAddress} chainId={dep.chainId} />
                      </span>
                      {dep.logicAddress && (
                        <span className="text-slate-500 text-xs">
                          Logic: <ExplorerLink address={dep.logicAddress} chainId={dep.chainId} />
                        </span>
                      )}
                      <span className="text-slate-600 text-xs">
                        {new Date(dep.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-shrink-0 flex-wrap">
                  <button
                    onClick={() => setExpandedId(expandedId === dep._id ? null : dep._id)}
                    className="text-xs px-3 py-1.5 rounded-lg bg-dark-600 hover:bg-dark-500 text-slate-300 transition-colors">
                    {expandedId === dep._id ? 'Less' : 'Details'}
                  </button>
                  <Link
                    to={`/interact?proxy=${dep.proxyAddress}&chainId=${dep.chainId}&type=${dep.contractType}`}
                    className="text-xs px-3 py-1.5 rounded-lg bg-brand-500/10 border border-brand-500/20 hover:bg-brand-500/20 text-brand-300 transition-colors">
                    Interact ⚡
                  </Link>
                  <button
                    onClick={() => { setVerifyDep(dep); setVerifySource(sourceInput[dep._id] || ''); }}
                    className={`text-xs px-3 py-1.5 rounded-lg transition-colors ${
                      dep.verified
                        ? 'bg-green-500/10 border border-green-500/20 text-green-300'
                        : 'bg-purple-500/10 border border-purple-500/20 text-purple-300 hover:bg-purple-500/20'
                    }`}>
                    {dep.verified ? '✓ Verified' : 'Verify'}
                  </button>
                  <Link to={`/upgrade?proxy=${dep.proxyAddress}&chainId=${dep.chainId}`}
                    className="text-xs px-3 py-1.5 rounded-lg bg-dark-600 hover:bg-dark-500 text-slate-300 transition-colors">
                    Upgrade
                  </Link>
                </div>
              </div>

              {/* Expanded details */}
              {expandedId === dep._id && (
                <div className="mt-4 pt-4 border-t border-dark-600 animate-fade-in">
                  {/* Source input for verification */}
                  {!dep.verified && (
                    <div className="mb-4">
                      <label className="block text-xs text-slate-400 mb-1">
                        Paste clone source code to enable verification
                      </label>
                      <textarea
                        className="input-field text-xs font-mono h-24 resize-none"
                        placeholder="// SPDX-License-Identifier: MIT&#10;pragma solidity ^0.8.24;&#10;..."
                        value={sourceInput[dep._id] || ''}
                        onChange={e => setSourceInput(p => ({ ...p, [dep._id]: e.target.value }))}
                      />
                    </div>
                  )}
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
                    {dep.originalContract && (
                      <div>
                        <div className="text-slate-500 text-xs mb-1">Original Contract</div>
                        <ExplorerLink address={dep.originalContract} chainId={dep.chainId} />
                      </div>
                    )}
                    {dep.txHash && (
                      <div>
                        <div className="text-slate-500 text-xs mb-1">Deploy Tx</div>
                        <ExplorerLink address={dep.txHash} chainId={dep.chainId} type="tx" />
                      </div>
                    )}
                    {dep.metadata?.decimals !== undefined && (
                      <div>
                        <div className="text-slate-500 text-xs mb-1">Decimals</div>
                        <span className="text-slate-300">{dep.metadata.decimals}</span>
                      </div>
                    )}
                    {dep.metadata?.features?.length > 0 && (
                      <div className="col-span-full">
                        <div className="text-slate-500 text-xs mb-2">Features</div>
                        <div className="flex flex-wrap gap-1">
                          {dep.metadata.features.map(f => (
                            <span key={f} className="badge-gray text-xs">{f}</span>
                          ))}
                        </div>
                      </div>
                    )}
                    {dep.upgrades?.length > 0 && (
                      <div className="col-span-full">
                        <div className="text-slate-500 text-xs mb-2">Upgrade History ({dep.upgrades.length})</div>
                        <div className="space-y-1">
                          {dep.upgrades.map((u, i) => (
                            <div key={i} className="text-xs text-slate-400">
                              {new Date(u.upgradedAt).toLocaleDateString()} → <ExplorerLink address={u.newLogicAddress} chainId={dep.chainId} />
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Pagination */}
      {data?.pages > 1 && (
        <div className="flex items-center justify-center gap-3 mt-6">
          <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1} className="btn-secondary py-2 px-4 text-sm disabled:opacity-50">
            Previous
          </button>
          <span className="text-slate-400 text-sm">Page {page} of {data.pages}</span>
          <button onClick={() => setPage(p => Math.min(data.pages, p + 1))} disabled={page === data.pages} className="btn-secondary py-2 px-4 text-sm disabled:opacity-50">
            Next
          </button>
        </div>
      )}

      {/* Verify Modal */}
      {verifyDep && (
        <VerifyModal
          deployment={verifyDep}
          source={sourceInput[verifyDep._id] || verifySource}
          onClose={() => { setVerifyDep(null); setVerifySource(''); }}
        />
      )}
    </div>
  );
}
