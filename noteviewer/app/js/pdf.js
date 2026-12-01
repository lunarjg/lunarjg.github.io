// Lazy loader for the vendored PDF.js build, plus cover/thumbnail helpers.

const BASE = new URL('../vendor/pdfjs/', import.meta.url).href;
let libPromise;

export function loadPdfjs() {
  if (!libPromise) {
    libPromise = import(BASE + 'pdf.min.mjs').then((lib) => {
      lib.GlobalWorkerOptions.workerSrc = BASE + 'pdf.worker.min.mjs';
      return lib;
    });
  }
  return libPromise;
}

/**
 * A PDF opened for reading. `password`: for a PDF locked with an open password (one with only a
 * permissions password opens without). A locked one without the right password rejects with an
 * error that isPdfLocked() recognizes (wrong: pdfPasswordWrong()).
 */
export async function openPdf(blob, { password } = {}) {
  const lib = await loadPdfjs();
  const data = new Uint8Array(await blob.arrayBuffer());
  const task = lib.getDocument({
    data,
    ...(typeof password === 'string' ? { password } : {}),
    cMapUrl: BASE + 'cmaps/',
    cMapPacked: true,
    standardFontDataUrl: BASE + 'standard_fonts/',
    isEvalSupported: false,
  });
  // (no onPassword: pdf.js then refuses a locked file at once with a PasswordException, code 1
  // for no password and 2 for a wrong one)
  try {
    return await task.promise;
  } catch (err) {
    task.destroy().catch(() => {});
    throw err;
  }
}

/** The PDF needs an open password (none or a wrong one was given). */
export const isPdfLocked = (e) => !!e && e.name === 'PasswordException';
/** The password given was wrong (not just missing). */
export const pdfPasswordWrong = (e) => isPdfLocked(e) && e.code === 2;

// Passwords typed while the app is open (never stored): the same note opens again without asking.
const unlocked = new Map();
export const pdfPassword = (id) => unlocked.get(id);
export function rememberPdfPassword(id, password) {
  if (password == null) unlocked.delete(id); else unlocked.set(id, password);
}

/** Render one page into a new canvas that is `cssWidth` CSS pixels wide. */
export async function renderToCanvas(page, cssWidth, dpr = window.devicePixelRatio || 1) {
  const base = page.getViewport({ scale: 1 });
  const vp = page.getViewport({ scale: (cssWidth * dpr) / base.width });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(vp.width));
  canvas.height = Math.max(1, Math.floor(vp.height));
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  return canvas;
}

/** First-page cover as a JPEG blob plus page count. */
export async function makeCover(blob) {
  const doc = await openPdf(blob);
  try {
    const page = await doc.getPage(1);
    const canvas = await renderToCanvas(page, 220, 2);
    const jpeg = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.82));
    canvas.width = canvas.height = 0;
    return { blob: jpeg, pages: doc.numPages };
  } finally {
    doc.destroy();
  }
}

/** Plain text of every page (for full-text search). */
export async function extractText(doc) {
  const pages = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const tc = await page.getTextContent();
    pages.push(tc.items.map((it) => it.str + (it.hasEOL ? '\n' : '')).join(''));
  }
  return pages;
}
