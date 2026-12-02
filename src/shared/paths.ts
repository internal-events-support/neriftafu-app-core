// File paths for code that runs in a window as well as in the main process, where Node's `path` isn't there.
//
// A path can come from Windows (C:\Shows\a.wav, \\server\share\a.wav) or from Linux (/home/me/a.wav), and a show or
// rundown saved on one can be opened on the other. So nothing here asks which system it's running on: a path's own
// separators say how to join onto it, and either separator is read as one.

/** The separator a path uses: a backslash for a Windows path, otherwise a slash. */
export function sepOf(p: string): '\\' | '/' {
  if (/^[a-z]:([\\/]|$)/i.test(p) || p.startsWith('\\\\')) return '\\';
  if (p.includes('\\') && !p.includes('/')) return '\\';
  return '/';
}

/** Splits on either separator, dropping empty parts. */
export function parts(p: string): string[] {
  return p.split(/[\\/]+/).filter(Boolean);
}

/** The last part: the file or folder name. */
export function basename(p: string): string {
  return parts(p).pop() ?? '';
}

/** The name without its extension. */
export function stem(p: string): string {
  return basename(p).replace(/\.[^.]+$/, '');
}

/** Everything before the last part, in the path's own separators ('' when there's nothing before it). */
export function dirname(p: string): string {
  const i = Math.max(p.lastIndexOf('\\'), p.lastIndexOf('/'));
  if (i < 0) return '';
  if (i === 0) return p[0]; // "/a" → "/"
  if (/^[a-z]:[\\/]$/i.test(p.slice(0, i + 1))) return p.slice(0, i + 1); // "C:\a" → "C:\"
  return p.slice(0, i);
}

/** Whether the path starts at a drive, a network share or the root, on either system. */
export function isAbsolute(p: string): boolean {
  return /^[a-z]:[\\/]/i.test(p) || /^[\\/]/.test(p);
}

/**
 * Joins `rel` onto `dir` with `dir`'s own separator, turning `rel`'s separators to match. An absolute `rel` is
 * returned as it is.
 */
export function join(dir: string, ...rel: string[]): string {
  let out = dir;
  for (const r of rel) {
    if (!r) continue;
    if (isAbsolute(r) || !out) { out = r; continue; }
    const sep = sepOf(out);
    out = out.replace(/[\\/]+$/, '') + sep + parts(r).join(sep);
  }
  return out;
}

/**
 * `file` relative to `dir`, with forward slashes (as kept in a show file, so it opens on either system), or null
 * when it isn't inside `dir`. Windows paths are compared without case.
 */
export function relativeInside(dir: string, file: string): string | null {
  const a = parts(dir), b = parts(file);
  if (b.length <= a.length) return null;
  const win = sepOf(dir) === '\\';
  for (let i = 0; i < a.length; i++) if (win ? a[i].toLowerCase() !== b[i].toLowerCase() : a[i] !== b[i]) return null;
  return b.slice(a.length).join('/');
}

/** For comparing paths and names: forward slashes and lower case. */
export function key(p: string): string {
  return p.replace(/\\/g, '/').toLowerCase();
}

/** Characters a file name can't have on Windows. Linux allows them, but a show must open on both. */
export const BAD_NAME = /[<>:"/\\|?*\x00-\x1f]/;

/** A name that is safe to save on either system. */
export function safeName(name: string, replace = '_'): string {
  return name.replace(new RegExp(BAD_NAME.source, 'g'), replace).trim();
}
