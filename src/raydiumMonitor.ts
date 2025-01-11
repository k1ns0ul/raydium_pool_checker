import { Connection, PublicKey } from '@solana/web3.js';
import { PoolConfig, PoolState, ExtendedPoolAccount } from './types';
import {
    LIQUIDITY_STATE_LAYOUT_V4
} from '@raydium-io/raydium-sdk';

import { SOL_MINT, RAYDIUM_PROGRAM_ID } from './utils/constants'

export class RaydiumPoolMonitor {
    private tokenMint: PublicKey;
    private connection: Connection;
    private BATCH_SIZE = 100;

    constructor(options: PoolConfig) {
        this.tokenMint = options.tokenMint;
        this.connection = new Connection(options.rpcEndpoint, {
            commitment: 'confirmed'
        });
    }

    private async getPoolAccounts(): Promise<ExtendedPoolAccount[]> {
        try {
            const [baseAccounts, quoteAccounts] = await Promise.all([
                this.connection.getProgramAccounts(RAYDIUM_PROGRAM_ID, {
                    filters: [
                        { dataSize: LIQUIDITY_STATE_LAYOUT_V4.span },
                        {
                            memcmp: {
                                offset: LIQUIDITY_STATE_LAYOUT_V4.offsetOf("baseMint"),
                                bytes: this.tokenMint.toBase58(),
                            },
                        }
                    ]
                }),
                this.connection.getProgramAccounts(RAYDIUM_PROGRAM_ID, {
                    filters: [
                        { dataSize: LIQUIDITY_STATE_LAYOUT_V4.span },
                        {
                            memcmp: {
                                offset: LIQUIDITY_STATE_LAYOUT_V4.offsetOf("quoteMint"),
                                bytes: this.tokenMint.toBase58(),
                            },
                        }
                    ]
                })
            ]);

            const uniqueAccounts = Array.from(
                new Map(
                    [...baseAccounts, ...quoteAccounts].map(item => [item.pubkey.toString(), item])
                ).values()
            );

            const validPools: ExtendedPoolAccount[] = [];

            for (const account of uniqueAccounts) {
                try {
                    const poolState = LIQUIDITY_STATE_LAYOUT_V4.decode(account.account.data);
                    
                    const baseMint = new PublicKey(poolState.baseMint);
                    const quoteMint = new PublicKey(poolState.quoteMint);
                    
                    if ((baseMint.equals(SOL_MINT) && quoteMint.equals(this.tokenMint)) ||
                        (quoteMint.equals(SOL_MINT) && baseMint.equals(this.tokenMint))) {
                        validPools.push({
                            pubkey: account.pubkey,
                            account: account.account,
                            poolState
                        });
                    }
                } catch (error) {
                    continue;
                }
            }

            return validPools;
        } catch (error) {
            throw error;
        }
    }

    private async processBatch(batch: ExtendedPoolAccount[]): Promise<{
        poolAddress: PublicKey;
        metrics: PoolState;
    } | null> {
        let bestPool = null;
        let maxLiquidityUSD = 0;

        const solPriceUSD = 187;

        for (const account of batch) {
            try {
                const poolState = account.poolState;
                const [tokenVault, solVault] = poolState.baseMint.equals(this.tokenMint) 
                    ? [poolState.baseVault, poolState.quoteVault]
                    : [poolState.quoteVault, poolState.baseVault];

                const [tokenBalance, solBalance] = await Promise.all([
                    this.connection.getTokenAccountBalance(tokenVault),
                    this.connection.getTokenAccountBalance(solVault)
                ]);

                if (!tokenBalance.value || !solBalance.value) continue;

                const tokenAmount = Number(tokenBalance.value.amount) / Math.pow(10, tokenBalance.value.decimals);
                const solAmount = Number(solBalance.value.amount) / Math.pow(10, solBalance.value.decimals);

                const tokenPriceUSD = tokenAmount > 0 ? (solAmount * solPriceUSD) / tokenAmount : 0;
                const liquidityUSD = solAmount * solPriceUSD * 2;

                if (liquidityUSD > maxLiquidityUSD) {
                    maxLiquidityUSD = liquidityUSD;
                    bestPool = {
                        poolAddress: account.pubkey,
                        metrics: {
                            liquidity: liquidityUSD,
                            price: tokenPriceUSD,
                            marketCap: tokenPriceUSD * tokenAmount
                        }
                    };
                }
            } catch (error) {
                continue;
            }
        }

        return bestPool;
    }

    public async findMostLiquidPool(): Promise<{
        poolAddress: PublicKey;
        metrics: PoolState;
    } | null> {
        try {
            const accounts = await this.getPoolAccounts();
            if (accounts.length === 0) return null;

            let bestPool = null;
            let maxLiquidity = 0;

            for (let i = 0; i < accounts.length; i += this.BATCH_SIZE) {
                const batch = accounts.slice(i, i + this.BATCH_SIZE);
                const batchResult = await this.processBatch(batch);
                
                if (batchResult && batchResult.metrics.liquidity > maxLiquidity) {
                    maxLiquidity = batchResult.metrics.liquidity;
                    bestPool = batchResult;
                }
            }

            return bestPool;
        } catch (error) {
            throw error;
        }
    }
}