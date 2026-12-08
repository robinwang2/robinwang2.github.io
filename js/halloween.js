(() => {
  let selected = 0;
  try { const value = Number(sessionStorage.getItem('halloween-file')); if (Number.isInteger(value) && value >= 0 && value < window.SITE_DATA.projects.length) selected = value; } catch {}
  let motion = true;
  try { motion = localStorage.getItem('halloween-motion') !== 'off'; } catch {}
  const isZh = () => document.documentElement.lang.startsWith('zh');
  const localize = () => {
    document.querySelectorAll('[data-zh][data-en]').forEach(element => { element.textContent = element.dataset[isZh() ? 'zh' : 'en'].replace(/\\n/g, '\n'); });
    document.title = isZh() ? '午夜游乐档案 · 王三省' : 'Midnight Arcade · Sanxing Wang';
    updateMotion();
  };
  const updateMotion = () => {
    document.documentElement.dataset.ambience = motion ? 'on' : 'off';
    const button = document.querySelector('#ambience-toggle');
    button.setAttribute('aria-pressed', String(motion));
    button.textContent = isZh() ? `氛围动效：${motion ? '开' : '关'}` : `Motion: ${motion ? 'on' : 'off'}`;
  };
  const render = (animate = false) => {
    const data = window.SITE_DATA;
    if (!data) return;
    const translations = data.translations[isZh() ? 'zh-Hans' : 'en'];
    const projects = data.projects;
    try { sessionStorage.setItem('halloween-file', String(selected)); } catch {}
    const tabs = document.querySelector('#archive-tabs');
    tabs.replaceChildren();
    projects.forEach((project, index) => {
      const text = translations.projects[project.id];
      const button = document.createElement('button');
      button.type = 'button'; button.role = 'tab'; button.id = `file-tab-${index}`;
      button.setAttribute('aria-selected', String(index === selected));
      button.setAttribute('aria-controls', 'archive-panel');
      button.tabIndex = index === selected ? 0 : -1;
      const number = document.createElement('span'); number.className = 'tab-number'; number.textContent = String(index + 1).padStart(2, '0');
      const label = document.createElement('span'); label.className = 'tab-name'; label.textContent = text.title;
      const arrow = document.createElement('span'); arrow.className = 'tab-arrow'; arrow.textContent = '↗'; arrow.setAttribute('aria-hidden', 'true');
      button.append(number,label,arrow);
      button.addEventListener('click', () => { selected = index; render(true); document.querySelector(`#file-tab-${index}`).focus({preventScroll:true}); });
      button.addEventListener('keydown', event => {
        let next = selected;
        if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = (selected + 1) % projects.length;
        else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') next = (selected + projects.length - 1) % projects.length;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = projects.length - 1;
        else return;
        event.preventDefault(); selected = next; render(true); document.querySelector(`#file-tab-${next}`).focus({preventScroll:true});
      });
      tabs.append(button);
    });
    const project = projects[selected], text = translations.projects[project.id];
    document.querySelector('#file-number').textContent = `FILE ${String(selected + 1).padStart(2,'0')} / ${String(projects.length).padStart(2, '0')}`;
    const image = document.querySelector('#archive-image'); image.src = project.image; image.alt = text.title;
    document.querySelector('#archive-title').textContent = text.title;
    document.querySelector('#archive-description').textContent = [text.description, text.note].filter(Boolean).join(' ');
    document.querySelector('#archive-category').textContent = text.skills[0];
    document.querySelector('#archive-link').href = project.page;
    const play = document.querySelector('#archive-play');
    if (project.playable) {
      play.href = project.actionHref;
      play.textContent = text.action;
      play.style.display = '';
      play.hidden = false;
    } else {
      play.hidden = true;
      play.style.display = 'none';
      play.removeAttribute('href');
      play.textContent = '';
    }
    document.querySelector('#archive-skills').replaceChildren(...text.skills.slice(1,4).map(skill => { const span = document.createElement('span'); span.textContent = skill; return span; }));
    const panel = document.querySelector('#archive-panel'); panel.setAttribute('aria-labelledby', `file-tab-${selected}`);
    if (animate && motion && !matchMedia('(prefers-reduced-motion: reduce)').matches) panel.animate([{opacity:.3,transform:'translateY(8px)'},{opacity:1,transform:'translateY(0)'}], {duration:380,easing:'ease-out'});
  };
  const boot = () => {
    localize(); render();
    document.querySelector('#ambience-toggle').addEventListener('click', () => { motion = !motion; try { localStorage.setItem('halloween-motion',motion ? 'on':'off'); } catch {} updateMotion(); });
    document.addEventListener('languagechange', () => { localize(); render(); });
    if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const observer = new IntersectionObserver(entries => entries.forEach(entry => { if(entry.isIntersecting){entry.target.classList.add('night-visible');observer.unobserve(entry.target);} }), {threshold:.04});
      document.querySelectorAll('.night-reveal').forEach(element=>{element.classList.add('night-reveal-ready');observer.observe(element);});
    }
    const sections = [...document.querySelectorAll('main section[id]')];
    let pending = false;
    const updateRail = () => {const id=[...sections].reverse().find(el=>el.getBoundingClientRect().top<200)?.id || 'home';document.querySelectorAll('.night-rail nav a').forEach(link=>{const active=link.hash===`#${id}`;link.classList.toggle('active',active);if(active)link.setAttribute('aria-current','location');else link.removeAttribute('aria-current');});pending=false;};
    addEventListener('scroll',()=>{if(!pending){pending=true;requestAnimationFrame(updateRail);}},{passive:true});updateRail();
  };
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();
