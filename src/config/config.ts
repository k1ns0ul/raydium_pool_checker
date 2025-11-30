import * as dotenv from 'dotenv';
dotenv.config();

export const AppConfig = {
    rpc: {
        endpoint: process.env.RPC_ENDPOINT || 'https://mainnet.helius-rpc.com/?api-key=a73a8f3d-874f-4aec-8cd6-d7d9028f4d75',
        commitment: 'confirmed' as const,
    },
    pool: {
        batchSize: 50,
    },
    memory: {
        threshold: 0.9,
        checkInterval: 60000
    },
    worker: {
        poolSize: 2
    }
} as const;

