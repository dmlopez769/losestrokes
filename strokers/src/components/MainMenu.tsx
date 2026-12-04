import React, { useEffect, useState } from 'react';
import { GameSettings } from '../types';
import { GameShell } from './GameShell';
import { PixelArrow } from './PixelArrow';

interface MainMenuProps {
  settings: GameSettings;
  onSettingsChange: (settings: GameSettings) => void;
  onStart: () => void;
  onViewLeaderboard: () => void;
}

const SONG_OPTIONS = [5, 10, 15, 20];
const TIME_OPTIONS = [5, 10, 15, 20];
const LIVES_OPTIONS = [3, 5, 8, 10];

type MenuScreen = 'home' | 'settings';
type HomeFocus = 'start' | 'leaderboard';
type SettingsFocus = 'songs' | 'time' | 'lives' | 'start';

export const MainMenu: React.FC<MainMenuProps> = ({
  settings,
  onSettingsChange,
  onStart,
  onViewLeaderboard,
}) => {
  const [screen, setScreen] = useState<MenuScreen>('home');
  const [homeFocus, setHomeFocus] = useState<HomeFocus>('start');
  const [settingsFocus, setSettingsFocus] = useState<SettingsFocus>('songs');

  const setField = (field: keyof GameSettings, value: number) => {
    onSettingsChange({ ...settings, [field]: value });
  };

  useEffect(() => {
    const applyField = (field: keyof GameSettings, value: number) => {
      onSettingsChange({ ...settings, [field]: value });
    };

    const onKey = (e: KeyboardEvent) => {
      if (screen === 'home') {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          setHomeFocus((f) => (f === 'start' ? 'leaderboard' : 'start'));
        } else if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (homeFocus === 'start') setScreen('settings');
          else onViewLeaderboard();
        }
        return;
      }

      const order: SettingsFocus[] = ['songs', 'time', 'lives', 'start'];
      const idx = order.indexOf(settingsFocus);

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSettingsFocus(order[Math.min(order.length - 1, idx + 1)]);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSettingsFocus(order[Math.max(0, idx - 1)]);
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        const dir = e.key === 'ArrowRight' ? 1 : -1;
        if (settingsFocus === 'songs') {
          const i = SONG_OPTIONS.indexOf(settings.songCount);
          const next = SONG_OPTIONS[Math.max(0, Math.min(SONG_OPTIONS.length - 1, (i < 0 ? 0 : i) + dir))];
          applyField('songCount', next);
        } else if (settingsFocus === 'time') {
          const i = TIME_OPTIONS.indexOf(settings.timePerSong);
          const next = TIME_OPTIONS[Math.max(0, Math.min(TIME_OPTIONS.length - 1, (i < 0 ? 0 : i) + dir))];
          applyField('timePerSong', next);
        } else if (settingsFocus === 'lives') {
          const i = LIVES_OPTIONS.indexOf(settings.maxLives);
          const next = LIVES_OPTIONS[Math.max(0, Math.min(LIVES_OPTIONS.length - 1, (i < 0 ? 0 : i) + dir))];
          applyField('maxLives', next);
        }
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (settingsFocus === 'start') onStart();
      } else if (e.key === 'Escape' || e.key === 'Backspace') {
        e.preventDefault();
        setScreen('home');
      }
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen, homeFocus, settingsFocus, settings, onSettingsChange, onStart, onViewLeaderboard]);

  return (
    <GameShell>
      <div>
        <h1 className="title-display">
          <img
            className="title-mark"
            src={`${process.env.PUBLIC_URL}/assets/title-what-the-strokes.png`}
            alt="What The Strokes?"
            draggable={false}
          />
        </h1>
      </div>

      {screen === 'home' ? (
        <>
          <div className="menu-stack" style={{ marginTop: 'auto', marginBottom: '8px' }}>
            <button
              type="button"
              className={`menu-item ${homeFocus === 'start' ? 'is-active' : 'is-dim'}`}
              onMouseEnter={() => setHomeFocus('start')}
              onFocus={() => setHomeFocus('start')}
              onClick={() => setScreen('settings')}
            >
              <PixelArrow />
              Insert Coin (Start)
            </button>
            <button
              type="button"
              className={`menu-item ${homeFocus === 'leaderboard' ? 'is-active' : 'is-dim'}`}
              onMouseEnter={() => setHomeFocus('leaderboard')}
              onFocus={() => setHomeFocus('leaderboard')}
              onClick={onViewLeaderboard}
            >
              <PixelArrow />
              Leaderboard
            </button>
          </div>
          <div className="footer-note">© Strokers Corp — Guess The Strokes</div>
        </>
      ) : (
        <>
          <div className="settings-block">
            <SettingRow
              label="Songs to guess"
              options={SONG_OPTIONS}
              value={settings.songCount}
              active={settingsFocus === 'songs'}
              blockHighlight
              onFocus={() => setSettingsFocus('songs')}
              onSelect={(v) => {
                setSettingsFocus('songs');
                setField('songCount', v);
              }}
            />
            <SettingRow
              label="Time per song"
              options={TIME_OPTIONS}
              value={settings.timePerSong}
              active={settingsFocus === 'time'}
              onFocus={() => setSettingsFocus('time')}
              onSelect={(v) => {
                setSettingsFocus('time');
                setField('timePerSong', v);
              }}
            />
            <SettingRow
              label="Max lives"
              options={LIVES_OPTIONS}
              value={settings.maxLives}
              active={settingsFocus === 'lives'}
              onFocus={() => setSettingsFocus('lives')}
              onSelect={(v) => {
                setSettingsFocus('lives');
                setField('maxLives', v);
              }}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '20px' }}>
            <button
              type="button"
              className={`btn-start ${settingsFocus === 'start' ? 'is-hot' : ''}`}
              onMouseEnter={() => setSettingsFocus('start')}
              onFocus={() => setSettingsFocus('start')}
              onClick={onStart}
            >
              Start
            </button>
            <button type="button" className="btn-ghost" onClick={() => setScreen('home')}>
              Back
            </button>
          </div>
        </>
      )}
    </GameShell>
  );
};

interface SettingRowProps {
  label: string;
  options: number[];
  value: number;
  active: boolean;
  blockHighlight?: boolean;
  onFocus: () => void;
  onSelect: (value: number) => void;
}

const SettingRow: React.FC<SettingRowProps> = ({
  label,
  options,
  value,
  active,
  blockHighlight = false,
  onFocus,
  onSelect,
}) => (
  <div
    className={`settings-row ${active ? '' : 'is-inactive'}`}
    onMouseEnter={onFocus}
  >
    <p className="ui-label">{label}</p>
    <div className="settings-options" role="group" aria-label={label}>
      {options.map((opt) => {
        const selected = opt === value;
        return (
          <button
            key={opt}
            type="button"
            className={`option-chip ${selected ? 'is-selected' : ''} ${
              selected && blockHighlight && active ? 'has-block' : ''
            }`}
            onClick={() => onSelect(opt)}
            onFocus={onFocus}
          >
            {opt}
          </button>
        );
      })}
    </div>
  </div>
);
