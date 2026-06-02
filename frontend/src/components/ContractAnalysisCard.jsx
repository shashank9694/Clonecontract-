import { FeatureList } from './FeatureBadge';
import ChainBadge from './ChainBadge';

const CONTRACT_TYPE_COLORS = {
  ERC20: 'from-blue-500/20 to-cyan-500/20 border-blue-500/30',
  ERC721: 'from-purple-500/20 to-pink-500/20 border-purple-500/30',
  ERC1155: 'from-orange-500/20 to-yellow-500/20 border-orange-500/30',
  CUSTOM: 'from-slate-500/20 to-gray-500/20 border-slate-500/30'
};

const CONTRACT_TYPE_ICONS = { ERC20: '🪙', ERC721: '🖼️', ERC1155: '🎮', CUSTOM: '⚙️' };

function InfoRow({ label, value, mono }) {
  if (!value) return null;
  return (
    <div className="flex items-start justify-between gap-4 py-2 border-b border-dark-600 last:border-0">
      <span className="text-slate-400 text-sm flex-shrink-0">{label}</span>
      <span className={`text-sm text-right break-all ${mono ? 'font-mono text-brand-400' : 'text-slate-200'}`}>
        {value}
      </span>
    </div>
  );
}

export default function ContractAnalysisCard({ analysis }) {
  const { contractName, contractType, address, chainId, metadata, features, proxyInfo, gasEstimate, bytecodeSizeKB } = analysis;
  const typeColors = CONTRACT_TYPE_COLORS[contractType] || CONTRACT_TYPE_COLORS.CUSTOM;
  const typeIcon = CONTRACT_TYPE_ICONS[contractType] || '⚙️';

  return (
    <div className="animate-slide-up space-y-4">
      {/* Header */}
      <div className={`card bg-gradient-to-br ${typeColors} border`}>
        <div className="flex items-center gap-3 mb-4">
          <span className="text-3xl">{typeIcon}</span>
          <div>
            <h3 className="text-xl font-bold text-white">{contractName || 'Unknown Contract'}</h3>
            <div className="flex items-center gap-2 mt-1">
              <span className={`badge ${
                contractType === 'ERC20' ? 'badge-blue' :
                contractType === 'ERC721' ? 'badge-purple' :
                contractType === 'ERC1155' ? 'badge-yellow' : 'badge-gray'
              }`}>{contractType}</span>
              <ChainBadge chainId={chainId} />
              {proxyInfo?.isProxy && (
                <span className="badge-green">{proxyInfo.proxyType?.toUpperCase()} Proxy</span>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-1">
          <InfoRow label="Contract Address" value={address} mono />
          {proxyInfo?.isProxy && proxyInfo.implementationAddress && (
            <InfoRow label="Implementation" value={proxyInfo.implementationAddress} mono />
          )}
          {proxyInfo?.isProxy && proxyInfo.adminAddress && (
            <InfoRow label="Admin" value={proxyInfo.adminAddress} mono />
          )}
        </div>
      </div>

      {/* Metadata */}
      {metadata && (
        <div className="card">
          <h4 className="font-semibold text-slate-200 mb-3 flex items-center gap-2">
            <span>📊</span> Contract Info
          </h4>
          <div className="space-y-0">
            {metadata.name && <InfoRow label="Name" value={metadata.name} />}
            {metadata.symbol && <InfoRow label="Symbol" value={metadata.symbol} />}
            {metadata.decimals !== undefined && <InfoRow label="Decimals" value={metadata.decimals} />}
            {metadata.totalSupply && (
              <InfoRow
                label="Total Supply"
                value={metadata.decimals !== undefined
                  ? `${(BigInt(metadata.totalSupply) / BigInt(10 ** metadata.decimals)).toLocaleString()} ${metadata.symbol || ''}`
                  : metadata.totalSupply}
              />
            )}
            {metadata.owner && <InfoRow label="Owner" value={metadata.owner} mono />}
            {metadata.paused !== undefined && <InfoRow label="Paused" value={metadata.paused ? '⏸ Yes' : '▶ No'} />}
            {metadata.baseURI && <InfoRow label="Base URI" value={metadata.baseURI} mono />}
          </div>
        </div>
      )}

      {/* Features */}
      <div className="card">
        <h4 className="font-semibold text-slate-200 mb-3 flex items-center gap-2">
          <span>🔧</span> Detected Features
        </h4>
        <FeatureList features={features} />
      </div>

      {/* Technical Info */}
      <div className="card">
        <h4 className="font-semibold text-slate-200 mb-3 flex items-center gap-2">
          <span>⛽</span> Deployment Estimate
        </h4>
        <div className="space-y-0">
          <InfoRow label="Bytecode Size" value={`${bytecodeSizeKB} KB`} />
          {gasEstimate && (
            <>
              <InfoRow label="Estimated Gas" value={parseInt(gasEstimate.estimatedGas).toLocaleString()} />
              <InfoRow label="Est. Cost (ETH)" value={parseFloat(gasEstimate.estimatedCostEth).toFixed(6)} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
