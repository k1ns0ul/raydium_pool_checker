import { PublicKey } from '@solana/web3.js';

export interface PoolConfig {
    tokenMint: PublicKey;
    rpcEndpoint: string;
    delay: number;
}

export interface PoolMetrics {
    liquidity: number;
    price: number;
    marketCap: number;
}

export interface PoolState {
    liquidity: number;
    price: number;
    marketCap: number;
}

export interface ExtendedPoolAccount {
    pubkey: PublicKey;
    account: any;
    poolState: any;
}
