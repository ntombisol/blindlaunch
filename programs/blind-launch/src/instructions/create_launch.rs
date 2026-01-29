use anchor_lang::prelude::*;
use anchor_spl::token::{Token, TokenAccount, Mint};

use crate::errors::BlindLaunchError;
use crate::events::LaunchCreated;
use crate::state::{PrivateLaunch, LaunchStatus, NullifierSet};

#[derive(Accounts)]
pub struct CreateLaunch<'info> {
    /// The creator initializing this launch
    #[account(mut)]
    pub creator: Signer<'info>,

    /// The token mint being sold
    pub token_mint: Account<'info, Mint>,

    /// The launch PDA account
    #[account(
        init,
        payer = creator,
        space = PrivateLaunch::SIZE,
        seeds = [PrivateLaunch::SEEDS_PREFIX, token_mint.key().as_ref(), creator.key().as_ref()],
        bump
    )]
    pub launch: Account<'info, PrivateLaunch>,

    /// Escrow vault to hold deposited SOL from bids
    /// This is a native SOL account (not a token account)
    /// CHECK: This is a PDA that will hold SOL, validated by seeds
    #[account(
        mut,
        seeds = [b"escrow", launch.key().as_ref()],
        bump
    )]
    pub escrow_vault: SystemAccount<'info>,

    /// Nullifier set for tracking used deposit nullifiers
    #[account(
        init,
        payer = creator,
        space = NullifierSet::INITIAL_SIZE,
        seeds = [NullifierSet::SEEDS_PREFIX, launch.key().as_ref()],
        bump
    )]
    pub nullifier_set: Account<'info, NullifierSet>,

    /// System program for account creation
    pub system_program: Program<'info, System>,

    /// Token program (for future token operations)
    pub token_program: Program<'info, Token>,

    /// Rent sysvar
    pub rent: Sysvar<'info, Rent>,
}

pub fn handler(
    ctx: Context<CreateLaunch>,
    token_supply: u64,
    min_bid: u64,
    window_duration_min: u64,
    window_duration_max: u64,
) -> Result<()> {
    // Validate inputs
    require!(token_supply > 0, BlindLaunchError::InvalidTokenSupply);
    require!(
        window_duration_min <= window_duration_max,
        BlindLaunchError::InvalidWindowDuration
    );

    let clock = Clock::get()?;
    let launch = &mut ctx.accounts.launch;

    // Initialize launch state
    launch.version = 1;
    launch.creator = ctx.accounts.creator.key();
    launch.token_mint = ctx.accounts.token_mint.key();
    launch.token_supply = token_supply;
    launch.min_bid = min_bid;
    launch.window_start = clock.unix_timestamp;
    launch.window_duration_min = window_duration_min;
    launch.window_duration_max = window_duration_max;
    launch.window_end = None;
    launch.status = LaunchStatus::Open;
    launch.bid_count = 0;
    launch.total_committed = 0;
    launch.raise_cap = None;
    launch.token_price = None;
    launch.escrow_vault = ctx.accounts.escrow_vault.key();
    launch.creator_withdrawn = false;
    launch.randomness_account = None;
    launch.vrf_result = None;
    launch.bump = ctx.bumps.launch;

    // Initialize nullifier set
    let nullifier_set = &mut ctx.accounts.nullifier_set;
    nullifier_set.launch = launch.key();
    nullifier_set.nullifiers = Vec::new();
    nullifier_set.count = 0;
    nullifier_set.bump = ctx.bumps.nullifier_set;

    // Emit event
    emit!(LaunchCreated {
        launch: launch.key(),
        creator: launch.creator,
        token_mint: launch.token_mint,
        token_supply: launch.token_supply,
        min_bid: launch.min_bid,
        window_start: launch.window_start,
        window_duration_min: launch.window_duration_min,
        window_duration_max: launch.window_duration_max,
    });

    msg!("Launch created: {}", launch.key());
    msg!("Token supply: {}, Min bid: {} lamports", token_supply, min_bid);

    Ok(())
}
