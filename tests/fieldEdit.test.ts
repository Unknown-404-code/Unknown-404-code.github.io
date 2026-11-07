import { describe, expect, it } from 'vitest';
import { fieldEdit } from '../src/screen/fieldEdit';

describe('fieldEdit', () => {
  it('appending types the new characters', () => {
    expect(fieldEdit('hel', 'help')).toEqual({ deletes: 0, insert: 'p' });
  });

  it('deleting at the end backspaces', () => {
    expect(fieldEdit('help', 'hel')).toEqual({ deletes: 1, insert: '' });
  });

  it('an IME replacing the whole word deletes back to the common prefix', () => {
    expect(fieldEdit('he', 'hello')).toEqual({ deletes: 0, insert: 'llo' });
    expect(fieldEdit('helo', 'hello')).toEqual({ deletes: 1, insert: 'lo' });
  });

  it('an autocorrect replacement is a delete then an insert', () => {
    expect(fieldEdit('teh', 'the')).toEqual({ deletes: 2, insert: 'he' });
  });

  it('no change is a no-op', () => {
    expect(fieldEdit('abc', 'abc')).toEqual({ deletes: 0, insert: '' });
  });
});
