use anchor_lang::prelude::*;

declare_id!("C9rRFPCMtGSQGCpQzdsKNL2AW1NTFkVanCPGU1yJ9Kgu");

#[program]
pub mod blind_launch {
    use super::*;

    pub fn initialize(ctx: Context<Initialize>) -> Result<()> {
        msg!("Greetings from: {:?}", ctx.program_id);
        Ok(())
    }
}

#[derive(Accounts)]
pub struct Initialize {}
