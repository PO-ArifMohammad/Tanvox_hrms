/**
 * Runs jobs after the request that asked for them has moved on, a few at a time, so a slow
 * mail server neither delays the user nor opens hundreds of connections at once.
 */
export class BackgroundQueue {
  private readonly waiting: Array<() => Promise<void>> = [];
  private running = 0;
  private idle: Array<() => void> = [];

  constructor(private readonly concurrency: number, private readonly onError: (err: unknown) => void) {}

  add(job: () => Promise<void>) {
    this.waiting.push(job);
    this.next();
  }

  /** Resolves once every job is done. Used on shutdown so queued mail is not lost. */
  drain(): Promise<void> {
    if (!this.running && !this.waiting.length) return Promise.resolve();
    return new Promise((resolve) => this.idle.push(resolve));
  }

  private next() {
    while (this.running < this.concurrency && this.waiting.length) {
      const job = this.waiting.shift()!;
      this.running += 1;
      void Promise.resolve().then(job).catch(this.onError).finally(() => this.finished());
    }
  }

  private finished() {
    this.running -= 1;
    this.next();
    if (this.running || this.waiting.length) return;
    this.idle.forEach((resolve) => resolve());
    this.idle = [];
  }
}
