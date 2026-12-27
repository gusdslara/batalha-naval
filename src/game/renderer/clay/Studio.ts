import { ACESFilmicToneMapping, BackSide, Color, CylinderGeometry, DirectionalLight, HemisphereLight, Matrix4, Mesh, MeshBasicNodeMaterial, PCFShadowMap, PerspectiveCamera, PlaneGeometry, Quaternion, Scene, Vector3, WebGPURenderer } from 'three/webgpu';
import { mix, mx_noise_float, positionLocal, smoothstep, vec3 } from 'three/tsl';
import { CLAY } from '../palette';
import { clayKit, type ClayKit } from './ClayKit';
import { Film } from './film';
import { uSea, uSeaLift, uSeaWarp } from './material';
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
/** The camera on deck: a wider lens close to the puppets, and how far its set reaches. */
const DECK_FOV = 44;
export const SET_REACH = 1250;
const SEA_LOW = 2700;
const SHADOW_LOW = 210;
const UP = new Vector3(0, 1, 0);
const NORTH = new Vector3(0, 0, -1);

/** A shot from the deck: where the camera stands and what it looks at, in scene units. */
export interface Shot {
  eye: readonly [number, number, number];
  target: readonly [number, number, number];
}

/** The painted board behind the set: haze where it meets the sea, a deep sky above. */
function backdrop() {
  const m = new MeshBasicNodeMaterial({ side: BackSide, depthWrite: false, fog: false });
  const h = positionLocal.y;
  const brushed = mx_noise_float(vec3(positionLocal.x.div(260), h.div(70), positionLocal.z.div(260))).mul(0.035);
  const low = mix(vec3(0.93, 0.86, 0.72), vec3(0.50, 0.74, 0.86), smoothstep(-10, 150, h));
  m.colorNode = mix(low, vec3(0.13, 0.42, 0.74), smoothstep(110, 760, h)).add(brushed);
  const mesh = new Mesh(new CylinderGeometry(SET_REACH + 40, SET_REACH + 40, 1700, 48, 8, true).translate(0, 800, 0), m);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = -1;
  return mesh;
}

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
  /** Width of the picture over its height. */
  get aspect() {
    return this.camera.aspect;
  }
  private readonly lamp = new DirectionalLight(0xffe7cb, 3.7);
  private readonly sea: Mesh;
  private readonly board = backdrop();
  /** 0: the camera hangs over the table. 1: it stands on deck, at `shot`. In between it is on its crane. */
  low = 0;
  shot: Shot = { eye: [0, 100, 100], target: [0, 0, 0] };
  /** Where the camera really is, after the crane: signs turn to it. */
  readonly eye = new Vector3();
  readonly gaze = new Vector3(0, -1, 0);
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
    this.scene.add(this.sea, this.board, this.kit.group, lamp, lamp.target, new HemisphereLight(0xd3e4ff, 0xb98f6c, 1.35));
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
    const { camera } = this;
    camera.aspect = width / height;
    this.lens = -1;
    this.span = { width, height };
    this.look((view.left + view.right) / 2, (view.top + view.bottom) / 2);
  }

  /** Size of the table the camera over it sees. */
  private span = { width: 1, height: 1 };
  /** Distance from the lamp to the middle of the table. */
  private throw = 1;

  /** Slides the table under the camera: same view, other middle. Cheap enough for every frame. */
  look(x: number, z: number) {
    this.middle.x = x;
    this.middle.z = z;
    this.shake(0, 0);
  }

  /** The sheets of sea and the shadows, laid around what the camera sees. */
  private dress() {
    const { lamp, middle, span } = this;
    const low = this.low > 0;
    const [tx, , tz] = this.shot.target;
    // The sheets of sea are cut into cells: they follow by whole cells, or their edges would crawl.
    // From the deck they reach the backdrop, with small cells only around the feet.
    const width = low ? SEA_LOW : span.width + BLEED * 2;
    const height = low ? SEA_LOW : span.height + BLEED * 2;
    const [cx, cz] = low ? [tx, tz] : [middle.x, middle.z];
    uSea.value.z = width;
    uSea.value.w = height;
    uSeaWarp.value = low ? 2.2 : 1;
    uSeaLift.value.set(low ? 0.38 : 1, low ? -6.4 : -15);
    const [cellX, cellZ] = low ? [4, 4] : [width / quality.sea, height / quality.sea];
    uSea.value.x = Math.round((cx - width / 2) / cellX) * cellX;
    uSea.value.y = Math.round((cz - height / 2) / cellZ) * cellZ;
    // Shadow camera around the corners of the view, seen from the lamp; on deck, around the ship.
    const tight = this.low > 0.5;
    const reach = (axis: Vector3) => (tight ? SHADOW_LOW : (Math.abs(axis.x) * span.width) / 2 + (Math.abs(axis.z) * span.height) / 2 + 50);
    this.throw = tight ? SHADOW_LOW + 160 : Math.hypot(span.width, span.height) / 2 + 120;
    const c = lamp.shadow.camera;
    const [right, top] = [reach(ACROSS), reach(ALONG)];
    if (c.right !== right || c.top !== top || c.far !== this.throw * 2) {
      c.right = right;
      c.left = -right;
      c.top = top;
      c.bottom = -top;
      c.near = 1;
      c.far = this.throw * 2;
      c.updateProjectionMatrix();
    }
    // The texels of the shadow map follow by whole steps too.
    const [x, z] = tight ? [tx, tz] : [middle.x, middle.z];
    const size = quality.shadow || 1;
    const [stepA, stepB] = [(right * 2) / size, (top * 2) / size];
    const a = Math.round((ACROSS.x * x + ACROSS.z * z) / stepA) * stepA;
    const b = Math.round((ALONG.x * x + ALONG.z * z) / stepB) * stepB;
    const d = LAMP.x * x + LAMP.z * z;
    lamp.target.position.set(0, 0, 0).addScaledVector(ACROSS, a).addScaledVector(ALONG, b).addScaledVector(LAMP, d);
    lamp.position.copy(LAMP).multiplyScalar(this.throw).add(lamp.target.position);
  }

  private readonly from = { at: new Vector3(), turn: new Quaternion() };
  private readonly to = { at: new Vector3(), turn: new Quaternion() };
  private readonly pose = new Matrix4();
  private lens = -1;

  /** Where the lens is and how it is turned, after crane and knock: what a picture is really taken from. */
  lens3(): { p: [number, number, number]; q: [number, number, number, number] } {
    const { position: p, quaternion: q } = this.camera;
    return { p: [p.x, p.y, p.z], q: [q.x, q.y, q.z, q.w] };
  }

  /** Places the camera, moved by this much (world units of the table) by a knock. */
  shake(x: number, y: number) {
    const { camera, middle, from, to, pose } = this;
    this.dress();
    from.at.set(middle.x - x, this.height, middle.z - y);
    from.turn.setFromRotationMatrix(pose.lookAt(from.at, new Vector3(middle.x - x, 0, middle.z - y), NORTH));
    const t = this.low * this.low * (3 - 2 * this.low);
    if (t > 0) {
      const [ex, ey, ez] = this.shot.eye;
      const [tx, ty, tz] = this.shot.target;
      to.at.set(ex, ey, ez);
      to.turn.setFromRotationMatrix(pose.lookAt(to.at, new Vector3(tx, ty, tz), UP));
      camera.position.lerpVectors(from.at, to.at, t);
      camera.quaternion.slerpQuaternions(from.turn, to.turn, t);
      // A knock from the deck is a small one: the camera is close.
      camera.translateX(-x * 0.12 * t);
      camera.translateY(y * 0.12 * t);
    } else {
      camera.position.copy(from.at);
      camera.quaternion.copy(from.turn);
    }
    if (this.lens !== t) {
      this.lens = t;
      camera.fov = HALF_FOV * 2 + (DECK_FOV - HALF_FOV * 2) * t;
      camera.near = t > 0 ? 5 + (this.height - 225) * (1 - t) ** 3 : this.height - 220;
      camera.far = t > 0 ? 5200 : this.height + 700;
      camera.updateProjectionMatrix();
      this.board.visible = t > 0;
    }
    this.board.position.set(this.shot.target[0], -24, this.shot.target[2]);
    this.eye.copy(camera.position);
    camera.getWorldDirection(this.gaze);
  }

  /**
   * Where a sign held `h` over the table must stand to cover the point (x, z) of the table. From the
   * deck there is no table to cover: the sign hangs over its place and turns to the camera.
   */
  over(x: number, z: number, h: number): { x: number; y: number; z: number; scale: number; turn?: number; roll?: number } {
    if (this.low > 0.5) {
      const { eye, gaze } = this;
      const far = Math.hypot(x - eye.x, z - eye.z);
      return { x, y: h <= 60 ? h : 60 + (h - 60) * 0.3, z, scale: Math.min(5, Math.max(1, far / 240)), turn: Math.atan2(gaze.x, -gaze.z), roll: Math.PI / 2 + Math.asin(Math.max(-1, Math.min(1, gaze.y))) };
    }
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
