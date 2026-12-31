/** The opening screen. It lives in index.html, so it is there before any script or stylesheet; this is its remote control. */
interface Splash {
  /** Share of the work done, 0 to 1. It never goes back. */
  to: (ratio: number, stage?: 'load' | 'clay' | 'sail') => void;
  /** Says that the game could not be opened and offers another try. */
  fail: () => void;
  /** Uncovers the game. */
  leave: () => void;
}

declare global {
  interface Window {
    __splash?: Splash;
  }
}

const nothing = () => {};
export const splash: Splash = window.__splash ?? { to: nothing, fail: nothing, leave: nothing };

/** With the menu ready the sea may take this much longer: then both are uncovered together. */
const SEA_PATIENCE_MS = new URLSearchParams(location.search).has('testMode') ? 0 : 1500;

let arrived: () => void;
const sea = new Promise<void>((resolve) => (arrived = resolve));
/** The sea behind the menu shows its first picture, or never will. */
export const seaArrived = () => arrived();
export const seaOrPatience = () => Promise.race([sea, new Promise<void>((resolve) => setTimeout(resolve, SEA_PATIENCE_MS))]);

/** The stylesheet does not hold back the opening screen (vite-splash.ts), so the menu has to wait for it. */
export function stylesReady(): Promise<void> {
  const link = document.querySelector<HTMLLinkElement>('link[data-app-css]');
  if (!link || (link.rel === 'stylesheet' && link.sheet)) return Promise.resolve();
  return new Promise((resolve, reject) => {
    // The first load is the preload; the second one is the stylesheet in force.
    link.addEventListener('load', () => link.rel === 'stylesheet' && link.sheet && resolve());
    link.addEventListener('error', () => reject(new Error('The stylesheet could not be loaded')));
  });
}
