use anchor_lang::prelude::*;

use crate::errors::BlindLaunchError;
use crate::events::LaunchCancelled;
use crate::state::{PrivateLaunch, LaunchStatus};

#[derive(Accounts)]
pub struct CancelLaunch<'info> {
    /// The creator cancelling the launch
    #[account(mut)]
    pub creator: Signer<'info>,

    /// The launch to cancel
    #[account(
        mut,
        seeds = [PrivateLaunch::SEEDS_PREFIX, launch.token_mint.as_ref(), launch.creator.as_ref()],
        bump = launch.bump,
        constraint = launch.status == LaunchStatus::Open @ BlindLaunchError::InvalidLaunchStatus,
        constraint = launch.creator == creator.key() @ BlindLaunchError::Unauthorized,
        // Can only cancel if no bids have been placed
        constraint = launch.bid_count == 0 @ BlindLaunchError::CannotCancelWithBids
    )]
    pub launch: Account<'info, PrivateLaunch>,
}

pub fn handler(ctx: Context<CancelLaunch>) -> Result<()> {
    let clock = Clock::get()?;
    let launch = &mut ctx.accounts.launch;

    launch.status = LaunchStatus::Cancelled;

    emit!(LaunchCancelled {
        launch: launch.key(),
        creator: ctx.accounts.creator.key(),
        timestamp: clock.unix_timestamp,
    });

    msg!("Launch {} cancelled by creator", launch.key());

    Ok(())
}
