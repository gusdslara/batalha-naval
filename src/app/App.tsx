import { useEffect } from 'react';
import { MainMenu } from '../features/menu/MainMenu';
import { MenuBackdrop } from '../features/menu/MenuBackdrop';
import { OptionsScreen } from '../features/options/OptionsScreen';
import { GameScreen } from '../features/game/GameScreen';
import { ResultScreen } from '../features/result/ResultScreen';
import { OutboxSync } from '../features/records/OutboxSync';
import { audio } from '../game/audio/AudioEngine';
import { FeltBoilFilter } from '../ui/FeltBoilFilter';
import { useApp } from './appState';
import styles from './App.module.css';

export function App() {
  const { screen } = useApp();

  useEffect(() => {
    // Browsers only allow audio after a user gesture.
    const unlock = () => audio.unlock();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  return (
    <div className={styles.app}>
      <FeltBoilFilter />
      <OutboxSync />
      {screen === 'game' ? (
        <GameScreen />
      ) : (
        <>
          <MenuBackdrop />
          <main className={styles.overlay}>
            {screen === 'options' ? <OptionsScreen /> : screen === 'result' ? <ResultScreen /> : <MainMenu />}
          </main>
        </>
      )}
    </div>
  );
}
