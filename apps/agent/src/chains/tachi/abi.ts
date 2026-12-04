import { parseAbi } from "viem";

export const TOKEN_ABI = parseAbi([
  "function mint(address to, uint256 amount)",
  "function approve(address spender, uint256 amount) returns (bool)",
  "function balanceOf(address account) view returns (uint256)",
  "error NotOwner()",
  "error InsufficientBalance()",
  "error InsufficientAllowance()",
]);

export const BILLING_ABI = parseAbi([
  "function setDailyCap(uint256 cap)",
  "function payForCall(bytes32 challengeId, uint256 amount, bytes32 receiptHash)",
  "function remainingDailyCap(address buyer) view returns (uint256)",
  "function dailyCap(address buyer) view returns (uint256)",
  "function receipts(bytes32 challengeId) view returns (address buyer, uint256 amount, bytes32 receiptHash, uint64 timestamp)",
  "event DailyCapSet(address indexed buyer, uint256 dailyCap)",
  "event CallPaid(bytes32 indexed challengeId, address indexed buyer, uint256 amount, bytes32 receiptHash, uint256 daySpent, uint256 dailyCap)",
  "error InvalidAmount()",
  "error DailyCapNotSet()",
  "error DailyCapExceeded(uint256 requested, uint256 remaining)",
  "error ChallengeAlreadyPaid(bytes32 challengeId)",
  "error TransferFailed()",
]);
