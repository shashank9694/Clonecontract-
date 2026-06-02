import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ethers } from 'ethers';
import { verifyApi, compileApi, contractApi } from '../services/api';
import { SUPPORTED_CHAINS } from '../wallet/config';
import toast from 'react-hot-toast';

const EXPLORER_BASE = {
  1: 'https://etherscan.io',        137: 'https://polygonscan.com',
  56: 'https://bscscan.com',        8453: 'https://basescan.org',
  42161: 'https://arbiscan.io',     10: 'https://optimistic.etherscan.io',
  11155111: 'https://sepolia.etherscan.io',
  80001: 'https://mumbai.polygonscan.com',
  97: 'https://testnet.bscscan.com'
};

const EXPLORER_NAME = {
  1: 'Etherscan', 137: 'Polygonscan', 56: 'BSCScan',
  8453: 'Basescan', 42161: 'Arbiscan', 10: 'Optimism Explorer',
  11155111: 'Sepolia Etherscan', 80001: 'Mumbai Polygonscan', 97: 'BSCScan Testnet'
};

function StatusRow({ label, status, message, guid, chainId }) {
  const base = EXPLORER_BASE[chainId] || 'https://bscscan.com';
  return (
    <div className={`flex items-start justify-between gap-3 p-3 rounded-xl border ${
      status === 'verified' ? 'border-green-500/30 bg-green-500/5' :
      status === 'pending'  ? 'border-yellow-500/30 bg-yellow-500/5' :
      status === 'failed'   ? 'border-red-500/30 bg-red-500/5' :
                              'border-dark-600 bg-dark-700'
    }`}>
      <div>
        <p className={`text-sm font-medium ${
          status === 'verified' ? 'text-green-400' :
          status === 'pending'  ? 'text-yellow-400' :
          status === 'failed'   ? 'text-red-400' : 'text-slate-300'
        }`}>
          {status === 'verified' ? '✓' : status === 'pending' ? '⏳' : status === 'failed' ? '✗' : '○'} {label}
        </p>
        {message && <p className="text-xs text-slate-500 mt-0.5 break-all">{message}</p>}
        {guid && <p className="text-xs text-slate-600 mt-0.5 font-mono">GUID: {guid}</p>}
      </div>
      {status === 'verified' && (
        <a href={`${base}/address/${guid ? '' : ''}#code`} target="_blank"
          rel="noopener noreferrer"
          className="text-xs text-brand-400 hover:underline flex-shrink-0">
          View →
        </a>
      )}
      {status === 'pending' && (
        <span className="w-4 h-4 border-2 border-yellow-400 border-t-transparent rounded-full animate-spin flex-shrink-0 mt-0.5" />
      )}
    </div>
  );
}

