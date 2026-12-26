/** Calls its listeners on every display frame, or less often when `maxFPS` says so. */
export class Ticker {
  /** 0 = every display frame. */
  maxFPS = 0;
  deltaMS = 1000 / 60;
  started = true;
  private readonly listeners = new Set<(ticker: Ticker) => void>();
  private request = 0;
  private last = 0;
  private open = false;

  /** @param draw Runs after all listeners. */
  constructor(private readonly draw: () => void) {}

  add(listener: (ticker: Ticker) => void) {
    this.listeners.add(listener);
  }
  remove(listener: (ticker: Ticker) => void) {
    this.listeners.delete(listener);
  }

  /** Nothing runs before the first picture is on screen. */
  release() {
    this.open = true;
    this.schedule();
  }

  start() {
    this.started = true;
    this.last = 0;
    this.schedule();
  }

  stop() {
    this.started = false;
    cancelAnimationFrame(this.request);
    this.request = 0;
  }

  private schedule() {
    if (this.started && this.open && !this.request) this.request = requestAnimationFrame(this.frame);
  }

  private readonly frame = (now: number) => {
    this.request = 0;
    if (!this.last) this.last = now - 1000 / 60;
    const delta = now - this.last;
    // A little early is on time: display frames never fall exactly on the beat.
    if (!this.maxFPS || delta >= 1000 / this.maxFPS - 4) {
      this.last = now;
      this.deltaMS = delta;
      for (const listener of [...this.listeners]) listener(this);
      if (this.started) this.draw();
    }
    this.schedule();
  };

  /** One picture on the next display frame, however often it is asked for (the clock of the tests). */
  redraw() {
    this.single ||= requestAnimationFrame(() => {
      this.single = 0;
      this.draw();
    });
  }
  private single = 0;

  destroy() {
    this.stop();
    cancelAnimationFrame(this.single);
    this.listeners.clear();
    this.open = false;
  }
}
