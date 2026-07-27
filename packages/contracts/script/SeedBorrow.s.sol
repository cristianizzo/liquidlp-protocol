// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import "forge-std/Script.sol";
import {stdJson} from "forge-std/StdJson.sol";
import {IPositionManager} from "../src/interfaces/IPositionManager.sol";
import {ILendingEngine} from "../src/interfaces/ILendingEngine.sol";

/// @title SeedBorrow
/// @notice Second seeding step: each user borrows against the position it created earlier. Kept
///         separate because the borrow cooldown requires blocks to be mined after the deposit, and
///         forge simulates an entire script at a single block height.
/// @dev    Run a few blocks after SeedLocal + SeedUsers:
///           forge script script/SeedBorrow.s.sol --rpc-url http://localhost:8545 --broadcast
contract SeedBorrow is Script {
    using stdJson for string;

    function run() external {
        string memory json = vm.readFile("./deployments/local.json");
        IPositionManager positionManager = IPositionManager(json.readAddress(".positionManager"));
        ILendingEngine lendingEngine = ILendingEngine(json.readAddress(".lendingEngine"));

        // Anvil accounts #0..#3 with per-user borrow amounts (USDC 6-dec). 0 = leave as collateral.
        uint256[4] memory keys = [
            0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80,
            0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d,
            0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a,
            0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6
        ];
        uint256[4] memory amounts = [uint256(3_000e6), 2_000e6, 8_000e6, 0];

        for (uint256 i = 0; i < keys.length; i++) {
            if (amounts[i] == 0) continue;
            address user = vm.addr(keys[i]);
            uint256[] memory ids = positionManager.getPositionsByOwner(user);
            if (ids.length == 0) continue;
            uint256 positionId = ids[ids.length - 1];

            vm.startBroadcast(keys[i]);
            lendingEngine.borrow(positionId, amounts[i]);
            vm.stopBroadcast();

            console.log("user", user);
            console.log("  borrowed", amounts[i]);
        }
    }
}
