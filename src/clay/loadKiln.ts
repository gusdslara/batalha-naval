import url from './kiln.wasm?url';
import { Kiln } from './kiln';

let kiln: Promise<Kiln> | null = null;

/** One kiln for the whole page. A failed start is forgotten, so the next call tries again. */
export function loadKiln(): Promise<Kiln> {
  kiln ??= fetch(url)
    .then((response) => {
      if (!response.ok) throw new Error(`The kiln could not be loaded (${response.status})`);
      return Kiln.open(response);
    })
    .catch((error: unknown) => {
      kiln = null;
      throw error;
    });
  return kiln;
}
