(function () {
  var theme;
  try {
    theme = (JSON.parse(localStorage.getItem('year-planner:data') || '{}').settings || {}).theme;
  } catch (e) {}
  if (theme !== 'light' && theme !== 'dark') theme = matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  document.documentElement.dataset.theme = theme;
})();
