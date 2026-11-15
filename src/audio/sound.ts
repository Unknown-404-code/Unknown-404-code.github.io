/**
 * The room's sound: a quiet room tone that loops, and the radio's tunes through a small speaker.
 * Everything starts on load. Most browsers hold the sound back until the visitor's first click or
 * key, so it is tried again then.
 */
import type { Track } from '../config/radio';

/** The band a small old speaker passes, in hertz. */
const SPEAKER = { low: 300, high: 3400 };
const STORE = 'sound-muted';
/** The screen types far faster than sounds can be told apart: one click in this many ms, at most. */
const TYPE_GAP = 45;
/** Below this a sample counts as the silence before the sound starts. */
const QUIET = 0.02;

export interface Sound {
  readonly muted: boolean;
  readonly radioOn: boolean;
  setMuted(muted: boolean): void;
  /** Switches the radio's music. False if it has nothing to play. */
  setRadio(on: boolean): boolean;
  /** Plays one of the small sounds in sfx.json by id. Silent until the browser lets sound start. */
  play(id: string): void;
}

const stored = (): boolean => {
  try {
    return localStorage.getItem(STORE) === '1';
  } catch {
    return false;
  }
};

export function createSound(tracks: Track[], ambience: Track[], sfx: Track[]): Sound {
  let ctx: AudioContext | undefined;
  let master: GainNode | undefined;
  let muted = stored();
  // The radio plays from the start, quietly, until someone switches it off.
  let radioOn = tracks.length > 0;
  let at = 0;
  /** Each small sound, decoded, with where its first sound starts so it plays without a lag. */
  const effects = new Map<string, { buffer: AudioBuffer; from: number; volume: number }>();
  let lastType = 0;
  const music = new Audio();
  music.preload = 'none';

  const cue = () => {
    const track = tracks[at % tracks.length];
    music.src = track.src;
    music.volume = track.volume;
  };
  const play = () => void music.play().catch(() => {}); // a missing file leaves the radio silent
  music.addEventListener('ended', () => {
    at++;
    cue();
    play();
  });

  const start = () => {
    if (ctx) return;
    const made = (ctx = new AudioContext());
    const out = (master = made.createGain());
    out.gain.value = muted ? 0 : 1;
    out.connect(made.destination);

    // Decoded and looped as a buffer: an <audio> loop leaves a gap at the seam.
    for (const bed of ambience)
      fetch(bed.src)
        .then((r) => r.arrayBuffer())
        .then((bytes) => made.decodeAudioData(bytes))
        .then((buffer) => {
          const tone = made.createBufferSource();
          tone.buffer = buffer;
          tone.loop = true;
          const level = made.createGain();
          level.gain.value = bed.volume;
          tone.connect(level).connect(out);
          tone.start();
        })
        .catch((err) => console.error(err)); // the room does without it

    for (const e of sfx)
      fetch(e.src)
        .then((r) => r.arrayBuffer())
        .then((bytes) => made.decodeAudioData(bytes))
        .then((buffer) => {
          const data = buffer.getChannelData(0);
          let i = 0;
          while (i < data.length && Math.abs(data[i]) < QUIET) i++;
          effects.set(e.id, { buffer, from: Math.max(0, i / buffer.sampleRate - 0.002), volume: e.volume });
        })
        .catch((err) => console.error(err)); // that sound is left out

    const high = made.createBiquadFilter();
    high.type = 'highpass';
    high.frequency.value = SPEAKER.low;
    const low = made.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = SPEAKER.high;
    made.createMediaElementSource(music).connect(high).connect(low).connect(out);
    if (radioOn) {
      cue();
      play();
    }
  };
  const unlock = () => {
    start();
    void ctx?.resume();
    if (radioOn && music.paused) play();
  };
  window.addEventListener('pointerdown', unlock, { once: true });
  window.addEventListener('keydown', unlock, { once: true });
  start();
  // A tab nobody is looking at keeps quiet.
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) {
      void ctx.suspend();
      music.pause();
    } else {
      void ctx.resume();
      if (radioOn) play();
    }
  });

  return {
    get muted() {
      return muted;
    },
    get radioOn() {
      return radioOn;
    },
    setMuted(next) {
      muted = next;
      if (master) master.gain.value = muted ? 0 : 1;
      try {
        localStorage.setItem(STORE, muted ? '1' : '0');
      } catch {
        // private windows may refuse: the choice then lasts for this visit only
      }
    },
    play(id) {
      const e = effects.get(id);
      if (!ctx || !master || !e || ctx.state !== 'running' || muted) return;
      if (id === 'type') {
        const now = performance.now();
        if (now - lastType < TYPE_GAP * (0.7 + Math.random() * 0.6)) return;
        lastType = now;
      }
      const source = ctx.createBufferSource();
      source.buffer = e.buffer;
      // No two keys sound quite alike.
      if (id === 'key' || id === 'type') source.playbackRate.value = 0.9 + Math.random() * 0.2;
      const level = ctx.createGain();
      level.gain.value = e.volume;
      source.connect(level).connect(master);
      source.start(0, e.from);
    },
    setRadio(on) {
      if (!tracks.length) return false;
      start();
      radioOn = on;
      if (on) {
        if (!music.src) cue();
        play();
      } else music.pause();
      return true;
    },
  };
}
