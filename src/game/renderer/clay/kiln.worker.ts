import type { Kiln} from '../../../clay/kiln';
import { type ClayMesh, type Mask } from '../../../clay/kiln';
import { loadKiln } from '../../../clay/loadKiln';

export type KilnJob =
  | { id: number; type: 'model'; parts: readonly number[]; ops: readonly number[]; floor: number; seed: number; stencil?: Mask }
  | { id: number; type: 'skin'; size: number; seed: number; prints: number };
export type KilnReply = { id: number; mesh?: ClayMesh; pixels?: Uint8Array<ArrayBuffer>; error?: string };

const reply = (message: KilnReply, transfer: Transferable[] = []) => postMessage(message, { transfer });

function work(kiln: Kiln, job: KilnJob) {
  if (job.type === 'skin') {
    const pixels = kiln.skin(job.size, job.seed, job.prints);
    reply({ id: job.id, pixels }, [pixels.buffer]);
    return;
  }
  if (job.stencil) kiln.stencil(job.stencil);
  const mesh = kiln.model(job.parts, job.ops, job.floor, job.seed);
  reply({ id: job.id, mesh }, [mesh.position.buffer, mesh.normal.buffer, mesh.color.buffer, mesh.index.buffer]);
}

addEventListener('message', ({ data }: MessageEvent<KilnJob>) => {
  loadKiln()
    .then((kiln) => work(kiln, data))
    .catch((error: unknown) => reply({ id: data.id, error: String(error) }));
});
