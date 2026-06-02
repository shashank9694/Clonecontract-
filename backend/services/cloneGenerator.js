/**
 * CloneGenerator — generates OpenZeppelin v5 upgradeable Solidity clones.
 *
 * OZ v5 key changes vs v4:
 *  - ERC20SnapshotUpgradeable REMOVED → not generated
 *  - CountersUpgradeable REMOVED → plain uint256 counter
 *  - __UUPSUpgradeable_init() REMOVED
 *  - __ERC20Burnable_init() never existed — just inherit
 *  - PausableUpgradeable for tokens → use ERC20/ERC721/ERC1155PausableUpgradeable
 *  - _update override must list ERC20PausableUpgradeable when pausable
 *  - NoncesUpgradeable import required when both Permit + Votes used
 */
class CloneGenerator {
  generate(analysis, options = {}) {
    const { contractType, features = [] } = analysis;
    const opts = {
      tokenName:     options.tokenName    || analysis.metadata?.name   || 'ClonedToken',
      tokenSymbol:   options.tokenSymbol  || analysis.metadata?.symbol || 'CLN',
      decimals:      options.decimals     ?? analysis.metadata?.decimals ?? 18,
      initialSupply: options.initialSupply || '1000000',
      baseURI:       options.baseURI      || analysis.metadata?.baseURI || '',
      proxyType:     options.proxyType    || 'uups',
      // Feature flags — from detected features OR explicit options
      mintable:      features.includes('mintable')     || !!options.mintable,
      burnable:      features.includes('burnable')     || !!options.burnable,
      pausable:      features.includes('pausable')     || !!options.pausable,
      permit:        features.includes('permit')       || !!options.permit,
      votes:         features.includes('votes')        || !!options.votes,
      accessControl: features.includes('accessControl')|| !!options.accessControl,
      flashLoans:    features.includes('flashLoans')   || !!options.flashLoans,
      royalties:     features.includes('royalties')    || !!options.royalties,
    };

    switch (contractType) {
      case 'ERC20':   return this._generateERC20(opts);
      case 'ERC721':  return this._generateERC721(opts);
      case 'ERC1155': return this._generateERC1155(opts);
      default:        return this._generateCustom(analysis, opts);
    }
  }

