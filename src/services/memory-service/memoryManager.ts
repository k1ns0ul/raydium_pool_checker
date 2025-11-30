import { EventEmitter } from 'events';
import { AppConfig } from '../../config/config';
import { MemoryStats } from './types';

export class MemoryManager extends EventEmitter {
    private intervalId?: NodeJS.Timeout;
    private readonly THRESHOLD_BYTES: number;

    constructor() {
        super();
        const v8Limit = require('v8').getHeapStatistics().heap_size_limit;
        this.THRESHOLD_BYTES = v8Limit * AppConfig.memory.threshold;
        this.setMaxListeners(10);
    }

    public startMonitoring(): void {
        if (this.intervalId) return;

        this.intervalId = setInterval(() => {
            const stats = process.memoryUsage();
            if (stats.heapUsed > this.THRESHOLD_BYTES) {
                this.emit('high-memory', {
                    heapUsed: Math.round(stats.heapUsed / 1024 / 1024),
                    heapTotal: Math.round(stats.heapTotal / 1024 / 1024),
                    rss: Math.round(stats.rss / 1024 / 1024)
                } as MemoryStats);
            }
        }, AppConfig.memory.checkInterval);
        this.intervalId.unref();
    }

    public stopMonitoring(): void {
        if (this.intervalId) {
            clearInterval(this.intervalId);
            this.intervalId = undefined;
        }
        this.removeAllListeners();
    }

    public forceGC(): void {
        if (global.gc) global.gc();
    }
}