/**
 * Resolution Module
 *
 * Orchestrates the auction resolution process:
 * 1. Fetch encrypted bids from the launch
 * 2. Initialize Arcium encryption
 * 3. Submit to Arcium MPC for clearing price computation
 * 4. Finalize resolution on-chain via callback
 */

import { Connection, PublicKey } from '@solana/web3.js';
import { Program, Wallet, BN } from '@coral-xyz/anchor';
import { ArciumMPC, MPCResult, EncryptedBidData, getArciumAccounts, ARCIUM_PROGRAM_ID } from './mpc/arcium';
import { PrivateLaunch, LaunchStatus } from './types/launch';
import { PROGRAM_ID } from './client';

// Default Arcium cluster offset (testnet)
const DEFAULT_CLUSTER_OFFSET = new BN(0);

/**
 * Resolution orchestrator
 */
export class ResolutionOrchestrator {
  private connection: Connection;
  private wallet: Wallet;
  private mpc: ArciumMPC;
  private program: Program | null = null;

  constructor(
    connection: Connection,
    wallet: Wallet,
    program?: Program
  ) {
    this.connection = connection;
    this.wallet = wallet;
    this.mpc = new ArciumMPC(connection, wallet, program);
    this.program = program || null;
  }

  /**
   * Initialize encryption with Arcium MXE
   * Must be called before resolution
   */
  async initialize(): Promise<void> {
    if (!this.program) {
      throw new Error('Program not initialized');
    }
    await this.mpc.initializeEncryption(this.program.programId);
    console.log('Arcium encryption initialized');
  }

  /**
   * Execute full resolution flow
   *
   * @param launchAddress - Address of the launch to resolve
   * @param clusterOffset - Arcium cluster offset (optional)
   * @returns Transaction signature
   */
  async resolveAuction(
    launchAddress: PublicKey,
    clusterOffset: BN = DEFAULT_CLUSTER_OFFSET
  ): Promise<string> {
    console.log('=== Starting Auction Resolution ===');
    console.log(`Launch: ${launchAddress.toBase58()}`);

    // Step 1: Fetch launch data
    const launch = await this.fetchLaunch(launchAddress);
    console.log(`Status: ${launch.status}`);
    console.log(`Bid count: ${launch.bidCount}`);

    // Validate launch is ready for resolution (Blind Launch: after window closes)
    if (launch.status !== LaunchStatus.AwaitingCap) {
      throw new Error(`Launch not in AwaitingCap status. Current: ${launch.status}`);
    }

    // Step 2: Fetch all encrypted bids
    const encryptedBids = await this.fetchEncryptedBids(launchAddress, launch.bidCount);
    console.log(`Fetched ${encryptedBids.length} encrypted bids`);

    // Step 3: Queue MPC computation to Arcium
    console.log('Queueing MPC computation to Arcium...');
    const tx = await this.mpc.queueComputation(launchAddress, encryptedBids, clusterOffset);

    console.log('=== MPC Computation Queued ===');
    console.log('Arcium will compute clearing price and invoke callback');
    console.log(`TX: ${tx}`);

    return tx;
  }

  /**
   * Fetch launch account data
   */
  private async fetchLaunch(address: PublicKey): Promise<PrivateLaunch> {
    if (!this.program) {
      throw new Error('Program not initialized');
    }
    const account = await (this.program as any).account.privateLaunch.fetch(address);
    return this.deserializeLaunch(account);
  }

  /**
   * Fetch all encrypted bids for a launch
   */
  private async fetchEncryptedBids(
    launch: PublicKey,
    bidCount: number
  ): Promise<EncryptedBidData[]> {
    const bids: EncryptedBidData[] = [];

    // Fetch bid records from chain
    for (let i = 0; i < bidCount; i++) {
      const indexBuffer = Buffer.alloc(8);
      indexBuffer.writeBigUInt64LE(BigInt(i));
      const [bidRecordPda] = PublicKey.findProgramAddressSync(
        [Buffer.from('bid'), launch.toBuffer(), indexBuffer],
        PROGRAM_ID
      );

      // Fetch bid record
      // In production: also fetch encrypted data from Inco
      try {
        const bidRecord = await (this.program as any).account.bidRecord.fetch(bidRecordPda);

        bids.push({
          commitment: Buffer.from(bidRecord.commitment),
          encryptedAmount: Buffer.alloc(32), // Fetched from Inco in production
          encryptedMaxPrice: Buffer.alloc(32), // Fetched from Inco in production
          stealthPubkey: Buffer.alloc(32), // From bid submission
          index: i,
        });
      } catch {
        // Bid record might not exist yet, use placeholder
        bids.push({
          commitment: Buffer.alloc(32).fill(i),
          encryptedAmount: Buffer.alloc(32).fill(i),
          encryptedMaxPrice: Buffer.alloc(32).fill(i + 100),
          stealthPubkey: Buffer.alloc(32).fill(i + 200),
          index: i,
        });
      }
    }

    return bids;
  }

  /**
   * Deserialize launch account
   */
  private deserializeLaunch(account: any): PrivateLaunch {
    return {
      version: account.version,
      creator: account.creator,
      tokenMint: account.tokenMint,
      tokenSupply: BigInt(account.tokenSupply.toString()),
      floorPrice: BigInt(account.floorPrice.toString()),
      windowStart: account.windowStart.toNumber(),
      windowDurationMin: account.windowDurationMin.toNumber(),
      windowDurationMax: account.windowDurationMax.toNumber(),
      windowEnd: account.windowEnd ? account.windowEnd.toNumber() : null,
      status: this.parseStatus(account.status),
      bidCount: account.bidCount.toNumber(),
      encryptedTotalAmount: Buffer.from(account.encryptedTotalAmount),
      resolution: account.resolution ? {
        clearingPrice: BigInt(account.resolution.clearingPrice.toString()),
        totalRaised: BigInt(account.resolution.totalRaised.toString()),
        totalAllocated: BigInt(account.resolution.totalAllocated.toString()),
        totalRefunded: BigInt(account.resolution.totalRefunded.toString()),
        fillCount: account.resolution.fillCount.toNumber(),
        refundCount: account.resolution.refundCount.toNumber(),
        resolvedAt: account.resolution.resolvedAt.toNumber(),
      } : null,
      escrowVault: account.escrowVault,
      creatorWithdrawn: account.creatorWithdrawn,
      bump: account.bump,
    };
  }

  /**
   * Parse status enum (Blind Launch model)
   */
  private parseStatus(status: any): LaunchStatus {
    if (status.open) return LaunchStatus.Open;
    if (status.awaitingVrf) return LaunchStatus.AwaitingVrf;
    if (status.awaitingCap) return LaunchStatus.AwaitingCap;
    if (status.claimable) return LaunchStatus.Claimable;
    if (status.cancelled) return LaunchStatus.Cancelled;
    return LaunchStatus.Open;
  }

  /**
   * Get Arcium MPC client for advanced usage
   */
  getMPC(): ArciumMPC {
    return this.mpc;
  }
}

/**
 * Simple function to trigger resolution
 */
export async function triggerResolution(
  connection: Connection,
  wallet: Wallet,
  launchAddress: PublicKey,
  program?: Program
): Promise<string> {
  const orchestrator = new ResolutionOrchestrator(connection, wallet, program);
  await orchestrator.initialize();
  return orchestrator.resolveAuction(launchAddress);
}