  /* ─────────────────────────── ERC20 ─────────────────────────────── */
  _generateERC20(opts) {
    const contractName = opts.tokenName.replace(/\s+/g, '') + 'Token';

    // ── Imports ──
    const imports = [
      `import "@openzeppelin/contracts-upgradeable/token/ERC20/ERC20Upgradeable.sol";`,
      `import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";`,
      `import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";`,
    ];

    // ── Inheritance list (order matters for C3 linearization) ──
    const bases = ['Initializable', 'ERC20Upgradeable'];

    // Burnable — pure mixin, no init needed in v5
    if (opts.burnable) {
      imports.push(`import "@openzeppelin/contracts-upgradeable/token/ERC20/extensions/ERC20BurnableUpgradeable.sol";`);
      bases.push('ERC20BurnableUpgradeable');
    }

    // Pausable — MUST use ERC20PausableUpgradeable (overrides _update)
    if (opts.pausable) {
      imports.push(`import "@openzeppelin/contracts-upgradeable/token/ERC20/extensions/ERC20PausableUpgradeable.sol";`);
      bases.push('ERC20PausableUpgradeable');
    }

    // Permit (EIP-2612)
    if (opts.permit) {
      imports.push(`import "@openzeppelin/contracts-upgradeable/token/ERC20/extensions/ERC20PermitUpgradeable.sol";`);
      bases.push('ERC20PermitUpgradeable');
    }

    // Votes — requires Permit or at least EIP-712
    if (opts.votes) {
      imports.push(`import "@openzeppelin/contracts-upgradeable/token/ERC20/extensions/ERC20VotesUpgradeable.sol";`);
      bases.push('ERC20VotesUpgradeable');
      // NoncesUpgradeable needed when both Permit and Votes are present
      if (opts.permit) {
        imports.push(`import "@openzeppelin/contracts-upgradeable/utils/NoncesUpgradeable.sol";`);
      }
    }

    // Flash loans
    if (opts.flashLoans) {
      imports.push(`import "@openzeppelin/contracts-upgradeable/token/ERC20/extensions/ERC20FlashMintUpgradeable.sol";`);
      bases.push('ERC20FlashMintUpgradeable');
    }

    // Access control
    if (opts.accessControl) {
      imports.push(`import "@openzeppelin/contracts-upgradeable/access/AccessControlUpgradeable.sol";`);
      bases.push('AccessControlUpgradeable');
    } else {
      imports.push(`import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";`);
      bases.push('OwnableUpgradeable');
    }

    bases.push('UUPSUpgradeable');

    // ── Roles ──
    const roles = opts.accessControl ? `
    bytes32 public constant MINTER_ROLE   = keccak256("MINTER_ROLE");
    bytes32 public constant PAUSER_ROLE   = keccak256("PAUSER_ROLE");
    bytes32 public constant UPGRADER_ROLE = keccak256("UPGRADER_ROLE");
` : '';

    // ── Max supply state var ──
    const stateVars = `    uint256 public maxSupply;`;

    // ── Initializer body ──
    const initLines = [
      `        __ERC20_init(name_, symbol_);`,
    ];
    if (opts.pausable)   initLines.push(`        __ERC20Pausable_init();`);
    if (opts.permit)     initLines.push(`        __ERC20Permit_init(name_);`);
    if (opts.votes)      initLines.push(`        __ERC20Votes_init();`);
    if (opts.flashLoans) initLines.push(`        __ERC20FlashMint_init();`);
    if (opts.accessControl) {
      initLines.push(`        __AccessControl_init();`);
      initLines.push(`        _grantRole(DEFAULT_ADMIN_ROLE, initialOwner);`);
      initLines.push(`        _grantRole(MINTER_ROLE, initialOwner);`);
      if (opts.pausable) initLines.push(`        _grantRole(PAUSER_ROLE, initialOwner);`);
      initLines.push(`        _grantRole(UPGRADER_ROLE, initialOwner);`);
    } else {
      initLines.push(`        __Ownable_init(initialOwner);`);
    }
    initLines.push(`        maxSupply = maxSupply_;`);
    initLines.push(`        if (initialSupply > 0) {`);
    initLines.push(`            _mint(initialOwner, initialSupply * 10 ** decimals());`);
    initLines.push(`        }`);

    // ── Mint ──
    const mintModifier = opts.accessControl ? 'onlyRole(MINTER_ROLE)' : 'onlyOwner';
    const mintFn = opts.mintable ? `
    function mint(address to, uint256 amount) public ${mintModifier} {
        if (maxSupply > 0) {
            require(totalSupply() + amount <= maxSupply, "Max supply exceeded");
        }
        _mint(to, amount);
    }

    function batchMint(address[] calldata recipients, uint256[] calldata amounts)
        external ${mintModifier}
    {
        require(recipients.length == amounts.length, "Length mismatch");
        for (uint256 i = 0; i < recipients.length; i++) {
            _mint(recipients[i], amounts[i]);
        }
    }

    function setMaxSupply(uint256 newMax) external ${opts.accessControl ? 'onlyRole(DEFAULT_ADMIN_ROLE)' : 'onlyOwner'} {
        require(newMax == 0 || newMax >= totalSupply(), "Below current supply");
        maxSupply = newMax;
    }` : '';

    // ── Pause ──
    const pauseModifier = opts.accessControl ? 'onlyRole(PAUSER_ROLE)' : 'onlyOwner';
    const pauseFns = opts.pausable ? `
    function pause() public ${pauseModifier} { _pause(); }
    function unpause() public ${pauseModifier} { _unpause(); }` : '';

    // ── _update override ──
    // Must list every parent that overrides _update
    const updateParents = ['ERC20Upgradeable'];
    if (opts.pausable) updateParents.push('ERC20PausableUpgradeable');
    if (opts.votes)    updateParents.push('ERC20VotesUpgradeable');

    let updateFn = '';
    if (updateParents.length > 1) {
      updateFn = `
    function _update(address from, address to, uint256 value)
        internal
        override(${updateParents.join(', ')})
    {
        super._update(from, to, value);
    }`;
    }

    // ── nonces override (only when both Permit AND Votes) ──
    const noncesFn = (opts.permit && opts.votes) ? `
    function nonces(address owner)
        public
        view
        override(ERC20PermitUpgradeable, NoncesUpgradeable)
        returns (uint256)
    {
        return super.nonces(owner);
    }` : '';

    // ── _authorizeUpgrade ──
    const upgradeModifier = opts.accessControl ? 'onlyRole(UPGRADER_ROLE)' : 'onlyOwner';
    const authUpgrade = `
    function _authorizeUpgrade(address newImplementation)
        internal
        override
        ${upgradeModifier}
    {}`;

    const source = `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

${[...new Set(imports)].join('\n')}

/// @custom:oz-upgrades-unsafe-allow constructor
contract ${contractName} is ${bases.join(', ')} {
${roles}
${stateVars}

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    function initialize(
        string memory name_,
        string memory symbol_,
        address initialOwner,
        uint256 initialSupply,
        uint256 maxSupply_
    ) public initializer {
${initLines.join('\n')}
    }
${mintFn}
${pauseFns}
${updateFn}
${noncesFn}
${authUpgrade}
}`;

    return {
      contractName,
      source,
      proxyType: opts.proxyType,
      features: opts
    };
  }

