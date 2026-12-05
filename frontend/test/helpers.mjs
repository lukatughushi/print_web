// Loads site modules through Vite (asset imports, import.meta.env, JSX) so
// plain node:test can test them without a browser.
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..');

let server;

/** Imports a module from src/, e.g. load('lib/catalog.js'). */
export async function load(path) {
  server ??= await createServer({
    root,
    configFile: join(root, 'vite.config.js'),
    logLevel: 'silent',
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true, include: [] },
    // Own cache: the dev server may be running and owns node_modules/.vite
    // (on Windows both renaming the same folder fails with EPERM).
    cacheDir: join(root, 'node_modules/.vite-test'),
  });
  return server.ssrLoadModule(`/src/${path}`);
}

export async function closeVite() {
  await server?.close();
  server = undefined;
}

/** Minimal browser globals for modules that touch storage / the document. */
export function fakeBrowser() {
  const store = new Map();
  const attrs = new Map();
  const listeners = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
  globalThis.document = {
    documentElement: {
      getAttribute: (k) => attrs.get(k) ?? null,
      setAttribute: (k, v) => attrs.set(k, String(v)),
    },
  };
  globalThis.window = {
    addEventListener: (t, fn) => listeners.set(t, [...(listeners.get(t) || []), fn]),
    removeEventListener: (t, fn) => listeners.set(t, (listeners.get(t) || []).filter((f) => f !== fn)),
    dispatchEvent: (e) => { (listeners.get(e.type) || []).forEach((fn) => fn(e)); return true; },
  };
  return { store };
}
