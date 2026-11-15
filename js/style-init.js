(() => {
  const root = new URL('../', document.currentScript.src);
  const url = new URL(location.href);
  const file = url.pathname.replace(/\/$/, '').split('/').pop().replace(/\.html$/, '');
  const explicit = url.searchParams.get('style');
  let saved = 'main';
  try { saved = localStorage.getItem('portfolio-style') || 'main'; } catch {}
  const mode = explicit === 'main' || explicit === 'halloween' ? explicit : file === 'halloween' ? 'halloween' : saved === 'halloween' ? 'halloween' : 'main';
  document.documentElement.dataset.siteStyle = mode;
  window.portfolioStyleRoot = root.href;
  if (explicit || file === 'halloween') { try { localStorage.setItem('portfolio-style', mode); } catch {} }
  const home = url.pathname === root.pathname || file === 'index' || file === 'halloween';
  if (home && ((mode === 'halloween' && file !== 'halloween') || (mode === 'main' && file === 'halloween'))) {
    const target = new URL(mode === 'halloween' ? 'halloween.html' : './', root);
    target.search = url.search;
    target.hash = url.hash;
    location.replace(target.href);
  }
})();
