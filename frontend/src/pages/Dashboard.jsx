import { useAccount } from 'wagmi';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ConnectButton } from '@rainbow-me/rainbowkit';
import { contractApi } from '../services/api';
import ChainBadge from '../components/ChainBadge';
import { FeatureList } from '../components/FeatureBadge';

function StatCard({ icon, label, value, sub, color = 'brand' }) {
  const colors = {
    brand: 'from-brand-500/20 to-cyan-500/20 border-brand-500/30',
    purple: 'from-purple-500/20 to-pink-500/20 border-purple-500/30',
    green: 'from-green-500/20 to-emerald-500/20 border-green-500/30',
    orange: 'from-orange-500/20 to-yellow-500/20 border-orange-500/30'
  };
  return (
    <div className={`card bg-gradient-to-br ${colors[color]} border`}>
      <div className="flex items-center gap-3">
        <span className="text-3xl">{icon}</span>
        <div>
          <div className="text-2xl font-bold text-white">{value}</div>
          <div className="text-sm text-slate-400">{label}</div>
          {sub && <div className="text-xs text-slate-500 mt-0.5">{sub}</div>}
        </div>
      </div>
    </div>
  );
}

function ShortAddress({ address }) {
  if (!address) return <span className="text-slate-500">—</span>;
  return (
    <a
      href={`https://etherscan.io/address/${address}`}
      target="_blank"
      rel="noopener noreferrer"
      className="font-mono text-brand-400 hover:text-brand-300 text-xs"
    >
      {address.slice(0, 6)}...{address.slice(-4)}
    </a>
  );
}

const TYPE_ICONS = { ERC20: '🪙', ERC721: '🖼️', ERC1155: '🎮', CUSTOM: '⚙️' };
const STATUS_CLASSES = {
  deployed: 'badge-green', pending: 'badge-yellow', failed: 'badge-red', upgraded: 'badge-purple'
};

export default function Dashboard() {
  const { address, isConnected } = useAccount();

  const { data: statsData } = useQuery({
    queryKey: ['stats', address],
    queryFn: () => contractApi.getStats(address),
    enabled: !!address
  });

  const { data: historyData, isLoading } = useQuery({
    queryKey: ['history', address],
    queryFn: () => contractApi.getHistory(address, { limit: 50 }),
    enabled: !!address,
    refetchInterval: 30000
  });

  if (!isConnected) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-20 text-center">
        <div className="text-6xl mb-6">🔒</div>
        <h2 className="text-3xl font-bold text-white mb-4">Connect Your Wallet</h2>
        <p className="text-slate-400 mb-8">Connect your wallet to view your deployments and statistics.</p>
        <ConnectButton />
      </div>
    );
  }

  const stats = statsData?.data;
  const deployments = historyData?.deployments || [];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold text-white">Dashboard</h1>
          <p className="text-slate-400 mt-1 font-mono text-sm">{address}</p>
        </div>
        <Link to="/clone" className="btn-primary">+ Clone Contract</Link>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <StatCard icon="📦" label="Total Deployments" value={stats?.total || 0} color="brand" />
        <StatCard icon="⬆️" label="Upgrades" value={stats?.totalUpgrades || 0} color="purple" />
        <StatCard icon="⛓️" label="Chains Used" value={stats?.byChain?.length || 0} color="green" />
        <StatCard icon="🔧" label="Contract Types" value={stats?.byType?.length || 0} color="orange" />
      </div>

      {/* Chain breakdown */}
      {stats?.byChain?.length > 0 && (
        <div className="card mb-6">
          <h3 className="font-semibold text-white mb-4">Deployments by Chain</h3>
          <div className="flex flex-wrap gap-3">
            {stats.byChain.map(item => (
              <div key={item._id} className="flex items-center gap-2 px-4 py-2 bg-dark-700 rounded-xl border border-dark-600">
                <span className="text-slate-200 font-medium">{item._id}</span>
                <span className="badge-blue">{item.count}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recent Deployments */}
      <div className="card">
        <div className="flex items-center justify-between mb-6">
          <h3 className="font-semibold text-white text-lg">Deployed Contracts</h3>
          <Link to="/deployments" className="text-brand-400 hover:text-brand-300 text-sm">View all →</Link>
        </div>

        {isLoading && (
          <div className="text-center py-12">
            <div className="w-10 h-10 border-2 border-brand-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
            <p className="text-slate-400">Loading deployments...</p>
          </div>
        )}

        {!isLoading && deployments.length === 0 && (
          <div className="text-center py-12">
            <div className="text-5xl mb-4">📭</div>
            <p className="text-slate-400 mb-4">No deployments yet.</p>
            <Link to="/clone" className="btn-primary">Clone Your First Contract</Link>
          </div>
        )}

        {deployments.length > 0 && (
          <div className="overflow-x-auto -mx-2">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-dark-600 text-slate-400">
                  <th className="text-left py-2 px-3">Contract</th>
                  <th className="text-left py-2 px-3">Type</th>
                  <th className="text-left py-2 px-3">Proxy Address</th>
                  <th className="text-left py-2 px-3">Logic Address</th>
                  <th className="text-left py-2 px-3">Chain</th>
                  <th className="text-left py-2 px-3">Status</th>
                  <th className="text-left py-2 px-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-dark-700">
                {deployments.map(dep => (
                  <tr key={dep._id} className="hover:bg-dark-700/50 transition-colors">
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2">
                        <span>{TYPE_ICONS[dep.contractType] || '⚙️'}</span>
                        <div>
                          <div className="font-medium text-slate-200">{dep.contractName}</div>
                          {dep.metadata?.symbol && (
                            <div className="text-xs text-slate-500">{dep.metadata.symbol}</div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <span className={`badge ${
                        dep.contractType === 'ERC20' ? 'badge-blue' :
                        dep.contractType === 'ERC721' ? 'badge-purple' :
                        dep.contractType === 'ERC1155' ? 'badge-yellow' : 'badge-gray'
                      }`}>{dep.contractType}</span>
                    </td>
                    <td className="py-3 px-3"><ShortAddress address={dep.proxyAddress} /></td>
                    <td className="py-3 px-3"><ShortAddress address={dep.logicAddress} /></td>
                    <td className="py-3 px-3"><ChainBadge chainId={dep.chainId} /></td>
                    <td className="py-3 px-3">
                      <span className={STATUS_CLASSES[dep.status] || 'badge-gray'}>{dep.status}</span>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex gap-2">
                        <Link to={`/interact?proxy=${dep.proxyAddress}&chainId=${dep.chainId}&type=${dep.contractType}`}
                          className="text-xs px-2 py-1 rounded bg-brand-500/10 border border-brand-500/20 text-brand-300 hover:bg-brand-500/20 transition-colors">
                          Interact
                        </Link>
                        <Link to={`/upgrade?proxy=${dep.proxyAddress}&chainId=${dep.chainId}`}
                          className="text-xs px-2 py-1 rounded bg-dark-600 hover:bg-dark-500 text-slate-300 transition-colors">
                          Upgrade
                        </Link>
                        {dep.txHash && (
                          <a href={`https://etherscan.io/tx/${dep.txHash}`} target="_blank" rel="noopener noreferrer"
                            className="text-xs px-2 py-1 rounded bg-dark-600 hover:bg-dark-500 text-slate-300 transition-colors">
                            Tx
                          </a>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