export default function Verify() {
  const [params] = useSearchParams();

  const [chainId,   setChainId]   = useState(parseInt(params.get('chainId') || '56'));
  const [implAddr,  setImplAddr]  = useState(params.get('impl')  || '');
  const [proxyAddr, setProxyAddr] = useState(params.get('proxy') || '');
  const [source,    setSource]    = useState('');
  const [initData,  setInitData]  = useState('0x');

  const [implStatus,  setImplStatus]  = useState('idle');
  const [proxyStatus, setProxyStatus] = useState('idle');
  const [implMsg,     setImplMsg]     = useState('');
  const [proxyMsg,    setProxyMsg]    = useState('');
  const [implGuid,    setImplGuid]    = useState('');
  const [proxyGuid,   setProxyGuid]   = useState('');
  const [submitting,  setSubmitting]  = useState(false);

  const explorerName = EXPLORER_NAME[chainId] || 'Explorer';
  const explorerBase = EXPLORER_BASE[chainId] || 'https://bscscan.com';

  // Auto-fill from deployment DB if proxy URL param is present
  useEffect(() => {
    const proxy = params.get('proxy');
    const chain = params.get('chainId');
    if (!proxy || !chain) return;
    contractApi.getDeploymentByProxy(proxy, parseInt(chain))
      .then(r => {
        if (r?.data) {
          setImplAddr(r.data.logicAddress || '');
          setProxyAddr(r.data.proxyAddress || '');
          setChainId(r.data.chainId);
        }
      }).catch(() => {});
  }, []);

  // Poll impl status
  useEffect(() => {
    if (!implGuid || implStatus === 'verified' || implStatus === 'failed') return;
    const id = setInterval(async () => {
      try {
        const r = await verifyApi.checkStatus(implGuid, chainId);
        const s = r.data;
        if (s.verified)     { setImplStatus('verified'); setImplMsg(s.message); clearInterval(id); }
        else if (s.failed)  { setImplStatus('failed');   setImplMsg(s.message); clearInterval(id); }
        else                { setImplStatus('pending');  setImplMsg(s.message); }
      } catch {}
    }, 5000);
    return () => clearInterval(id);
  }, [implGuid, implStatus, chainId]);

  // Poll proxy status
  useEffect(() => {
    if (!proxyGuid || proxyStatus === 'verified' || proxyStatus === 'failed') return;
    const id = setInterval(async () => {
      try {
        const r = await verifyApi.checkStatus(proxyGuid, chainId);
        const s = r.data;
        if (s.verified)    { setProxyStatus('verified'); setProxyMsg(s.message); clearInterval(id); }
        else if (s.failed) { setProxyStatus('failed');   setProxyMsg(s.message); clearInterval(id); }
        else               { setProxyStatus('pending');  setProxyMsg(s.message); }
      } catch {}
    }, 5000);
    return () => clearInterval(id);
  }, [proxyGuid, proxyStatus, chainId]);

  const isValidAddr = (a) => { try { return ethers.isAddress(a); } catch { return false; } };

  const handleVerifyImpl = async () => {
    if (!isValidAddr(implAddr)) { toast.error('Enter a valid implementation address'); return; }
    if (!source.trim()) { toast.error('Paste the contract source code'); return; }

    setSubmitting(true);
    const tid = toast.loading(`Submitting to ${explorerName}…`);
    try {
      const r = await verifyApi.verifyContract({
        address:      implAddr,
        chainId,
        source,
        contractName: source.match(/contract\s+(\w+)/)?.[1] || 'Contract'
      });
      if (r.data.success && r.data.guid) {
        setImplGuid(r.data.guid);
        setImplStatus('pending');
        setImplMsg('Queued — checking every 5 seconds…');
        toast.success('Submitted! Polling status…', { id: tid });
      } else {
        setImplStatus('failed');
        setImplMsg(r.data.error || 'Rejected');
        toast.error(r.data.error || 'Rejected', { id: tid });
      }
    } catch (err) {
      setImplStatus('failed');
      setImplMsg(err.message);
      toast.error(err.message, { id: tid });
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyProxy = async () => {
    if (!isValidAddr(proxyAddr)) { toast.error('Enter a valid proxy address'); return; }
    if (!isValidAddr(implAddr))  { toast.error('Enter the implementation address'); return; }

    setSubmitting(true);
    const tid = toast.loading(`Submitting proxy to ${explorerName}…`);
    try {
      const r = await verifyApi.verifyProxy({
        proxyAddress:          proxyAddr,
        chainId,
        implementationAddress: implAddr,
        initCalldata:          initData || '0x'
      });
      if (r.data.success && r.data.guid) {
        setProxyGuid(r.data.guid);
        setProxyStatus('pending');
        setProxyMsg('Queued — checking every 5 seconds…');
        toast.success('Submitted! Polling status…', { id: tid });
      } else {
        setProxyStatus('failed');
        setProxyMsg(r.data.error || 'Rejected');
        toast.error(r.data.error || 'Rejected', { id: tid });
      }
    } catch (err) {
      setProxyStatus('failed');
      setProxyMsg(err.message);
      toast.error(err.message, { id: tid });
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyBoth = async () => {
    await handleVerifyImpl();
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-white mb-1">Verify Contract</h1>
        <p className="text-slate-400">Submit your deployed clone for verification on {explorerName}.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">

        {/* ── Left: Inputs ── */}
        <div className="lg:col-span-2 space-y-4">

          <div className="card">
            <h2 className="font-semibold text-white mb-4">Contract Details</h2>
            <div className="space-y-3">

              <div>
                <label className="block text-xs text-slate-400 mb-1">Network</label>
                <select className="input-field text-sm" value={chainId}
                  onChange={e => setChainId(parseInt(e.target.value))}>
                  {SUPPORTED_CHAINS.map(c => (
                    <option key={c.id} value={c.id}>{c.icon} {c.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Implementation Address <span className="text-red-400">*</span>
                </label>
                <input className={`input-field font-mono text-sm ${
                  implAddr && !isValidAddr(implAddr) ? 'border-red-500/50' : ''
                }`}
                  placeholder="0x... (logic/implementation contract)"
                  value={implAddr} onChange={e => setImplAddr(e.target.value)} />
                {implAddr && isValidAddr(implAddr) && (
                  <a href={`${explorerBase}/address/${implAddr}`} target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-brand-400 hover:underline mt-1 block">
                    View on {explorerName} →
                  </a>
                )}
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Proxy Address <span className="text-slate-500">(optional)</span>
                </label>
                <input className="input-field font-mono text-sm"
                  placeholder="0x... (proxy/deployed contract address)"
                  value={proxyAddr} onChange={e => setProxyAddr(e.target.value)} />
                {proxyAddr && isValidAddr(proxyAddr) && (
                  <a href={`${explorerBase}/address/${proxyAddr}`} target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-brand-400 hover:underline mt-1 block">
                    View on {explorerName} →
                  </a>
                )}
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Init Calldata <span className="text-slate-500">(for proxy verification)</span>
                </label>
                <input className="input-field font-mono text-xs"
                  placeholder="0x (from deploy tx input data)"
                  value={initData} onChange={e => setInitData(e.target.value)} />
              </div>

            </div>
          </div>

          {/* Status cards */}
          {(implStatus !== 'idle' || proxyStatus !== 'idle') && (
            <div className="card space-y-3">
              <h3 className="font-semibold text-white text-sm">Verification Status</h3>
              {implStatus !== 'idle' && (
                <StatusRow label="Implementation" status={implStatus}
                  message={implMsg} guid={implGuid} chainId={chainId} />
              )}
              {proxyStatus !== 'idle' && (
                <StatusRow label="Proxy" status={proxyStatus}
                  message={proxyMsg} guid={proxyGuid} chainId={chainId} />
              )}

              {implStatus === 'verified' && (
                <a href={`${explorerBase}/address/${implAddr}#code`}
                  target="_blank" rel="noopener noreferrer"
                  className="btn-primary w-full text-center text-sm block">
                  View Verified Contract on {explorerName}
                </a>
              )}
            </div>
          )}
        </div>

        {/* ── Right: Source + Actions ── */}
        <div className="lg:col-span-3 space-y-4">
          <div className="card">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-semibold text-white">Source Code</h2>
              <span className="text-xs text-slate-500">Compiler: v0.8.26 · optimizer 200 · cancun</span>
            </div>
            <p className="text-slate-400 text-sm mb-3">
              Paste the Solidity source code generated by the Clone page.
              Go to <strong className="text-slate-200">Clone → Generate Clone → copy the .sol tab</strong>.
            </p>
            <textarea
              className="input-field font-mono text-xs h-72 resize-none"
              placeholder={`// SPDX-License-Identifier: MIT\npragma solidity ^0.8.24;\n\nimport "@openzeppelin/contracts-upgradeable/..."\n\ncontract TetherUSDToken is ...`}
              value={source}
              onChange={e => setSource(e.target.value)}
              spellCheck={false}
            />
            {source && (
              <p className="text-slate-500 text-xs mt-1">
                {source.split('\n').length} lines · {Math.round(source.length / 1024 * 10) / 10} KB
                {source.match(/contract\s+(\w+)/)?.[1] && (
                  <> · Contract: <span className="text-brand-400">{source.match(/contract\s+(\w+)/)[1]}</span></>
                )}
              </p>
            )}
          </div>

          {/* Actions */}
          <div className="card space-y-3">
            <h3 className="font-semibold text-white">Verify</h3>

            <button
              onClick={handleVerifyImpl}
              disabled={submitting || implStatus === 'pending' || implStatus === 'verified' || !source.trim() || !isValidAddr(implAddr)}
              className="btn-primary w-full disabled:opacity-50">
              {submitting && implStatus === 'idle' ? (
                <span className="flex items-center justify-center gap-2">
                  <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Submitting…
                </span>
              ) : implStatus === 'verified' ? '✓ Implementation Verified'
                : implStatus === 'pending' ? '⏳ Pending on ' + explorerName
                : 'Step 1 — Verify Implementation Contract'}
            </button>

            <button
              onClick={handleVerifyProxy}
              disabled={submitting || proxyStatus === 'pending' || proxyStatus === 'verified'
                || !isValidAddr(proxyAddr) || !isValidAddr(implAddr)
                || implStatus !== 'verified'}
              className="btn-secondary w-full disabled:opacity-50">
              {proxyStatus === 'verified' ? '✓ Proxy Verified'
                : proxyStatus === 'pending' ? '⏳ Pending on ' + explorerName
                : implStatus !== 'verified' ? 'Step 2 — Verify Proxy (do Step 1 first)'
                : 'Step 2 — Verify Proxy Contract'}
            </button>

            <div className="pt-1 border-t border-dark-600">
              <p className="text-xs text-slate-500 text-center">
                Uses your <code className="text-slate-400">BSCSCAN_API_KEY</code> from <code className="text-slate-400">.env</code>
                · Standard JSON Input · MIT license
              </p>
            </div>
          </div>

          {/* Manual guide */}
          <details className="card">
            <summary className="font-medium text-slate-300 text-sm cursor-pointer">
              Manual verification guide (if auto-verify fails)
            </summary>
            <ol className="mt-3 space-y-2 text-sm text-slate-400 list-decimal list-inside">
              <li>
                Open{' '}
                <a href={`${explorerBase}/address/${implAddr || '0x'}#code`}
                  target="_blank" rel="noopener noreferrer"
                  className="text-brand-400 hover:underline">
                  implementation contract on {explorerName}
                </a>
              </li>
              <li>Click <strong className="text-slate-200">Contract → Verify and Publish</strong></li>
              <li>Select: <strong className="text-slate-200">Solidity (Standard JSON Input)</strong></li>
              <li>Compiler version: <strong className="text-slate-200">v0.8.26+commit.8a97fa7a</strong></li>
              <li>Upload or paste source code from the Clone page</li>
              <li>Enable optimizer: <strong className="text-slate-200">200 runs</strong></li>
              <li>EVM version: <strong className="text-slate-200">cancun</strong></li>
              <li>No constructor arguments for implementation</li>
              <li>Click <strong className="text-slate-200">Verify and Publish</strong></li>
            </ol>
          </details>

        </div>
      </div>
    </div>
  );
}
