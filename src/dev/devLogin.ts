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
    const ok = document.createElement('button');
    ok.type = 'submit';
    ok.textContent = 'OK';
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.textContent = 'Cancel';
    cancel.addEventListener('click', () => dialog.close());
    const actions = document.createElement('div');
    actions.className = 'dev-login__actions';
    actions.append(ok, cancel);
    form.append(label, actions);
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
