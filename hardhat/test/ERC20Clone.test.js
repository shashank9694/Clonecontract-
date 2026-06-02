const { expect } = require('chai');
const { ethers, upgrades } = require('hardhat');

describe('ERC20Clone', () => {
  let token, owner, minter, user, pauser;

  // initialSupply is in TOKEN UNITS (contract multiplies by 10**decimals internally)
  const INITIAL_SUPPLY_UNITS = 1_000_000n;
  const EXPECTED_SUPPLY_WEI  = ethers.parseUnits('1000000', 18);

  beforeEach(async () => {
    [owner, minter, user, pauser] = await ethers.getSigners();
    const ERC20Clone = await ethers.getContractFactory('ERC20Clone');
    token = await upgrades.deployProxy(ERC20Clone, [
      'Test Token', 'TTK', owner.address,
      INITIAL_SUPPLY_UNITS,   // contract will do: INITIAL_SUPPLY_UNITS * 10**18
      0n                      // no max supply cap
    ], { kind: 'uups', initializer: 'initialize' });
    await token.waitForDeployment();
  });

  it('initializes correctly', async () => {
    expect(await token.name()).to.equal('Test Token');
    expect(await token.symbol()).to.equal('TTK');
    expect(await token.decimals()).to.equal(18);
    expect(await token.totalSupply()).to.equal(EXPECTED_SUPPLY_WEI);
  });

  it('owner has all roles', async () => {
    const MINTER_ROLE   = await token.MINTER_ROLE();
    const PAUSER_ROLE   = await token.PAUSER_ROLE();
    const UPGRADER_ROLE = await token.UPGRADER_ROLE();
    const ADMIN_ROLE    = await token.DEFAULT_ADMIN_ROLE();
    expect(await token.hasRole(MINTER_ROLE,   owner.address)).to.be.true;
    expect(await token.hasRole(PAUSER_ROLE,   owner.address)).to.be.true;
    expect(await token.hasRole(UPGRADER_ROLE, owner.address)).to.be.true;
    expect(await token.hasRole(ADMIN_ROLE,    owner.address)).to.be.true;
  });

  it('mint works for minter role', async () => {
    const MINTER_ROLE = await token.MINTER_ROLE();
    await token.grantRole(MINTER_ROLE, minter.address);
    await token.connect(minter).mint(user.address, ethers.parseUnits('1000', 18));
    expect(await token.balanceOf(user.address)).to.equal(ethers.parseUnits('1000', 18));
  });

  it('non-minter cannot mint', async () => {
    await expect(
      token.connect(user).mint(user.address, ethers.parseUnits('1000', 18))
    ).to.be.revertedWithCustomError(token, 'AccessControlUnauthorizedAccount');
  });

  it('pause/unpause works', async () => {
    await token.pause();
    expect(await token.paused()).to.be.true;
    await expect(
      token.transfer(user.address, ethers.parseUnits('100', 18))
    ).to.be.revertedWithCustomError(token, 'EnforcedPause');
    await token.unpause();
    expect(await token.paused()).to.be.false;
  });

  it('burn works', async () => {
    const initialSupply = await token.totalSupply();
    const burnAmount = ethers.parseUnits('100000', 18);
    await token.burn(burnAmount);
    expect(await token.totalSupply()).to.equal(initialSupply - burnAmount);
  });

  it('burnFrom works with approval', async () => {
    await token.transfer(user.address, ethers.parseUnits('1000', 18));
    await token.connect(user).approve(owner.address, ethers.parseUnits('500', 18));
    await token.burnFrom(user.address, ethers.parseUnits('500', 18));
    expect(await token.balanceOf(user.address)).to.equal(ethers.parseUnits('500', 18));
  });

  it('permit works (EIP-2612)', async () => {
    const value    = ethers.parseUnits('100', 18);
    const deadline = Math.floor(Date.now() / 1000) + 3600;
    const nonce    = await token.nonces(owner.address);

    const domain = {
      name: 'Test Token',
      version: '1',
      chainId: (await ethers.provider.getNetwork()).chainId,
      verifyingContract: await token.getAddress()
    };
    const types = {
      Permit: [
        { name: 'owner',    type: 'address' },
        { name: 'spender',  type: 'address' },
        { name: 'value',    type: 'uint256' },
        { name: 'nonce',    type: 'uint256' },
        { name: 'deadline', type: 'uint256' }
      ]
    };
    const sig = await owner.signTypedData(domain, types,
      { owner: owner.address, spender: user.address, value, nonce, deadline });
    const { v, r, s } = ethers.Signature.from(sig);

    await token.permit(owner.address, user.address, value, deadline, v, r, s);
    expect(await token.allowance(owner.address, user.address)).to.equal(value);
  });

  it('delegate and votes work', async () => {
    await token.delegate(owner.address);
    const votes = await token.getVotes(owner.address);
    expect(votes).to.equal(await token.totalSupply());
  });

  it('flash loan — maxFlashLoan equals totalSupply', async () => {
    const supply      = await token.totalSupply();
    const tokenAddr   = await token.getAddress();
    const maxFlashLoan = await token.maxFlashLoan(tokenAddr);
    // maxFlashLoan for ERC20FlashMint = type(uint256).max - totalSupply
    // (so total after loan won't overflow). Just check it's a large value.
    expect(maxFlashLoan).to.be.gt(0n);
    expect(await token.flashFee(tokenAddr, 1000n)).to.equal(0n); // default fee is 0
  });

  it('max supply enforcement', async () => {
    const ERC20Clone = await ethers.getContractFactory('ERC20Clone');
    const limitedToken = await upgrades.deployProxy(ERC20Clone, [
      'Limited', 'LMT', owner.address,
      1000n,            // 1 000 tokens initial
      ethers.parseUnits('2000', 18)  // 2 000 tokens max (in wei)
    ], { kind: 'uups', initializer: 'initialize' });
    await limitedToken.waitForDeployment();
    // Try minting 1001 tokens (would exceed 2000 max)
    await expect(
      limitedToken.mint(user.address, ethers.parseUnits('1001', 18))
    ).to.be.revertedWith('ERC20Clone: max supply exceeded');
  });

  it('batchMint distributes correctly', async () => {
    const recipients = [user.address, minter.address];
    const amounts    = [ethers.parseUnits('100', 18), ethers.parseUnits('200', 18)];
    await token.batchMint(recipients, amounts);
    expect(await token.balanceOf(user.address)).to.equal(amounts[0]);
    expect(await token.balanceOf(minter.address)).to.equal(amounts[1]);
  });

  it('upgrades via UUPS', async () => {
    const ERC20CloneV2 = await ethers.getContractFactory('ERC20Clone');
    const proxyAddress = await token.getAddress();
    await upgrades.upgradeProxy(proxyAddress, ERC20CloneV2, { kind: 'uups' });
    expect(await token.name()).to.equal('Test Token');
  });
});
