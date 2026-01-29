use anchor_lang::prelude::*;
use anchor_lang::system_program;

use crate::errors::BlindLaunchError;
use crate::events::BidSubmitted;
use crate::state::{PrivateLaunch, LaunchStatus, NullifierSet, BidRecord};

#[derive(Accounts)]
#[instruction(encrypted_amount: [u8; 64], encrypted_max_price: [u8; 64], bid_commitment: [u8; 32], stealth_pubkey: [u8; 32])]
pub struct SubmitBid<'info> {
    /// The bidder submitting this bid
    #[account(mut)]
    pub bidder: Signer<'info>,

    /// The launch being bid on
    #[account(
        mut,
        seeds = [PrivateLaunch::SEEDS_PREFIX, launch.token_mint.as_ref(), launch.creator.as_ref()],
        bump = launch.bump,
        constraint = launch.status == LaunchStatus::Open @ BlindLaunchError::InvalidLaunchStatus
    )]
    pub launch: Account<'info, PrivateLaunch>,

    /// Escrow vault to receive the bid deposit
    /// CHECK: Validated by seeds and launch.escrow_vault
    #[account(
        mut,
        seeds = [b"escrow", launch.key().as_ref()],
        bump,
        constraint = escrow_vault.key() == launch.escrow_vault @ BlindLaunchError::InvalidLaunchStatus
    )]
    pub escrow_vault: SystemAccount<'info>,

    /// Nullifier set for this launch
    #[account(
        mut,
        seeds = [NullifierSet::SEEDS_PREFIX, launch.key().as_ref()],
        bump = nullifier_set.bump,
        constraint = nullifier_set.launch == launch.key()
    )]
    pub nullifier_set: Account<'info, NullifierSet>,

    /// Bid record PDA (tracks individual bid metadata)
    #[account(
        init,
        payer = bidder,
        space = BidRecord::SIZE,
        seeds = [BidRecord::SEEDS_PREFIX, launch.key().as_ref(), &launch.bid_count.to_le_bytes()],
        bump
    )]
    pub bid_record: Account<'info, BidRecord>,

    /// System program
    pub system_program: Program<'info, System>,
}

pub fn handler(
    ctx: Context<SubmitBid>,
    encrypted_amount: [u8; 64],
    encrypted_max_price: [u8; 64],
    bid_commitment: [u8; 32],
    stealth_pubkey: [u8; 32],
) -> Result<()> {
    let clock = Clock::get()?;
    let launch = &mut ctx.accounts.launch;

    // Check if window is still open
    if let Some(window_end) = launch.window_end {
        require!(
            clock.unix_timestamp < window_end,
            BlindLaunchError::WindowClosed
        );
    }

    // For hackathon: We're accepting encrypted bids without full nullifier validation
    // In production, we would:
    // 1. Verify ZK proof that encrypted_amount matches a valid deposit
    // 2. Check nullifier hasn't been used
    // 3. Verify encrypted_max_price >= floor_price (via ZK proof)

    // For now, we just store the encrypted data and commitment
    // The actual SOL deposit would come from Anoncoin shielded pool in production

    // TODO: In production, add nullifier check here
    // let nullifier = derive_nullifier_from_bid(&encrypted_amount);
    // require!(
    //     !ctx.accounts.nullifier_set.contains(&nullifier),
    //     BlindLaunchError::NullifierAlreadyUsed
    // );
    // ctx.accounts.nullifier_set.insert(nullifier);

    // Update launch state
    let bid_index = launch.bid_count;
    launch.bid_count = launch.bid_count.checked_add(1).ok_or(BlindLaunchError::Overflow)?;

    // In production with Inco: aggregate encrypted amounts via TEE
    // launch.encrypted_total_amount = fhe_add(launch.encrypted_total_amount, encrypted_amount);
    // For hackathon: we'll handle this off-chain or via Inco CPI

    // Store the encrypted data reference (actual storage via Inco)
    // For hackathon demo: we store the commitment on-chain, encrypted data goes to Inco

    // Initialize bid record
    let bid_record = &mut ctx.accounts.bid_record;
    bid_record.launch = launch.key();
    bid_record.commitment = bid_commitment;
    bid_record.stealth_pubkey = stealth_pubkey;
    bid_record.index = bid_index;
    bid_record.submitted_at = clock.unix_timestamp;
    bid_record.claimed = false;
    bid_record.token_allocation = 0;
    bid_record.refund_amount = 0;
    bid_record.bump = ctx.bumps.bid_record;

    // Emit event (no identifying info!)
    emit!(BidSubmitted {
        launch: launch.key(),
        bid_index,
        commitment: bid_commitment,
        timestamp: clock.unix_timestamp,
    });

    msg!("Bid #{} submitted to launch {}", bid_index, launch.key());
    msg!("Commitment: {:?}", &bid_commitment[..8]); // Only log first 8 bytes

    Ok(())
}
