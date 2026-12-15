import React, { useState, useEffect, useRef } from 'react';
import { Song, GameSettings, DealtRun, RunAnswer } from '../types';
import { getRandomSongs, getDistractors } from '../utils/api';
import { PixelHeart } from './PixelHeart';
import { PixelArrow } from './PixelArrow';
import { ControlHints } from './ControlHints';
import { sfx } from '../utils/sfx';
import { useJolt } from './useJolt';
import { SongCache } from '../utils/songCache';
import { RunResult, comboMultiplier, finishRun, formatMultiplier, speedPoints } from '../utils/scoring';

interface GameProps {
  allSongs: Song[];
  settings: GameSettings;
  /**
   * A ranked run the server dealt, 'dealing' while it's on its way, or null to
   * pick songs here (free play, or a ranked run played offline).
   */
  deal: DealtRun | null | 'dealing';
  onGameOver: (result: RunResult) => void;
  onExit: () => void;
}

const FEEDBACK_MS = 1600;
/** The longest the game waits for its songs to download before starting. */
const PRELOAD_CAP_MS = 12000;

/** A Strokes-style count-in: two slow clicks, four fast, then the downbeat. */
const COUNT_IN = [
  { word: 'One', ms: 860 },
  { word: 'Two', ms: 860 },
  { word: 'One', ms: 430 },
  { word: 'Two', ms: 430 },
  { word: 'Three', ms: 430 },
  { word: 'Four', ms: 430 },
  { word: 'GO!', ms: 650 },
];
const GO_STEP = COUNT_IN.length - 1;

/** A pixel drumstick, drawn tip-up. */
const Drumstick: React.FC<{ className: string }> = ({ className }) => (
  <svg className={className} viewBox="0 0 6 64" shapeRendering="crispEdges" aria-hidden>
    <rect x="1" y="0" width="4" height="4" fill="#fff4dc" />
    <rect x="2" y="4" width="2" height="3" fill="#e8c892" />
    <rect x="1" y="7" width="4" height="38" fill="#e0b46e" />
    <rect x="1" y="7" width="1" height="38" fill="#f6d9a2" />
    <rect x="4" y="7" width="1" height="38" fill="#a8783e" />
    <rect x="1" y="45" width="4" height="19" fill="#8a5a2c" />
    <rect x="1" y="45" width="1" height="19" fill="#a8743c" />
  </svg>
);

/** The pixel star where the sticks meet. */
const Spark: React.FC = () => (
  <svg className="sticks__spark" viewBox="0 0 9 9" shapeRendering="crispEdges" aria-hidden>
    <rect x="4" y="0" width="1" height="9" fill="#ffd84a" />
    <rect x="0" y="4" width="9" height="1" fill="#ffd84a" />
    <rect x="3" y="3" width="3" height="3" fill="#fff" />
    <rect x="1" y="1" width="1" height="1" fill="#fff" />
    <rect x="7" y="1" width="1" height="1" fill="#fff" />
    <rect x="1" y="7" width="1" height="1" fill="#fff" />
    <rect x="7" y="7" width="1" height="1" fill="#fff" />
  </svg>
);

