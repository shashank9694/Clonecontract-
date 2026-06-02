// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title ProxyFactory
 * @dev Factory for deploying UUPS (ERC-1967) and EIP-1167 minimal proxies.
 * Emits events for off-chain indexing.
 */
contract ProxyFactory is Ownable, ReentrancyGuard {
    event ProxyDeployed(
        address indexed proxy,
        address indexed implementation,
        address indexed deployer,
        bytes32 proxyType,
        uint256 timestamp
    );

    mapping(address => address[]) private _userProxies;
    address[] private _allProxies;

    constructor(address initialOwner) Ownable(initialOwner) {}

    /**
     * @notice Deploy a UUPS/Transparent proxy (ERC-1967) with initializer
     * @param implementation Logic contract address
     * @param initData Encoded initializer call
     */
    function deployUUPSProxy(
        address implementation,
        bytes calldata initData
    ) external nonReentrant returns (address proxy) {
        require(implementation != address(0), "ProxyFactory: zero implementation");

        proxy = address(new ERC1967Proxy(implementation, initData));

        _userProxies[msg.sender].push(proxy);
        _allProxies.push(proxy);

        emit ProxyDeployed(proxy, implementation, msg.sender, "uups", block.timestamp);
    }

    /**
     * @notice Deploy an EIP-1167 minimal clone proxy
     * @param implementation Logic contract address (fixed, cannot be upgraded)
     */
    function deployMinimalProxy(
        address implementation
    ) external nonReentrant returns (address proxy) {
        require(implementation != address(0), "ProxyFactory: zero implementation");

        bytes20 targetBytes = bytes20(implementation);
        assembly {
            let clone := mload(0x40)
            mstore(clone, 0x3d602d80600a3d3981f3363d3d373d3d3d363d73000000000000000000000000)
            mstore(add(clone, 0x14), targetBytes)
            mstore(add(clone, 0x28), 0x5af43d82803e903d91602b57fd5bf30000000000000000000000000000000000)
            proxy := create(0, clone, 0x37)
        }

        require(proxy != address(0), "ProxyFactory: clone failed");

        _userProxies[msg.sender].push(proxy);
        _allProxies.push(proxy);

        emit ProxyDeployed(proxy, implementation, msg.sender, "minimal", block.timestamp);
    }

    /**
     * @notice Deploy proxy with CREATE2 for deterministic address
     * @param implementation Logic contract address
     * @param initData Encoded initializer call
     * @param salt Unique bytes32 salt
     */
    function deployCreate2Proxy(
        address implementation,
        bytes calldata initData,
        bytes32 salt
    ) external nonReentrant returns (address proxy) {
        bytes memory bytecode = abi.encodePacked(
            type(ERC1967Proxy).creationCode,
            abi.encode(implementation, initData)
        );
        bytes32 salted = keccak256(abi.encodePacked(salt, msg.sender));

        assembly {
            proxy := create2(0, add(bytecode, 32), mload(bytecode), salted)
        }

        require(proxy != address(0), "ProxyFactory: create2 failed");

        _userProxies[msg.sender].push(proxy);
        _allProxies.push(proxy);

        emit ProxyDeployed(proxy, implementation, msg.sender, "create2", block.timestamp);
    }

    /**
     * @notice Predict CREATE2 proxy address before deployment
     */
    function predictCreate2Address(
        address implementation,
        bytes calldata initData,
        bytes32 salt,
        address deployer
    ) external view returns (address predicted) {
        bytes memory bytecode = abi.encodePacked(
            type(ERC1967Proxy).creationCode,
            abi.encode(implementation, initData)
        );
        bytes32 salted = keccak256(abi.encodePacked(salt, deployer));
        bytes32 hash = keccak256(abi.encodePacked(bytes1(0xff), address(this), salted, keccak256(bytecode)));
        predicted = address(uint160(uint256(hash)));
    }

    // ─────────────────────── Views ────────────────────────

    function getUserProxies(address user) external view returns (address[] memory) {
        return _userProxies[user];
    }

    function getAllProxies() external view returns (address[] memory) {
        return _allProxies;
    }

    function totalProxies() external view returns (uint256) {
        return _allProxies.length;
    }
}
