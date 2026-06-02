// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts-upgradeable/token/ERC1155/ERC1155Upgradeable.sol";
import "@openzeppelin/contracts-upgradeable/token/ERC1155/extensions/ERC1155BurnableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/token/ERC1155/extensions/ERC1155PausableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/token/ERC1155/extensions/ERC1155SupplyUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/access/AccessControlUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";

/**
 * @title ERC1155Clone
 * @dev Full-featured ERC1155 multi-token clone with:
 * - Burnable: holders can burn tokens
 * - Pausable: pause all transfers
 * - Supply tracking: totalSupply(id) and exists(id)
 * - Access Control: MINTER, PAUSER, URI_SETTER, UPGRADER roles
 * - UUPS upgradeable
 */
contract ERC1155Clone is
    Initializable,
    ERC1155Upgradeable,
    ERC1155BurnableUpgradeable,
    ERC1155PausableUpgradeable,
    ERC1155SupplyUpgradeable,
    AccessControlUpgradeable,
    UUPSUpgradeable
{
    bytes32 public constant MINTER_ROLE = keccak256("MINTER_ROLE");
    bytes32 public constant PAUSER_ROLE = keccak256("PAUSER_ROLE");
    bytes32 public constant URI_SETTER_ROLE = keccak256("URI_SETTER_ROLE");
    bytes32 public constant UPGRADER_ROLE = keccak256("UPGRADER_ROLE");

    string public name;
    string public symbol;

    // Per-token URI override (empty = use contract URI template)
    mapping(uint256 => string) private _tokenURIs;

    event NameUpdated(string newName);

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    /**
     * @notice Initialize ERC1155 clone
     * @param name_ Collection name (for display)
     * @param symbol_ Collection symbol
     * @param uri_ Base URI with {id} placeholder
     * @param initialOwner Owner address (receives all roles)
     */
    function initialize(
        string memory name_,
        string memory symbol_,
        string memory uri_,
        address initialOwner
    ) public initializer {
        __ERC1155_init(uri_);
        __ERC1155Burnable_init();
        __ERC1155Pausable_init();
        __ERC1155Supply_init();
        __AccessControl_init();


        _grantRole(DEFAULT_ADMIN_ROLE, initialOwner);
        _grantRole(MINTER_ROLE, initialOwner);
        _grantRole(PAUSER_ROLE, initialOwner);
        _grantRole(URI_SETTER_ROLE, initialOwner);
        _grantRole(UPGRADER_ROLE, initialOwner);

        name = name_;
        symbol = symbol_;
    }

    // ─────────────────────── Mint ────────────────────────

    function mint(address account, uint256 id, uint256 amount, bytes memory data)
        public onlyRole(MINTER_ROLE)
    {
        _mint(account, id, amount, data);
    }

    function mintBatch(address to, uint256[] memory ids, uint256[] memory amounts, bytes memory data)
        public onlyRole(MINTER_ROLE)
    {
        _mintBatch(to, ids, amounts, data);
    }

    function airdrop(address[] calldata recipients, uint256 id, uint256 amount)
        external onlyRole(MINTER_ROLE)
    {
        for (uint256 i = 0; i < recipients.length; i++) {
            _mint(recipients[i], id, amount, "");
        }
    }

    // ─────────────────────── URI ────────────────────────

    function setURI(string memory newuri) public onlyRole(URI_SETTER_ROLE) {
        _setURI(newuri);
    }

    function setTokenURI(uint256 id, string memory newuri) external onlyRole(URI_SETTER_ROLE) {
        _tokenURIs[id] = newuri;
        emit URI(newuri, id);
    }

    function uri(uint256 id) public view override returns (string memory) {
        string memory tokenUri = _tokenURIs[id];
        if (bytes(tokenUri).length > 0) return tokenUri;
        return super.uri(id);
    }

    // ─────────────────────── Pause ────────────────────────

    function pause() public onlyRole(PAUSER_ROLE) { _pause(); }
    function unpause() public onlyRole(PAUSER_ROLE) { _unpause(); }

    // ─────────────────────── Metadata ────────────────────────

    function setName(string memory newName) external onlyRole(DEFAULT_ADMIN_ROLE) {
        name = newName;
        emit NameUpdated(newName);
    }

    // ─────────────────────── UUPS ────────────────────────

    function _authorizeUpgrade(address newImplementation)
        internal override onlyRole(UPGRADER_ROLE) {}

    // ─────────────────────── Required Overrides ────────────────────────

    function _update(address from, address to, uint256[] memory ids, uint256[] memory values)
        internal override(ERC1155Upgradeable, ERC1155PausableUpgradeable, ERC1155SupplyUpgradeable)
    {
        super._update(from, to, ids, values);
    }

    function supportsInterface(bytes4 interfaceId)
        public view override(ERC1155Upgradeable, AccessControlUpgradeable) returns (bool)
    {
        return super.supportsInterface(interfaceId);
    }
}