  /* ─────────────────────────── ERC721 ─────────────────────────────── */
  _generateERC721(opts) {
    const contractName = opts.tokenName.replace(/\s+/g, '') + 'NFT';

    const imports = [
      `import "@openzeppelin/contracts-upgradeable/token/ERC721/ERC721Upgradeable.sol";`,
      `import "@openzeppelin/contracts-upgradeable/token/ERC721/extensions/ERC721EnumerableUpgradeable.sol";`,
      `import "@openzeppelin/contracts-upgradeable/token/ERC721/extensions/ERC721URIStorageUpgradeable.sol";`,
      `import "@openzeppelin/contracts-upgradeable/token/ERC721/extensions/ERC721BurnableUpgradeable.sol";`,
      `import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";`,
      `import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";`,
      `import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";`,
    ];

    const bases = [
      'Initializable', 'ERC721Upgradeable', 'ERC721EnumerableUpgradeable',
      'ERC721URIStorageUpgradeable', 'ERC721BurnableUpgradeable', 'OwnableUpgradeable'
    ];

    if (opts.pausable) {
      imports.push(`import "@openzeppelin/contracts-upgradeable/token/ERC721/extensions/ERC721PausableUpgradeable.sol";`);
      bases.push('ERC721PausableUpgradeable');
    }

    if (opts.royalties) {
      imports.push(`import "@openzeppelin/contracts-upgradeable/token/common/ERC2981Upgradeable.sol";`);
      bases.push('ERC2981Upgradeable');
    }

    bases.push('UUPSUpgradeable');

    // _update parents
    const updateParents = ['ERC721Upgradeable', 'ERC721EnumerableUpgradeable'];
    if (opts.pausable) updateParents.push('ERC721PausableUpgradeable');

    // supportsInterface parents
    const supportsParents = ['ERC721Upgradeable', 'ERC721EnumerableUpgradeable', 'ERC721URIStorageUpgradeable'];
    if (opts.royalties) supportsParents.push('ERC2981Upgradeable');

    const royaltyFns = opts.royalties ? `
    function setDefaultRoyalty(address receiver, uint96 feeNumerator) external onlyOwner {
        _setDefaultRoyalty(receiver, feeNumerator);
    }

    function setTokenRoyalty(uint256 tokenId, address receiver, uint96 feeNumerator) external onlyOwner {
        _setTokenRoyalty(tokenId, receiver, feeNumerator);
    }` : '';

    const pauseFns = opts.pausable ? `
    function pause() external onlyOwner { _pause(); }
    function unpause() external onlyOwner { _unpause(); }` : '';

    const source = `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

${[...new Set(imports)].join('\n')}

/// @custom:oz-upgrades-unsafe-allow constructor
contract ${contractName} is ${bases.join(', ')} {
    // Counter replaces removed CountersUpgradeable (OZ v5)
    uint256 private _nextTokenId;
    uint256 public maxSupply;
    string private _baseTokenURI;

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    function initialize(
        string memory name_,
        string memory symbol_,
        string memory baseURI_,
        address initialOwner,
        uint256 maxSupply_,
        address royaltyReceiver,
        uint96  royaltyFeeNumerator
    ) public initializer {
        __ERC721_init(name_, symbol_);
        __ERC721Enumerable_init();
        __ERC721URIStorage_init();
        ${opts.pausable ? '__ERC721Pausable_init();' : ''}
        __Ownable_init(initialOwner);
        _baseTokenURI = baseURI_;
        maxSupply = maxSupply_;
        ${opts.royalties ? 'if (royaltyReceiver != address(0) && royaltyFeeNumerator > 0) { _setDefaultRoyalty(royaltyReceiver, royaltyFeeNumerator); }' : ''}
    }

    function safeMint(address to, string memory uri) public onlyOwner returns (uint256 tokenId) {
        if (maxSupply > 0) require(_nextTokenId < maxSupply, "Max supply reached");
        tokenId = _nextTokenId++;
        _safeMint(to, tokenId);
        _setTokenURI(tokenId, uri);
    }

    function safeMintBatch(address to, string[] calldata uris)
        external onlyOwner returns (uint256[] memory tokenIds)
    {
        tokenIds = new uint256[](uris.length);
        for (uint256 i = 0; i < uris.length; i++) {
            tokenIds[i] = safeMint(to, uris[i]);
        }
    }

    function batchMintWithoutURI(address to, uint256 count) external onlyOwner {
        for (uint256 i = 0; i < count; i++) {
            if (maxSupply > 0) require(_nextTokenId < maxSupply, "Max supply reached");
            _safeMint(to, _nextTokenId++);
        }
    }

    function setBaseURI(string memory newBaseURI) external onlyOwner {
        _baseTokenURI = newBaseURI;
    }

    function setTokenURI(uint256 tokenId, string memory uri) external onlyOwner {
        _setTokenURI(tokenId, uri);
    }

    function setMaxSupply(uint256 newMax) external onlyOwner {
        require(newMax == 0 || newMax >= _nextTokenId, "Below minted count");
        maxSupply = newMax;
    }

    function nextTokenId() external view returns (uint256) { return _nextTokenId; }
${pauseFns}
${royaltyFns}

    function _baseURI() internal view override returns (string memory) {
        return _baseTokenURI;
    }

    function _update(address to, uint256 tokenId, address auth)
        internal
        override(${updateParents.join(', ')})
        returns (address)
    {
        return super._update(to, tokenId, auth);
    }

    function _increaseBalance(address account, uint128 value)
        internal
        override(ERC721Upgradeable, ERC721EnumerableUpgradeable)
    {
        super._increaseBalance(account, value);
    }

    function tokenURI(uint256 tokenId)
        public view virtual
        override(ERC721Upgradeable, ERC721URIStorageUpgradeable)
        returns (string memory)
    {
        return super.tokenURI(tokenId);
    }

    function supportsInterface(bytes4 interfaceId)
        public view
        override(${supportsParents.join(', ')})
        returns (bool)
    {
        return super.supportsInterface(interfaceId);
    }

    function _authorizeUpgrade(address newImplementation) internal override onlyOwner {}
}`;

    return { contractName, source, proxyType: opts.proxyType, features: opts };
  }

