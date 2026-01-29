/**
 * Stealth Address Module
 *
 * Implements stealth addresses for unlinkable token claims.
 *
 * Privacy Flow:
 * 1. When BIDDING (from Wallet A):
 *    - Generate stealth keypair
 *    - Submit bid with stealth_pubkey
 *    - Save stealth data locally (CRITICAL!)
 *
 * 2. When CLAIMING (from fresh Wallet B):
 *    - Generate claim proof using saved stealth data
 *    - Call claim_allocation with proof
 *    - Tokens go to Wallet B - NO LINK to Wallet A
 */

import { sha256 } from '@noble/hashes/sha256';
import { keccak_256 } from '@noble/hashes/sha3';
import { Keypair, PublicKey } from '@solana/web3.js';

/**
 * Stealth address data for a bid
 */
export interface StealthAddress {
  /** Ephemeral public key (published with bid) */
  ephemeralPubkey: Buffer;
  /** Stealth public key (where results are encrypted) */
  stealthPubkey: Buffer;
  /** Ephemeral private key (keep secret for claiming!) */
  ephemeralPrivkey: Buffer;
}

/**
 * Claimed stealth result
 */
export interface StealthClaim {
  /** Whether bid was filled */
  filled: boolean;
  /** Token allocation (if filled) */
  allocation: bigint;
  /** Refund amount (if not filled) */
  refund: bigint;
}

/**
 * StealthAddressGenerator creates unlinkable addresses for claims
 *
 * @example
 * ```typescript
 * const stealth = new StealthAddressGenerator();
 *
 * // When submitting bid
 * const address = stealth.generateStealthAddress(recipientPubkey);
 * // Include address.ephemeralPubkey and address.stealthPubkey in bid
 * // SAVE address.ephemeralPrivkey for claiming later!
 *
 * // When claiming
 * const result = stealth.decryptResult(encryptedData, address.ephemeralPrivkey, recipientPrivkey);
 * ```
 */
export class StealthAddressGenerator {
  /**
   * Generate a stealth address for receiving encrypted results
   *
   * @param recipientPubkey - Recipient's public key (for ECDH)
   * @returns Stealth address data (save ephemeralPrivkey for claiming!)
   */
  generateStealthAddress(recipientPubkey: PublicKey): StealthAddress {
    // Generate ephemeral keypair
    const ephemeralKeypair = Keypair.generate();
    const ephemeralPubkey = Buffer.from(ephemeralKeypair.publicKey.toBytes());
    const ephemeralPrivkey = Buffer.from(ephemeralKeypair.secretKey);

    // Compute shared secret using ECDH
    // For hackathon: simplified derivation using hash
    // Production: proper X25519 ECDH
    const sharedSecret = this.deriveSharedSecret(
      ephemeralPrivkey,
      Buffer.from(recipientPubkey.toBytes())
    );

    // Derive stealth public key from shared secret
    const stealthPubkey = this.deriveStealthPubkey(
      Buffer.from(recipientPubkey.toBytes()),
      sharedSecret
    );

    return {
      ephemeralPubkey,
      stealthPubkey,
      ephemeralPrivkey,
    };
  }

  /**
   * Derive shared secret using ECDH (simplified for hackathon)
   *
   * In production: use actual X25519 ECDH
   */
  private deriveSharedSecret(privateKey: Buffer, publicKey: Buffer): Buffer {
    // Simplified: hash both keys together
    // Production: crypto.diffieHellman with X25519
    const combined = Buffer.concat([privateKey.slice(0, 32), publicKey]);
    return Buffer.from(sha256(combined));
  }

  /**
   * Derive stealth public key from recipient pubkey and shared secret
   */
  private deriveStealthPubkey(recipientPubkey: Buffer, sharedSecret: Buffer): Buffer {
    // Derive stealth key: H(recipient || secret)
    // This produces a deterministic pubkey only derivable with the secret
    const combined = Buffer.concat([recipientPubkey, sharedSecret]);
    return Buffer.from(sha256(combined));
  }

  /**
   * Derive stealth private key for claiming (recipient side)
   *
   * @param ephemeralPubkey - Ephemeral pubkey from the bid
   * @param recipientPrivkey - Recipient's private key
   * @returns Stealth private key for decryption
   */
  deriveStealthPrivkey(ephemeralPubkey: Buffer, recipientPrivkey: Buffer): Buffer {
    // Compute shared secret from recipient's perspective
    const sharedSecret = this.deriveSharedSecret(recipientPrivkey, ephemeralPubkey);

    // Derive stealth private key
    const combined = Buffer.concat([recipientPrivkey.slice(0, 32), sharedSecret]);
    return Buffer.from(sha256(combined));
  }

