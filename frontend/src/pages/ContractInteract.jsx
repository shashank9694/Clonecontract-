import { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAccount, useChainId, useSwitchChain } from 'wagmi';
import { ConnectButton } from '@rainbow-me/rainbowkit';
import { ethers } from 'ethers';
import { contractApi } from '../services/api';
import { ERC20_ABI, ERC721_ABI, ERC1155_ABI } from '../services/contractService';
import { SUPPORTED_CHAINS } from '../wallet/config';
import FunctionCaller from '../components/FunctionCaller';
import ChainBadge from '../components/ChainBadge';
import { shortAddress, explorerUrl } from '../utils/format';
import toast from 'react-hot-toast';

const TYPE_ABIS = { ERC20: ERC20_ABI, ERC721: ERC721_ABI, ERC1155: ERC1155_ABI };

const WRITE_STATES = new Set(['nonpayable', 'payable']);

function parseFunctions(abi) {
  if (!Array.isArray(abi)) return { reads: [], writes: [] };
  const fns = abi.filter(x => x.type === 'function');
  const reads  = fns.filter(f => !WRITE_STATES.has(f.stateMutability));
  const writes = fns.filter(f => WRITE_STATES.has(f.stateMutability));
  return { reads, writes };
}

function ContractInfoRow({ label, value, mono, link }) {
  if (!value && value !== 0 && value !== false) return null;
  const display = String(value);
  return (
    <div className="flex items-start justify-between gap-4 py-2 border-b border-dark-700 last:border-0">
      <span className="text-slate-400 text-sm flex-shrink-0">{label}</span>
      {link
        ? <a href={link} target="_blank" rel="noopener noreferrer"
            className={`text-sm text-right break-all text-brand-400 hover:underline ${mono ? 'font-mono' : ''}`}>
            {display}
          </a>
        : <span className={`text-sm text-right break-all ${mono ? 'font-mono text-brand-400' : 'text-slate-200'}`}>
            {display}
          </span>
      }
    </div>
  );
}

