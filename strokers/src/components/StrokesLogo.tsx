import React, { useEffect, useRef } from 'react';

interface StrokesLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'bg';
  className?: string;
  alt?: string;
  /** A key that spins the logo, like clicking it (an unlisted easter egg). */
  spinKey?: string;
}

const LOGO_SRC = `${process.env.PUBLIC_URL}/assets/strokes-logo.png`;

/** Number of stacked slices that form the extruded body of the relic. */
const RELIC_LAYERS = 14;

export const StrokesLogo: React.FC<StrokesLogoProps> = ({
  size = 'lg',
  className = '',
  alt = 'The Strokes',
  spinKey,
}) => {
  const spinRef = useRef<HTMLDivElement>(null);

  // Restart the spin on every click, even mid-spin.
  const spin = () => {
    const el = spinRef.current;
    if (!el) return;
    el.classList.remove('is-spinning');
    void el.offsetWidth; // force reflow so the animation restarts
    el.classList.add('is-spinning');
  };

  useEffect(() => {
    if (!spinKey) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key.toLowerCase() === spinKey.toLowerCase()) spin();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spinKey]);

  // Small and background logos stay flat: the 3D relic only makes sense at display size.
  if (size === 'sm' || size === 'bg') {
    const flatClass =
      size === 'sm' ? 'strokes-logo strokes-logo--sm' : 'strokes-logo play-layout__logo-bg';
    return (
      <img
        src={LOGO_SRC}
        alt={alt}
        className={`${flatClass} ${className}`.trim()}
        draggable={false}
      />
    );
  }

  return (
    <div
      className={`relic relic--${size} ${className}`.trim()}
      role="img"
      aria-label={alt}
      onClick={spin}
    >
      <div className="relic__aura" />
      <div className="relic__float">
        <div
          className="relic__spin"
          ref={spinRef}
          onAnimationEnd={(e) => {
            if (e.animationName === 'relic-spin') e.currentTarget.classList.remove('is-spinning');
          }}
        >
          {Array.from({ length: RELIC_LAYERS }, (_, i) => {
            const depth = RELIC_LAYERS - i; // back-most slice first
            // Bright on both outer faces, darker toward the core, so the back looks good mid-spin.
            const fromCore = Math.abs(i - (RELIC_LAYERS - 1) / 2) / ((RELIC_LAYERS - 1) / 2);
            const shade = i === 0 ? 1 : 0.3 + 0.45 * fromCore;
            return (
              <img
                key={depth}
                src={LOGO_SRC}
                alt=""
                aria-hidden
                draggable={false}
                className="relic__layer"
                style={{
                  transform: `translateZ(calc(var(--relic-step) * -${depth}))`,
                  filter: `brightness(${shade.toFixed(2)}) saturate(1.3)`,
                }}
              />
            );
          })}
          <img
            src={LOGO_SRC}
            alt=""
            aria-hidden
            draggable={false}
            className="relic__layer relic__face"
          />
          <div
            className="relic__sheen"
            style={{
              WebkitMaskImage: `url(${LOGO_SRC})`,
              maskImage: `url(${LOGO_SRC})`,
            }}
          />
        </div>
      </div>
      <div className="relic__shadow" />
    </div>
  );
};
