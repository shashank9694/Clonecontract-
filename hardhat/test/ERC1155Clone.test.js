const { expect } = require('chai');
const { ethers, upgrades } = require('hardhat');

describe('ERC1155Clone', () => {
  let token, owner, minter, user;
  const ID_GOLD = 1n, ID_SILVER = 2n, ID_BRONZE = 3n;

  beforeEach(async () => {
    [owner, minter, user] = await ethers.getSigners();
    const ERC1155Clone = await ethers.getContractFactory('ERC1155Clone');
    token = await upgrades.deployProxy(ERC1155Clone, [
      'Game Items', 'ITEM',
      'https://api.example.com/items/{id}.json',
      owner.address
    ], { kind: 'uups', initializer: 'initialize' });
    await token.waitForDeployment();
  });

  it('initializes correctly', async () => {
    expect(await token.name()).to.equal('Game Items');
    expect(await token.symbol()).to.equal('ITEM');
  });

  it('owner has all roles', async () => {
    const MINTER   = await token.MINTER_ROLE();
    const PAUSER   = await token.PAUSER_ROLE();
    const UPGRADER = await token.UPGRADER_ROLE();
    expect(await token.hasRole(MINTER,   owner.address)).to.be.true;
    expect(await token.hasRole(PAUSER,   owner.address)).to.be.true;
    expect(await token.hasRole(UPGRADER, owner.address)).to.be.true;
  });

  it('mint single token', async () => {
    await token.mint(user.address, ID_GOLD, 100, '0x');
    expect(await token.balanceOf(user.address, ID_GOLD)).to.equal(100);
    // Use overloaded selector for ERC1155Supply
    expect(await token['totalSupply(uint256)'](ID_GOLD)).to.equal(100);
  });

  it('mintBatch', async () => {
    await token.mintBatch(user.address, [ID_GOLD, ID_SILVER, ID_BRONZE], [100, 200, 300], '0x');
    expect(await token.balanceOf(user.address, ID_GOLD)).to.equal(100);
    expect(await token.balanceOf(user.address, ID_SILVER)).to.equal(200);
    expect(await token.balanceOf(user.address, ID_BRONZE)).to.equal(300);
  });

  it('airdrop', async () => {
    const [, , u1, u2, u3] = await ethers.getSigners();
    await token.airdrop([u1.address, u2.address, u3.address], ID_GOLD, 10);
    expect(await token.balanceOf(u1.address, ID_GOLD)).to.equal(10);
    expect(await token.balanceOf(u2.address, ID_GOLD)).to.equal(10);
    expect(await token.balanceOf(u3.address, ID_GOLD)).to.equal(10);
  });

  it('burn', async () => {
    await token.mint(user.address, ID_GOLD, 100, '0x');
    await token.connect(user).burn(user.address, ID_GOLD, 40);
    expect(await token.balanceOf(user.address, ID_GOLD)).to.equal(60);
    expect(await token['totalSupply(uint256)'](ID_GOLD)).to.equal(60);
  });

  it('pause blocks transfers', async () => {
    await token.mint(user.address, ID_GOLD, 100, '0x');
    await token.pause();
    expect(await token.paused()).to.be.true;
    await expect(
      token.connect(user).safeTransferFrom(user.address, owner.address, ID_GOLD, 10, '0x')
    ).to.be.revertedWithCustomError(token, 'EnforcedPause');
    await token.unpause();
    await token.connect(user).safeTransferFrom(user.address, owner.address, ID_GOLD, 10, '0x');
    expect(await token.balanceOf(owner.address, ID_GOLD)).to.equal(10);
  });

  it('per-token URI override', async () => {
    await token.setTokenURI(ID_GOLD, 'ipfs://QmGoldMetadata');
    expect(await token.uri(ID_GOLD)).to.equal('ipfs://QmGoldMetadata');
    // Silver uses the base template
    expect(await token.uri(ID_SILVER)).to.equal('https://api.example.com/items/{id}.json');
  });

  it('non-minter cannot mint', async () => {
    await expect(
      token.connect(user).mint(user.address, ID_GOLD, 10, '0x')
    ).to.be.revertedWithCustomError(token, 'AccessControlUnauthorizedAccount');
  });

  it('exists() tracks supply', async () => {
    expect(await token.exists(ID_GOLD)).to.be.false;
    await token.mint(user.address, ID_GOLD, 1, '0x');
    expect(await token.exists(ID_GOLD)).to.be.true;
    await token.connect(user).burn(user.address, ID_GOLD, 1);
    expect(await token.exists(ID_GOLD)).to.be.false;
  });

  it('setApprovalForAll works', async () => {
    await token.connect(user).setApprovalForAll(owner.address, true);
    expect(await token.isApprovedForAll(user.address, owner.address)).to.be.true;
  });

  it('upgrades via UUPS', async () => {
    const ERC1155CloneV2 = await ethers.getContractFactory('ERC1155Clone');
    const proxyAddress = await token.getAddress();
    await upgrades.upgradeProxy(proxyAddress, ERC1155CloneV2, { kind: 'uups' });
    expect(await token.name()).to.equal('Game Items');
  });
});
