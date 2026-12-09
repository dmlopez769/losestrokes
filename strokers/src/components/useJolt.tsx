import React, { useCallback, useState } from 'react';

/**
 * Screen shake + flash, shared by every screen. Each kind sets its own
 * strength in index.css (`.jolt--<kind>`, `.fx-flash--<kind>`).
 */
export type JoltKind = 'click' | 'go' | 'good' | 'bad' | 'tick' | 'lock' | 'title';

export const useJolt = () => {
  const [jolt, setJolt] = useState<{ n: number; kind: JoltKind }>({ n: 0, kind: 'click' });
  // Bumping `n` replays the animation.
  const bump = useCallback((kind: JoltKind) => setJolt((j) => ({ n: j.n + 1, kind })), []);

  // Two copies of each shake (a/b) so a new jolt restarts the animation.
  const joltClass = jolt.n > 0 ? `jolt jolt--${jolt.kind} jolt--${jolt.n % 2 ? 'a' : 'b'}` : '';

  // Render the flash outside the shaking element: a transform on an
  // ancestor would shrink its fixed positioning to that element.
  const flash =
    jolt.n > 0 ? <div key={`flash-${jolt.n}`} className={`fx-flash fx-flash--${jolt.kind}`} aria-hidden /> : null;

  return { bump, joltClass, flash };
};
