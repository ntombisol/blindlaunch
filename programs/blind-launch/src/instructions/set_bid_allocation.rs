use anchor_lang::prelude::*;

use crate::errors::BlindLaunchError;
use crate::state::{PrivateLaunch, LaunchStatus, BidRecord};

/// Set allocation for a specific bid (creator only, for hackathon demo)
///
/// In production: Inco TEE would compute pro-rata allocations automatically
/// Pro-rata formula: tokens = (bid_amount / total_accepted) * token_supply
///
/// For hackathon: creator manually sets each bid's allocation
#[derive(Accounts)]
#[instruction(bid_index: u64)]
pub struct SetBidAllocation<'info> {
    /// Creator of the launch (only they can set allocations)
    #[account(
        constraint = creator.key() == launch.creator @ BlindLaunchError::Unauthorized
    )]
    pub creator: Signer<'info>,

    /// The launch (must be in Claimable status)
    #[account(
        seeds = [PrivateLaunch::SEEDS_PREFIX, launch.token_mint.as_ref(), launch.creator.as_ref()],
        bump = launch.bump,
        constraint = launch.status == LaunchStatus::Claimable @ BlindLaunchError::InvalidLaunchStatus
    )]
    pub launch: Account<'info, PrivateLaunch>,

    /// The bid record to update
    #[account(
        mut,
        seeds = [BidRecord::SEEDS_PREFIX, launch.key().as_ref(), &bid_index.to_le_bytes()],
        bump = bid_record.bump,
        constraint = bid_record.launch == launch.key() @ BlindLaunchError::InvalidBidCommitment,
        constraint = !bid_record.claimed @ BlindLaunchError::AlreadyClaimed
    )]
    pub bid_record: Account<'info, BidRecord>,
}

pub fn handler(
    ctx: Context<SetBidAllocation>,
    _bid_index: u64,
    token_allocation: u64,
    refund_amount: u64,
) -> Result<()> {
    let bid_record = &mut ctx.accounts.bid_record;
    let launch = &ctx.accounts.launch;

    // Validate allocation doesn't exceed supply
    require!(
        token_allocation <= launch.token_supply,
        BlindLaunchError::InvalidBidCommitment
    );

    // Set the allocation (in production, computed by Inco as pro-rata)
    bid_record.token_allocation = token_allocation;
    bid_record.refund_amount = refund_amount;

    msg!(
        "Bid #{} allocation set: {} tokens, {} lamports refund",
        bid_record.index,
        token_allocation,
        refund_amount
    );

    Ok(())
}
