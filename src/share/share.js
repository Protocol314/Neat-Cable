const PUBLIC_PLAY_URL = 'https://protocol314.github.io/Neat-Cable/';
const PNG = 'image/png';

/**
 * Use the published game link even when the result was played on a preview.
 */
export function getPlayUrl() {
  try {
    const canonical = globalThis.document?.querySelector('link[rel="canonical"]')?.href;
    const url = new URL(canonical);
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
  } catch {
    // A document without a valid canonical still has a public play link.
  }
  return PUBLIC_PLAY_URL;
}

/**
 * @param {Blob} blob PNG image
 * @param {string} name
 * @returns {boolean} whether the download request was dispatched
 */
export function downloadBlob(blob, name = 'neat-cable.png') {
  if (!blob?.size || typeof URL.createObjectURL !== 'function') return false;
  const doc = globalThis.document;
  if (!doc?.body) return false;
  const link = doc.createElement('a');
  if (!('download' in link)) return false;
  let url;
  try {
    url = URL.createObjectURL(blob);
    link.href = url;
    link.download = name;
    doc.body.appendChild(link);
    link.click();
    return true;
  } catch {
    return false;
  } finally {
    link.remove();
    if (url) setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
}

function supportedFiles(nav, blob) {
  if (typeof nav?.share !== 'function' || typeof nav.canShare !== 'function'
    || typeof File !== 'function' || blob?.type !== PNG || !blob.size) return null;
  try {
    const files = [new File([blob], 'neat-cable.png', { type: PNG })];
    return nav.canShare({ files }) ? files : null;
  } catch {
    return null;
  }
}

export function canShareImage(blob) {
  return Boolean(supportedFiles(globalThis.navigator, blob));
}

/**
 * @param {Blob} blob
 * @param {{title?: string, text?: string, url?: string}} details
 * @returns {Promise<'shared'|'cancelled'|'unavailable'|'failed'>}
 */
export async function shareImage(blob, { title, text, url } = {}) {
  const nav = globalThis.navigator;
  const files = supportedFiles(nav, blob);
  if (!files) return 'unavailable';
  try {
    // Invoke in the click handler's turn, while transient activation is active.
    await nav.share({ files, title, text, url });
    return 'shared';
  } catch (error) {
    return error?.name === 'AbortError' ? 'cancelled' : 'failed';
  }
}

export async function copyResultText(text) {
  try {
    const clipboard = globalThis.navigator?.clipboard;
    if (typeof clipboard?.writeText !== 'function') return false;
    await clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
