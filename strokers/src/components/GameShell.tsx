import React from 'react';
import { StrokesLogo } from './StrokesLogo';

interface GameShellProps {
  children: React.ReactNode;
  showLogo?: boolean;
  className?: string;
  /** Passed to the logo: a key that spins it. */
  logoSpinKey?: string;
}

/** Shared branded shell: content left, Strokes pixel logo right (Figma layout). */
export const GameShell: React.FC<GameShellProps> = ({
  children,
  showLogo = true,
  className = '',
  logoSpinKey,
}) => (
  <div className={`game-shell ${showLogo ? '' : 'game-shell--centered'} ${className}`.trim()}>
    <div className="game-shell__content">{children}</div>
    {showLogo && (
      <div className="game-shell__brand" aria-hidden>
        <StrokesLogo size="lg" spinKey={logoSpinKey} />
      </div>
    )}
  </div>
);
