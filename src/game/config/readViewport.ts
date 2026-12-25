import type { ViewportInfo } from './controlLayout';

/** Devices that get touch controls. Every stylesheet and test uses this same query. */
export const TOUCH_QUERY = '(pointer: coarse), (hover: none)';

/** The screen as the layout sees it: canvas size, safe-area insets and whether fingers steer. */
export function readViewport(width: number, height: number): ViewportInfo {
  const probe = document.createElement('div');
  probe.style.cssText =
    'position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
  document.body.append(probe);
  const style = getComputedStyle(probe);
  const px = (value: string) => parseFloat(value) || 0;
  const insets = { top: px(style.paddingTop), right: px(style.paddingRight), bottom: px(style.paddingBottom), left: px(style.paddingLeft) };
  probe.remove();
  return { width, height, insets, touch: matchMedia(TOUCH_QUERY).matches };
}
