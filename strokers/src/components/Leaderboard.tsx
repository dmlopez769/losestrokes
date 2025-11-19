import React, { useState } from 'react';
import { ScoreEntry } from '../types';
import { saveScore, getLeaderboard } from '../utils/storage';

interface LeaderboardProps {
    currentScore?: number;
    onClose: () => void;
}

export const Leaderboard: React.FC<LeaderboardProps> = ({ currentScore, onClose }) => {
    const [name, setName] = useState('');
    const [scores, setScores] = useState<ScoreEntry[]>(getLeaderboard());
    const [saved, setSaved] = useState(false);

    const handleSave = () => {
        if (name.length !== 3 || !currentScore) return;

        const newEntry: ScoreEntry = {
            name: name.toUpperCase(),
            score: currentScore,
            date: Date.now()
        };

        saveScore(newEntry);
        setScores(getLeaderboard());
        setSaved(true);
    };

    const isHighScore = currentScore !== undefined && !saved;

    return (
        <div className="container">
            <div className="retro-box">
                <h1>HIGH SCORES</h1>
            </div>

            {isHighScore && (
                <div className="retro-box" style={{ padding: '40px' }}>
                    <h2>NEW RECORD!</h2>
                    <div style={{ fontSize: '48px', marginBottom: '20px' }}>{currentScore}</div>
                    <div style={{ marginBottom: '20px' }}>ENTER INITIALS:</div>
                    <input
                        autoFocus
                        value={name}
                        onChange={e => setName(e.target.value.slice(0, 3).toUpperCase())}
                        style={{
                            width: '150px',
                            textAlign: 'center',
                            fontSize: '48px',
                            letterSpacing: '10px',
                            marginBottom: '20px'
                        }}
                        maxLength={3}
                    />
                    <div>
                        <button
                            onClick={handleSave}
                            disabled={name.length < 3}
                        >
                            SAVE
                        </button>
                    </div>
                </div>
            )}

            <div className="retro-box" style={{ width: '100%', maxWidth: '600px' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                        <tr style={{ borderBottom: '2px solid #fff' }}>
                            <th style={{ padding: '10px', textAlign: 'left' }}>RANK</th>
                            <th style={{ padding: '10px', textAlign: 'center' }}>NAME</th>
                            <th style={{ padding: '10px', textAlign: 'right' }}>SCORE</th>
                        </tr>
                    </thead>
                    <tbody>
                        {scores.length === 0 ? (
                            <tr>
                                <td colSpan={3} style={{ padding: '20px', textAlign: 'center' }}>NO SCORES YET</td>
                            </tr>
                        ) : (
                            scores.map((entry, i) => (
                                <tr key={i} style={{ color: currentScore && entry.score === currentScore && saved ? '#888' : 'inherit' }}>
                                    <td style={{ padding: '10px', textAlign: 'left' }}>{i + 1}</td>
                                    <td style={{ padding: '10px', textAlign: 'center' }}>{entry.name}</td>
                                    <td style={{ padding: '10px', textAlign: 'right' }}>{entry.score}</td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>

            <button onClick={onClose} style={{ marginTop: '20px' }}>
                MAIN MENU
            </button>
        </div>
    );
};
