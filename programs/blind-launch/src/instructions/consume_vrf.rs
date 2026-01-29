use anchor_lang::prelude::*;

use crate::errors::BlindLaunchError;
use crate::events::WindowClosed;
use crate::state::{PrivateLaunch, LaunchStatus};

/// Consume VRF result to close the auction window
///
/// This is the callback instruction invoked by MagicBlock VRF.
/// The VRF program identity must be a signer (verified by MagicBlock SDK).
/// The random value determines the exact close time within min/max range.
#[derive(Accounts)]
pub struct ConsumeVrf<'info> {
    /// VRF program identity - must be signer (verified by MagicBlock)
    pub vrf_identity: Signer<'info>,

    /// The launch to close
    #[account(
        mut,
        constraint = launch.status == LaunchStatus::AwaitingVrf @ BlindLaunchError::InvalidLaunchStatus
    )]
    pub launch: Account<'info, PrivateLaunch>,
}

/// Handler receives randomness directly from MagicBlock VRF callback
pub fn handler(ctx: Context<ConsumeVrf>, randomness: [u8; 32]) -> Result<()> {
    let clock = Clock::get()?;
    let launch = &mut ctx.accounts.launch;

    // Store VRF result
    launch.vrf_result = Some(randomness);

    // Use VRF to determine exact close time within min/max range
    // Convert first 8 bytes to u64 for calculation
    let random_u64 = u64::from_le_bytes(randomness[..8].try_into().unwrap());
    let range = launch.window_duration_max - launch.window_duration_min;
    let offset = if range > 0 {
        random_u64 % range
    } else {
        0
    };

    let window_end = launch.window_start + launch.window_duration_min as i64 + offset as i64;

    // If calculated end is in the past, use current time
    let actual_end = if window_end < clock.unix_timestamp {
        clock.unix_timestamp
    } else {
        window_end
    };

    launch.window_end = Some(actual_end);
    launch.status = LaunchStatus::AwaitingCap;

    emit!(WindowClosed {
        launch: launch.key(),
        window_end: actual_end,
        total_bids: launch.bid_count,
    });

    msg!("VRF consumed for launch {}", launch.key());
    msg!("Randomness: {:?}", &randomness[..8]);
    msg!("Random offset: {} seconds", offset);
    msg!("Window closed at: {}", actual_end);
    msg!("Total bids: {}", launch.bid_count);
    msg!("Creator can now query aggregate and set raise cap");

    Ok(())
}
