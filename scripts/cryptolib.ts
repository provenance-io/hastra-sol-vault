import * as anchor from "@coral-xyz/anchor";
import {createHash} from "crypto";
import {PublicKey} from "@solana/web3.js";
import {MerkleTree} from "merkletreejs";


export const MINT_IDL = require("../target/idl/vault_mint.json");
export const STAKE_IDL = require("../target/idl/vault_stake.json");
/**
 * Empty (0-byte) Merkle padding leaf. Pairing a leaf with `EMPTY_PAD` hashes
 * `sha256(leaf)` rather than `sha256(leaf || [0u8; 32])`, matching the on-chain
 * `claim_rewards` verifier's all-zero 32-byte sibling sentinel.
 */
export const EMPTY_PAD = Buffer.alloc(0);
export const sha256 = (x: Buffer) => createHash("sha256").update(x).digest();

/**
 * Builds a rewards Merkle leaf: sha256(user || amount_le || epoch_index_le).
 */
export const makeLeaf = (
    user: PublicKey,
    amount: anchor.BN | number,
    epoch: number,
): Buffer => {
    const amountBytes = (anchor.BN.isBN(amount) ? amount : new anchor.BN(amount)).toArrayLike(Buffer, "le", 8);
    const epochBytes = new anchor.BN(epoch).toArrayLike(Buffer, "le", 8);
    return sha256(Buffer.concat([user.toBuffer(), amountBytes, epochBytes]));
}

export const nextPowerOf2Math = (n: number): number => {
    if (n <= 0) {
        return 1; // Or handle as an error
    }
    const power = Math.ceil(Math.log2(n));
    return Math.pow(2, power);
}

export const padToPowerOfTwo = (leaves: Buffer<ArrayBufferLike>[])=> {
    //Sort the leaves to ensure consistent tree structure and padding at the end
    leaves.sort(Buffer.compare);
    const n = nextPowerOf2Math(leaves.length);
    const padded = leaves.slice();
    while (padded.length < n) {
        padded.push(EMPTY_PAD);
    }
    return padded;
}

/**
 * Converts a `merkletreejs` proof into on-chain `ProofNode` entries.
 * Empty-pad siblings (`EMPTY_PAD`, 0 bytes) are encoded as 32 zero bytes,
 * which `claim_rewards` treats as the empty-pad sentinel (`sha256(node)`).
 */
export const toOnChainProof = (
    treeProof: { position: "left" | "right"; data: Buffer }[],
): { sibling: number[]; isLeft: boolean }[] =>
    treeProof.map((p) => ({
        sibling: p.data.length === 0 ? new Array(32).fill(0) : Array.from(p.data),
        isLeft: p.position === "left",
    }));


export const allocationsToMerkleTree = (
    allocationString: string,
    epochIndex: number,
) => {
    const allocations: {user: PublicKey, amount: anchor.BN}[] = (JSON.parse(allocationString).allocations as {account: string, amount: number}[]).map((a: {account: string, amount: number}) => {
        return {user: new PublicKey(a.account), amount: new anchor.BN(a.amount)};
    });

    console.log("Epoch:", epochIndex.toString());
    console.log("Allocations:", allocations.map(a => ({user: a.user.toBase58(), amount: a.amount.toString()})));

    const leaves = padToPowerOfTwo(allocations.map(a => makeLeaf(a.user, a.amount, epochIndex)));

    console.log(`\nLeaves (${leaves.length}):`);
    leaves.forEach((leaf, i) => {
        console.log(`${i}: ${leaf.toString("hex")}`);
    });

    const tree = new MerkleTree(leaves, sha256, {
        sortPairs: false,
    });

    console.log(`\nTree:`);
    console.log(`Depth: ${tree.getDepth()}`);
    console.log(`Root: ${tree.getRoot().toString("hex")}`);
    console.log(tree.toString());

    return {allocations, leaves, tree};
}
