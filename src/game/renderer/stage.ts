/** Logical arena size. The simulation works in these units; the renderer letterboxes them to the canvas. */
export const WORLD_WIDTH = 1280;
export const WORLD_HEIGHT = 720;

/** Stop-motion beat: visuals are presented at 12 fps ("on twos") while the simulation runs at a fixed 60 Hz. */
export const PRESENT_FPS = 12;

export function fitWorld(viewWidth: number, viewHeight: number) {
  const scale = Math.min(viewWidth / WORLD_WIDTH, viewHeight / WORLD_HEIGHT);
  return {
    scale,
    x: (viewWidth - WORLD_WIDTH * scale) / 2,
    y: (viewHeight - WORLD_HEIGHT * scale) / 2,
  };
}
