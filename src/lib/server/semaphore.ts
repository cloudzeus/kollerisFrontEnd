/**
 * A counting semaphore with a bounded wait and a bounded queue.
 *
 * Pure (no Next) so it can be tested on its own; `render-gate.ts` puts one in
 * front of the filtered-listing render.
 *
 * ── Why a waiter polls instead of being handed the slot ────────────────────
 *
 * The holder releases inside Next's `after()`. Resolving a waiter's promise
 * there resumed the WAITING request inside the releasing request's `after()`
 * async context, so its render then hit "used `cookies()` inside `after()`"
 * (`getPerRow`) and died — without ever registering its own release, so the
 * slot stayed held for the full 30 s lease. Every slot that passed through
 * the queue was poisoned that way: on kolleris.com the gate sat at 8/8 for
 * ~44 h and refused 824.000 filtered listings, with the heap at 1,8 GB and the
 * catalogue crawling (19/12/2026).
 *
 * So a release only frees the count. Each waiter takes the slot from a timer
 * of its own — its own async context — and only while it is at the head of
 * the queue, which keeps the order first-come-first-served.
 */

export type Release = () => void;

export type SemaphoreStats = {
  max: number;
  active: number;
  waiting: number;
  /** Acquisitions that gave up: queue full or wait timed out. */
  refused: number;
};

const POLL_MS = 20;

type Waiter = { poll: () => void; timer: ReturnType<typeof setTimeout>; done: boolean };

export class Semaphore {
  private active = 0;
  private refused = 0;
  private readonly queue: Waiter[] = [];

  constructor(
    private readonly max: number,
    private readonly maxQueue: number = max * 8,
  ) {}

  stats(): SemaphoreStats {
    return { max: this.max, active: this.active, waiting: this.queue.length, refused: this.refused };
  }

  /**
   * Resolves with a release function once a slot is held, or with null when
   * none frees up within `timeoutMs` (or the queue is already full). The
   * release is idempotent: calling it twice frees one slot, once.
   */
  acquire(timeoutMs: number): Promise<Release | null> {
    if (this.active < this.max) {
      this.active++;
      return Promise.resolve(this.releaser());
    }
    if (this.queue.length >= this.maxQueue || timeoutMs <= 0) {
      this.refused++;
      return Promise.resolve(null);
    }
    return new Promise((resolve) => {
      const waiter: Waiter = {
        done: false,
        poll: () => {
          /* Το poll ξαναπρογραμματίζεται όσο ο waiter περιμένει, άρα ΠΡΕΠΕΙ να
             σταματά μόλις απαντηθεί. Χωρίς αυτόν τον έλεγχο, ένας waiter που
             εξάντλησε την αναμονή άφηνε πίσω του έναν αθάνατο timer κάθε 20 ms:
             26.000 refused renders σε 2,5 ώρες = 26.000 βρόχοι που δεν σβήνουν
             ποτέ, heap 4 GB και OOM (kolleris.com, 19-20/12/2026). */
          if (waiter.done) return;
          if (this.queue[0] !== waiter || this.active >= this.max) {
            schedule(waiter.poll);
            return;
          }
          waiter.done = true;
          this.queue.shift();
          this.active++;
          clearTimeout(waiter.timer);
          resolve(this.releaser());
        },
        timer: setTimeout(() => {
          waiter.done = true;
          const index = this.queue.indexOf(waiter);
          if (index !== -1) this.queue.splice(index, 1);
          this.refused++;
          resolve(null);
        }, timeoutMs),
      };
      this.queue.push(waiter);
      schedule(waiter.poll);
    });
  }

  private releaser(): Release {
    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.active--;
    };
  }
}

function schedule(poll: () => void): void {
  const timer = setTimeout(poll, POLL_MS);
  timer.unref?.();
}
