/**
 * Who you are: one entry per floppy disk on the desk, left of the PC. A disk put in the drive has
 * its text typed out on the terminal. The entries live in about.json: edit them there, or type dev
 * in the terminal while running npm run dev.
 *
 * `file` is the name on the label and the command that reads the disk. The disk marked `game`
 * runs the game instead, and its text is the message the player recovers.
 */
import data from './about.json';

export interface Disk {
  id: string;
  /** An old 8.3 file name in capitals, such as WHOAMI.TXT. */
  file: string;
  /** What the terminal types, line by line. */
  text: string;
  game?: boolean;
}

export const disks = data as Disk[];

/** The disk a typed command asks for: `whoami.txt`, `type whoami.txt` or `a:whoami.txt`. */
export function diskFor(command: string, all: Disk[]): Disk | undefined {
  const name = command.trim().toLowerCase().replace(/^type\s+/, '').replace(/^a:\\?/, '');
  return all.find((d) => d.file.toLowerCase() === name);
}
