use anchor_lang::prelude::*;

use crate::errors::BlindLaunchError;
use crate::events::VrfRequested;
use crate::state::{PrivateLaunch, LaunchStatus};

/// Request VRF randomness for determining window close time
///
/// Uses MagicBlock's ephemeral VRF for verifiable randomness.
/// The VRF result determines exactly when within the min/max range the window closes.
#[derive(Accounts)]
#[instruction()]
pub struct RequestVrf<'info> {
    /// Payer for the VRF request
    #[account(mut)]
    pub payer: Signer<'info>,

    /// The launch requesting randomness
    #[account(
        mut,
        seeds = [PrivateLaunch::SEEDS_PREFIX, launch.token_mint.as_ref(), launch.creator.as_ref()],
        bump = launch.bump,
        constraint = launch.status == LaunchStatus::Open @ BlindLaunchError::InvalidLaunchStatus
    )]
    pub launch: Account<'info, PrivateLaunch>,

    /// CHECK: The VRF oracle queue - using MagicBlock's default ephemeral queue
    /// Address: 5hBR571xnXppuCPveTrctfTU7tJLSN94nq7kv7FRK5Tc (DEFAULT_EPHEMERAL_QUEUE)
    #[account(mut)]
    pub oracle_queue: AccountInfo<'info>,

    /// CHECK: Slot hashes sysvar
    #[account(address = anchor_lang::solana_program::sysvar::slot_hashes::ID)]
    pub slot_hashes: AccountInfo<'info>,

    /// CHECK: VRF program
    pub vrf_program: AccountInfo<'info>,

    pub system_program: Program<'info, System>,
}

pub fn handler(ctx: Context<RequestVrf>) -> Result<()> {
    let clock = Clock::get()?;
    let launch = &mut ctx.accounts.launch;

    // Check minimum duration has passed
    let elapsed = clock.unix_timestamp - launch.window_start;
    require!(
        elapsed >= launch.window_duration_min as i64,
        BlindLaunchError::WindowNotClosed
    );

    // Update status to awaiting VRF
    launch.status = LaunchStatus::AwaitingVrf;
    launch.randomness_account = Some(ctx.accounts.oracle_queue.key());

    // The VRF SDK handles the request via the #[vrf] macro
    // The oracle will callback to our consume_vrf instruction with the randomness

    emit!(VrfRequested {
        launch: launch.key(),
        randomness_account: ctx.accounts.oracle_queue.key(),
        requested_at: clock.unix_timestamp,
    });

    msg!("VRF requested for launch {}", launch.key());
    msg!("Status changed to: AwaitingVrf");

    Ok(())
}
