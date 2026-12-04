// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {VouchTestUSD} from "../src/VouchTestUSD.sol";
import {VouchBilling, IERC20} from "../src/VouchBilling.sol";

interface Vm {
    function prank(address sender) external;
    function startPrank(address sender) external;
    function stopPrank() external;
    function warp(uint256 timestamp) external;
    function expectRevert(bytes calldata revertData) external;
}

contract VouchBillingTest {
    Vm private constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));

    VouchTestUSD private token;
    VouchBilling private billing;
    address private constant PAYEE = address(0xA11CE);
    address private constant BUYER = address(0xB0B);
    uint256 private constant CAP = 10_000;
    uint256 private constant PRICE = 5_000;

    function setUp() public {
        vm.warp(1_800_000_000);
        token = new VouchTestUSD();
        billing = new VouchBilling(IERC20(address(token)), PAYEE);
        token.mint(BUYER, 1_000_000);
        vm.startPrank(BUYER);
        token.approve(address(billing), type(uint256).max);
        billing.setDailyCap(CAP);
        vm.stopPrank();
    }

    function _pay(bytes32 id, uint256 amount) private {
        vm.prank(BUYER);
        billing.payForCall(id, amount, keccak256(abi.encode(id)));
    }

    function _check(bool ok, string memory message) private pure {
        require(ok, message);
    }

    function test_happyPathStoresReceiptAndPaysPayee() public {
        bytes32 id = keccak256("challenge-1");
        _pay(id, PRICE);
        _check(token.balanceOf(PAYEE) == PRICE, "payee not paid");
        (address buyer, uint256 amount, bytes32 receiptHash, uint64 timestamp) = billing.receipts(id);
        _check(buyer == BUYER, "buyer");
        _check(amount == PRICE, "amount");
        _check(receiptHash == keccak256(abi.encode(id)), "receipt hash");
        _check(timestamp == block.timestamp, "timestamp");
        _check(billing.remainingDailyCap(BUYER) == CAP - PRICE, "remaining");
    }

    function test_secondCallUsesUpTheCap() public {
        _pay(keccak256("a"), PRICE);
        _pay(keccak256("b"), PRICE);
        _check(billing.remainingDailyCap(BUYER) == 0, "cap not used up");
    }

    function test_overLimitCallReverts() public {
        _pay(keccak256("a"), PRICE);
        _pay(keccak256("b"), PRICE);
        vm.expectRevert(abi.encodeWithSelector(VouchBilling.DailyCapExceeded.selector, PRICE, 0));
        _pay(keccak256("c"), PRICE);
    }

    function test_capResetsOnTheNextDay() public {
        _pay(keccak256("a"), PRICE);
        _pay(keccak256("b"), PRICE);
        vm.warp(block.timestamp + 1 days);
        _check(billing.remainingDailyCap(BUYER) == CAP, "cap not reset");
        _pay(keccak256("c"), PRICE);
        _check(token.balanceOf(PAYEE) == 3 * PRICE, "third payment missing");
    }

    function test_duplicateChallengeReverts() public {
        bytes32 id = keccak256("dup");
        _pay(id, PRICE);
        vm.expectRevert(abi.encodeWithSelector(VouchBilling.ChallengeAlreadyPaid.selector, id));
        _pay(id, PRICE);
    }

    function test_buyerWithoutCapReverts() public {
        address stranger = address(0xC0FFEE);
        token.mint(stranger, 100_000);
        vm.startPrank(stranger);
        token.approve(address(billing), type(uint256).max);
        vm.expectRevert(abi.encodeWithSelector(VouchBilling.DailyCapNotSet.selector));
        billing.payForCall(keccak256("x"), PRICE, bytes32(0));
        vm.stopPrank();
    }

    function test_zeroAmountReverts() public {
        vm.expectRevert(abi.encodeWithSelector(VouchBilling.InvalidAmount.selector));
        _pay(keccak256("zero"), 0);
    }

    function test_onlyOwnerCanMint() public {
        vm.prank(BUYER);
        vm.expectRevert(abi.encodeWithSelector(VouchTestUSD.NotOwner.selector));
        token.mint(BUYER, 1);
    }

    function test_deployGasStaysUnderTheSatVmLimit() public {
        uint256 before = gasleft();
        new VouchTestUSD();
        uint256 tokenGas = before - gasleft();
        before = gasleft();
        new VouchBilling(IERC20(address(token)), PAYEE);
        uint256 billingGas = before - gasleft();
        _check(tokenGas < 900_000, "token deploy gas");
        _check(billingGas < 900_000, "billing deploy gas");
    }
}
