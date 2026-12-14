import React, { useEffect, useState } from 'react';
import { ScoreEntry } from '../types';
import { saveScore, getLeaderboard } from '../utils/storage';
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
const TABLE_SIZE = 10;
const ORDINALS = ['1ST', '2ND', '3RD', '4TH', '5TH', '6TH', '7TH', '8TH', '9TH', '10TH'];

const pad = (n: number) => String(n).padStart(6, '0');

function makesTheBoard(score: number, scores: ScoreEntry[]) {
  if (score <= 0) return false;
  return scores.length < TABLE_SIZE || score > scores[scores.length - 1].score;
}

export const Leaderboard: React.FC<LeaderboardProps> = ({ result, onClose, onPlayAgain }) => {
  const fromGame = result !== undefined;
  const currentScore = result?.total;
  const cleared = result?.cleared;
  // Only ranked runs can make the board.
  const [scores, setScores] = useState<ScoreEntry[]>(getLeaderboard());
  const [entering, setEntering] = useState(() => !!result?.ranked && makesTheBoard(result.total, getLeaderboard()));
  const [initials, setInitials] = useState([0, 0, 0]); // indexes into LETTERS
  const [slot, setSlot] = useState(0);
  const [savedDate, setSavedDate] = useState<number | null>(null);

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

  const save = () => {
    sfx('coin');
    const date = Date.now();
    saveScore({ name: initials.map((i) => LETTERS[i]).join(''), score: currentScore!, date });
    setScores(getLeaderboard());
    setSavedDate(date);
    setEntering(false);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (entering) {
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

  const rows = Array.from({ length: TABLE_SIZE }, (_, i) => scores[i]);

  return (
    <div className="arcade-screen">
      {fromGame ? (
        <>
          <h1 className={`arcade-title ${cleared ? 'is-clear' : ''}`}>{cleared ? 'All Clear!' : 'Game Over'}</h1>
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
        </>
      ) : (
        <h1 className="arcade-title is-scores">High Scores</h1>
      )}

      {entering ? (
        <div className="initials">
          <p className="ui-label initials__prompt">New high score! Enter your initials</p>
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
          <button type="button" className="arcade-btn is-hot" onClick={save}>
            OK
          </button>
        </div>
      ) : (
        <>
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
                  className={`${entry && entry.date === savedDate ? 'is-highlight' : ''} ${i < 3 ? `is-top is-top-${i + 1}` : ''}`}
                >
                  <td>{ORDINALS[i]}</td>
                  <td>{entry ? pad(entry.score) : '------'}</td>
                  <td>{entry ? entry.name : '---'}</td>
                </tr>
              ))}
            </tbody>
          </table>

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
        </>
      )}

      <ControlHints hints={hints} />
    </div>
  );
};
