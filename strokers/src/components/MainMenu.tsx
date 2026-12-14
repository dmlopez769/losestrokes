import React, { useEffect, useRef, useState } from 'react';
import { GameSettings } from '../types';
import { GameShell } from './GameShell';
import { PixelArrow } from './PixelArrow';
import { ControlHints } from './ControlHints';
import { crowd, useCrowdMuted } from '../utils/crowd';
import { sfx } from '../utils/sfx';
import { useJolt } from './useJolt';

interface MainMenuProps {
  settings: GameSettings;
  onSettingsChange: (settings: GameSettings) => void;
  /** Starts a ranked game on the fixed ranked settings. */
  onStartRanked: () => void;
  /** Starts an unranked game on the settings picked here. */
  onStartCustom: () => void;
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

/** The step after the last row: the START button. */
const BUTTON_STEP = ROWS.length;

type MenuScreen = 'home' | 'settings';
type HomeFocus = 'ranked' | 'custom' | 'leaderboard';
const HOME_ITEMS: HomeFocus[] = ['ranked', 'custom', 'leaderboard'];
const HOME_LABELS: Record<HomeFocus, string> = {
  ranked: 'Insert Coin (Ranked)',
  custom: 'Free Play (Custom)',
  leaderboard: 'Leaderboard',
};

export const MainMenu: React.FC<MainMenuProps> = ({ settings, onSettingsChange, onStartRanked, onStartCustom, onViewLeaderboard }) => {
  const [screen, setScreenState] = useState<MenuScreen>('home');
  const [homeFocus, setHomeFocus] = useState<HomeFocus>('ranked');
  // Settings are picked one row at a time: rows before `step` are locked in,
  // the row at `step` is being picked, rows after it are still dim.
  const [step, setStepState] = useState(0);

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

  const { bump, joltClass, flash } = useJolt();

  // The title slams in (with a jolt) every time the home screen comes up.
  useEffect(() => {
    if (screen === 'home') bump('title');
  }, [screen, bump]);

  const crowdMuted = useCrowdMuted();
  const crowdHint = {
    keys: ['M'],
    label: crowdMuted ? 'Unmute crowd' : 'Mute crowd',
    onClick: () => {
      sfx('select');
      crowd.toggleMuted();
    },
  };

  const runHome = (item: HomeFocus) => {
    if (item === 'ranked') {
      sfx('coin');
      onStartRanked();
    } else if (item === 'custom') openSettings();
    else {
      sfx('select');
      onViewLeaderboard();
    }
  };

  const openSettings = () => {
    sfx('coin');
    setStep(0);
    setScreen('settings');
  };
  const goHome = () => {
    sfx('back');
    setScreen('home');
  };
  const stepBack = () => {
    if (stepRef.current === 0) return goHome();
    sfx('back');
    setStep(stepRef.current - 1);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const screen = screenRef.current;
      const step = stepRef.current;
      // M mutes the crowd on both menu screens.
      if (e.key.toLowerCase() === 'm' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) {
        crowdHint.onClick();
        return;
      }
      if (screen === 'home') {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          sfx('move');
          const d = e.key === 'ArrowDown' ? 1 : -1;
          setHomeFocus((f) => HOME_ITEMS[(HOME_ITEMS.indexOf(f) + d + HOME_ITEMS.length) % HOME_ITEMS.length]);
        } else if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          runHome(homeFocus);
        }
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        goHome();
        return;
      }
      if (e.key === 'Backspace') {
        e.preventDefault();
        stepBack();
        return;
      }

