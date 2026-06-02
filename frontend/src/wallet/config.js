import { getDefaultConfig } from '@rainbow-me/rainbowkit';
import { darkTheme } from '@rainbow-me/rainbowkit';
import { mainnet, polygon, bsc, base, arbitrum, optimism, sepolia, polygonMumbai, bscTestnet } from 'wagmi/chains';

export const wagmiConfig = getDefaultConfig({
  appName: 'CloneContract',
  projectId: import.meta.env.VITE_WALLET_CONNECT_PROJECT_ID || 'YOUR_PROJECT_ID',
  chains: [mainnet, polygon, bsc, base, arbitrum, optimism, sepolia, polygonMumbai, bscTestnet],
  ssr: false
});

export const rainbowTheme = darkTheme({
  accentColor: '#0ea5e9',
  accentColorForeground: 'white',
  borderRadius: 'large',
  fontStack: 'system',
  overlayBlur: 'small'
});

export const SUPPORTED_CHAINS = [
  { id: 1, name: 'Ethereum', symbol: 'ETH', icon: '⟠', color: '#627EEA' },
  { id: 137, name: 'Polygon', symbol: 'MATIC', icon: '⬡', color: '#8247E5' },
  { id: 56, name: 'BNB Chain', symbol: 'BNB', icon: '⬡', color: '#F3BA2F' },
  { id: 8453, name: 'Base', symbol: 'ETH', icon: '🔵', color: '#0052FF' },
  { id: 42161, name: 'Arbitrum', symbol: 'ETH', icon: '🔷', color: '#28A0F0' },
  { id: 10, name: 'Optimism', symbol: 'ETH', icon: '🔴', color: '#FF0420' },
  { id: 11155111, name: 'Sepolia', symbol: 'ETH', icon: '⟠', color: '#627EEA' },
  { id: 80001, name: 'Mumbai', symbol: 'MATIC', icon: '⬡', color: '#8247E5' },
  { id: 97, name: 'BSC Testnet', symbol: 'BNB', icon: '⬡', color: '#F3BA2F' }
];
