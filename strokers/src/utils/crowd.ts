import { useEffect, useState } from 'react';

/*
 * Pre-show crowd murmur, generated live with the Web Audio API (no audio file).
 *
 * A room full of people talking is mostly "babble": many voices whose words
 * blur together. Each talker here is a buzzing voice (sawtooth at a speaking
 * pitch) pushed through two vowel-formant filters, switched on and off in
 * syllable-length bursts grouped into phrases. A soft noise bed fills the gaps,
 * everything goes through a big-room reverb and a low-pass so it sounds like
 * it's coming from across a venue, and now and then someone whoops.
 */

const TALKERS = 18;
const VOLUME = 0.6;
const FADE_S = 1.2;

const rand = (a: number, b: number) => a + Math.random() * (b - a);

interface Talker {
  osc: OscillatorNode;
  f1: BiquadFilterNode;
  f2: BiquadFilterNode;
  amp: GainNode;
  t: number;
  syllables: number;
  level: number;
  pitch: number;
}

class CrowdAmbience {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private bus: GainNode | null = null;
  private talkers: Talker[] = [];
  private timer: number | null = null;
  private nextWoo = 0;
  private active = false;
  private muted = false;
  private listeners = new Set<(muted: boolean) => void>();

  constructor() {
    try {
      this.muted = window.localStorage.getItem('crowd-muted') === '1';
    } catch {
      /* storage unavailable: default to sound on */
    }
  }

  /** Browsers only allow audio after a click or key press: call from one. */
  unlock() {
    if (!this.ctx) this.build();
    if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume();
    this.apply();
  }

  /** Fade the crowd in (menus) or out (in game). */
  setActive(active: boolean) {
    this.active = active;
    this.apply();
  }

  toggleMuted() {
    this.muted = !this.muted;
    try {
      window.localStorage.setItem('crowd-muted', this.muted ? '1' : '0');
    } catch {
      /* ignore */
    }
    this.apply();
    this.listeners.forEach((fn) => fn(this.muted));
    return this.muted;
  }

