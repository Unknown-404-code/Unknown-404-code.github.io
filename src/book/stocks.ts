/**
 * The papers in a book: the page itself, the scraps pasted onto it and the border of a photo.
 * Typewriter ink must keep a contrast of 7 to 1 on all of them, which is as dark as kraft may go.
 */
export const INK = '#2a231a';

export interface Stock {
  name: 'cream' | 'yellowed' | 'ledger' | 'graph' | 'kraft';
  paper: string;
  /** Printed lines, on ledger and graph paper. */
  rule?: string;
}

export const STOCKS: Stock[] = [
  { name: 'cream', paper: '#ece2c6' },
  { name: 'yellowed', paper: '#dcc88f' },
  { name: 'ledger', paper: '#e3dcc4', rule: '#7f9cab' },
  { name: 'graph', paper: '#dfe2cf', rule: '#8fae8c' },
  { name: 'kraft', paper: '#c9ad7c' },
];

export const PAPER = '#dccb9f';
export const PHOTO_BORDER_COLOR = '#e6dcc0';
