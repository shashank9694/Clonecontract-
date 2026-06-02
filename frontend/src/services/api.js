import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  timeout: 60000,
  headers: { 'Content-Type': 'application/json' }
});

api.interceptors.request.use(config => {
  const token = localStorage.getItem('auth_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  res => res.data,
  err => {
    const message = err.response?.data?.error || err.message || 'Something went wrong';
    return Promise.reject(new Error(message));
  }
);

export const contractApi = {
  analyze: (address, chainId) =>
    api.post('/contracts/analyze', { address, chainId }),

  generateClone: (analysis, options) =>
    api.post('/contracts/generate', { analysis, options }),

  saveDeployment: (data) =>
    api.post('/contracts/deploy', data),

  getHistory: (address, params = {}) =>
    api.get(`/contracts/history/${address}`, { params }),

  getStats: (address) =>
    api.get(`/contracts/stats/${address}`),

  upgradeContract: (data) =>
    api.post('/contracts/upgrade', data),

  verifyContract: (data) =>
    api.post('/contracts/verify', data),

  estimateCost: (bytecode, chainId) =>
    api.post('/contracts/estimate-cost', { bytecode, chainId }),

  getSupportedChains: () =>
    api.get('/contracts/chains'),

  getDeploymentByProxy: (proxyAddress, chainId) =>
    api.get(`/contracts/proxy/${proxyAddress}`, { params: { chainId } }),

  getImplementation: (proxyAddress, chainId) =>
    api.get(`/contracts/implementation/${proxyAddress}`, { params: { chainId } })
};

export const verifyApi = {
  verifyContract: (data) => api.post('/verify/contract', data),
  verifyProxy:    (data) => api.post('/verify/proxy', data),
  checkStatus:    (guid, chainId) => api.get(`/verify/status/${guid}`, { params: { chainId } })
};

export const compileApi = {
  compile: (source, contractName) =>
    api.post('/compile', { source, contractName }),

  generateAndCompile: (analysis, options) =>
    api.post('/compile/generate-and-compile', { analysis, options })
};

export const authApi = {
  getNonce: (address) => api.get(`/auth/nonce/${address}`),
  verifySignature: (address, signature) => api.post('/auth/verify', { address, signature }),
  getProfile: () => api.get('/auth/profile')
};

export default api;
