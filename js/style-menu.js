(() => {
  const boot = () => {
    const root = window.portfolioStyleRoot || new URL('../', document.currentScript?.src || location.href).href;
    const picker = document.createElement('details');
    picker.className = 'style-picker';
    picker.innerHTML = '<summary><span aria-hidden="true"><i class="ui-icon ui-theme" aria-hidden="true"></i></span><span class="style-label"></span><span aria-hidden="true"><i class="ui-icon ui-chevron" aria-hidden="true"></i></span></summary><div class="style-options"><p class="style-heading"></p><button type="button" data-mode="main"><span class="style-swatch swatch-main" aria-hidden="true">Aa</span><span><strong></strong><small></small></span><span class="style-check ui-icon ui-check" aria-hidden="true"></span></button><button type="button" data-mode="halloween"><span class="style-swatch swatch-halloween" aria-hidden="true"><i class="ui-icon ui-moon" aria-hidden="true"></i></span><span><strong></strong><small></small></span><span class="style-check ui-icon ui-check" aria-hidden="true"></span></button><p class="style-remember"></p></div>';
    document.body.append(picker);
    const update = () => {
      const zh = document.documentElement.lang.startsWith('zh');
      const mode = document.documentElement.dataset.siteStyle || 'main';
      picker.querySelector('.style-label').textContent = zh ? `风格 · ${mode === 'main' ? '主风格' : '万圣节'}` : `Style · ${mode === 'main' ? 'Original' : 'Halloween'}`;
      picker.querySelector('.style-heading').textContent = zh ? '选择一个世界' : 'CHOOSE YOUR WORLD';
      picker.querySelector('.style-remember').textContent = zh ? '记住此浏览器的选择' : 'Your choice is saved in this browser';
      picker.querySelectorAll('[data-mode]').forEach(button => {
        const main = button.dataset.mode === 'main';
        const selected = button.dataset.mode === mode;
        button.setAttribute('aria-pressed', String(selected));
        button.querySelector('strong').textContent = zh ? main ? '主风格' : '万圣节 · 午夜游乐档案' : main ? 'Original' : 'Halloween · Midnight Arcade';
        button.querySelector('small').textContent = zh ? main ? '暖白作品集 · 默认' : '夜游入口 · 作品档案柜' : main ? 'Warm editorial portfolio · Default' : 'Moonlit entrance · Interactive archive';
        button.querySelector('.style-check').hidden = !selected;
      });
      document.querySelectorAll('a[href]').forEach(link => {
        const href = link.getAttribute('href');
        if (!href || href.startsWith('#') || /^(mailto:|tel:|javascript:|data:)/.test(href)) return;
        const url = new URL(href, location.href);
        if (url.origin !== location.origin || !(url.pathname === new URL(root).pathname || /\/(index|halloween)(\.html)?\/?$/.test(url.pathname))) return;
        const target = new URL(mode === 'main' ? './' : 'halloween.html', root);
        target.searchParams.set('style', mode);
        target.hash = url.hash;
        link.href = target.href;
      });
    };
    picker.querySelectorAll('[data-mode]').forEach(button => button.addEventListener('click', () => {
      const mode = button.dataset.mode;
      try { localStorage.setItem('portfolio-style', mode); } catch {}
      const file = location.pathname.replace(/\/$/, '').split('/').pop().replace(/\.html$/, '');
      if (location.pathname === new URL(root).pathname || file === 'index' || file === 'halloween') {
        const target = new URL(mode === 'main' ? './' : 'halloween.html', root);
        target.searchParams.set('style', mode);
        const renderedMode = document.body.classList.contains('haunted-home') ? 'halloween' : 'main';
        if (renderedMode === mode) { picker.open = false; return; }
        location.assign(target.href);
      } else {
        document.documentElement.dataset.siteStyle = mode;
        const url = new URL(location.href); url.searchParams.set('style', mode); history.replaceState(null, '', url);
        picker.open = false; update();
        document.dispatchEvent(new CustomEvent('stylechange', {detail:{mode}}));
      }
    }));
    document.addEventListener('click', event => { if (!picker.contains(event.target)) picker.open = false; });
    picker.addEventListener('keydown', event => { if (event.key === 'Escape') { picker.open = false; picker.querySelector('summary').focus(); } });
    document.addEventListener('languagechange', update);
    new MutationObserver(update).observe(document.documentElement, {attributes:true,attributeFilter:['lang']});
    update();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
