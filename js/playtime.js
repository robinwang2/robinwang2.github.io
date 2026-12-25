(() => {
  const {main, side} = playtimeData;
  const progress = [
    ['原神', 'Genshin Impact', '前三个大版本', 'First three major versions'],
    ['无畏契约', 'VALORANT', '4 个赛季', '4 seasons'],
    ['云顶之弈', 'Teamfight Tactics', '约 1 年，最高钻石', 'About a year, peaked at Diamond'],
    ['明日方舟：终末地', 'Arknights: Endfield', '完成谷底剧情，在武陵击败涅斐斯', 'Completed the Valley IV story and defeated Nefarith in Wuling'],
    ['金铲铲之战', '金铲铲之战', '手游，未统计时长', 'Mobile, playtime untracked'],
    ['塔塔冒险队', '塔塔冒险队', '手游，未统计时长', 'Mobile, playtime untracked']
  ];
  const views = {main, side, progress, all: [...main, ...side].sort((a,b) => b[2] - a[2])};
  const steamMinutes = main.reduce((n, r) => n + (r[5] ? 0 : r[2]), 0);
  const search = document.querySelector('#search');
  const duration = document.querySelector('#duration');
  const buttons = document.querySelectorAll('[data-view]');
  const list = document.querySelector('#records');
  let view = 'main';

  function span(cls, text) {
    const el = document.createElement('span');
    el.className = cls;
    el.textContent = text;
    return el;
  }
  function render() {
    const zh = document.documentElement.lang.startsWith('zh');
    const time = minutes => {
      const hours = Math.floor(minutes / 60), rest = minutes % 60;
      return [hours && hours.toLocaleString('en-US') + (zh ? ' 小时' : 'h'), rest && rest + (zh ? ' 分钟' : 'm')].filter(Boolean).join(' ');
    };
    const timed = view !== 'progress';
    const query = search.value.trim().toLowerCase();
    const limit = Number(duration.value);
    const rows = views[view].filter(([cn,en,m]) =>
      (cn + ' ' + en).toLowerCase().includes(query) && (!timed || (limit < 0 ? m < 60 : m >= limit)));
    document.title = (zh ? '游戏经历' : 'Games Played') + ' | Sanxing Wang';
    document.querySelector('#hours').textContent = time(steamMinutes);
    search.placeholder = zh ? '搜索中英文游戏名' : 'Search games';
    search.setAttribute('aria-label', search.placeholder);
    duration.hidden = !timed;
    duration.setAttribute('aria-label', zh ? '按时长筛选' : 'Filter by playtime');
    const count = rows.length + ' / ' + views[view].length;
    const note = timed
      ? (zh ? '按累计时长降序排列。“约”表示部分记录估算，可能包含待机时间。' : 'Longest first. Approximate times (≈) cover partial records and may include idle time.')
      : (zh ? '按版本、赛季或剧情进度记录。' : 'Recorded by version, season or story progress.');
    document.querySelector('#count').textContent = count + '　' + note;
    list.classList.toggle('progress-list', !timed);
    const items = rows.map((r,i) => {
      const li = document.createElement('li');
      li.append(span('rank', String(i+1).padStart(2,'0')), span('game-name', r[zh ? 0 : 1]));
      if (timed) {
        const meter = span('meter', '');
        meter.style.setProperty('--size', r[2] / rows[0][2] * 100 + '%');
        meter.setAttribute('aria-hidden','true');
        li.append(span('kind',r[zh ? 3 : 4]), meter,
          span('elapsed', (r[5] ? (zh ? '约 ' : '≈ ') : '') + time(r[2])));
      } else li.append(span('stage',r[zh ? 2 : 3]));
      return li;
    });
    if (!items.length) {
      const empty = document.createElement('li');
      empty.textContent = zh ? '当前列表中没有符合条件的游戏，请尝试其他分类或关键词。' : 'No matches in this list. Try another category or search term.';
      empty.className = 'empty';
      items.push(empty);
    }
    list.replaceChildren(...items);
  }
  buttons.forEach(button => button.addEventListener('click', () => {
    view = button.dataset.view;
    buttons.forEach(b => b.setAttribute('aria-pressed', String(b === button)));
    search.value = '';
    duration.value = '0';
    render();
  }));
  search.addEventListener('input', render);
  duration.addEventListener('change', render);
  document.addEventListener('languagechange', render);
  render();
})();
document.addEventListener('DOMContentLoaded', () => {
  const picker = document.querySelector('.style-picker');
  if (picker) document.querySelector('.intro').append(picker);
});
