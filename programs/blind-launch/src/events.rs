use anchor_lang::prelude::*;

/// Emitted when a new launch is created
#[event]
pub struct LaunchCreated {
    pub launch: Pubkey,
    pub creator: Pubkey,
    pub token_mint: Pubkey,
    pub token_supply: u64,
    pub min_bid: u64,
    pub window_start: i64,
    pub window_duration_min: u64,
    pub window_duration_max: u64,
}

/// Emitted when a bid is submitted
/// NOTE: No amount or bidder info to preserve privacy
#[event]
pub struct BidSubmitted {
    pub launch: Pubkey,
    pub bid_index: u64,
    pub commitment: [u8; 32],
    pub timestamp: i64,
}

/// Emitted when auction window closes
#[event]
pub struct WindowClosed {
    pub launch: Pubkey,
    pub window_end: i64,
    pub total_bids: u64,
}

/// Emitted when creator withdraws funds
#[event]
pub struct CreatorWithdrawal {
    pub launch: Pubkey,
    pub creator: Pubkey,
    pub amount: u64,
    pub timestamp: i64,
}

/// Emitted when launch is cancelled
#[event]
pub struct LaunchCancelled {
    pub launch: Pubkey,
    pub creator: Pubkey,
    pub timestamp: i64,
}

/// Emitted when VRF randomness is requested
#[event]
pub struct VrfRequested {
    pub launch: Pubkey,
    pub randomness_account: Pubkey,
    pub requested_at: i64,
}

/// Emitted when VRF result is consumed
#[event]
pub struct VrfConsumed {
    pub launch: Pubkey,
    pub vrf_result: [u8; 32],
    pub window_offset: u64,
    pub consumed_at: i64,
}

/// Emitted when raise cap is set (Blind Launch model)
#[event]
pub struct RaiseCapSet {
    pub launch: Pubkey,
    pub total_committed: u64,
    pub raise_cap: u64,
    pub token_price: u64,
    pub bid_count: u64,
}

/// Emitted when allocation is claimed
/// NOTE: Claimant address intentionally NOT included for privacy
#[event]
pub struct AllocationClaimed {
    pub launch: Pubkey,
    pub bid_index: u64,
    pub token_allocation: u64,
    pub refund_amount: u64,
}
