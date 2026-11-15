/**
 * What the radio on the desk plays: one entry per tune, played in order and round again. The
 * entries live in radio.json: edit them there, or type dev in the terminal while running npm run dev.
 * The files themselves go in public/audio.
 */
import data from './radio.json';
import tone from './ambience.json';
import effects from './sfx.json';

export interface Track {
  id: string;
  title: string;
  /** A file in /audio/, such as /audio/radio.mp3. */
  src: string;
  /** 0 silent to 1 as loud as the file is. */
  volume: number;
}

export const tracks = data as Track[];

/** The room's own sound under everything, looped, in ambience.json. Same shape; `edit ambience` in dev mode. */
export const ambience = tone as Track[];

/**
 * The terminal's small sounds, in sfx.json, by id: key (your typing), type (the screen typing by
 * itself), hover (a menu option lit) and select (an option chosen). `edit sfx` in dev mode.
 */
export const sfx = effects as Track[];
