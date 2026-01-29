import { PublicKey } from '@solana/web3.js';

/**
 * Launch status enum matching the on-chain enum (Blind Launch model)
 */
export enum LaunchStatus {
  Open = 'Open',
  AwaitingVrf = 'AwaitingVrf',
  AwaitingCap = 'AwaitingCap',
  Claimable = 'Claimable',
  Cancelled = 'Cancelled',
}

/**
 * Resolution data from MPC computation
 */
export interface Resolution {
  /** Final clearing price in lamports per token */
  clearingPrice: bigint;
  /** Total SOL raised from filled bids */
  totalRaised: bigint;
  /** Total tokens allocated */
  totalAllocated: bigint;
  /** Total SOL to be refunded */
  totalRefunded: bigint;
  /** Number of bids that filled */
  fillCount: number;
  /** Number of bids that were refunded */
  refundCount: number;
  /** Timestamp when resolution completed */
  resolvedAt: number;
}

/**
 * On-chain PrivateLaunch account data
 */
export interface PrivateLaunch {
  /** Version for future upgrades */
  version: number;
  /** Launch creator's pubkey */
  creator: PublicKey;
  /** Token mint being sold */
  tokenMint: PublicKey;
  /** Total token supply for sale */
  tokenSupply: bigint;
  /** Floor price in lamports per token */
  floorPrice: bigint;
  /** Auction window start timestamp */
  windowStart: number;
  /** Minimum window duration in seconds */
  windowDurationMin: number;
  /** Maximum window duration in seconds */
  windowDurationMax: number;
  /** Actual window end (set by VRF) */
  windowEnd: number | null;
  /** Current launch status */
  status: LaunchStatus;
  /** Number of bids submitted */
  bidCount: number;
  /** Encrypted accumulator (Inco ciphertext) */
  encryptedTotalAmount: Buffer;
  /** Resolution data (after MPC) */
  resolution: Resolution | null;
  /** Escrow vault pubkey */
  escrowVault: PublicKey;
  /** Whether creator has withdrawn */
  creatorWithdrawn: boolean;
  /** PDA bump seed */
  bump: number;
}

/**
 * Parameters for creating a new launch
 */
export interface CreateLaunchParams {
  /** Token mint to sell */
  tokenMint: PublicKey;
  /** Total supply of tokens for sale */
  tokenSupply: bigint;
  /** Minimum acceptable price per token (lamports) */
  floorPrice: bigint;
  /** Minimum auction duration (seconds) */
  windowDurationMin: number;
  /** Maximum auction duration (seconds) */
  windowDurationMax: number;
}

/**
 * Parameters for submitting a bid
 */
export interface SubmitBidParams {
  /** Launch to bid on */
  launch: PublicKey;
  /** Bid amount in lamports */
  amount: bigint;
  /** Maximum price per token willing to pay */
  maxPrice: bigint;
}

/**
 * Bid record stored on-chain
 */
export interface BidRecord {
  /** Associated launch */
  launch: PublicKey;
  /** Bid commitment hash */
  commitment: Buffer;
  /** Index of this bid */
  index: number;
  /** Timestamp of submission */
  submittedAt: number;
  /** PDA bump */
  bump: number;
}
