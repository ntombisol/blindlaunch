/**
 * BlindLaunchClient - Main SDK client for interacting with Blind Launch program
 *
 * Provides high-level methods for creating launches, submitting encrypted bids,
 * and claiming allocations/refunds.
 */

import {
  Connection,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from '@solana/web3.js';
import { Program, AnchorProvider, Wallet, BN } from '@coral-xyz/anchor';
import { BidEncryption, EncryptedBid } from './crypto/inco';
import { StealthAddressGenerator, StealthAddress } from './crypto/stealth';
import {
  PrivateLaunch,
  CreateLaunchParams,
  SubmitBidParams,
  LaunchStatus,
} from './types/launch';

// Program ID from deployed program (Blind Launch model)
export const PROGRAM_ID = new PublicKey('GniUzPXTAMA2xVnX7peYaWPtZ3iawT8RhvjWmhBtzD54');

/**
 * Seeds for PDA derivation - must match program
 */
const SEEDS = {
  LAUNCH: Buffer.from('launch'),
  ESCROW: Buffer.from('escrow'),
  NULLIFIERS: Buffer.from('nullifiers'),
  BID: Buffer.from('bid'),
};

/**
 * Result of a bid submission
 */
export interface BidResult {
  /** Transaction signature */
  signature: string;
  /** Bid index in the launch */
  bidIndex: number;
  /** Commitment hash (save this for claiming!) */
  commitment: Buffer;
  /** Encrypted bid data (save for your records) */
  encryptedBid: EncryptedBid;
  /** Stealth address data (save for unlinkable claiming!) */
  stealthAddress?: StealthAddress;
}

/**
 * Main client for Blind Launch interactions
 */
export class BlindLaunchClient {
  private program: Program | null = null;
  private provider: AnchorProvider;
  private encryption: BidEncryption;
  private stealth: StealthAddressGenerator;

  constructor(
    connection: Connection,
    wallet: Wallet,
    idl?: any // Optional IDL, will use default if not provided
  ) {
    this.provider = new AnchorProvider(connection, wallet, {
      commitment: 'confirmed',
    });

    // Note: In production, load IDL from chain or bundle it
    // For now, we'll construct instructions manually if IDL not provided
    if (idl) {
      this.program = new Program(idl, this.provider);
    }

    this.encryption = new BidEncryption();
    this.stealth = new StealthAddressGenerator();
  }

  /**
   * Ensure program is initialized before use
   */
  private getProgram(): Program {
    if (!this.program) {
      throw new Error('Program not initialized. Provide IDL in constructor.');
    }
    return this.program;
  }

  /**
   * Derive the launch PDA address
   */
  getLaunchPDA(tokenMint: PublicKey, creator: PublicKey): [PublicKey, number] {
    return PublicKey.findProgramAddressSync(
      [SEEDS.LAUNCH, tokenMint.toBuffer(), creator.toBuffer()],
      PROGRAM_ID
    );
  }

  /**
   * Derive the escrow vault PDA
   */
  getEscrowPDA(launch: PublicKey): [PublicKey, number] {
    return PublicKey.findProgramAddressSync(
      [SEEDS.ESCROW, launch.toBuffer()],
      PROGRAM_ID
    );
  }

  /**
   * Derive the nullifier set PDA
   */
  getNullifierSetPDA(launch: PublicKey): [PublicKey, number] {
    return PublicKey.findProgramAddressSync(
      [SEEDS.NULLIFIERS, launch.toBuffer()],
      PROGRAM_ID
    );
  }

  /**
   * Derive a bid record PDA
   */
  getBidRecordPDA(launch: PublicKey, bidIndex: number): [PublicKey, number] {
    const indexBuffer = Buffer.alloc(8);
    indexBuffer.writeBigUInt64LE(BigInt(bidIndex));
    return PublicKey.findProgramAddressSync(
      [SEEDS.BID, launch.toBuffer(), indexBuffer],
      PROGRAM_ID
    );
  }

  /**
   * Create a new token launch
   */
  async createLaunch(params: CreateLaunchParams): Promise<string> {
    const creator = this.provider.wallet.publicKey;
    const [launch, launchBump] = this.getLaunchPDA(params.tokenMint, creator);
    const [escrow, escrowBump] = this.getEscrowPDA(launch);
    const [nullifierSet, nullifierBump] = this.getNullifierSetPDA(launch);

    const tx = await this.getProgram().methods
      .createLaunch(
        new BN(params.tokenSupply.toString()),
        new BN(params.floorPrice.toString()),
        new BN(params.windowDurationMin),
        new BN(params.windowDurationMax)
      )
      .accounts({
        creator,
        tokenMint: params.tokenMint,
        launch,
        escrowVault: escrow,
        nullifierSet,
        systemProgram: SystemProgram.programId,
        tokenProgram: new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'),
        rent: new PublicKey('SysvarRent111111111111111111111111111111111'),
      })
      .rpc();

    console.log(`Launch created: ${launch.toBase58()}`);
    console.log(`Transaction: ${tx}`);

    return tx;
  }

  /**
   * Submit an encrypted bid to a launch
   *
   * @param params - Bid parameters (launch, amount, maxPrice)
   * @returns BidResult with signature and commitment (SAVE THE COMMITMENT!)
   */
  async submitBid(params: SubmitBidParams): Promise<BidResult> {
    // Step 1: Encrypt the bid using Inco TEE
    console.log('Encrypting bid with Inco TEE...');
    const encryptedBid = await this.encryption.encryptBid(params.amount, params.maxPrice);
    console.log(`Bid encrypted. Commitment: ${encryptedBid.commitment.toString('hex').slice(0, 16)}...`);

    // Step 2: Get current bid count to determine our index
    const launchAccount = await this.fetchLaunch(params.launch);
    const bidIndex = launchAccount.bidCount;

    // Step 3: Derive PDAs
    const [escrow] = this.getEscrowPDA(params.launch);
    const [nullifierSet] = this.getNullifierSetPDA(params.launch);
    const [bidRecord] = this.getBidRecordPDA(params.launch, bidIndex);

    // Step 4: Convert encrypted data to instruction format
    const instructionArgs = this.encryption.toInstructionArgs(encryptedBid);

    // Step 5: Submit transaction
    console.log('Submitting encrypted bid to Solana...');
    const tx = await this.getProgram().methods
      .submitBid(
        instructionArgs.encryptedAmount,
        instructionArgs.encryptedMaxPrice,
        instructionArgs.bidCommitment
      )
      .accounts({
        bidder: this.provider.wallet.publicKey,
        launch: params.launch,
        escrowVault: escrow,
        nullifierSet,
        bidRecord,
        systemProgram: SystemProgram.programId,
      })
      .rpc();

    console.log(`Bid submitted! Transaction: ${tx}`);
    console.log(`Your bid index: ${bidIndex}`);
    console.log(`IMPORTANT: Save your commitment for claiming: ${encryptedBid.commitment.toString('hex')}`);

    return {
      signature: tx,
      bidIndex,
      commitment: encryptedBid.commitment,
      encryptedBid,
    };
  }

  /**
   * Close the auction window (for demo - production uses VRF)
   */
  async closeWindow(launch: PublicKey): Promise<string> {
    const tx = await this.getProgram().methods
      .closeWindow()
      .accounts({
        closer: this.provider.wallet.publicKey,
        launch,
      })
      .rpc();

    console.log(`Window closed. Transaction: ${tx}`);
    return tx;
  }

  /**
   * Request VRF randomness for window close timing (MagicBlock)
   *
   * This triggers the MagicBlock VRF oracle to generate randomness.
   * The oracle will automatically call consume_vrf as a callback.
   *
   * @param launch - Launch address
   */
  async requestVrf(launch: PublicKey): Promise<string> {
    const tx = await this.getProgram().methods
      .requestVrf()
      .accounts({
        payer: this.provider.wallet.publicKey,
        launch,
        systemProgram: SystemProgram.programId,
      })
      .rpc();

    console.log(`VRF requested (MagicBlock). Transaction: ${tx}`);
    console.log('Waiting for oracle callback...');
    return tx;
  }

  /**
   * Check if VRF has been consumed (window closed by oracle callback)
   *
   * @param launch - Launch address
   * @returns True if VRF callback has completed
   */
  async isVrfConsumed(launch: PublicKey): Promise<boolean> {
    const launchAccount = await this.fetchLaunch(launch);
    return launchAccount.windowEnd !== null;
  }

  /**
   * Wait for VRF callback to complete
   *
   * @param launch - Launch address
   * @param timeoutMs - Maximum wait time
   */
  async waitForVrf(launch: PublicKey, timeoutMs: number = 30000): Promise<void> {
    const startTime = Date.now();

    while (Date.now() - startTime < timeoutMs) {
      if (await this.isVrfConsumed(launch)) {
        const launchAccount = await this.fetchLaunch(launch);
        console.log(`VRF callback received! Window closed at: ${launchAccount.windowEnd}`);
        return;
      }

      await new Promise((resolve) => setTimeout(resolve, 1000));
      console.log('Waiting for VRF callback...');
    }

    throw new Error('Timeout waiting for VRF callback');
  }

  /**
   * Generate a stealth address for unlinkable claiming
   *
   * @param recipientPubkey - Public key to derive stealth address for
   * @returns Stealth address data (save ephemeralPrivkey for claiming!)
   */
  generateStealthAddress(recipientPubkey: PublicKey): StealthAddress {
    return this.stealth.generateStealthAddress(recipientPubkey);
  }

  /**
   * Finalize resolution with clearing price (called by resolver/MPC)
   */
  async finalizeResolution(
    launch: PublicKey,
    clearingPrice: bigint,
    totalRaised: bigint,
    totalAllocated: bigint,
    fillCount: number,
    refundCount: number
  ): Promise<string> {
    const tx = await this.getProgram().methods
      .finalizeResolution(
        new BN(clearingPrice.toString()),
        new BN(totalRaised.toString()),
        new BN(totalAllocated.toString()),
        new BN(fillCount),
        new BN(refundCount)
      )
      .accounts({
        resolver: this.provider.wallet.publicKey,
        launch,
      })
      .rpc();

    console.log(`Resolution finalized. Clearing price: ${clearingPrice} lamports`);
    return tx;
  }

  /**
   * Fetch launch account data
   */
  async fetchLaunch(address: PublicKey): Promise<PrivateLaunch> {
    const program = this.getProgram() as any;
    const account = await program.account.privateLaunch.fetch(address);
    return this.deserializeLaunch(account);
  }

  /**
   * Find all launches by a creator
   */
  async findLaunchesByCreator(creator: PublicKey): Promise<PublicKey[]> {
    const program = this.getProgram() as any;
    const accounts = await program.account.privateLaunch.all([
      {
        memcmp: {
          offset: 8 + 1, // discriminator + version
          bytes: creator.toBase58(),
        },
      },
    ]);
    return accounts.map((a: any) => a.publicKey);
  }

  /**
   * Deserialize raw account data to typed PrivateLaunch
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
   * Parse status enum from Anchor account (Blind Launch model)
   */
  private parseStatus(status: any): LaunchStatus {
    if (status.open) return LaunchStatus.Open;
    if (status.awaitingVrf) return LaunchStatus.AwaitingVrf;
    if (status.awaitingCap) return LaunchStatus.AwaitingCap;
    if (status.claimable) return LaunchStatus.Claimable;
    if (status.cancelled) return LaunchStatus.Cancelled;
    return LaunchStatus.Open;
  }
}