  /* ─────────────────────────── ERC1155 ─────────────────────────────── */
  _generateERC1155(opts) {
    const contractName = opts.tokenName.replace(/\s+/g, '') + 'Multi';

    const pauseImport = opts.pausable
      ? `import "@openzeppelin/contracts-upgradeable/token/ERC1155/extensions/ERC1155PausableUpgradeable.sol";`
      : '';
    const pauseBase   = opts.pausable ? ', ERC1155PausableUpgradeable' : '';
    const pauseInit   = opts.pausable ? '__ERC1155Pausable_init();' : '';
    const pauseFns    = opts.pausable ? `
    function pause() public onlyOwner { _pause(); }
    function unpause() public onlyOwner { _unpause(); }` : '';

    const updateParents = ['ERC1155Upgradeable', 'ERC1155SupplyUpgradeable'];
    if (opts.pausable) updateParents.push('ERC1155PausableUpgradeable');

    const source = `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts-upgradeable/token/ERC1155/ERC1155Upgradeable.sol";
import "@openzeppelin/contracts-upgradeable/token/ERC1155/extensions/ERC1155BurnableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/token/ERC1155/extensions/ERC1155SupplyUpgradeable.sol";
${pauseImport}
import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";

/// @custom:oz-upgrades-unsafe-allow constructor
contract ${contractName} is
    Initializable,
    ERC1155Upgradeable,
    ERC1155BurnableUpgradeable,
    ERC1155SupplyUpgradeable${pauseBase},
    OwnableUpgradeable,
    UUPSUpgradeable
{
    string public name;
    string public symbol;
    mapping(uint256 => string) private _tokenURIs;

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    function initialize(
        string memory name_,
        string memory symbol_,
        string memory uri_,
        address initialOwner
    ) public initializer {
        __ERC1155_init(uri_);
        __ERC1155Burnable_init();
        __ERC1155Supply_init();
        ${pauseInit}
        __Ownable_init(initialOwner);
        name   = name_;
        symbol = symbol_;
    }

    function mint(address account, uint256 id, uint256 amount, bytes memory data) public onlyOwner {
        _mint(account, id, amount, data);
    }

    function mintBatch(address to, uint256[] memory ids, uint256[] memory amounts, bytes memory data)
        public onlyOwner
    {
        _mintBatch(to, ids, amounts, data);
    }

    function airdrop(address[] calldata recipients, uint256 id, uint256 amount) external onlyOwner {
        for (uint256 i = 0; i < recipients.length; i++) {
            _mint(recipients[i], id, amount, "");
        }
    }

    function setURI(string memory newuri) public onlyOwner { _setURI(newuri); }

    function setTokenURI(uint256 id, string memory newuri) external onlyOwner {
        _tokenURIs[id] = newuri;
        emit URI(newuri, id);
    }

    function uri(uint256 id) public view override returns (string memory) {
        string memory tokenUri = _tokenURIs[id];
        return bytes(tokenUri).length > 0 ? tokenUri : super.uri(id);
    }
${pauseFns}

    function _update(address from, address to, uint256[] memory ids, uint256[] memory values)
        internal
        override(${updateParents.join(', ')})
    {
        super._update(from, to, ids, values);
    }

    function supportsInterface(bytes4 interfaceId)
        public view
        override(ERC1155Upgradeable)
        returns (bool)
    {
        return super.supportsInterface(interfaceId);
    }

    function _authorizeUpgrade(address newImplementation) internal override onlyOwner {}
}`;

    return { contractName, source, proxyType: opts.proxyType, features: opts };
  }

