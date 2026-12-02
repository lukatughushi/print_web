// Sets the colour theme before the page draws, so a dark-mode visitor never
// sees a light flash. The choice is saved by lib/theme.js ('theme' key);
// with no choice, the device's own setting decides.
(function () {
  var theme = null;
  try { theme = localStorage.getItem('theme'); } catch (e) { /* storage blocked */ }
  if (theme !== 'dark' && theme !== 'light') {
    theme = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  document.documentElement.setAttribute('data-theme', theme);
})();