  /** Listen for mute changes; returns an unsubscribe function. */
  subscribe(fn: (muted: boolean) => void) {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  isMuted() {
    return this.muted;
  }

  private apply() {
    if (!this.ctx || !this.master) return;
    const on = this.active && !this.muted;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(on ? VOLUME : 0, now, FADE_S / 3);
    if (on && this.timer === null) {
      this.timer = window.setInterval(() => this.schedule(), 100);
    }
  }

  private build() {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    this.ctx = ctx;

    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(ctx.destination);

    // Distance: roll off the highs, then a dry/wet split into a big room.
    const distance = ctx.createBiquadFilter();
    distance.type = 'lowpass';
    distance.frequency.value = 2600;
    const dry = ctx.createGain();
    dry.gain.value = 0.45;
    const wet = ctx.createGain();
    wet.gain.value = 0.9;
    const room = ctx.createConvolver();
    room.buffer = this.impulse(2.8);
    distance.connect(dry).connect(this.master);
    distance.connect(room).connect(wet).connect(this.master);

    this.bus = ctx.createGain();
    this.bus.gain.value = 1;
    this.bus.connect(distance);

    // Low murmur bed so the room is never silent between phrases.
    const bed = ctx.createBufferSource();
    bed.buffer = this.noise(4);
    bed.loop = true;
    const bedFilter = ctx.createBiquadFilter();
    bedFilter.type = 'bandpass';
    bedFilter.frequency.value = 450;
    bedFilter.Q.value = 0.6;
    const bedGain = ctx.createGain();
    bedGain.gain.value = 0.3;
    bed.connect(bedFilter).connect(bedGain).connect(this.bus);
    bed.start();

    for (let i = 0; i < TALKERS; i++) this.talkers.push(this.talker(i));
    this.nextWoo = ctx.currentTime + rand(6, 14);
  }

  private talker(i: number): Talker {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    // Mix of lower and higher speaking voices.
    const pitch = i % 2 ? rand(95, 140) : rand(170, 240);
    osc.frequency.value = pitch;

    const f1 = ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.Q.value = 6;
    const f2 = ctx.createBiquadFilter();
    f2.type = 'bandpass';
    f2.Q.value = 8;
    const f2Gain = ctx.createGain();
    f2Gain.gain.value = 0.5;

    const amp = ctx.createGain();
    amp.gain.value = 0;
    const pan = ctx.createStereoPanner();
    pan.pan.value = rand(-0.9, 0.9);

    osc.connect(f1).connect(amp);
    osc.connect(f2).connect(f2Gain).connect(amp);
    amp.connect(pan).connect(this.bus!);
    osc.start();

    return { osc, f1, f2, amp, t: ctx.currentTime + rand(0, 2), syllables: 0, level: 0, pitch };
  }

  /** Look ahead and queue syllables for every talker. */
  private schedule() {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    // Stop scheduling once fully faded out.
    if (!(this.active && !this.muted) && this.master.gain.value < 0.001) {
      if (this.timer !== null) window.clearInterval(this.timer);
      this.timer = null;
      return;
    }
    const horizon = ctx.currentTime + 0.4;
    for (const v of this.talkers) {
      if (v.t < ctx.currentTime) v.t = ctx.currentTime + rand(0, 0.5);
      while (v.t < horizon) {
        if (v.syllables === 0) {
          // Between phrases: a pause, then a new phrase at its own loudness.
          v.t += rand(0.3, 3);
          v.syllables = Math.floor(rand(3, 16));
          v.level = rand(0.15, 0.45);
          continue;
        }
        const dur = rand(0.07, 0.22);
        const t = v.t;
        v.amp.gain.setTargetAtTime(v.level, t, 0.012);
        v.amp.gain.setTargetAtTime(0, t + dur, 0.025);
        // A new vowel per syllable, with a little intonation.
        v.f1.frequency.setValueAtTime(rand(300, 850), t);
        v.f2.frequency.setValueAtTime(rand(900, 2300), t);
        v.osc.frequency.setTargetAtTime(v.pitch * rand(0.88, 1.15), t, 0.05);
        v.t = t + dur + rand(0.02, 0.1);
        v.syllables -= 1;
      }
    }
    if (ctx.currentTime > this.nextWoo) {
      this.woo(ctx.currentTime + 0.1);
      this.nextWoo = ctx.currentTime + rand(8, 22);
    }
  }

  /** A distant "wooo!" from somewhere in the crowd. */
  private woo(t: number) {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    const base = rand(380, 620);
    osc.frequency.setValueAtTime(base, t);
    osc.frequency.linearRampToValueAtTime(base * 1.5, t + 0.25);
    osc.frequency.linearRampToValueAtTime(base * 1.1, t + 0.9);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(0.035, t + 0.08);
    amp.gain.linearRampToValueAtTime(0.025, t + 0.6);
    amp.gain.linearRampToValueAtTime(0, t + 0.95);
    const pan = ctx.createStereoPanner();
    pan.pan.value = rand(-0.8, 0.8);
    osc.connect(amp).connect(pan).connect(this.bus!);
    osc.start(t);
    osc.stop(t + 1);
  }

  private noise(seconds: number) {
    const ctx = this.ctx!;
    const buf = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) {
      // Brown-ish noise: warmer than white.
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      d[i] = last * 3.5;
    }
    return buf;
  }

  /** A synthetic big-room impulse: decaying stereo noise. */
  private impulse(seconds: number) {
    const ctx = this.ctx!;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    return buf;
  }
}

export const crowd = new CrowdAmbience();

/** The crowd's mute state, kept in sync for labels. */
export const useCrowdMuted = () => {
  const [muted, setMuted] = useState(crowd.isMuted());
  useEffect(() => crowd.subscribe(setMuted), []);
  return muted;
};
