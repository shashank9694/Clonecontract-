import { useState, useEffect } from 'react';
import { useAccount, useSignMessage } from 'wagmi';
import { authApi } from '../services/api';
import toast from 'react-hot-toast';

export const useAuth = () => {
  const { address, isConnected } = useAccount();
  const [token, setToken] = useState(() => localStorage.getItem('auth_token'));
  const [user, setUser] = useState(null);
  const [authenticating, setAuthenticating] = useState(false);

  const { signMessageAsync } = useSignMessage();

  const authenticate = async () => {
    if (!address) return;
    setAuthenticating(true);
    try {
      const { nonce, message } = await authApi.getNonce(address);
      const signature = await signMessageAsync({ message });
      const { token: newToken, user: newUser } = await authApi.verifySignature(address, signature);
      localStorage.setItem('auth_token', newToken);
      setToken(newToken);
      setUser(newUser);
      toast.success('Authenticated successfully!');
    } catch (err) {
      toast.error(`Auth failed: ${err.message}`);
    } finally {
      setAuthenticating(false);
    }
  };

  const logout = () => {
    localStorage.removeItem('auth_token');
    setToken(null);
    setUser(null);
  };

  useEffect(() => {
    if (!isConnected) logout();
  }, [isConnected]);

  return { token, user, authenticating, authenticate, logout, isAuthenticated: !!token };
};
