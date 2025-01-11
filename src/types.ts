import { PublicKey } from '@solana/web3.js';
import { BN } from '@project-serum/anchor';

export interface PoolConfig {
    tokenMint: PublicKey;
    rpcEndpoint: string;
    delay: number;
}

export interface PoolState {
    liquidity: number;
    price: number;
    marketCap: number;
}

export interface SerializedPoolData {
    tokenVaultA: PublicKey;
    tokenVaultB: PublicKey;
    tokenAmountA: BN;
    tokenAmountB: BN;
}

export interface ExtendedPoolAccount {
    pubkey: PublicKey;
    account: any;
    poolState: any;
}