/**
 * Tiny "captain" policy used by E2E tests to play a real match through the keyboard.
 * It only decides which keys to hold from the observable state; the game rules do the rest.
 */
export interface BotShip { x: number; y: number; heading: number; alive: boolean; kind: string }
export interface BotKeys { forward: boolean; turnLeft: boolean; turnRight: boolean; fireFront: boolean; fireLeft: boolean; fireRight: boolean }

export const wrap = (a: number) => {
  let r = (a + Math.PI) % (Math.PI * 2);
  if (r < 0) r += Math.PI * 2;
  return r - Math.PI;
};

/** `home` is where the bot patrols while nobody is around: the middle of the arena. */
export function decide(player: BotShip, enemies: BotShip[], home: { x: number; y: number }): BotKeys {
  const live = enemies.filter((e) => e.alive);
  const keys: BotKeys = { forward: true, turnLeft: false, turnRight: false, fireFront: false, fireLeft: false, fireRight: false };
  if (live.length === 0) {
    const diff = wrap(Math.atan2(home.y - player.y, home.x - player.x) - player.heading);
    keys.turnLeft = diff < -0.2;
    keys.turnRight = diff > 0.2;
    return keys;
  }
  const target = live.reduce((best, e) => (Math.hypot(e.x - player.x, e.y - player.y) < Math.hypot(best.x - player.x, best.y - player.y) ? e : best));
  const angle = Math.atan2(target.y - player.y, target.x - player.x);
  const diff = wrap(angle - player.heading);
  const distance = Math.hypot(target.x - player.x, target.y - player.y);
  keys.turnLeft = diff < -0.08;
  keys.turnRight = diff > 0.08;
  keys.fireFront = Math.abs(diff) < 0.25 && distance < 480;
  keys.fireLeft = Math.abs(wrap(diff + Math.PI / 2)) < 0.3 && distance < 300;
  keys.fireRight = Math.abs(wrap(diff - Math.PI / 2)) < 0.3 && distance < 300;
  keys.forward = distance > 160;
  return keys;
}