  /* ─────────────────────────── CUSTOM ─────────────────────────────── */
  _generateCustom(analysis, opts) {
    const contractName = (analysis.contractName || 'CustomClone').replace(/\s+/g, '');
    const source = `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";

/// @custom:oz-upgrades-unsafe-allow constructor
contract ${contractName} is Initializable, OwnableUpgradeable, UUPSUpgradeable {

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    function initialize(address initialOwner) public initializer {
        __Ownable_init(initialOwner);
    }

    // TODO: port functions from original contract: ${analysis.address || ''}
    // Original ABI had ${analysis.abi?.filter(x => x.type === 'function').length || 0} functions.

    function _authorizeUpgrade(address newImplementation) internal override onlyOwner {}
}`;

    return {
      contractName,
      source,
      proxyType: opts.proxyType,
      features: opts,
      note: 'Custom contract — core UUPS scaffold generated. Add your logic from the original ABI.'
    };
  }

  /* ─────────────────────────── Helpers ─────────────────────────────── */
  generateProxyFactory() {
    return `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

contract ProxyFactory is Ownable, ReentrancyGuard {
    event ProxyDeployed(address indexed proxy, address indexed implementation, address indexed deployer);

    constructor(address initialOwner) Ownable(initialOwner) {}

    function deployProxy(address implementation, bytes calldata initData)
        external nonReentrant returns (address proxy)
    {
        require(implementation != address(0), "Zero implementation");
        proxy = address(new ERC1967Proxy(implementation, initData));
        emit ProxyDeployed(proxy, implementation, msg.sender);
    }

    function deployMinimalProxy(address implementation)
        external nonReentrant returns (address proxy)
    {
        require(implementation != address(0), "Zero implementation");
        bytes20 target = bytes20(implementation);
        assembly {
            let clone := mload(0x40)
            mstore(clone, 0x3d602d80600a3d3981f3363d3d373d3d3d363d73000000000000000000000000)
            mstore(add(clone, 0x14), target)
            mstore(add(clone, 0x28), 0x5af43d82803e903d91602b57fd5bf30000000000000000000000000000000000)
            proxy := create(0, clone, 0x37)
        }
        require(proxy != address(0), "Clone failed");
        emit ProxyDeployed(proxy, implementation, msg.sender);
    }
}`;
  }

