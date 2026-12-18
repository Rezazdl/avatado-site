// Local storage for the admin: settings + draft (localStorage) and not-yet-published uploads (IndexedDB, so a
// reload or a closed tab keeps them until they are published or discarded).

const SETTINGS = 'avatado-admin:settings';
const DRAFT = 'avatado-admin:draft';

export const settings = {
  get() {
    let s = {};
    try { s = JSON.parse(localStorage.getItem(SETTINGS) || '{}'); } catch { /* ignore */ }
    const session = sessionStorage.getItem(SETTINGS + ':token');
    return { repo: 'Rezazdl/avatado-site', branch: 'main', api: 'https://api.github.com', umamiApi: 'https://api.umami.is/v1', ...s, token: s.token || session || '' };
  },
  set(patch) {
    const cur = this.get();
    const next = { ...cur, ...patch };
    const { token, remember, ...rest } = next;
    if (remember) localStorage.setItem(SETTINGS, JSON.stringify({ ...rest, remember: true, token }));
    else { localStorage.setItem(SETTINGS, JSON.stringify({ ...rest, remember: false })); if (token) sessionStorage.setItem(SETTINGS + ':token', token); }
    return next;
  },
  logout() {
    const cur = this.get();
    delete cur.token;
    localStorage.setItem(SETTINGS, JSON.stringify({ ...cur, token: '' }));
    sessionStorage.removeItem(SETTINGS + ':token');
  }
};

export const draft = {
  load() { try { return JSON.parse(localStorage.getItem(DRAFT) || 'null'); } catch { return null; } },
  save(content, baseSha) { localStorage.setItem(DRAFT, JSON.stringify({ content, baseSha, at: Date.now() })); },
  clear() { localStorage.removeItem(DRAFT); }
};

/* ------------------------------------------------------------------ pending uploads (IndexedDB) */
let dbp = null;
function db() {
  if (!dbp) dbp = new Promise((resolve, reject) => {
    const r = indexedDB.open('avatado-admin', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('uploads', { keyPath: 'path' });
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  return dbp;
}
async function tx(mode, fn) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const t = d.transaction('uploads', mode);
    const out = fn(t.objectStore('uploads'));
    t.oncomplete = () => resolve(out?.result ?? out);
    t.onerror = () => reject(t.error);
  });
}
export const uploads = {
  put: (rec) => tx('readwrite', (s) => s.put(rec)),
  remove: (path) => tx('readwrite', (s) => s.delete(path)),
  all: () => tx('readonly', (s) => s.getAll()),
  clear: () => tx('readwrite', (s) => s.clear())
};
