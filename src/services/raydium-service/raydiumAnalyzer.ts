import { PublicKey, Connection } from '@solana/web3.js';
import * as readline from 'readline';
import { RaydiumPoolMonitor } from './raydiumMonitor';
import { log, logError } from '../../utils/logger';

export class RaydiumAnalyzer {
    private connection: Connection;
    
    constructor(rpcEndpoint: string) {
        this.connection = new Connection(rpcEndpoint, 'confirmed');
    }

    private createInterface(): readline.Interface {
        return readline.createInterface({
            input: process.stdin,
            output: process.stdout
        });
    }

    private async getTokenAddressFromUser(rl: readline.Interface): Promise<PublicKey> {
        return new Promise((resolve, reject) => {
            rl.question('please enter the token address: ', (address) => {
                try {
                    const pubkey = new PublicKey(address.trim());
                    resolve(pubkey);
                } catch (error) {
                    reject(new Error('invalid token address format'));
                }
            });
        });
    }

    public async start(): Promise<void> {
        const rl = this.createInterface();

        try {
            try {
                const version = await this.connection.getVersion();
                log('rpc connected successfully');
            } catch (error) {
                logError('failed to connect to rpc', error);
                return;
            }

            while (true) {
                try {
                    const tokenMint = await this.getTokenAddressFromUser(rl);
                    log(`trying to find pool with token ${tokenMint.toString()}...`);

                    const monitor = new RaydiumPoolMonitor({
                        tokenMint,
                        rpcEndpoint: this.connection.rpcEndpoint,
                        delay: 0
                    });

                    const poolInfo = await monitor.findMostLiquidPool();

                    if (!poolInfo) {
                        log('pool not found or cant be analyzed for this token');
                        const retryAnswer = await new Promise<string>((resolve) => {
                            rl.question('would you like to try another token? (y/n): ', resolve);
                        });
                        if (retryAnswer.toLowerCase() !== 'y') break;
                        continue;
                    }

                    log('--- pool info ---');
                    log(`address:    ${poolInfo.poolAddress.toString()}`);
                    log(`liquidity:  $${poolInfo.metrics.liquidity.toLocaleString('en-US', { maximumFractionDigits: 2 })}`);
                    log(`price:      $${poolInfo.metrics.price.toLocaleString('en-US', { maximumFractionDigits: 6 })}`);
                    log(`market cap: $${poolInfo.metrics.marketCap.toLocaleString('en-US', { maximumFractionDigits: 2 })}`);
                    log('-----------------');

                    const continueAnswer = await new Promise<string>((resolve) => {
                        rl.question('check another token? (y/n): ', resolve);
                    });

                    if (continueAnswer.toLowerCase() !== 'y') {
                        break;
                    }

                } catch (error) {
                    logError('error occurred', error);
                    const retryAnswer = await new Promise<string>((resolve) => {
                        rl.question('would you like to try again? (y/n): ', resolve);
                    });
                    if (retryAnswer.toLowerCase() !== 'y') break;
                }
            }

        } finally {
            rl.close();
        }
    }
}
