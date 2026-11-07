export interface SkipButton {
  hide(): void;
}

/** "Skip intro": visible from the first frame, also bound to Escape. */
export function createSkip(root: HTMLElement, onSkip: () => void): SkipButton {
  root.innerHTML = '<button type="button" class="skip">Skip intro</button>';
  const button = root.querySelector('button')!;
  let hidden = false;

  const hide = () => {
    if (hidden) return;
    hidden = true;
    window.removeEventListener('keydown', onKey);
    root.classList.add('is-gone');
    setTimeout(() => (root.hidden = true), 300);
  };
  const fire = () => {
    if (hidden) return;
    onSkip();
    hide();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') fire();
  };

  button.addEventListener('click', fire);
  window.addEventListener('keydown', onKey);
  return { hide };
}
