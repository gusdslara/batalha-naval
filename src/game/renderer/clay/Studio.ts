import { ACESFilmicToneMapping, Color, DirectionalLight, HemisphereLight, Mesh, PCFShadowMap, PerspectiveCamera, PlaneGeometry, Scene, Vector3, WebGPURenderer } from 'three/webgpu';
import { CLAY } from '../palette';
import { clayKit, type ClayKit } from './ClayKit';
import { Film } from './film';
import { uSea } from './material';
import { FORCE_WEBGL, quality } from './quality';

/** Half the angle of the lens: long enough to keep the table flat, short enough to see the sides of things. */
const HALF_FOV = 12;
/** One warm lamp at the top left, low enough to rake over every dent. */
const LAMP = new Vector3(-0.6, 0.66, -0.48).normalize();
/** Sea beyond the view, for camera shake and for the steps in which the sea follows (at least one cell). */
const BLEED = 70;
/** Directions in the shadow map. */
const ACROSS = new Vector3(0, 1, 0).cross(LAMP).normalize();
const ALONG = LAMP.clone().cross(ACROSS);

/** Visible part of stage space: origin at the arena centre, axes along the screen, world units. */
export interface StageView {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** False where the browser has no usable WebGPU; the same scene then runs on WebGL 2. */
async function hasWebGPU() {
  if (FORCE_WEBGL || !navigator.gpu) return false;
  return (await navigator.gpu.requestAdapter({ featureLevel: 'compatibility' } as GPURequestAdapterOptions).catch(() => null)) !== null;
}

/**
 * Table, lamp and camera. There is one for the page: the menu and every match take turns in it, so
 * shaders are built once and only one canvas holds memory.
 */
export class Studio {
  readonly kit: ClayKit = clayKit();
  readonly film: Film;
  readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(HALF_FOV * 2, 1, 100, 4000);
  private readonly lamp = new DirectionalLight(0xffe7cb, 3.7);
  private readonly sea: Mesh;
  private ratio = 1;
  private thrift = 1;
  /** Height of the camera over the table. */
  height = 1;
  private readonly middle = { x: 0, z: 0 };

  private constructor(
    readonly renderer: WebGPURenderer,
    readonly webgpu: boolean,
  ) {
    renderer.frameAutoUpdate = false; // Film counts the frames
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.shadowMap.enabled = quality.shadow > 0;
    renderer.shadowMap.type = PCFShadowMap;
    this.scene.background = new Color(CLAY.ocean);
    this.camera.up.set(0, 0, -1);
    const { lamp } = this;
    lamp.castShadow = quality.shadow > 0;
    lamp.shadow.mapSize.set(quality.shadow || 1, quality.shadow || 1);
    lamp.shadow.radius = quality.shadow === 2048 ? 6.5 : 3.5;
    lamp.shadow.normalBias = 1.1;
    lamp.shadow.bias = -0.0005;
    const cells = quality.sea;
    this.sea = new Mesh(new PlaneGeometry(1, 1, cells, cells).rotateX(-Math.PI / 2).translate(0.5, 0, 0.5), this.kit.seaMaterial!);
    this.sea.frustumCulled = false;
    this.sea.receiveShadow = true;
    this.scene.add(this.sea, this.kit.group, lamp, lamp.target, new HemisphereLight(0xd3e4ff, 0xb98f6c, 1.35));
    this.film = new Film(renderer, this.scene, this.camera, quality);
  }

  static async open(onLost: () => void): Promise<Studio> {
    const [webgpu] = await Promise.all([hasWebGPU(), clayKit().materials()]);
    const renderer = new WebGPURenderer({ antialias: false, forceWebGL: !webgpu, powerPreference: 'high-performance' });
    await renderer.init();
    renderer.onDeviceLost = (info) => {
      console.warn('The graphics device was lost.', info.message);
      onLost();
    };
    renderer.domElement.setAttribute('aria-hidden', 'true');
    renderer.domElement.dataset.backend = webgpu ? 'webgpu' : 'webgl2';
    return new Studio(renderer, webgpu);
  }

  get canvas() {
    return this.renderer.domElement;
  }

