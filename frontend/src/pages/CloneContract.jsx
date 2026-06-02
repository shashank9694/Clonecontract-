import { useState } from 'react';
import { useAccount } from 'wagmi';
import { ConnectButton } from '@rainbow-me/rainbowkit';
import { contractApi, compileApi } from '../services/api';
import { SUPPORTED_CHAINS } from '../wallet/config';
import ContractAnalysisCard from '../components/ContractAnalysisCard';
import CodeViewer from '../components/CodeViewer';
import DeployModal from '../components/DeployModal';
import { FeatureList } from '../components/FeatureBadge';
import toast from 'react-hot-toast';

const PROXY_OPTIONS = [
  { value: 'uups', label: 'UUPS Proxy', desc: 'Recommended. Upgrade logic in implementation. More gas efficient.' },
  { value: 'transparent', label: 'Transparent Proxy', desc: 'Upgrade logic via admin. Full OpenZeppelin support.' },
  { value: 'minimal', label: 'EIP-1167 Minimal Clone', desc: 'Cheapest deployment. Fixed implementation, no upgrade.' }
];

export default function CloneContract() {
  const { address, isConnected } = useAccount();

  const [contractAddress, setContractAddress] = useState('');
  const [chainId, setChainId] = useState(1);
  const [analyzing, setAnalyzing] = useState(false);
  const [generating, setGenerating] = useState(false);

  const [analysis, setAnalysis] = useState(null);
  const [cloneData, setCloneData] = useState(null);
  const [showDeploy, setShowDeploy] = useState(false);
  const [activeTab, setActiveTab] = useState('contract'); // contract | script | factory

  const [options, setOptions] = useState({
    tokenName: '', tokenSymbol: '', initialSupply: '1000000', decimals: 18,
    baseURI: '', proxyType: 'uups',
    mintable: true, burnable: true, pausable: false,
    permit: true, votes: false, snapshot: false,
    accessControl: false, flashLoans: false, royalties: false
  });

  const handleAnalyze = async () => {
    if (!contractAddress.trim()) { toast.error('Enter a contract address'); return; }
    if (!contractAddress.match(/^0x[0-9a-fA-F]{40}$/)) { toast.error('Invalid address format'); return; }

    setAnalyzing(true);
    setAnalysis(null);
    setCloneData(null);

    try {
      const result = await contractApi.analyze(contractAddress.trim(), chainId);
      setAnalysis(result.data);
      setOptions(prev => ({
        ...prev,
        tokenName: result.data.metadata?.name || prev.tokenName,
        tokenSymbol: result.data.metadata?.symbol || prev.tokenSymbol,
        decimals: result.data.metadata?.decimals ?? prev.decimals,
        baseURI: result.data.metadata?.baseURI || prev.baseURI,
        mintable: result.data.features.includes('mintable'),
        burnable: result.data.features.includes('burnable'),
        pausable: result.data.features.includes('pausable'),
        permit: result.data.features.includes('permit'),
        votes: result.data.features.includes('votes'),
        snapshot: result.data.features.includes('snapshot'),
        accessControl: result.data.features.includes('accessControl'),
        flashLoans: result.data.features.includes('flashLoans'),
        royalties: result.data.features.includes('royalties')
      }));
      toast.success(`Detected: ${result.data.contractType} contract`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setAnalyzing(false);
    }
  };

  const handleGenerate = async () => {
    if (!analysis) return;
    setGenerating(true);
    try {
      // generate-and-compile: returns source + ABI + bytecode in one call
      const result = await compileApi.generateAndCompile(analysis, options);
      if (!result.data.success && result.data.error) {
        throw new Error(result.data.error);
      }
      setCloneData(result.data);
      setActiveTab('contract');
      const warn = result.data.warnings?.length > 0 ? ` (${result.data.warnings.length} warnings)` : '';
      toast.success(`Clone generated & compiled${warn}!`);
    } catch (err) {
      // Fallback: generate source only (no compile)
      try {
        const fallback = await contractApi.generateClone(analysis, options);
        setCloneData(fallback.data);
        setActiveTab('contract');
        toast.success('Clone generated (use Hardhat to compile & deploy)');
      } catch {
        toast.error(err.message);
      }
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-white mb-2">Clone Contract</h1>
        <p className="text-slate-400">Analyze any deployed contract and generate an upgradeable clone with all features preserved.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">
        {/* Left column: Input + Config */}
        <div className="lg:col-span-2 space-y-6">
          {/* Input */}
          <div className="card">
            <h2 className="font-semibold text-white mb-4 flex items-center gap-2">
              <span className="feature-icon text-sm">1</span> Contract Address
            </h2>

            <div className="space-y-3">
              <input
                className="input-field font-mono text-sm"
                placeholder="0x1234...abcd"
                value={contractAddress}
                onChange={e => setContractAddress(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleAnalyze()}
              />

              <select
                className="input-field"
                value={chainId}
                onChange={e => setChainId(parseInt(e.target.value))}
              >
                {SUPPORTED_CHAINS.map(chain => (
                  <option key={chain.id} value={chain.id}>{chain.icon} {chain.name} ({chain.symbol})</option>
                ))}
              </select>

              <button
                onClick={handleAnalyze}
                disabled={analyzing}
                className="btn-primary w-full"
              >
                {analyzing ? (
                  <span className="flex items-center justify-center gap-2">
                    <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    Analyzing...
                  </span>
                ) : 'Analyze Contract'}
              </button>
            </div>

            {/* Quick examples */}
            <div className="mt-4">
              <p className="text-xs text-slate-500 mb-2">Try examples (Ethereum mainnet):</p>
              <div className="flex flex-wrap gap-2">
                {[
                  { label: 'USDT', addr: '0xdac17f958d2ee523a2206206994597c13d831ec7' },
                  { label: 'USDC', addr: '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48' },
                  { label: 'LINK', addr: '0x514910771af9ca656af840dff83e8264ecf986ca' }
                ].map(ex => (
                  <button key={ex.label}
                    onClick={() => { setContractAddress(ex.addr); setChainId(1); }}
                    className="text-xs px-2 py-1 rounded bg-dark-600 text-slate-400 hover:text-brand-400 hover:bg-dark-500 transition-colors">
                    {ex.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Clone Options (shown after analysis) */}
          {analysis && (
            <div className="card animate-slide-up">
              <h2 className="font-semibold text-white mb-4 flex items-center gap-2">
                <span className="feature-icon text-sm">2</span> Clone Configuration
              </h2>

              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Token Name</label>
                    <input className="input-field text-sm" value={options.tokenName}
                      onChange={e => setOptions(p => ({ ...p, tokenName: e.target.value }))} />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Symbol</label>
                    <input className="input-field text-sm" value={options.tokenSymbol}
                      onChange={e => setOptions(p => ({ ...p, tokenSymbol: e.target.value }))} />
                  </div>
                </div>

                {analysis.contractType === 'ERC20' && (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Initial Supply</label>
                      <input type="number" className="input-field text-sm" value={options.initialSupply}
                        onChange={e => setOptions(p => ({ ...p, initialSupply: e.target.value }))} />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Decimals</label>
                      <input type="number" className="input-field text-sm" value={options.decimals} min="0" max="18"
                        onChange={e => setOptions(p => ({ ...p, decimals: parseInt(e.target.value) }))} />
                    </div>
                  </div>
                )}

                {(analysis.contractType === 'ERC721' || analysis.contractType === 'ERC1155') && (
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">
                      {analysis.contractType === 'ERC721' ? 'Base URI' : 'Metadata URI'}
                    </label>
                    <input className="input-field text-sm" value={options.baseURI}
                      placeholder="https://api.example.com/metadata/"
                      onChange={e => setOptions(p => ({ ...p, baseURI: e.target.value }))} />
                  </div>
                )}

                {/* Proxy type */}
                <div>
                  <label className="block text-xs text-slate-400 mb-2">Proxy Pattern</label>
                  <div className="space-y-2">
                    {PROXY_OPTIONS.map(opt => (
                      <label key={opt.value}
                        className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-all ${
                          options.proxyType === opt.value
                            ? 'border-brand-500/50 bg-brand-500/5'
                            : 'border-dark-600 hover:border-dark-500'
                        }`}>
                        <input type="radio" name="proxyType" value={opt.value}
                          checked={options.proxyType === opt.value}
                          onChange={e => setOptions(p => ({ ...p, proxyType: e.target.value }))}
                          className="mt-1 accent-brand-500" />
                        <div>
                          <div className="text-sm font-medium text-slate-200">{opt.label}</div>
                          <div className="text-xs text-slate-500">{opt.desc}</div>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Feature toggles */}
                {analysis.contractType === 'ERC20' && (
                  <div>
                    <label className="block text-xs text-slate-400 mb-2">Features</label>
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { key: 'mintable', label: 'Mintable' },
                        { key: 'burnable', label: 'Burnable' },
                        { key: 'pausable', label: 'Pausable' },
                        { key: 'permit', label: 'Permit (EIP-2612)' },
                        { key: 'votes', label: 'Votes (ERC20Votes)' },
                        { key: 'snapshot', label: 'Snapshot' },
                        { key: 'accessControl', label: 'Access Control' },
                        { key: 'flashLoans', label: 'Flash Loans' }
                      ].map(feat => (
                        <label key={feat.key}
                          className={`flex items-center gap-2 px-3 py-2 rounded-lg border cursor-pointer transition-all text-sm ${
                            options[feat.key]
                              ? 'border-brand-500/40 bg-brand-500/5 text-brand-400'
                              : 'border-dark-600 text-slate-400 hover:border-dark-500'
                          }`}>
                          <input type="checkbox" className="accent-brand-500"
                            checked={!!options[feat.key]}
                            onChange={e => setOptions(p => ({ ...p, [feat.key]: e.target.checked }))} />
                          {feat.label}
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                {analysis.contractType === 'ERC721' && (
                  <div>
                    <label className="block text-xs text-slate-400 mb-2">Features</label>
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { key: 'pausable', label: 'Pausable' },
                        { key: 'royalties', label: 'ERC-2981 Royalties' }
                      ].map(feat => (
                        <label key={feat.key}
                          className={`flex items-center gap-2 px-3 py-2 rounded-lg border cursor-pointer text-sm transition-all ${
                            options[feat.key]
                              ? 'border-brand-500/40 bg-brand-500/5 text-brand-400'
                              : 'border-dark-600 text-slate-400'
                          }`}>
                          <input type="checkbox" className="accent-brand-500"
                            checked={!!options[feat.key]}
                            onChange={e => setOptions(p => ({ ...p, [feat.key]: e.target.checked }))} />
                          {feat.label}
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                <button onClick={handleGenerate} disabled={generating} className="btn-primary w-full">
                  {generating ? (
                    <span className="flex items-center justify-center gap-2">
                      <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      Generating...
                    </span>
                  ) : 'Generate Clone'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right column: Analysis + Generated Code */}
        <div className="lg:col-span-3 space-y-6">
          {!analysis && !analyzing && (
            <div className="card text-center py-20">
              <div className="text-6xl mb-4">🔍</div>
              <h3 className="text-xl font-semibold text-white mb-2">Enter a Contract Address</h3>
              <p className="text-slate-400">We'll analyze the contract, detect its type and features, then generate an upgradeable clone.</p>
            </div>
          )}

          {analyzing && (
            <div className="card text-center py-20">
              <div className="w-16 h-16 border-4 border-brand-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
              <p className="text-slate-400">Analyzing contract bytecode and fetching ABI...</p>
            </div>
          )}

          {analysis && !analyzing && (
            <ContractAnalysisCard analysis={analysis} />
          )}

          {cloneData && (
            <div className="animate-slide-up space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-bold text-white text-lg">Generated Clone</h2>
                <div className="flex items-center gap-2">
                  {cloneData.bytecode
                    ? <span className="badge-green">Compiled ✓</span>
                    : <span className="badge-yellow">Source Only</span>
                  }
                  {isConnected ? (
                    <button onClick={() => setShowDeploy(true)} className="btn-primary">
                      Deploy Clone
                    </button>
                  ) : (
                    <ConnectButton label="Connect to Deploy" />
                  )}
                </div>
              </div>

              {/* Tabs */}
              <div className="flex gap-1 p-1 bg-dark-700 rounded-xl w-fit flex-wrap">
                {[
                  { id: 'contract', label: `${cloneData.contractName}.sol` },
                  { id: 'flattened', label: 'Flattened (for Verify)' },
                  { id: 'script', label: 'deploy.js' },
                  { id: 'factory', label: 'ProxyFactory.sol' }
                ].map(tab => (
                  <button key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-all ${
                      activeTab === tab.id ? 'bg-dark-900 text-white' : 'text-slate-400 hover:text-slate-200'
                    }`}>
                    {tab.label}
                  </button>
                ))}
              </div>

              {activeTab === 'contract' && (
                <CodeViewer
                  code={cloneData.source}
                  language="solidity"
                  title={`${cloneData.contractName}.sol`}
                  downloadName={`${cloneData.contractName}.sol`}
                />
              )}
              {activeTab === 'flattened' && cloneData.flattenedSource && (
                <div className="space-y-2">
                  <div className="bg-green-500/5 border border-green-500/20 rounded-xl p-3 text-sm text-green-400">
                    This flattened file has all OpenZeppelin imports inlined. Use this on the <strong>Verify</strong> page — paste it as the source code.
                  </div>
                  <CodeViewer
                    code={cloneData.flattenedSource}
                    language="solidity"
                    title={`${cloneData.contractName}_flat.sol`}
                    downloadName={`${cloneData.contractName}_flat.sol`}
                  />
                </div>
              )}
              {activeTab === 'script' && (
                <CodeViewer
                  code={cloneData.deployScript}
                  language="javascript"
                  title="deploy.js"
                  downloadName="deploy.js"
                />
              )}
              {activeTab === 'factory' && (
                <CodeViewer
                  code={cloneData.proxyFactory}
                  language="solidity"
                  title="ProxyFactory.sol"
                  downloadName="ProxyFactory.sol"
                />
              )}
            </div>
          )}
        </div>
      </div>

      {showDeploy && cloneData && analysis && (
        <DeployModal
          cloneData={cloneData}
          analysis={analysis}
          onClose={() => setShowDeploy(false)}
          onSuccess={() => setShowDeploy(false)}
        />
      )}
    </div>
  );
}
