/* Runs before first paint so a saved light choice does not flash. */
(function () {
  try {
    var saved = window.localStorage.getItem('prazg-portal-theme');
    if (saved === 'light' || saved === 'dark') document.documentElement.setAttribute('data-theme', saved);
  } catch (e) { /* storage can be blocked */ }
  document.documentElement.classList.add('js');
})();
