import { ethers } from 'ethers';

export const shortAddress = (addr, chars = 4) => {
  if (!addr) return '—';
  return `${addr.slice(0, chars + 2)}...${addr.slice(-chars)}`;
};

export const formatUnits = (value, decimals = 18, displayDecimals = 4) => {
  if (!value) return '0';
  try {
    const formatted = ethers.formatUnits(BigInt(value.toString()), decimals);
    const num = parseFloat(formatted);
    if (num === 0) return '0';
    if (num < 0.0001) return '<0.0001';
    if (num >= 1e9) return `${(num / 1e9).toFixed(2)}B`;
    if (num >= 1e6) return `${(num / 1e6).toFixed(2)}M`;
    if (num >= 1e3) return `${(num / 1e3).toFixed(2)}K`;
    return num.toLocaleString(undefined, { maximumFractionDigits: displayDecimals });
  } catch {
    return '—';
  }
};

export const formatEther = (wei) => {
  if (!wei) return '0';
  try {
    const eth = parseFloat(ethers.formatEther(BigInt(wei.toString())));
    if (eth < 0.000001) return '<0.000001 ETH';
    return `${eth.toFixed(6)} ETH`;
  } catch {
    return '—';
  }
};

export const explorerUrl = (chainId, value, type = 'address') => {
  const bases = {
    1: 'https://etherscan.io',
    5: 'https://goerli.etherscan.io',
    11155111: 'https://sepolia.etherscan.io',
    137: 'https://polygonscan.com',
    80001: 'https://mumbai.polygonscan.com',
    56: 'https://bscscan.com',
    97: 'https://testnet.bscscan.com',
    8453: 'https://basescan.org',
    42161: 'https://arbiscan.io',
    10: 'https://optimistic.etherscan.io',
  };
  const base = bases[chainId] || 'https://etherscan.io';
  return `${base}/${type}/${value}`;
};

export const timeAgo = (dateStr) => {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  const hrs = Math.floor(mins / 60);
  const days = Math.floor(hrs / 24);
  if (days > 0) return `${days}d ago`;
  if (hrs > 0) return `${hrs}h ago`;
  if (mins > 0) return `${mins}m ago`;
  return 'just now';
};

export const isValidAddress = (addr) => {
  try { return ethers.isAddress(addr); } catch { return false; }
};
