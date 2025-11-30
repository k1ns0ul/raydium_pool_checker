import { Connection, PublicKey } from '@solana/web3.js';
import { BN } from '@project-serum/anchor';
import path from 'path';
import { PoolSerializer } from '../../utils/borsh';
import { LIQUIDITY_STATE_LAYOUT_V4 } from '@raydium-io/raydium-sdk';
import { SOL_MINT, RAYDIUM_PROGRAM_ID, SOL_PRICE } from '../../utils/constants';
import { AppConfig } from '../../config/config';
import { MemoryManager } from '../memory-service/memoryManager';
import { WorkerPool } from '../worker-service/pool.worker';
import { PoolConfig, PoolState, ExtendedPoolAccount } from './types';
import { WorkerMathTask } from '../worker-service/types';
import { log, logError } from '../../utils/logger';

export class RaydiumPoolMonitor {
    private tokenMint: PublicKey;
    private connection: Connection;
    private BATCH_SIZE = AppConfig.pool.batchSize;

    private memoryManager: MemoryManager;
    private workerPool: WorkerPool;
    private activeRequests = new Set<Promise<any>>();

    constructor(options: PoolConfig) {
        this.tokenMint = options.tokenMint;
        this.connection = new Connection(options.rpcEndpoint, {
            commitment: 'confirmed'
        });

        this.memoryManager = new MemoryManager();
        this.workerPool = new WorkerPool(
            AppConfig.worker.poolSize,
            path.join(__dirname, '../worker-service/math.worker.js')
        );

        this.setupMonitoring();
    }

    private setupMonitoring() {
        this.memoryManager.on('high-memory', () => {
            log('high memory usage detected...');
            this.memoryManager.forceGC();
        });
        this.memoryManager.startMonitoring();
    }

    private track<T>(promise: Promise<T>): Promise<T> {
        this.activeRequests.add(promise);
        return promise.finally(() => this.activeRequests.delete(promise));
    }

    private async getPoolAccounts(): Promise<ExtendedPoolAccount[]> {
        log(`fetching accounts for mint: ${this.tokenMint.toString()}`);
        
        const filtersBase = [
            { dataSize: LIQUIDITY_STATE_LAYOUT_V4.span },
            {
                memcmp: {
                    offset: LIQUIDITY_STATE_LAYOUT_V4.offsetOf("baseMint"),
                    bytes: this.tokenMint.toBase58(),
                },
            }
        ];

        const filtersQuote = [
            { dataSize: LIQUIDITY_STATE_LAYOUT_V4.span },
            {
                memcmp: {
                    offset: LIQUIDITY_STATE_LAYOUT_V4.offsetOf("quoteMint"),
                    bytes: this.tokenMint.toBase58(),
                },
            }
        ];

        try {
            const [baseAccounts, quoteAccounts] = await Promise.all([
                this.track(this.connection.getProgramAccounts(RAYDIUM_PROGRAM_ID, { filters: filtersBase })),
                this.track(this.connection.getProgramAccounts(RAYDIUM_PROGRAM_ID, { filters: filtersQuote }))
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
                } catch (error) { continue; }
            }

            log(`found ${validPools.length} valid pools`);
            return validPools;
        } catch (error) { 
            logError("rpc error fetching accounts", error);
            throw error; 
        }
    }

    private async processBatch(batch: ExtendedPoolAccount[]): Promise<{
        poolAddress: PublicKey;
        metrics: PoolState;
    } | null> {
        let bestPool = null;
        let maxLiquidityUSD = 0;

        for (const account of batch) {
            try {
                const poolState = account.poolState;
                
                const [tokenVault, solVault] = poolState.baseMint.equals(this.tokenMint) 
                    ? [new PublicKey(poolState.baseVault), new PublicKey(poolState.quoteVault)]
                    : [new PublicKey(poolState.quoteVault), new PublicKey(poolState.baseVault)];

                const [tokenBalance, solBalance] = await Promise.all([
                    this.track(this.connection.getTokenAccountBalance(tokenVault)),
                    this.track(this.connection.getTokenAccountBalance(solVault))
                ]);

                if (!tokenBalance.value || !solBalance.value) continue;

                const serializedData = PoolSerializer.serialize({
                    tokenVaultA: tokenVault,
                    tokenVaultB: solVault,
                    tokenAmountA: new BN(tokenBalance.value.amount),
                    tokenAmountB: new BN(solBalance.value.amount),
                    decimals: tokenBalance.value.decimals,
                    solPrice: SOL_PRICE
                });

                const task: WorkerMathTask = { buffer: serializedData };
                const metrics = await this.workerPool.execute<PoolState>(task);

                if (metrics.liquidity > maxLiquidityUSD) {
                    maxLiquidityUSD = metrics.liquidity;
                    bestPool = {
                        poolAddress: account.pubkey,
                        metrics: metrics
                    };
                }
            } catch (error) { continue; }
        }

        return bestPool;
    }

    public async findMostLiquidPool(): Promise<{
        poolAddress: PublicKey;
        metrics: PoolState;
    } | null> {
        if (this.tokenMint.equals(SOL_MINT)) {
            logError("cant search for sol/sol pairs. only sol / requred token");
            return null;
        }

        try {
            const accounts = await this.getPoolAccounts();
            if (accounts.length === 0) return null;

            let bestPool = null;
            let maxLiquidity = 0;

            for (let i = 0; i < accounts.length; i += this.BATCH_SIZE) {
                const batch = accounts.slice(i, i + this.BATCH_SIZE);
                await new Promise(resolve => setImmediate(resolve));

                const batchResult = await this.processBatch(batch);
                
                if (batchResult && batchResult.metrics.liquidity > maxLiquidity) {
                    maxLiquidity = batchResult.metrics.liquidity;
                    bestPool = batchResult;
                }
            }
            return bestPool;
        } finally {
            this.workerPool.terminate();
            this.memoryManager.stopMonitoring();
        }
    }
}
