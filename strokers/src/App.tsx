import React, { useState, useEffect } from 'react';
import { MainMenu } from './components/MainMenu';
import { Game } from './components/Game';
import { Leaderboard } from './components/Leaderboard';
import { GameSettings, GameState, Song } from './types';
import { fetchSongs } from './utils/api';

const DEFAULT_SETTINGS: GameSettings = {
  songCount: 5,
  timePerSong: 10,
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