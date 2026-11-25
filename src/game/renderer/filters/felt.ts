import { Filter, GlProgram, Texture, UniformGroup } from 'pixi.js';
import { getSharedFelt } from '../../../ui/feltTexture';

/* Standard PixiJS v8 filter vertex stage. */
const vertex = /* glsl */ `in vec2 aPosition;
out vec2 vTextureCoord;
uniform vec4 uInputSize;
uniform vec4 uOutputFrame;
uniform vec4 uOutputTexture;
void main() {
  vec2 p = aPosition * uOutputFrame.zw + uOutputFrame.xy;
  p.x = p.x * (2.0 / uOutputTexture.x) - 1.0;
  p.y = p.y * (2.0 * uOutputTexture.z / uOutputTexture.y) - uOutputTexture.z;
  gl_Position = vec4(p, 0.0, 1.0);
  vTextureCoord = aPosition * (uOutputFrame.zw * uInputSize.zw);
}`;

/**
 * Whole-world pass: matte wool colour, fibres and a subtle stop-motion boil. Fibre and density
 * detail come from the shared, pre-generated felt swatch (one texture fetch per pixel instead of
 * evaluating procedural noise), which keeps the pass cheap on low-end GPUs.
 */
const feltFragment = /* glsl */ `in vec2 vTextureCoord;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform sampler2D uFeltTex;
uniform highp vec4 uInputSize;
uniform float uSeed;
uniform float uBoil;
uniform float uFelt;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec2 px = vTextureCoord * uInputSize.xy;
  // Boil: a low-frequency read of the swatch, shifted by the beat seed (changes 12×/s only).
  vec2 b = texture(uFeltTex, px / 900.0 + vec2(uSeed * 0.137, uSeed * 0.291)).rg - 0.5;
  vec2 uv = vTextureCoord + b * uBoil * 3.2 * uInputSize.zw;
  vec2 fuzz = (vec2(h(px), h(px + 3.1)) - 0.5) * uFelt * uInputSize.zw;
  vec4 c = texture(uTexture, uv + fuzz);
  if (c.a < 0.001) { finalColor = c; return; }
  vec3 col = c.rgb / c.a;
  float l = dot(col, vec3(0.299, 0.587, 0.114));
  vec3 felt = mix(vec3(l), col, 0.86);
  felt = floor(felt * 10.0 + 0.5) / 10.0 * 0.35 + felt * 0.65;
  felt = felt * 0.92 + 0.05;
  float grain = texture(uFeltTex, px / 256.0).r;
  float mottle = texture(uFeltTex, px / 1400.0 + 0.5).r;
  float k = 1.0 + (grain - 0.5) * 0.62 + (mottle - 0.5) * 0.35;
  felt *= mix(1.0, k, uFelt);
  finalColor = vec4(mix(col, felt, uFelt) * c.a, c.a);
}`;

/** Prop pass: puffy cut-felt edges lit from the top-left, with a soft seam at the rim. */
const puffFragment = /* glsl */ `in vec2 vTextureCoord;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform highp vec4 uInputSize;
void main() {
  vec4 c = texture(uTexture, vTextureCoord);
  if (c.a < 0.001) { finalColor = c; return; }
  vec2 s = uInputSize.zw * 3.0;
  float aL = texture(uTexture, vTextureCoord - vec2(s.x, 0.0)).a;
  float aR = texture(uTexture, vTextureCoord + vec2(s.x, 0.0)).a;
  float aU = texture(uTexture, vTextureCoord - vec2(0.0, s.y)).a;
  float aD = texture(uTexture, vTextureCoord + vec2(0.0, s.y)).a;
  float light = dot(vec2(aR - aL, aD - aU), vec2(0.7071)) * 0.22;
  float rim = 1.0 - (aL + aR + aU + aD) * 0.25;
  vec3 col = (c.rgb / c.a) * (1.0 - rim * 0.35) + light;
  finalColor = vec4(clamp(col, 0.0, 1.0) * c.a, c.a);
}`;

export interface FeltFilter {
  filter: Filter;
  /** Advance the boil on the stop-motion beat (not every frame). */
  step(): void;
  setEnabled(options: { felt: boolean; boil: boolean }): void;
}

export function createFeltFilter(): FeltFilter {
  const uniforms = new UniformGroup({
    uSeed: { value: 1, type: 'f32' },
    uBoil: { value: 1, type: 'f32' },
    uFelt: { value: 1, type: 'f32' },
  });
  const swatch = Texture.from(getSharedFelt());
  swatch.source.addressMode = 'repeat';
  swatch.source.scaleMode = 'linear';
  const filter = new Filter({
    glProgram: GlProgram.from({ vertex, fragment: feltFragment, name: 'felt-filter' }),
    resources: { feltUniforms: uniforms, uFeltTex: swatch.source },
  });
  let seed = 1;
  return {
    filter,
    step() {
      seed = (seed % 7) + 1;
      uniforms.uniforms.uSeed = seed;
    },
    setEnabled({ felt, boil }) {
      uniforms.uniforms.uFelt = felt ? 1 : 0;
      uniforms.uniforms.uBoil = boil ? 1 : 0;
    },
  };
}

export function createPuffFilter(): Filter {
  return new Filter({ glProgram: GlProgram.from({ vertex, fragment: puffFragment, name: 'felt-puff-filter' }) });
}
