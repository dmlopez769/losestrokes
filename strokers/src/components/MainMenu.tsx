import React, { useEffect, useRef, useState } from 'react';
import { GameSettings } from '../types';
import { GameShell } from './GameShell';
import { PixelArrow } from './PixelArrow';
import { ControlHints } from './ControlHints';

interface MainMenuProps {
  settings: GameSettings;
  onSettingsChange: (settings: GameSettings) => void;
  onStart: () => void;
  onViewLeaderboard: () => void;
}

interface RowDef {
  field: keyof GameSettings;
  label: string;
  options: number[];
}

const ROWS: RowDef[] = [
  { field: 'songCount', label: 'Songs to guess', options: [5, 10, 15, 20] },
  { field: 'timePerSong', label: 'Time per song', options: [5, 10, 15, 20] },
  { field: 'maxLives', label: 'Max lives', options: [3, 5, 8, 10] },
];

/** The step after the last row: the START / BACK buttons. */
const BUTTON_STEP = ROWS.length;

type MenuScreen = 'home' | 'settings';
type HomeFocus = 'start' | 'leaderboard';
type ButtonFocus = 'start' | 'back';

export const MainMenu: React.FC<MainMenuProps> = ({
  settings,
  onSettingsChange,
  onStart,
  onViewLeaderboard,
}) => {
  const [screen, setScreenState] = useState<MenuScreen>('home');
  const [homeFocus, setHomeFocus] = useState<HomeFocus>('start');
  // Settings are picked one row at a time: rows before `step` are locked in,
  // the row at `step` is being picked, rows after it are still dim.
  const [step, setStepState] = useState(0);
  const [buttonFocus, setButtonFocus] = useState<ButtonFocus>('start');

  // Mirrored in refs so fast repeated key presses (before React re-renders
  // and the key handler is re-attached) still each count.
  const screenRef = useRef(screen);
  const stepRef = useRef(step);
  const setScreen = (s: MenuScreen) => {
    screenRef.current = s;
    setScreenState(s);
  };
  const setStep = (n: number) => {
    stepRef.current = n;
    setStepState(n);
  };

  const openSettings = () => {
    setStep(0);
    setButtonFocus('start');
    setScreen('settings');
  };
  const goHome = () => setScreen('home');
  const stepBack = () => {
    if (stepRef.current === 0) goHome();
    else setStep(stepRef.current - 1);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const screen = screenRef.current;
      const step = stepRef.current;
      if (screen === 'home') {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          setHomeFocus((f) => (f === 'start' ? 'leaderboard' : 'start'));
        } else if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (homeFocus === 'start') openSettings();
          else onViewLeaderboard();
        }
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        goHome();
        return;
      }
      if (e.key === 'Backspace' || e.key === 'ArrowUp') {
        e.preventDefault();
        stepBack();
        return;
      }

      if (step === BUTTON_STEP) {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault();
          setButtonFocus((f) => (f === 'start' ? 'back' : 'start'));
        } else if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (buttonFocus === 'start') onStart();
          else goHome();
        }
        return;
      }

      const row = ROWS[step];
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        const dir = e.key === 'ArrowRight' ? 1 : -1;
        const i = Math.max(0, row.options.indexOf(settings[row.field]));
        const next = row.options[Math.max(0, Math.min(row.options.length - 1, i + dir))];
        onSettingsChange({ ...settings, [row.field]: next });
      } else if (e.key === 'Enter' || e.key === ' ') {
        // The only way forward: lock this row in.
        e.preventDefault();
        setStep(step + 1);
      }
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, homeFocus, step, buttonFocus, settings, onSettingsChange, onStart, onViewLeaderboard]);

  const title = (
    <h1 className="title-display">
      <img
        className="title-mark"
        src={`${process.env.PUBLIC_URL}/assets/title-what-the-strokes.png`}
        alt="What The Strokes?"
        draggable={false}
      />
    </h1>
  );

  if (screen === 'home') {
    return (
      <GameShell>
        {title}
        <div className="menu-stack">
          <button
            type="button"
            className={`menu-item ${homeFocus === 'start' ? 'is-active' : 'is-dim'}`}
            onMouseEnter={() => setHomeFocus('start')}
            onClick={openSettings}
          >
            <PixelArrow />
            Insert Coin (Start)
          </button>
          <button
            type="button"
            className={`menu-item ${homeFocus === 'leaderboard' ? 'is-active' : 'is-dim'}`}
            onMouseEnter={() => setHomeFocus('leaderboard')}
            onClick={onViewLeaderboard}
          >
            <PixelArrow />
            Leaderboard
          </button>
        </div>
        <ControlHints
          hints={[
            { keys: ['↑', '↓'], label: 'Move' },
            { keys: ['Enter'], label: 'Select' },
          ]}
        />
      </GameShell>
    );
  }

  return (
    <GameShell>
      {title}

      <div className="settings-block">
        {ROWS.map((row, i) => (
          <SettingRow
            key={row.field}
            label={row.label}
            options={row.options}
            value={settings[row.field]}
            state={i < step ? 'done' : i === step ? 'picking' : 'locked'}
            onPick={(v) => {
              onSettingsChange({ ...settings, [row.field]: v });
              // Clicking in the row being picked also locks it in.
              if (i === step) setStep(step + 1);
            }}
          />
        ))}

        <div className={`arcade-btns ${step === BUTTON_STEP ? '' : 'is-locked'}`}>
          {(['start', 'back'] as ButtonFocus[]).map((b) => (
            <button
              key={b}
              type="button"
              disabled={step !== BUTTON_STEP}
              className={`arcade-btn ${step === BUTTON_STEP && buttonFocus === b ? 'is-hot' : ''}`}
              onMouseEnter={() => setButtonFocus(b)}
              onClick={b === 'start' ? onStart : goHome}
            >
              {b === 'start' ? 'Start' : 'Back'}
            </button>
          ))}
        </div>
      </div>

      <ControlHints
        hints={
          step === BUTTON_STEP
            ? [
                { keys: ['←', '→'], label: 'Move' },
                { keys: ['Enter'], label: 'Select' },
                { keys: ['⌫'], label: 'Edit', onClick: stepBack },
                { keys: ['Esc'], label: 'Menu', onClick: goHome },
              ]
            : [
                { keys: ['←', '→'], label: 'Change' },
                { keys: ['Enter'], label: 'Lock in' },
                { keys: ['⌫'], label: 'Back', onClick: stepBack },
                { keys: ['Esc'], label: 'Menu', onClick: goHome },
              ]
        }
      />
    </GameShell>
  );
};

interface SettingRowProps {
  label: string;
  options: number[];
  value: number;
  state: 'done' | 'picking' | 'locked';
  onPick: (value: number) => void;
}

const SettingRow: React.FC<SettingRowProps> = ({ label, options, value, state, onPick }) => (
  <div className={`settings-row is-${state}`}>
    <p className="ui-label">{label}</p>
    <div className="settings-options" role="group" aria-label={label}>
      {options.map((opt) => (
        <button
          key={opt}
          type="button"
          tabIndex={-1}
          disabled={state === 'locked'}
          className={`option-chip ${opt === value ? 'is-selected' : ''}`}
          onClick={() => onPick(opt)}
        >
          {opt}
        </button>
      ))}
    </div>
  </div>
);
