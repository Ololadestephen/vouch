// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IERC20 {
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
}

/// Pay-per-call billing with buyer-set daily spending caps and on-chain receipts.
contract VouchBilling {
    struct Receipt {
        address buyer;
        uint256 amount;
        bytes32 receiptHash;
        uint64 timestamp;
    }

    IERC20 public immutable token;
    address public immutable payee;

    mapping(address => uint256) public dailyCap;
    mapping(address => mapping(uint256 => uint256)) public spentOnDay;
    mapping(bytes32 => Receipt) public receipts;

    error InvalidAmount();
    error DailyCapNotSet();
    error DailyCapExceeded(uint256 requested, uint256 remaining);
    error ChallengeAlreadyPaid(bytes32 challengeId);
    error TransferFailed();

    event DailyCapSet(address indexed buyer, uint256 dailyCap);
    event CallPaid(
        bytes32 indexed challengeId,
        address indexed buyer,
        uint256 amount,
        bytes32 receiptHash,
        uint256 daySpent,
        uint256 dailyCap
    );

    constructor(IERC20 token_, address payee_) {
        token = token_;
        payee = payee_;
    }

    function setDailyCap(uint256 cap) external {
        dailyCap[msg.sender] = cap;
        emit DailyCapSet(msg.sender, cap);
    }

    function currentDay() public view returns (uint256) {
        return block.timestamp / 1 days;
    }

    function remainingDailyCap(address buyer) external view returns (uint256) {
        uint256 cap = dailyCap[buyer];
        uint256 spent = spentOnDay[buyer][currentDay()];
        return cap > spent ? cap - spent : 0;
    }

    function payForCall(bytes32 challengeId, uint256 amount, bytes32 receiptHash) external {
        if (amount == 0) revert InvalidAmount();
        if (receipts[challengeId].timestamp != 0) revert ChallengeAlreadyPaid(challengeId);
        uint256 cap = dailyCap[msg.sender];
        if (cap == 0) revert DailyCapNotSet();

        uint256 day = currentDay();
        uint256 spent = spentOnDay[msg.sender][day];
        if (spent + amount > cap) revert DailyCapExceeded(amount, cap - spent);

        spentOnDay[msg.sender][day] = spent + amount;
        receipts[challengeId] = Receipt({buyer: msg.sender, amount: amount, receiptHash: receiptHash, timestamp: uint64(block.timestamp)});

        if (!token.transferFrom(msg.sender, payee, amount)) revert TransferFailed();
        emit CallPaid(challengeId, msg.sender, amount, receiptHash, spent + amount, cap);
    }
}
