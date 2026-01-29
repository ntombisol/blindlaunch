use anchor_lang::prelude::*;

#[error_code]
pub enum BlindLaunchError {
    #[msg("Launch is not in the correct status for this operation")]
    InvalidLaunchStatus,

    #[msg("Auction window has not started yet")]
    WindowNotStarted,

    #[msg("Auction window has already closed")]
    WindowClosed,

    #[msg("Auction window has not closed yet")]
    WindowNotClosed,

    #[msg("Launch has already been resolved")]
    AlreadyResolved,

    #[msg("Cannot cancel launch with existing bids")]
    CannotCancelWithBids,

    #[msg("Unauthorized: not the launch creator")]
    Unauthorized,

    #[msg("Invalid floor price: must be greater than zero")]
    InvalidFloorPrice,

    #[msg("Invalid token supply: must be greater than zero")]
    InvalidTokenSupply,

    #[msg("Invalid window duration: min must be less than max")]
    InvalidWindowDuration,

    #[msg("Nullifier already used (double-spend attempt)")]
    NullifierAlreadyUsed,

    #[msg("Claim nullifier already used (double-claim attempt)")]
    ClaimNullifierAlreadyUsed,

    #[msg("Invalid bid commitment")]
    InvalidBidCommitment,

    #[msg("Resolution data missing")]
    ResolutionMissing,

    #[msg("Creator has already withdrawn")]
    AlreadyWithdrawn,

    #[msg("Insufficient funds in escrow")]
    InsufficientFunds,

    #[msg("Arithmetic overflow")]
    Overflow,

    #[msg("Invalid encrypted data format")]
    InvalidEncryptedData,

    #[msg("Invalid randomness account")]
    InvalidRandomnessAccount,

    #[msg("VRF not yet requested")]
    VrfNotRequested,

    #[msg("VRF result not yet available")]
    VrfNotRevealed,

    #[msg("MPC verification failed")]
    MpcVerificationFailed,

    #[msg("Clearing price below floor price")]
    ClearingPriceBelowFloor,

    #[msg("MPC computation not yet complete")]
    MpcNotComplete,

    #[msg("Arcium cluster not set")]
    ClusterNotSet,

    #[msg("Bid has already been claimed")]
    AlreadyClaimed,

    #[msg("Invalid stealth signature")]
    InvalidStealthSignature,

    #[msg("Invalid token mint")]
    InvalidTokenMint,

    #[msg("Raise cap cannot exceed total committed")]
    InvalidRaiseCap,
}
