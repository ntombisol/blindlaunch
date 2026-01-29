/**
 * Inco Lightning Encryption Module
 *
 * Handles client-side encryption of bid data using Inco's TEE-based SDK.
 * Encrypted values are processed by Inco's Trusted Execution Environment
 * network for confidential computation.
 *
 * Supported types: bigint, number (integers only), boolean
 */

import { encryptValue as incoEncrypt, EncryptionError } from '@inco/solana-sdk/encryption';
import { sha256 } from '@noble/hashes/sha256';

/**
 * Encrypted bid data structure
 */
export interface EncryptedBid {
  /** Encrypted bid amount (in lamports) - hex encoded */
  encryptedAmount: Buffer;
  /** Encrypted maximum price per token (in lamports) - hex encoded */
  encryptedMaxPrice: Buffer;
  /** Commitment hash for on-chain verification */
  commitment: Buffer;
  /** Timestamp of encryption */
  encryptedAt: number;
}

/**
 * BidEncryption handles all encryption operations for bids
 *
 * @example
 * ```typescript
 * const encryption = new BidEncryption();
 * const encrypted = await encryption.encryptBid(1_000_000_000n, 100_000n);
 * // encrypted.encryptedAmount is ready for on-chain submission
 * ```
 */
export class BidEncryption {
  /**
   * Encrypt a bid's amount and max price using Inco Lightning
   *
   * @param amount - Bid amount in lamports (as bigint for precision)
   * @param maxPrice - Maximum price per token in lamports (as bigint)
   * @returns EncryptedBid with encrypted values and commitment
   */
  async encryptBid(amount: bigint, maxPrice: bigint): Promise<EncryptedBid> {
    // Validate inputs
    if (amount <= 0n) {
      throw new EncryptionError('Bid amount must be positive');
    }
    if (maxPrice <= 0n) {
      throw new EncryptionError('Max price must be positive');
    }

    // Encrypt using Inco Lightning (returns hex-encoded string)
    const encryptedAmountHex = await incoEncrypt(amount);
    const encryptedMaxPriceHex = await incoEncrypt(maxPrice);

    // Convert hex strings to buffers
    const amountBuffer = Buffer.from(encryptedAmountHex, 'hex');
    const maxPriceBuffer = Buffer.from(encryptedMaxPriceHex, 'hex');

    // Create commitment hash (for on-chain verification)
    const commitment = this.createCommitment(amountBuffer, maxPriceBuffer);

    return {
      encryptedAmount: amountBuffer,
      encryptedMaxPrice: maxPriceBuffer,
      commitment,
      encryptedAt: Date.now(),
    };
  }

  /**
   * Encrypt a single value using Inco Lightning
   *
   * @param value - Value to encrypt (bigint, number, or boolean)
   * @returns Hex-encoded encrypted value
   */
  async encrypt(value: bigint | number | boolean): Promise<string> {
    return incoEncrypt(value);
  }

  /**
   * Create a commitment hash from encrypted values
   * This commitment can be verified on-chain without revealing the plaintext
   */
  private createCommitment(encryptedAmount: Buffer, encryptedMaxPrice: Buffer): Buffer {
    const combined = Buffer.concat([encryptedAmount, encryptedMaxPrice]);
    return Buffer.from(sha256(combined));
  }

  /**
   * Convert encrypted bid to the format expected by the Anchor program
   *
   * @param encrypted - The encrypted bid from encryptBid()
   * @returns Object with fixed-size arrays for program instruction
   */
  toInstructionArgs(encrypted: EncryptedBid): {
    encryptedAmount: number[];
    encryptedMaxPrice: number[];
    bidCommitment: number[];
  } {
    // Pad or truncate to 64 bytes for on-chain storage
    const encryptedAmount = this.padToSize(encrypted.encryptedAmount, 64);
    const encryptedMaxPrice = this.padToSize(encrypted.encryptedMaxPrice, 64);
    const bidCommitment = this.padToSize(encrypted.commitment, 32);

    return {
      encryptedAmount: Array.from(encryptedAmount),
      encryptedMaxPrice: Array.from(encryptedMaxPrice),
      bidCommitment: Array.from(bidCommitment),
    };
  }

  /**
   * Pad or truncate a buffer to a specific size
   */
  private padToSize(buffer: Buffer, size: number): Buffer {
    if (buffer.length === size) {
      return buffer;
    }
    if (buffer.length > size) {
      return buffer.slice(0, size);
    }
    const padded = Buffer.alloc(size);
    buffer.copy(padded);
    return padded;
  }
}

/**
 * Re-export EncryptionError for error handling
 */
export { EncryptionError };

/**
 * Utility to create a deterministic bid ID from commitment
 * Used for tracking bids without revealing content
 */
export function getBidId(commitment: Buffer): string {
  return commitment.toString('hex').slice(0, 16);
}

/**
 * Decrypt a value (requires Inco decryption flow)
 * Note: Actual decryption happens through Inco's TEE network
 * This is a placeholder - see Inco docs for decryption patterns
 */
export async function decryptValue(
  _encryptedValue: Buffer,
  _wallet: { signMessage: (message: Uint8Array) => Promise<Uint8Array> }
): Promise<bigint> {
  // Decryption requires interaction with Inco's decryption nodes
  // See: https://docs.inco.org/svm/js-sdk/decryption
  throw new Error('Decryption requires Inco network interaction - see docs');
}
