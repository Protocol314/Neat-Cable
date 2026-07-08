/**
 * Share pipeline with graceful fallbacks (Technical Whitepaper §4.6, §7.4):
 * Web Share (files) → Clipboard image → download.
 */

/**
 * @param {Blob} blob PNG image
 * @param {string} name
 */
export function downloadBlob(blob, name = 'neat-cable.png') {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/**
 * @param {Blob} blob
 * @returns {Promise<boolean>} true if the image landed on the clipboard
 */
export async function copyImage(blob) {
  try {
    if (!navigator.clipboard || typeof ClipboardItem === 'undefined') return false;
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    return true;
  } catch {
    return false;
  }
}

/**
 * @param {Blob} blob
 * @param {string} text share caption
 * @returns {Promise<'shared'|'copied'|'downloaded'>} which path succeeded
 */
export async function share(blob, text) {
  const file = new File([blob], 'neat-cable.png', { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text });
      return 'shared';
    } catch (e) {
      if (e && e.name === 'AbortError') return 'shared'; // user closed the sheet
    }
  }
  if (await copyImage(blob)) return 'copied';
  downloadBlob(blob, 'neat-cable.png');
  return 'downloaded';
}
