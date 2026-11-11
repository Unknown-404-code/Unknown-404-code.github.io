/**
 * Your certificates: one entry per frame on the left wall, in reading order from the top left.
 * The entries live in certificates.json: edit them there, or type dev in the terminal while running
 * npm run dev. They are placeholder content. Put the images in public/certificates/.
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
import data from './certificates.json';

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

export const certificates = data as Certificate[];
