/**
 * Convert a local file path to a media:// URL for <video>/<audio>/<img>.
 *
 * The renderer runs on an http origin (webpack dev server) where Chromium
 * blocks file:// subresources ("The element has no supported sources"), so
 * local media is served through the custom media:// protocol registered in
 * the main process (streams with range support for seeking).
 */
export function toMediaUrl(p: string): string {
  if (/^(https?|blob|data|media):/.test(p)) return p;
  let normalized = p.replace(/\\/g, '/').replace(/^file:\/\//, '');
  if (!normalized.startsWith('/')) normalized = `/${normalized}`;
  return `media://${encodeURI(normalized)}`;
}
