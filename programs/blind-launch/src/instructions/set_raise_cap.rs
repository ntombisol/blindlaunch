use anchor_lang::prelude::*;

use crate::errors::BlindLaunchError;
use crate::events::RaiseCapSet;
use crate::state::{PrivateLaunch, LaunchStatus};

/// Set the raise cap after seeing aggregate commitments
///
/// This is the "Blind Launch" mechanism:
/// 1. Creator sees only aggregate total (not individual bids)
/// 2. Creator decides how much to accept (raise_cap)
/// 3. Token price = raise_cap / token_supply
/// 4. If total_committed > raise_cap, excess is refunded pro-rata
///
/// For hackathon: creator also provides total_committed (simulating Inco query)
/// In production: total_committed would come from Inco TEE aggregate query
#[derive(Accounts)]
pub struct SetRaiseCap<'info> {
    /// Creator of the launch (only they can set raise cap)
    #[account(
        constraint = creator.key() == launch.creator @ BlindLaunchError::Unauthorized
    )]
    pub creator: Signer<'info>,

    /// The launch to set raise cap for
    #[account(
        mut,
        seeds = [PrivateLaunch::SEEDS_PREFIX, launch.token_mint.as_ref(), launch.creator.as_ref()],
        bump = launch.bump,
        constraint = launch.status == LaunchStatus::AwaitingCap @ BlindLaunchError::InvalidLaunchStatus
    )]
    pub launch: Account<'info, PrivateLaunch>,
}

pub fn handler(
    ctx: Context<SetRaiseCap>,
    total_committed: u64,
    raise_cap: u64,
) -> Result<()> {
    let launch = &mut ctx.accounts.launch;

    // Validate raise cap doesn't exceed total committed
    require!(
        raise_cap <= total_committed,
        BlindLaunchError::InvalidRaiseCap
    );

    // Store aggregate (in production, this comes from Inco)
    launch.total_committed = total_committed;
    launch.raise_cap = Some(raise_cap);

    // Calculate token price: raise_cap / token_supply
    // Price in lamports per token
    let token_price = raise_cap
        .checked_div(launch.token_supply)
        .ok_or(BlindLaunchError::Overflow)?;
    launch.token_price = Some(token_price);

    // Update status to claimable
    launch.status = LaunchStatus::Claimable;

    emit!(RaiseCapSet {
        launch: launch.key(),
        total_committed,
        raise_cap,
        token_price,
        bid_count: launch.bid_count,
    });

    msg!("=== Raise Cap Set ===");
    msg!("Total committed: {} lamports", total_committed);
    msg!("Raise cap: {} lamports", raise_cap);
    msg!("Token price: {} lamports/token", token_price);
    msg!("Bids: {}", launch.bid_count);
    msg!("Status: Claimable");

    Ok(())
}
