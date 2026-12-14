import React, { useState, useEffect } from 'react';
import { MainMenu } from './components/MainMenu';
import { Game } from './components/Game';
import { Leaderboard } from './components/Leaderboard';
import { GameSettings, GameState, Song } from './types';
import { fetchSongs } from './utils/api';
import { crowd } from './utils/crowd';
import { RANKED_SETTINGS, RunResult } from './utils/scoring';

const DEFAULT_SETTINGS: GameSettings = {
  songCount: 5,
  timePerSong: 5,
  maxLives: 3,
};

function App() {
  const [view, setView] = useState<GameState>('menu');
  // Custom (free play) settings; ranked games always use RANKED_SETTINGS.
  const [settings, setSettings] = useState<GameSettings>(DEFAULT_SETTINGS);
  const [ranked, setRanked] = useState(true);
  const [allSongs, setAllSongs] = useState<Song[]>([]);
  const [lastResult, setLastResult] = useState<RunResult | undefined>(undefined);
  // Remounts the game on Play again so a fresh run starts.
  const [runId, setRunId] = useState(0);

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

  const handleStartGame = (asRanked: boolean) => {
    if (allSongs.length === 0) {
      alert('Loading songs... please wait a moment.');
      return;
    }
    setRanked(asRanked);
    setRunId((n) => n + 1);
    setView('playing');
  };

  const handleGameOver = (result: RunResult) => {
    setLastResult(result);
    setView('leaderboard');
  };

  return (
    <>
      <div className="scanline" />
      {view === 'menu' && (
        <MainMenu
          settings={settings}
          onSettingsChange={setSettings}
          onStartRanked={() => handleStartGame(true)}
          onStartCustom={() => handleStartGame(false)}
          onViewLeaderboard={() => {
            setLastResult(undefined);
            setView('leaderboard');
          }}
        />
      )}
      {view === 'playing' && (
        <Game
          key={runId}
          allSongs={allSongs}
          settings={ranked ? RANKED_SETTINGS : settings}
          onGameOver={handleGameOver}
          onExit={() => setView('menu')}
        />
      )}
      {view === 'leaderboard' && (
        <Leaderboard
          result={lastResult}
          onClose={() => setView('menu')}
          onPlayAgain={() => handleStartGame(ranked)}
        />
      )}
    </>
  );
}

export default App;