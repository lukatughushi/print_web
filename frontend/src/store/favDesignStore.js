import { create } from 'zustand';

/**
 * Designs the customer hearted in the constructor: product tab, model,
 * colour, both sides and a small preview. Kept in the browser's IndexedDB
 * (uploaded images are data URLs, too big for localStorage), next to the
 * constructor's draft. Every storage call fails quietly: the list is then
 * kept for this visit only.
 */
const DB = 'prenta';
const STORE = 'drafts';
const KEY = 'favDesigns';

function open() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('no IndexedDB'));
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run(mode, fn) {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req?.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

const persist = (items) => run('readwrite', (store) => store.put(items, KEY)).catch(() => {});

const useFavDesignStore = create((set, get) => ({
  items: [],
  loaded: false,
  load: async () => {
    if (get().loaded) return;
    let items = [];
    try {
      const saved = await run('readonly', (store) => store.get(KEY));
      if (Array.isArray(saved)) items = saved;
    } catch {
      /* storage unavailable */
    }
    // Anything hearted before the stored list arrived is kept too.
    set((st) => ({ items: [...st.items, ...items.filter((d) => !st.items.some((x) => x.id === d.id))], loaded: true }));
  },
  add: (entry) => {
    const items = [entry, ...get().items.filter((d) => d.key !== entry.key)];
    set({ items });
    persist(items);
  },
  remove: (id) => {
    const items = get().items.filter((d) => d.id !== id);
    set({ items });
    persist(items);
  },
}));

export default useFavDesignStore;
