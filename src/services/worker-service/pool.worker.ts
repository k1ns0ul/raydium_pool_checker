import { Worker } from 'worker_threads';
import { EventEmitter } from 'events';
import { WorkerResponse } from './types';

interface Task {
    data: any;
    resolve: (value: any) => void;
    reject: (reason: any) => void;
}

export class WorkerPool extends EventEmitter {
    private workers: Worker[] = [];
    private freeWorkers: Worker[] = [];
    private queue: Task[] = [];

    constructor(private size: number, private workerPath: string) {
        super();
        this.init();
    }

    private init() {
        for (let i = 0; i < this.size; i++) {
            const worker = new Worker(this.workerPath);
            worker.on('message', () => {
                this.freeWorkers.push(worker);
                this.processQueue();
            });
            worker.on('error', console.error);
            this.workers.push(worker);
            this.freeWorkers.push(worker);
        }
    }

    public execute<T>(data: any): Promise<T> {
        return new Promise((resolve, reject) => {
            this.queue.push({ data, resolve, reject });
            this.processQueue();
        });
    }

    private processQueue() {
        if (this.queue.length === 0 || this.freeWorkers.length === 0) return;

        const task = this.queue.shift()!;
        const worker = this.freeWorkers.shift()!;

        worker.removeAllListeners('message');
        worker.once('message', (msg: WorkerResponse) => {
            if (msg.success) task.resolve(msg.result);
            else 
                {
                    console.error("worker returned error:", msg.error);
                    task.reject(new Error(msg.error));
                }
            this.freeWorkers.push(worker);
            this.processQueue();
        });

        if (task.data.buffer && task.data.buffer.buffer) {
             worker.postMessage(task.data, [task.data.buffer.buffer]);
        } else {
            
             worker.postMessage(task.data);
        }
    }

    public terminate() {
        this.workers.forEach(w => w.terminate());
        this.queue = [];
    }
}
