import React, { useState, useEffect, useRef } from 'react';
import { Song, GameSettings } from '../types';
import { getRandomSongs, getDistractors } from '../utils/api';
import { StrokesLogo } from './StrokesLogo';

interface GameProps {
  allSongs: Song[];
  settings: GameSettings;
  onGameOver: (score: number) => void;
  onExit: () => void;
}

export const Game: React.FC<GameProps> = ({ allSongs, settings, onGameOver, onExit }) => {
  const [gameSongs, setGameSongs] = useState<Song[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(settings.maxLives);

  const [displayTime, setDisplayTime] = useState(settings.timePerSong);
  const [progress, setProgress] = useState(100);

  const [options, setOptions] = useState<Song[]>([]);
  const [gameState, setGameState] = useState<'loading' | 'countdown' | 'playing' | 'feedback'>('loading');
  const [feedback, setFeedback] = useState<'correct' | 'wrong' | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [startCountdown, setStartCountdown] = useState(3);
  const [earnedPts, setEarnedPts] = useState(0);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const startTimeRef = useRef<number | null>(null);
  const durationRef = useRef(settings.timePerSong * 1000);
  const livesRef = useRef(settings.maxLives);
  const scoreRef = useRef(0);

  useEffect(() => {
    livesRef.current = lives;
  }, [lives]);

  useEffect(() => {
    scoreRef.current = score;
  }, [score]);

  useEffect(() => {
    if (allSongs.length > 0) {
      const selected = getRandomSongs(allSongs, settings.songCount);
      setGameSongs(selected);
      setGameState('countdown');
    }
  }, [allSongs, settings.songCount]);

  useEffect(() => {
    if (gameState === 'countdown') {
      if (startCountdown > 0) {
        const timer = setTimeout(() => setStartCountdown((c) => c - 1), 1000);
        return () => clearTimeout(timer);
      }
      setGameState('playing');
    }
  }, [gameState, startCountdown]);

  useEffect(() => {
    if (gameSongs.length > 0 && currentIndex < gameSongs.length) {
      const current = gameSongs[currentIndex];
      const distractors = getDistractors(allSongs, current, 3);
      const allOptions = [...distractors, current].sort(() => 0.5 - Math.random());
      setOptions(allOptions);

      setDisplayTime(settings.timePerSong);
      setProgress(100);
      setFeedback(null);
      setSelectedId(null);
      setEarnedPts(0);

      startTimeRef.current = null;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    }
  }, [currentIndex, gameSongs, allSongs, settings.timePerSong]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const handlePlay = () => {
      if (gameState !== 'playing') return;

      startTimeRef.current = Date.now();
      durationRef.current = settings.timePerSong * 1000;

      const tick = () => {
        if (!startTimeRef.current) return;

        const elapsed = Date.now() - startTimeRef.current;
        const remaining = Math.max(0, durationRef.current - elapsed);

        setDisplayTime(Math.ceil(remaining / 1000));
        setProgress((remaining / durationRef.current) * 100);

        if (remaining <= 0) {
          handleGuess(-1);
        } else {
          rafRef.current = requestAnimationFrame(tick);
        }
      };

      rafRef.current = requestAnimationFrame(tick);
    };

    if (gameState === 'playing' && gameSongs[currentIndex]) {
      audio.src = gameSongs[currentIndex].previewUrl;
      audio.addEventListener('play', handlePlay);
      audio.play().catch((e) => console.log('Audio play failed', e));
    } else {
      audio.pause();
      audio.removeEventListener('play', handlePlay);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    }

    return () => {
      audio.removeEventListener('play', handlePlay);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameState, currentIndex, gameSongs, settings.timePerSong]);

  const handleGuess = (trackId: number) => {
    if (gameState !== 'playing') return;

    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (audioRef.current) audioRef.current.pause();

    const current = gameSongs[currentIndex];
    const isCorrect = trackId === current.trackId;

    setSelectedId(trackId);
    setGameState('feedback');

    let nextScore = scoreRef.current;
    let nextLives = livesRef.current;

    if (isCorrect) {
      const remainingRatio = progress / 100;
      const timeBonus = Math.floor(remainingRatio * settings.timePerSong * 10);
      const pts = timeBonus + 100;
      nextScore += pts;
      setEarnedPts(pts);
      setScore(nextScore);
      setFeedback('correct');
    } else {
      nextLives -= 1;
      setLives(nextLives);
      setFeedback('wrong');
    }

    setTimeout(() => {
      if (!isCorrect && nextLives <= 0) {
        onGameOver(nextScore);
      } else if (currentIndex >= gameSongs.length - 1) {
        onGameOver(nextScore);
      } else {
        setCurrentIndex((i) => i + 1);
        setGameState('playing');
      }
    }, 2000);
  };

  if (gameState === 'loading') {
    return (
      <div className="countdown-screen">
        <StrokesLogo size="md" />
        <p className="ui-label ui-muted">Loading…</p>
      </div>
    );
  }

  if (gameState === 'countdown') {
    return (
      <div className="countdown-screen">
        <StrokesLogo size="md" />
        <h1 className="title-display title-display--sm">What The Strokes?</h1>
        <div className="countdown-num">{startCountdown > 0 ? startCountdown : 'GO!'}</div>
      </div>
    );
  }

  const currentSong = gameSongs[currentIndex];

  return (
    <div className="play-layout">
      <StrokesLogo size="bg" />

      <div className="hud" style={{ position: 'relative', zIndex: 1 }}>
        <div className="hud__brand">
          <StrokesLogo size="sm" />
          <span>Score: {score}</span>
        </div>
        <div className="lives">♥ {lives}</div>
      </div>

      <div className="timer-panel" style={{ position: 'relative', zIndex: 1 }}>
        <div className="timer-value">{displayTime}</div>
        <div className="timer-bar">
          <div className="timer-bar__fill" style={{ width: `${progress}%` }} />
        </div>
        <div className="timer-meta">
          Song {currentIndex + 1} / {gameSongs.length}
        </div>
      </div>

      <div className="option-grid" style={{ position: 'relative', zIndex: 1 }}>
        {options.map((song) => {
          let cls = 'guess-btn';
          if (gameState === 'feedback' && song.trackId === currentSong.trackId) {
            cls += ' is-correct';
          } else if (selectedId === song.trackId && feedback === 'wrong') {
            cls += ' is-wrong';
          }

          return (
            <button
              key={song.trackId}
              type="button"
              className={cls}
              onClick={() => handleGuess(song.trackId)}
              disabled={gameState !== 'playing'}
            >
              {song.trackName}
            </button>
          );
        })}
      </div>

      {gameState === 'feedback' && feedback && (
        <div className="feedback-modal">
          <div className="feedback-card">
            <div className={`feedback-card__title is-${feedback}`}>
              {feedback === 'correct' ? 'Correct!' : 'Wrong!'}
            </div>
            {feedback === 'correct' && (
              <div className="feedback-card__pts">+{earnedPts} pts</div>
            )}
            {feedback === 'wrong' && currentSong && (
              <div className="feedback-card__pts">{currentSong.trackName}</div>
            )}
          </div>
        </div>
      )}

      <audio ref={audioRef} />

      <button
        type="button"
        className="btn-ghost"
        onClick={onExit}
        style={{ marginTop: '40px', position: 'relative', zIndex: 1 }}
      >
        Quit Game
      </button>
    </div>
  );
};
