import React from 'react';

export interface Hint {
  keys: string[];
  label: string;
  /** Makes the hint clickable, for mouse and touch players. */
  onClick?: () => void;
}

/** Arcade-cabinet style control legend, pinned to the bottom of the screen. */
export const ControlHints: React.FC<{ hints: Hint[] }> = ({ hints }) => (
  <div className="hints" role="note" aria-label="Controls">
    {hints.map((h) => {
      const body = (
        <>
          {h.keys.map((k) => (
            <kbd key={k} className="hints__key">
              {k}
            </kbd>
          ))}
          <span>{h.label}</span>
        </>
      );
      return h.onClick ? (
        <button key={h.label} type="button" className="hints__item is-clickable" onClick={h.onClick}>
          {body}
        </button>
      ) : (
        <span key={h.label} className="hints__item">
          {body}
        </span>
      );
    })}
  </div>
);
