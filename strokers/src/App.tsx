import React, { useState, useEffect } from 'react';
import { MainMenu } from './components/MainMenu';
import { Game } from './components/Game';
import { Leaderboard } from './components/Leaderboard';
import { GameSettings, GameState, Song } from './types';
import { fetchSongs } from './utils/api';
import { crowd } from './utils/crowd';

const DEFAULT_SETTINGS: GameSettings = {
  songCount: 5,
  timePerSong: 5,
  maxLives: 3,
};

function App() {
  const [view, setView] = useState<GameState>('menu');
  const [settings, setSettings] = useState<GameSettings>(DEFAULT_SETTINGS);
  const [allSongs, setAllSongs] = useState<Song[]>([]);
  const [lastScore, setLastScore] = useState<number | undefined>(undefined);
  const [cleared, setCleared] = useState(false);

  // Preload songs on mount
  useEffect(() => {
    fetchSongs().then(setAllSongs);
  }, []);

  // Pre-show crowd chatter on every screen except the game itself. Browsers
  // block audio until the first click or key press, so start it on one.
  useEffect(() => {
    const unlock = () => crowd.unlock();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  useEffect(() => {
    crowd.setActive(view !== 'playing');
  }, [view]);

  const handleStartGame = () => {
    if (allSongs.length === 0) {
      alert('Loading songs... please wait a moment.');
      return;
    }
    setView('playing');
  };

  const handleGameOver = (score: number, didClear: boolean) => {
    setLastScore(score);
    setCleared(didClear);
    setView('leaderboard');
  };

  return (
    <>
      <div className="scanline" />
      {view === 'menu' && (
        <MainMenu
          settings={settings}
          onSettingsChange={setSettings}
          onStart={handleStartGame}
          onViewLeaderboard={() => {
            setLastScore(undefined);
            setView('leaderboard');
          }}
        />
      )}
      {view === 'playing' && (
        <Game
          allSongs={allSongs}
          settings={settings}
          onGameOver={handleGameOver}
          onExit={() => setView('menu')}
        />
      )}
      {view === 'leaderboard' && (
        <Leaderboard
          currentScore={lastScore}
          cleared={cleared}
          onClose={() => setView('menu')}
          onPlayAgain={handleStartGame}
        />
      )}
    </>
  );
}

export default App;