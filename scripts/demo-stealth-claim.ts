/**
 * Blind Launch Demo: Stealth Address Claims
 *
 * This script demonstrates the privacy-preserving claim flow:
 * 1. Bidder (Wallet A) submits bid with stealth pubkey
 * 2. Bidder saves claim data locally
 * 3. Later, Bidder claims from FRESH Wallet B
 * 4. No link between Wallet A and Wallet B on-chain
 *
 * Run: npx ts-node scripts/demo-stealth-claim.ts
 */

import { Connection, Keypair, PublicKey, LAMPORTS_PER_SOL } from '@solana/web3.js';
import { Program, AnchorProvider, Wallet, BN } from '@coral-xyz/anchor';
import {
  StealthAddressGenerator,
  generateClaimProof,
  serializeClaimData,
  deserializeClaimData,
  StealthClaimData,
} from '../sdk/src/crypto/stealth';

// Demo configuration
const DEVNET_RPC = 'https://api.devnet.solana.com';

async function main() {
  console.log('='.repeat(60));
  console.log('   BLIND LAUNCH: Stealth Address Claims Demo');
  console.log('='.repeat(60));
  console.log();

  // ============================================
  // STEP 1: Setup - Two different wallets
  // ============================================
  console.log('STEP 1: Setup wallets');
  console.log('-'.repeat(40));

  // Wallet A - The original bidder
  const walletA = Keypair.generate();
  console.log(`Wallet A (Bidder):  ${walletA.publicKey.toBase58()}`);

  // Wallet B - Fresh wallet for claiming (DIFFERENT from A)
  const walletB = Keypair.generate();
  console.log(`Wallet B (Claimer): ${walletB.publicKey.toBase58()}`);
  console.log();

  // ============================================
  // STEP 2: Bidder generates stealth address
  // ============================================
  console.log('STEP 2: Generate stealth address for bid');
  console.log('-'.repeat(40));

  const stealth = new StealthAddressGenerator();
  const stealthAddress = stealth.generateStealthAddress(walletA.publicKey);

  console.log(`Ephemeral pubkey: ${stealthAddress.ephemeralPubkey.slice(0, 16).toString('hex')}...`);
  console.log(`Stealth pubkey:   ${stealthAddress.stealthPubkey.slice(0, 16).toString('hex')}...`);
  console.log();

  // ============================================
  // STEP 3: Bidder submits bid (from Wallet A)
  // ============================================
  console.log('STEP 3: Submit bid (from Wallet A)');
  console.log('-'.repeat(40));

  // In real usage, this would call the program
  const mockLaunch = Keypair.generate().publicKey;
  const bidIndex = 0;

  console.log(`Launch:     ${mockLaunch.toBase58()}`);
  console.log(`Bid index:  ${bidIndex}`);
  console.log(`Submitted from: Wallet A`);
  console.log();

  // ============================================
  // STEP 4: Bidder saves claim data (CRITICAL!)
  // ============================================
  console.log('STEP 4: Save claim data locally (CRITICAL!)');
  console.log('-'.repeat(40));

  const claimData: StealthClaimData = {
    launch: mockLaunch,
    bidIndex: bidIndex,
    stealthPubkey: stealthAddress.stealthPubkey,
    ephemeralPrivkey: stealthAddress.ephemeralPrivkey,
  };

  // Serialize for storage (e.g., localStorage, file, etc.)
  const serialized = serializeClaimData(claimData);
  console.log('Claim data (save this securely!):');
  console.log(serialized.slice(0, 100) + '...');
  console.log();

  // ============================================
  // STEP 5: Later... Claiming from Wallet B
  // ============================================
  console.log('STEP 5: Claim tokens (from fresh Wallet B)');
  console.log('-'.repeat(40));

  // Deserialize saved data
  const loadedClaimData = deserializeClaimData(serialized);

  // Generate proof that we own the stealth key
  const claimProof = generateClaimProof(loadedClaimData, walletB.publicKey);

  console.log(`Claiming to: Wallet B (${walletB.publicKey.toBase58().slice(0, 8)}...)`);
  console.log(`Proof:       ${claimProof.slice(0, 16).toString('hex')}...`);
  console.log();

  // ============================================
  // STEP 6: Privacy Analysis
  // ============================================
  console.log('STEP 6: Privacy Analysis');
  console.log('-'.repeat(40));
  console.log();
  console.log('What an observer sees on-chain:');
  console.log(`  - Wallet A submitted a bid (amount hidden by Inco encryption)`);
  console.log(`  - Wallet B claimed tokens for bid #${bidIndex}`);
  console.log();
  console.log('What an observer CANNOT determine:');
  console.log(`  - That Wallet A and Wallet B are the same person`);
  console.log(`  - The bid amount (encrypted)`);
  console.log(`  - Any link between bidding and claiming`);
  console.log();

  // ============================================
  // Summary
  // ============================================
  console.log('='.repeat(60));
  console.log('   DEMO COMPLETE');
  console.log('='.repeat(60));
  console.log();
  console.log('Privacy Features Demonstrated:');
  console.log('  [x] Stealth address generation');
  console.log('  [x] Claim proof generation');
  console.log('  [x] Unlinkable wallet identities');
  console.log();
  console.log('Hackathon Sponsor Integrations:');
  console.log('  [x] Inco Lightning - Encrypted bid amounts');
  console.log('  [x] MagicBlock VRF - Random window close');
  console.log('  [ ] Anoncoin - Target integration for their launchpad');
  console.log();
}

// Utility to show what would be submitted to the program
function showProgramCall(name: string, accounts: Record<string, string>, args: Record<string, any>) {
  console.log(`\n  program.methods.${name}(`);
  for (const [key, value] of Object.entries(args)) {
    console.log(`    ${key}: ${JSON.stringify(value)},`);
  }
  console.log('  ).accounts({');
  for (const [key, value] of Object.entries(accounts)) {
    console.log(`    ${key}: "${value}",`);
  }
  console.log('  }).rpc();\n');
}

main().catch(console.error);
