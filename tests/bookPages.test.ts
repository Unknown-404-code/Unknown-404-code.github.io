import { describe, expect, it } from 'vitest';
import { buildFaces, farthestFace, firstSpread, FILLER_LEAVES, lastSpread, spreadFaces, turnFaces } from '../src/book/bookPages';
import type { Block, Project } from '../src/config/projects';

const note: Block = { kind: 'text', text: 'x' };
const project = (pageCount: number): Project => ({
  id: 'p',
  title: 'P',
  summary: 's',
  cover: { color: '#000' },
  pages: Array.from({ length: pageCount }, () => [note]),
  links: [],
});

describe('pages kept drawn', () => {
  it('names the pages a turn either way would show', () => {
    expect(turnFaces(7, 20)).toEqual([15, 16, 11, 12]);
  });

  it('leaves out pages the book does not have', () => {
    expect(turnFaces(0, 20)).toEqual([1, 2]);
    expect(turnFaces(10, 20)).toEqual([17, 18]);
  });

  it('gives up the page farthest from the one being drawn', () => {
    expect(farthestFace([11, 12, 13, 14, 15, 16], 17)).toBe(11);
    expect(farthestFace([11, 12, 13, 14, 15, 16], 10)).toBe(16);
  });
});

describe('bookPages', () => {
  it('opens with endpapers, blanks and a title page', () => {
    expect(buildFaces(project(4)).slice(0, 5).map((f) => f.kind)).toEqual(['endpaper', 'endpaper', 'blank', 'blank', 'title']);
  });
  it('starts the project on the first spread, after the filler leaves', () => {
    const faces = buildFaces(project(4));
    const [left, right] = spreadFaces(firstSpread());
    expect(faces[left].kind).toBe('content');
    expect(faces[right].kind).toBe('content');
    expect(firstSpread()).toBe(FILLER_LEAVES);
    expect(FILLER_LEAVES).toBeGreaterThanOrEqual(6);
    expect(faces.slice(0, left).every((f) => f.kind !== 'content')).toBe(true);
  });
  it('has an even number of faces and ends with links on the right', () => {
    const faces = buildFaces(project(4));
    expect(faces.length % 2).toBe(0);
    expect(faces[spreadFaces(lastSpread(faces))[1]].kind).toBe('links');
  });
  it('holds for an odd number of content pages', () => {
    const faces = buildFaces(project(3));
    expect(faces.length % 2).toBe(0);
    expect(faces[spreadFaces(lastSpread(faces))[1]].kind).toBe('links');
    expect(faces.filter((f) => f.kind === 'content')).toHaveLength(3);
  });
  it('keeps every content page in order', () => {
    const p = project(3);
    p.pages[1] = [{ kind: 'text', text: 'middle' }];
    const content = buildFaces(p).filter((f) => f.kind === 'content');
    expect(content[1]).toEqual({ kind: 'content', blocks: p.pages[1] });
  });
  it('gives an empty project a title and a last spread', () => {
    const faces = buildFaces(project(0));
    expect(faces.some((f) => f.kind === 'title')).toBe(true);
    expect(faces[spreadFaces(lastSpread(faces))[1]].kind).toBe('links');
    expect(lastSpread(faces)).toBeGreaterThanOrEqual(firstSpread());
  });
  it('spreads pair a back face with the next front face', () => {
    expect(spreadFaces(6)).toEqual([11, 12]);
  });
});
