use anchor_lang::prelude::*;

use crate::errors::BlindLaunchError;
use crate::events::CreatorWithdrawal;
use crate::state::{PrivateLaunch, LaunchStatus};

#[derive(Accounts)]
pub struct CreatorWithdraw<'info> {
    /// The creator withdrawing funds
    #[account(mut)]
    pub creator: Signer<'info>,

    /// The launch to withdraw from
    #[account(
        mut,
        seeds = [PrivateLaunch::SEEDS_PREFIX, launch.token_mint.as_ref(), launch.creator.as_ref()],
        bump = launch.bump,
        constraint = launch.status == LaunchStatus::Claimable @ BlindLaunchError::InvalidLaunchStatus,
        constraint = launch.creator == creator.key() @ BlindLaunchError::Unauthorized,
        constraint = !launch.creator_withdrawn @ BlindLaunchError::AlreadyWithdrawn
    )]
    pub launch: Account<'info, PrivateLaunch>,

    /// Escrow vault holding the raised funds
    /// CHECK: Validated by seeds
    #[account(
        mut,
        seeds = [b"escrow", launch.key().as_ref()],
        bump,
        constraint = escrow_vault.key() == launch.escrow_vault
    )]
    pub escrow_vault: SystemAccount<'info>,

    /// System program for transfer
    pub system_program: Program<'info, System>,
}

pub fn handler(ctx: Context<CreatorWithdraw>) -> Result<()> {
    let clock = Clock::get()?;
    let launch = &mut ctx.accounts.launch;

    // Get raise cap (amount creator chose to accept)
    let amount = launch.raise_cap.ok_or(BlindLaunchError::ResolutionMissing)?;

    // Check escrow has sufficient funds
    let escrow_balance = ctx.accounts.escrow_vault.lamports();
    require!(escrow_balance >= amount, BlindLaunchError::InsufficientFunds);

    // Transfer from escrow to creator using CPI with PDA signer
    let launch_key = launch.key();
    let escrow_seeds = &[
        b"escrow".as_ref(),
        launch_key.as_ref(),
        &[ctx.bumps.escrow_vault],
    ];
    let signer_seeds = &[&escrow_seeds[..]];

    // Transfer lamports from escrow to creator via System Program CPI
    anchor_lang::system_program::transfer(
        CpiContext::new_with_signer(
            ctx.accounts.system_program.to_account_info(),
            anchor_lang::system_program::Transfer {
                from: ctx.accounts.escrow_vault.to_account_info(),
                to: ctx.accounts.creator.to_account_info(),
            },
            signer_seeds,
        ),
        amount,
    )?;

    // Mark as withdrawn
    launch.creator_withdrawn = true;

    emit!(CreatorWithdrawal {
        launch: launch.key(),
        creator: ctx.accounts.creator.key(),
        amount,
        timestamp: clock.unix_timestamp,
    });

    msg!("Creator withdrew {} lamports from launch {}", amount, launch.key());

    Ok(())
}
