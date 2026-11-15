/**
 * BAD SECTOR: the game on the fourth disk. The disk is damaged. The player flies the drive's read
 * head down the track, steers round the bad sectors and picks up the bytes that are left; every
 * byte gives back one letter of the lost file. Pure: no DOM, no three.js. gameScreen.ts draws it.
 */
import { rng } from '../core/random';

export type Phase = 'title' | 'play' | 'over' | 'won';

export interface Thing {
  kind: 'block' | 'byte';
  /** Across the track, -1 (left edge) to 1 (right edge). */
  x: number;
  /** Along the track, in the same units as Game.z. */
  z: number;
}

export interface Game {
  phase: Phase;
  /** The head's place across the track, and how fast it is sliding. */
  x: number;
  vx: number;
  /** How far down the track the head has flown. */
  z: number;
  speed: number;
  lives: number;
  /** Bytes recovered, and how many the file needs. */
  got: number;
  goal: number;
  things: Thing[];
  /** Where the next row of things appears. */
  nextRow: number;
  /** Seconds left of the flash after a crash, and of the grace period that follows one. */
  flash: number;
  safe: number;
  /** Seconds since the game was made: drives everything that spins. */
  t: number;
  rand: () => number;
}

export const LANES = [-0.8, -0.4, 0, 0.4, 0.8];
export const SIGHT = 60;
const SPEED = { start: 9, gain: 0.3, top: 24 };
const STEER = { top: 2.4, grip: 9 };
const HIT = { block: 0.3, byte: 0.34, depth: 0.45 };
const LIVES = 3;

export function newGame(goal: number, seed = 1): Game {
  return { phase: 'title', x: 0, vx: 0, z: 0, speed: SPEED.start, lives: LIVES, got: 0, goal: Math.max(1, goal), things: [], nextRow: 24, flash: 0, safe: 0, t: 0, rand: rng(seed) };
}

/** Starts a run, or starts over after one has ended. */
export function start(g: Game): void {
  if (g.phase === 'play') return;
  Object.assign(g, newGame(g.goal, 1 + Math.floor(g.rand() * 1e6)), { phase: 'play', t: g.t });
}

/** One row across the track: one to three bad sectors, and often a byte in a lane left clear. */
function addRow(g: Game): void {
  const hard = Math.min(1, g.z / 900);
  const blocks = 1 + (g.rand() < 0.35 + hard * 0.4 ? 1 : 0) + (g.rand() < hard * 0.45 ? 1 : 0);
  const free = [...LANES];
  for (let i = 0; i < blocks; i++) g.things.push({ kind: 'block', x: free.splice(Math.floor(g.rand() * free.length), 1)[0], z: g.nextRow });
  if (g.rand() < 0.7) g.things.push({ kind: 'byte', x: free[Math.floor(g.rand() * free.length)], z: g.nextRow + (g.rand() < 0.5 ? 0 : 3) });
  g.nextRow += 9 - hard * 3;
}

/** Moves the game on by `dt` seconds. `steer` is -1 (left), 0 or 1 (right). */
export function step(g: Game, steer: number, dt: number): void {
  g.t += dt;
  g.flash = Math.max(0, g.flash - dt);
  if (g.phase !== 'play') return;
  g.safe = Math.max(0, g.safe - dt);

  g.vx += (steer * STEER.top - g.vx) * Math.min(1, STEER.grip * dt);
  g.x = Math.max(-1, Math.min(1, g.x + g.vx * dt));
  if (Math.abs(g.x) === 1) g.vx = 0;
  g.speed = Math.min(SPEED.top, g.speed + SPEED.gain * dt);
  const before = g.z;
  g.z += g.speed * dt;
  while (g.nextRow < g.z + SIGHT) addRow(g);

  g.things = g.things.filter((thing) => {
    // The head met it if it was within reach at any point of this step.
    const met = thing.z + HIT.depth >= before && thing.z - HIT.depth <= g.z && Math.abs(thing.x - g.x) < HIT[thing.kind];
    if (met && thing.kind === 'byte') {
      g.got++;
      if (g.got >= g.goal) g.phase = 'won';
      return false;
    }
    if (met && g.safe === 0) {
      g.lives--;
      g.flash = 0.35;
      g.safe = 1.6;
      g.speed = Math.max(SPEED.start, g.speed * 0.6);
      if (g.lives <= 0) g.phase = 'over';
      return false;
    }
    return thing.z > g.z - 3;
  });
}

/** The lost file as far as it has been recovered: letters not yet won back show as `blank`. */
export function recovered(secret: string, got: number, blank = '░'): string {
  let left = got;
  return [...secret].map((ch) => (ch === ' ' ? ' ' : left-- > 0 ? ch : blank)).join('');
}

/** How many bytes a secret needs: one for each of its letters. */
export const bytesIn = (secret: string): number => [...secret].filter((ch) => ch !== ' ').length;