export default function ContractInteract() {
  const [params] = useSearchParams();
  const { address, isConnected } = useAccount();
  const currentChainId = useChainId();
  const { switchChainAsync } = useSwitchChain();

  const [contractAddress, setContractAddress] = useState(params.get('proxy') || '');
  const [selectedChainId, setSelectedChainId] = useState(
    parseInt(params.get('chainId') || String(currentChainId || 1))
  );
  const [contractType, setContractType] = useState(params.get('type') || 'ERC20');
  const [customAbi, setCustomAbi]       = useState('');
  const [abiMode, setAbiMode]           = useState('standard'); // standard | custom | deployment

  const [contract, setContract]     = useState(null);
  const [abi, setAbi]               = useState([]);
  const [loading, setLoading]       = useState(false);
  const [info, setInfo]             = useState(null);
  const [activeTab, setActiveTab]   = useState('read');
  const [search, setSearch]         = useState('');
  const [deployment, setDeployment] = useState(null);

  const { reads, writes } = useMemo(() => parseFunctions(abi), [abi]);

  const filteredReads  = reads.filter(f  => f.name.toLowerCase().includes(search.toLowerCase()));
  const filteredWrites = writes.filter(f => f.name.toLowerCase().includes(search.toLowerCase()));

  /* ── Load contract ── */
  const handleLoad = async () => {
    if (!contractAddress.match(/^0x[0-9a-fA-F]{40}$/)) { toast.error('Invalid address'); return; }
    setLoading(true);
    setInfo(null);
    setContract(null);

    try {
      // Determine ABI to use
      let resolvedAbi = [];
      if (abiMode === 'custom' && customAbi) {
        resolvedAbi = JSON.parse(customAbi);
      } else if (abiMode === 'deployment') {
        const dep = await contractApi.getDeploymentByProxy(contractAddress, selectedChainId);
        setDeployment(dep.data);
        resolvedAbi = TYPE_ABIS[dep.data.contractType] || ERC20_ABI;
        setContractType(dep.data.contractType);
      } else {
        resolvedAbi = TYPE_ABIS[contractType] || ERC20_ABI;
      }

      setAbi(resolvedAbi);

      // Determine signer vs provider
      // If wallet connected + on correct chain → use signer (enables write calls)
      // Otherwise → use public read-only RPC
      const PUBLIC_RPC_MAP = {
        1: 'https://eth.llamarpc.com', 5: 'https://rpc.ankr.com/eth_goerli',
        11155111: 'https://rpc.ankr.com/eth_sepolia',
        137: 'https://polygon.llamarpc.com', 80001: 'https://rpc.ankr.com/polygon_mumbai',
        56: 'https://bsc-dataseed.bnbchain.org', 97: 'https://data-seed-prebsc-1-s1.binance.org:8545',
        8453: 'https://mainnet.base.org', 42161: 'https://arb1.arbitrum.io/rpc',
        10: 'https://mainnet.optimism.io',
      };
      let signerOrProvider;
      if (isConnected && window.ethereum && currentChainId === selectedChainId) {
        const provider  = new ethers.BrowserProvider(window.ethereum);
        signerOrProvider = await provider.getSigner();
      } else {
        const rpcUrl = PUBLIC_RPC_MAP[selectedChainId] || 'https://eth.llamarpc.com';
        signerOrProvider = new ethers.JsonRpcProvider(rpcUrl);
      }

      const instance = new ethers.Contract(contractAddress, resolvedAbi, signerOrProvider);
      setContract(instance);

      // Read basic info
      const tryCall = async (method, args = []) => {
        try { return await instance[method](...args); } catch { return null; }
      };

      const infoData = { address: contractAddress, chainId: selectedChainId };
      infoData.name   = await tryCall('name');
      infoData.symbol = await tryCall('symbol');
      infoData.owner  = await tryCall('owner');

      if (contractType === 'ERC20' || abiMode === 'deployment') {
        infoData.decimals     = await tryCall('decimals');
        const supply = await tryCall('totalSupply');
        infoData.totalSupply  = supply?.toString();
        infoData.paused       = await tryCall('paused');
        const domSep = await tryCall('DOMAIN_SEPARATOR');
        infoData.hasPermit    = domSep != null;
        const maxFlash = await tryCall('maxFlashLoan', [contractAddress]);
        infoData.hasFlashLoan = maxFlash != null;
      }

      if (contractType === 'ERC721') {
        const supply = await tryCall('totalSupply');
        infoData.totalSupply  = supply?.toString();
        infoData.paused       = await tryCall('paused');
      }

      // Read ERC-1967 impl slot using public RPC for the selected chain
      const IMPL_SLOT = '0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc';
      const PUBLIC_RPC = {
        1:        'https://eth.llamarpc.com',
        5:        'https://rpc.ankr.com/eth_goerli',
        11155111: 'https://rpc.ankr.com/eth_sepolia',
        137:      'https://polygon.llamarpc.com',
        80001:    'https://rpc.ankr.com/polygon_mumbai',
        56:       'https://bsc-dataseed.bnbchain.org',
        97:       'https://data-seed-prebsc-1-s1.binance.org:8545',
        8453:     'https://mainnet.base.org',
        42161:    'https://arb1.arbitrum.io/rpc',
        10:       'https://mainnet.optimism.io',
      };
      try {
        const rpcUrl = PUBLIC_RPC[selectedChainId];
        if (rpcUrl) {
          const rawProvider = new ethers.JsonRpcProvider(rpcUrl);
          const slot = await rawProvider.getStorage(contractAddress, IMPL_SLOT);
          const impl = '0x' + slot.slice(-40);
          if (impl !== '0x0000000000000000000000000000000000000000') {
            infoData.implementationAddress = ethers.getAddress(impl);
            infoData.isProxy = true;
          }
        }
      } catch { /* proxy detection is best-effort */ }

      setInfo(infoData);
      toast.success('Contract loaded!');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  /* ── Switch network if needed ── */
  const ensureNetwork = async () => {
    if (isConnected && currentChainId !== selectedChainId) {
      try {
        await switchChainAsync({ chainId: selectedChainId });
        await new Promise(r => setTimeout(r, 800));
        // Re-wire contract to new signer
        const provider = new ethers.BrowserProvider(window.ethereum);
        const signer   = await provider.getSigner();
        setContract(new ethers.Contract(contractAddress, abi, signer));
        toast.success('Network switched!');
      } catch (e) {
        toast.error(`Switch failed: ${e.message}`);
      }
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-white mb-1">Interact with Contract</h1>
        <p className="text-slate-400">Load any deployed contract and call its functions directly.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">

        {/* ── Left Panel: Load ── */}
        <div className="lg:col-span-2 space-y-4">
          <div className="card">
            <h2 className="font-semibold text-white mb-4">Load Contract</h2>

            {/* Address */}
            <div className="space-y-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Contract / Proxy Address</label>
                <input className="input-field font-mono text-sm" placeholder="0x..."
                  value={contractAddress}
                  onChange={e => setContractAddress(e.target.value)} />
              </div>

              {/* Network */}
              <div>
                <label className="block text-xs text-slate-400 mb-1">Network</label>
                <select className="input-field text-sm" value={selectedChainId}
                  onChange={e => setSelectedChainId(parseInt(e.target.value))}>
                  {SUPPORTED_CHAINS.map(c => (
                    <option key={c.id} value={c.id}>{c.icon} {c.name}</option>
                  ))}
                </select>
              </div>

              {/* ABI mode */}
              <div>
                <label className="block text-xs text-slate-400 mb-1">ABI Source</label>
                <div className="flex gap-1 p-1 bg-dark-700 rounded-lg">
                  {[
                    { id: 'standard',   label: 'Standard' },
                    { id: 'deployment', label: 'My Deploy' },
                    { id: 'custom',     label: 'Custom ABI' }
                  ].map(m => (
                    <button key={m.id} onClick={() => setAbiMode(m.id)}
                      className={`flex-1 py-1.5 rounded-md text-xs font-medium transition-all ${
                        abiMode === m.id ? 'bg-dark-900 text-white' : 'text-slate-400 hover:text-slate-200'
                      }`}>
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {abiMode === 'standard' && (
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Contract Type</label>
                  <select className="input-field text-sm" value={contractType}
                    onChange={e => setContractType(e.target.value)}>
                    <option value="ERC20">ERC20 (+ Permit, Votes, Flash)</option>
                    <option value="ERC721">ERC721 (+ Enumerable, Royalties)</option>
                    <option value="ERC1155">ERC1155 (+ Supply, Burnable)</option>
                  </select>
                </div>
              )}

              {abiMode === 'custom' && (
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Paste ABI (JSON array)</label>
                  <textarea className="input-field text-xs font-mono h-32 resize-none" placeholder='[{"type":"function",...}]'
                    value={customAbi} onChange={e => setCustomAbi(e.target.value)} />
                </div>
              )}

              {abiMode === 'deployment' && (
                <p className="text-xs text-slate-500">
                  ABI will be loaded from your saved deployments automatically.
                </p>
              )}

              {isConnected && currentChainId !== selectedChainId && (
                <button onClick={ensureNetwork}
                  className="w-full py-2 rounded-lg text-xs border border-yellow-500/30 text-yellow-400 hover:bg-yellow-500/5 transition-colors">
                  Switch to {SUPPORTED_CHAINS.find(c => c.id === selectedChainId)?.name}
                </button>
              )}

              <button onClick={handleLoad} disabled={loading} className="btn-primary w-full">
                {loading ? (
                  <span className="flex items-center justify-center gap-2">
                    <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    Loading…
                  </span>
                ) : 'Load Contract'}
              </button>

              {!isConnected && (
                <div className="pt-1">
                  <ConnectButton label="Connect to sign write txs" />
                </div>
              )}
            </div>
          </div>

          {/* Contract Info */}
          {info && (
            <div className="card animate-slide-up">
              <h3 className="font-semibold text-white mb-3 flex items-center gap-2">
                <span className="w-2 h-2 bg-green-400 rounded-full" />
                Contract Info
              </h3>
              <div>
                <ContractInfoRow label="Address"        value={shortAddress(info.address, 8)} mono
                  link={explorerUrl(info.chainId, info.address)} />
                <ContractInfoRow label="Network"        value={<ChainBadge chainId={info.chainId} />} />
                {info.isProxy && (
                  <ContractInfoRow label="Implementation"
                    value={shortAddress(info.implementationAddress, 6)} mono
                    link={explorerUrl(info.chainId, info.implementationAddress)} />
                )}
                <ContractInfoRow label="Name"           value={info.name} />
                <ContractInfoRow label="Symbol"         value={info.symbol} />
                {info.decimals !== undefined && info.decimals !== null && (
                  <ContractInfoRow label="Decimals"     value={info.decimals} />
                )}
                {info.totalSupply && (
                  <ContractInfoRow label="Total Supply"
                    value={info.decimals != null
                      ? (Number(BigInt(info.totalSupply) / BigInt(10 ** info.decimals))).toLocaleString() + ` ${info.symbol || ''}`
                      : info.totalSupply} />
                )}
                <ContractInfoRow label="Owner"          value={info.owner ? shortAddress(info.owner, 6) : null} mono
                  link={info.owner ? explorerUrl(info.chainId, info.owner) : null} />
                {info.paused !== undefined && info.paused !== null && (
                  <ContractInfoRow label="Paused"       value={info.paused ? '⏸ Yes' : '▶ No'} />
                )}
                {info.hasPermit && <ContractInfoRow label="Permit (EIP-2612)" value="✓ Supported" />}
                {info.hasFlashLoan && <ContractInfoRow label="Flash Loans" value="✓ Supported" />}
              </div>

              <div className="mt-3 pt-3 border-t border-dark-600 flex items-center justify-between text-xs text-slate-500">
                <span>{reads.length} read · {writes.length} write functions</span>
                <span>{abi.length} total entries</span>
              </div>
            </div>
          )}
        </div>

        {/* ── Right Panel: Functions ── */}
        <div className="lg:col-span-3">
          {!contract && (
            <div className="card text-center py-20">
              <div className="text-5xl mb-4">⚡</div>
              <h3 className="text-xl font-semibold text-white mb-2">Load a Contract</h3>
              <p className="text-slate-400 text-sm max-w-sm mx-auto">
                Enter any proxy or contract address and select the network. All functions from the ABI
                will appear here — read and write.
              </p>
            </div>
          )}

          {contract && (
            <div className="space-y-4 animate-fade-in">
              {/* Tabs + search */}
              <div className="flex items-center gap-3 flex-wrap">
                <div className="flex gap-1 p-1 bg-dark-700 rounded-xl">
                  <button onClick={() => setActiveTab('read')}
                    className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-all ${
                      activeTab === 'read' ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30' : 'text-slate-400 hover:text-slate-200'
                    }`}>
                    Read ({reads.length})
                  </button>
                  <button onClick={() => setActiveTab('write')}
                    className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-all ${
                      activeTab === 'write' ? 'bg-green-500/20 text-green-300 border border-green-500/30' : 'text-slate-400 hover:text-slate-200'
                    }`}>
                    Write ({writes.length})
                  </button>
                </div>
                <input className="input-field text-sm flex-1 min-w-32" placeholder="Search functions…"
                  value={search} onChange={e => setSearch(e.target.value)} />
              </div>

              {/* Notice for write without wallet */}
              {activeTab === 'write' && !isConnected && (
                <div className="bg-yellow-500/5 border border-yellow-500/20 rounded-xl p-3 flex items-center gap-3">
                  <span className="text-yellow-400">⚠️</span>
                  <p className="text-slate-400 text-sm">Connect your wallet to call write functions.</p>
                  <div className="ml-auto"><ConnectButton /></div>
                </div>
              )}

              {/* Read functions */}
              {activeTab === 'read' && (
                <div className="space-y-2">
                  {filteredReads.length === 0 && (
                    <p className="text-slate-500 text-sm text-center py-8">No read functions found</p>
                  )}
                  {filteredReads.map((fn, i) => (
                    <FunctionCaller key={`r-${i}`} fn={fn} contract={contract} isWrite={false} />
                  ))}
                </div>
              )}

              {/* Write functions */}
              {activeTab === 'write' && (
                <div className="space-y-2">
                  {filteredWrites.length === 0 && (
                    <p className="text-slate-500 text-sm text-center py-8">No write functions found</p>
                  )}
                  {filteredWrites.map((fn, i) => (
                    <FunctionCaller key={`w-${i}`} fn={fn} contract={contract} isWrite={true} />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
