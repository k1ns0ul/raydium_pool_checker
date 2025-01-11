import { Schema, serialize, deserialize } from 'borsh';
import { SerializedPoolData } from '../types';
import { PublicKey } from '@solana/web3.js';
import { BN } from '@project-serum/anchor';

export class PoolSchema {
    tokenVaultA: PublicKey;
    tokenVaultB: PublicKey;
    tokenAmountA: BN;
    tokenAmountB: BN;

    constructor(properties: SerializedPoolData) {
        this.tokenVaultA = properties.tokenVaultA;
        this.tokenVaultB = properties.tokenVaultB;
        this.tokenAmountA = properties.tokenAmountA;
        this.tokenAmountB = properties.tokenAmountB;
    }

    static schema: Schema = new Map([
        [
            PoolSchema,
            {
                kind: 'struct',
                fields: [
                    ['tokenVaultA', 'PublicKey'],
                    ['tokenVaultB', 'PublicKey'],
                    ['tokenAmountA', 'u64'],
                    ['tokenAmountB', 'u64'],
                ],
            },
        ],
    ]);

    static serialize(data: SerializedPoolData): Buffer {
        return Buffer.from(serialize(PoolSchema.schema, new PoolSchema(data)));
    }

    static deserialize(data: Buffer): SerializedPoolData {
        return deserialize(PoolSchema.schema, PoolSchema, data) as SerializedPoolData;
    }
}