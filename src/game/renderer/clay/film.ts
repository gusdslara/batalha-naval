import { RenderPipeline, Vector2, type Camera, type Scene, type WebGPURenderer } from 'three/webgpu';
import { floor, hash, luminance, mix, pass, renderOutput, screenCoordinate, screenUV, smoothstep, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { gaussianBlur } from 'three/addons/tsl/display/GaussianBlurNode.js';
import type { Quality } from './quality';

/** Pictures per second of the film; the clay is moved on every second one. */
export const FILM_FPS = 24;

/** What a film camera adds: a lens, a lamp that is never quite steady, grain, and a grade. */
export class Film {
  private readonly pipeline: RenderPipeline;
  private readonly scenePass;
  private readonly lamp = uniform(1);
  private readonly seed = uniform(0);
  private readonly weave = uniform(new Vector2());
  private readonly aspect = uniform(1);
  readonly flash = uniform(0);

  constructor(
    private readonly renderer: WebGPURenderer,
    scene: Scene,
    camera: Camera,
    quality: Quality,
  ) {
    this.scenePass = pass(scene, camera, { samples: quality.samples });
    const picture = this.scenePass.getTextureNode('output');
    const seen = picture.sample(screenUV.add(this.weave));
    let light = seen.rgb;
    if (quality.lens) {
      // Shallow focus of a lens close to a small table: only at the upper and lower edge.
      const soft = gaussianBlur(picture, vec2(0.75), 3, { resolutionScale: 0.5 });
      light = mix(seen.rgb, soft.rgb, smoothstep(0.385, 0.53, screenUV.y.sub(0.5).abs()));
    }
    const developed = renderOutput(vec4(light.mul(this.lamp), 1)).rgb;
    const grey = luminance(developed);
    const graded = mix(vec3(grey), developed, 1.14).mul(vec3(1.025, 1, 0.97)).add(vec3(0.012, 0.01, 0.016));
    const corner = screenUV.sub(0.5).mul(vec2(this.aspect, 1)).length();
    const shaded = graded.mul(smoothstep(0.5, 1.25, corner).mul(0.26).oneMinus());
    const noise = hash(floor(screenCoordinate.x).add(floor(screenCoordinate.y).mul(1741)).add(this.seed.mul(7919))).sub(0.5);
    const body = smoothstep(0, 0.35, grey).mul(smoothstep(0.75, 1, grey).oneMinus()).mul(0.7).add(0.3);
    const printed = shaded.add(noise.mul(quality.name === 'test' ? 0 : 0.042).mul(body));
    this.pipeline = new RenderPipeline(renderer, vec4(mix(printed, vec3(1, 0.97, 0.9), this.flash), 1));
    this.pipeline.outputColorTransform = false;
  }

  resize(width: number, height: number) {
    this.aspect.value = Math.min(2.1, width / height);
  }

  /** The next picture: `take` counts poses, `picture` counts frames of film. */
  expose(take: number, picture: number, height: number) {
    const chance = Math.sin(take * 127.1) * 43758.5453;
    this.lamp.value = 1 + (chance - Math.floor(chance) - 0.5) * 0.018;
    this.seed.value = picture % 61;
    // The film sits a hair to one side in the gate.
    this.weave.value.set(Math.sin(picture * 0.61) * 0.3, Math.sin(picture * 0.43 + 1) * 0.35).divideScalar(Math.max(1, height));
  }

  compile() {
    return this.scenePass.compileAsync(this.renderer);
  }

  render() {
    // Three draws a pass once per frame; every call here is a picture of its own.
    this.renderer.updateFrame();
    this.pipeline.render();
  }

  dispose() {
    this.pipeline.dispose();
    this.scenePass.dispose();
  }
}
