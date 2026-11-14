/** Rules the dev mode forms and the dev server both apply. Nothing here may touch Node or the DOM. */

export function isHttpUrl(s: string): boolean {
  if (!/^https?:\/\//i.test(s)) return false;
  try {
    return ['http:', 'https:'].includes(new URL(s).protocol);
  } catch {
    return false;
  }
}

/** A link a contact line may carry: a web page, or a mail or phone link. Nothing that runs script. */
export function isContactUrl(s: string): boolean {
  return isHttpUrl(s) || /^(mailto|tel):\S+$/i.test(s);
}

/** An id or file name from free text: a-z, 0-9 and single dashes, 60 characters at most. May be ''. */
export function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/, '');
}
