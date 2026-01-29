use anchor_lang::prelude::*;

/// Main account storing all launch state
///
/// Implements a "Blind Launch" model:
/// 1. Creator sets token supply and window duration
/// 2. Users submit encrypted bids (amounts hidden)
/// 3. Creator sees only aggregate total after window closes
/// 4. Creator sets raise cap (how much to accept)
/// 5. Pro-rata allocation computed, excess refunded
/// 6. Users claim from stealth wallets (unlinkable)
#[account]
pub struct PrivateLaunch {
    /// Version for future upgrades
    pub version: u8,

    /// Launch creator's pubkey
    pub creator: Pubkey,

    /// Token mint being sold
    pub token_mint: Pubkey,

    /// Total token supply for sale (in smallest units)
    pub token_supply: u64,

    /// Minimum bid amount in lamports (optional, 0 = no minimum)
    pub min_bid: u64,

    /// Auction window start timestamp
    pub window_start: i64,

    /// Minimum window duration in seconds
    pub window_duration_min: u64,

    /// Maximum window duration in seconds
    pub window_duration_max: u64,

    /// Actual window end (set by VRF callback, or manually for demo)
    pub window_end: Option<i64>,

    /// Current launch status
    pub status: LaunchStatus,

    /// Number of bids submitted
    pub bid_count: u64,

    /// Total committed amount (aggregate, revealed by Inco after window closes)
    /// This is the sum of all bid amounts - creator sees only this, not individual bids
    pub total_committed: u64,

    /// Raise cap set by creator (how much to accept)
    /// If total_committed > raise_cap, excess is refunded pro-rata
    pub raise_cap: Option<u64>,

    /// Final token price (computed as raise_cap / token_supply)
    pub token_price: Option<u64>,

    /// Escrow vault for holding deposited SOL
    pub escrow_vault: Pubkey,

    /// Whether creator has withdrawn raised funds
    pub creator_withdrawn: bool,

    /// Switchboard randomness account (for VRF)
    pub randomness_account: Option<Pubkey>,

    /// VRF result value (used to determine exact close time)
    pub vrf_result: Option<[u8; 32]>,

    /// PDA bump seed
    pub bump: u8,
}

impl PrivateLaunch {
    /// Size of the account in bytes
    pub const SIZE: usize = 8 +  // discriminator
        1 +                       // version
        32 +                      // creator
        32 +                      // token_mint
        8 +                       // token_supply
        8 +                       // min_bid
        8 +                       // window_start
        8 +                       // window_duration_min
        8 +                       // window_duration_max
        1 + 8 +                   // window_end (Option<i64>)
        1 +                       // status
        8 +                       // bid_count
        8 +                       // total_committed
        1 + 8 +                   // raise_cap (Option<u64>)
        1 + 8 +                   // token_price (Option<u64>)
        32 +                      // escrow_vault
        1 +                       // creator_withdrawn
        1 + 32 +                  // randomness_account (Option<Pubkey>)
        1 + 32 +                  // vrf_result (Option<[u8; 32]>)
        1 +                       // bump
        64;                       // padding for future use

    /// Seeds for PDA derivation
    pub const SEEDS_PREFIX: &'static [u8] = b"launch";
}

/// Current status of the launch
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Debug)]
pub enum LaunchStatus {
    /// Launch is open for bids
    Open,
    /// Waiting for VRF to determine window end
    AwaitingVrf,
    /// Window closed, waiting for creator to set raise cap
    AwaitingCap,
    /// Raise cap set, allocations computed, claims available
    Claimable,
    /// Launch was cancelled
    Cancelled,
}

impl Default for LaunchStatus {
    fn default() -> Self {
        LaunchStatus::Open
    }
}

/// Individual encrypted bid stored off-chain (reference structure)
/// The actual encrypted data is stored via Inco Lightning
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Debug)]
pub struct EncryptedBid {
    /// Hash of the bid for commitment (Poseidon hash of encrypted values)
    pub commitment: [u8; 32],

    /// Encrypted bid amount (FHE ciphertext from Inco)
    pub encrypted_amount: [u8; 64],

    /// Encrypted max price bidder is willing to pay (FHE ciphertext)
    pub encrypted_max_price: [u8; 64],

    /// Stealth public key for result encryption
    pub stealth_pubkey: [u8; 32],

    /// Ephemeral public key for stealth derivation
    pub ephemeral_pubkey: [u8; 32],

    /// Timestamp of bid submission
    pub submitted_at: i64,
}

impl EncryptedBid {
    pub const SIZE: usize = 32 + 64 + 64 + 32 + 32 + 8;
}

/// Nullifier set for preventing double-spending of deposits
#[account]
pub struct NullifierSet {
    /// Associated launch
    pub launch: Pubkey,

    /// Simple vector of nullifiers (for hackathon - production would use Bloom filter + Merkle)
    /// Each nullifier is 32 bytes
    pub nullifiers: Vec<[u8; 32]>,

    /// Number of nullifiers
    pub count: u64,

    /// PDA bump
    pub bump: u8,
}

impl NullifierSet {
    /// Initial size - can grow dynamically
    pub const INITIAL_SIZE: usize = 8 + 32 + 4 + 8 + 1 + 256; // Space for ~8 nullifiers initially

    pub const SEEDS_PREFIX: &'static [u8] = b"nullifiers";

    /// Check if a nullifier exists
    pub fn contains(&self, nullifier: &[u8; 32]) -> bool {
        self.nullifiers.iter().any(|n| n == nullifier)
    }

    /// Insert a nullifier
    pub fn insert(&mut self, nullifier: [u8; 32]) {
        self.nullifiers.push(nullifier);
        self.count += 1;
    }
}

/// Bid record stored on-chain (minimal data to save space)
#[account]
pub struct BidRecord {
    /// Associated launch
    pub launch: Pubkey,

    /// Bid commitment hash
    pub commitment: [u8; 32],

    /// Stealth public key for unlinkable claims
    /// Claimant must prove ownership of corresponding private key
    pub stealth_pubkey: [u8; 32],

    /// Index of this bid
    pub index: u64,

    /// Timestamp
    pub submitted_at: i64,

    /// Whether this bid has been claimed
    pub claimed: bool,

    /// Allocation result (set during resolution, 0 if refunded)
    pub token_allocation: u64,

    /// Refund amount (set during resolution, 0 if filled)
    pub refund_amount: u64,

    /// PDA bump
    pub bump: u8,
}

impl BidRecord {
    pub const SIZE: usize = 8 +  // discriminator
        32 +                      // launch
        32 +                      // commitment
        32 +                      // stealth_pubkey
        8 +                       // index
        8 +                       // submitted_at
        1 +                       // claimed
        8 +                       // token_allocation
        8 +                       // refund_amount
        1;                        // bump
    pub const SEEDS_PREFIX: &'static [u8] = b"bid";
}
