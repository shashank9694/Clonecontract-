import { ethers } from 'ethers';

// ABI for deployed proxy contracts
const ERC20_ABI = [
  'function name() view returns (string)',
  'function symbol() view returns (string)',
  'function decimals() view returns (uint8)',
  'function totalSupply() view returns (uint256)',
  'function balanceOf(address) view returns (uint256)',
  'function transfer(address, uint256) returns (bool)',
  'function approve(address, uint256) returns (bool)',
  'function allowance(address, address) view returns (uint256)',
  'function transferFrom(address, address, uint256) returns (bool)',
  'function mint(address, uint256)',
  'function burn(uint256)',
  'function burnFrom(address, uint256)',
  'function pause()',
  'function unpause()',
  'function paused() view returns (bool)',
  'function owner() view returns (address)',
  'function transferOwnership(address)',
  // ERC20Permit
  'function permit(address owner, address spender, uint256 value, uint256 deadline, uint8 v, bytes32 r, bytes32 s)',
  'function nonces(address owner) view returns (uint256)',
  'function DOMAIN_SEPARATOR() view returns (bytes32)',
  // ERC20Votes
  'function delegate(address delegatee)',
  'function getVotes(address account) view returns (uint256)',
  'function delegates(address account) view returns (address)',
  // UUPS
  'function upgradeToAndCall(address newImplementation, bytes calldata data)',
  'function proxiableUUID() view returns (bytes32)',
  // Events
  'event Transfer(address indexed from, address indexed to, uint256 value)',
  'event Approval(address indexed owner, address indexed spender, uint256 value)',
  'event Paused(address account)',
  'event Unpaused(address account)'
];

const ERC721_ABI = [
  'function name() view returns (string)',
  'function symbol() view returns (string)',
  'function tokenURI(uint256 tokenId) view returns (string)',
  'function ownerOf(uint256 tokenId) view returns (address)',
  'function balanceOf(address owner) view returns (uint256)',
  'function totalSupply() view returns (uint256)',
  'function safeMint(address to, string memory uri) returns (uint256)',
  'function batchMint(address to, uint256 count)',
  'function setBaseURI(string memory newBaseURI)',
  'function approve(address to, uint256 tokenId)',
  'function setApprovalForAll(address operator, bool approved)',
  'function transferFrom(address from, address to, uint256 tokenId)',
  'function safeTransferFrom(address from, address to, uint256 tokenId)',
  'function owner() view returns (address)',
  'function pause()',
  'function unpause()',
  'function setDefaultRoyalty(address receiver, uint96 feeNumerator)',
  'function upgradeToAndCall(address newImplementation, bytes calldata data)',
  'event Transfer(address indexed from, address indexed to, uint256 indexed tokenId)'
];

const ERC1155_ABI = [
  'function uri(uint256 id) view returns (string)',
  'function balanceOf(address account, uint256 id) view returns (uint256)',
  'function balanceOfBatch(address[] accounts, uint256[] ids) view returns (uint256[])',
  'function mint(address account, uint256 id, uint256 amount, bytes data)',
  'function mintBatch(address to, uint256[] ids, uint256[] amounts, bytes data)',
  'function burn(address account, uint256 id, uint256 value)',
  'function setApprovalForAll(address operator, bool approved)',
  'function isApprovedForAll(address account, address operator) view returns (bool)',
  'function owner() view returns (address)',
  'function setURI(string newuri)',
  'function upgradeToAndCall(address newImplementation, bytes calldata data)',
  'event TransferSingle(address indexed operator, address indexed from, address indexed to, uint256 id, uint256 value)',
  'event TransferBatch(address indexed operator, address indexed from, address indexed to, uint256[] ids, uint256[] values)'
];

const PROXY_FACTORY_ABI = [
  'function deployProxy(address implementation, bytes calldata initData) returns (address proxy)',
  'function deployMinimalProxy(address implementation) returns (address proxy)',
  'event ProxyDeployed(address indexed proxy, address indexed implementation, address indexed deployer)'
];

export class ContractService {
  constructor(signerOrProvider) {
    this.signerOrProvider = signerOrProvider;
  }

  getABI(contractType) {
    switch (contractType) {
      case 'ERC20': return ERC20_ABI;
      case 'ERC721': return ERC721_ABI;
      case 'ERC1155': return ERC1155_ABI;
      default: return [];
    }
  }

  getContract(address, contractType) {
    const abi = this.getABI(contractType);
    return new ethers.Contract(address, abi, this.signerOrProvider);
  }

  async deployImplementation(bytecode, abi, initData) {
    const factory = new ethers.ContractFactory(abi, bytecode, this.signerOrProvider);
    const contract = await factory.deploy();
    const receipt = await contract.deploymentTransaction().wait();
    return { address: await contract.getAddress(), receipt };
  }

  async deployProxy(implementationAddress, initCalldata, proxyType = 'uups') {
    if (proxyType === 'minimal') {
      return this._deployMinimalProxy(implementationAddress);
    }
    return this._deployERC1967Proxy(implementationAddress, initCalldata);
  }

