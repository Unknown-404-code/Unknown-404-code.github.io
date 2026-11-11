/** The password box: a small modal in the middle of the screen. Resolves null when it is dismissed. */
export function askPassword(): Promise<string | null> {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'dev-login';
    dialog.setAttribute('aria-label', 'Password');

    const form = document.createElement('form');
    form.method = 'dialog';
    const label = document.createElement('label');
    label.textContent = 'Password: ';
    const input = document.createElement('input');
    input.type = 'password';
    input.autocomplete = 'off';
    input.spellcheck = false;
    label.append(input);
    form.append(label);
    dialog.append(form);

    let entered: string | null = null;
    form.addEventListener('submit', () => (entered = input.value));
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(entered);
    });
    document.body.append(dialog);
    dialog.showModal();
  });
}
