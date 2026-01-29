/**
 * Test script for submitting encrypted bids
 *
 * Usage:
 *   npx ts-node src/test-bid.ts
 *
 * Prerequisites:
 *   - Solana CLI configured for devnet
 *   - Wallet with devnet SOL
 *   - Program deployed to devnet
 */

import { Connection, Keypair, PublicKey } from '@solana/web3.js';
import { Wallet } from '@coral-xyz/anchor';
import * as fs from 'fs';
import * as path from 'path';

// Import our SDK (use relative path for development)
import { BlindLaunchClient, BidEncryption } from './index';

// Configuration
const DEVNET_RPC = 'https://api.devnet.solana.com';
const PROGRAM_ID = 'GniUzPXTAMA2xVnX7peYaWPtZ3iawT8RhvjWmhBtzD54';

async function main() {
  console.log('=== Blind Launch SDK Test ===\n');

  // 1. Load wallet from default Solana CLI location
  const walletPath = path.join(
    process.env.HOME || process.env.USERPROFILE || '',
    '.config',
    'solana',
    'id.json'
  );

  let keypair: Keypair;
  try {
    const secretKey = JSON.parse(fs.readFileSync(walletPath, 'utf-8'));
    keypair = Keypair.fromSecretKey(Uint8Array.from(secretKey));
    console.log(`Wallet loaded: ${keypair.publicKey.toBase58()}`);
  } catch (e) {
    console.error('Failed to load wallet. Run: solana-keygen new');
    process.exit(1);
  }

  // 2. Connect to devnet
  const connection = new Connection(DEVNET_RPC, 'confirmed');
  const balance = await connection.getBalance(keypair.publicKey);
  console.log(`Balance: ${balance / 1e9} SOL\n`);

  if (balance < 0.1 * 1e9) {
    console.log('Low balance! Run: solana airdrop 2');
  }

  // 3. Test encryption (without submitting to chain)
  console.log('--- Testing Inco Encryption ---');
  const encryption = new BidEncryption();

  try {
    // Encrypt a test bid
    const bidAmount = 500_000_000n; // 0.5 SOL
    const maxPrice = 150_000n; // 0.00015 SOL per token

    console.log(`Encrypting bid: ${Number(bidAmount) / 1e9} SOL, max price: ${maxPrice}`);

    const encrypted = await encryption.encryptBid(bidAmount, maxPrice);

    console.log(`Encryption successful!`);
    console.log(`  Encrypted amount size: ${encrypted.encryptedAmount.length} bytes`);
    console.log(`  Encrypted max price size: ${encrypted.encryptedMaxPrice.length} bytes`);
    console.log(`  Commitment: ${encrypted.commitment.toString('hex').slice(0, 32)}...`);

    // Convert to instruction format
    const args = encryption.toInstructionArgs(encrypted);
    console.log(`  Instruction args ready: ${args.encryptedAmount.length} bytes for amount`);

  } catch (error) {
    console.error('Encryption failed:', error);
    console.log('\nNote: Inco SDK may require network access or additional setup.');
    console.log('For hackathon demo, we can use mock encryption if needed.');
  }

  // 4. Test PDA derivation
  console.log('\n--- Testing PDA Derivation ---');

  // Create a mock wallet for client initialization
  const wallet = new Wallet(keypair);

  // Note: We need the IDL to fully initialize the client
  // For now, test PDA derivation which doesn't need IDL
  const programId = new PublicKey(PROGRAM_ID);

  // Test deriving a launch PDA
  const mockMint = Keypair.generate().publicKey;
  const [launchPda, launchBump] = PublicKey.findProgramAddressSync(
    [Buffer.from('launch'), mockMint.toBuffer(), keypair.publicKey.toBuffer()],
    programId
  );
  console.log(`Launch PDA: ${launchPda.toBase58()} (bump: ${launchBump})`);

  const [escrowPda, escrowBump] = PublicKey.findProgramAddressSync(
    [Buffer.from('escrow'), launchPda.toBuffer()],
    programId
  );
  console.log(`Escrow PDA: ${escrowPda.toBase58()} (bump: ${escrowBump})`);

  console.log('\n=== Test Complete ===');
  console.log('\nNext steps:');
  console.log('1. Install dependencies: cd sdk && npm install');
  console.log('2. Build SDK: npm run build');
  console.log('3. Create a launch using the client');
  console.log('4. Submit encrypted bids');
}

main().catch(console.error);
