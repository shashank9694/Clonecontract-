const { expect } = require('chai');
const { ethers, upgrades } = require('hardhat');

describe('ProxyFactory', () => {
  let factory, owner, user;
  let erc20Impl;

  const SUPPLY_UNITS = 1_000_000n;  // token units (contract scales by 10^18)
  const EXPECTED_WEI = ethers.parseUnits('1000000', 18);

  beforeEach(async () => {
    [owner, user] = await ethers.getSigners();

    const ProxyFactory = await ethers.getContractFactory('ProxyFactory');
    factory = await ProxyFactory.deploy(owner.address);
    await factory.waitForDeployment();

    // Deploy bare implementation (no initializer called)
    const ERC20Clone = await ethers.getContractFactory('ERC20Clone');
    erc20Impl = await ERC20Clone.deploy();
    await erc20Impl.waitForDeployment();
  });

  it('deploys a UUPS proxy and initializes it', async () => {
    const iface = new ethers.Interface([
      'function initialize(string,string,address,uint256,uint256)'
    ]);
    const initData = iface.encodeFunctionData('initialize', [
      'Factory Token', 'FTK', owner.address, SUPPLY_UNITS, 0n
    ]);

    const tx      = await factory.deployUUPSProxy(await erc20Impl.getAddress(), initData);
    const receipt = await tx.wait();

    const event = receipt.logs.map(l => {
      try { return factory.interface.parseLog(l); } catch { return null; }
    }).find(e => e?.name === 'ProxyDeployed');

    expect(event).to.not.be.undefined;
    const proxyAddress = event.args.proxy;

    const ERC20Clone = await ethers.getContractFactory('ERC20Clone');
    const proxy = ERC20Clone.attach(proxyAddress);
    expect(await proxy.name()).to.equal('Factory Token');
    expect(await proxy.totalSupply()).to.equal(EXPECTED_WEI);
  });

  it('deploys minimal proxy', async () => {
    const tx      = await factory.deployMinimalProxy(await erc20Impl.getAddress());
    const receipt = await tx.wait();
    const event   = receipt.logs.map(l => {
      try { return factory.interface.parseLog(l); } catch { return null; }
    }).find(e => e?.name === 'ProxyDeployed');

    expect(event).to.not.be.undefined;
    expect(event.args.proxy).to.not.equal(ethers.ZeroAddress);
    // proxyType is bytes32 — decode it back to string
    const typeStr = ethers.toUtf8String(event.args.proxyType.replace(/0+$/, ''));
    expect(typeStr).to.equal('minimal');
  });

  it('deploys via CREATE2 with deterministic address', async () => {
    const iface = new ethers.Interface([
      'function initialize(string,string,address,uint256,uint256)'
    ]);
    const initData = iface.encodeFunctionData('initialize', [
      'C2 Token', 'C2T', owner.address, 100n, 0n
    ]);
    const salt = ethers.id('my-unique-salt-123');

    const predicted = await factory.predictCreate2Address(
      await erc20Impl.getAddress(), initData, salt, owner.address
    );

    const tx      = await factory.deployCreate2Proxy(await erc20Impl.getAddress(), initData, salt);
    const receipt = await tx.wait();
    const event   = receipt.logs.map(l => {
      try { return factory.interface.parseLog(l); } catch { return null; }
    }).find(e => e?.name === 'ProxyDeployed');

    expect(event.args.proxy.toLowerCase()).to.equal(predicted.toLowerCase());
  });

  it('tracks user proxies', async () => {
    const iface = new ethers.Interface([
      'function initialize(string,string,address,uint256,uint256)'
    ]);
    const initData = iface.encodeFunctionData('initialize', [
      'T1', 'T1', owner.address, 0n, 0n
    ]);
    await factory.deployUUPSProxy(await erc20Impl.getAddress(), initData);
    await factory.deployUUPSProxy(await erc20Impl.getAddress(), initData);

    const proxies = await factory.getUserProxies(owner.address);
    expect(proxies.length).to.equal(2);
    expect(await factory.totalProxies()).to.equal(2);
    expect(await factory.getAllProxies()).to.have.lengthOf(2);
  });

  it('reverts on zero address implementation', async () => {
    await expect(
      factory.deployUUPSProxy(ethers.ZeroAddress, '0x')
    ).to.be.revertedWith('ProxyFactory: zero implementation');

    await expect(
      factory.deployMinimalProxy(ethers.ZeroAddress)
    ).to.be.revertedWith('ProxyFactory: zero implementation');
  });
});
