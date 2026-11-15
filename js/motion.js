(() => {
  'use strict';
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let observer;
  const localize = () => {
    const language = document.documentElement.lang.startsWith('zh') ? 'zh' : 'en';
    document.querySelectorAll('[data-zh][data-en]').forEach(element => {
      element.textContent = element.dataset[language].replace(/\\n/g, '\n');
    });
  };
  const reveal = () => {
    if (reduced.matches || !('IntersectionObserver' in window)) return;
    observer ??= new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.06, rootMargin: '0px 0px -25px 0px' });
    document.querySelectorAll('.reveal,.project-tile,.project-layout-card').forEach(element => {
      if (element.classList.contains('reveal-ready')) return;
      element.classList.add('reveal-ready');
      observer.observe(element);
    });
  };
  const boot = () => {
    localize(); reveal();
    const progress = document.querySelector('.reading-progress');
    const navigation = document.querySelector('.site-nav');
    const sections = [...document.querySelectorAll('main section[id]')];
    let queued = false;
    const updateScroll = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (progress) progress.style.transform = `scaleX(${max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0})`;
      navigation?.classList.toggle('scrolled', window.scrollY > 25);
      const active = [...sections].reverse().find(section => section.getBoundingClientRect().top <= 180)?.id;
      navigation?.querySelectorAll('a[href^="#"]').forEach(link => {
        const current = link.getAttribute('href') === `#${active}`;
        link.classList.toggle('active', current);
        if (current) link.setAttribute('aria-current', 'location'); else link.removeAttribute('aria-current');
      });
      queued = false;
    };
    window.addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(updateScroll); } }, { passive: true });
    window.addEventListener('resize', updateScroll);
    updateScroll();
    document.addEventListener('languagechange', () => { localize(); reveal(); updateScroll(); });
    reduced.addEventListener('change', () => {
      if (reduced.matches) { observer?.disconnect(); document.querySelectorAll('.reveal-ready').forEach(element => element.classList.add('is-visible')); }
      else reveal();
    });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
