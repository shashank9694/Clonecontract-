const { expect } = require('chai');
const { ethers, upgrades } = require('hardhat');

describe('ERC20CloneV2 Upgrade', () => {
  let proxy, owner, user;
  const SUPPLY_UNITS = 1_000_000n;
  const EXPECTED_WEI = ethers.parseUnits('1000000', 18);

  beforeEach(async () => {
    [owner, user] = await ethers.getSigners();
    const ERC20Clone = await ethers.getContractFactory('ERC20Clone');
    proxy = await upgrades.deployProxy(ERC20Clone, [
      'Stake Token', 'STK', owner.address, SUPPLY_UNITS, 0n
    ], { kind: 'uups', initializer: 'initialize' });
    await proxy.waitForDeployment();
  });

  it('upgrades V1 → V2 and keeps state', async () => {
    const proxyAddress = await proxy.getAddress();

    const ERC20CloneV2 = await ethers.getContractFactory('ERC20CloneV2');
    const upgraded = await upgrades.upgradeProxy(proxyAddress, ERC20CloneV2, {
      kind: 'uups',
      unsafeAllow: ['missing-initializer']
    });
    await upgraded.waitForDeployment();

    // V1 state preserved
    expect(await upgraded.name()).to.equal('Stake Token');
    expect(await upgraded.symbol()).to.equal('STK');
    expect(await upgraded.totalSupply()).to.equal(EXPECTED_WEI);
    expect(await upgraded.balanceOf(owner.address)).to.equal(EXPECTED_WEI);

    // Initialize V2 state
    const rewardRate = ethers.parseUnits('1', 18); // 1 token/sec per staked token
    await upgraded.initializeV2(rewardRate);
    expect(await upgraded.rewardRatePerSecond()).to.equal(rewardRate);
  });

  it('V2 staking works after upgrade', async () => {
    const proxyAddress = await proxy.getAddress();
    const ERC20CloneV2 = await ethers.getContractFactory('ERC20CloneV2');
    const upgraded = await upgrades.upgradeProxy(proxyAddress, ERC20CloneV2, {
      kind: 'uups',
      unsafeAllow: ['missing-initializer']
    });
    await upgraded.initializeV2(ethers.parseUnits('1', 18));

    const stakeAmount = ethers.parseUnits('1000', 18);
    const balBeforeStake = await upgraded.balanceOf(owner.address);

    // Stake
    await upgraded.stake(stakeAmount);
    expect(await upgraded.stakedBalance(owner.address)).to.equal(stakeAmount);
    // Balance reduced by stake amount (transferred to contract)
    expect(await upgraded.balanceOf(owner.address)).to.equal(balBeforeStake - stakeAmount);

    // Advance time 60 seconds
    await ethers.provider.send('evm_increaseTime', [60]);
    await ethers.provider.send('evm_mine');

    // Pending reward should exist
    const pending = await upgraded.pendingReward(owner.address);
    expect(pending).to.be.gt(0n);

    // Unstake — should get back staked + reward
    const balBefore = await upgraded.balanceOf(owner.address);
    await upgraded.unstake(stakeAmount);
    const balAfter = await upgraded.balanceOf(owner.address);

    // Balance = before + stakeAmount + reward
    expect(balAfter).to.be.gt(balBefore + stakeAmount - 1n); // allow rounding
  });

  it('V2 claimReward mints rewards', async () => {
    const proxyAddress = await proxy.getAddress();
    const ERC20CloneV2 = await ethers.getContractFactory('ERC20CloneV2');
    const upgraded = await upgrades.upgradeProxy(proxyAddress, ERC20CloneV2, {
      kind: 'uups',
      unsafeAllow: ['missing-initializer']
    });
    await upgraded.initializeV2(ethers.parseUnits('10', 18));

    await upgraded.stake(ethers.parseUnits('100', 18));
    await ethers.provider.send('evm_increaseTime', [100]);
    await ethers.provider.send('evm_mine');

    const supplyBefore = await upgraded.totalSupply();
    await upgraded.claimReward();
    // Total supply should increase (new tokens minted as reward)
    expect(await upgraded.totalSupply()).to.be.gt(supplyBefore);
  });

  it('non-upgrader cannot upgrade', async () => {
    const ERC20CloneV2 = await ethers.getContractFactory('ERC20CloneV2');
    // user does not have UPGRADER_ROLE → should revert
    await expect(
      upgrades.upgradeProxy(
        await proxy.getAddress(),
        ERC20CloneV2.connect(user),
        { kind: 'uups', unsafeAllow: ['missing-initializer'] }
      )
    ).to.be.reverted;
  });

  it('setRewardRate can only be called by STAKING_MANAGER_ROLE', async () => {
    const proxyAddress = await proxy.getAddress();
    const ERC20CloneV2 = await ethers.getContractFactory('ERC20CloneV2');
    const upgraded = await upgrades.upgradeProxy(proxyAddress, ERC20CloneV2, {
      kind: 'uups',
      unsafeAllow: ['missing-initializer']
    });
    await upgraded.initializeV2(ethers.parseUnits('1', 18));

    await expect(
      upgraded.connect(user).setRewardRate(1000n)
    ).to.be.revertedWithCustomError(upgraded, 'AccessControlUnauthorizedAccount');
  });
});
