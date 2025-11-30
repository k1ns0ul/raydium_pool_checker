import { LIQUIDITY_STATE_LAYOUT_V4 } from '@raydium-io/raydium-sdk';
import { PublicKey } from '@solana/web3.js';
import { BN } from '@project-serum/anchor';

export { LIQUIDITY_STATE_LAYOUT_V4 };

export class PoolSerializer {
    static serialize(data: {
        tokenVaultA: PublicKey;
        tokenVaultB: PublicKey;
        tokenAmountA: BN;
        tokenAmountB: BN;
        decimals: number;
        solPrice: number;
    }): Uint8Array {
        const buffer = Buffer.alloc(89);
        let offset = 0;

        data.tokenVaultA.toBuffer().copy(buffer, offset); 
        offset += 32;
        data.tokenVaultB.toBuffer().copy(buffer, offset); 
        offset += 32;
        data.tokenAmountA.toArrayLike(Buffer, 'le', 8).copy(buffer, offset); 
        offset += 8;
        data.tokenAmountB.toArrayLike(Buffer, 'le', 8).copy(buffer, offset); 
        offset += 8;
        buffer.writeUInt8(data.decimals, offset); 
        offset += 1;
        buffer.writeDoubleLE(data.solPrice, offset); 
        offset += 8;

        return buffer;
    }

    static deserialize(buffer: Uint8Array): {
        tokenVaultA: PublicKey;
        tokenVaultB: PublicKey;
        tokenAmountA: BN;
        tokenAmountB: BN;
        decimals: number;
        solPrice: number;
    } {
        const buf = Buffer.from(buffer);
        let offset = 0;

        const vaultA = new PublicKey(buf.slice(offset, offset + 32));
        offset += 32;
        const vaultB = new PublicKey(buf.slice(offset, offset + 32)); 
        offset += 32;
        const amountA = new BN(buf.slice(offset, offset + 8), 'le'); 
        offset += 8;
        const amountB = new BN(buf.slice(offset, offset + 8), 'le'); 
        offset += 8;
        const decimals = buf.readUInt8(offset); offset += 1;
        const solPrice = buf.readDoubleLE(offset); offset += 8;

        return {
            tokenVaultA: vaultA,
            tokenVaultB: vaultB,
            tokenAmountA: amountA,
            tokenAmountB: amountB,
            decimals: decimals,
            solPrice: solPrice
        };
    }
}
