import { describe, expect, it } from 'vitest';
import { validateDisk } from '../scripts/devModeRules';
import { onPlace } from '../src/about/floppyDesk';
import { diskFor, disks } from '../src/config/about';
import { bytesIn, newGame, recovered, start, step } from '../src/game/badSector';

describe('disks', () => {
  it('finds a disk by its file name however it is typed', () => {
    for (const typed of ['whoami.txt', 'TYPE WHOAMI.TXT', 'a:whoami.txt', 'type a:\\whoami.txt']) expect(diskFor(typed, disks)?.id).toBe('whoami');
    expect(diskFor('nothing.txt', disks)).toBeUndefined();
  });

  it('every disk in about.json passes the dev server rules', () => {
    for (const d of disks) expect(validateDisk(d)).toEqual({ ok: true, value: d });
  });

  it('refuses a bad file name, an unknown key and a game flag that is not a boolean', () => {
    const disk = { id: 'x', file: 'X.TXT', text: 'hello' };
    expect(validateDisk({ ...disk, file: 'toolongname.txt' }).ok).toBe(false);
    expect(validateDisk({ ...disk, file: 'x.txt' }).ok).toBe(false);
    expect(validateDisk({ ...disk, html: '<b>' }).ok).toBe(false);
    expect(validateDisk({ ...disk, game: 'yes' }).ok).toBe(false);
  });
});

describe('the place of a disk on the desk', () => {
  it('is hit inside its turned rectangle and missed outside it', () => {
    const home = { x: 1, z: 2, turn: Math.PI / 2 };
    expect(onPlace(home, 1, 2, 0.1, 0.3)).toBe(true);
    // A quarter turn swaps the long and the short side.
    expect(onPlace(home, 1.25, 2, 0.1, 0.3)).toBe(true);
    expect(onPlace(home, 1, 2.25, 0.1, 0.3)).toBe(false);
  });
});

describe('BAD SECTOR', () => {
  it('gives back one letter of the secret for each byte', () => {
    expect(bytesIn('HI YOU')).toBe(5);
    expect(recovered('HI YOU', 0)).toBe('░░ ░░░');
    expect(recovered('HI YOU', 3)).toBe('HI Y░░');
    expect(recovered('HI YOU', 5)).toBe('HI YOU');
  });

  it('stands still until it is started', () => {
    const g = newGame(3);
    step(g, 1, 0.1);
    expect(g.z).toBe(0);
    start(g);
    step(g, 1, 0.1);
    expect(g.z).toBeGreaterThan(0);
    expect(g.x).toBeGreaterThan(0);
  });

  it('wins when the last byte is picked up', () => {
    const g = newGame(1);
    start(g);
    g.things = [{ kind: 'byte', x: 0, z: 1 }];
    step(g, 0, 0.2);
    expect(g.got).toBe(1);
    expect(g.phase).toBe('won');
  });

  it('takes one life for a bad sector, then none while the head is safe, and ends at no lives', () => {
    const g = newGame(9);
    start(g);
    g.things = [
      { kind: 'block', x: 0, z: 1 },
      { kind: 'block', x: 0, z: 1.5 },
    ];
    step(g, 0, 0.2);
    expect(g.lives).toBe(2);
    g.lives = 1;
    g.safe = 0;
    g.things = [{ kind: 'block', x: 0, z: g.z + 0.5 }];
    step(g, 0, 0.2);
    expect(g.phase).toBe('over');
  });

  it('never fills a whole row with bad sectors', () => {
    const g = newGame(99, 7);
    start(g);
    g.safe = 1e9;
    for (let i = 0; i < 3000; i++) step(g, 0, 0.05);
    const rows = new Map<number, number>();
    for (const t of g.things) if (t.kind === 'block') rows.set(t.z, (rows.get(t.z) ?? 0) + 1);
    expect(Math.max(...rows.values())).toBeLessThanOrEqual(3);
  });
});
