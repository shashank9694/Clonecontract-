import { Link, useLocation } from 'react-router-dom';
import { ConnectButton } from '@rainbow-me/rainbowkit';
import { useState } from 'react';

const navLinks = [
  { to: '/clone',       label: 'Clone',       icon: '🔍' },
  { to: '/deployments', label: 'Deployments', icon: '🚀' },
  { to: '/interact',    label: 'Interact',    icon: '⚡' },
  { to: '/verify',      label: 'Verify',      icon: '✅' },
  { to: '/upgrade',     label: 'Upgrade',     icon: '⬆️' },
  { to: '/dashboard',   label: 'Dashboard',   icon: '📊' },
];

export default function Navbar() {
  const { pathname } = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <nav className="sticky top-0 z-50 bg-dark-900/80 backdrop-blur-xl border-b border-dark-700">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">

          {/* Logo */}
          <Link to="/" className="flex items-center gap-2 flex-shrink-0">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-brand-500 to-indigo-500 flex items-center justify-center text-white font-bold text-sm">
              C
            </div>
            <span className="font-bold text-lg gradient-text hidden sm:block">CloneContract</span>
          </Link>

          {/* Desktop nav */}
          <div className="hidden md:flex items-center gap-1">
            {navLinks.map(link => (
              <Link key={link.to} to={link.to}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition-all duration-200 ${
                  pathname === link.to
                    ? 'bg-brand-500/10 text-brand-400 border border-brand-500/20'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-dark-700'
                }`}>
                <span className="text-base leading-none">{link.icon}</span>
                {link.label}
              </Link>
            ))}
          </div>

          {/* Wallet + hamburger */}
          <div className="flex items-center gap-2">
            <ConnectButton accountStatus="avatar" chainStatus="icon" showBalance={false} />
            <button onClick={() => setMobileOpen(!mobileOpen)}
              className="md:hidden p-2 text-slate-400 hover:text-slate-200">
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                {mobileOpen
                  ? <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  : <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                }
              </svg>
            </button>
          </div>
        </div>

        {/* Mobile nav */}
        {mobileOpen && (
          <div className="md:hidden pb-3 grid grid-cols-3 gap-1">
            {navLinks.map(link => (
              <Link key={link.to} to={link.to} onClick={() => setMobileOpen(false)}
                className={`flex flex-col items-center gap-0.5 px-2 py-2 rounded-lg text-xs font-medium transition-all ${
                  pathname === link.to
                    ? 'bg-brand-500/10 text-brand-400'
                    : 'text-slate-400 hover:text-slate-200'
                }`}>
                <span className="text-lg">{link.icon}</span>
                {link.label}
              </Link>
            ))}
          </div>
        )}
      </div>
    </nav>
  );
}
