// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "../ERC721Clone.sol";

/**
 * @title ERC721CloneV2
 * @dev Example upgrade of ERC721Clone adding whitelist minting + reveal mechanics.
 * Storage is append-only after V1 slots.
 */
contract ERC721CloneV2 is ERC721Clone {
    // ── New V2 storage ──
    bool public whitelistOnly;
    mapping(address => bool) public whitelist;
    mapping(address => uint256) public whitelistMintLimit;
    mapping(address => uint256) public whitelistMinted;

    bool public revealed;
    string private _preRevealURI;

    uint256 public mintPrice; // in wei

    event Revealed(string baseURI);
    event WhitelistUpdated(address indexed user, bool allowed);
    event MintPriceUpdated(uint256 newPrice);

    function initializeV2(
        bool whitelistOnly_,
        string memory preRevealURI_,
        uint256 mintPrice_
    ) external reinitializer(2) {
        whitelistOnly = whitelistOnly_;
        _preRevealURI = preRevealURI_;
        mintPrice = mintPrice_;
    }

    // ── Whitelist ────────────────────────────────────────────────────

    function setWhitelist(address[] calldata users, uint256 limit) external onlyRole(DEFAULT_ADMIN_ROLE) {
        for (uint256 i = 0; i < users.length; i++) {
            whitelist[users[i]] = true;
            whitelistMintLimit[users[i]] = limit;
            emit WhitelistUpdated(users[i], true);
        }
    }

    function removeFromWhitelist(address[] calldata users) external onlyRole(DEFAULT_ADMIN_ROLE) {
        for (uint256 i = 0; i < users.length; i++) {
            whitelist[users[i]] = false;
            emit WhitelistUpdated(users[i], false);
        }
    }

    function publicMint(string calldata uri) external payable returns (uint256) {
        require(!whitelistOnly || whitelist[msg.sender], "V2: whitelist only");
        if (whitelistOnly) {
            require(whitelistMinted[msg.sender] < whitelistMintLimit[msg.sender], "V2: mint limit");
            whitelistMinted[msg.sender]++;
        }
        require(msg.value >= mintPrice, "V2: insufficient payment");
        return safeMint(msg.sender, uri);
    }

    // ── Reveal ───────────────────────────────────────────────────────

    function reveal(string calldata newBaseURI) external onlyRole(DEFAULT_ADMIN_ROLE) {
        require(!revealed, "V2: already revealed");
        revealed = true;
        _baseTokenURI = newBaseURI;  // directly update parent storage
        emit Revealed(newBaseURI);
    }

    function tokenURI(uint256 tokenId) public view override returns (string memory) {
        if (!revealed) return _preRevealURI;
        return super.tokenURI(tokenId);
    }

    // ── Admin ────────────────────────────────────────────────────────

    function setMintPrice(uint256 newPrice) external onlyRole(DEFAULT_ADMIN_ROLE) {
        mintPrice = newPrice;
        emit MintPriceUpdated(newPrice);
    }

    function withdraw() external onlyRole(DEFAULT_ADMIN_ROLE) {
        payable(msg.sender).transfer(address(this).balance);
    }

    receive() external payable {}
}
