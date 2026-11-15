(() => {
  const entrance = document.querySelector('.night-entrance');
  if (!entrance) return;
  const layer = document.createElement('div');
  layer.className = 'night-atmosphere';
  layer.setAttribute('aria-hidden', 'true');
  ['moon', 'lantern', 'mist far', 'mist'].forEach(name => {
    const item = document.createElement('div');
    item.className = `fx-${name}`;
    layer.append(item);
  });
  for (let i = 0; i < 38; i++) {
    const spark = document.createElement('i');
    spark.className = 'fx-spark';
    spark.style.cssText = `--x:${8 + (i * 29 % 90)}%;--size:${2 + i % 5}px;--duration:${6 + i % 7}s;--delay:-${i * .73}s;--drift:${-120 + i * 17 % 240}px`;
    layer.append(spark);
  }
  for (let i = 0; i < 7; i++) {
    const bat = document.createElement('div');
    bat.className = 'fx-bat';
    bat.style.cssText = `--y:${14 + i * 4.5}%;--size:${48 + i % 3 * 28}px;--duration:${13 + i % 3}s;--delay:-${3 + i * .65}s`;
    bat.innerHTML = '<svg viewBox="0 0 100 50" fill="currentColor" focusable="false"><path class="fx-wing-left" d="M50 26 Q32 5 2 8 Q14 19 8 29 Q23 21 28 38 Q36 27 48 34Z"/><path class="fx-wing-right" d="M50 26 Q68 5 98 8 Q86 19 92 29 Q77 21 72 38 Q64 27 52 34Z"/><path d="M43 18 43 8 49 16 52 16 58 8 57 25 Q59 38 50 44 Q41 38 43 18Z"/></svg>';
    layer.append(bat);
  }
  entrance.prepend(layer);
  const syncVisibility = () => { document.documentElement.dataset.fxSleeping = String(document.hidden); };
  document.addEventListener('visibilitychange', syncVisibility);
  syncVisibility();
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => { entrance.dataset.fxVisible = String(entry.isIntersecting); }).observe(entrance);
  }
})();
