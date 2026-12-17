(async () => {
  const user = 'sngmng6506';
  const key = 'github-activity-cache-v1';
  const valid = value => Array.isArray(value?.contributions) && value.contributions.length > 0 &&
    value.contributions.every(d => /^\d{4}-\d{2}-\d{2}$/.test(d.date) && Number.isFinite(Date.parse(d.date)) && Number.isInteger(d.count) && d.count >= 0 && Number.isInteger(d.level) && d.level >= 0 && d.level <= 4);
  const raw = 'https://raw.githubusercontent.com/sngmng6506/sngmng6506.github.io/main/assets/';
  const loader = window.PortfolioData;
  if (!loader) return;
  const today = new Date().toISOString().slice(0, 10);
  const latest = data => data.contributions.reduce((max, d) => d.date <= today && d.date > max ? d.date : max, '');
  try {
    const choices = await loader.candidates([
      { source: 'live', url: `https://github-contributions-api.jogruber.de/v4/${user}?y=last` },
      { source: 'snapshot', url: raw + 'contributions.json' },
      { source: 'snapshot', url: './assets/contributions.json' }
    ], valid, key);
    choices.sort((a, b) => latest(b.data).localeCompare(latest(a.data)));
    const selected = choices[0];
    if (!selected) return;
    const data = selected.data;
    if (selected.source !== 'cache') loader.save(key, data);
    const oldest = new Date(today + 'T00:00:00Z');
    oldest.setUTCDate(oldest.getUTCDate() - 364);
    const days = [...new Map(data.contributions.filter(d => d.date <= today && d.date >= oldest.toISOString().slice(0, 10)).map(d => [d.date, d])).values()].sort((a, b) => a.date.localeCompare(b.date));
    if (!days.length) return;
    const firstDate = Date.parse(days[0].date + 'T00:00:00Z');
    const offsetFor = date => Math.round((Date.parse(date + 'T00:00:00Z') - firstDate) / 86400000);
    const pad = new Date(firstDate).getUTCDay();
    const weeks = Math.ceil((offsetFor(days.at(-1).date) + 1 + pad) / 7);
    const graph = document.getElementById('gh-graph');
    const section = document.getElementById('github-activity');
    graph.setAttribute('role', 'group');
    const tip = document.createElement('div');
    tip.className = 'gh-preview';
    tip.id = 'gh-day-preview';
    tip.setAttribute('role', 'tooltip');
    tip.hidden = true;
    section.append(tip);
    let details = {};
    let active = null;
    const hide = () => {
      if (active) active.cell.removeAttribute('aria-describedby');
      active = null;
      tip.hidden = true;
    };
    const add = (cls, text) => {
      const item = document.createElement('div');
      item.className = cls;
      item.textContent = text;
      tip.append(item);
    };
    const show = (cell, d) => {
      hide();
      active = { cell, d };
      tip.replaceChildren();
      const date = new Date(d.date + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
      add('gh-preview-title', `${d.count.toLocaleString('en-US')} contribution${d.count === 1 ? '' : 's'}`);
      add('gh-preview-date', date);
      const detail = details[d.date];
      if (d.count > 0 && Array.isArray(detail?.public)) {
        const repos = detail.public.filter(r => typeof r.name === 'string' && Number.isInteger(r.count) && r.count > 0);
        const sum = repos.reduce((a, r) => a + r.count, 0);
        if (detail.source === 'public_commits') {
          if (repos.length) {
            add('gh-preview-date', 'Public commits found');
            for (const r of repos.slice(0, 5)) add('gh-preview-repo', `${r.name} · ${r.count} commit${r.count === 1 ? '' : 's'}`);
            if (repos.length > 5) add('gh-preview-date', `+${repos.length - 5} more repositories`);
            add('gh-preview-date', 'Other contributions: unattributed');
          } else add('gh-preview-date', 'Private / unattributed · no public commits found');
        } else if (detail.total === d.count && sum <= d.count) {
          for (const r of repos.slice(0, 5)) add('gh-preview-repo', `${r.name} · ${r.count}`);
          if (repos.length > 5) add('gh-preview-date', `+${repos.length - 5} more repositories`);
          if (sum < d.count) add('gh-preview-repo', `Private / unattributed · ${d.count - sum}`);
        } else if (repos.length) {
          add('gh-preview-date', 'Public repositories (last snapshot)');
          for (const r of repos.slice(0, 5)) add('gh-preview-repo', r.name);
          if (repos.length > 5) add('gh-preview-date', `+${repos.length - 5} more repositories`);
        } else add('gh-preview-date', 'Private / unattributed');
      } else if (d.count > 0) add('gh-preview-date', 'Repository attribution pending');
      tip.hidden = false;
      const a = cell.getBoundingClientRect(), b = tip.getBoundingClientRect(), margin = 10;
      const x = Math.max(margin, Math.min(a.left + (a.width - b.width) / 2, document.documentElement.clientWidth - b.width - margin));
      const y = a.top - b.height - 8 >= margin ? a.top - b.height - 8 : Math.min(a.bottom + 8, window.innerHeight - b.height - margin);
      tip.style.left = x + 'px';
      tip.style.top = Math.max(margin, y) + 'px';
      cell.setAttribute('aria-describedby', tip.id);
    };
    // Optional repository snapshot: the calendar stays usable while details load or if the API is unavailable.
    const repoValid = value => value?.days && typeof value.days === 'object' && !Array.isArray(value.days);
    loader.candidates([
      { source: 'snapshot', url: raw + 'contribution-repos.json' },
      { source: 'snapshot', url: './assets/contribution-repos.json' }
    ], repoValid, 'github-repository-cache-v1').then(choices => {
      const choice = choices[0];
      if (!choice) return;
      details = choice.data.days;
      if (choice.source !== 'cache') loader.save('github-repository-cache-v1', choice.data);
      if (active) show(active.cell, active.d);
    }).catch(() => {});
    window.addEventListener('scroll', hide, { passive: true });
    window.addEventListener('resize', hide);
    document.addEventListener('keydown', e => { if (e.key === 'Escape') hide(); });
    document.addEventListener('pointerdown', e => { if (active && !active.cell.contains(e.target)) hide(); });
    graph.style.gridTemplateColumns = `repeat(${weeks}, minmax(0, 1fr))`;
    const monthAxis = document.getElementById('gh-months');
    monthAxis.style.gridTemplateColumns = graph.style.gridTemplateColumns;
    const monthTicks = [];
    let previousMonth = '';
    for (const d of days) {
      const month = d.date.slice(0, 7), week = Math.floor((offsetFor(d.date) + pad) / 7);
      if (month === previousMonth) continue;
      previousMonth = month;
      monthTicks.push({ date: d.date, week });
    }
    // Prefer complete month starts over a tiny leading fragment of the previous year.
    if (monthTicks.length > 1 && monthTicks[1].week - monthTicks[0].week < 3) monthTicks.shift();
    let lastWeek = -99, monthNumber = 0;
    for (const tick of monthTicks) {
      if (tick.week - lastWeek < 3 || weeks - tick.week < 2) continue;
      const label = document.createElement('span');
      label.className = 'gh-month' + (monthNumber++ % 2 ? ' gh-month-secondary' : '');
      label.textContent = new Date(tick.date + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
      label.style.gridColumn = String(tick.week + 1);
      monthAxis.append(label);
      lastWeek = tick.week;
    }
    const byDate = new Map();
    const frag = document.createDocumentFragment();
    days.forEach((d, i) => {
      const idx = offsetFor(d.date) + pad, week = Math.floor(idx / 7), day = idx % 7;
      const cell = document.createElement('span');
      cell.className = 'gh-cell';
      cell.dataset.l = d.level;
      cell.setAttribute('aria-label', `${d.count} contribution${d.count === 1 ? '' : 's'} on ${d.date}`);
      cell.setAttribute('role', 'button');
      cell.tabIndex = i === days.length - 1 ? 0 : -1;
      cell.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') show(cell, d); });
      cell.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch' && active?.cell === cell && !cell.matches(':focus-visible')) hide(); });
      cell.addEventListener('focus', () => { if (cell.matches(':focus-visible')) show(cell, d); });
      cell.addEventListener('blur', () => { if (active?.cell === cell) hide(); });
      cell.addEventListener('click', () => { if (active?.cell !== cell) show(cell, d); else if (!matchMedia('(hover: hover)').matches) hide(); });
      cell.addEventListener('keydown', e => {
        const offsets = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 };
        if (e.key in offsets) {
          e.preventDefault();
          const targetDate = new Date(Date.parse(d.date + 'T00:00:00Z') + offsets[e.key] * 86400000).toISOString().slice(0, 10);
          const next = byDate.get(targetDate);
          if (next) { cell.tabIndex = -1; next.tabIndex = 0; next.focus(); }
        } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); show(cell, d); }
      });
      cell.style.gridArea = `${day + 1} / ${week + 1}`;
      cell.style.setProperty('--reveal-delay', `${week * 16 + day * 12}ms`);
      byDate.set(d.date, cell);
      frag.append(cell);
    });
    graph.append(frag);
    const total = days.reduce((sum, d) => sum + d.count, 0).toLocaleString('en-US');
    graph.setAttribute('aria-label', `${total} GitHub contributions in the last year`);
    document.getElementById('gh-summary').innerHTML =
      `${total} contributions in the last year${selected.source !== 'live' ? ' (snapshot)' : ''} · <a href="https://github.com/${user}" target="_blank" rel="noopener noreferrer">GitHub</a>`;
    const scroll = document.getElementById('gh-scroll');
    scroll.hidden = false;
    document.getElementById('gh-legend').hidden = false;
    scroll.addEventListener('scroll', hide, { passive: true });
    graph.lastElementChild?.classList.add('gh-breathe');
    // Reveal like the timeline: cells appear week by week once the graph scrolls into view.
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches && 'IntersectionObserver' in window) {
      graph.classList.add('motion-pending');
      const observer = new IntersectionObserver(changes => {
        if (!changes.some(c => c.isIntersecting)) return;
        graph.classList.replace('motion-pending', 'is-revealed');
        observer.disconnect();
      }, { threshold: 0.25 });
      observer.observe(graph);
    }

  } catch (e) {}
})();
