import type { GameplayConfig } from '../config/gameplay';
import { blastLand, washedOut, wearTower } from './breakage';
import { islandCircle, nearestShore } from './collision';
import { blast, damageEnemy, damagePlayer, spawnProjectile } from './combat';
import { inPlayersSight, lob, loadedAt } from './enemies';
import { angleTo, dist2 } from './math';
import { spawnPickup } from './pickups';
import { healPlayer } from './progress';
import { addScore, advanceObjective, growCombo } from './scoring';
import { clearShot } from './terrain';
import type { Barrel, Site, World } from './types';

/** Height of a fort's gun over the water. */
export const TOWER_GUN = 78;

/** The forts, ports and volcanoes of an arena, as they are when the match starts. */
export function createSites(config: GameplayConfig): Site[] {
  const sites: Site[] = [];
  config.arena.islands.forEach((island, index) => {
    const kind = island.kind;
    if (kind !== 'fort' && kind !== 'port' && kind !== 'volcano') return;
    const { x, y } = islandCircle(island);
    const fort = kind === 'fort';
    sites.push({
      island: index,
      kind,
      x,
      y,
      hp: fort ? config.fort.maxHp : 0,
      maxHp: fort ? config.fort.maxHp : 0,
      cooldown: fort ? loadedAt(config.fort.windup) : kind === 'volcano' ? config.volcano.first : 0,
      stock: kind === 'port' ? config.port.stock : 0,
      active: false,
      carry: 0,
    });
  });
  return sites;
}

/** A barrel of the map or one dropped by the player's ship. */
export function makeBarrel(world: World, x: number, y: number, trail: boolean): Barrel {
  const { armDelay, trailLife } = world.config.barrel;
  return { id: world.nextId++, x, y, trail, armIn: trail ? armDelay : 0, fuse: -1, ttl: trail ? trailLife : Infinity, byPlayer: trail, chain: 0 };
}

/* ------------------------------------------------------------------ forts */

function updateFort(world: World, site: Site, dt: number) {
  if (site.hp <= 0) return;
  const { fort } = world.config;
  const p = world.player;
  const distance = Math.sqrt(dist2(site.x, site.y, p.x, p.y));
  // The gun stands on a tower: it fires over its own walls, but not through what is tall on other islands.
  const reach = fort.weapon.projectileSpeed * fort.weapon.projectileLifetime;
  const canAim = p.alive && distance <= fort.range && inPlayersSight(world, site.x, site.y) && clearShot(world, site.x, site.y, p.x, p.y, reach, TOWER_GUN, site.island);
  const before = site.cooldown;
  const after = before - dt;
  site.cooldown = canAim ? Math.max(0, after) : Math.max(loadedAt(fort.windup), after);
  site.active = canAim && site.cooldown <= fort.windup;
  const angle = angleTo(site.x, site.y, p.x, p.y);
  if (canAim && before > fort.windup && after <= fort.windup) {
    world.events.push({ type: 'aiming', shipId: -(site.island + 1), kind: 'fort', x: site.x, y: site.y, angle, sec: fort.windup });
  }
  if (!canAim || site.cooldown > 0) return;
  site.cooldown = fort.weapon.cooldown;
  site.active = false;
  spawnProjectile(world, 'enemy', 'enemy', -(site.island + 1), site.x, site.y, angle, fort.weapon.projectileSpeed, fort.weapon.projectileLifetime, fort.weapon.damage, 0, TOWER_GUN);
  world.events.push({ type: 'fired', shipId: -(site.island + 1), kind: 'fort', weapon: 'enemy', x: site.x, y: site.y, angle, range: distance });
}

