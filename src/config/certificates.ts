/**
 * Your certificates: one entry per frame on the left wall, in reading order from the top left.
 * Everything here is placeholder content. Replace it, and put the images in public/certificates/.
 *
 * `image` is a path such as '/certificates/aws.jpg'. Without one the frame holds a drawn stand-in.
 * `size` is the paper in metres; leave it out for A4 on its side. Match the image's shape.
 * `url` adds a "verify certificate" link while the visitor stands at the frame.
 *
 * Every frame is also made a little differently, chosen for you from its place on the wall. To
 * choose yourself, add any of these to `frame`:
 *   moulding: 'gilt', 'ebonized', 'walnut', 'oak' or 'brass'
 *   mount:    width of the card border in metres, or 0 for none
 *   wear:     0 for nearly new, 1 for badly rubbed
 *   tilt:     how far it hangs off level, in radians
 *   dust:     0 for clean glass, 1 for a thick film
 */
import type { FrameStyle } from '../world/frameStyle';

export interface Certificate {
  id: string;
  title: string;
  issuer: string;
  date: string;
  image?: string;
  size?: { width: number; height: number };
  url?: string;
  frame?: Partial<FrameStyle>;
}

export const A4 = { width: 0.297, height: 0.21 };
const PORTRAIT = { width: 0.21, height: 0.297 };

export const certificates: Certificate[] = [
  { id: 'sample-1', title: 'Sample Certificate One', issuer: 'A made-up academy', date: '2026', url: 'https://example.com/verify/1' },
  { id: 'sample-2', title: 'Sample Certificate Two', issuer: 'A made-up institute', date: '2025', size: PORTRAIT },
  { id: 'sample-3', title: 'Sample Certificate Three', issuer: 'A made-up school', date: '2025', size: { width: 0.279, height: 0.216 }, url: 'https://example.com/verify/3' },
  { id: 'sample-4', title: 'Sample Certificate Four', issuer: 'A made-up course', date: '2024', size: { width: 0.2, height: 0.15 } },
  { id: 'sample-5', title: 'Sample Certificate Five', issuer: 'A made-up academy', date: '2024', url: 'https://example.com/verify/5' },
  { id: 'sample-6', title: 'Sample Certificate Six', issuer: 'A made-up institute', date: '2023', size: PORTRAIT },
];
