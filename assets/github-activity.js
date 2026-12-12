(async () => {
  const user = 'sngmng6506';
  const key = 'github-activity-cache-v1';
  const valid = value => Array.isArray(value?.contributions) && value.contributions.length > 0 &&
    value.contributions.every(d => /^\d{4}-\d{2}-\d{2}$/.test(d.date) && Number.isInteger(d.count) && d.count >= 0 && Number.isInteger(d.level) && d.level >= 0 && d.level <= 4);
  const get = async url => {
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!res.ok) throw new Error('Unavailable');
    const data = await res.json();
    if (!valid(data)) throw new Error('Invalid activity data');
    return data;
  };
  let data, stale = false;
  try {
    try {
      data = await get(`https://github-contributions-api.jogruber.de/v4/${user}?y=last`);
      try { localStorage.setItem(key, JSON.stringify(data)); } catch {}
    } catch {
      stale = true;
      try { data = JSON.parse(localStorage.getItem(key)); } catch {}
      if (!valid(data)) {
        try { data = await get('https://raw.githubusercontent.com/sngmng6506/sngmng6506.github.io/main/assets/contributions.json'); } catch { return; }
      }
    }
    const today = new Date().toISOString().slice(0, 10);
    const days = data.contributions.filter(d => d.date <= today).sort((a, b) => a.date.localeCompare(b.date));
    if (!days.length) return;
    const pad = new Date(days[0].date + 'T00:00:00Z').getUTCDay();
    const weeks = Math.ceil((days.length + pad) / 7);
    const graph = document.getElementById('gh-graph');
    graph.style.gridTemplateColumns = `repeat(${weeks}, minmax(0, 1fr))`;
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const frag = document.createDocumentFragment();
    let lastMonth = -1, lastLabelWeek = -9, labelCount = 0;
    days.forEach((d, i) => {
      const idx = i + pad, week = Math.floor(idx / 7), day = idx % 7;
      const month = Number(d.date.slice(5, 7)) - 1;
      if ((day === 0 || i === 0) && month !== lastMonth) {
        lastMonth = month;
        if (week - lastLabelWeek >= 3 && week <= weeks - 3) {
          const label = document.createElement('span');
          label.className = 'gh-month';
          if (labelCount++ % 2 === 1) label.classList.add('gh-month-secondary');
          label.textContent = months[month];
          label.style.gridArea = `1 / ${week + 1} / 2 / span 3`;
          frag.append(label);
          lastLabelWeek = week;
        }
      }
      const cell = document.createElement('span');
      cell.dataset.l = d.level;
      cell.title = `${d.count} contribution${d.count === 1 ? '' : 's'} on ${d.date}`;
      cell.style.gridArea = `${day + 2} / ${week + 1}`;
      frag.append(cell);
    });
    graph.append(frag);
    const total = days.reduce((sum, d) => sum + d.count, 0).toLocaleString('en-US');
    graph.setAttribute('aria-label', `${total} GitHub contributions in the last year`);
    document.getElementById('gh-summary').innerHTML =
      `${total} contributions ${stale ? '(cached)' : 'in the last year'} · <a href="https://github.com/${user}" target="_blank" rel="noopener noreferrer">GitHub</a>`;
    const scroll = document.getElementById('gh-scroll');
    scroll.hidden = false;
    document.getElementById('gh-legend').hidden = false;

  } catch (e) {}
})();
