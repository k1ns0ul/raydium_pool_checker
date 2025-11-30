import { parentPort } from 'worker_threads';
import { BN } from '@project-serum/anchor';
import { WorkerMathTask, WorkerResponse } from './types';
import { PoolSerializer } from '../../utils/borsh';
import { logError } from '../../utils/logger';

if (parentPort) {
    parentPort.on('message', (task: WorkerMathTask) => {
        try {
            const data = PoolSerializer.deserialize(task.buffer);
            const result = calculate(data);
            parentPort?.postMessage({ success: true, result } as WorkerResponse);
        } catch (error: any) {
            logError("[worker] error", error);
            parentPort?.postMessage({ 
                success: false, 
                error: error instanceof Error ? error.message : 'worker error' 
            } as WorkerResponse);
        }
    });
}

function calculate(data: {
    tokenAmountA: BN;
    tokenAmountB: BN;
    decimals: number;
    solPrice: number;
}) {
    const { tokenAmountA, tokenAmountB, decimals, solPrice } = data;
    
    const tokenAmtRaw = Number(tokenAmountA.toString());
    const solAmtRaw = Number(tokenAmountB.toString());

    const tokenDecimalsDivisor = Math.pow(10, decimals);
    const solDecimalsDivisor = Math.pow(10, 9); 

    const tokenAmount = tokenAmtRaw / tokenDecimalsDivisor;
    const solAmount = solAmtRaw / solDecimalsDivisor;

    const price = tokenAmount > 0 ? (solAmount * solPrice) / tokenAmount : 0;
    const liquidity = solAmount * solPrice * 2;
    const marketCap = price * tokenAmount;

    return { liquidity, price, marketCap };
}
