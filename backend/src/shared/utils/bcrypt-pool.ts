import { availableParallelism } from 'node:os';
import { Worker } from 'node:worker_threads';

type Task = { op: 'hash'; password: string; rounds: number } | { op: 'compare'; password: string; hash: string };
interface Job { task: Task; resolve: (value: never) => void; reject: (err: Error) => void }

/** Plain JavaScript, so it runs the same from src, dist, scripts and tests. */
const WORKER_SOURCE = `
  const { parentPort, workerData } = require('node:worker_threads');
  const mod = require(workerData.bcryptPath);
  const bcrypt = mod.default ?? mod;
  parentPort.on('message', async (task) => {
    try {
      switch (task.op) {
        case 'hash': return parentPort.postMessage({ value: await bcrypt.hash(task.password, task.rounds) });
        case 'compare': return parentPort.postMessage({ value: await bcrypt.compare(task.password, task.hash) });
        default: throw new Error('Unknown task ' + task.op);
      }
    } catch (err) {
      parentPort.postMessage({ error: err.message });
    }
  });
`;

const MAX_WORKERS = Math.max(1, Math.min(4, availableParallelism() - 1));

/**
 * Checking a password takes a few hundred milliseconds of pure calculation. Doing it on the main
 * thread would freeze every other request while people sign in, so it runs on worker threads,
 * which are started on first use.
 */
class BcryptPool {
  private readonly idle: Worker[] = [];
  private readonly busy = new Map<Worker, Job>();
  private readonly waiting: Job[] = [];

  run<T>(task: Task): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      this.waiting.push({ task, resolve: resolve as Job['resolve'], reject });
      this.next();
    });
  }

  private next() {
    if (!this.waiting.length) return;
    const worker = this.idle.pop() ?? (this.busy.size < MAX_WORKERS ? this.start() : undefined);
    if (!worker) return;
    const job = this.waiting.shift()!;
    this.busy.set(worker, job);
    // Keep the process alive only while there is work; idle workers must not hold up a script's exit.
    worker.ref();
    worker.postMessage(job.task);
  }

  private start(): Worker {
    const worker = new Worker(WORKER_SOURCE, { eval: true, workerData: { bcryptPath: require.resolve('bcryptjs') } });
    worker.on('message', (result: { value?: unknown; error?: string }) => {
      const job = this.busy.get(worker);
      this.busy.delete(worker);
      this.idle.push(worker);
      worker.unref();
      if (result.error) job?.reject(new Error(result.error));
      else job?.resolve(result.value as never);
      this.next();
    });
    worker.on('error', (err) => {
      this.busy.get(worker)?.reject(err as Error);
      this.busy.delete(worker);
      const at = this.idle.indexOf(worker);
      if (at >= 0) this.idle.splice(at, 1);
      this.next();
    });
    return worker;
  }
}

const pool = new BcryptPool();

export const bcryptHash = (password: string, rounds: number) => pool.run<string>({ op: 'hash', password, rounds });
export const bcryptCompare = (password: string, hash: string) => pool.run<boolean>({ op: 'compare', password, hash });
