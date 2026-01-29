use anchor_lang::prelude::*;

pub mod errors;
pub mod events;
pub mod instructions;
pub mod state;

use instructions::*;

declare_id!("GniUzPXTAMA2xVnX7peYaWPtZ3iawT8RhvjWmhBtzD54");

#[program]
pub mod blind_launch {
    use super::*;

    /// Initialize a new private token launch (Blind Launch model)
    pub fn create_launch(
        ctx: Context<CreateLaunch>,
        token_supply: u64,
        min_bid: u64,
        window_duration_min: u64,
        window_duration_max: u64,
    ) -> Result<()> {
        instructions::create_launch::handler(
            ctx,
            token_supply,
            min_bid,
            window_duration_min,
            window_duration_max,
        )
    }

    /// Submit an encrypted bid with stealth pubkey for unlinkable claims
    pub fn submit_bid(
        ctx: Context<SubmitBid>,
        encrypted_amount: [u8; 64],
        encrypted_max_price: [u8; 64],
        bid_commitment: [u8; 32],
        stealth_pubkey: [u8; 32],
    ) -> Result<()> {
        instructions::submit_bid::handler(ctx, encrypted_amount, encrypted_max_price, bid_commitment, stealth_pubkey)
    }

    /// Claim tokens or refund using stealth address (unlinkable from original bid)
    pub fn claim_allocation(
        ctx: Context<ClaimAllocation>,
        stealth_signature: [u8; 64],
    ) -> Result<()> {
        instructions::claim_allocation::handler(ctx, stealth_signature)
    }

    /// Close the auction window (called after VRF or manually for demo)
    pub fn close_window(ctx: Context<CloseWindow>) -> Result<()> {
        instructions::close_window::handler(ctx)
    }

    /// Set raise cap after seeing aggregate commitments (Blind Launch model)
    /// Creator sees only total committed, chooses how much to accept
    /// For hackathon: creator provides total_committed (simulating Inco query)
    pub fn set_raise_cap(
        ctx: Context<SetRaiseCap>,
        total_committed: u64,
        raise_cap: u64,
    ) -> Result<()> {
        instructions::set_raise_cap::handler(ctx, total_committed, raise_cap)
    }

    /// Set allocation for a specific bid (creator only, for hackathon demo)
    /// In production: Inco TEE would compute pro-rata allocations automatically
    pub fn set_bid_allocation(
        ctx: Context<SetBidAllocation>,
        bid_index: u64,
        token_allocation: u64,
        refund_amount: u64,
    ) -> Result<()> {
        instructions::set_bid_allocation::handler(ctx, bid_index, token_allocation, refund_amount)
    }

    /// Creator withdraws raised funds after resolution
    pub fn creator_withdraw(ctx: Context<CreatorWithdraw>) -> Result<()> {
        instructions::creator_withdraw::handler(ctx)
    }

    /// Cancel a launch (only if no bids yet)
    pub fn cancel_launch(ctx: Context<CancelLaunch>) -> Result<()> {
        instructions::cancel_launch::handler(ctx)
    }

    /// Request VRF randomness for window close timing
    pub fn request_vrf(ctx: Context<RequestVrf>) -> Result<()> {
        instructions::request_vrf::handler(ctx)
    }

    /// Consume VRF result to close the window (callback from MagicBlock VRF)
    pub fn consume_vrf(ctx: Context<ConsumeVrf>, randomness: [u8; 32]) -> Result<()> {
        instructions::consume_vrf::handler(ctx, randomness)
    }

    // Blind Launch model:
    // 1. Creator sees only aggregate (via Inco query)
    // 2. Creator sets raise_cap (how much to accept)
    // 3. Pro-rata allocation computed
    // 4. Users claim from stealth wallets
}
