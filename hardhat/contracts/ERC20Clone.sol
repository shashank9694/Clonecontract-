// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts-upgradeable/token/ERC20/ERC20Upgradeable.sol";
import "@openzeppelin/contracts-upgradeable/token/ERC20/extensions/ERC20BurnableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/token/ERC20/extensions/ERC20PausableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/token/ERC20/extensions/ERC20PermitUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/token/ERC20/extensions/ERC20VotesUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/token/ERC20/extensions/ERC20FlashMintUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/access/AccessControlUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/utils/NoncesUpgradeable.sol";

/**
 * @title ERC20Clone
 * @dev Full-featured ERC20 upgradeable clone template with:
 * - ERC20Burnable: burn() and burnFrom()
 * - ERC20Pausable: pause/unpause transfers
 * - ERC20Permit (EIP-2612): gasless approvals via off-chain signatures
 * - ERC20Votes: on-chain governance delegation and vote tracking
 * - ERC20FlashMint: flash loans for zero-fee capital
 * - UUPS upgradeable proxy pattern
 * - Access Control with MINTER, PAUSER, UPGRADER roles
 */
contract ERC20Clone is
    Initializable,
    ERC20Upgradeable,
    ERC20BurnableUpgradeable,
    ERC20PausableUpgradeable,
    ERC20PermitUpgradeable,
    ERC20VotesUpgradeable,
    ERC20FlashMintUpgradeable,
    AccessControlUpgradeable,
    UUPSUpgradeable
{
    bytes32 public constant MINTER_ROLE = keccak256("MINTER_ROLE");
    bytes32 public constant PAUSER_ROLE = keccak256("PAUSER_ROLE");
    bytes32 public constant UPGRADER_ROLE = keccak256("UPGRADER_ROLE");
    bytes32 public constant BURNER_ROLE = keccak256("BURNER_ROLE");

    uint256 public maxSupply;

    event MaxSupplyUpdated(uint256 oldMax, uint256 newMax);

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    /**
     * @notice Initialize the ERC20 clone
     * @param name_ Token name
     * @param symbol_ Token symbol
     * @param initialOwner Address that receives all admin roles
     * @param initialSupply Amount of tokens minted to initialOwner (in token units, not wei)
     * @param maxSupply_ Maximum total supply (0 = unlimited)
     */
    function initialize(
        string memory name_,
        string memory symbol_,
        address initialOwner,
        uint256 initialSupply,
        uint256 maxSupply_
    ) public initializer {
        __ERC20_init(name_, symbol_);
        __ERC20Burnable_init();
        __ERC20Pausable_init();
        __ERC20Permit_init(name_);
        __ERC20Votes_init();
        __ERC20FlashMint_init();
        __AccessControl_init();


        _grantRole(DEFAULT_ADMIN_ROLE, initialOwner);
        _grantRole(MINTER_ROLE, initialOwner);
        _grantRole(PAUSER_ROLE, initialOwner);
        _grantRole(UPGRADER_ROLE, initialOwner);
        _grantRole(BURNER_ROLE, initialOwner);

        maxSupply = maxSupply_;

        if (initialSupply > 0) {
            _mint(initialOwner, initialSupply * 10 ** decimals());
        }
    }

    // ─────────────────────── Mint / Burn ────────────────────────

    function mint(address to, uint256 amount) public onlyRole(MINTER_ROLE) {
        if (maxSupply > 0) {
            require(totalSupply() + amount <= maxSupply, "ERC20Clone: max supply exceeded");
        }
        _mint(to, amount);
    }

    function batchMint(address[] calldata recipients, uint256[] calldata amounts)
        external onlyRole(MINTER_ROLE)
    {
        require(recipients.length == amounts.length, "ERC20Clone: length mismatch");
        for (uint256 i = 0; i < recipients.length; i++) {
            _mint(recipients[i], amounts[i]);
        }
    }

    // ─────────────────────── Pause ────────────────────────

    function pause() public onlyRole(PAUSER_ROLE) { _pause(); }
    function unpause() public onlyRole(PAUSER_ROLE) { _unpause(); }

    // ─────────────────────── Max Supply ────────────────────────

    function setMaxSupply(uint256 newMax) external onlyRole(DEFAULT_ADMIN_ROLE) {
        require(newMax == 0 || newMax >= totalSupply(), "ERC20Clone: below current supply");
        emit MaxSupplyUpdated(maxSupply, newMax);
        maxSupply = newMax;
    }

    // ─────────────────────── UUPS ────────────────────────

    function _authorizeUpgrade(address newImplementation)
        internal override onlyRole(UPGRADER_ROLE) {}

    // ─────────────────────── Required Overrides ────────────────────────

    function _update(address from, address to, uint256 value)
        internal override(ERC20Upgradeable, ERC20PausableUpgradeable, ERC20VotesUpgradeable)
    {
        super._update(from, to, value);
    }

    function nonces(address owner)
        public view override(ERC20PermitUpgradeable, NoncesUpgradeable) returns (uint256)
    {
        return super.nonces(owner);
    }

    function supportsInterface(bytes4 interfaceId)
        public view override(AccessControlUpgradeable) returns (bool)
    {
        return super.supportsInterface(interfaceId);
    }
}
