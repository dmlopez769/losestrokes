import React from 'react';

// 9×8 pixel heart. 'x' = fill, 'o' = highlight.
const HEART = [
  '.xx...xx.',
  'xoxx.xxxx',
  'xoxxxxxxx',
  'xxxxxxxxx',
  '.xxxxxxx.',
  '..xxxxx..',
  '...xxx...',
  '....x....',
];

export const PixelHeart: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg className={`pixel-heart ${className}`.trim()} viewBox="0 0 9 8" shapeRendering="crispEdges" aria-hidden>
    {HEART.flatMap((row, y) =>
      row.split('').map((ch, x) =>
        ch === '.' ? null : (
          <rect
            key={`${x}-${y}`}
            x={x}
            y={y}
            width={1}
            height={1}
            className={ch === 'o' ? 'pixel-heart__shine' : 'pixel-heart__fill'}
          />
        ),
      ),
    )}
  </svg>
);
