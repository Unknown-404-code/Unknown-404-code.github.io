import { describe, expect, it } from 'vitest';
import { projectPlainText, projects, type Project } from '../src/config/projects';

const sample: Project = {
  id: 'x',
  title: 'X',
  summary: 'About X',
  cover: { color: '#000' },
  pages: [
    [{ kind: 'text', text: 'one' }, { kind: 'image', src: '/a.png', alt: 'a picture', caption: 'cap' }],
    [{ kind: 'text', text: 'two' }],
  ],
  links: [{ label: 'live', url: 'https://e.com' }],
};

describe('projectPlainText', () => {
  it('flattens pages in order, with every text and image', () => {
    expect(projectPlainText(sample).items).toEqual([
      { text: 'one' },
      { src: '/a.png', alt: 'a picture', caption: 'cap' },
      { text: 'two' },
    ]);
  });
  it('carries title, summary and links', () => {
    expect(projectPlainText(sample)).toMatchObject({ title: 'X', summary: 'About X', links: sample.links });
  });
  it('handles a project with no pages or links', () => {
    expect(projectPlainText({ ...sample, pages: [], links: [] })).toMatchObject({ items: [], links: [] });
  });
  it('every shipped project has alt text on its images', () => {
    for (const p of projects) {
      for (const item of projectPlainText(p).items) if ('src' in item) expect(item.alt.length).toBeGreaterThan(0);
    }
  });
});