  generateHardhatScript(cloneData, chainId) {
    const { contractName, features } = cloneData;
    const isERC20   = features?.tokenSymbol !== undefined && features?.decimals !== undefined;
    const isERC721  = contractName?.endsWith('NFT');
    const isERC1155 = contractName?.endsWith('Multi');

    let initArgs;
    if (isERC721) {
      initArgs = `[
    "${features.tokenName || 'My NFT'}",
    "${features.tokenSymbol || 'NFT'}",
    "${features.baseURI || ''}",
    deployer.address,
    0, deployer.address, 500
  ]`;
    } else if (isERC1155) {
      initArgs = `[
    "${features.tokenName || 'Multi Token'}",
    "${features.tokenSymbol || 'MTK'}",
    "${features.baseURI || 'https://api.example.com/{id}.json'}",
    deployer.address
  ]`;
    } else {
      initArgs = `[
    "${features.tokenName || 'My Token'}",
    "${features.tokenSymbol || 'MTK'}",
    deployer.address,
    ethers.parseUnits("${features.initialSupply || '1000000'}", ${features.decimals ?? 18}),
    0n   // maxSupply (0 = unlimited)
  ]`;
    }

    return `const { ethers, upgrades } = require("hardhat");

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Deploying with:", deployer.address);
  console.log("Balance:", ethers.formatEther(await deployer.provider.getBalance(deployer.address)));

  const Contract = await ethers.getContractFactory("${contractName}");

  const proxy = await upgrades.deployProxy(Contract, ${initArgs}, {
    kind: "uups",
    initializer: "initialize"
  });
  await proxy.waitForDeployment();

  const proxyAddress = await proxy.getAddress();
  const implAddress  = await upgrades.erc1967.getImplementationAddress(proxyAddress);

  console.log("Proxy deployed to:", proxyAddress);
  console.log("Implementation at:", implAddress);
}

main().catch((error) => { console.error(error); process.exitCode = 1; });`;
  }
}

module.exports = new CloneGenerator();
