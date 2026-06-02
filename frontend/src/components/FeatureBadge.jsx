const FEATURE_LABELS = {
  mintable: { label: 'Mintable', color: 'badge-green' },
  burnable: { label: 'Burnable', color: 'badge-red' },
  pausable: { label: 'Pausable', color: 'badge-yellow' },
  permit: { label: 'Permit (EIP-2612)', color: 'badge-purple' },
  votes: { label: 'Votes', color: 'badge-blue' },
  snapshot: { label: 'Snapshot', color: 'badge-blue' },
  accessControl: { label: 'Access Control', color: 'badge-purple' },
  ownable: { label: 'Ownable', color: 'badge-gray' },
  uupsUpgradeable: { label: 'UUPS', color: 'badge-green' },
  upgradeable: { label: 'Upgradeable', color: 'badge-green' },
  initializable: { label: 'Initializable', color: 'badge-gray' },
  royalties: { label: 'ERC-2981 Royalties', color: 'badge-purple' },
  flashLoans: { label: 'Flash Loans', color: 'badge-yellow' },
  approvable: { label: 'Approvable', color: 'badge-gray' },
  transferEvents: { label: 'Transfer Events', color: 'badge-gray' },
  approvalEvents: { label: 'Approval Events', color: 'badge-gray' }
};

export default function FeatureBadge({ feature }) {
  const config = FEATURE_LABELS[feature] || { label: feature, color: 'badge-gray' };
  return <span className={config.color}>{config.label}</span>;
}

export function FeatureList({ features = [] }) {
  return (
    <div className="flex flex-wrap gap-2">
      {features.map(f => <FeatureBadge key={f} feature={f} />)}
      {features.length === 0 && <span className="text-slate-500 text-sm">No special features detected</span>}
    </div>
  );
}
