export interface WorkerMathTask {
    buffer: Uint8Array;
}

export interface WorkerResponse {
    success: boolean;
    result?: any;
    error?: string;
}