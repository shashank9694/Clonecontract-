import { SUPPORTED_CHAINS } from '../wallet/config';

export default function ChainBadge({ chainId }) {
  const chain = SUPPORTED_CHAINS.find(c => c.id === chainId);
  if (!chain) return <span className="badge-gray">{chainId}</span>;

  return (
    <span className="badge-blue gap-1">
      <span>{chain.icon}</span>
      {chain.name}
    </span>
  );
}

export function ChainSelector({ value, onChange, className = '' }) {
  return (
    <select
      value={value}
      onChange={e => onChange(parseInt(e.target.value))}
      className={`input-field ${className}`}
    >
      {SUPPORTED_CHAINS.map(chain => (
        <option key={chain.id} value={chain.id}>
          {chain.name} ({chain.symbol})
        </option>
      ))}
    </select>
  );
}
