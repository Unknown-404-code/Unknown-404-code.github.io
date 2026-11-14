/**
 * How to reach you: one entry per line on the index card by the phone, top to bottom.
 * The entries live in contact.json: edit them there, or type dev in the terminal while running
 * npm run dev.
 *
 * `value` is what the card shows. `url` is where a click goes: https://, http://, mailto: or tel:.
 */
import data from './contact.json';

export interface ContactEntry {
  id: string;
  label: string;
  value: string;
  url: string;
}

export const contacts = data as ContactEntry[];