export const Game: React.FC<GameProps> = ({ allSongs, settings, deal, onGameOver, onExit }) => {
  const dealt = deal === 'dealing' ? null : deal;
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
  const [countStep, setCountStep] = useState(0);
  const [streak, setStreak] = useState(0);
  const { bump, joltClass, flash } = useJolt();
  const [earnedPts, setEarnedPts] = useState(0);
  const [earnedMult, setEarnedMult] = useState(1);
  // Bumped on every lost life so the heart-break animation replays.
  const [hitCount, setHitCount] = useState(0);
  // Songs downloaded so far, for the loading screen.
  const [preloaded, setPreloaded] = useState(0);
  // 'blocked': the browser refused to start the song until a click or key
  // press. 'failed': the song didn't load, so the round runs without it.
  const [audioIssue, setAudioIssue] = useState<'blocked' | 'failed' | null>(null);
  // Tries the current song again; must be called from a click or key press.
  const retryAudioRef = useRef<(() => void) | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  // This run's songs, downloaded during the count-in so each starts instantly.
  const songCacheRef = useRef(new SongCache());
  const rafRef = useRef<number | null>(null);
  const startTimeRef = useRef<number | null>(null);
  const durationRef = useRef(settings.timePerSong * 1000);
  const livesRef = useRef(settings.maxLives);
  const scoreRef = useRef(0);
  const progressRef = useRef(100);
  const timeoutRef = useRef<number | null>(null);
  const guessedRef = useRef(false);
  const streakRef = useRef(0);
  const missesRef = useRef(0);
  // Every answer, for the server to replay a ranked run.
  const answersRef = useRef<RunAnswer[]>([]);

  useEffect(() => {
    livesRef.current = lives;
  }, [lives]);

  useEffect(() => {
    scoreRef.current = score;
  }, [score]);

  useEffect(() => {
    const songCache = songCacheRef.current;
    return () => {
      if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
      songCache.clear();
    };
  }, []);


  useEffect(() => {
    if (deal === 'dealing') return;
    const songs = deal ? deal.rounds.map((r) => r.song) : allSongs.length > 0 ? getRandomSongs(allSongs, settings.songCount) : null;
    if (!songs) return;
    setGameSongs(songs);
    // Download every song before the count-in, so none of them lags. A
    // download that hangs mustn't hold the game forever: after the cap, the
    // count-in starts and a round whose song isn't here yet streams it.
    let cancelled = false;
    setPreloaded(0);
    const cap = new Promise((r) => window.setTimeout(r, PRELOAD_CAP_MS));
    const loaded = songCacheRef.current.preload(
      songs.map((s) => s.previewUrl),
      () => !cancelled && setPreloaded((n) => n + 1),
    );
    Promise.race([loaded, cap]).then(() => !cancelled && setGameState('countdown'));
    return () => {
      cancelled = true;
    };
  }, [deal, allSongs, settings.songCount]);

  useEffect(() => {
    if (gameState === 'countdown') {
      // Every stick click lands with a jolt; the downbeat hits hardest.
      bump(countStep === GO_STEP ? 'go' : 'click');
      // Sticks click on each count; GO! is silent so the song comes in clean.
      if (countStep < GO_STEP) sfx('stick');
      const timer = setTimeout(
        () => (countStep < GO_STEP ? setCountStep((c) => c + 1) : setGameState('playing')),
        COUNT_IN[countStep].ms,
      );
      return () => clearTimeout(timer);
    }
  }, [gameState, countStep, bump]);

  useEffect(() => {
    if (gameSongs.length > 0 && currentIndex < gameSongs.length) {
      const current = gameSongs[currentIndex];
      const allOptions = dealt
        ? dealt.rounds[currentIndex].options
        : [...getDistractors(allSongs, current, 3), current].sort(() => 0.5 - Math.random());
      setOptions(allOptions);

      setDisplayTime(settings.timePerSong);
      setProgress(100);
      progressRef.current = 100;
      setFeedback(null);
      setSelectedId(null);
      setFocusIndex(0);
      setEarnedPts(0);
      setEarnedMult(1);
      guessedRef.current = false;

      startTimeRef.current = null;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    }
  }, [currentIndex, gameSongs, allSongs, dealt, settings.timePerSong]);

  const handleGuess = (trackId: number) => {
    // The ref also blocks a second guess landing before React re-renders.
    if (gameState !== 'playing' || guessedRef.current) return;
    guessedRef.current = true;
    if (trackId !== -1) sfx('select');

    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (audioRef.current) audioRef.current.pause();

    const current = gameSongs[currentIndex];
    const isCorrect = trackId === current.trackId;

    setSelectedId(trackId);
    setGameState('feedback');

    let finalScore = scoreRef.current;
    let nextLives = livesRef.current;
    // Reaction time from when the song started, in whole ms: the server scores
    // the same number, so its total matches the one shown here.
    const elapsed = startTimeRef.current ? Date.now() - startTimeRef.current : 0;
    answersRef.current.push({ choice: trackId, ms: elapsed });

    if (isCorrect) {
      // Scored on reaction time, times the combo.
      streakRef.current += 1;
      const mult = comboMultiplier(streakRef.current);
      const pts = Math.round(speedPoints(elapsed) * mult);
      finalScore += pts;
      setEarnedPts(pts);
      setEarnedMult(mult);
      setScore(finalScore);
      setStreak(streakRef.current);
      setFeedback('correct');
      bump('good');
    } else {
      nextLives -= 1;
      setLives(nextLives);
      setHitCount((n) => n + 1);
      streakRef.current = 0;
      missesRef.current += 1;
      setStreak(0);
      setFeedback(trackId === -1 ? 'timeout' : 'wrong');
      bump('bad');
    }

    timeoutRef.current = window.setTimeout(() => {
      const end = (cleared: boolean) =>
        onGameOver({
          ...finishRun(finalScore, { cleared, livesLeft: nextLives, misses: missesRef.current, settings }),
          proof: dealt ? { runId: dealt.runId, answers: answersRef.current } : undefined,
        });
      if (!isCorrect && nextLives <= 0) {
        end(false);
      } else if (currentIndex >= gameSongs.length - 1) {
        end(true);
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

    // A song that won't play must never freeze the round: the timer only
    // starts on 'play', so either ask for a tap or start the round silently.
    let cancelled = false;
    const tryPlay = () =>
      audio.play().catch((e: DOMException) => {
        // AbortError: a newer load or a pause replaced this play; nothing to do.
        if (cancelled || e.name === 'AbortError') return;
        console.warn('Song failed to play', e);
        if (e.name === 'NotAllowedError') {
          setAudioIssue('blocked');
        } else {
          audio.removeEventListener('play', handlePlay);
          setAudioIssue('failed');
          handlePlay();
        }
      });

    if (gameState === 'playing' && gameSongs[currentIndex]) {
      setAudioIssue(null);
      audio.addEventListener('play', handlePlay, { once: true });
      retryAudioRef.current = () => {
        setAudioIssue(null);
        tryPlay();
      };
      // Normally the song is already downloaded; if not, give it a moment
      // before streaming it instead. The timer waits for 'play' either way.
      songCacheRef.current.get(gameSongs[currentIndex].previewUrl, 1500).then((src) => {
        if (cancelled) return;
        audio.src = src;
        tryPlay();
      });
    } else {
      audio.pause();
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    }

    return () => {
      cancelled = true;
      retryAudioRef.current = null;
      audio.removeEventListener('play', handlePlay);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [gameState, currentIndex, gameSongs, settings.timePerSong]);

  // While the song is blocked, any key but Esc starts it instead of guessing.
  useEffect(() => {
    if (audioIssue !== 'blocked') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      retryAudioRef.current?.();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [audioIssue]);

  // Under pressure: the last three seconds each land with a red jolt.
  useEffect(() => {
    if (gameState === 'playing' && displayTime > 0 && displayTime <= 3 && startTimeRef.current) bump('tick');
  }, [gameState, displayTime, bump]);

  // Arcade controls: arrows move around the 2×2 grid, Enter guesses,
  // 1–4 guess directly, Esc quits.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        sfx('back');
        onExit();
        return;
      }
      if (gameState !== 'playing' || options.length === 0) return;

      const n = options.length;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        sfx('move');
        setFocusIndex((i) => (i % 2 === 0 ? Math.min(i + 1, n - 1) : i - 1));
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        sfx('move');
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

  if (gameState === 'loading') {
    return (
      <div className="countdown-screen">
        <p className="ui-label ui-muted">
          {gameSongs.length > 0 ? `Loading songs ${Math.min(preloaded, gameSongs.length)}/${gameSongs.length}…` : 'Loading…'}
        </p>
      </div>
    );
  }

  if (gameState === 'countdown') {
    const beat = COUNT_IN[countStep];
    const isGo = countStep === GO_STEP;
    // Overlays sit outside the shaking element: a transform on an ancestor
    // would shrink their fixed positioning to that element.
    return (
      <>
        {flash}
        <div className={`countdown-screen ${joltClass}`}>
          <p className="countdown-ready">Get ready</p>
          <div
            key={`sticks-${countStep}`}
            className={`sticks ${isGo ? 'is-go' : ''}`}
            style={{ '--beat': `${beat.ms}ms` } as React.CSSProperties}
          >
            <Drumstick className="sticks__stick sticks__stick--l" />
            <Drumstick className="sticks__stick sticks__stick--r" />
            <Spark />
          </div>
          <div key={countStep} className={`countdown-word slam ${isGo ? 'is-go' : ''}`}>
            {beat.word}
          </div>
          <div className="count-pips" aria-hidden>
            {COUNT_IN.slice(0, GO_STEP).map((b, i) => (
              <span
                key={i}
                className={`pip ${b.ms > 500 ? 'pip--long' : ''} ${i <= countStep ? 'is-lit' : ''} ${i === countStep ? 'is-now' : ''} ${isGo ? 'is-go' : ''}`}
              />
            ))}
          </div>
        </div>
      </>
    );
  }

  const currentSong = gameSongs[currentIndex];
  const lowTime = gameState === 'playing' && displayTime <= 3;

  // Each new song slams its number in; low time swaps it for a warning.
  const status = lowTime ? (
    <span className="status is-hurry">Hurry!</span>
  ) : audioIssue === 'failed' && gameState === 'playing' ? (
    <span className="status is-hurry">Song didn't load</span>
  ) : (
    <span key={currentIndex} className="status slam slam--sm">
      Song {currentIndex + 1} / {gameSongs.length}
    </span>
  );
  const verdict =
    gameState === 'feedback' && feedback
      ? feedback === 'correct'
        ? { text: 'Nice!', sub: `+${earnedPts}${earnedMult > 1 ? ` ${formatMultiplier(earnedMult)}` : ''}`, cls: 'is-good' }
        : {
            text: feedback === 'timeout' ? 'Time up!' : 'Miss!',
            sub: '',
            cls: 'is-bad',
          }
      : null;
  // The timer bar drains in chunks, one segment at a time.
  const chunked = Math.ceil(progress / 5) * 5;
  const barLevel = progress > 50 ? 'is-high' : progress > 25 ? 'is-mid' : 'is-low';

  return (
    <>
      {flash}
      {lowTime && <div className="danger" aria-hidden />}
      {audioIssue === 'blocked' && gameState === 'playing' && (
        <button type="button" className="tap-to-play" onClick={() => retryAudioRef.current?.()}>
          <span className="tap-to-play__text slam">Tap to play</span>
          <span className="tap-to-play__sub">Your browser paused the music. Click or press any key.</span>
        </button>
      )}
      {verdict && (
        <div key={`verdict-${currentIndex}`} className={`verdict ${verdict.cls}`} aria-live="polite">
          <span className="verdict__text slam">{verdict.text}</span>
          {verdict.sub && <span className="verdict__sub slam slam--late">{verdict.sub}</span>}
        </div>
      )}
      <div className={`play-layout ${joltClass}`}>
        <div className="hud">
          <div className="hud__score">
            <span className="ui-muted">Score</span>
            <span key={score} className={`hud__score-value ${score > 0 ? 'slam slam--sm' : ''}`}>
              {String(score).padStart(6, '0')}
            </span>
          </div>
          {streak >= 2 && (
            <span key={streak} className="hud__streak slam">
              {streak}x Streak {formatMultiplier(comboMultiplier(streak))}
            </span>
          )}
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
          <div key={displayTime} className={`timer-value slam slam--sm ${lowTime ? 'is-low' : ''}`}>
            {displayTime}
          </div>
          <div className="timer-bar">
            <div className={`timer-bar__fill ${barLevel}`} style={{ width: `${chunked}%` }} />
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
                onMouseEnter={() => {
                  if (gameState !== 'playing' || i === focusIndex) return;
                  sfx('move');
                  setFocusIndex(i);
                }}
                onClick={() => handleGuess(song.trackId)}
                disabled={gameState !== 'playing'}
              >
                <PixelArrow />
                <span className="guess-btn__label">{song.trackName}</span>
              </button>
            );
          })}
        </div>

        <audio ref={audioRef} />

        <ControlHints
          hints={[
            { keys: ['←', '↑', '↓', '→'], label: 'Move' },
            { keys: ['Enter'], label: 'Guess' },
            {
                keys: ['Esc'],
                label: 'Quit',
                onClick: () => {
                  sfx('back');
                  onExit();
                },
              },
          ]}
        />
      </div>
    </>
  );
};
