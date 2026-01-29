/**
 * Blind Launch SDK
 *
 * Privacy-preserving token launches on Solana using TEE encryption and MPC.
 *
 * @example
 * ```typescript
 * import { BlindLaunchClient, BidEncryption } from '@blind-launch/sdk';
 *
 * // Initialize client
 * const client = new BlindLaunchClient(connection, wallet, idl);
 *
 * // Create a launch
 * await client.createLaunch({
 *   tokenMint: mintPubkey,
 *   tokenSupply: 1_000_000n,
 *   floorPrice: 100_000n,
 *   windowDurationMin: 3600,
 *   windowDurationMax: 7200,
 * });
 *
 * // Submit an encrypted bid
 * const result = await client.submitBid({
 *   launch: launchPubkey,
 *   amount: 500_000_000n, // 0.5 SOL
 *   maxPrice: 150_000n,
 * });
 *
 * // IMPORTANT: Save the commitment for later claiming!
 * console.log('Save this commitment:', result.commitment.toString('hex'));
 * ```
 */

// Main client
export { BlindLaunchClient, PROGRAM_ID, BidResult } from './client';

// Encryption utilities
export { BidEncryption, EncryptedBid, decryptValue, getBidId } from './crypto/inco';

// Stealth addresses for unlinkable claims
export {
  StealthAddressGenerator,
  StealthAddress,
  StealthClaim,
  generateStealthAddress,
  verifyStealthAddress,
} from './crypto/stealth';

// Types
export {
  PrivateLaunch,
  CreateLaunchParams,
  SubmitBidParams,
  LaunchStatus,
  Resolution,
  BidRecord,
} from './types/launch';

// MPC integration
export {
  ArciumMPC,
  ArciumProduction,
  MPCInput,
  MPCResult,
  EncryptedBidData,
  EncryptedBidResult,
} from './mpc/arcium';

// Resolution orchestration
export {
  ResolutionOrchestrator,
  triggerResolution,
} from './resolution';

// VRF integration (MagicBlock - hackathon sponsor)
export {
  MagicBlockVRF,
  VrfRequestResult,
  VrfConsumeResult,
  computeWindowEnd,
  MAGICBLOCK_VRF_PROGRAM_ID,
} from './vrf/magicblock';

// Re-export useful Solana types
export { PublicKey, Connection } from '@solana/web3.js';
export { Wallet } from '@coral-xyz/anchor';
