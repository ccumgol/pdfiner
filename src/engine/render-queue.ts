// Limits how many page renders run at once. Higher priority runs first (pages
// on screen before pages pre-loaded off screen); within a priority the newest
// request wins, so fast scrolling does not bury visible pages behind stale
// work. A request cancelled before it starts never reaches the worker.

export type RenderJob<T> = () => Promise<T>;

type Entry = { run: () => void; cancelled: boolean; priority: number };

export class RenderQueue {
  private readonly waiting: Entry[] = [];
  private running = 0;
  private readonly concurrency: number;

  constructor(concurrency: number) {
    this.concurrency = concurrency;
  }

  /** Returns the result promise and a cancel function. */
  enqueue<T>(job: RenderJob<T>, priority = 0): { promise: Promise<T>; cancel: () => void } {
    let entry!: Entry;
    const promise = new Promise<T>((resolve, reject) => {
      entry = {
        cancelled: false,
        priority,
        run: () => {
          this.running++;
          job()
            .then(resolve, reject)
            .finally(() => {
              this.running--;
              this.pump();
            });
        },
      };
    });
    this.waiting.push(entry);
    this.pump();
    return {
      promise,
      cancel: () => {
        entry.cancelled = true;
      },
    };
  }

  get pending(): number {
    return this.waiting.filter((e) => !e.cancelled).length;
  }

  private pump(): void {
    while (this.running < this.concurrency) {
      const next = this.takeNext();
      if (!next) return;
      if (!next.cancelled) next.run();
    }
  }

  /** Removes and returns the newest entry of the highest priority. */
  private takeNext(): Entry | undefined {
    let best = -1;
    for (let i = this.waiting.length - 1; i >= 0; i--) {
      if (best < 0 || this.waiting[i].priority > this.waiting[best].priority) best = i;
    }
    return best < 0 ? undefined : this.waiting.splice(best, 1)[0];
  }
}
