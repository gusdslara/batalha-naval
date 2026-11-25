import { useEffect, useRef, useState } from 'react';
import { loadGameAssets, type GameAssets } from '../../game/assets/loadGameAssets';
import { BattleRenderer } from '../../game/renderer/BattleRenderer';
import { usePixiApp } from '../../game/renderer/usePixiApp';
import { useReducedMotion } from '../../ui/useReducedMotion';
import styles from './MenuBackdrop.module.css';

/** Living felt sea behind the menus. It also warms the asset cache so Play starts instantly. */
export function MenuBackdrop() {
  const [assets, setAssets] = useState<GameAssets | null>(null);
  useEffect(() => {
    let active = true;
    loadGameAssets()
      .then((loaded) => active && setAssets(loaded))
      .catch(() => {
        /* the menu works without graphics; the game screen reports and retries failures */
      });
    return () => {
      active = false;
    };
  }, []);
  return <div className={styles.backdrop}>{assets && <Scene assets={assets} />}</div>;
}

function Scene({ assets }: { assets: GameAssets }) {
  const ref = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();
  usePixiApp(ref, (app) => {
    const renderer = new BattleRenderer(app, assets, reducedMotion);
    // The backdrop has no ships: it only changes on the 12 fps stop-motion beat.
    app.ticker.maxFPS = 12;
    const tick = () => renderer.render(1, app.ticker.deltaMS);
    app.ticker.add(tick);
    return {
      resize: (w, h) => renderer.resize(w, h),
      destroy: () => {
        app.ticker.remove(tick);
        renderer.destroy();
      },
    };
  });
  return <div ref={ref} className={styles.scene} />;
}
