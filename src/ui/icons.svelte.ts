/** HUD and control icons from the provided UI pack, pressed out of clay after startup (see ui/clay/skins.ts). */
/** Our own sign, photographed from the menu: the one in the pack carries another name. */
import title from '../assets/title.webp';
import iconHeart from '../../assets/png/default/ui/hud/icon_heart.png';
import iconScore from '../../assets/png/default/ui/hud/icon_score.png';
import iconTime from '../../assets/png/default/ui/hud/icon_time.png';
import iconPause from '../../assets/png/default/ui/controls/icon_pause.png';
import iconForward from '../../assets/png/default/ui/controls/icon_forward.png';
import iconTurnLeft from '../../assets/png/default/ui/controls/icon_turn_left.png';
import iconTurnRight from '../../assets/png/default/ui/controls/icon_turn_right.png';
import iconFireFront from '../../assets/png/default/ui/controls/icon_fire_front.png';
import iconFireLeft from '../../assets/png/default/ui/controls/icon_fire_left.png';
import iconFireRight from '../../assets/png/default/ui/controls/icon_fire_right.png';
import { glyphs } from './glyphs';

/** Original art: the stencil for the clay version, and the fallback if baking fails. */
export const packArt = {
  title,
  iconHeart,
  iconScore,
  iconTime,
  iconPause,
  iconForward,
  iconTurnLeft,
  iconTurnRight,
  iconFireFront,
  iconFireLeft,
  iconFireRight,
  iconDash: glyphs.dash,
  iconJump: glyphs.jump,
  iconUse: glyphs.hand,
  iconSwap: glyphs.swap,
  iconAim: glyphs.crosshair,
  iconWheel: glyphs.shipWheel,
  iconCamera: glyphs.video,
  iconLeave: glyphs.logOut,
  iconHammer: glyphs.hammer,
  iconWater: glyphs.droplets,
  iconCheck: glyphs.check,
  iconSword: glyphs.sword,
  iconGuard: glyphs.guard,
  iconDodge: glyphs.chevrons,
  iconRope: glyphs.grapnel,
  iconAnchor: glyphs.anchor,
  iconShovel: glyphs.shovel,
  iconChest: glyphs.package,
  iconBoat: glyphs.sailboat,
  fxRapid: glyphs.zap,
  fxShield: glyphs.shield,
  cardTwinBow: iconFireFront,
  cardHotShot: glyphs.flame,
  cardFastReload: glyphs.reload,
  cardFullBattery: iconFireLeft,
  cardHull: glyphs.shieldPlus,
  cardSails: glyphs.sailboat,
  cardRam: glyphs.dash,
  cardTrailBarrel: iconFireRight,
  cardMagnet: glyphs.magnet,
  cardCarpenter: glyphs.hammer,
  cardPatchUp: glyphs.bandage,
  cardBounty: glyphs.coins,
};
export type ArtName = keyof typeof packArt;
export type IconName = Exclude<ArtName, 'title'>;

/** One transparent pixel: keeps the layout still for the moment before the clay art is ready. */
const BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

/** Reactive: each entry is swapped in as soon as its clay version is baked. */
export const icons = $state(Object.fromEntries(Object.keys(packArt).map((name) => [name, BLANK])) as Record<ArtName, string>);
