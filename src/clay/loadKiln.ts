import url from './kiln.wasm?url';
import { Kiln } from './kiln';

let kiln: Promise<Kiln> | null = null;
let lit: Kiln | null = null;

/** The kiln if it is already running: pieces that must appear with their element are pressed at once. */
export const kilnNow = () => lit;

/** One kiln for the whole page. A failed start is forgotten, so the next call tries again. */
export function loadKiln(): Promise<Kiln> {
  kiln ??= fetch(url)
    .then((response) => {
      if (!response.ok) throw new Error(`The kiln could not be loaded (${response.status})`);
      return Kiln.open(response);
    })
    .then((opened) => (lit = opened))
    .catch((error: unknown) => {
      kiln = null;
      throw error;
    });
  return kiln;
}
