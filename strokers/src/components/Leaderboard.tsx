import React, { useState } from 'react';
import { ScoreEntry } from '../types';
import { saveScore, getLeaderboard } from '../utils/storage';
import { GameShell } from './GameShell';

interface LeaderboardProps {
  currentScore?: number;
  onClose: () => void;
}

export const Leaderboard: React.FC<LeaderboardProps> = ({ currentScore, onClose }) => {
  const [name, setName] = useState('');
  const [scores, setScores] = useState<ScoreEntry[]>(getLeaderboard());
  const [saved, setSaved] = useState(false);

  const handleSave = () => {
    if (name.length !== 3 || currentScore === undefined) return;

    const newEntry: ScoreEntry = {
      name: name.toUpperCase(),
      score: currentScore,
      date: Date.now(),
    };

    saveScore(newEntry);
    setScores(getLeaderboard());
    setSaved(true);
  };

  const isHighScore = currentScore !== undefined && !saved;

  return (
    <GameShell>
      <div>
        <h1 className="title-display title-display--sm">High Scores</h1>
        <img
          className="title-mark"
          style={{ width: 'min(100%, 360px)', marginTop: '16px' }}
          src={`${process.env.PUBLIC_URL}/assets/title-what-the-strokes.png`}
          alt="What The Strokes?"
          draggable={false}
        />
      </div>

      {isHighScore && (
        <div className="score-entry">
          <p className="ui-label">New record</p>
          <div className="score-entry__value">{currentScore}</div>
          <p className="ui-label ui-muted">Enter initials</p>
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value.slice(0, 3).toUpperCase())}
            maxLength={3}
            aria-label="Initials"
          />
          <button
            type="button"
            className="btn-accent"
            onClick={handleSave}
            disabled={name.length < 3}
          >
            Save
          </button>
        </div>
      )}

      <table className="lb-table" style={{ marginTop: isHighScore ? 0 : '48px' }}>
        <thead>
          <tr>
            <th>Rank</th>
            <th>Name</th>
            <th>Score</th>
          </tr>
        </thead>
        <tbody>
          {scores.length === 0 ? (
            <tr>
              <td colSpan={3} style={{ textAlign: 'center', padding: '28px 8px' }}>
                No scores yet
              </td>
            </tr>
          ) : (
            scores.map((entry, i) => (
              <tr
                key={`${entry.name}-${entry.date}-${i}`}
                className={
                  currentScore !== undefined && entry.score === currentScore && saved
                    ? 'is-highlight'
                    : undefined
                }
              >
                <td>{i + 1}</td>
                <td>{entry.name}</td>
                <td>{entry.score}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>

      <button type="button" className="btn-ghost" onClick={onClose} style={{ marginTop: '32px' }}>
        Main Menu
      </button>
    </GameShell>
  );
};
