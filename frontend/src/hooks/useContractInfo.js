import { useState, useCallback } from 'react';
import { ethers } from 'ethers';
import { ERC20_ABI, ERC721_ABI, ERC1155_ABI } from '../services/contractService';

const PROXY_IMPL_SLOT = '0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc';

export const useContractInfo = () => {
  const [info, setInfo] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const fetchInfo = useCallback(async (address, contractType, chainId) => {
    setLoading(true);
    setError(null);
    try {
      const provider = new ethers.BrowserProvider(window.ethereum);
      const abiMap = { ERC20: ERC20_ABI, ERC721: ERC721_ABI, ERC1155: ERC1155_ABI };
      const abi = abiMap[contractType] || ERC20_ABI;
      const contract = new ethers.Contract(address, abi, provider);

      const result = { address, contractType };

      const tryCall = async (fn) => { try { return await fn(); } catch { return null; } };

      result.name = await tryCall(() => contract.name());
      result.symbol = await tryCall(() => contract.symbol());
      result.owner = await tryCall(() => contract.owner());

      if (contractType === 'ERC20') {
        result.decimals = await tryCall(() => contract.decimals());
        const supply = await tryCall(() => contract.totalSupply());
        result.totalSupply = supply?.toString();
        result.paused = await tryCall(() => contract.paused());

        // Check for permit (EIP-2612)
        const domainSep = await tryCall(() => contract.DOMAIN_SEPARATOR());
        result.hasPermit = !!domainSep;

        // Check for votes
        const votes = await tryCall(() => contract.delegates(address));
        result.hasVotes = votes !== null;

        // Check for flash loan
        const maxLoan = await tryCall(() => contract.maxFlashLoan(address));
        result.hasFlashLoan = maxLoan !== null;
      }

      if (contractType === 'ERC721') {
        const supply = await tryCall(() => contract.totalSupply());
        result.totalSupply = supply?.toString();
        result.baseURI = await tryCall(() => contract.baseURI?.());
        result.paused = await tryCall(() => contract.paused());
      }

      // Read ERC-1967 implementation slot
      const implSlot = await provider.getStorage(address, PROXY_IMPL_SLOT);
      const implAddr = '0x' + implSlot.slice(-40);
      if (implAddr !== '0x0000000000000000000000000000000000000000') {
        result.implementationAddress = ethers.getAddress(implAddr);
        result.isProxy = true;
      }

      setInfo(result);
      return result;
    } catch (err) {
      setError(err.message);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const callFunction = useCallback(async (address, contractType, functionName, args = [], isWrite = false) => {
    const provider = new ethers.BrowserProvider(window.ethereum);
    const signerOrProvider = isWrite ? await provider.getSigner() : provider;
    const abiMap = { ERC20: ERC20_ABI, ERC721: ERC721_ABI, ERC1155: ERC1155_ABI };
    const contract = new ethers.Contract(address, abiMap[contractType] || ERC20_ABI, signerOrProvider);
    return contract[functionName](...args);
  }, []);

  return { info, loading, error, fetchInfo, callFunction };
};
