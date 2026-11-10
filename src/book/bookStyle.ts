/**
 * What makes one book differ from the next. Pure.
 *
 * Attributes cycle with the book's place on the shelf, each on its own period, so neighbours always
 * differ in several ways and adding a project never changes the books before it. The project's id
 * adds a little variation of its own. Anything can be set by hand on the project's `cover`.
 */
import type { Project } from '../config/projects';
import { colorDistance, contrastRatio } from '../core/color';
import { hashString, rng } from '../core/random';
import { GOLD } from './leather';

/** Leather all over; leather spine and corners over marbled paper; leather spine over cloth. */
export type Binding = 'full' | 'half' | 'quarter';
/** Raised bands across the spine. 0 is a smooth spine with gilt rules. */
export type Bands = 0 | 3 | 4 | 5;
/** The small ornament stamped in each free compartment of the spine. */
export type Tool = 'lozenge' | 'fleuron' | 'star' | 'rosette' | 'none';
/** How the page edges are finished. */
export type Edges = 'plain' | 'sprinkled' | 'gilt';

export interface BookStyle {
  seed: number;
  leather: string;
  binding: Binding;
  bands: Bands;
  /** Lettering-piece colour, or null when the title is tooled straight onto the spine. */
  label: string | null;
  tool: Tool;
  /** How rubbed, cracked and faded the book is: 0.25 to 0.9 unless set by hand. */
  wear: number;
  /** How far the spine has faded in the light, 0.05 to 0.35. */
  fade: number;
  edges: Edges;
  marbling: [string, string, string, string];
  /** Side cloth of a quarter binding. */
  cloth: string;
}

const BINDINGS: Binding[] = ['full', 'half', 'quarter'];
const BANDS: Bands[] = [5, 0, 4, 3];
const LABELS: (string | null)[] = ['#1a1512', '#6b1d1b', null, '#20382a', '#7a5a34'];
const TOOLS: Tool[] = ['lozenge', 'rosette', 'fleuron', 'star', 'none'];
const EDGES: Edges[] = ['plain', 'sprinkled', 'gilt'];
const MARBLING: [string, string, string, string][] = [
  ['#7b2d26', '#d9c7a0', '#27405c', '#c08a3e'],
  ['#2f4a3c', '#d6c9a8', '#8a3b2a', '#b79a55'],
  ['#33415c', '#cdbf9c', '#7a3030', '#8d9a6b'],
  ['#6b4a2a', '#e0d2ad', '#27413a', '#a8452f'],
];
const CLOTHS = ['#4a4436', '#3d4a45', '#4f3b34', '#39404d'];
/** A label nearer than this to the leather would not read as a separate piece. */
const LABEL_CONTRAST = 60;

/** Gilt lettering needs a dark label on leather it contrasts with less than this. */
const GILT_CONTRAST = 2;

const cycle = <T>(list: readonly T[], index: number): T => list[((index % list.length) + list.length) % list.length];

function labelFor(index: number, leather: string): string | null {
  const bare = contrastRatio(GOLD, leather) >= GILT_CONTRAST;
  for (let step = 0; step < LABELS.length; step++) {
    const label = cycle(LABELS, index + step);
    if (label === null ? bare : colorDistance(label, leather) >= LABEL_CONTRAST) return label;
  }
  return null;
}

export function bookStyle(project: Project, index: number): BookStyle {
  const { cover } = project;
  const seed = hashString(project.id);
  const random = rng(seed);
  const wear = 0.35 + random() * 0.5;
  const fade = 0.05 + random() * 0.3;
  return {
    seed,
    leather: cover.color,
    binding: cover.binding ?? cycle(BINDINGS, index),
    bands: cover.bands ?? cycle(BANDS, index),
    label: cover.label !== undefined ? cover.label : labelFor(index, cover.color),
    tool: cover.tool ?? cycle(TOOLS, index),
    wear: cover.wear ?? wear,
    fade,
    edges: cover.edges ?? cycle(EDGES, index),
    marbling: cycle(MARBLING, index),
    cloth: cycle(CLOTHS, index + 1),
  };
}
