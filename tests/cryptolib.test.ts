import { PublicKey } from "@solana/web3.js";
import { expect } from "chai";
import { MerkleTree } from "merkletreejs";
import {
    allocationsToMerkleTree,
    EMPTY_PAD,
    makeLeaf,
    nextPowerOf2Math,
    sha256,
    toOnChainProof,
} from "../scripts/cryptolib";

/**
 * Deterministic golden Merkle root vectors for the empty-pad convention.
 * Shared reference for TS (hastra-sol-vault) and Go (hastra-pulse) builders:
 *   - epoch = 1
 *   - user i (1-based) = PublicKey(Buffer.alloc(32, i))
 *   - amount i = i * 1000
 */
const GOLDEN_EPOCH = 1;
const GOLDEN_VECTORS: { count: number; expectedRoot: string }[] = [
    {
        count: 1,
        expectedRoot: "ffaa06d4439f0b9a1e245e5e33587878f2ec1dc68af1eea6738ee51e9ec5f72f",
    },
    {
        count: 2,
        expectedRoot: "03b89b0afba44b1d874ec1a24ad8543f7d7e9ee2328b40763ca161e2623a72e6",
    },
    {
        count: 3,
        expectedRoot: "0ad277e040156b654fbb007b3aef8831bbbc0e523b6f6f8d51eb74312869ddd2",
    },
    {
        count: 5,
        expectedRoot: "ff552436b80fdc86c441f8bcd59a77f8b5cdc44d5dacfc6df5cbccc19be4a6b6",
    },
];

const makeGoldenAllocations = (count: number) =>
    Array.from({ length: count }, (_, i) => ({
        account: new PublicKey(Buffer.alloc(32, i + 1)).toBase58(),
        amount: (i + 1) * 1000,
    }));

describe("scripts/cryptolib Merkle empty-pad convention", () => {
    it("defines EMPTY_PAD as a 0-byte buffer", () => {
        expect(EMPTY_PAD.length).to.equal(0);
    });

    for (const { count, expectedRoot } of GOLDEN_VECTORS) {
        it(`matches golden root for ${count} allocation(s)`, () => {
            const allocations = makeGoldenAllocations(count);
            const { tree } = allocationsToMerkleTree(
                JSON.stringify({ allocations }),
                GOLDEN_EPOCH,
            );
            expect(tree.getRoot().toString("hex")).to.equal(expectedRoot);
        });
    }

    it("differs from 32-zero-byte padding for non-power-of-two allocation counts", () => {
        const allocations = makeGoldenAllocations(3);
        const { tree } = allocationsToMerkleTree(
            JSON.stringify({ allocations }),
            GOLDEN_EPOCH,
        );

        const leaves = allocations
            .map((a) => makeLeaf(new PublicKey(a.account), a.amount, GOLDEN_EPOCH))
            .sort(Buffer.compare);
        while (leaves.length < nextPowerOf2Math(leaves.length)) {
            leaves.push(Buffer.alloc(32, 0));
        }
        const zero32Tree = new MerkleTree(leaves, sha256, { sortPairs: false });

        expect(tree.getRoot().toString("hex")).to.not.equal(
            zero32Tree.getRoot().toString("hex"),
        );
    });

    it("encodes empty-pad siblings as 32 zero bytes in toOnChainProof", () => {
        const allocations = makeGoldenAllocations(3);
        const { leaves, tree } = allocationsToMerkleTree(
            JSON.stringify({ allocations }),
            GOLDEN_EPOCH,
        );

        // Index 2 is the leaf paired with EMPTY_PAD at index 3.
        const padPairedLeaf = leaves[2];
        const treeProof = tree.getProof(padPairedLeaf);
        expect(treeProof[0].data.length).to.equal(0);

        const onChainProof = toOnChainProof(treeProof);
        expect(onChainProof).to.have.length(2);
        expect(onChainProof[0].sibling).to.deep.equal(new Array(32).fill(0));
        expect(onChainProof[0].isLeft).to.equal(false);
        expect(onChainProof[1].sibling).to.have.length(32);
    });
});
