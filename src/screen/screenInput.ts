import * as THREE from 'three';
import type { Terminal } from './terminal';
import { uvToCell } from './screenMapping';
import { fieldEdit } from './fieldEdit';
import type { SiteContent } from '../config/site';

export interface ScreenInputOptions {
  terminal: Terminal;
  site: SiteContent;
  canvas: HTMLCanvasElement;
  camera: THREE.Camera;
  screen: THREE.Mesh;
  /** Input is only live while the camera is at the terminal. */
  enabled: () => boolean;
}

export interface ScreenInput {
  focus(): void;
  dispose(): void;
}

/**
 * Keyboard through a hidden <input> (so phones get their keyboard and IME), pointer through a
 * raycast onto the glass mapped to a terminal row.
 */
/** Lines one PageUp/PageDown moves the output. */
const PAGE = 8;
/** Finger travel, in CSS pixels, that scrolls the output one line. */
const DRAG_PX_PER_LINE = 18;

export function attachScreenInput(o: ScreenInputOptions): ScreenInput {
  const { terminal, canvas, camera, screen } = o;

  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'term-input';
  input.setAttribute('aria-label', 'Terminal command. Type help for a list of commands.');
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.setAttribute('autocapitalize', 'off');
  input.setAttribute('autocorrect', 'off');
  input.setAttribute('enterkeyhint', 'go');
  document.body.appendChild(input);

  let composing = false;
  /** Keep the field equal to the terminal's input line (cap, history, submit all change it). */
  const sync = () => {
    if (composing || input.value === terminal.input) return;
    input.value = terminal.input;
    input.setSelectionRange(input.value.length, input.value.length);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (!o.enabled() || e.isComposing || e.keyCode === 229) return; // let the IME finish first
    switch (e.key) {
      case 'Enter':
        terminal.submit();
        break;
      case 'ArrowUp':
        terminal.arrow(-1);
        break;
      case 'ArrowDown':
        terminal.arrow(1);
        break;
      case 'PageUp':
        terminal.scroll(PAGE);
        break;
      case 'PageDown':
        terminal.scroll(-PAGE);
        break;
      default:
        return; // printable keys and Backspace arrive through the input event
    }
    e.preventDefault();
    sync();
  };

  // Text edits (typing, Backspace, autocorrect, IME commits) arrive as a changed field value.
  const onInput = () => {
    if (composing) return;
    if (o.enabled()) {
      const { deletes, insert } = fieldEdit(terminal.input, input.value);
      for (let i = 0; i < deletes; i++) terminal.backspace();
      if (insert) terminal.typeChar(insert);
    }
    sync();
  };
  const onCompositionStart = () => (composing = true);
  const onCompositionEnd = () => {
    composing = false;
    onInput();
  };

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const hits: THREE.Intersection[] = [];

  /** Terminal row under the pointer, or null. */
  function rowAt(e: PointerEvent): number | null {
    const rect = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    hits.length = 0;
    screen.raycast(raycaster, hits);
    const uv = hits[0]?.uv;
    if (!uv) return null;
    const cell = uvToCell(uv.x, uv.y, terminal.cols, terminal.rows);
    if (!cell) return null;
    // view() may be shorter than rows: it is drawn from the top.
    return cell.row < terminal.view().length ? cell.row : null;
  }

  let dragY: number | null = null;
  const onMove = (e: PointerEvent) => {
    if (!o.enabled()) return;
    if (e.pointerType === 'touch') {
      if (dragY === null) return;
      const lines = Math.trunc((e.clientY - dragY) / DRAG_PX_PER_LINE);
      if (lines) {
        terminal.scroll(lines); // finger down = older text, like scrolling a page
        dragY += lines * DRAG_PX_PER_LINE;
      }
      return;
    }
    const row = rowAt(e);
    const item = row === null ? null : terminal.menuAtRow(row);
    if (item !== null) terminal.selectMenu(item);
    canvas.style.cursor = item !== null ? 'pointer' : row !== null && terminal.isPromptRow(row) ? 'text' : '';
  };

  let downAt: { x: number; y: number } | null = null;
  const onDown = (e: PointerEvent) => {
    downAt = { x: e.clientX, y: e.clientY };
    if (e.pointerType === 'touch' && rowAt(e) !== null) dragY = e.clientY;
  };
  const onWheel = (e: WheelEvent) => {
    if (!o.enabled()) return;
    e.preventDefault();
    const lines = e.deltaMode === WheelEvent.DOM_DELTA_LINE ? e.deltaY : e.deltaY / 40;
    terminal.scroll(-Math.sign(lines) * Math.max(1, Math.round(Math.abs(lines))));
  };
  const onUp = (e: PointerEvent) => {
    dragY = null;
    if (!o.enabled() || !downAt || Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 10) return;
    downAt = null;
    const row = rowAt(e);
    if (row === null) return;
    const item = terminal.menuAtRow(row);
    if (item !== null) {
      terminal.selectMenu(item);
      terminal.run(o.site.menu[item].id);
      sync();
    } else if (terminal.isPromptRow(row)) {
      input.focus(); // opens the phone keyboard only when the prompt is tapped
      return;
    }
    if (e.pointerType !== 'touch') input.focus({ preventScroll: true });
  };

  input.addEventListener('keydown', onKeyDown);
  input.addEventListener('input', onInput);
  input.addEventListener('compositionstart', onCompositionStart);
  input.addEventListener('compositionend', onCompositionEnd);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });

  return {
    focus() {
      sync();
      // Don't summon the on-screen keyboard uninvited on touch devices.
      if (!matchMedia('(pointer: coarse)').matches) input.focus({ preventScroll: true });
    },
    dispose() {
      input.remove();
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('wheel', onWheel);
    },
  };
}
