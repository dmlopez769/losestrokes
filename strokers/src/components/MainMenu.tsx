import React from 'react';
import { GameSettings } from '../types';

interface MainMenuProps {
    settings: GameSettings;
    onSettingsChange: (settings: GameSettings) => void;
    onStart: () => void;
    onViewLeaderboard: () => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({
    settings,
    onSettingsChange,
    onStart,
    onViewLeaderboard,
}) => {
    const handleChange = (field: keyof GameSettings, value: number) => {
        onSettingsChange({ ...settings, [field]: value });
    };

    return (
        <div className="container">
            <div className="retro-box">
                <h1>THE STROKES<br />GUESSING GAME</h1>
            </div>

            <div className="retro-box" style={{ width: '100%', maxWidth: '500px' }}>
                <h2>SETTINGS</h2>

                <div style={{ marginBottom: '20px', textAlign: 'left' }}>
                    <label style={{ display: 'block', marginBottom: '5px' }}>
                        SONGS TO GUESS: {settings.songCount}
                    </label>
                    <input
                        type="range"
                        min="1"
                        max="20"
                        value={settings.songCount}
                        onChange={(e) => handleChange('songCount', parseInt(e.target.value))}
                        style={{ width: '100%' }}
                    />
                </div>

                <div style={{ marginBottom: '20px', textAlign: 'left' }}>
                    <label style={{ display: 'block', marginBottom: '5px' }}>
                        TIME PER SONG: {settings.timePerSong}s
                    </label>
                    <input
                        type="range"
                        min="1"
                        max="30"
                        step="1"
                        value={settings.timePerSong}
                        onChange={(e) => handleChange('timePerSong', parseInt(e.target.value))}
                        style={{ width: '100%' }}
                    />
                </div>

                <div style={{ marginBottom: '30px', textAlign: 'left' }}>
                    <label style={{ display: 'block', marginBottom: '5px' }}>
                        MAX LIVES: {settings.maxLives}
                    </label>
                    <input
                        type="range"
                        min="1"
                        max="10"
                        value={settings.maxLives}
                        onChange={(e) => handleChange('maxLives', parseInt(e.target.value))}
                        style={{ width: '100%' }}
                    />
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
                    <button onClick={onStart}>INSERT COIN (START)</button>
                    <button onClick={onViewLeaderboard}>HIGH SCORES</button>
                </div>
            </div>

            <div style={{ marginTop: '20px', fontSize: '16px', color: '#666' }}>
                © 2025 STROKERS CORP
            </div>
        </div>
    );
};
