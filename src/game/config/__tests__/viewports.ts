import type { Insets, ViewportInfo } from '../controlLayout';

const NONE: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
const view = (width: number, height: number, touch: boolean, insets = NONE): ViewportInfo => ({ width, height, touch, insets });

/** Real and extreme screens: every arena and control test runs over all of them. */
export const VIEWPORTS: ReadonlyArray<readonly [string, ViewportInfo]> = [
  ...([[1280, 720], [1440, 900], [1440, 810], [1920, 1080], [2100, 900], [3440, 1440], [5120, 1440], [900, 900], [1080, 1920], [800, 450], [700, 900], [1000, 800]] as const)
    .map(([w, h]) => [`desktop ${w}x${h}`, view(w, h, false)] as const),
  ...([[280, 653], [320, 568], [360, 640], [640, 360], [568, 320], [480, 320], [390, 844], [844, 390], [344, 882], [360, 880], [880, 360], [863, 360], [412, 915], [915, 412], [600, 600], [740, 600], [820, 1180], [1180, 820], [1024, 1366], [1366, 1024], [1024, 768], [768, 1024], [884, 1104], [360, 740], [740, 360]] as const)
    .map(([w, h]) => [`touch ${w}x${h}`, view(w, h, true)] as const),
  ['notch 390x844', view(390, 844, true, { top: 47, right: 0, bottom: 34, left: 0 })],
  ['notch 844x390', view(844, 390, true, { top: 0, right: 47, bottom: 21, left: 47 })],
  ['notch 430x932', view(430, 932, true, { top: 59, right: 0, bottom: 34, left: 0 })],
  ['notch 932x430', view(932, 430, true, { top: 0, right: 59, bottom: 21, left: 59 })],
  ['notch 667x375', view(667, 375, true, { top: 0, right: 44, bottom: 21, left: 44 })],
];