/** A player's shot that meets the tower of a fort wears the fort down. Returns true when it was still standing. */
export function damageFort(world: World, island: number, amount: number, x: number, y: number): boolean {
  const site = world.sites.find((s) => s.island === island && s.kind === 'fort');
  if (!site || site.hp <= 0) return false;
  site.hp = Math.max(0, site.hp - amount);
  world.events.push({ type: 'siteHit', island, x, y, damage: amount, hp: site.hp });
  wearTower(world, island, site.hp / site.maxHp);
  if (site.hp > 0) return true;
  site.active = false;
  world.tally.forts += 1;
  world.events.push({ type: 'fortDestroyed', island, x: site.x, y: site.y });
  growCombo(world);
  addScore(world, world.config.score.fort, 'fort', site.x, site.y, true);
  advanceObjective(world, 'fort');
  // Its chest is washed out on the side of the ship that broke it.
  const at = washedOut(world, site.x, site.y);
  spawnPickup(world, 'chest', at.x, at.y, 0, site.x, site.y);
  return true;
}

/* ------------------------------------------------------------------ ports */

function updatePort(world: World, site: Site, dt: number) {
  const { port, arena } = world.config;
  const harbour = arena.islands[site.island]!.harbour ?? site;
  const p = world.player;
  const inside = p.alive && dist2(p.x, p.y, harbour.x, harbour.y) <= port.radius ** 2;
  const slow = p.speed <= world.build.hull.maxSpeed * port.maxSpeedRatio;
  const working = inside && slow && site.stock > 0 && p.hp < p.maxHp;
  if (working !== site.active) {
    site.active = working;
    const why = working ? undefined : site.stock <= 0 ? 'empty' : p.hp >= p.maxHp ? 'whole' : 'away';
    world.events.push({ type: 'repairing', island: site.island, on: working, ...(why ? { why } : {}) });
  }
  if (!working) return;
  site.carry += port.repairPerSec * dt;
  const whole = Math.min(Math.floor(site.carry), site.stock);
  if (whole <= 0) return;
  site.carry -= whole;
  site.stock -= healPlayer(world, whole, 'port');
}

/* ------------------------------------------------------------------ volcanoes */

function updateVolcano(world: World, site: Site, dt: number) {
  const { volcano, arena } = world.config;
  const before = site.cooldown;
  site.cooldown -= dt;
  if (before > volcano.warningSec && site.cooldown <= volcano.warningSec) {
    site.active = true;
    world.events.push({ type: 'eruptionWarning', island: site.island, x: site.x, y: site.y, sec: volcano.warningSec });
  }
  if (site.cooldown > 0) return;
  site.cooldown = volcano.period;
  site.active = false;
  // A few bombs go for ships in range, friend or foe; the rest fall anywhere around the mountain.
  const inRange = [world.player, ...world.enemies].filter((s) => s.alive && dist2(s.x, s.y, site.x, site.y) <= volcano.range ** 2);
  const foot = islandCircle(arena.islands[site.island]!).radius + volcano.shell.radius;
  for (let i = 0; i < volcano.bombs; i++) {
    const ship = i < volcano.aimed ? inRange[i] : undefined;
    const angle = world.rng() * Math.PI * 2;
    const far = ship ? world.rng() * 90 : foot + world.rng() * Math.max(0, volcano.range - foot);
    const x = (ship?.x ?? site.x) + Math.cos(angle) * far;
    const y = (ship?.y ?? site.y) + Math.sin(angle) * far;
    lob(world, 'volcano', -(site.island + 1), site.x, site.y, x, y, volcano.shell);
  }
  world.events.push({ type: 'erupted', island: site.island, x: site.x, y: site.y, bombs: volcano.bombs });
}

export function updateSites(world: World, dt: number) {
  for (const site of world.sites) {
    if (site.kind === 'fort') updateFort(world, site, dt);
    else if (site.kind === 'port') updatePort(world, site, dt);
    else updateVolcano(world, site, dt);
  }
}

/* ------------------------------------------------------------------ bombs */

