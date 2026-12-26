/**
 * Draws the generated sea of a seed as an SVG, to look at what the generator makes. Not part of the build.
 *   bun scripts/map-preview.ts [seed=1] [out=map.svg]
 * Islands with the true outline of every sheet and the things that stand on them, forts in red with their range, ports in blue with their harbour, the volcano with
 * its range; barrels and chests; the start with a landscape and a portrait view around it, and the
 * ring where enemies appear.
 */
import { planView, planWorld } from '../src/game/config/arena';
import { DEFAULT_GAMEPLAY } from '../src/game/config/gameplay';
import { lieOf, worldX, worldY } from '../src/game/simulation/collision';
import { CELL } from '../src/game/simulation/landform';
import { createLand } from '../src/game/simulation/terrain';

const seed = Number(process.argv[2] ?? 1);
const out = process.argv[3] ?? 'map.svg';
const arena = planWorld(seed);
const { fort, port, volcano, spawn } = DEFAULT_GAMEPLAY;
const stroke = { fort: '#c0392b', port: '#1b4f72', volcano: '#5a3a34' };
const hex = (color: number) => '#' + color.toString(16).padStart(6, '0');
const ring = (x: number, y: number, r: number, color: string) => '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="none" stroke="' + color + '" stroke-width="3" stroke-dasharray="12 12"/>';

const parts: string[] = ['<rect width="' + arena.width + '" height="' + arena.height + '" fill="#3b8fc2"/>'];
for (const { form, things, island: index } of createLand(arena)) {
  const island = arena.islands[index]!;
  const lie = lieOf(island);
  const { cx, cy } = lie;
  const { kind } = island;
  // One square per node of the grid the rules use: what is painted here is what stops a ship.
  form.face.forEach((face, k) => {
    if (face === 255) return;
    const [x, z] = [form.x0 + (k % form.cols) * CELL, form.z0 + Math.floor(k / form.cols) * CELL];
    parts.push('<circle cx="' + Math.round(worldX(lie, x, z)) + '" cy="' + Math.round(worldY(lie, x, z)) + '" r="5.6" fill="' + hex(form.sheets[face]!.color) + '"/>');
  });
  for (const thing of things) if (thing.radius > 0) parts.push('<circle cx="' + Math.round(thing.x) + '" cy="' + Math.round(thing.y) + '" r="' + thing.radius + '" fill="none" stroke="#222" stroke-width="2"/>');
  parts.push('<text x="' + cx + '" y="' + (cy + 12) + '" font-size="40" text-anchor="middle">' + kind + '</text>');
  if (island.harbour) parts.push(ring(island.harbour.x, island.harbour.y, port.radius, stroke.port));
  if (kind === 'fort') parts.push(ring(cx, cy, fort.range, stroke.fort));
  if (kind === 'volcano') parts.push(ring(cx, cy, volcano.range, '#5a3a34'));
}
for (const prop of arena.props ?? []) {
  parts.push(prop.kind === 'barrel' ? '<circle cx="' + prop.x + '" cy="' + prop.y + '" r="14" fill="#7b3f00"/>' : '<rect x="' + (prop.x - 20) + '" y="' + (prop.y - 16) + '" width="40" height="32" fill="#f1c40f" stroke="#000" stroke-width="3"/>');
}
const { x, y } = arena.playerSpawn;
parts.push('<circle cx="' + x + '" cy="' + y + '" r="22" fill="#1f3fbf"/>', ring(x, y, spawn.ring.min, '#000000'));
for (const [screen, color] of [[{ width: 1280, height: 720 }, '#ffffff'], [{ width: 390, height: 844 }, '#ffff00']] as const) {
  const view = planView(screen);
  parts.push('<rect x="' + (x - view.width / 2) + '" y="' + (y - view.height / 2) + '" width="' + view.width + '" height="' + view.height + '" fill="none" stroke="' + color + '" stroke-width="4"/>');
}
await Bun.write(out, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + arena.width + ' ' + arena.height + '" width="900" height="900">' + parts.join('') + '</svg>');
console.log(out + ': seed ' + seed + ', ' + arena.islands.length + ' islands, ' + (arena.props ?? []).length + ' props');