  async _deployERC1967Proxy(implementationAddress, initCalldata) {
    // ERC1967Proxy bytecode (minimal version for deployment)
    const ERC1967_PROXY_BYTECODE = '0x60806040526040516103e43803806103e48339818101604052810190610024919061025a565b6100368282610039602090811b90811c565b506102b4565b610048826100b460201b60201c565b6100576100b060201b60201c565b7f360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc55506000815111156100b057610091826000836100c060201b60201c565b6100af5760405162461bcd60e51b81526004016100a69061030b565b60405180910390fd5b5b5050565b600090565b6000808473ffffffffffffffffffffffffffffffffffffffff16846040516100e7919061033b565b600060405180830381855af49150503d8060008114610122576040519150601f19603f3d011682016040523d82523d6000602084013e610127565b606091505b50915091508161013757600080fd5b80519250505092915050565b600061015561015084610384565b61035f565b9050828152602081018484840111156101715761017061040b565b5b61017c8482856103e0565b509392505050565b600082601f83011261019957610198610406565b5b81516101a9848260208601610143565b91505092915050565b600080fd5b600073ffffffffffffffffffffffffffffffffffffffff82169050919050565b60006101e1826101b6565b9050919050565b6101f1816101d6565b81146101fc57600080fd5b50565b60008151905061020e816101e8565b92915050565b600080fd5b600080fd5b600080fd5b60008083601f8401126102395761023861040b565b5b8235905067ffffffffffffffff81111561025657610255610406565b5b60208301915083600182028301111561027257610271610401565b5b9250929050565b6000806040838503121561029057610290610214565b5b60006102a0858285016101ff565b925050602083015167ffffffffffffffff8111156102c1576102c0610219565b5b6102cd85828601610184565b9150509250929050565b7f416464726573733a206c6f772d6c6576656c2064656c65676174652063616c6c60008201527f206661696c65640000000000000000000000000000000000000000000000000060208201525060270190565b600061033582846102f2565b91505092915050565b600061034a8383610357565b60208301905092915050565b61035d816101d6565b82525050565b600061036e82610351565b9050919050565b60006103808261035b565b9050919050565b60006103928261037a565b9050919050565b60006103a48261038d565b9050919050565b600082825260208201905092915050565b60005b838110156103da5780820151818401526020810190506103bf565b838111156103e9576000848401525b50505050565b82818337600083830152505050565b7f4e487b7100000000000000000000000000000000000000000000000000000000600052604160045260246000fd5b600080fd5b600080fd5b600080fd5b61012080602883396020016040525060009081905252610130565b';

    const signer = this.signerOrProvider;
    const ERC1967_ABI = [
      'constructor(address _logic, bytes _data)'
    ];
    const factory = new ethers.ContractFactory(ERC1967_ABI, ERC1967_PROXY_BYTECODE, signer);
    const proxy = await factory.deploy(implementationAddress, initCalldata || '0x');
    const receipt = await proxy.deploymentTransaction().wait();
    return { address: await proxy.getAddress(), receipt };
  }

  async _deployMinimalProxy(implementationAddress) {
    const signer = this.signerOrProvider;
    const addrBytes = implementationAddress.toLowerCase().replace('0x', '');
    const bytecode = `0x3d602d80600a3d3981f3363d3d373d3d3d363d73${addrBytes}5af43d82803e903d91602b57fd5bf3`;

    const tx = await signer.sendTransaction({ data: bytecode });
    const receipt = await tx.wait();
    const proxyAddress = receipt.contractAddress;
    return { address: proxyAddress, receipt };
  }

  async encodeInitialize(contractType, params) {
    const iface = new ethers.Interface([
      contractType === 'ERC20'
        ? 'function initialize(string name_, string symbol_, address initialOwner, uint256 initialSupply)'
        : contractType === 'ERC721'
        ? 'function initialize(string name_, string symbol_, string baseURI_, address initialOwner)'
        : 'function initialize(string name_, string symbol_, string uri_, address initialOwner)'
    ]);
    return iface.encodeFunctionData('initialize', params);
  }

  async callContractFunction(address, contractType, functionName, args = []) {
    const abi = this.getABI(contractType);
    const contract = new ethers.Contract(address, abi, this.signerOrProvider);
    const fn = contract[functionName];
    if (!fn) throw new Error(`Function ${functionName} not found`);
    return fn(...args);
  }

  async getContractInfo(address, contractType) {
    const abi = this.getABI(contractType);
    const contract = new ethers.Contract(address, abi, this.signerOrProvider);

    const info = { address, contractType };

    try { info.name = await contract.name(); } catch {}
    try { info.symbol = await contract.symbol(); } catch {}
    try { info.owner = await contract.owner(); } catch {}

    if (contractType === 'ERC20') {
      try { info.decimals = await contract.decimals(); } catch {}
      try { info.totalSupply = (await contract.totalSupply()).toString(); } catch {}
      try { info.paused = await contract.paused(); } catch {}
    }

    if (contractType === 'ERC721') {
      try { info.totalSupply = (await contract.totalSupply()).toString(); } catch {}
    }

    return info;
  }
}

export { ERC20_ABI, ERC721_ABI, ERC1155_ABI };
