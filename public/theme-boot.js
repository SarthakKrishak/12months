try {
  var t = JSON.parse(localStorage.getItem('year-planner:data') || '{}').settings;
  if (t && (t.theme === 'light' || t.theme === 'dark')) document.documentElement.dataset.theme = t.theme;
} catch (e) {}
