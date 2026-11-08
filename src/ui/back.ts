export interface BackButton {
  show(label: string): void;
  hide(): void;
}

/** The quiet way out of the shelf and of an open book. Esc does the same. */
export function createBackButton(root: HTMLElement, onBack: () => void): BackButton {
  root.innerHTML = '<button type="button" class="skip back"></button>';
  const button = root.querySelector('button')!;
  button.addEventListener('click', onBack);
  root.hidden = true;
  return {
    show(label) {
      button.textContent = label;
      root.hidden = false;
    },
    hide() {
      root.hidden = true;
    },
  };
}
