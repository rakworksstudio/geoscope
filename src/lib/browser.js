// Small browser helpers for the v5 deliverables: copy text, download .md / PNG.
// Everything runs in the browser with no external library, so the static build on
// GitHub Pages works offline and without a backend.

/** Copy text to the clipboard. Falls back to a hidden textarea + execCommand. */
export async function copyText(text) {
  const value = String(text ?? '');
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // fall through to the textarea fallback (e.g. permission denied in an iframe)
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = value;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-1000px';
    ta.style.left = '-1000px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

function triggerDownload(url, filename) {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

/** Download a UTF-8 text file (e.g. the Markdown action pack). */
export function downloadTextFile(filename, text, mime = 'text/markdown;charset=utf-8') {
  const blob = new Blob([String(text ?? '')], { type: mime });
  const url = URL.createObjectURL(blob);
  triggerDownload(url, filename);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return { filename, bytes: blob.size };
}

/** Download a canvas as PNG via toBlob (fallback: toDataURL). Returns a promise<{filename,bytes}|null>. */
export function downloadCanvasPng(canvas, filename) {
  if (!canvas) return Promise.resolve(null);
  const save = (url, revoke) => {
    triggerDownload(url, filename);
    if (revoke) setTimeout(() => URL.revokeObjectURL(url), 4000);
  };
  return new Promise((resolve) => {
    try {
      if (typeof canvas.toBlob === 'function') {
        canvas.toBlob((blob) => {
          if (!blob) {
            try {
              save(canvas.toDataURL('image/png'), false);
              resolve({ filename, bytes: 0, fallback: 'dataurl' });
            } catch {
              resolve(null);
            }
            return;
          }
          const url = URL.createObjectURL(blob);
          save(url, true);
          resolve({ filename, bytes: blob.size });
        }, 'image/png');
        return;
      }
      save(canvas.toDataURL('image/png'), false);
      resolve({ filename, bytes: 0, fallback: 'dataurl' });
    } catch {
      resolve(null);
    }
  });
}
