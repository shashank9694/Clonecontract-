// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "../ERC20Clone.sol";

/**
 * @title ERC20CloneV2
 * @dev Example upgrade of ERC20Clone that adds a staking feature.
 * Storage layout MUST be compatible with V1 (append-only new slots).
 * Deploy this, then call upgradeToAndCall(v2Address, "0x") on the proxy.
 */
contract ERC20CloneV2 is ERC20Clone {
    // ── New V2 storage (appended after V1 slots) ──
    mapping(address => uint256) public stakedBalance;
    mapping(address => uint256) public stakeTimestamp;
    uint256 public rewardRatePerSecond; // reward tokens per second per staked token (scaled 1e18)

    bytes32 public constant STAKING_MANAGER_ROLE = keccak256("STAKING_MANAGER_ROLE");

    event Staked(address indexed user, uint256 amount);
    event Unstaked(address indexed user, uint256 amount, uint256 reward);
    event RewardRateUpdated(uint256 newRate);

    // No re-initialize needed — V1 already initialized the base state.
    // If you need to set up new V2 state, use a separate initializeV2() function:
    function initializeV2(uint256 rewardRate) external reinitializer(2) {
        rewardRatePerSecond = rewardRate;
        _grantRole(STAKING_MANAGER_ROLE, msg.sender);
    }

    // ── Staking ──────────────────────────────────────────────────────

    function stake(uint256 amount) external whenNotPaused {
        require(amount > 0, "V2: zero stake");
        _claimReward(msg.sender);
        _transfer(msg.sender, address(this), amount);
        stakedBalance[msg.sender] += amount;
        stakeTimestamp[msg.sender] = block.timestamp;
        emit Staked(msg.sender, amount);
    }

    function unstake(uint256 amount) external {
        require(amount > 0, "V2: zero amount");
        require(stakedBalance[msg.sender] >= amount, "V2: insufficient staked");
        uint256 reward = _pendingReward(msg.sender);
        stakedBalance[msg.sender] -= amount;
        stakeTimestamp[msg.sender] = block.timestamp;
        _transfer(address(this), msg.sender, amount);
        if (reward > 0) _mint(msg.sender, reward);
        emit Unstaked(msg.sender, amount, reward);
    }

    function claimReward() external {
        _claimReward(msg.sender);
    }

    function pendingReward(address user) external view returns (uint256) {
        return _pendingReward(user);
    }

    function setRewardRate(uint256 newRate) external onlyRole(STAKING_MANAGER_ROLE) {
        rewardRatePerSecond = newRate;
        emit RewardRateUpdated(newRate);
    }

    function _pendingReward(address user) internal view returns (uint256) {
        if (stakedBalance[user] == 0 || rewardRatePerSecond == 0) return 0;
        uint256 elapsed = block.timestamp - stakeTimestamp[user];
        return (stakedBalance[user] * elapsed * rewardRatePerSecond) / 1e18;
    }

    function _claimReward(address user) internal {
        uint256 reward = _pendingReward(user);
        stakeTimestamp[user] = block.timestamp;
        if (reward > 0) _mint(user, reward);
    }
}
