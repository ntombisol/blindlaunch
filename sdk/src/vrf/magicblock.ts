/**
 * MagicBlock VRF Integration Module
 *
 * Provides SDK functions for requesting and consuming VRF randomness
 * using MagicBlock's ephemeral VRF service.
 *
 * MagicBlock VRF Flow:
 * 1. Call request_vrf instruction (uses #[vrf] macro)
 * 2. MagicBlock oracle generates verifiable randomness
 * 3. Oracle calls consume_vrf callback with [u8; 32] randomness
 * 4. Window close time is computed from randomness
 *
 * Benefits:
 * - Free on Ephemeral Rollups
 * - Only 0.0005 SOL on mainnet
 * - Fast callback (~milliseconds on rollups)
 */

import { Connection, PublicKey, SystemProgram } from '@solana/web3.js';
import { Program, Wallet } from '@coral-xyz/anchor';

/**
 * MagicBlock VRF program IDs
 */
export const MAGICBLOCK_VRF_PROGRAM_ID = new PublicKey('VRFzZoJdhFWL8rkvu87LpKM3RbcVezpMEc6X5GVDr7y');

/**
 * VRF request result
 */
export interface VrfRequestResult {
  /** Transaction signature */
  signature: string;
  /** Launch that requested VRF */
  launch: PublicKey;
}

/**
 * VRF consumption result (from callback)
 */
export interface VrfConsumeResult {
  /** 32-byte randomness value */
  randomness: Buffer;
  /** Computed window end timestamp */
  windowEnd: number;
  /** Random offset in seconds */
  offsetSeconds: number;
}

/**
 * MagicBlockVRF client for randomness operations
 */
export class MagicBlockVRF {
  private connection: Connection;
  private wallet: Wallet;
  private program: Program | null;

  constructor(connection: Connection, wallet: Wallet, program?: Program) {
    this.connection = connection;
    this.wallet = wallet;
    this.program = program || null;
  }

  /**
   * Request VRF randomness for a launch
   *
   * This triggers MagicBlock's VRF oracle to generate randomness
   * and callback to the consume_vrf instruction.
   */
  async requestVrf(launch: PublicKey): Promise<VrfRequestResult> {
    if (!this.program) {
      throw new Error('Program not initialized');
    }

    console.log('Requesting MagicBlock VRF for launch...');
    console.log(`Launch: ${launch.toBase58()}`);

    const tx = await (this.program as any).methods
      .requestVrf()
      .accounts({
        payer: this.wallet.publicKey,
        launch,
        systemProgram: SystemProgram.programId,
      })
      .rpc();

    console.log(`VRF requested. TX: ${tx}`);

    return {
      signature: tx,
      launch,
    };
  }

  /**
   * Check if VRF has been consumed (window is closed)
   */
  async isVrfConsumed(launch: PublicKey): Promise<boolean> {
    if (!this.program) {
      throw new Error('Program not initialized');
    }

    const launchAccount = await (this.program as any).account.privateLaunch.fetch(launch);
    return launchAccount.vrfResult !== null && launchAccount.windowEnd !== null;
  }

  /**
   * Get VRF result from launch account
   */
  async getVrfResult(launch: PublicKey): Promise<VrfConsumeResult | null> {
    if (!this.program) {
      throw new Error('Program not initialized');
    }

    const launchAccount = await (this.program as any).account.privateLaunch.fetch(launch);

    if (!launchAccount.vrfResult || !launchAccount.windowEnd) {
      return null;
    }

    const randomness = Buffer.from(launchAccount.vrfResult);
    const windowEnd = launchAccount.windowEnd.toNumber();

    // Calculate offset from randomness
    const randomU64 = randomness.readBigUInt64LE(0);
    const range = BigInt(launchAccount.windowDurationMax.toNumber() - launchAccount.windowDurationMin.toNumber());
    const offsetSeconds = range > 0n ? Number(randomU64 % range) : 0;

    return {
      randomness,
      windowEnd,
      offsetSeconds,
    };
  }

  /**
   * Wait for VRF callback to complete
   *
   * @param launch - Launch to monitor
   * @param timeoutMs - Maximum wait time in milliseconds
   */
  async waitForVrf(launch: PublicKey, timeoutMs: number = 30000): Promise<VrfConsumeResult> {
    const startTime = Date.now();

    while (Date.now() - startTime < timeoutMs) {
      const result = await this.getVrfResult(launch);
      if (result) {
        console.log('VRF consumed!');
        console.log(`Window end: ${result.windowEnd}`);
        console.log(`Random offset: ${result.offsetSeconds} seconds`);
        return result;
      }

      // Wait 1 second before checking again
      await new Promise((resolve) => setTimeout(resolve, 1000));
      console.log('Waiting for VRF callback...');
    }

    throw new Error('Timeout waiting for VRF callback');
  }
}

/**
 * Helper to compute deterministic window close time from randomness
 *
 * @param randomness - 32-byte VRF result
 * @param windowStart - Auction window start timestamp
 * @param windowDurationMin - Minimum window duration in seconds
 * @param windowDurationMax - Maximum window duration in seconds
 * @returns Computed window end timestamp
 */
export function computeWindowEnd(
  randomness: Buffer,
  windowStart: number,
  windowDurationMin: number,
  windowDurationMax: number
): number {
  const randomU64 = randomness.readBigUInt64LE(0);
  const range = BigInt(windowDurationMax - windowDurationMin);
  const offset = range > 0n ? Number(randomU64 % range) : 0;

  return windowStart + windowDurationMin + offset;
}
