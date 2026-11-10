/**
 * Your projects: one entry per book on the shelf, in shelf order from the right.
 * Everything here is placeholder content. Replace it, and put screenshots in public/projects/.
 *
 * `pages` holds one list of blocks per page, and each block lands as a tilted paper scrap or a
 * taped-in photo. Positions are chosen for you and stay the same on every visit. To place a block
 * yourself, add `at: { x, y, w, rot }`: x, y and w are fractions of the page, rot is in degrees.
 *
 * `cover.color` is the leather. Every book is also bound a little differently, chosen for you from
 * its place on the shelf. To choose yourself, add any of these to `cover`:
 *   binding: 'full' (all leather), 'half' (leather spine and corners, marbled sides) or 'quarter'
 *            (leather spine, cloth sides)
 *   bands:   5, 4 or 3 raised bands across the spine, or 0 for a smooth spine with gilt lines
 *   label:   the colour of the title label, such as '#6b1d1b', or null to letter the spine itself
 *   tool:    the ornament stamped on the spine: 'lozenge', 'fleuron', 'star', 'rosette' or 'none'
 *   edges:   the page edges: 'plain', 'sprinkled' (red speckles) or 'gilt'
 *   wear:    0 for nearly new, 1 for badly rubbed
 *   title:   'across' the spine on a label, or 'along' it; chosen by the title's length otherwise
 */
import type { Bands, Binding, Edges, Tool } from '../book/bookStyle';

export interface Placement {
  x: number;
  y: number;
  w: number;
  rot: number;
}

export type Block =
  | { kind: 'text'; text: string; at?: Placement }
  | { kind: 'image'; src: string; alt: string; caption?: string; at?: Placement };

export interface Project {
  id: string;
  title: string;
  summary: string;
  cover: {
    color: string;
    height?: number;
    thickness?: number;
    binding?: Binding;
    bands?: Bands;
    label?: string | null;
    tool?: Tool;
    edges?: Edges;
    wear?: number;
    title?: 'across' | 'along';
  };
  pages: Block[][];
  links: { label: string; url: string }[];
}

const shot = (n: 1 | 2 | 3, alt: string, caption?: string): Block => ({
  kind: 'image',
  src: `/projects/sample-${n}.svg`,
  alt,
  caption,
});
const note = (text: string): Block => ({ kind: 'text', text });

export const projects: Project[] = [
  {
    id: 'lantern',
    title: 'Lantern',
    summary: 'A sample project: a tiny tool that lights up the slow parts of a website.',
    cover: { color: '#6b1f1f', thickness: 0.062 },
    pages: [
      [note('This is placeholder text. Lantern is a made-up project, here to show how a page feels.'), shot(1, 'Sample dashboard screenshot', 'the first working version')],
      [note('The problem: pages felt slow, and nobody could say which part.'), note('The idea: colour every part of the page by how long it took.')],
      [shot(2, 'Sample results screenshot'), note('Swap this for what you actually learned while building it.')],
      [note('Built with whatever you built it with. Keep each scrap short.'), shot(3, 'Sample settings screenshot', 'settings, late at night')],
    ],
    links: [
      { label: 'see it live', url: 'https://example.com/lantern' },
      { label: 'read the source', url: 'https://example.com/lantern/source' },
    ],
  },
  {
    id: 'orchard',
    title: 'Orchard',
    summary: 'A sample project: a small app for tracking which trees need attention.',
    cover: { color: '#1f4a33', height: 0.255, thickness: 0.052 },
    pages: [
      [shot(2, 'Sample map screenshot', 'every tree, on one map'), note('Placeholder again. A book can hold as many pages as you need.')],
      [note('Short scraps read better than long ones.'), note('Three or four on a page is about right.'), note('Two is fine too.')],
      [shot(1, 'Sample list screenshot'), shot(3, 'Sample detail screenshot')],
    ],
    links: [{ label: 'see it live', url: 'https://example.com/orchard' }],
  },
  {
    id: 'tidewatch',
    title: 'Tidewatch',
    summary: 'A sample project: a dashboard for tide and weather data.',
    cover: { color: '#1c2f52', thickness: 0.07 },
    pages: [
      [note('Sample text for a sample project. This book has no links, so its last page is a plain goodbye.'), shot(3, 'Sample chart screenshot')],
      [shot(1, 'Sample overview screenshot', 'the overview'), note('What was hard about it? Say that here.')],
      [note('What would you do differently now?'), shot(2, 'Sample comparison screenshot')],
      [note('The end of this sample.')],
      [note('One more sample page, so this book runs a little longer than the others.')],
    ],
    links: [],
  },
  {
    id: 'paper-trail',
    title: 'Paper Trail',
    summary: 'A sample project: a command line tool that keeps notes next to your code.',
    cover: { color: '#5a3d1e', height: 0.262, thickness: 0.056 },
    pages: [
      [note('Placeholder. A command line tool could show a terminal screenshot here.'), shot(1, 'Sample terminal screenshot')],
      [note('Who is it for? One line is enough.'), shot(2, 'Sample notes screenshot', 'notes next to the code')],
    ],
    links: [{ label: 'read the source', url: 'https://example.com/paper-trail' }],
  },
  {
    id: 'waypoint',
    title: 'Waypoint',
    summary: 'A sample project: a planner for long walks.',
    cover: { color: '#2e2a2a', height: 0.25, thickness: 0.06 },
    pages: [
      [shot(3, 'Sample route screenshot', 'a planned route'), note('More placeholder text, tilted on purpose.')],
      [note('Replace this with a real story: what you made, and why.'), note('Then add the screenshots that prove it.')],
      [shot(2, 'Sample elevation screenshot'), note('The last sample page.')],
    ],
    links: [{ label: 'see it live', url: 'https://example.com/waypoint' }],
  },
];

export interface ProjectText {
  title: string;
  summary: string;
  items: ({ text: string } | { src: string; alt: string; caption?: string })[];
  links: Project['links'];
}

/** The same content with no book around it, for screen readers and the classic view. */
export function projectPlainText(p: Project): ProjectText {
  return {
    title: p.title,
    summary: p.summary,
    items: p.pages.flat().map((b) => (b.kind === 'text' ? { text: b.text } : { src: b.src, alt: b.alt, caption: b.caption })),
    links: p.links,
  };
}
