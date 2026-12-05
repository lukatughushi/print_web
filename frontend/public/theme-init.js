// Sets the colour theme before the page draws, so a dark-mode visitor never
// sees a light flash. The choice is saved by lib/theme.js ('theme' key);
// with no choice the site opens dark (the light theme is one tap away).
(function () {
  var theme = null;
  try { theme = localStorage.getItem('theme'); } catch { /* storage blocked */ }
  if (theme !== 'dark' && theme !== 'light') theme = 'dark';
  document.documentElement.setAttribute('data-theme', theme);
})();
