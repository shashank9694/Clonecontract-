import { useState, useEffect } from 'react';
import { verifyApi } from '../services/api';
import { SUPPORTED_CHAINS } from '../wallet/config';
import toast from 'react-hot-toast';

const EXPLORER_BASE = {
  1: 'https://etherscan.io', 137: 'https://polygonscan.com',
  56: 'https://bscscan.com', 8453: 'https://basescan.org',
  42161: 'https://arbiscan.io', 10: 'https://optimistic.etherscan.io',
  11155111: 'https://sepolia.etherscan.io', 80001: 'https://mumbai.polygonscan.com',
  97: 'https://testnet.bscscan.com'
};

const CHAIN_NAMES = {
  1: 'Etherscan', 137: 'Polygonscan', 56: 'BSCScan',
  8453: 'Basescan', 42161: 'Arbiscan', 10: 'Optimism Explorer',
  11155111: 'Sepolia Etherscan', 80001: 'Mumbai Polygonscan',
  97: 'BSCScan Testnet'
};

function StatusBadge({ status }) {
  if (status === 'pending')  return <span className="badge-yellow animate-pulse">Pending…</span>;
  if (status === 'verified') return <span className="badge-green">✓ Verified</span>;
  if (status === 'failed')   return <span className="badge-red">✗ Failed</span>;
  return null;
}

