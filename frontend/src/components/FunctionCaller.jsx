import { useState } from 'react';
import { ethers } from 'ethers';
import toast from 'react-hot-toast';

const TYPE_HINTS = {
  address:  'e.g. 0xABC...',
  uint256:  'e.g. 1000000000000000000',
  uint8:    'e.g. 18',
  uint96:   'e.g. 500',
  bytes32:  'e.g. 0xabc...',
  bytes:    'e.g. 0x (or leave empty)',
  string:   'e.g. Hello',
  bool:     'true or false',
};

function parseArg(value, type) {
  const t = type.replace(/\[\]$/, '').toLowerCase();
  if (type.endsWith('[]')) return value.split(',').map(v => parseArg(v.trim(), t));
  if (t === 'bool') return value === 'true' || value === '1';
  if (t.startsWith('uint') || t.startsWith('int')) return BigInt(value);
  if (t === 'bytes32') return value.startsWith('0x') ? value : ethers.encodeBytes32String(value);
  if (t === 'bytes') return value || '0x';
  return value;
}

function formatResult(value, outputs) {
  if (value === undefined || value === null) return '—';
  if (Array.isArray(value)) return value.map((v, i) => formatResult(v, outputs?.[i] ? [outputs[i]] : [])).join(', ');
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'object') return JSON.stringify(value, (_, v) => typeof v === 'bigint' ? v.toString() : v, 2);
  return String(value);
}

export default function FunctionCaller({ fn, contract, isWrite }) {
  const [args, setArgs]       = useState(Array(fn.inputs?.length || 0).fill(''));
  const [result, setResult]   = useState(null);
  const [loading, setLoading] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [value, setValue]     = useState(''); // ETH value for payable

  const call = async () => {
    if (!contract) { toast.error('Contract not loaded'); return; }
    setLoading(true);
    setResult(null);
    try {
      const parsedArgs = fn.inputs?.map((inp, i) => parseArg(args[i] || '', inp.type)) || [];
      let res;
      if (isWrite) {
        const overrides = fn.stateMutability === 'payable' && value
          ? { value: ethers.parseEther(value) }
          : {};
        const tx = await contract[fn.name](...parsedArgs, overrides);
        setResult({ type: 'tx', hash: tx.hash || tx });
        if (tx.wait) {
          toast.loading('Waiting for confirmation…', { id: 'tx' });
          const receipt = await tx.wait();
          setResult({ type: 'receipt', hash: receipt.hash, gasUsed: receipt.gasUsed?.toString() });
          toast.success('Transaction confirmed!', { id: 'tx' });
        }
      } else {
        res = await contract[fn.name](...parsedArgs);
        setResult({ type: 'value', data: formatResult(res, fn.outputs) });
      }
    } catch (err) {
      const msg = err.reason || err.shortMessage || err.message || 'Call failed';
      setResult({ type: 'error', message: msg });
      toast.error(msg.slice(0, 80));
    } finally {
      setLoading(false);
    }
  };

  const badgeColor = isWrite
    ? fn.stateMutability === 'payable' ? 'badge-yellow' : 'badge-green'
    : 'badge-blue';
  const badgeLabel = fn.stateMutability === 'payable' ? 'payable' : isWrite ? 'write' : 'read';

  return (
    <div className={`border rounded-xl transition-all ${
      isWrite ? 'border-green-500/20 hover:border-green-500/40' : 'border-blue-500/20 hover:border-blue-500/40'
    }`}>
      {/* Header */}
      <button
        onClick={() => setExpanded(e => !e)}
        className="w-full flex items-center justify-between p-3 text-left"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className={badgeColor}>{badgeLabel}</span>
          <span className="font-mono text-sm font-semibold text-slate-200 truncate">{fn.name}</span>
          {fn.inputs?.length > 0 && (
            <span className="text-slate-500 text-xs hidden sm:block truncate">
              ({fn.inputs.map(i => `${i.type} ${i.name}`).join(', ')})
            </span>
          )}
        </div>
        <svg className={`w-4 h-4 text-slate-400 flex-shrink-0 transition-transform ${expanded ? 'rotate-180' : ''}`}
          fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {/* Expanded form */}
      {expanded && (
        <div className="px-3 pb-3 space-y-3 border-t border-dark-600 pt-3">
          {fn.inputs?.map((inp, i) => (
            <div key={i}>
              <label className="block text-xs text-slate-400 mb-1">
                <span className="font-mono text-brand-400">{inp.type}</span>{' '}
                <span className="text-slate-300">{inp.name || `param${i}`}</span>
              </label>
              <input
                className="input-field text-sm font-mono"
                placeholder={TYPE_HINTS[inp.type.replace(/\[\]$/, '')] || `${inp.type}`}
                value={args[i]}
                onChange={e => setArgs(a => { const n = [...a]; n[i] = e.target.value; return n; })}
              />
            </div>
          ))}

          {fn.stateMutability === 'payable' && (
            <div>
              <label className="block text-xs text-slate-400 mb-1">ETH value to send</label>
              <input className="input-field text-sm" placeholder="0.0" value={value}
                onChange={e => setValue(e.target.value)} />
            </div>
          )}

          <button
            onClick={call}
            disabled={loading}
            className={`w-full py-2 rounded-lg text-sm font-semibold transition-all ${
              isWrite
                ? 'bg-green-500/10 border border-green-500/30 text-green-300 hover:bg-green-500/20'
                : 'bg-blue-500/10 border border-blue-500/30 text-blue-300 hover:bg-blue-500/20'
            } disabled:opacity-50`}
          >
            {loading ? (
              <span className="flex items-center justify-center gap-2">
                <span className="w-3 h-3 border-2 border-current border-t-transparent rounded-full animate-spin" />
                {isWrite ? 'Sending…' : 'Calling…'}
              </span>
            ) : isWrite ? `Send Transaction` : `Call ${fn.name}`}
          </button>

          {/* Result */}
          {result && (
            <div className={`rounded-lg p-3 text-xs font-mono ${
              result.type === 'error'   ? 'bg-red-500/10 border border-red-500/20 text-red-400' :
              result.type === 'receipt' ? 'bg-green-500/10 border border-green-500/20 text-green-400' :
              result.type === 'tx'      ? 'bg-yellow-500/10 border border-yellow-500/20 text-yellow-400' :
              'bg-dark-700 border border-dark-600 text-slate-300'
            }`}>
              {result.type === 'value' && (
                <div>
                  <p className="text-slate-500 text-xs mb-1">Result:</p>
                  <p className="break-all">{result.data}</p>
                  {fn.outputs?.[0] && (
                    <p className="text-slate-500 text-xs mt-1">type: {fn.outputs[0].type}</p>
                  )}
                </div>
              )}
              {result.type === 'tx' && (
                <div>
                  <p className="text-slate-400 text-xs mb-1">Tx submitted:</p>
                  <p className="break-all">{result.hash}</p>
                </div>
              )}
              {result.type === 'receipt' && (
                <div>
                  <p className="text-green-300 mb-1">✓ Confirmed!</p>
                  <p className="break-all text-slate-400">{result.hash}</p>
                  <p className="text-slate-500 mt-1">Gas used: {parseInt(result.gasUsed).toLocaleString()}</p>
                </div>
              )}
              {result.type === 'error' && (
                <p className="break-all">{result.message}</p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