      if (step === BUTTON_STEP) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          sfx('coin');
          onStartCustom();
        }
        return;
      }

      const row = ROWS[step];
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        const dir = e.key === 'ArrowRight' ? 1 : -1;
        const i = Math.max(0, row.options.indexOf(settings[row.field]));
        const next = row.options[Math.max(0, Math.min(row.options.length - 1, i + dir))];
        if (next !== settings[row.field]) sfx('move');
        onSettingsChange({ ...settings, [row.field]: next });
      } else if (e.key === 'Enter' || e.key === ' ') {
        // The only way forward: lock this row in.
        e.preventDefault();
        sfx('select');
        bump('lock');
        setStep(step + 1);
      }
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, homeFocus, step, settings, onSettingsChange, onStartRanked, onStartCustom, onViewLeaderboard]);

  // Keyed by screen so returning home remounts it and replays the slam.
  const title = (
    <h1 key={screen} className="title-display">
      <img
        className={`title-mark ${screen === 'home' ? 'slam slam--title' : ''}`}
        src={`${process.env.PUBLIC_URL}/assets/title-what-the-strokes.png`}
        alt="What The Strokes?"
        draggable={false}
      />
    </h1>
  );

  if (screen === 'home') {
    return (
      <>
        {flash}
        <GameShell logoSpinKey="s" className={joltClass}>
          {title}
          <div className="menu-stack">
            {HOME_ITEMS.map((item) => (
              <button
                key={item}
                type="button"
                className={`menu-item ${homeFocus === item ? 'is-active' : 'is-dim'}`}
                onMouseEnter={() => {
                  if (homeFocus !== item) sfx('move');
                  setHomeFocus(item);
                }}
                onClick={() => runHome(item)}
              >
                <PixelArrow />
                <FocusLabel active={homeFocus === item}>{HOME_LABELS[item]}</FocusLabel>
              </button>
            ))}
          </div>
          <ControlHints
            hints={[{ keys: ['↑', '↓'], label: 'Move' }, { keys: ['Enter'], label: 'Select' }, crowdHint]}
          />
        </GameShell>
      </>
    );
  }

  return (
    <>
      {flash}
      <GameShell className={joltClass}>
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
                sfx('select');
                onSettingsChange({ ...settings, [row.field]: v });
                // Clicking in the row being picked also locks it in.
                if (i === step) {
                  bump('lock');
                  setStep(step + 1);
                }
              }}
            />
          ))}

          <div className={`arcade-btns ${step === BUTTON_STEP ? '' : 'is-locked'}`}>
            <button
              type="button"
              disabled={step !== BUTTON_STEP}
              className={`arcade-btn arcade-btn--wide ${step === BUTTON_STEP ? 'is-hot' : ''}`}
              onClick={() => {
                sfx('coin');
                onStartCustom();
              }}
            >
              Start
            </button>
          </div>
        </div>

        <ControlHints
          hints={
            step === BUTTON_STEP
              ? [
                  { keys: ['Enter'], label: 'Start' },
                  { keys: ['⌫'], label: 'Edit', onClick: stepBack },
                  { keys: ['Esc'], label: 'Menu', onClick: goHome },
                  crowdHint,
                ]
              : [
                  { keys: ['←', '→'], label: 'Change' },
                  { keys: ['Enter'], label: 'Lock in' },
                  { keys: ['⌫'], label: 'Back', onClick: stepBack },
                  { keys: ['Esc'], label: 'Menu', onClick: goHome },
                  crowdHint,
                ]
          }
        />
      </GameShell>
    </>
  );
};

/** A menu label that slams in each time it gains focus. */
const FocusLabel: React.FC<{ active: boolean; children: React.ReactNode }> = ({ active, children }) => (
  // The key change remounts the span, which restarts the slam.
  <span key={active ? 'on' : 'off'} className={active ? 'slam slam--xs' : ''}>
    {children}
  </span>
);

interface SettingRowProps {
  label: string;
  options: number[];
  value: number;
  state: 'done' | 'picking' | 'locked';
  onPick: (value: number) => void;
}

const SettingRow: React.FC<SettingRowProps> = ({ label, options, value, state, onPick }) => {
  // Only numbers you change slam in, not the ones already set on arrival.
  // Once the row has changed at all, every new value slams, including a
  // return to the value it opened with.
  const prev = useRef(value);
  const changed = useRef(false);
  if (prev.current !== value) {
    prev.current = value;
    changed.current = true;
  }
  return (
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
            {opt === value && changed.current ? (
              <span key={value} className="slam slam--xs">
                {opt}
              </span>
            ) : (
              opt
            )}
          </button>
        ))}
      </div>
    </div>
  );
};
