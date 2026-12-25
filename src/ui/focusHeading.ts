let firstScreen = true;

/**
 * Attachment for the heading of a full screen. Changing screens removes the focused button, so focus
 * moves to the new heading: keyboard users continue from there and screen readers announce the screen.
 * The first screen after loading is left alone, and so is a control that took focus on its own.
 */
export function focusHeading(node: HTMLElement) {
  node.tabIndex = -1;
  const skip = firstScreen;
  firstScreen = false;
  if (skip) return;
  const timer = setTimeout(() => {
    if (document.activeElement === document.body || !document.activeElement) node.focus({ preventScroll: true });
  });
  return () => clearTimeout(timer);
}
