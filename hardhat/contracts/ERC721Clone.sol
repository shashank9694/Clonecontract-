// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts-upgradeable/token/ERC721/ERC721Upgradeable.sol";
import "@openzeppelin/contracts-upgradeable/token/ERC721/extensions/ERC721EnumerableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/token/ERC721/extensions/ERC721URIStorageUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/token/ERC721/extensions/ERC721PausableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/token/ERC721/extensions/ERC721BurnableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/token/common/ERC2981Upgradeable.sol";
import "@openzeppelin/contracts-upgradeable/access/AccessControlUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";

/**
 * @title ERC721Clone
 * @dev Full-featured ERC721 upgradeable NFT clone with:
 * - Enumerable: totalSupply, tokenByIndex, tokenOfOwnerByIndex
 * - URIStorage: per-token metadata URIs
 * - Pausable: pause all transfers
 * - Burnable: token owners can burn
 * - ERC-2981: royalty standard
 * - Access Control: MINTER, PAUSER, UPGRADER roles
 * - UUPS upgradeable
 */
contract ERC721Clone is
    Initializable,
    ERC721Upgradeable,
    ERC721EnumerableUpgradeable,
    ERC721URIStorageUpgradeable,
    ERC721PausableUpgradeable,
    ERC721BurnableUpgradeable,
    ERC2981Upgradeable,
    AccessControlUpgradeable,
    UUPSUpgradeable
{
    bytes32 public constant MINTER_ROLE = keccak256("MINTER_ROLE");
    bytes32 public constant PAUSER_ROLE = keccak256("PAUSER_ROLE");
    bytes32 public constant UPGRADER_ROLE = keccak256("UPGRADER_ROLE");

    uint256 private _nextTokenId;
    uint256 public maxSupply;
    string internal _baseTokenURI;

    event BaseURIUpdated(string newBaseURI);
    event MaxSupplyUpdated(uint256 newMax);

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    /**
     * @notice Initialize ERC721 clone
     * @param name_ Collection name
     * @param symbol_ Collection symbol
     * @param baseURI_ Base metadata URI
     * @param initialOwner Owner address (receives all roles)
     * @param maxSupply_ Max token supply (0 = unlimited)
     * @param royaltyReceiver Default royalty recipient
     * @param royaltyFeeNumerator Royalty % in basis points (500 = 5%)
     */
    function initialize(
        string memory name_,
        string memory symbol_,
        string memory baseURI_,
        address initialOwner,
        uint256 maxSupply_,
        address royaltyReceiver,
        uint96 royaltyFeeNumerator
    ) public initializer {
        __ERC721_init(name_, symbol_);
        __ERC721Enumerable_init();
        __ERC721URIStorage_init();
        __ERC721Pausable_init();
        __ERC721Burnable_init();
        __ERC2981_init();
        __AccessControl_init();


        _grantRole(DEFAULT_ADMIN_ROLE, initialOwner);
        _grantRole(MINTER_ROLE, initialOwner);
        _grantRole(PAUSER_ROLE, initialOwner);
        _grantRole(UPGRADER_ROLE, initialOwner);

        _baseTokenURI = baseURI_;
        maxSupply = maxSupply_;

        if (royaltyReceiver != address(0) && royaltyFeeNumerator > 0) {
            _setDefaultRoyalty(royaltyReceiver, royaltyFeeNumerator);
        }
    }

    // ─────────────────────── Mint ────────────────────────

    function safeMint(address to, string memory uri)
        public onlyRole(MINTER_ROLE) returns (uint256 tokenId)
    {
        tokenId = _nextTokenId++;
        _checkMaxSupply();
        _safeMint(to, tokenId);
        _setTokenURI(tokenId, uri);
    }

    function safeMintBatch(address to, string[] calldata uris)
        external onlyRole(MINTER_ROLE) returns (uint256[] memory tokenIds)
    {
        tokenIds = new uint256[](uris.length);
        for (uint256 i = 0; i < uris.length; i++) {
            tokenIds[i] = _nextTokenId++;
            _checkMaxSupply();
            _safeMint(to, tokenIds[i]);
            _setTokenURI(tokenIds[i], uris[i]);
        }
    }

    function batchMintWithoutURI(address to, uint256 count)
        external onlyRole(MINTER_ROLE)
    {
        for (uint256 i = 0; i < count; i++) {
            uint256 tokenId = _nextTokenId++;
            _checkMaxSupply();
            _safeMint(to, tokenId);
        }
    }

    function _checkMaxSupply() internal view {
        if (maxSupply > 0) {
            require(_nextTokenId <= maxSupply, "ERC721Clone: max supply reached");
        }
    }

    // ─────────────────────── Metadata ────────────────────────

    function _baseURI() internal view override returns (string memory) {
        return _baseTokenURI;
    }

    function setBaseURI(string memory newBaseURI) external onlyRole(DEFAULT_ADMIN_ROLE) {
        _baseTokenURI = newBaseURI;
        emit BaseURIUpdated(newBaseURI);
    }

    function setTokenURI(uint256 tokenId, string memory uri)
        external onlyRole(DEFAULT_ADMIN_ROLE)
    {
        _setTokenURI(tokenId, uri);
    }

    // ─────────────────────── Royalties ────────────────────────

    function setDefaultRoyalty(address receiver, uint96 feeNumerator)
        external onlyRole(DEFAULT_ADMIN_ROLE)
    {
        _setDefaultRoyalty(receiver, feeNumerator);
    }

    function setTokenRoyalty(uint256 tokenId, address receiver, uint96 feeNumerator)
        external onlyRole(DEFAULT_ADMIN_ROLE)
    {
        _setTokenRoyalty(tokenId, receiver, feeNumerator);
    }

    function deleteDefaultRoyalty() external onlyRole(DEFAULT_ADMIN_ROLE) {
        _deleteDefaultRoyalty();
    }

    // ─────────────────────── Pause ────────────────────────

    function pause() external onlyRole(PAUSER_ROLE) { _pause(); }
    function unpause() external onlyRole(PAUSER_ROLE) { _unpause(); }

    // ─────────────────────── Supply config ────────────────────────

    function setMaxSupply(uint256 newMax) external onlyRole(DEFAULT_ADMIN_ROLE) {
        require(newMax == 0 || newMax >= _nextTokenId, "ERC721Clone: below minted count");
        maxSupply = newMax;
        emit MaxSupplyUpdated(newMax);
    }

    function nextTokenId() external view returns (uint256) { return _nextTokenId; }

    // ─────────────────────── UUPS ────────────────────────

    function _authorizeUpgrade(address newImplementation)
        internal override onlyRole(UPGRADER_ROLE) {}

    // ─────────────────────── Required Overrides ────────────────────────

    function _update(address to, uint256 tokenId, address auth)
        internal override(ERC721Upgradeable, ERC721EnumerableUpgradeable, ERC721PausableUpgradeable)
        returns (address)
    {
        return super._update(to, tokenId, auth);
    }

    function _increaseBalance(address account, uint128 value)
        internal override(ERC721Upgradeable, ERC721EnumerableUpgradeable)
    {
        super._increaseBalance(account, value);
    }

    function tokenURI(uint256 tokenId)
        public view virtual override(ERC721Upgradeable, ERC721URIStorageUpgradeable)
        returns (string memory)
    {
        return super.tokenURI(tokenId);
    }

    function supportsInterface(bytes4 interfaceId)
        public view override(ERC721Upgradeable, ERC721EnumerableUpgradeable, ERC721URIStorageUpgradeable, ERC2981Upgradeable, AccessControlUpgradeable)
        returns (bool)
    {
        return super.supportsInterface(interfaceId);
    }
}
