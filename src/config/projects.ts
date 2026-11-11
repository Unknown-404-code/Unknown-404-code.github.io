/**
 * Your projects: one entry per book on the shelf, in shelf order from the right.
 * The entries live in projects.json: edit them there, or type dev in the terminal while running
 * npm run dev. They are placeholder content. Put screenshots in public/projects/.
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
import data from './projects.json';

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

export const projects = data as Project[];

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
