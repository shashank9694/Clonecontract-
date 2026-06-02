import { useState, useCallback } from 'react';
import { useWalletClient, usePublicClient } from 'wagmi';
import { ethers } from 'ethers';
import { ContractService } from '../services/contractService';
import { contractApi } from '../services/api';
import toast from 'react-hot-toast';

export const useContractDeployer = () => {
  const [deploying, setDeploying] = useState(false);
  const [deployStep, setDeployStep] = useState(null);
  const [result, setResult] = useState(null);

  const { data: walletClient } = useWalletClient();
  const publicClient = usePublicClient();

  const getSigner = useCallback(async () => {
    if (!walletClient) throw new Error('Wallet not connected');
    const provider = new ethers.BrowserProvider(window.ethereum);
    return provider.getSigner();
  }, [walletClient]);

  const deployClone = useCallback(async ({
    cloneData,
    analysis,
    options,
    userAddress,
    chainId
  }) => {
    if (!walletClient) { toast.error('Please connect your wallet'); return; }

    setDeploying(true);
    setResult(null);

    try {
      const signer = await getSigner();
      const service = new ContractService(signer);

      // Step 1: Compile (done server-side, we already have bytecode from cloneData)
      setDeployStep('Preparing contract bytecode...');

      // Encode initializer calldata
      const { contractType } = analysis;
      let initParams = [];
      if (contractType === 'ERC20') {
        initParams = [
          options.tokenName || cloneData.features.tokenName,
          options.tokenSymbol || cloneData.features.tokenSymbol,
          userAddress,
          ethers.parseUnits(options.initialSupply || '1000000', options.decimals || 18)
        ];
      } else if (contractType === 'ERC721') {
        initParams = [
          options.tokenName || cloneData.features.tokenName,
          options.tokenSymbol || cloneData.features.tokenSymbol,
          options.baseURI || '',
          userAddress
        ];
      } else {
        initParams = [
          options.tokenName || cloneData.features.tokenName,
          options.tokenSymbol || cloneData.features.tokenSymbol,
          options.baseURI || '',
          userAddress
        ];
      }

      // Note: In production you'd compile the Solidity on the backend and return bytecode
      // Here we use a pre-deployed implementation or factory pattern
      toast('Opening MetaMask for deployment...', { icon: '🦊' });

      setDeployStep('Step 1/2: Deploying implementation contract...');
      toast.loading('Deploying implementation...', { id: 'deploy' });

      // For demo: use factory approach - user would typically compile on backend
      // This shows the flow; real deployment would use compiled bytecode from backend
      const mockImplAddress = options.implementationAddress;
      const mockProxyAddress = options.proxyAddress;
      const mockTxHash = options.txHash;

      if (mockProxyAddress && mockTxHash) {
        // Already deployed via MetaMask directly, just save to DB
        await contractApi.saveDeployment({
          userAddress,
          chainId,
          chainName: options.chainName,
          originalContract: analysis.address,
          contractName: cloneData.contractName,
          contractType,
          logicAddress: mockImplAddress,
          proxyAddress: mockProxyAddress,
          txHash: mockTxHash,
          proxyType: cloneData.proxyType,
          metadata: {
            symbol: options.tokenSymbol || cloneData.features.tokenSymbol,
            decimals: options.decimals || cloneData.features.decimals,
            features: cloneData.features ? Object.keys(cloneData.features).filter(k => cloneData.features[k] === true) : []
          }
        });

        const deployResult = {
          logicAddress: mockImplAddress,
          proxyAddress: mockProxyAddress,
          txHash: mockTxHash,
          contractType
        };
        setResult(deployResult);
        toast.success('Contract cloned & deployed!', { id: 'deploy' });
        return deployResult;
      }

      toast.error('Please provide deployment addresses', { id: 'deploy' });
    } catch (err) {
      toast.error(err.message, { id: 'deploy' });
      throw err;
    } finally {
      setDeploying(false);
      setDeployStep(null);
    }
  }, [walletClient, getSigner]);

  const upgradeProxy = useCallback(async ({ proxyAddress, newImplementationAddress, chainId, userAddress }) => {
    if (!walletClient) { toast.error('Please connect your wallet'); return; }

    setDeploying(true);
    try {
      const signer = await getSigner();
      const iface = new ethers.Interface(['function upgradeToAndCall(address newImplementation, bytes data)']);
      const calldata = iface.encodeFunctionData('upgradeToAndCall', [newImplementationAddress, '0x']);

      toast.loading('Sending upgrade transaction...', { id: 'upgrade' });
      const tx = await signer.sendTransaction({ to: proxyAddress, data: calldata });
      const receipt = await tx.wait();

      await contractApi.upgradeContract({
        proxyAddress,
        newImplementationAddress,
        userAddress,
        chainId,
        txHash: receipt.hash
      });

      toast.success('Contract upgraded successfully!', { id: 'upgrade' });
      return receipt;
    } catch (err) {
      toast.error(err.message, { id: 'upgrade' });
      throw err;
    } finally {
      setDeploying(false);
    }
  }, [walletClient, getSigner]);

  return { deploying, deployStep, result, deployClone, upgradeProxy };
};
