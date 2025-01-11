import { PublicKey, Connection } from '@solana/web3.js';
import * as readline from 'readline';
import { RaydiumPoolMonitor } from './raydiumMonitor';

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
            rl.question('Please enter the token address: ', (address) => {
                try {
                    const pubkey = new PublicKey(address.trim());
                    resolve(pubkey);
                } catch (error) {
                    reject(new Error('Invalid token address format'));
                }
            });
        });
    }

    public async start(): Promise<void> {
        const rl = this.createInterface();

        try {
            try {
                const version = await this.connection.getVersion();
                console.log('RPC connected successfully');
            } catch (error) {
                console.error('Failed to connect to RPC:', error);
                return;
            }

            while (true) {
                try {
                    const tokenMint = await this.getTokenAddressFromUser(rl);
                    console.log(`Trying to find pool with token ${tokenMint.toString()}...`);

                    const monitor = new RaydiumPoolMonitor({
                        tokenMint,
                        rpcEndpoint: this.connection.rpcEndpoint,
                        delay: 0
                    });

                    const poolInfo = await monitor.findMostLiquidPool();

                    if (!poolInfo) {
                        console.log('Pool not found or could not be analyzed for this token.');
                        const retryAnswer = await new Promise<string>((resolve) => {
                            rl.question('Would you like to try another token? (y/n): ', resolve);
                        });
                        if (retryAnswer.toLowerCase() !== 'y') break;
                        continue;
                    }

                    console.log('\nPool Information:');
                    console.log('----------------');
                    console.log(`Pool Address: ${poolInfo.poolAddress.toString()}`);
                    console.log(`Liquidity: $${poolInfo.metrics.liquidity.toLocaleString('en-US', { maximumFractionDigits: 2 })}`);
                    console.log(`Price: $${poolInfo.metrics.price.toLocaleString('en-US', { maximumFractionDigits: 6 })}`);
                    console.log(`Market Cap: $${poolInfo.metrics.marketCap.toLocaleString('en-US', { maximumFractionDigits: 2 })}`);

                    const continueAnswer = await new Promise<string>((resolve) => {
                        rl.question('\nWould you like to check another token? (y/n): ', resolve);
                    });

                    if (continueAnswer.toLowerCase() !== 'y') {
                        break;
                    }

                } catch (error) {
                    console.error('Error occurred:', error);
                    const retryAnswer = await new Promise<string>((resolve) => {
                        rl.question('Would you like to try again? (y/n): ', resolve);
                    });
                    if (retryAnswer.toLowerCase() !== 'y') break;
                }
            }

        } finally {
            rl.close();
        }
    }
}