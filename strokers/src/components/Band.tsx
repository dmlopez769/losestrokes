import React from 'react';

/*
 * The band as pixel sprites, drawn on a 12×25 grid. Each letter in a row is
 * one pixel; '.' is empty. Colours are per member, so the shared letters
 * (H hair, s skin, e eyes, m mouth, J jacket, T shirt, A shirt accent,
 * W white, G graphic, P pants, B shoes) can mean different things.
 */

type Palette = Record<string, string>;

interface Member {
  name: string;
  rows: string[];
  palette: Palette;
}

const SKIN = { s: '#f0c09a', m: '#c98a6a', e: '#2b1a12' };

const LEGS = [
  '.sPPPPPPPPs.',
  '..PPPPPPPP..',
  '..PPP..PPP..',
  '..PPP..PPP..',
  '..PPP..PPP..',
  '..PPP..PPP..',
  '..PPP..PPP..',
  '..BBB..BBB..',
  '.BBBB..BBBB.',
];

const SHORT_FACE = ['..sesssses..', '..ssssssss..', '..sssmmsss..', '...ssssss...', '.....ss.....'];

const MEMBERS: Member[] = [
  {
    // Grey jacket over a red floral shirt.
    name: 'Julian',
    rows: [
      '...HHHHH....',
      '..HHHHHHHH..',
      '.HHHHHHHHHH.',
      '..HHssssHH..',
      ...SHORT_FACE,
      '..JJTATTJJ..',
      '.JJJATTAJJJ.',
      '.JJJTATTJJJ.',
      '.JJJTTATJJJ.',
      '.JJJATTAJJJ.',
      '.JJJTATTJJJ.',
      '.JJJTTTTJJJ.',
      ...LEGS,
    ],
    palette: { ...SKIN, H: '#5a3a22', J: '#8f969e', T: '#ece6dc', A: '#c8423c', P: '#34363c', B: '#e8e8e8' },
  },
  {
    // Long hair, striped hockey jersey.
    name: 'Nick',
    rows: [
      '...HHHHHH...',
      '..HHHHHHHH..',
      '.HHHHHHHHHH.',
      '.HHssssssHH.',
      '.HsessssesH.',
      '.HssssssssH.',
      '.HsssmmsssH.',
      '.HHssssssHH.',
      '.HH..ss..HH.',
      '..JJJJJJJJ..',
      '.JJJJJJJJJJ.',
      '.JWWWWWWWWJ.',
      '.JAAAAAAAAJ.',
      '.JWWWWWWWWJ.',
      '.JJJJJJJJJJ.',
      '.JJJJJJJJJJ.',
      ...LEGS,
    ],
    palette: { ...SKIN, H: '#8a5a30', J: '#2f4fa0', W: '#f0f0f0', A: '#c8323a', P: '#8a8f96', B: '#6a4a30' },
  },
  {
    // Big curls, black graphic tee.
    name: 'Albert',
    rows: [
      '..HHHHHHHH..',
      '.HHHHHHHHHH.',
      '.HHHHHHHHHH.',
      '.HHssssssHH.',
      '.HsessssesH.',
      '..ssssssss..',
      '..sssmmsss..',
      '...ssssss...',
      '.....ss.....',
      '..TTTTTTTT..',
      '.TTTTTTTTTT.',
      '.TTTGGGGTTT.',
      '.sTTGAAGTTs.',
      '.sTTGAAGTTs.',
      '.sTTTGGTTTs.',
      '.sTTTTTTTTs.',
      ...LEGS,
    ],
    palette: { ...SKIN, H: '#4a2e1c', T: '#1e1e22', G: '#9aa4b0', A: '#4a6a90', P: '#8a8f96', B: '#e8e8e8' },
  },
  {
    // Black fringe, all-white suit.
    name: 'Nikolai',
    rows: [
      '...HHHHHH...',
      '..HHHHHHHH..',
      '..HHHHHHHH..',
      '..HHHHssHH..',
      ...SHORT_FACE,
      '..JJTTTTJJ..',
      '.JJJTTTTJJJ.',
      '.JJJTTTTJJJ.',
      '.JJJTTTTJJJ.',
      '.JJJTTTTJJJ.',
      '.JJJTTTTJJJ.',
      '.JJJTTTTJJJ.',
      ...LEGS,
    ],
    palette: { ...SKIN, H: '#141414', J: '#e8e4dc', T: '#c9c2b5', P: '#e8e4dc', B: '#2a2a2a' },
  },
  {
    // Denim jacket over a white tee.
    name: 'Fab',
    rows: [
      '...HHHHHH...',
      '..HHHHHHHH..',
      '.HHHHHHHHHH.',
      '..HsssssHH..',
      ...SHORT_FACE,
      '..JJTTTTJJ..',
      '.JJJTTTTJJJ.',
      '.JJJTTTTJJJ.',
      '.JJJTTTTJJJ.',
      '.JJJTTTTJJJ.',
      '.JJJTTTTJJJ.',
      '.JJJTTTTJJJ.',
      ...LEGS,
    ],
    palette: { ...SKIN, H: '#241a14', J: '#4f6f96', T: '#f0f0f0', P: '#2e3440', B: '#e8e8e8' },
  },
];

const Sprite: React.FC<{ member: Member }> = ({ member }) => (
  <svg
    className="band__sprite"
    viewBox="0 0 12 25"
    shapeRendering="crispEdges"
    aria-hidden
  >
    {member.rows.flatMap((row, y) =>
      row.split('').map((ch, x) =>
        ch === '.' ? null : (
          <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={member.palette[ch] ?? '#ff00ff'} />
        ),
      ),
    )}
  </svg>
);

export type BandMood = 'idle' | 'rock' | 'cheer' | 'flinch';

/** The five members on a little stage. `mood` drives how they move. */
export const Band: React.FC<{ mood?: BandMood; className?: string }> = ({ mood = 'idle', className = '' }) => (
  <div className={`band band--${mood} ${className}`.trim()} aria-hidden>
    {MEMBERS.map((m, i) => (
      <div key={m.name} className="band__member" style={{ '--i': i } as React.CSSProperties}>
        <Sprite member={m} />
      </div>
    ))}
  </div>
);
