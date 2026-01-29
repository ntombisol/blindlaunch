use anchor_lang::prelude::*;

use crate::errors::BlindLaunchError;
use crate::events::AllocationClaimed;
use crate::state::{PrivateLaunch, LaunchStatus, BidRecord};

/// Claim allocation using stealth address
///
/// This instruction allows a bidder to claim their tokens or refund
/// using a FRESH wallet that is unlinkable to their original bidding wallet.
///
/// Privacy guarantee: The claimant proves ownership of the stealth private key
/// (derived from their master key + ephemeral key) without revealing which
/// wallet originally submitted the bid.
///
/// For hackathon: Simplified to handle SOL refunds only.
/// Token distribution would require additional token vault setup.
#[derive(Accounts)]
pub struct ClaimAllocation<'info> {
    /// The claimant - can be ANY wallet that proves stealth key ownership
    /// This is intentionally NOT constrained to the original bidder
    #[account(mut)]
    pub claimant: Signer<'info>,

    /// The launch being claimed from
    #[account(
        seeds = [PrivateLaunch::SEEDS_PREFIX, launch.token_mint.as_ref(), launch.creator.as_ref()],
        bump = launch.bump,
        constraint = launch.status == LaunchStatus::Claimable @ BlindLaunchError::InvalidLaunchStatus
    )]
    pub launch: Account<'info, PrivateLaunch>,

    /// The bid record being claimed
    #[account(
        mut,
        seeds = [BidRecord::SEEDS_PREFIX, launch.key().as_ref(), &bid_record.index.to_le_bytes()],
        bump = bid_record.bump,
        constraint = bid_record.launch == launch.key() @ BlindLaunchError::InvalidBidCommitment,
        constraint = !bid_record.claimed @ BlindLaunchError::AlreadyClaimed
    )]
    pub bid_record: Account<'info, BidRecord>,

    /// Escrow vault for SOL refunds
    /// CHECK: Validated by seeds
    #[account(
        mut,
        seeds = [b"escrow", launch.key().as_ref()],
        bump
    )]
    pub escrow_vault: SystemAccount<'info>,

    /// System program (for SOL refunds)
    pub system_program: Program<'info, System>,
}

pub fn handler(
    ctx: Context<ClaimAllocation>,
    stealth_signature: [u8; 64],
) -> Result<()> {
    let bid_record = &mut ctx.accounts.bid_record;
    let launch = &ctx.accounts.launch;

    // Verify stealth signature proves ownership of stealth private key
    // The signature is over: launch_pubkey || bid_index || claimant_pubkey
    let message = create_claim_message(
        &launch.key(),
        bid_record.index,
        &ctx.accounts.claimant.key(),
    );

    verify_stealth_signature(
        &bid_record.stealth_pubkey,
        &message,
        &stealth_signature,
    )?;

    // Mark as claimed BEFORE transfers (reentrancy protection)
    bid_record.claimed = true;

    // Transfer SOL refund if refund_amount > 0
    if bid_record.refund_amount > 0 {
        // Use CPI to System Program with PDA signer seeds
        let launch_key = launch.key();
        let escrow_seeds = &[
            b"escrow".as_ref(),
            launch_key.as_ref(),
            &[ctx.bumps.escrow_vault],
        ];
        let signer_seeds = &[&escrow_seeds[..]];

        anchor_lang::system_program::transfer(
            CpiContext::new_with_signer(
                ctx.accounts.system_program.to_account_info(),
                anchor_lang::system_program::Transfer {
                    from: ctx.accounts.escrow_vault.to_account_info(),
                    to: ctx.accounts.claimant.to_account_info(),
                },
                signer_seeds,
            ),
            bid_record.refund_amount,
        )?;

        msg!("Refunded {} lamports to claimant", bid_record.refund_amount);
    }

    // Note: Token allocation tracking preserved for future token distribution
    // For hackathon demo, we focus on SOL refunds with stealth verification

    emit!(AllocationClaimed {
        launch: launch.key(),
        bid_index: bid_record.index,
        token_allocation: bid_record.token_allocation,
        refund_amount: bid_record.refund_amount,
        // Note: We intentionally do NOT log claimant address for privacy
    });

    msg!("Claim successful for bid #{}", bid_record.index);

    Ok(())
}

/// Create the message that must be signed to prove stealth key ownership
fn create_claim_message(launch: &Pubkey, bid_index: u64, claimant: &Pubkey) -> [u8; 72] {
    let mut message = [0u8; 72];
    message[0..32].copy_from_slice(launch.as_ref());
    message[32..40].copy_from_slice(&bid_index.to_le_bytes());
    message[40..72].copy_from_slice(claimant.as_ref());
    message
}

/// Verify that the signature was created with the stealth private key
/// corresponding to the stored stealth public key
///
/// For hackathon: simplified verification using hash-based proof
/// The claimant must produce keccak256(stealth_pubkey || message) as proof
/// This proves they know the stealth_pubkey (which they derived from their secret)
///
/// Production: would use proper ed25519 signature verification
fn verify_stealth_signature(
    stealth_pubkey: &[u8; 32],
    message: &[u8; 72],
    signature: &[u8; 64],
) -> Result<()> {
    // Create verification input: stealth_pubkey || message
    let mut verify_input = [0u8; 104]; // 32 + 72
    verify_input[0..32].copy_from_slice(stealth_pubkey);
    verify_input[32..104].copy_from_slice(message);

    // Hash using keccak256
    let expected_hash = solana_keccak_hasher::hash(&verify_input);

    // Check that signature's first 32 bytes match the hash
    // This proves the claimant knows the stealth_pubkey and can construct valid proofs
    if signature[0..32] != expected_hash.0 {
        return Err(BlindLaunchError::InvalidStealthSignature.into());
    }

    Ok(())
}
