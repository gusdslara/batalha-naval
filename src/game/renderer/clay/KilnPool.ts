import type { ClayMesh } from '../../../clay/kiln';
import type { KilnJob, KilnReply } from './kiln.worker';

type Job = KilnJob extends infer J ? (J extends { id: number } ? Omit<J, 'id'> : never) : never;
interface Waiting {
  resolve: (reply: KilnReply) => void;
  reject: (error: Error) => void;
}

/** Kilns in workers: modelling never holds up a frame of the menu. */
export class KilnPool {
  private readonly workers: Worker[] = [];
  private readonly waiting = new Map<number, Waiting>();
  private nextId = 0;
  readonly size = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 2) - 1));

  private worker(index: number) {
    let worker = this.workers[index];
    if (!worker) {
      worker = new Worker(new URL('./kiln.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }: MessageEvent<KilnReply>) => {
        const job = this.waiting.get(data.id);
        this.waiting.delete(data.id);
        if (data.error) job?.reject(new Error(data.error));
        else job?.resolve(data);
      };
      worker.onerror = (event) => this.fail(new Error(event.message || 'A kiln worker stopped'));
      this.workers[index] = worker;
    }
    return worker;
  }

  private send(job: Job): Promise<KilnReply> {
    return new Promise((resolve, reject) => {
      const id = this.nextId++;
      const worker = this.worker(id % this.size);
      worker.postMessage({ ...job, id });
      this.waiting.set(id, { resolve, reject });
    });
  }

  async model(job: Omit<Extract<Job, { type: 'model' }>, 'type'>): Promise<ClayMesh> {
    return (await this.send({ type: 'model', ...job })).mesh!;
  }
  async skin(size: number, seed: number, prints: number) {
    return (await this.send({ type: 'skin', size, seed, prints })).pixels!;
  }

  /** The next job starts new workers. */
  private fail(error: Error) {
    for (const worker of this.workers.splice(0)) worker.terminate();
    const jobs = [...this.waiting.values()];
    this.waiting.clear();
    for (const job of jobs) job.reject(error);
  }
}
