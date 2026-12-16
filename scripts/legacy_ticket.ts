import { AccountInfo, PublicKey } from "@solana/web3.js";

/** UnbondingTicket::LEN = 8-byte Anchor discriminator + 32-byte owner + 3 * 8-byte fields. */
export const UNBONDING_TICKET_LEN = 8 + 32 + 8 + 8 + 8;

/** First 8 bytes of sha256("account:UnbondingTicket"). */
export const UNBONDING_TICKET_DISCRIMINATOR = Buffer.from([
    213, 129, 239, 0, 7, 4, 215, 83,
]);

/**
 * Returns true only when `info` is an actual legacy `UnbondingTicket` owned by
 * `programId` for `signer`. System-owned or dusted PDAs return false so callers
 * pass the Anchor `None` sentinel (`programId`) instead of failing pre-handler
 * account validation.
 */
export function isValidLegacyTicketAccount(
    info: Pick<AccountInfo<Buffer>, "owner" | "data"> | null,
    programId: PublicKey,
    signer: PublicKey
): boolean {
    if (info === null) {
        return false;
    }
    if (!info.owner.equals(programId)) {
        return false;
    }
    if (info.data.length !== UNBONDING_TICKET_LEN) {
        return false;
    }
    if (!info.data.subarray(0, 8).equals(UNBONDING_TICKET_DISCRIMINATOR)) {
        return false;
    }
    return info.data.subarray(8, 40).equals(signer.toBuffer());
}
