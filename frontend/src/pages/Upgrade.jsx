import { useState } from 'react';
import { useAccount, useWalletClient } from 'wagmi';
import { useSearchParams } from 'react-router-dom';
import { ConnectButton } from '@rainbow-me/rainbowkit';
import { ethers } from 'ethers';
import { contractApi } from '../services/api';
import { SUPPORTED_CHAINS } from '../wallet/config';
import toast from 'react-hot-toast';

const UPGRADE_ABI = ['function upgradeToAndCall(address newImplementation, bytes calldata data)'];

export default function Upgrade() {
  const { address, isConnected } = useAccount();
  const { data: walletClient } = useWalletClient();
  const [params] = useSearchParams();

  const [proxyAddress, setProxyAddress] = useState(params.get('proxy') || '');
  const [newImplAddress, setNewImplAddress] = useState('');
  const [chainId, setChainId] = useState(parseInt(params.get('chainId') || '1'));
  const [initCalldata, setInitCalldata] = useState('0x');
  const [upgrading, setUpgrading] = useState(false);
  const [lookupResult, setLookupResult] = useState(null);
  const [lookingUp, setLookingUp] = useState(false);

  const handleLookup = async () => {
    if (!proxyAddress.match(/^0x[0-9a-fA-F]{40}$/)) { toast.error('Invalid proxy address'); return; }
    setLookingUp(true);
    try {
      const result = await contractApi.getDeploymentByProxy(proxyAddress, chainId);
      setLookupResult(result.data);
      toast.success('Deployment found!');
    } catch {
      toast.error('Deployment not found in database. You can still upgrade if you own the proxy.');
      setLookupResult(null);
    } finally {
      setLookingUp(false);
    }
  };

  const handleGetImpl = async () => {
    if (!proxyAddress.match(/^0x[0-9a-fA-F]{40}$/)) return;
    try {
      const result = await contractApi.getImplementation(proxyAddress, chainId);
      toast.success(`Current implementation: ${result.data.implementationAddress}`);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleUpgrade = async () => {
    if (!isConnected) { toast.error('Connect wallet'); return; }
    if (!proxyAddress.match(/^0x[0-9a-fA-F]{40}$/) || !newImplAddress.match(/^0x[0-9a-fA-F]{40}$/)) {
      toast.error('Invalid addresses'); return;
    }

    setUpgrading(true);
    const toastId = toast.loading('Sending upgrade transaction...');

    try {
      const provider = new ethers.BrowserProvider(window.ethereum);
      const signer = await provider.getSigner();

      const iface = new ethers.Interface(UPGRADE_ABI);
      const data = iface.encodeFunctionData('upgradeToAndCall', [newImplAddress, initCalldata || '0x']);

      const tx = await signer.sendTransaction({ to: proxyAddress, data });
      toast.loading('Waiting for confirmation...', { id: toastId });
      const receipt = await tx.wait();

      await contractApi.upgradeContract({
        proxyAddress,
        newImplementationAddress: newImplAddress,
        userAddress: address,
        chainId,
        txHash: receipt.hash
      });

      toast.success(`Upgraded! Tx: ${receipt.hash.slice(0, 10)}...`, { id: toastId });
      setLookupResult(prev => prev ? { ...prev, logicAddress: newImplAddress, status: 'upgraded' } : prev);
    } catch (err) {
      toast.error(err.message, { id: toastId });
    } finally {
      setUpgrading(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-white mb-2">Upgrade Contract</h1>
        <p className="text-slate-400">Upgrade the implementation of a UUPS or Transparent proxy contract.</p>
      </div>

      {!isConnected && (
        <div className="card mb-6 text-center py-8">
          <p className="text-slate-400 mb-4">Connect your wallet to upgrade contracts.</p>
          <ConnectButton />
        </div>
      )}

      {/* Proxy Lookup */}
      <div className="card mb-6">
        <h2 className="font-semibold text-white mb-4 flex items-center gap-2">
          <span>🔍</span> Find Proxy Contract
        </h2>
        <div className="space-y-3">
          <div>
            <label className="block text-sm text-slate-400 mb-1">Proxy Address</label>
            <input className="input-field font-mono" placeholder="0x..."
              value={proxyAddress} onChange={e => setProxyAddress(e.target.value)} />
          </div>
          <div>
            <label className="block text-sm text-slate-400 mb-1">Network</label>
            <select className="input-field" value={chainId} onChange={e => setChainId(parseInt(e.target.value))}>
              {SUPPORTED_CHAINS.map(c => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}
            </select>
          </div>
          <div className="flex gap-3">
            <button onClick={handleLookup} disabled={lookingUp} className="btn-secondary flex-1">
              {lookingUp ? 'Looking up...' : 'Lookup Deployment'}
            </button>
            <button onClick={handleGetImpl} className="btn-secondary flex-1">
              Read Implementation Slot
            </button>
          </div>
        </div>

        {lookupResult && (
          <div className="mt-4 p-4 bg-dark-700 rounded-xl border border-dark-600 space-y-2 text-sm animate-fade-in">
            <div className="flex justify-between">
              <span className="text-slate-400">Contract Name</span>
              <span className="text-slate-200 font-medium">{lookupResult.contractName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Type</span>
              <span className="text-slate-200">{lookupResult.contractType}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Proxy Type</span>
              <span className="text-slate-200 uppercase">{lookupResult.proxyType}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Current Logic</span>
              <span className="font-mono text-brand-400 text-xs">
                {lookupResult.logicAddress?.slice(0, 10)}...{lookupResult.logicAddress?.slice(-8)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Status</span>
              <span className={lookupResult.status === 'upgraded' ? 'text-purple-400' : 'text-green-400'}>
                {lookupResult.status}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Upgrade Form */}
      <div className="card">
        <h2 className="font-semibold text-white mb-4 flex items-center gap-2">
          <span>⬆️</span> Upgrade Implementation
        </h2>

        <div className="space-y-4">
          <div>
            <label className="block text-sm text-slate-400 mb-1">New Implementation Address</label>
            <input className="input-field font-mono" placeholder="0x... (deployed logic contract)"
              value={newImplAddress} onChange={e => setNewImplAddress(e.target.value)} />
            <p className="text-xs text-slate-500 mt-1">
              Deploy your new implementation contract first, then enter its address here.
            </p>
          </div>

          <div>
            <label className="block text-sm text-slate-400 mb-1">Initialization Calldata (optional)</label>
            <input className="input-field font-mono text-sm" placeholder="0x (leave empty if no re-initialization needed)"
              value={initCalldata} onChange={e => setInitCalldata(e.target.value)} />
            <p className="text-xs text-slate-500 mt-1">
              Encoded calldata for any function to call on the new implementation after upgrade.
            </p>
          </div>

          {/* Warning */}
          <div className="bg-yellow-500/5 border border-yellow-500/20 rounded-xl p-4">
            <div className="flex items-start gap-3">
              <span className="text-yellow-400 text-lg">⚠️</span>
              <div>
                <p className="text-yellow-400 text-sm font-medium">Before Upgrading</p>
                <ul className="text-slate-400 text-xs mt-1 space-y-1 list-disc list-inside">
                  <li>Ensure you are the owner/admin of the proxy</li>
                  <li>The new implementation must be compatible with existing storage layout</li>
                  <li>Test the upgrade on a testnet first</li>
                  <li>UUPS proxies: new implementation must also include upgradeToAndCall</li>
                </ul>
              </div>
            </div>
          </div>

          <button onClick={handleUpgrade} disabled={upgrading || !isConnected} className="btn-primary w-full">
            {upgrading ? (
              <span className="flex items-center justify-center gap-2">
                <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                Upgrading...
              </span>
            ) : 'Upgrade Contract'}
          </button>
        </div>
      </div>

      {/* Info */}
      <div className="card mt-6">
        <h3 className="font-semibold text-white mb-4">Proxy Patterns Supported</h3>
        <div className="space-y-3">
          {[
            { name: 'UUPS (ERC-1967)', desc: 'Upgrade logic is in the implementation. Call upgradeToAndCall() on the proxy.', badge: 'badge-green' },
            { name: 'Transparent Proxy', desc: 'Admin calls upgrade() on the ProxyAdmin contract. Standard OpenZeppelin pattern.', badge: 'badge-blue' },
            { name: 'EIP-1167 Minimal', desc: 'Fixed implementation clone. Cannot be upgraded — redeploy if needed.', badge: 'badge-yellow' }
          ].map(item => (
            <div key={item.name} className="flex items-start gap-3 p-3 bg-dark-700 rounded-lg">
              <span className={`badge ${item.badge} flex-shrink-0 mt-0.5`}>{item.name}</span>
              <p className="text-slate-400 text-sm">{item.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
