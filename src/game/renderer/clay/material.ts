import { DataTexture, LinearFilter, LinearMipmapLinearFilter, MeshPhysicalNodeMaterial, PhysicalLightingModel, RepeatWrapping, RGBAFormat, type Node, type Texture } from 'three/webgpu';
import {
  attribute, cross, dFdx, dFdy, diffuseColor, float, floor, fract, hash, mix, mx_noise_float, mx_noise_vec3, normalGeometry, normalView, output, positionGeometry, positionView, positionViewDirection,
  sin, smoothstep, sqrt, step, texture, transformNormalToView, uniform, varying, vec2, vec3, vec4,
} from 'three/tsl';

/** Edge of the fingerprint tile in texels. */
export const SKIN_SIZE = 512;

export function skinTexture(pixels: Uint8Array<ArrayBuffer>, size = SKIN_SIZE): Texture {
  const t = new DataTexture(pixels, size, size, RGBAFormat);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** Number of the pose on the animator's table: changes 12 times a second. */
export const uTake = uniform(0);
/** 1 lets surfaces boil between takes, 0 keeps them still. */
export const uAlive = uniform(1);
/** Visible part of the stage plus bleed: left, top, width, height. */
export const uSea = uniform(vec4(0, 0, 1, 1));
/** 1 cuts the sea into even cells; above it the cells crowd around the middle, for a camera that stands in it. */
export const uSeaWarp = uniform(1);
/** How high the sheets of sea stand, and where they lie: flatter when the camera stands among them. */
export const uSeaLift = uniform(vec2(1, -15));

/** Light that creeps around the form, deeper in colour where it does: wax, not plastic. */
const WRAP = 0.36;
class ClayLighting extends PhysicalLightingModel {
  override direct(input: Parameters<PhysicalLightingModel['direct']>[0], builder: Parameters<PhysicalLightingModel['direct']>[1]) {
    super.direct(input, builder);
    const facing = normalView.dot(input.lightDirection as Node<'vec3'>);
    const extra = facing.add(WRAP).div(1 + WRAP).clamp().sub(facing.clamp());
    const deep = mix(diffuseColor.rgb, diffuseColor.rgb.mul(diffuseColor.rgb).mul(1.6), 0.65);
    (input.reflectedLight.directDiffuse as Node<'vec3'> & { addAssign: (n: Node) => void }).addAssign(deep.mul(input.lightColor as Node<'vec3'>).mul(extra).mul(1 / Math.PI));
  }
}

class ClayMaterial extends MeshPhysicalNodeMaterial {
  static override get type() {
    return 'ClayMaterial';
  }
  override setupLightingModel() {
    return new ClayLighting(this.useClearcoat, this.useSheen);
  }
}

/** The tile is picked up and put down again between two takes. */
const jump = vec2(hash(uTake.add(0.5)), hash(uTake.add(9.5))).sub(0.5).mul(0.012).mul(uAlive);

const rotated = (q: Node<'vec4'>, v: Node<'vec3'>) => v.add(cross(q.xyz, cross(q.xyz, v).add(v.mul(q.w))).mul(2));

/** Surface answers shared by props and sea. */
function finish(m: ClayMaterial, base: Node<'vec3'>, skin: Node<'vec4'>, open: Node<'float'>, rough: Node<'float'>, glow: Node<'float'>) {
  const cavity = smoothstep(0.2, 0.62, skin.z);
  const shaded = base.mul(mix(float(0.8), float(1.04), cavity)).mul(mix(float(0.52), float(1), open));
  m.colorNode = shaded;
  m.roughnessNode = rough.add(skin.w.sub(0.5).mul(0.5)).clamp(0.3, 0.95);
  m.aoNode = mix(float(0.65), float(1), cavity).mul(mix(float(0.4), float(1), open));
  const rim = normalView.dot(positionViewDirection).clamp().oneMinus().pow(2.5);
  m.emissiveNode = base.mul(base).mul(rim).mul(0.16).add(shaded.mul(glow));
  // Steep little edges can throw one blinding pixel; clay never shines like that.
  m.outputNode = vec4(output.rgb.clamp(0, 1.8), output.a);
}

/** Product of two turns: first b, then a. */
const turns = (a: Node<'vec4'>, b: Node<'vec4'>) => vec4(a.xyz.mul(b.w).add(b.xyz.mul(a.w)).add(cross(a.xyz, b.xyz)), a.w.mul(b.w).sub(a.xyz.dot(b.xyz)));
const NO_TURN = vec4(0, 0, 0, 1);

/** Edge of the tile a puppet wears, in texels, and its seed and prints for the kiln (the second byte names the style). */
export const PUPPET_SKIN = { size: 1024, seed: 47, prints: 11 | (1 << 8) } as const;
/** Units of the table that one tile of the puppet skin covers: a thumbprint is then a third of a pirate's face, as on a real puppet. */
export const THUMB_PRINT = 12.5;
/** From the deck the set is seen at the size of the puppets: within this distance of the lens it wears their skin, beyond the second one that of the table. */
const NEAR_SKIN = [130, 300] as const;

export interface ClayLook {
  /** The tile seen from over the table, and the units one of it covers. Left out, the piece only ever wears the skin of a puppet. */
  wide?: { skin: Texture; print: number };
  /** The tile at the size of a thumb. */
  thumb: Texture;
  /** The piece has joints (see `Bend` in Pieces). */
  bends?: boolean;
}

/**
 * Every prop of the game wears this material. Pieces are instances with their own place, turn,
 * size, tint and hand (see Pieces); what they are made of is painted on the vertices.
 */
export function clayMaterial({ wide, thumb, bends = false }: ClayLook) {
  const m = new ClayMaterial({ metalness: 0 });
  const place = attribute<'vec4'>('iPlace', 'vec4');
  const spin = attribute<'vec4'>('iSpin', 'vec4');
  const size = attribute<'vec4'>('iSize', 'vec4');
  const tint = attribute<'vec4'>('iTint', 'vec4');
  const paint = attribute<'vec4'>('color', 'vec4');

  const form = positionGeometry.mul(size.xyz);
  const normal = normalGeometry.div(size.xyz).normalize();
  const hand = place.w.mul(vec3(3.17, 1.91, 2.53));

  // A limb is one roll of clay over a wire: below a joint everything turns about it, and the clay in between gives.
  let bent: Node<'vec3'> = form;
  let turned: Node<'vec4'> = spin;
  let faced: Node<'vec3'> = normal;
  let fold: Node<'vec3'> | null = null;
  if (bends) {
    const first = attribute<'vec4'>('iBend', 'vec4');
    const second = attribute<'vec4'>('iAnkle', 'vec4');
    const joint = attribute<'vec4'>('iJoint', 'vec4');
    const down = form.y.negate();
    const w1 = smoothstep(joint.x.sub(joint.y), joint.x.add(joint.y), down);
    const w2 = smoothstep(joint.z.sub(joint.w), joint.z.add(joint.w), down);
    const r1 = mix(NO_TURN, first, w1).normalize();
    const r2 = mix(NO_TURN, second, w2).normalize();
    const j1 = vec3(0, joint.x.negate(), 0);
    const j2 = vec3(0, joint.z.negate(), 0);
    // How far the joint is bent (0 straight, about 0.7 folded right over), and which side of the limb is inside the fold.
    const given = first.w.abs().oneMinus();
    const hinge = first.xyz.div(first.xyz.length().max(1e-4));
    const inside = normal.dot(vec3(hinge.z, 0, hinge.x.negate())).max(0);
    const middle = w1.mul(w1.oneMinus()).mul(4);
    // The clay that is pushed out of the fold has to go somewhere: the joint gets thicker all round.
    const swollen = form.add(vec3(normal.x, 0, normal.z).mul(middle).mul(given).mul(joint.y).mul(0.3));
    bent = j1.add(rotated(r1, j2.add(rotated(r2, swollen.sub(j2))).sub(j1)));
    const both = turns(r1, r2);
    faced = rotated(both, normal);
    turned = turns(spin, both);
    fold = vec3(down.sub(joint.x).div(joint.y), inside.mul(given), middle.mul(given));
  }
  // Fingers never put the clay back exactly as it was.
  const grain = wide ? 11 : 2.6;
  const boil = mx_noise_float(form.div(grain).add(hand).add(uTake.mul(vec3(1.7, 2.3, 1.1)))).mul(size.w).mul(uAlive);
  m.positionNode = rotated(spin, bent.add(faced.mul(boil))).add(place.xyz);

  const p = varying(form, 'vClay');
  const n = varying(normal, 'vClayNormal');
  const q = varying(turned, 'vClaySpin');
  const own = varying(vec2(fract(place.w.mul(0.371)), fract(place.w.mul(0.617))), 'vClayHand').add(jump);

  // The skin of a thumb, laid on from three sides so that it never smears down a wall.
  const weight = n.abs().pow(4);
  const share = weight.div(weight.x.add(weight.y).add(weight.z));
  const top = texture(thumb, p.xz.div(THUMB_PRINT).add(own));
  const front = texture(thumb, p.zy.div(THUMB_PRINT).add(own.yx));
  const side = texture(thumb, p.xy.div(THUMB_PRINT).add(own).add(0.37));
  const fine = top.mul(share.y).add(front.mul(share.x)).add(side.mul(share.z));
  const dent = (tile: Node<'vec4'>) => tile.xy.mul(2).sub(1);
  const [dt, df, ds] = [dent(top), dent(front), dent(side)];
  const fineSlope = vec3(dt.x, 0, dt.y).mul(share.y).add(vec3(0, df.y, df.x).mul(share.x)).add(vec3(ds.x, ds.y, 0).mul(share.z)).mul(1.5);

  let tile: Node<'vec4'> = fine;
  let slope: Node<'vec3'> = fineSlope;
  let near: Node<'float'> = float(1);
  if (wide) {
    const { skin, print } = wide;
    const above = texture(skin, p.xz.div(print).add(own));
    const beside = texture(skin, vec2(p.x.add(p.z), p.y).div(print).add(own));
    const up = smoothstep(0.35, 0.75, n.y.abs());
    const far = mix(beside, above, up);
    const farSlope = far.xy.mul(2).sub(1).mul(1.25);
    // Over the table nothing is nearer than its height: there the skin is exactly the wide one.
    near = smoothstep(NEAR_SKIN[1], NEAR_SKIN[0], positionView.z.negate());
    tile = mix(far, fine, near);
    slope = mix(mix(vec3(farSlope.x, farSlope.y, 0), vec3(farSlope.x, 0, farSlope.y), up), fineSlope, near);
  }
  let pressed: Node<'vec3'> = n.add(slope);
  let open: Node<'float'> = varying(paint.w, 'vClayOpen');
  if (fold) {
    const f = varying(fold, 'vClayFold');
    // Inside the fold the clay creases: one deep line at the joint and smaller ones beside it, deeper the further it is bent.
    const crease = f.x.mul(f.x).mul(-5).exp();
    const ripple = sin(f.x.mul(5.2)).mul(f.x.mul(f.x).mul(-0.7).exp());
    pressed = pressed.add(vec3(0, 1, 0).mul(ripple).mul(f.y).mul(1.1));
    open = open.mul(crease.mul(f.y).mul(0.75).oneMinus());
  }
  m.normalNode = transformNormalToView(rotated(q.normalize(), pressed.normalize()));

  const dye = varying(paint.xyz.mul(tint.xyz), 'vClayTint');
  // Two lumps of nearly the same colour, kneaded together and never quite one: veins, and dust that the clay picked up.
  const swirl = mx_noise_vec3(p.div(2.4).add(own.x.mul(40)));
  const pale = smoothstep(0.8, 0.985, sin(p.y.mul(2.3).add(p.x.mul(0.9)).add(swirl.x.mul(6.5)).add(own.x.mul(50)))).mul(smoothstep(-0.25, 0.25, swirl.y));
  const deep = smoothstep(0.86, 0.99, sin(p.x.mul(1.9).sub(p.z.mul(1.3)).add(swirl.z.mul(5.5)).add(own.y.mul(50)))).mul(smoothstep(-0.2, 0.3, swirl.x.negate()));
  const grid = p.mul(7);
  const cell = floor(grid);
  const chance = hash(cell.x.add(cell.y.mul(57)).add(cell.z.mul(113)).add(200000).add(floor(own.x.mul(977))));
  const dot = smoothstep(0.3, 0.1, fract(grid).sub(0.5).length());
  const dust = step(0.986, chance).mul(step(chance, 0.996)).mul(dot);
  const crumb = step(0.996, chance).mul(dot);
  const veined = dye.mul(pale.mul(0.17).sub(deep.mul(0.14)).mul(near).add(1)).add(pale.mul(near).mul(0.014));
  const kneaded = mix(veined.mul(dust.mul(near).mul(0.4).oneMinus()), vec3(0.82, 0.8, 0.74), crumb.mul(near).mul(0.45));
  let base: Node<'vec3'>;
  if (wide) {
    const marble = mx_noise_float(p.div(30).add(mx_noise_vec3(p.div(52)).mul(1.4)).add(own.x.mul(40)));
    base = kneaded.mul(marble.mul(0.09).add(1));
  } else base = kneaded.mul(swirl.y.mul(0.06).add(1));
  // Oil from the fingers: where they have been it shines a little more.
  const sheen = swirl.z.mul(0.07).mul(near);
  finish(m, base, tile, open, float(wide ? 0.6 : 0.6).sub(sheen), varying(tint.w, 'vClayGlow'));
  return m;
}

/* ------------------------------------------------------------------ sea */

/** Distance between two rolled sheets of sea, and how high their lips stand. */
const SHEET = 96;
const LIP = 0.17;

/** Sheets of blue clay laid over each other like tiles; every few takes somebody nudges them. */
export function seaMaterial(plain: Texture, printed: Texture) {
  const m = new ClayMaterial({ metalness: 0 });
  const pose = floor(uTake.div(2)).mod(8).mul(uAlive).mul(Math.PI / 4);

  const sheet = (at: Node<'vec2'>) => {
    // Warped along both axes: every sheet is cut by hand, some wide and some narrow, and they never cross.
    const wobble = sin(at.x.mul(0.0105)).mul(20).add(sin(at.x.mul(0.026).add(1.3)).mul(9))
      .add(sin(at.x.mul(0.0043).add(at.y.mul(0.011))).mul(22))
      .add(sin(at.y.mul(0.019).sub(at.x.mul(0.0071)).add(2.1)).mul(13));
    const s = at.y.add(wobble).div(SHEET);
    const row = floor(s);
    const f = fract(s);
    const way = fract(row.mul(0.5)).greaterThan(0.25).select(float(1), float(-1));
    const slide = at.x.add(sin(pose.add(row.mul(1.9))).mul(5));
    // The belly of the lip travels: eight poses, then the same again.
    const swell = sin(slide.mul(0.031).add(row.mul(2.1)).add(pose.mul(way))).mul(0.5).add(0.5);
    const rolled = sin(at.x.mul(0.013).add(row.mul(3.7))).mul(0.5).add(sin(at.x.mul(0.041).add(row.mul(1.3))).mul(0.28)).mul(0.36).add(1).mul(LIP);
    const edge = rolled.oneMinus();
    const back = f.div(edge).clamp().pow(1.7);
    const over = f.sub(edge).div(rolled).clamp();
    const lip = sqrt(over.mul(over).oneMinus().max(0));
    const height = f.lessThan(edge).select(back, lip).mul(swell.mul(6).add(8)).add(sin(pose.add(row)).mul(0.35));
    return { row, f, s, swell, height, edge };
  };

  const cell = positionGeometry.xz.mul(2).sub(1);
  const at = uSea.xy.add(cell.abs().pow(uSeaWarp).mul(cell.sign()).mul(0.5).add(0.5).mul(uSea.zw));
  m.positionNode = vec3(at.x, sheet(at).height.mul(uSeaLift.x).add(uSeaLift.y), at.y);

  const p = varying(at, 'vSea');
  const here = sheet(p);
  const step = 1.4;
  const dx = sheet(p.add(vec2(step, 0))).height.sub(here.height).div(step).clamp(-0.5, 0.5);
  const dz = sheet(p.add(vec2(0, step))).height.sub(here.height).div(step).clamp(-1.5, 1.5);
  const own = vec2(fract(here.row.mul(0.37)), fract(here.row.mul(0.61))).add(jump);
  // The tile jumps from sheet to sheet: its sharpness must come from the table, not from that jump.
  const [across, along] = [dFdx(p), dFdy(p)];
  const fine = texture(plain, p.div(210).add(own)).grad(across.div(210), along.div(210));
  const wide = texture(plain, p.yx.div(460).add(own.yx)).grad(across.yx.div(460), along.yx.div(460));
  const prints = texture(printed, p.div(230).add(own)).grad(across.div(230), along.div(230));
  // Prints only here and there: everywhere they would be wallpaper.
  const touched = smoothstep(0.05, 0.4, mx_noise_float(vec3(p.div(170), here.row.mul(3.1))));
  const skin = mix(fine, prints, touched);
  const slope = skin.xy.mul(2).sub(1).mul(1.05).add(wide.xy.mul(2).sub(1).mul(0.3));
  m.normalNode = transformNormalToView(vec3(dx.negate().add(slope.x), 1, dz.negate().add(slope.y)).normalize());

  const tone = fract(here.row.mul(0.381966));
  const deep = mix(vec3(0.010, 0.145, 0.33), vec3(0.018, 0.255, 0.43), tone);
  const pale = vec3(0.24, 0.62, 0.70);
  // The lip is another, paler clay, rolled onto the edge of the sheet.
  const crest = smoothstep(-0.075, -0.03, here.f.sub(here.edge).add(mx_noise_float(vec3(p.div(26), here.row)).mul(0.045))).mul(here.swell.mul(0.5).add(0.26));
  // Two blues that were kneaded together and rolled out: streaks along the sheet.
  const marble = mx_noise_float(vec3(p.x.div(120), here.s.mul(3), here.row));
  // They bend with the edge of the sheet, for that is the way it was rolled.
  const streak = smoothstep(-0.05, 0.5, mx_noise_float(vec3(p.x.div(210).add(17), here.s.mul(3.4), here.row.mul(1.7))));
  const kneaded = mix(deep, mix(deep, pale, 0.17), streak);
  const base = mix(kneaded, pale, crest).mul(marble.mul(0.16).add(1));
  // A sheet lies in the shade of the lip above it.
  // Both sides of the joint fall into the dark: a crease, without jagged pixels where the sheet ends.
  const open = smoothstep(-0.02, 0.17, here.f).mul(smoothstep(0.93, 1, here.f).oneMinus());
  finish(m, base, skin, open, float(0.56), float(0));
  return m;
}
