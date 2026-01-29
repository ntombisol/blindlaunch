use anchor_lang::prelude::*;

use crate::errors::BlindLaunchError;
use crate::events::WindowClosed;
use crate::state::{PrivateLaunch, LaunchStatus};

#[derive(Accounts)]
pub struct CloseWindow<'info> {
    /// Anyone can close the window after minimum duration
    /// In production, this would be triggered by VRF callback
    pub closer: Signer<'info>,

    /// The launch to close
    #[account(
        mut,
        seeds = [PrivateLaunch::SEEDS_PREFIX, launch.token_mint.as_ref(), launch.creator.as_ref()],
        bump = launch.bump,
        constraint = launch.status == LaunchStatus::Open @ BlindLaunchError::InvalidLaunchStatus
    )]
    pub launch: Account<'info, PrivateLaunch>,
}

pub fn handler(ctx: Context<CloseWindow>) -> Result<()> {
    let clock = Clock::get()?;
    let launch = &mut ctx.accounts.launch;

    // Check minimum duration has passed
    let elapsed = clock.unix_timestamp - launch.window_start;
    require!(
        elapsed >= launch.window_duration_min as i64,
        BlindLaunchError::WindowNotClosed
    );

    // For hackathon: simple close at current time
    // In production: VRF would determine exact close time within min/max range
    launch.window_end = Some(clock.unix_timestamp);
    launch.status = LaunchStatus::AwaitingCap;

    emit!(WindowClosed {
        launch: launch.key(),
        window_end: clock.unix_timestamp,
        total_bids: launch.bid_count,
    });

    msg!("Window closed for launch {}", launch.key());
    msg!("Total bids: {}", launch.bid_count);
    msg!("Creator can now query aggregate and set raise cap");

    Ok(())
}
