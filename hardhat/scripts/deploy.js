const { ethers, upgrades, network } = require('hardhat');

async function main() {
  const [deployer] = await ethers.getSigners();
  const chainId = (await ethers.provider.getNetwork()).chainId;

  console.log('='.repeat(60));
  console.log('CloneContract Deployment');
  console.log('='.repeat(60));
  console.log(`Network: ${network.name} (chainId: ${chainId})`);
  console.log(`Deployer: ${deployer.address}`);
  console.log(`Balance: ${ethers.formatEther(await deployer.provider.getBalance(deployer.address))} ETH`);
  console.log('='.repeat(60));

  const deployedContracts = {};

  // ─── 1. Deploy ERC20Clone implementation ───────────────────────────
  console.log('\n[1/4] Deploying ERC20Clone implementation...');
  const ERC20Clone = await ethers.getContractFactory('ERC20Clone');
  const erc20CloneImpl = await ERC20Clone.deploy();
  await erc20CloneImpl.waitForDeployment();
  deployedContracts.ERC20CloneImpl = await erc20CloneImpl.getAddress();
  console.log(`  Implementation: ${deployedContracts.ERC20CloneImpl}`);

  // Deploy ERC20Clone proxy
  const erc20Proxy = await upgrades.deployProxy(ERC20Clone, [
    'My Token',        // name
    'MTK',             // symbol
    deployer.address,  // initialOwner
    ethers.parseUnits('1000000', 18), // initialSupply (1M tokens)
    0                  // maxSupply (0 = unlimited)
  ], { kind: 'uups', initializer: 'initialize' });
  await erc20Proxy.waitForDeployment();
  deployedContracts.ERC20CloneProxy = await erc20Proxy.getAddress();
  console.log(`  Proxy: ${deployedContracts.ERC20CloneProxy}`);

  // ─── 2. Deploy ERC721Clone ─────────────────────────────────────────
  console.log('\n[2/4] Deploying ERC721Clone...');
  const ERC721Clone = await ethers.getContractFactory('ERC721Clone');
  const erc721Proxy = await upgrades.deployProxy(ERC721Clone, [
    'My NFT Collection',
    'MNFT',
    'https://api.example.com/metadata/',
    deployer.address,
    0,                  // maxSupply
    deployer.address,   // royaltyReceiver
    500                 // 5% royalty
  ], { kind: 'uups', initializer: 'initialize' });
  await erc721Proxy.waitForDeployment();
  deployedContracts.ERC721CloneProxy = await erc721Proxy.getAddress();
  console.log(`  Proxy: ${deployedContracts.ERC721CloneProxy}`);

  // ─── 3. Deploy ERC1155Clone ────────────────────────────────────────
  console.log('\n[3/4] Deploying ERC1155Clone...');
  const ERC1155Clone = await ethers.getContractFactory('ERC1155Clone');
  const erc1155Proxy = await upgrades.deployProxy(ERC1155Clone, [
    'My Multi Token',
    'MMT',
    'https://api.example.com/metadata/{id}.json',
    deployer.address
  ], { kind: 'uups', initializer: 'initialize' });
  await erc1155Proxy.waitForDeployment();
  deployedContracts.ERC1155CloneProxy = await erc1155Proxy.getAddress();
  console.log(`  Proxy: ${deployedContracts.ERC1155CloneProxy}`);

  // ─── 4. Deploy ProxyFactory ────────────────────────────────────────
  console.log('\n[4/4] Deploying ProxyFactory...');
  const ProxyFactory = await ethers.getContractFactory('ProxyFactory');
  const proxyFactory = await ProxyFactory.deploy(deployer.address);
  await proxyFactory.waitForDeployment();
  deployedContracts.ProxyFactory = await proxyFactory.getAddress();
  console.log(`  ProxyFactory: ${deployedContracts.ProxyFactory}`);

  // ─── Summary ──────────────────────────────────────────────────────
  console.log('\n' + '='.repeat(60));
  console.log('Deployment Complete!');
  console.log('='.repeat(60));
  console.log(JSON.stringify(deployedContracts, null, 2));

  return deployedContracts;
}

main().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
