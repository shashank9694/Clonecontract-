import { useState } from 'react';
import { useAccount, useChainId, useSwitchChain } from 'wagmi';
import { ethers } from 'ethers';
import { compileApi, contractApi } from '../services/api';
import { SUPPORTED_CHAINS } from '../wallet/config';
import toast from 'react-hot-toast';

const STEPS = [
  { id: 'compile', label: 'Compile Contract'         },
  { id: 'network', label: 'Switch Network'            },
  { id: 'impl',    label: 'Deploy Implementation'     },
  { id: 'proxy',   label: 'Deploy Proxy + Initialize' },
  { id: 'save',    label: 'Save to Dashboard'         },
];

export default function DeployModal({ cloneData, analysis, onClose, onSuccess }) {
  const { address, isConnected } = useAccount();
  const currentChainId = useChainId();
  const { switchChainAsync } = useSwitchChain();

  const contractType = analysis?.contractType || 'ERC20';

  const [phase, setPhase]         = useState('configure');
  const [activeStep, setActiveStep] = useState(0);
  const [result, setResult]       = useState(null);
  const [targetChainId, setTargetChainId] = useState(
    SUPPORTED_CHAINS.find(c => c.id === (analysis?.chainId || 11155111))?.id ||
    SUPPORTED_CHAINS[6].id  // Sepolia default
  );

  const [config, setConfig] = useState({
    tokenName:     cloneData?.features?.tokenName  || analysis?.metadata?.name   || 'MyToken',
    tokenSymbol:   cloneData?.features?.tokenSymbol || analysis?.metadata?.symbol || 'MTK',
    initialSupply: '1000000',
    decimals:      analysis?.metadata?.decimals ?? 18,
    baseURI:       analysis?.metadata?.baseURI || '',
    proxyType:     cloneData?.proxyType || 'uups',
  });

  /* ── Build initializer calldata ── */
  const buildInitCalldata = () => {
    const decimals = Number(config.decimals);
    if (contractType === 'ERC20') {
      const iface = new ethers.Interface([
        'function initialize(string,string,address,uint256,uint256)'
      ]);
      return iface.encodeFunctionData('initialize', [
        config.tokenName,
        config.tokenSymbol,
        address,
        BigInt(config.initialSupply),   // token units — contract multiplies by 10^decimals
        0n                              // unlimited max supply
      ]);
    }
    if (contractType === 'ERC721') {
      const iface = new ethers.Interface([
        'function initialize(string,string,string,address,uint256,address,uint96)'
      ]);
      return iface.encodeFunctionData('initialize', [
        config.tokenName, config.tokenSymbol,
        config.baseURI || '', address, 0n, address, 500n  // 5% royalty
      ]);
    }
    // ERC1155 / CUSTOM
    const iface = new ethers.Interface([
      'function initialize(string,string,string,address)'
    ]);
    return iface.encodeFunctionData('initialize', [
      config.tokenName, config.tokenSymbol,
      config.baseURI || 'https://api.example.com/{id}.json', address
    ]);
  };

  /* ── Main deploy ── */
  const handleDeploy = async () => {
    if (!isConnected || !address) { toast.error('Connect your wallet first'); return; }
    setPhase('deploying');
    setActiveStep(0);

    const tid = toast.loading('Starting…');
    try {
      // ── 0. Compile ──────────────────────────────────────────────────
      toast.loading('Compiling on server…', { id: tid });
      let compiledAbi, compiledBytecode, proxyArtifact;

      if (cloneData?.abi && cloneData?.bytecode && cloneData?.proxy) {
        compiledAbi      = cloneData.abi;
        compiledBytecode = cloneData.bytecode;
        proxyArtifact    = cloneData.proxy;
      } else {
        const r = await compileApi.compile(cloneData.source, cloneData.contractName);
        if (!r.data.success) throw new Error(r.data.error);
        compiledAbi      = r.data.abi;
        compiledBytecode = r.data.bytecode;
        proxyArtifact    = r.data.proxy;
      }
      setActiveStep(1);

      // ── 1. Switch network if needed ─────────────────────────────────
      if (currentChainId !== targetChainId) {
        toast.loading(`Switching to ${SUPPORTED_CHAINS.find(c => c.id === targetChainId)?.name}…`, { id: tid });
        try {
          await switchChainAsync({ chainId: targetChainId });
        } catch (e) {
          throw new Error(`Network switch failed: ${e.message}`);
        }
        // Wait for provider to settle
        await new Promise(r => setTimeout(r, 1000));
      }
      setActiveStep(2);

      const provider = new ethers.BrowserProvider(window.ethereum);
      const signer   = await provider.getSigner();
      const network  = await provider.getNetwork();
      const chainId  = parseInt(network.chainId.toString());
      const chainInfo = SUPPORTED_CHAINS.find(c => c.id === chainId) || { name: `Chain ${chainId}` };

      // ── 2. Deploy Implementation ────────────────────────────────────
      toast.loading('MetaMask: approve implementation deploy (1 of 2)…', { id: tid });
      const implFactory = new ethers.ContractFactory(compiledAbi, compiledBytecode, signer);
      const implContract = await implFactory.deploy();
      const implReceipt  = await implContract.deploymentTransaction().wait();
      const implAddress  = await implContract.getAddress();
      setActiveStep(3);

      // ── 3. Deploy Proxy ─────────────────────────────────────────────
      let proxyAddress, proxyTxHash;

      if (config.proxyType === 'minimal') {
        toast.loading('MetaMask: approve minimal proxy deploy (2 of 2)…', { id: tid });
        const addrBytes = implAddress.toLowerCase().replace('0x', '');
        const minimalBytecode = `0x3d602d80600a3d3981f3363d3d373d3d3d363d73${addrBytes}5af43d82803e903d91602b57fd5bf3`;
        const tx      = await signer.sendTransaction({ data: minimalBytecode });
        const receipt = await tx.wait();
        proxyAddress = receipt.contractAddress;
        proxyTxHash  = receipt.hash;

        // Initialize
        const initData = buildInitCalldata();
        if (initData && initData !== '0x') {
          const initTx = await signer.sendTransaction({ to: proxyAddress, data: initData });
          await initTx.wait();
        }
      } else {
        // ERC1967Proxy (UUPS or Transparent — same proxy contract)
        toast.loading('MetaMask: approve proxy deploy (2 of 2)…', { id: tid });
        const initData    = buildInitCalldata();
        const proxyFactory = new ethers.ContractFactory(proxyArtifact.abi, proxyArtifact.bytecode, signer);
        const proxyContract = await proxyFactory.deploy(implAddress, initData);
        const proxyReceipt  = await proxyContract.deploymentTransaction().wait();
        proxyAddress = await proxyContract.getAddress();
        proxyTxHash  = proxyReceipt.hash;
      }
      setActiveStep(4);

      // ── 4. Save to DB ───────────────────────────────────────────────
      toast.loading('Saving deployment…', { id: tid });
      await contractApi.saveDeployment({
        userAddress:      address,
        chainId,
        chainName:        chainInfo.name,
        originalContract: analysis?.address,
        contractName:     cloneData?.contractName,
        contractType,
        logicAddress:     implAddress,
        proxyAddress,
        txHash:           proxyTxHash,
        proxyType:        config.proxyType,
        metadata: {
          symbol:   config.tokenSymbol,
          decimals: config.decimals,
          features: cloneData?.features
            ? Object.keys(cloneData.features).filter(k => cloneData.features[k] === true)
            : []
        }
      });

      setResult({ implAddress, proxyAddress, txHash: proxyTxHash, chainId, chainInfo });
      setPhase('done');
      toast.success('Deployed!', { id: tid });
      onSuccess?.({ proxyAddress, implAddress, chainId });
    } catch (err) {
      toast.error(err.message?.slice(0, 100), { id: tid });
      setPhase('configure');
      setActiveStep(0);
    }
  };

  const explorerBase = {
    1: 'https://etherscan.io', 137: 'https://polygonscan.com',
    56: 'https://bscscan.com', 8453: 'https://basescan.org',
    42161: 'https://arbiscan.io', 10: 'https://optimistic.etherscan.io',
    11155111: 'https://sepolia.etherscan.io', 80001: 'https://mumbai.polygonscan.com',
    97: 'https://testnet.bscscan.com'
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="bg-dark-800 border border-dark-600 rounded-2xl w-full max-w-xl max-h-[92vh] overflow-y-auto shadow-2xl">

        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-dark-600">
          <div>
            <h2 className="text-xl font-bold text-white">Deploy {contractType} Clone</h2>
            <p className="text-slate-400 text-xs mt-0.5">{cloneData?.contractName}</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white text-2xl leading-none">&times;</button>
        </div>

        <div className="p-5 space-y-5">

          {/* ── Configure ── */}
          {phase === 'configure' && (
            <>
              {/* Network Selector */}
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">
                  Deploy Network
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {SUPPORTED_CHAINS.map(chain => (
                    <button key={chain.id}
                      onClick={() => setTargetChainId(chain.id)}
                      className={`flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium transition-all ${
                        targetChainId === chain.id
                          ? 'border-brand-500 bg-brand-500/10 text-brand-300'
                          : 'border-dark-600 text-slate-400 hover:border-dark-400 hover:text-slate-200'
                      }`}>
                      <span>{chain.icon}</span>
                      <span className="truncate">{chain.name}</span>
                    </button>
                  ))}
                </div>
                {currentChainId !== targetChainId && (
                  <p className="text-yellow-400 text-xs mt-1.5">
                    Your wallet is on a different network. It will be switched automatically.
                  </p>
                )}
              </div>

              {/* Token config */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Token Name</label>
                  <input className="input-field text-sm" value={config.tokenName}
                    onChange={e => setConfig(p => ({ ...p, tokenName: e.target.value }))} />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Symbol</label>
                  <input className="input-field text-sm" value={config.tokenSymbol}
                    onChange={e => setConfig(p => ({ ...p, tokenSymbol: e.target.value }))} />
                </div>
              </div>

              {contractType === 'ERC20' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Initial Supply (tokens)</label>
                    <input type="number" className="input-field text-sm" value={config.initialSupply}
                      onChange={e => setConfig(p => ({ ...p, initialSupply: e.target.value }))} />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Decimals</label>
                    <input type="number" min="0" max="18" className="input-field text-sm" value={config.decimals}
                      onChange={e => setConfig(p => ({ ...p, decimals: parseInt(e.target.value) }))} />
                  </div>
                </div>
              )}

              {(contractType === 'ERC721' || contractType === 'ERC1155') && (
                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    {contractType === 'ERC721' ? 'Base URI' : 'Metadata URI (with {id})'}
                  </label>
                  <input className="input-field text-sm" value={config.baseURI}
                    placeholder="https://api.example.com/metadata/"
                    onChange={e => setConfig(p => ({ ...p, baseURI: e.target.value }))} />
                </div>
              )}

              <div>
                <label className="block text-xs text-slate-400 mb-1">Proxy Pattern</label>
                <select className="input-field text-sm" value={config.proxyType}
                  onChange={e => setConfig(p => ({ ...p, proxyType: e.target.value }))}>
                  <option value="uups">UUPS — Upgradeable (recommended)</option>
                  <option value="transparent">Transparent — Upgradeable</option>
                  <option value="minimal">EIP-1167 Minimal — Fixed (cheapest)</option>
                </select>
              </div>

              <div className="bg-dark-700 rounded-xl p-4 text-sm">
                <p className="text-slate-300 font-medium mb-2">What happens:</p>
                <ol className="text-slate-400 space-y-1 list-decimal list-inside text-xs">
                  <li>Contract compiled on server (~2s)</li>
                  <li>Network switched automatically if needed</li>
                  <li>MetaMask → sign implementation deploy tx</li>
                  <li>MetaMask → sign proxy deploy + initialize tx</li>
                  <li>Saved to your dashboard — interact from there</li>
                </ol>
              </div>

              <button onClick={handleDeploy} className="btn-primary w-full py-3">
                Compile & Deploy via MetaMask
              </button>
            </>
          )}

          {/* ── Deploying ── */}
          {phase === 'deploying' && (
            <div className="space-y-3 py-2">
              {STEPS.map((step, i) => (
                <div key={step.id} className={`flex items-center gap-3 p-3 rounded-xl border transition-all ${
                  i < activeStep  ? 'border-green-500/40 bg-green-500/5'   :
                  i === activeStep ? 'border-brand-500/50 bg-brand-500/5 animate-pulse' :
                                     'border-dark-600 opacity-30'
                }`}>
                  <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 ${
                    i < activeStep  ? 'bg-green-500 text-white' :
                    i === activeStep ? 'bg-brand-500 text-white' : 'bg-dark-600 text-slate-500'
                  }`}>
                    {i < activeStep ? '✓' : i + 1}
                  </div>
                  <span className={`text-sm font-medium ${
                    i === activeStep ? 'text-white' : i < activeStep ? 'text-green-400' : 'text-slate-500'
                  }`}>{step.label}</span>
                  {i === activeStep && (
                    <span className="ml-auto w-4 h-4 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
                  )}
                </div>
              ))}
              <p className="text-center text-slate-400 text-sm mt-2">
                Check MetaMask for pending approvals…
              </p>
            </div>
          )}

          {/* ── Done ── */}
          {phase === 'done' && result && (
            <div className="space-y-4 animate-slide-up">
              <div className="text-center py-4">
                <div className="text-4xl mb-3">🎉</div>
                <p className="text-green-400 font-bold text-xl">Deployed Successfully!</p>
                <p className="text-slate-400 text-sm">{result.chainInfo?.name}</p>
              </div>

              {[
                { label: 'Proxy Address (interact with this)', value: result.proxyAddress, main: true },
                { label: 'Implementation Address',              value: result.implAddress  },
                { label: 'Transaction Hash',                    value: result.txHash       }
              ].map(row => (
                <div key={row.label}>
                  <p className="text-xs text-slate-400 mb-1">{row.label}</p>
                  <div className={`flex gap-2 items-center p-3 rounded-xl ${
                    row.main ? 'bg-brand-500/10 border border-brand-500/30' : 'bg-dark-700'
                  }`}>
                    <span className={`font-mono text-xs break-all flex-1 ${row.main ? 'text-brand-300' : 'text-slate-300'}`}>
                      {row.value}
                    </span>
                    <button onClick={() => { navigator.clipboard.writeText(row.value); toast.success('Copied!'); }}
                      className="text-slate-500 hover:text-slate-200 flex-shrink-0">
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                    </button>
                  </div>
                </div>
              ))}

              <div className="flex gap-3">
                <button onClick={onClose} className="btn-secondary flex-1">Close</button>
                <a href={`${explorerBase[result.chainId] || 'https://etherscan.io'}/address/${result.proxyAddress}`}
                  target="_blank" rel="noopener noreferrer" className="btn-primary flex-1 text-center">
                  View on Explorer
                </a>
              </div>

              <p className="text-center text-slate-400 text-xs">
                Go to <strong className="text-slate-200">Interact</strong> tab to call any function on this contract
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
