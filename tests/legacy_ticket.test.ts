import { Keypair, SystemProgram } from "@solana/web3.js";
import { expect } from "chai";
import {
    isValidLegacyTicketAccount,
    UNBONDING_TICKET_DISCRIMINATOR,
    UNBONDING_TICKET_LEN,
} from "../scripts/legacy_ticket";

describe("scripts/legacy_ticket isValidLegacyTicketAccount", () => {
    const programId = Keypair.generate().publicKey;
    const signer = Keypair.generate().publicKey;
    const otherUser = Keypair.generate().publicKey;

    function buildValidTicketData(owner = signer): Buffer {
        const data = Buffer.alloc(UNBONDING_TICKET_LEN);
        UNBONDING_TICKET_DISCRIMINATOR.copy(data, 0);
        owner.toBuffer().copy(data, 8);
        return data;
    }

    it("accepts a valid program-owned UnbondingTicket for the signer", () => {
        expect(
            isValidLegacyTicketAccount(
                { owner: programId, data: buildValidTicketData() },
                programId,
                signer
            )
        ).to.equal(true);
    });

    it("returns false when the account does not exist", () => {
        expect(isValidLegacyTicketAccount(null, programId, signer)).to.equal(false);
    });

    it("returns false for a system-owned zero-data dusted PDA", () => {
        expect(
            isValidLegacyTicketAccount(
                { owner: SystemProgram.programId, data: Buffer.alloc(0) },
                programId,
                signer
            )
        ).to.equal(false);
    });

    it("returns false when owned by another program even with valid ticket bytes", () => {
        expect(
            isValidLegacyTicketAccount(
                { owner: Keypair.generate().publicKey, data: buildValidTicketData() },
                programId,
                signer
            )
        ).to.equal(false);
    });

    it("returns false when data length does not match UnbondingTicket::LEN", () => {
        const shortData = buildValidTicketData().subarray(0, UNBONDING_TICKET_LEN - 1);
        const longData = Buffer.concat([buildValidTicketData(), Buffer.from([0])]);
        expect(
            isValidLegacyTicketAccount({ owner: programId, data: shortData }, programId, signer)
        ).to.equal(false);
        expect(
            isValidLegacyTicketAccount({ owner: programId, data: longData }, programId, signer)
        ).to.equal(false);
    });

    it("returns false when the discriminator does not match", () => {
        const badDisc = buildValidTicketData();
        badDisc[0] ^= 0xff;
        expect(
            isValidLegacyTicketAccount({ owner: programId, data: badDisc }, programId, signer)
        ).to.equal(false);
    });

    it("returns false when the recorded owner does not match the signer", () => {
        expect(
            isValidLegacyTicketAccount(
                { owner: programId, data: buildValidTicketData(otherUser) },
                programId,
                signer
            )
        ).to.equal(false);
    });
});
