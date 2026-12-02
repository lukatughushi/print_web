import { useSyncExternalStore } from 'react';

// Light / dark colour theme. public/theme-init.js sets <html data-theme>
// before the first paint; this module reads and changes it.
const KEY = 'theme';
const listeners = new Set();

export const currentTheme = () =>
  document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';

export function setTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  try { localStorage.setItem(KEY, theme); } catch { /* not persisted */ }
  listeners.forEach((fn) => fn());
}

export const toggleTheme = () => setTheme(currentTheme() === 'dark' ? 'light' : 'dark');

const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/** The current theme, re-rendering when it changes. */
export const useTheme = () => useSyncExternalStore(subscribe, currentTheme, () => 'light');
