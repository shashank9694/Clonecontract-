const { ethers, upgrades } = require('hardhat');

async function main() {
  const [deployer] = await ethers.getSigners();

  // Replace these with your actual addresses
  const PROXY_ADDRESS = process.env.PROXY_ADDRESS;
  const CONTRACT_NAME = process.env.CONTRACT_NAME || 'ERC20Clone';

  if (!PROXY_ADDRESS) {
    throw new Error('Set PROXY_ADDRESS env variable');
  }

  console.log(`Upgrading ${CONTRACT_NAME} proxy at ${PROXY_ADDRESS}`);
  console.log(`Deployer: ${deployer.address}`);

  const ContractV2 = await ethers.getContractFactory(CONTRACT_NAME);

  // Validate upgrade compatibility
  await upgrades.validateUpgrade(PROXY_ADDRESS, ContractV2, { kind: 'uups' });
  console.log('Upgrade validation passed!');

  const upgraded = await upgrades.upgradeProxy(PROXY_ADDRESS, ContractV2);
  await upgraded.waitForDeployment();

  const newImpl = await upgrades.erc1967.getImplementationAddress(PROXY_ADDRESS);
  console.log(`Upgraded! New implementation: ${newImpl}`);
}

main().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
