import React, { useState, useEffect, useRef } from 'react';
import { Song, GameSettings } from '../types';
import { getRandomSongs, getDistractors } from '../utils/api';
import { StrokesLogo } from './StrokesLogo';
import { Band, BandMood } from './Band';
import { PixelHeart } from './PixelHeart';
import { PixelArrow } from './PixelArrow';
import { ControlHints } from './ControlHints';

interface GameProps {
  allSongs: Song[];
  settings: GameSettings;
  onGameOver: (score: number, cleared: boolean) => void;
  onExit: () => void;
}

const FEEDBACK_MS = 1600;

export const Game: React.FC<GameProps> = ({ allSongs, settings, onGameOver, onExit }) => {
  const [gameSongs, setGameSongs] = useState<Song[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(settings.maxLives);

  const [displayTime, setDisplayTime] = useState(settings.timePerSong);
  const [progress, setProgress] = useState(100);

  const [options, setOptions] = useState<Song[]>([]);
  const [gameState, setGameState] = useState<'loading' | 'countdown' | 'playing' | 'feedback'>('loading');
  const [feedback, setFeedback] = useState<'correct' | 'wrong' | 'timeout' | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [focusIndex, setFocusIndex] = useState(0);
  const [startCountdown, setStartCountdown] = useState(3);
  const [earnedPts, setEarnedPts] = useState(0);
  // Bumped on every lost life so the heart-break animation replays.
  const [hitCount, setHitCount] = useState(0);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const startTimeRef = useRef<number | null>(null);
  const durationRef = useRef(settings.timePerSong * 1000);
  const livesRef = useRef(settings.maxLives);
  const scoreRef = useRef(0);
  const progressRef = useRef(100);
  const timeoutRef = useRef<number | null>(null);
  const guessedRef = useRef(false);

  useEffect(() => {
    livesRef.current = lives;
  }, [lives]);

  useEffect(() => {
    scoreRef.current = score;
  }, [score]);

  useEffect(() => () => {
    if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
  }, []);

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
      progressRef.current = 100;
      setFeedback(null);
      setSelectedId(null);
      setFocusIndex(0);
      setEarnedPts(0);
      guessedRef.current = false;

      startTimeRef.current = null;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    }
  }, [currentIndex, gameSongs, allSongs, settings.timePerSong]);

  const handleGuess = (trackId: number) => {
    // The ref also blocks a second guess landing before React re-renders.
    if (gameState !== 'playing' || guessedRef.current) return;
    guessedRef.current = true;

    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (audioRef.current) audioRef.current.pause();

    const current = gameSongs[currentIndex];
    const isCorrect = trackId === current.trackId;

    setSelectedId(trackId);
    setGameState('feedback');

    let finalScore = scoreRef.current;
    let nextLives = livesRef.current;

    if (isCorrect) {
      const timeBonus = Math.floor((progressRef.current / 100) * settings.timePerSong * 10);
      const pts = timeBonus + 100;
      finalScore += pts;
      setEarnedPts(pts);
      setScore(finalScore);
      setFeedback('correct');
    } else {
      nextLives -= 1;
      setLives(nextLives);
      setHitCount((n) => n + 1);
      setFeedback(trackId === -1 ? 'timeout' : 'wrong');
    }

    timeoutRef.current = window.setTimeout(() => {
      if (!isCorrect && nextLives <= 0) {
        onGameOver(finalScore, false);
      } else if (currentIndex >= gameSongs.length - 1) {
        onGameOver(finalScore, true);
      } else {
        setCurrentIndex((i) => i + 1);
        setGameState('playing');
      }
    }, FEEDBACK_MS);
  };

  // The audio/timer loop and the keyboard handler outlive a render, so they
  // call the latest handleGuess through this ref.
  const guessRef = useRef(handleGuess);
  guessRef.current = handleGuess;

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const handlePlay = () => {
      startTimeRef.current = Date.now();
      durationRef.current = settings.timePerSong * 1000;

      const tick = () => {
        if (!startTimeRef.current) return;

        const elapsed = Date.now() - startTimeRef.current;
        const remaining = Math.max(0, durationRef.current - elapsed);
        const pct = (remaining / durationRef.current) * 100;

        setDisplayTime(Math.ceil(remaining / 1000));
        setProgress(pct);
        progressRef.current = pct;

        if (remaining <= 0) {
          guessRef.current(-1);
        } else {
          rafRef.current = requestAnimationFrame(tick);
        }
      };

      rafRef.current = requestAnimationFrame(tick);
    };

    if (gameState === 'playing' && gameSongs[currentIndex]) {
      audio.src = gameSongs[currentIndex].previewUrl;
      audio.addEventListener('play', handlePlay, { once: true });
      audio.play().catch((e) => console.log('Audio play failed', e));
    } else {
      audio.pause();
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    }

    return () => {
      audio.removeEventListener('play', handlePlay);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [gameState, currentIndex, gameSongs, settings.timePerSong]);

  // Arcade controls: arrows move around the 2×2 grid, Enter guesses,
  // 1–4 guess directly, Esc quits.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onExit();
        return;
      }
      if (gameState !== 'playing' || options.length === 0) return;

      const n = options.length;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        setFocusIndex((i) => (i % 2 === 0 ? Math.min(i + 1, n - 1) : i - 1));
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        setFocusIndex((i) => (i + 2 < n ? i + 2 : i - 2 >= 0 ? i - 2 : i));
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        guessRef.current(options[focusIndex].trackId);
      } else if (/^[1-4]$/.test(e.key) && Number(e.key) <= n) {
        e.preventDefault();
        setFocusIndex(Number(e.key) - 1);
        guessRef.current(options[Number(e.key) - 1].trackId);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [gameState, options, focusIndex, onExit]);

  if (gameState === 'loading' || gameState === 'countdown') {
    return (
      <div className="countdown-screen">
        <StrokesLogo size="lg" className="relic--countdown" />
        {gameState === 'countdown' ? (
          <div key={startCountdown} className="countdown-num">
            {startCountdown > 0 ? startCountdown : 'GO!'}
          </div>
        ) : (
          <p className="ui-label ui-muted">Loading…</p>
        )}
      </div>
    );
  }

  const currentSong = gameSongs[currentIndex];
  const lowTime = gameState === 'playing' && displayTime <= 3;

  const mood: BandMood =
    gameState === 'playing' ? 'rock' : feedback === 'correct' ? 'cheer' : feedback ? 'flinch' : 'idle';

  let status: React.ReactNode = `Song ${currentIndex + 1} / ${gameSongs.length}`;
  if (gameState === 'feedback') {
    if (feedback === 'correct') status = <span className="status is-correct">Nice! +{earnedPts}</span>;
    else if (feedback === 'timeout') status = <span className="status is-wrong">Time up!</span>;
    else if (feedback === 'wrong') status = <span className="status is-wrong">Miss!</span>;
  }

  return (
    <div className="play-layout">
      {hitCount > 0 && gameState === 'feedback' && feedback !== 'correct' && (
        <div key={hitCount} className="hit-flash" aria-hidden />
      )}
      <div className="hud">
        <div className="hud__score">
          <span className="ui-muted">Score</span>
          <span className="hud__score-value">{String(score).padStart(6, '0')}</span>
          {feedback === 'correct' && (
            <span key={currentIndex} className="hud__plus">
              +{earnedPts}
            </span>
          )}
        </div>
        <div className="hearts" aria-label={`${lives} lives left`}>
          {Array.from({ length: settings.maxLives }, (_, i) => {
            const full = i < lives;
            const justLost = i === lives && hitCount > 0 && gameState === 'feedback' && feedback !== 'correct';
            return (
              <span key={i} className={`heart ${full ? 'is-full' : 'is-empty'}`}>
                <PixelHeart />
                {justLost && <PixelHeart key={hitCount} className="heart__break" />}
              </span>
            );
          })}
        </div>
      </div>

      <div className="timer-panel">
        <div className={`timer-value ${lowTime ? 'is-low' : ''}`}>{displayTime}</div>
        <div className="timer-bar">
          <div className={`timer-bar__fill ${lowTime ? 'is-low' : ''}`} style={{ width: `${progress}%` }} />
        </div>
        <div className="timer-meta">{status}</div>
      </div>

      <div className="option-grid">
        {options.map((song, i) => {
          let cls = 'guess-btn';
          if (gameState === 'playing' && i === focusIndex) cls += ' is-focused';
          if (gameState === 'feedback' && song.trackId === currentSong.trackId) {
            cls += ' is-correct';
          } else if (selectedId === song.trackId && feedback === 'wrong') {
            cls += ' is-wrong';
          } else if (gameState === 'feedback') {
            cls += ' is-out';
          }

          return (
            <button
              key={song.trackId}
              type="button"
              tabIndex={-1}
              className={cls}
              onMouseEnter={() => gameState === 'playing' && setFocusIndex(i)}
              onClick={() => handleGuess(song.trackId)}
              disabled={gameState !== 'playing'}
            >
              <PixelArrow />
              <span className="guess-btn__label">{song.trackName}</span>
            </button>
          );
        })}
      </div>

      <Band mood={mood} className="play-layout__band" />

      <audio ref={audioRef} />

      <ControlHints
        hints={[
          { keys: ['←', '↑', '↓', '→'], label: 'Move' },
          { keys: ['Enter'], label: 'Guess' },
          { keys: ['Esc'], label: 'Quit', onClick: onExit },
        ]}
      />
    </div>
  );
};
