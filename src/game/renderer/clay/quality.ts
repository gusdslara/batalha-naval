import { params, TEST_MODE } from '../../bridge/testApi';
import { device } from '../../input/inputDevice';

export interface Quality {
  name: 'high' | 'medium' | 'low' | 'test';
  /** Pixels per frame, and device pixels per CSS pixel, at most. */
  maxPixels: number;
  maxRatio: number;
  /** Multiplies the cells of every model: above 1 the meshes are lighter. */
  grain: number;
  /** Cells of the sea along its longer side. */
  sea: number;
  samples: 0 | 4;
  /** Size of the shadow map; 0 draws no shadows. */
  shadow: 0 | 1024 | 2048;
  /** Blur of the lens towards the upper and lower edge. */
  lens: boolean;
}

const TIERS = {
  high: { name: 'high', maxPixels: 3_000_000, maxRatio: 2, grain: 1, sea: 200, samples: 4, shadow: 2048, lens: true },
  medium: { name: 'medium', maxPixels: 1_600_000, maxRatio: 1.75, grain: 1.5, sea: 130, samples: 4, shadow: 1024, lens: true },
  low: { name: 'low', maxPixels: 900_000, maxRatio: 1.5, grain: 2, sea: 90, samples: 0, shadow: 1024, lens: false },
  /** Software rendering in the end-to-end tests: same scene, no expensive light. */
  test: { name: 'test', maxPixels: 260_000, maxRatio: 1, grain: 2.6, sea: 60, samples: 0, shadow: 0, lens: false },
} as const satisfies Record<string, Quality>;

const asked = params.get('quality');

/** Chosen once, before the first piece is modelled; PixelBudget corrects it while the game runs. */
export const quality: Quality = (() => {
  if (asked && asked in TIERS) return TIERS[asked as keyof typeof TIERS];
  if (TEST_MODE) return TIERS.test;
  const touch = device.fingerFirst;
  const memory = (globalThis.navigator as { deviceMemory?: number } | undefined)?.deviceMemory ?? 8;
  if (!touch) return memory <= 4 ? TIERS.medium : TIERS.high;
  return memory <= 3 || !globalThis.navigator?.gpu ? TIERS.low : TIERS.medium;
})();

/** `?renderer=webgl` forces the fallback, to compare or to work around a driver. */
export const FORCE_WEBGL = params.get('renderer') === 'webgl';
