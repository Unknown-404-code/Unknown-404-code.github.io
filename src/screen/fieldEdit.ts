/**
 * The hidden <input> mirrors the terminal's input line instead of being cleared after every
 * keystroke, which keeps phone keyboards, autocorrect and IMEs consistent. Each change to the
 * field becomes backspaces + typed characters relative to the terminal's current input.
 */
export function fieldEdit(current: string, next: string): { deletes: number; insert: string } {
  let common = 0;
  const max = Math.min(current.length, next.length);
  while (common < max && current[common] === next[common]) common++;
  return { deletes: current.length - common, insert: next.slice(common) };
}
