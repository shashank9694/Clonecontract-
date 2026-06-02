const { expect } = require('chai');
const { ethers, upgrades } = require('hardhat');

describe('ERC721Clone', () => {
  let nft, owner, minter, user;

  beforeEach(async () => {
    [owner, minter, user] = await ethers.getSigners();
    const ERC721Clone = await ethers.getContractFactory('ERC721Clone');
    // Use empty baseURI so per-token URIs are returned as-is
    nft = await upgrades.deployProxy(ERC721Clone, [
      'Test NFT', 'TNFT',
      '',            // empty baseURI — so per-token URI is returned directly
      owner.address,
      0,             // unlimited supply
      owner.address,
      500            // 5% royalty
    ], { kind: 'uups', initializer: 'initialize' });
    await nft.waitForDeployment();
  });

  it('initializes correctly', async () => {
    expect(await nft.name()).to.equal('Test NFT');
    expect(await nft.symbol()).to.equal('TNFT');
  });

  it('mints NFT with URI', async () => {
    await nft.safeMint(user.address, 'ipfs://QmToken1');
    expect(await nft.ownerOf(0)).to.equal(user.address);
    expect(await nft.tokenURI(0)).to.equal('ipfs://QmToken1');
  });

  it('baseURI concatenation works when set', async () => {
    await nft.setBaseURI('https://api.example.com/metadata/');
    await nft.safeMint(user.address, '42');
    // OZ v5 concatenates baseURI + tokenURI when both are set
    expect(await nft.tokenURI(0)).to.equal('https://api.example.com/metadata/42');
  });

  it('batch mints', async () => {
    await nft.safeMintBatch(user.address, ['uri1', 'uri2', 'uri3']);
    expect(await nft.totalSupply()).to.equal(3);
    expect(await nft.ownerOf(2)).to.equal(user.address);
  });

  it('batchMintWithoutURI mints correct count', async () => {
    await nft.batchMintWithoutURI(user.address, 5);
    expect(await nft.totalSupply()).to.equal(5);
  });

  it('pause prevents transfers', async () => {
    await nft.safeMint(user.address, 'ipfs://QmToken1');
    await nft.pause();
    await expect(
      nft.connect(user).transferFrom(user.address, owner.address, 0)
    ).to.be.revertedWithCustomError(nft, 'EnforcedPause');
    await nft.unpause();
    // Now it works
    await nft.connect(user).transferFrom(user.address, owner.address, 0);
    expect(await nft.ownerOf(0)).to.equal(owner.address);
  });

  it('burn works', async () => {
    await nft.safeMint(user.address, 'ipfs://QmToken1');
    await nft.connect(user).burn(0);
    await expect(nft.ownerOf(0)).to.be.revertedWithCustomError(nft, 'ERC721NonexistentToken');
  });

  it('royalties return correct info', async () => {
    await nft.safeMint(user.address, 'uri');
    const salePrice = ethers.parseEther('1');
    const [receiver, amount] = await nft.royaltyInfo(0, salePrice);
    expect(receiver).to.equal(owner.address);
    expect(amount).to.equal(salePrice * 500n / 10000n); // 5%
  });

  it('setTokenRoyalty overrides default', async () => {
    await nft.safeMint(user.address, 'uri');
    await nft.setTokenRoyalty(0, user.address, 1000); // 10%
    const [receiver, amount] = await nft.royaltyInfo(0, ethers.parseEther('1'));
    expect(receiver).to.equal(user.address);
    expect(amount).to.equal(ethers.parseEther('0.1')); // 10%
  });

  it('enumerable works', async () => {
    await nft.safeMint(user.address, 'uri1');
    await nft.safeMint(user.address, 'uri2');
    expect(await nft.totalSupply()).to.equal(2);
    expect(await nft.tokenOfOwnerByIndex(user.address, 0)).to.equal(0);
    expect(await nft.tokenByIndex(1)).to.equal(1);
  });

  it('max supply enforcement', async () => {
    const ERC721Clone = await ethers.getContractFactory('ERC721Clone');
    const limited = await upgrades.deployProxy(ERC721Clone, [
      'Limited', 'LMT', '', owner.address, 2, owner.address, 0
    ], { kind: 'uups', initializer: 'initialize' });
    await limited.safeMint(user.address, 'uri1');
    await limited.safeMint(user.address, 'uri2');
    await expect(
      limited.safeMint(user.address, 'uri3')
    ).to.be.revertedWith('ERC721Clone: max supply reached');
  });

  it('non-minter cannot mint', async () => {
    await expect(
      nft.connect(user).safeMint(user.address, 'uri')
    ).to.be.revertedWithCustomError(nft, 'AccessControlUnauthorizedAccount');
  });

  it('upgrades via UUPS', async () => {
    const ERC721CloneV2 = await ethers.getContractFactory('ERC721Clone');
    const proxyAddress = await nft.getAddress();
    await upgrades.upgradeProxy(proxyAddress, ERC721CloneV2, { kind: 'uups' });
    expect(await nft.name()).to.equal('Test NFT');
  });
});