export default function VerifyModal({ deployment, source, onClose }) {
  const chainId = deployment?.chainId;
  const explorerName = CHAIN_NAMES[chainId] || 'Explorer';
  const explorerBase = EXPLORER_BASE[chainId] || 'https://etherscan.io';

  const [implGuid,  setImplGuid]  = useState('');
  const [proxyGuid, setProxyGuid] = useState('');
  const [implStatus,  setImplStatus]  = useState(null);  // null | pending | verified | failed
  const [proxyStatus, setProxyStatus] = useState(null);
  const [implMsg,  setImplMsg]  = useState('');
  const [proxyMsg, setProxyMsg] = useState('');
  const [verifyingImpl,  setVerifyingImpl]  = useState(false);
  const [verifyingProxy, setVerifyingProxy] = useState(false);
  const [initCalldata, setInitCalldata] = useState('');

  // Auto-poll when we have a GUID
  useEffect(() => {
    if (!implGuid || implStatus === 'verified' || implStatus === 'failed') return;
    const id = setInterval(async () => {
      const r = await verifyApi.checkStatus(implGuid, chainId).catch(() => null);
      if (!r) return;
      const s = r.data;
      if (s.verified) { setImplStatus('verified'); setImplMsg(s.message); clearInterval(id); }
      else if (s.failed) { setImplStatus('failed'); setImplMsg(s.message); clearInterval(id); }
      else { setImplStatus('pending'); setImplMsg(s.message); }
    }, 5000);
    return () => clearInterval(id);
  }, [implGuid, implStatus, chainId]);

  useEffect(() => {
    if (!proxyGuid || proxyStatus === 'verified' || proxyStatus === 'failed') return;
    const id = setInterval(async () => {
      const r = await verifyApi.checkStatus(proxyGuid, chainId).catch(() => null);
      if (!r) return;
      const s = r.data;
      if (s.verified) { setProxyStatus('verified'); setProxyMsg(s.message); clearInterval(id); }
      else if (s.failed) { setProxyStatus('failed'); setProxyMsg(s.message); clearInterval(id); }
      else { setProxyStatus('pending'); setProxyMsg(s.message); }
    }, 5000);
    return () => clearInterval(id);
  }, [proxyGuid, proxyStatus, chainId]);

  const handleVerifyImpl = async () => {
    if (!source) { toast.error('Source code required'); return; }
    setVerifyingImpl(true);
    const tid = toast.loading('Submitting implementation to ' + explorerName + '…');
    try {
      const r = await verifyApi.verifyContract({
        address:      deployment.logicAddress,
        chainId,
        source,
        contractName: deployment.contractName
      });
      if (r.data.success && r.data.guid) {
        setImplGuid(r.data.guid);
        setImplStatus('pending');
        setImplMsg('Queued — polling every 5 seconds…');
        toast.success('Submitted! GUID: ' + r.data.guid, { id: tid });
      } else {
        setImplStatus('failed');
        setImplMsg(r.data.error || 'Unknown error');
        toast.error(r.data.error || 'Verification rejected', { id: tid });
      }
    } catch (err) {
      setImplStatus('failed');
      setImplMsg(err.message);
      toast.error(err.message, { id: tid });
    } finally {
      setVerifyingImpl(false);
    }
  };

  const handleVerifyProxy = async () => {
    setVerifyingProxy(true);
    const tid = toast.loading('Submitting proxy to ' + explorerName + '…');
    try {
      const r = await verifyApi.verifyProxy({
        proxyAddress:          deployment.proxyAddress,
        chainId,
        implementationAddress: deployment.logicAddress,
        initCalldata:          initCalldata || '0x'
      });
      if (r.data.success && r.data.guid) {
        setProxyGuid(r.data.guid);
        setProxyStatus('pending');
        setProxyMsg('Queued — polling every 5 seconds…');
        toast.success('Submitted! GUID: ' + r.data.guid, { id: tid });
      } else {
        setProxyStatus('failed');
        setProxyMsg(r.data.error || 'Unknown error');
        toast.error(r.data.error || 'Verification rejected', { id: tid });
      }
    } catch (err) {
      setProxyStatus('failed');
      setProxyMsg(err.message);
      toast.error(err.message, { id: tid });
    } finally {
      setVerifyingProxy(false);
    }
  };

  const short = (addr) => addr ? addr.slice(0, 10) + '…' + addr.slice(-8) : '—';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="bg-dark-800 border border-dark-600 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl">

        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-dark-600">
          <div>
            <h2 className="text-xl font-bold text-white">Verify on {explorerName}</h2>
            <p className="text-slate-400 text-xs mt-0.5">{deployment?.contractName}</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white text-2xl">&times;</button>
        </div>

        <div className="p-5 space-y-5">

          {/* Info */}
          <div className="bg-dark-700 rounded-xl p-4 text-sm space-y-2">
            <div className="flex justify-between">
              <span className="text-slate-400">Implementation</span>
              <a href={`${explorerBase}/address/${deployment?.logicAddress}`} target="_blank"
                rel="noopener noreferrer" className="font-mono text-brand-400 hover:underline text-xs">
                {short(deployment?.logicAddress)}
              </a>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Proxy</span>
              <a href={`${explorerBase}/address/${deployment?.proxyAddress}`} target="_blank"
                rel="noopener noreferrer" className="font-mono text-brand-400 hover:underline text-xs">
                {short(deployment?.proxyAddress)}
              </a>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Compiler</span>
              <span className="text-slate-200">v0.8.26 · optimizer 200 · cancun</span>
            </div>
          </div>

          {/* Step 1: Verify Implementation */}
          <div className="card">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold text-white">Step 1 — Verify Implementation</h3>
              <StatusBadge status={implStatus} />
            </div>
            <p className="text-slate-400 text-sm mb-3">
              Verifies your clone contract source code so the logic is readable on {explorerName}.
            </p>

            {!source && (
              <div className="bg-yellow-500/5 border border-yellow-500/20 rounded-xl p-3 mb-3">
                <p className="text-yellow-400 text-sm">
                  Source code not available — regenerate the clone on the Clone page, then come back here.
                </p>
              </div>
            )}

            {implStatus === 'failed' && (
              <div className="bg-red-500/5 border border-red-500/20 rounded-xl p-3 mb-3">
                <p className="text-red-400 text-sm font-mono break-all">{implMsg}</p>
              </div>
            )}

            {implStatus === 'pending' && (
              <div className="bg-yellow-500/5 border border-yellow-500/20 rounded-xl p-3 mb-3">
                <p className="text-yellow-400 text-sm">{implMsg}</p>
                {implGuid && <p className="text-slate-500 text-xs mt-1 font-mono">GUID: {implGuid}</p>}
              </div>
            )}

            {implStatus === 'verified' && (
              <div className="bg-green-500/10 border border-green-500/20 rounded-xl p-3 mb-3">
                <p className="text-green-400 text-sm font-semibold">✓ {implMsg}</p>
                <a href={`${explorerBase}/address/${deployment?.logicAddress}#code`}
                  target="_blank" rel="noopener noreferrer"
                  className="text-brand-400 text-xs hover:underline mt-1 block">
                  View verified source on {explorerName} →
                </a>
              </div>
            )}

            <button onClick={handleVerifyImpl}
              disabled={verifyingImpl || implStatus === 'verified' || implStatus === 'pending' || !source}
              className="btn-primary w-full disabled:opacity-50">
              {verifyingImpl ? (
                <span className="flex items-center justify-center gap-2">
                  <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Submitting…
                </span>
              ) : implStatus === 'verified' ? 'Already Verified ✓' : 'Submit Implementation for Verification'}
            </button>
          </div>

          {/* Step 2: Verify Proxy */}
          <div className="card">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold text-white">Step 2 — Verify Proxy Contract</h3>
              <StatusBadge status={proxyStatus} />
            </div>
            <p className="text-slate-400 text-sm mb-3">
              Verifies the ERC1967Proxy so {explorerName} shows the proxy → implementation link.
              Verify Step 1 first.
            </p>

            <div className="mb-3">
              <label className="block text-xs text-slate-400 mb-1">
                Init Calldata (the encoded initialize() call used during deploy)
              </label>
              <input className="input-field font-mono text-xs"
                placeholder="0x... (paste from DeployModal or leave 0x)"
                value={initCalldata} onChange={e => setInitCalldata(e.target.value)} />
              <p className="text-slate-600 text-xs mt-1">
                Find this in MetaMask tx history → your proxy deploy tx → input data
              </p>
            </div>

            {proxyStatus === 'failed' && (
              <div className="bg-red-500/5 border border-red-500/20 rounded-xl p-3 mb-3">
                <p className="text-red-400 text-sm font-mono break-all">{proxyMsg}</p>
              </div>
            )}

            {proxyStatus === 'pending' && (
              <div className="bg-yellow-500/5 border border-yellow-500/20 rounded-xl p-3 mb-3">
                <p className="text-yellow-400 text-sm">{proxyMsg}</p>
                {proxyGuid && <p className="text-slate-500 text-xs mt-1 font-mono">GUID: {proxyGuid}</p>}
              </div>
            )}

            {proxyStatus === 'verified' && (
              <div className="bg-green-500/10 border border-green-500/20 rounded-xl p-3 mb-3">
                <p className="text-green-400 text-sm font-semibold">✓ {proxyMsg}</p>
                <a href={`${explorerBase}/address/${deployment?.proxyAddress}#code`}
                  target="_blank" rel="noopener noreferrer"
                  className="text-brand-400 text-xs hover:underline mt-1 block">
                  View on {explorerName} →
                </a>
              </div>
            )}

            <button onClick={handleVerifyProxy}
              disabled={verifyingProxy || proxyStatus === 'verified' || proxyStatus === 'pending' || implStatus !== 'verified'}
              className="btn-secondary w-full disabled:opacity-50">
              {verifyingProxy ? (
                <span className="flex items-center justify-center gap-2">
                  <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                  Submitting…
                </span>
              ) : proxyStatus === 'verified' ? 'Proxy Verified ✓'
                : implStatus !== 'verified' ? 'Verify Implementation First'
                : 'Submit Proxy for Verification'}
            </button>
          </div>

          {/* Manual fallback */}
          <details className="card cursor-pointer">
            <summary className="font-medium text-slate-300 text-sm">Manual verification on {explorerName}</summary>
            <div className="mt-3 text-sm text-slate-400 space-y-2">
              <p>If automatic verification fails, do it manually:</p>
              <ol className="list-decimal list-inside space-y-1.5 text-xs">
                <li>Go to <a href={`${explorerBase}/address/${deployment?.logicAddress}#code`}
                  target="_blank" rel="noopener noreferrer" className="text-brand-400 hover:underline">
                  Implementation on {explorerName}</a></li>
                <li>Click <strong className="text-slate-200">Verify and Publish</strong></li>
                <li>Select: <strong className="text-slate-200">Solidity (Standard JSON Input)</strong></li>
                <li>Compiler: <strong className="text-slate-200">v0.8.26</strong></li>
                <li>Paste the generated source code</li>
                <li>Enable optimizer: <strong className="text-slate-200">200 runs</strong></li>
                <li>EVM version: <strong className="text-slate-200">cancun</strong></li>
              </ol>
            </div>
          </details>

        </div>
      </div>
    </div>
  );
}
