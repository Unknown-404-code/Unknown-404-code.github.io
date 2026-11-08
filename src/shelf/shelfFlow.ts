/** What a visitor is doing at the shelf, and what each input should cause. Pure: no timers, no DOM. */

export type FlowState = 'left' | 'browsing' | 'hovering' | 'taking' | 'reading' | 'returning';

export type FlowEvent =
  | { type: 'enter' }
  | { type: 'hover'; id: string | null }
  | { type: 'press'; id: string; touch: boolean }
  | { type: 'focusStep'; dir: 1 | -1 }
  | { type: 'confirm' }
  | { type: 'back' }
  | { type: 'takeDone' }
  | { type: 'returnDone' };

export type FlowEffect =
  | { type: 'pull'; id: string }
  | { type: 'release'; id: string }
  | { type: 'take'; id: string }
  | { type: 'skipFlurry' }
  | { type: 'close'; id: string }
  | { type: 'leave' };

export interface ShelfFlow {
  readonly state: FlowState;
  readonly activeId: string | null;
  send(e: FlowEvent): FlowEffect[];
}

export function createShelfFlow(ids: string[]): ShelfFlow {
  let state: FlowState = 'left';
  let activeId: string | null = null;
  let skipped = false;

  /** Moves the pulled-out book to `next`, or puts it back when `next` is null. */
  const hoverTo = (next: string | null): FlowEffect[] => {
    if (next === activeId) return [];
    const fx: FlowEffect[] = [];
    if (activeId) fx.push({ type: 'release', id: activeId });
    if (next) fx.push({ type: 'pull', id: next });
    activeId = next;
    state = next ? 'hovering' : 'browsing';
    return fx;
  };

  const take = (id: string): FlowEffect[] => {
    const fx: FlowEffect[] = activeId && activeId !== id ? [{ type: 'release', id: activeId }] : [];
    fx.push({ type: 'take', id });
    activeId = id;
    state = 'taking';
    skipped = false;
    return fx;
  };

  const shelfEvent = (e: FlowEvent): FlowEffect[] => {
    switch (e.type) {
      case 'hover':
        return hoverTo(e.id);
      case 'press':
        return e.touch && e.id !== activeId ? hoverTo(e.id) : take(e.id);
      case 'focusStep': {
        if (!ids.length) return [];
        const at = activeId ? ids.indexOf(activeId) : e.dir === 1 ? -1 : 0;
        return hoverTo(ids[(at + e.dir + ids.length) % ids.length]);
      }
      case 'confirm':
        return activeId ? take(activeId) : [];
      case 'back': {
        const fx = hoverTo(null);
        state = 'left';
        return [...fx, { type: 'leave' }];
      }
      default:
        return [];
    }
  };

  return {
    get state() {
      return state;
    },
    get activeId() {
      return activeId;
    },
    send(e) {
      switch (state) {
        case 'left':
          if (e.type === 'enter') state = 'browsing';
          return [];
        case 'browsing':
        case 'hovering':
          return shelfEvent(e);
        case 'taking':
          if (e.type === 'takeDone') state = 'reading';
          if (e.type === 'back' && !skipped) {
            skipped = true;
            return [{ type: 'skipFlurry' }];
          }
          return [];
        case 'reading':
          if (e.type === 'back') {
            state = 'returning';
            return [{ type: 'close', id: activeId! }];
          }
          return [];
        case 'returning':
          if (e.type === 'returnDone') {
            state = 'browsing';
            activeId = null;
          }
          return [];
      }
    },
  };
}