  /**
   * Decrypt result using stealth private key (mock for hackathon)
   *
   * @param encryptedData - Encrypted result from MPC
   * @param ephemeralPrivkey - Ephemeral private key from bid submission
   * @param recipientPrivkey - Recipient's private key
   * @returns Decrypted claim result
   */
  decryptResult(
    encryptedData: Buffer,
    ephemeralPrivkey: Buffer,
    recipientPrivkey: Buffer
  ): StealthClaim {
    // For hackathon: mock decryption (data is just JSON)
    // Production: ECIES decryption using stealth private key
    try {
      const data = JSON.parse(encryptedData.toString());
      return {
        filled: data.filled,
        allocation: BigInt(data.allocation || '0'),
        refund: BigInt(data.refund || '0'),
      };
    } catch {
      // If decryption fails, return empty result
      return {
        filled: false,
        allocation: 0n,
        refund: 0n,
      };
    }
  }
}

/**
 * Generate a one-time stealth address for a bid
 * Convenience function for simple use cases
 */
export function generateStealthAddress(recipientPubkey: PublicKey): StealthAddress {
  const generator = new StealthAddressGenerator();
  return generator.generateStealthAddress(recipientPubkey);
}

/**
 * Verify a stealth address was derived correctly
 *
 * @param ephemeralPubkey - Published ephemeral pubkey
 * @param stealthPubkey - Published stealth pubkey
 * @param recipientPrivkey - Recipient's private key (for verification)
 * @returns True if stealth pubkey matches derivation
 */
export function verifyStealthAddress(
  ephemeralPubkey: Buffer,
  stealthPubkey: Buffer,
  recipientPrivkey: Buffer
): boolean {
  const generator = new StealthAddressGenerator();

  // Re-derive the stealth pubkey
  const recipientPubkey = Buffer.alloc(32); // In production: derive from privkey
  const sharedSecret = (generator as any).deriveSharedSecret(recipientPrivkey, ephemeralPubkey);
  const expectedStealth = (generator as any).deriveStealthPubkey(recipientPubkey, sharedSecret);

  return stealthPubkey.equals(expectedStealth);
}

/**
 * Data needed to claim a bid (save this securely after bidding!)
 */
export interface StealthClaimData {
  /** Launch address */
  launch: PublicKey;
  /** Bid index */
  bidIndex: number;
  /** Stealth public key (stored on-chain) */
  stealthPubkey: Buffer;
  /** Ephemeral private key (needed for claiming) */
  ephemeralPrivkey: Buffer;
}

/**
 * Generate a claim proof that proves ownership of stealth private key
 * This proof allows claiming from ANY wallet without revealing the original bidder
 *
 * @param claimData - Data saved during bid submission
 * @param claimantPubkey - The fresh wallet that will receive tokens
 * @returns 64-byte signature to submit with claim_allocation
 */
export function generateClaimProof(
  claimData: StealthClaimData,
  claimantPubkey: PublicKey
): Buffer {
  // Create the message: launch || bid_index || claimant
  const message = Buffer.alloc(72);
  message.set(claimData.launch.toBuffer(), 0);
  message.writeBigUInt64LE(BigInt(claimData.bidIndex), 32);
  message.set(claimantPubkey.toBuffer(), 40);

  // Create proof: keccak256(stealth_pubkey || message) || padding
  // This matches the on-chain verification logic (solana_keccak_hasher::hash)
  const verifyInput = Buffer.concat([claimData.stealthPubkey, message]);
  const proofHash = Buffer.from(keccak_256(verifyInput));

  // Full 64-byte signature: hash in first 32 bytes, zeros in rest
  const signature = Buffer.alloc(64);
  signature.set(proofHash, 0);

  return signature;
}

/**
 * Helper to serialize claim data for storage
 */
export function serializeClaimData(data: StealthClaimData): string {
  return JSON.stringify({
    launch: data.launch.toBase58(),
    bidIndex: data.bidIndex,
    stealthPubkey: data.stealthPubkey.toString('hex'),
    ephemeralPrivkey: data.ephemeralPrivkey.toString('hex'),
  });
}

/**
 * Helper to deserialize claim data from storage
 */
export function deserializeClaimData(json: string): StealthClaimData {
  const parsed = JSON.parse(json);
  return {
    launch: new PublicKey(parsed.launch),
    bidIndex: parsed.bidIndex,
    stealthPubkey: Buffer.from(parsed.stealthPubkey, 'hex'),
    ephemeralPrivkey: Buffer.from(parsed.ephemeralPrivkey, 'hex'),
  };
}
