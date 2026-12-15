import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Board,
  SubmitResult,
  TABLE_SIZE,
  fetchBoard,
  hasGlobalBoard,
  makesLocalBoard,
  submitScore,
  subscribeToScores,
} from '../utils/storage';
import { PixelArrow } from './PixelArrow';
import { ControlHints, Hint } from './ControlHints';
import { sfx } from '../utils/sfx';
import { RunResult } from '../utils/scoring';

interface LeaderboardProps {
  /** Set when arriving from a finished game; unset when opened from the menu. */
  result?: RunResult;
  onClose: () => void;
  onPlayAgain: () => void;
}

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

const pad = (n: number) => String(n).padStart(6, '0');

/** 1 → 1ST, 22 → 22ND, 113 → 113TH. */
function ordinal(n: number) {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  const suffix = teen ? 'TH' : ['TH', 'ST', 'ND', 'RD'][n % 10] ?? 'TH';
  return `${n}${suffix}`;
}

export const Leaderboard: React.FC<LeaderboardProps> = ({ result, onClose, onPlayAgain }) => {
  const fromGame = result !== undefined;
  const currentScore = result?.total;
  const cleared = result?.cleared;
  // null while the first load is in flight.
  const [board, setBoard] = useState<Board | null>(null);
  // Only ranked runs can be saved. Every ranked score goes on the global board
  // (you get your world rank); offline, only a local top-10 score is kept.
  const [entering, setEntering] = useState(
    () => !!result?.ranked && result.total > 0 && (hasGlobalBoard || makesLocalBoard(result.total)),
  );
  const [initials, setInitials] = useState([0, 0, 0]); // indexes into LETTERS
  const [slot, setSlot] = useState(0);
  const [saving, setSaving] = useState(false);
  const [mine, setMine] = useState<SubmitResult | null>(null);

  // Guards async results landing after the screen has closed. Set in the
  // effect (not just at init) because StrictMode mounts effects twice.
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const reload = useCallback(() => {
    fetchBoard().then((b) => alive.current && setBoard(b));
  }, []);

  // Load the board, then keep it live: any new score anywhere refreshes it.
  useEffect(() => {
    reload();
    return subscribeToScores(reload);
  }, [reload]);

  const menu = fromGame
    ? [
        { label: 'Play again', run: onPlayAgain },
        { label: 'Main menu', run: onClose },
      ]
    : [{ label: 'Main menu', run: onClose }];
  const [menuFocus, setMenuFocus] = useState(0);
  // Play again drops a coin; going back to the menu is a plain select.
  const runItem = (i: number) => {
    sfx(menu[i].label === 'Play again' ? 'coin' : 'select');
    menu[i].run();
  };

  const save = async () => {
    if (saving) return;
    sfx('coin');
    setSaving(true);
    const res = await submitScore(initials.map((i) => LETTERS[i]).join(''), result!);
    if (!alive.current) return;
    setMine(res);
    setSaving(false);
    setEntering(false);
    reload();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (entering) {
        if (saving) return;
        const shift = (d: number) =>
          setInitials((arr) => arr.map((v, i) => (i === slot ? (v + d + LETTERS.length) % LETTERS.length : v)));
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          sfx('move');
          shift(1);
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          sfx('move');
          shift(-1);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          if (slot < 2) sfx('move');
          setSlot((s) => Math.min(2, s + 1));
        } else if (e.key === 'ArrowLeft' || e.key === 'Backspace') {
          e.preventDefault();
          if (slot > 0) sfx(e.key === 'Backspace' ? 'back' : 'move');
          setSlot((s) => Math.max(0, s - 1));
        } else if (e.key === 'Enter') {
          e.preventDefault();
          if (slot < 2) {
            sfx('select');
            setSlot(slot + 1);
          } else save();
        } else if (/^[a-z]$/i.test(e.key)) {
          // Typing letters works too.
          e.preventDefault();
          sfx('select');
          const idx = LETTERS.indexOf(e.key.toUpperCase());
          setInitials((arr) => arr.map((v, i) => (i === slot ? idx : v)));
          setSlot((s) => Math.min(2, s + 1));
        }
        return;
      }

      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        if (menu.length > 1) sfx('move');
        setMenuFocus((f) => (f + (e.key === 'ArrowDown' ? 1 : -1) + menu.length) % menu.length);
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        runItem(menuFocus);
      } else if (e.key === 'Escape' || e.key === 'Backspace') {
        e.preventDefault();
        sfx('back');
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const hints: Hint[] = entering
    ? [
        { keys: ['↑', '↓'], label: 'Letter' },
        { keys: ['←', '→'], label: 'Slot' },
        { keys: ['Enter'], label: 'OK' },
      ]
    : [
        { keys: ['↑', '↓'], label: 'Move' },
        { keys: ['Enter'], label: 'Select' },
        {
          keys: ['Esc'],
          label: 'Menu',
          onClick: () => {
            sfx('back');
            onClose();
          },
        },
      ];

  const scores = board?.scores ?? [];
  const rows = Array.from({ length: TABLE_SIZE }, (_, i) => scores[i]);
  // Your score sits below the table when it didn't make the top 10.
  const mineBelow = mine && !scores.some((s) => s.id === mine.entry.id) && mine.rank > TABLE_SIZE ? mine : null;
  const boardNote = !board
    ? 'Loading…'
    : board.source === 'global'
      ? 'World rankings · live'
      : hasGlobalBoard
        ? 'Offline · scores on this device'
        : null;

  const table = (
    <table className="lb-table">
      <thead>
        <tr>
          <th>Rank</th>
          <th>Score</th>
          <th>Name</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((entry, i) => (
          <tr
            key={i}
            className={`${entry && entry.id === mine?.entry.id ? 'is-highlight' : ''} ${i < 3 ? `is-top is-top-${i + 1}` : ''}`}
          >
            <td>{ordinal(i + 1)}</td>
            <td>{entry ? pad(entry.score) : '------'}</td>
            <td>{entry ? entry.name : '---'}</td>
          </tr>
        ))}
        {mineBelow && (
          <tr className="is-highlight lb-table__mine">
            <td>{ordinal(mineBelow.rank)}</td>
            <td>{pad(mineBelow.entry.score)}</td>
            <td>{mineBelow.entry.name}</td>
          </tr>
        )}
      </tbody>
    </table>
  );

  const note = boardNote && !mine?.error && <p className="ui-label ui-muted lb-note">{boardNote}</p>;

  const menuList = (
    <div className="menu-stack menu-stack--center">
      {menu.map((m, i) => (
        <button
          key={m.label}
          type="button"
          tabIndex={-1}
          className={`menu-item ${i === menuFocus ? 'is-active' : 'is-dim'}`}
          onMouseEnter={() => {
            if (i !== menuFocus) sfx('move');
            setMenuFocus(i);
          }}
          onClick={() => runItem(i)}
        >
          <PixelArrow />
          {m.label}
        </button>
      ))}
    </div>
  );

  // Opened from the main menu: just the board.
  if (!fromGame) {
    return (
      <div className="arcade-screen">
        <h1 className="arcade-title is-scores">High Scores</h1>
        {note}
        {table}
        {menuList}
        <ControlHints hints={hints} />
      </div>
    );
  }

  // After a game: your run on the left, the board on the right.
  return (
    <div className="arcade-screen arcade-screen--result">
      <h1 className={`arcade-title ${cleared ? 'is-clear' : ''}`}>{cleared ? 'All Clear!' : 'Game Over'}</h1>

      <div className="result-layout">
        <section className="result-panel" aria-label="Your run">
          {result!.bonuses.length > 0 && (
            <dl className="score-breakdown">
              <div className="score-breakdown__row">
                <dt className="ui-muted">Songs</dt>
                <dd>{result!.base}</dd>
              </div>
              {result!.bonuses.map((b) => (
                <div key={b.label} className="score-breakdown__row slam slam--xs">
                  <dt className="ui-muted">{b.label}</dt>
                  <dd className="score-breakdown__bonus">+{b.pts}</dd>
                </div>
              ))}
            </dl>
          )}
          <div className="final-score">
            <span className="ui-muted">Score</span>
            <span className="final-score__value">{pad(currentScore!)}</span>
          </div>
          {!result!.ranked && <p className="ui-label ui-muted unranked-note">Free play · not ranked</p>}

          {entering ? (
            <div className="initials">
              <p className="ui-label initials__prompt">Enter your initials</p>
              <div className="initials__slots">
                {initials.map((letterIdx, i) => (
                  <button
                    key={i}
                    type="button"
                    tabIndex={-1}
                    className={`initials__slot ${i === slot ? 'is-active' : ''}`}
                    onClick={() => {
                      if (i !== slot) sfx('move');
                      setSlot(i);
                    }}
                  >
                    <span className="initials__caret">▲</span>
                    <span className="initials__letter">{LETTERS[letterIdx]}</span>
                    <span className="initials__caret">▼</span>
                  </button>
                ))}
              </div>
              <button type="button" className="arcade-btn is-hot" onClick={save} disabled={saving}>
                {saving ? 'Saving…' : 'OK'}
              </button>
            </div>
          ) : (
            <>
              {mine && (
                <p className="ui-label lb-mine">
                  {mine.error
                    ? `${mine.error} · saved on this device`
                    : mine.source === 'global'
                      ? `You placed ${ordinal(mine.rank)} in the world!`
                      : `You placed ${ordinal(mine.rank)}`}
                </p>
              )}
              {menuList}
            </>
          )}
        </section>

        <section className="board-panel" aria-label="High scores">
          {note ?? <p className="ui-label ui-muted lb-note">High scores</p>}
          {table}
        </section>
      </div>

      <ControlHints hints={hints} />
    </div>
  );
};
