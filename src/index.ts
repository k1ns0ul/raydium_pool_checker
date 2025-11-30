import { RaydiumAnalyzer } from './services/raydium-service/raydiumAnalyzer';

const CONFIG = {
    RPC_ENDPOINT: 'https://mainnet.helius-rpc.com/?api-key=a73a8f3d-874f-4aec-8cd6-d7d9028f4d75'
};

const analyzer = new RaydiumAnalyzer(CONFIG.RPC_ENDPOINT);
analyzer.start().catch(console.error);