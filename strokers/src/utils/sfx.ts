/*
 * Arcade UI sounds, synthesised with the Web Audio API (no audio files).
 * Each note is two slightly detuned square waves (a chorused, wider tone)
 * over a triangle an octave below for body, so they sound full rather than
 * like a thin single beep.
 *
 *   move   – a quick tick when the cursor moves
 *   select – one punchy note that snaps up an octave, like a confirm stamp
 *   back   – a soft note that slides down, like backing out
 *   coin   – the big one, for START / Insert Coin / Play again
 *
 * And a drum sound for the count-in, built from noise instead:
 *   stick  – drumsticks clicked together: a woody knock plus a bright tick
 */

export type SfxName = 'move' | 'select' | 'back' | 'coin' | 'stick';
type ToneName = Exclude<SfxName, 'stick'>;

/** A note, optionally sliding to `to` (Hz) over its first third. */
type Note = [freq: number, start: number, dur: number, to?: number];

const SOUNDS: Record<ToneName, { notes: Note[]; gain: number }> = {
  move: { notes: [[440, 0, 0.06]], gain: 0.06 },
  select: { notes: [[392, 0, 0.15, 784]], gain: 0.065 },
  back: { notes: [[440, 0, 0.17, 220]], gain: 0.055 },
  coin: { notes: [[494, 0, 0.09], [659, 0.09, 0.45]], gain: 0.07 },
};

let ctx: AudioContext | null = null;
let out: GainNode | null = null;

const context = () => {
  if (!ctx) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    ctx = new Ctx();
    // Soften the square wave's top end a little.
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 3400;
    out = ctx.createGain();
    out.gain.value = 1;
    out.connect(tone).connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
};

let noiseBuf: AudioBuffer | null = null;

const noise = (c: AudioContext) => {
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
};

/** A filtered noise burst with a sharp attack and exponential decay. */
const burst = (c: AudioContext, t: number, type: BiquadFilterType, freq: number, q: number, gain: number, decay: number) => {
  const src = c.createBufferSource();
  src.buffer = noise(c);
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const amp = c.createGain();
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  // Drums bypass the square-wave tone filter so the top end stays crisp.
  src.connect(f).connect(amp).connect(c.destination);
  src.start(t);
  src.stop(t + decay + 0.02);
};

/** A short pitched ping that drops fast: the "tock" of wood on wood. */
const knock = (c: AudioContext, t: number, freq: number, gain: number, decay: number) => {
  const osc = c.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(freq * 0.6, t + decay);
  const amp = c.createGain();
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  osc.connect(amp).connect(c.destination);
  osc.start(t);
  osc.stop(t + decay + 0.02);
};

const stick = (c: AudioContext, t: number) => {
  knock(c, t, 1650, 0.55, 0.05);
  burst(c, t, 'bandpass', 3200, 2.5, 0.85, 0.035);
  burst(c, t, 'highpass', 7000, 0.7, 0.3, 0.015);
};

export const sfx = (name: SfxName) => {
  const c = context();
  if (!c || !out) return;
  const t0Drum = c.currentTime + 0.005;
  if (name === 'stick') return stick(c, t0Drum);
  const { notes, gain } = SOUNDS[name];
  const t0 = c.currentTime + 0.005;
  notes.forEach(([freq, start, dur, to]) => {
    const t = t0 + start;
    const amp = c.createGain();
    // Two squares detuned a few cents apart, plus a triangle sub-octave.
    const voices: [OscillatorType, number, number, number][] = [
      ['square', freq, -7, 1],
      ['square', freq, 7, 1],
      ['triangle', freq / 2, 0, 2.2],
    ];
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(gain, t + 0.004);
    // Hold, then a fast exponential tail (longer for the coin's last note).
    amp.gain.setValueAtTime(gain, t + dur * 0.4);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    amp.connect(out!);
    voices.forEach(([type, f, detune, level]) => {
      const osc = c.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(f, t);
      if (to) osc.frequency.exponentialRampToValueAtTime((f * to) / freq, t + dur / 3);
      osc.detune.value = detune;
      const mix = c.createGain();
      mix.gain.value = level;
      osc.connect(mix).connect(amp);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    });
  });
};