/** Bombs come down: everything afloat under one is hit, whoever threw it, and on land they tear up what stands there. */
export function updateShells(world: World, dt: number) {
  if (world.shells.length === 0) return;
  for (const shell of world.shells) {
    shell.left -= dt;
    if (shell.left > 0) continue;
    const cause = shell.source === 'volcano' ? 'lava' : 'shell';
    let hits = 0;
    for (const ship of world.enemies) {
      if (!ship.alive || ship.id === shell.ownerId || dist2(ship.x, ship.y, shell.x, shell.y) > shell.radius ** 2) continue;
      damageEnemy(world, ship, shell.damage, ship.x, ship.y, cause, false);
      hits++;
    }
    const p = world.player;
    if (p.alive && dist2(p.x, p.y, shell.x, shell.y) <= shell.radius ** 2) {
      damagePlayer(world, shell.damage, p.x, p.y, cause);
      hits++;
    }
    for (const barrel of world.barrels) {
      if (barrel.fuse < 0 && dist2(barrel.x, barrel.y, shell.x, shell.y) <= shell.radius ** 2) barrel.fuse = 0;
    }
    world.events.push({ type: 'shellLanded', shellId: shell.id, source: shell.source, x: shell.x, y: shell.y, radius: shell.radius, hits });
    blastLand(world, shell.x, shell.y, shell.radius, world.config.land.blast, false);
    if (hits === 0 && nearestShore(shell.x, shell.y, world.config.arena.islands) > 0) world.events.push({ type: 'splash', x: shell.x, y: shell.y });
  }
  world.shells = world.shells.filter((shell) => shell.left > 0);
}

/* ------------------------------------------------------------------ barrels */

function explode(world: World, barrel: Barrel) {
  const cfg = world.config.barrel;
  const radius = cfg.blastRadius * (barrel.trail ? world.build.blastScale : 1);
  barrel.ttl = 0;
  world.events.push({ type: 'explosion', x: barrel.x, y: barrel.y, radius, source: 'barrel', byPlayer: barrel.byPlayer, chain: barrel.chain });
  // The player's own barrels never hurt the player: a tool that bites its owner is not used twice.
  // Nor do the later barrels of a chain: a cluster that goes off under the bow costs one hit, not four.
  blast(world, barrel.x, barrel.y, radius, cfg.damage, barrel.trail || barrel.chain > 0 ? 0 : cfg.playerDamage, barrel.byPlayer, 'barrel', barrel.chain);
  blastLand(world, barrel.x, barrel.y, radius, world.config.land.blast, barrel.byPlayer);
}

/** Fuses burn down, hulls set barrels off, and the ones the player dropped sink after a while. */
export function updateBarrels(world: World, dt: number) {
  if (world.barrels.length === 0) return;
  const { radius } = world.config.barrel;
  const p = world.player;
  let gone = false;
  for (const barrel of world.barrels) {
    if (barrel.ttl <= 0) continue;
    barrel.armIn = Math.max(0, barrel.armIn - dt);
    barrel.ttl -= dt;
    if (barrel.fuse < 0 && barrel.armIn <= 0) {
      // The player's hull sets off the barrels of the map only; enemy hulls set off both kinds.
      if (!barrel.trail && p.alive && dist2(p.x, p.y, barrel.x, barrel.y) < (p.radius + radius) ** 2) {
        barrel.fuse = 0;
        barrel.byPlayer = true;
      } else {
        for (const ship of world.enemies) {
          if (!ship.alive || dist2(ship.x, ship.y, barrel.x, barrel.y) >= (ship.radius + radius) ** 2) continue;
          barrel.fuse = 0;
          break;
        }
      }
    }
    if (barrel.fuse >= 0) {
      barrel.fuse -= dt;
      if (barrel.fuse <= 0) explode(world, barrel);
    }
    if (barrel.ttl <= 0) gone = true;
  }
  if (gone) world.barrels = world.barrels.filter((barrel) => barrel.ttl > 0);
}
