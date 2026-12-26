/**
 * Sounds that no file brings: footsteps on planks and the voices of the crew. They are made here, from
 * a buzz, some hiss and two resonances of a throat, once, the first time they are asked for.
 */

/** Small repeatable noise: the same grunt every time, on every machine. */
function hiss(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2147483648 - 1;
  };
}

/** Rings at `hz`: one resonance of a mouth, or of a plank. */
function ring(hz: number, sharp: number, rate: number) {
  const r = Math.exp((-Math.PI * hz) / (sharp * rate));
  const a = 2 * r * Math.cos((2 * Math.PI * hz) / rate);
  let [y1, y2] = [0, 0];
  return (x: number) => {
    const y = x + a * y1 - r * r * y2;
    y2 = y1;
    y1 = y;
    return y * (1 - r);
  };
}

interface Voice {
  sec: number;
  /** Pitch of the buzz at the start and at the end, in Hz; 0 leaves it out. */
  from: number;
  to: number;
  /** Two resonances, and how much breath there is in it. */
  mouth: readonly [number, number];
  breath: number;
  attack: number;
  seed: number;
}

function voice({ sec, from, to, mouth, breath, attack, seed }: Voice) {
  return (rate: number) => {
    const out = new Float32Array(Math.ceil(sec * rate));
    const noise = hiss(seed);
    const [low, high] = [ring(mouth[0], 5, rate), ring(mouth[1], 7, rate)];
    let phase = 0;
    let peak = 0;
    for (let i = 0; i < out.length; i++) {
      const t = i / out.length;
      const hz = (from + (to - from) * t) * (1 + noise() * 0.015);
      phase = (phase + hz / rate) % 1;
      const buzz = from > 0 ? (phase < 0.38 ? 1 - phase / 0.19 : -0.6 * (1 - (phase - 0.38) / 0.62)) : 0;
      const src = buzz + noise() * breath;
      const env = Math.min(1, (t * sec) / attack) * (1 - t) ** 1.6;
      out[i] = (low(src) * 1.4 + high(src)) * env;
      peak = Math.max(peak, Math.abs(out[i]!));
    }
    for (let i = 0; i < out.length; i++) out[i] = (out[i]! / (peak || 1)) * 0.9;
    return out;
  };
}

/** Name → maker of one channel at a sample rate. */
export const SYNTH: Record<string, (rate: number) => Float32Array> = {
  step_wood: voice({ sec: 0.09, from: 0, to: 0, mouth: [210, 640], breath: 1, attack: 0.002, seed: 3 }),
  step_wet: voice({ sec: 0.13, from: 0, to: 0, mouth: [900, 2600], breath: 1, attack: 0.012, seed: 5 }),
  step_sand: voice({ sec: 0.12, from: 0, to: 0, mouth: [1500, 4200], breath: 1, attack: 0.02, seed: 9 }),
  /** "Hup!" */
  grunt_jump: voice({ sec: 0.2, from: 150, to: 240, mouth: [520, 1150], breath: 0.12, attack: 0.015, seed: 11 }),
  /** "Oof." */
  grunt_land: voice({ sec: 0.26, from: 170, to: 90, mouth: [430, 820], breath: 0.2, attack: 0.01, seed: 13 }),
  /** "Waaah!" */
  yelp: voice({ sec: 0.6, from: 330, to: 210, mouth: [760, 1350], breath: 0.1, attack: 0.03, seed: 17 }),
  /** "Hah!" */
  cheer: voice({ sec: 0.34, from: 200, to: 290, mouth: [700, 1250], breath: 0.15, attack: 0.02, seed: 19 }),
  /** "Hm?" */
  hum: voice({ sec: 0.22, from: 140, to: 190, mouth: [320, 980], breath: 0.06, attack: 0.03, seed: 23 }),
  /** A hammer on a nail, planks that give way, a bucket through water, and a bucketful in the air. */
  hammer: voice({ sec: 0.08, from: 0, to: 0, mouth: [380, 2100], breath: 1, attack: 0.001, seed: 31 }),
  crack: voice({ sec: 0.42, from: 70, to: 40, mouth: [260, 900], breath: 1.6, attack: 0.002, seed: 37 }),
  slosh: voice({ sec: 0.34, from: 0, to: 0, mouth: [700, 1900], breath: 1, attack: 0.09, seed: 41 }),
  whoosh: voice({ sec: 0.4, from: 0, to: 0, mouth: [1200, 3400], breath: 1, attack: 0.16, seed: 43 }),
  /** A cork out of a bottle: somebody comes back out of the barrel. */
  pop: voice({ sec: 0.12, from: 520, to: 120, mouth: [600, 1500], breath: 0.3, attack: 0.002, seed: 29 }),
};
