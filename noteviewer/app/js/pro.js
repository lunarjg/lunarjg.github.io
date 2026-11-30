// Note Viewer Pro: a one-time purchase in the Android app through Google Play (android Billing.java).
// Free: one Google Drive note folder and PDFs, with every reading feature. Pro adds Word and Hangul
// documents, more folders and Google accounts, other clouds and GitHub. The web version has the free
// features only (Google Play can't sell there). Nothing about the purchase leaves the phone.

const N = typeof window !== 'undefined' ? window.GNVNative : null;
const SELLS = !!(N && N.proState && N.buyPro);

let state = read();
const listeners = new Set();

function read() {
  if (!SELLS) return { owned: false, pending: false, price: '' };
  try {
    const s = JSON.parse(N.proState()) || {};
    return { owned: s.owned === true, pending: s.pending === true, price: typeof s.price === 'string' ? s.price.slice(0, 40) : '' };
  } catch {
    return { owned: false, pending: false, price: '' };
  }
}

/** Pro can be bought here (the Android app; not the web version). */
export const proSold = () => SELLS;
export const isPro = () => state.owned;
export const proState = () => state;

/** fn(state, event) whenever Google Play tells something (event: Billing.Listener's). */
export function onProChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function buyPro() {
  if (SELLS) N.buyPro();
}

/** Ask Google Play again (restore a purchase made on another phone or before reinstalling). */
export function restorePro() {
  if (SELLS && N.refreshPro) N.refreshPro();
}

if (SELLS) {
  window.__gnvPro = (json, event) => {
    let s;
    try { s = JSON.parse(json) || {}; } catch { return; }
    state = { owned: s.owned === true, pending: s.pending === true, price: typeof s.price === 'string' ? s.price.slice(0, 40) : '' };
    for (const fn of listeners) { try { fn(state, typeof event === 'string' ? event : ''); } catch (e) { console.warn(e); } }
  };
}

/** An error for something that needs Pro (what: 'docs', 'folders', 'clouds' or 'github'). */
export function proError(what) {
  const e = new Error('pro');
  e.pro = what;
  return e;
}
