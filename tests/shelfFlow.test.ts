import { describe, expect, it } from 'vitest';
import { createShelfFlow, type FlowEvent } from '../src/shelf/shelfFlow';

const ids = ['a', 'b', 'c'];
const entered = () => {
  const f = createShelfFlow(ids);
  f.send({ type: 'enter' });
  return f;
};
const hovering = (id = 'a') => {
  const f = entered();
  f.send({ type: 'hover', id });
  return f;
};
const taking = () => {
  const f = hovering();
  f.send({ type: 'press', id: 'a', touch: false });
  return f;
};
const reading = () => {
  const f = taking();
  f.send({ type: 'takeDone' });
  return f;
};
const returning = () => {
  const f = reading();
  f.send({ type: 'back' });
  return f;
};
const press = (id: string, touch = false): FlowEvent => ({ type: 'press', id, touch });

describe('shelfFlow', () => {
  it('starts left and ignores input until entered', () => {
    const f = createShelfFlow(ids);
    expect(f.state).toBe('left');
    expect(f.send({ type: 'hover', id: 'a' })).toEqual([]);
    expect(f.state).toBe('left');
  });
  it('enter goes to browsing', () => {
    expect(entered().state).toBe('browsing');
  });
  it('hover pulls', () => {
    const f = entered();
    expect(f.send({ type: 'hover', id: 'a' })).toEqual([{ type: 'pull', id: 'a' }]);
    expect(f.state).toBe('hovering');
    expect(f.activeId).toBe('a');
  });
  it('hovering another swaps', () => {
    const f = hovering();
    expect(f.send({ type: 'hover', id: 'b' })).toEqual([{ type: 'release', id: 'a' }, { type: 'pull', id: 'b' }]);
    expect(f.activeId).toBe('b');
  });
  it('hovering the same book does nothing', () => {
    expect(hovering().send({ type: 'hover', id: 'a' })).toEqual([]);
  });
  it('hovering nothing releases', () => {
    const f = hovering();
    expect(f.send({ type: 'hover', id: null })).toEqual([{ type: 'release', id: 'a' }]);
    expect(f.state).toBe('browsing');
    expect(f.activeId).toBeNull();
  });
  it('mouse press on the hovered book takes it', () => {
    const f = hovering();
    expect(f.send(press('a'))).toEqual([{ type: 'take', id: 'a' }]);
    expect(f.state).toBe('taking');
  });
  it('mouse press with no hover takes it', () => {
    expect(entered().send(press('a'))).toEqual([{ type: 'take', id: 'a' }]);
  });
  it('mouse press on another book releases the hovered one', () => {
    expect(hovering().send(press('b'))).toEqual([{ type: 'release', id: 'a' }, { type: 'take', id: 'b' }]);
  });
  it('first touch pulls', () => {
    const f = entered();
    expect(f.send(press('a', true))).toEqual([{ type: 'pull', id: 'a' }]);
    expect(f.state).toBe('hovering');
  });
  it('second touch on the same book takes it', () => {
    expect(hovering().send(press('a', true))).toEqual([{ type: 'take', id: 'a' }]);
  });
  it('touch on another book swaps', () => {
    const f = hovering();
    expect(f.send(press('b', true))).toEqual([{ type: 'release', id: 'a' }, { type: 'pull', id: 'b' }]);
    expect(f.state).toBe('hovering');
  });
  it('focusStep pulls the first book from browsing', () => {
    expect(entered().send({ type: 'focusStep', dir: 1 })).toEqual([{ type: 'pull', id: 'a' }]);
  });
  it('focusStep moves and wraps', () => {
    const f = hovering('a');
    expect(f.send({ type: 'focusStep', dir: -1 })).toEqual([{ type: 'release', id: 'a' }, { type: 'pull', id: 'c' }]);
    expect(f.send({ type: 'focusStep', dir: 1 })).toEqual([{ type: 'release', id: 'c' }, { type: 'pull', id: 'a' }]);
  });
  it('confirm takes the hovered book', () => {
    expect(hovering().send({ type: 'confirm' })).toEqual([{ type: 'take', id: 'a' }]);
  });
  it('confirm with nothing hovered does nothing', () => {
    const f = entered();
    expect(f.send({ type: 'confirm' })).toEqual([]);
    expect(f.state).toBe('browsing');
  });
  it('ignores everything but back and takeDone while taking', () => {
    const f = taking();
    const events: FlowEvent[] = [press('b'), { type: 'hover', id: 'b' }, { type: 'hover', id: null }, { type: 'confirm' }, { type: 'focusStep', dir: 1 }];
    for (const e of events) expect(f.send(e)).toEqual([]);
    expect(f.state).toBe('taking');
    expect(f.activeId).toBe('a');
  });
  it('a double press takes only once', () => {
    const f = hovering();
    f.send(press('a'));
    expect(f.send(press('a'))).toEqual([]);
  });
  it('back while taking skips the flurry, only once', () => {
    const f = taking();
    expect(f.send({ type: 'back' })).toEqual([{ type: 'skipFlurry' }]);
    expect(f.state).toBe('taking');
    expect(f.send({ type: 'back' })).toEqual([]);
  });
  it('takeDone starts reading', () => {
    expect(reading().state).toBe('reading');
  });
  it('ignores hover and press while reading', () => {
    const f = reading();
    expect(f.send({ type: 'hover', id: 'b' })).toEqual([]);
    expect(f.send(press('b'))).toEqual([]);
    expect(f.state).toBe('reading');
  });
  it('back while reading closes the book', () => {
    const f = reading();
    expect(f.send({ type: 'back' })).toEqual([{ type: 'close', id: 'a' }]);
    expect(f.state).toBe('returning');
  });
  it('ignores everything but returnDone while returning', () => {
    const f = returning();
    expect(f.send({ type: 'back' })).toEqual([]);
    expect(f.send(press('b'))).toEqual([]);
    expect(f.send({ type: 'hover', id: 'b' })).toEqual([]);
    expect(f.state).toBe('returning');
  });
  it('returnDone goes back to browsing and clears the book', () => {
    const f = returning();
    expect(f.send({ type: 'returnDone' })).toEqual([]);
    expect(f.state).toBe('browsing');
    expect(f.activeId).toBeNull();
  });
  it('a used skip does not carry into the next book', () => {
    const f = taking();
    f.send({ type: 'back' });
    f.send({ type: 'takeDone' });
    f.send({ type: 'back' });
    f.send({ type: 'returnDone' });
    f.send(press('b'));
    expect(f.send({ type: 'back' })).toEqual([{ type: 'skipFlurry' }]);
  });
  it('back from browsing leaves', () => {
    const f = entered();
    expect(f.send({ type: 'back' })).toEqual([{ type: 'leave' }]);
    expect(f.state).toBe('left');
  });
  it('back from hovering releases and leaves', () => {
    const f = hovering();
    expect(f.send({ type: 'back' })).toEqual([{ type: 'release', id: 'a' }, { type: 'leave' }]);
    expect(f.state).toBe('left');
  });
  it('re-entering works after leaving', () => {
    const f = entered();
    f.send({ type: 'back' });
    f.send({ type: 'enter' });
    expect(f.state).toBe('browsing');
  });
  it('an empty shelf ignores keys', () => {
    const f = createShelfFlow([]);
    f.send({ type: 'enter' });
    expect(f.send({ type: 'focusStep', dir: 1 })).toEqual([]);
    expect(f.send({ type: 'confirm' })).toEqual([]);
    expect(f.state).toBe('browsing');
  });
});
