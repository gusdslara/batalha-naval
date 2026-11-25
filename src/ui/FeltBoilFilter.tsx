import { useEffect, useRef } from 'react';

const BOIL_INTERVAL_MS = 166; // ~6 fps: hand-animated boil on felt silhouettes

/** Global SVG filter used by `.felt::before`. Steps its noise seed on a stop-motion beat. */
export function FeltBoilFilter() {
  const noiseRef = useRef<SVGFETurbulenceElement>(null);

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let seed = 0;
    const id = window.setInterval(() => {
      seed = (seed + 1) % 5;
      noiseRef.current?.setAttribute('seed', String(seed));
    }, BOIL_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, []);

  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" focusable="false">
      <filter id="felt-boil" x="-5%" y="-5%" width="110%" height="110%">
        <feTurbulence ref={noiseRef} type="fractalNoise" baseFrequency="0.02" numOctaves={1} seed={0} />
        <feDisplacementMap in="SourceGraphic" scale={1.6} />
      </filter>
    </svg>
  );
}
