/**
 * What the dev mode forms hold, and how that maps to a certificate or project. Pure: no DOM.
 * Whatever a form does not show (frame options, cover options, block placement) is carried over
 * from the entry being edited, so a save never loses hand-written settings.
 */
import { A4, type Certificate } from '../config/certificates';
import type { Block, Project } from '../config/projects';

const PORTRAIT = { width: A4.height, height: A4.width };
type Paper = 'a4-landscape' | 'a4-portrait' | 'custom';

export interface CertFields {
  id: string;
  title: string;
  issuer: string;
  date: string;
  url: string;
  image: string;
  paper: Paper;
  width: string;
  height: string;
}

export function certToFields(c?: Certificate): CertFields {
  const size = c?.size ?? A4;
  const same = (s: typeof A4) => size.width === s.width && size.height === s.height;
  return {
    id: c?.id ?? '',
    title: c?.title ?? '',
    issuer: c?.issuer ?? '',
    date: c?.date ?? '',
    url: c?.url ?? '',
    image: c?.image ?? '',
    paper: same(A4) ? 'a4-landscape' : same(PORTRAIT) ? 'a4-portrait' : 'custom',
    width: String(size.width),
    height: String(size.height),
  };
}

export function fieldsToCert(f: CertFields, original?: Certificate): Certificate {
  const size = f.paper === 'a4-landscape' ? undefined : f.paper === 'a4-portrait' ? PORTRAIT : { width: Number(f.width), height: Number(f.height) };
  const image = f.image.trim();
  const url = f.url.trim();
  return {
    id: f.id.trim(),
    title: f.title.trim(),
    issuer: f.issuer.trim(),
    date: f.date.trim(),
    ...(image && { image }),
    ...(size && { size }),
    ...(url && { url }),
    ...(original?.frame && { frame: original.frame }),
  };
}

/** `at` is the block's hand-written placement: no form shows it, it only rides along with its block. */
export type BlockFields = ({ kind: 'text'; text: string } | { kind: 'image'; src: string; alt: string; caption: string }) & { at?: Block['at'] };

export interface ProjectFields {
  id: string;
  title: string;
  summary: string;
  color: string;
  links: { label: string; url: string }[];
  pages: BlockFields[][];
}

export const emptyBlock = (kind: BlockFields['kind']): BlockFields =>
  kind === 'text' ? { kind, text: '' } : { kind, src: '', alt: '', caption: '' };

export function projectToFields(p?: Project): ProjectFields {
  return {
    id: p?.id ?? '',
    title: p?.title ?? '',
    summary: p?.summary ?? '',
    color: p?.cover.color ?? '#6b1f1f',
    links: p?.links.map((l) => ({ ...l })) ?? [],
    pages: p?.pages.map((page) =>
      page.map((b): BlockFields => ({
        ...(b.kind === 'text' ? { kind: 'text', text: b.text } : { kind: 'image', src: b.src, alt: b.alt, caption: b.caption ?? '' }),
        ...(b.at && { at: b.at }),
      })),
    ) ?? [[emptyBlock('text')]],
  };
}

export function fieldsToProject(f: ProjectFields, original?: Project): Project {
  return {
    id: f.id.trim(),
    title: f.title.trim(),
    summary: f.summary.trim(),
    cover: { ...original?.cover, color: f.color },
    pages: f.pages.map((page) =>
      page.map((b): Block => {
        const at = b.at ? { at: b.at } : {};
        if (b.kind === 'text') return { kind: 'text', text: b.text.trim(), ...at };
        const caption = b.caption.trim();
        return { kind: 'image', src: b.src, alt: b.alt.trim(), ...(caption && { caption }), ...at };
      }),
    ),
    links: f.links.map((l) => ({ label: l.label.trim(), url: l.url.trim() })),
  };
}

let uploads = 0;
/** A fresh name for every upload, so a new image never overwrites a file another entry still uses. The unique part leads: the server cuts long names at the end. */
export const uploadName = (id: string): string => `${Date.now().toString(36)}${(uploads++).toString(36)}-${id}`;
