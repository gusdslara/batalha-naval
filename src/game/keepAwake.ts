/** Keeps the screen lit while a match runs: with a gamepad nobody touches it. Returns the way to let go. */
export function keepAwake(): () => void {
  let lock: WakeLockSentinel | null = null;
  let over = false;
  const hold = async () => {
    if (over || document.visibilityState !== 'visible') return;
    try {
      lock = (await navigator.wakeLock?.request('screen')) ?? null;
      if (over) void lock?.release();
    } catch {
      // Low battery or no permission: the screen follows the system.
    }
  };
  // The browser takes the lock away whenever the tab is hidden.
  const onVisibility = () => void hold();
  document.addEventListener('visibilitychange', onVisibility);
  void hold();
  return () => {
    over = true;
    document.removeEventListener('visibilitychange', onVisibility);
    void lock?.release().catch(() => {});
  };
}