  /** Device pixels per CSS pixel for a canvas of this size. */
  private ratioFor(width: number, height: number) {
    const ratio = Math.min(window.devicePixelRatio || 1, quality.maxRatio, Math.sqrt(quality.maxPixels / (width * height)));
    return ratio * this.thrift;
  }

  /** False when nothing changed. */
  resize(width: number, height: number): boolean {
    const ratio = this.ratioFor(width, height);
    const { clientWidth, clientHeight } = this;
    if (width === clientWidth && height === clientHeight && ratio === this.ratio) return false;
    this.clientWidth = width;
    this.clientHeight = height;
    this.ratio = ratio;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height);
    return true;
  }
  clientWidth = 0;
  clientHeight = 0;

  /** A machine that cannot keep up gets fewer pixels, never fewer poses. False at the end of the rope. */
  economise(): boolean {
    if (this.thrift < 0.6) return false;
    this.thrift *= 0.84;
    return this.resize(this.clientWidth, this.clientHeight);
  }

  /** Points the camera so that the table at sea level covers the screen exactly as the arena plan says. */
  frame(view: StageView) {
    const width = view.right - view.left;
    const height = view.bottom - view.top;
    this.height = height / 2 / Math.tan((HALF_FOV * Math.PI) / 180);
    const { camera, lamp } = this;
    camera.aspect = width / height;
    camera.near = this.height - 220;
    camera.far = this.height + 700;
    camera.updateProjectionMatrix();
    uSea.value.z = width + BLEED * 2;
    uSea.value.w = height + BLEED * 2;
    // Shadow camera around the corners of the view, seen from the lamp.
    const reach = (axis: Vector3) => (Math.abs(axis.x) * width) / 2 + (Math.abs(axis.z) * height) / 2 + 50;
    const far = (this.throw = Math.hypot(width, height) / 2 + 120);
    const c = lamp.shadow.camera;
    c.right = reach(ACROSS);
    c.left = -c.right;
    c.top = reach(ALONG);
    c.bottom = -c.top;
    c.near = 1;
    c.far = far * 2;
    c.updateProjectionMatrix();
    this.look((view.left + view.right) / 2, (view.top + view.bottom) / 2);
  }

  /** Distance from the lamp to the middle of the table. */
  private throw = 1;

  /** Slides the table under the camera: same view, other middle. Cheap enough for every frame. */
  look(x: number, z: number) {
    const { lamp, middle } = this;
    middle.x = x;
    middle.z = z;
    // The sheets of sea are cut into cells: they follow by whole cells, or their edges would crawl.
    const { z: width, w: height } = uSea.value;
    const [cellX, cellZ] = [width / quality.sea, height / quality.sea];
    uSea.value.x = Math.round((x - width / 2) / cellX) * cellX;
    uSea.value.y = Math.round((z - height / 2) / cellZ) * cellZ;
    // The same goes for the texels of the shadow map.
    const { left, right, top, bottom } = lamp.shadow.camera;
    const size = quality.shadow || 1;
    const [stepA, stepB] = [(right - left) / size, (top - bottom) / size];
    const a = Math.round((ACROSS.x * x + ACROSS.z * z) / stepA) * stepA;
    const b = Math.round((ALONG.x * x + ALONG.z * z) / stepB) * stepB;
    const c = LAMP.x * x + LAMP.z * z;
    lamp.target.position.set(0, 0, 0).addScaledVector(ACROSS, a).addScaledVector(ALONG, b).addScaledVector(LAMP, c);
    lamp.position.copy(LAMP).multiplyScalar(this.throw).add(lamp.target.position);
    this.shake(0, 0);
  }

  /** Moves the picture by this much, in world units. */
  shake(x: number, y: number) {
    const { camera, middle } = this;
    camera.position.set(middle.x - x, this.height, middle.z - y);
    camera.lookAt(middle.x - x, 0, middle.z - y);
  }

  /** Where a sign held `h` over the table must stand to cover the point (x, z) of the table. */
  over(x: number, z: number, h: number) {
    const k = h / this.height;
    return { x: x + (this.middle.x - x) * k, y: h, z: z + (this.middle.z - z) * k, scale: 1 - k };
  }

  dispose() {
    this.film.dispose();
    this.scene.remove(this.kit.group);
    this.sea.geometry.dispose();
    this.canvas.remove();
    this.renderer.dispose();
  }
}
