(async () => {
  const section = document.getElementById('writing-activity');
  if (!section) return;
  const sources = {
    tistory: { name: 'Research Notes', href: 'https://lifes-ng.tistory.com/', mark: 'https://www.google.com/s2/favicons?domain=tistory.com&sz=64' },
    velog: { name: 'Engineering Notes', href: 'https://velog.io/@sngmng6506/posts', mark: 'https://www.google.com/s2/favicons?domain=velog.io&sz=64' },
  };
  const order = ['tistory', 'velog'];
  const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  };
  const mark = source => {
    const img = el('img', `wa-mark wa-mark-${source}`);
    img.src = sources[source].mark;
    img.alt = '';
    img.width = 14;
    img.height = 14;
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    img.addEventListener('error', () => img.remove(), { once: true });
    return img;
  };
  const link = (href, text) => {
    const a = el('a', null, text);
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    return a;
  };

  let posts;
  try {
    const res = await fetch('./assets/posts.json', { cache: 'no-cache', signal: AbortSignal.timeout(6000) });
    if (!res.ok) return;
    posts = (await res.json()).posts.filter(p => sources[p.source] && /^https:\/\//.test(p.url) && !isNaN(Date.parse(p.date)));
  } catch { return; }
  if (!posts.length) return;

  // The last 12 calendar months, in Korea time (posts are stored with +09:00).
  const now = new Date(Date.now() + 9 * 3600e3);
  const months = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    months.push({ key: d.toISOString().slice(0, 7), label: d.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' }), counts: { tistory: 0, velog: 0 } });
  }
  const byKey = Object.fromEntries(months.map(m => [m.key, m]));
  for (const p of posts) {
    const m = byKey[p.date.slice(0, 7)];
    if (m) m.counts[p.source]++;
  }
  const totals = { tistory: 0, velog: 0 };
  months.forEach(m => order.forEach(s => { totals[s] += m.counts[s]; }));
  const yearTotal = totals.tistory + totals.velog;
  const max = Math.max(1, ...months.map(m => m.counts.tistory + m.counts.velog));

  const summary = document.getElementById('wa-summary');
  summary.replaceChildren(el('span', null, `${yearTotal} post${yearTotal === 1 ? '' : 's'} in the last 12 months`));
  for (const s of order) {
    const item = el('span', 'wa-legend');
    item.append(mark(s), link(sources[s].href, sources[s].name), el('span', 'wa-count', String(totals[s])));
    summary.append(item);
  }

  const chart = document.getElementById('wa-chart');
  chart.setAttribute('aria-label', 'Posts per month: ' + months.map(m => `${m.label} ${m.counts.tistory + m.counts.velog}`).join(', '));
  for (const m of months) {
    const total = m.counts.tistory + m.counts.velog;
    const col = el('div', 'wa-col');
    col.title = `${m.key}: ${total} post${total === 1 ? '' : 's'}`;
    col.append(el('span', 'wa-total', total ? String(total) : ''));
    if (total) {
      const stack = el('span', 'wa-stack');
      stack.style.height = (total / max * 84).toFixed(2) + '%';
      for (const s of ['velog', 'tistory']) {
        if (!m.counts[s]) continue;
        const bar = el('span', `wa-bar wa-bar-${s}`);
        bar.style.height = (m.counts[s] / total * 100).toFixed(2) + '%';
        stack.append(bar);
      }
      col.append(stack);
    }
    col.style.setProperty('--reveal-delay', (months.indexOf(m) * 55) + 'ms');
    chart.append(col);
    chart.nextElementSibling.append(el('span', null, m.label));
  }

  const list = document.getElementById('wa-recent');
  for (const p of posts.slice(0, 5)) {
    const li = el('li');
    const time = el('time', null, p.date.slice(0, 10).replaceAll('-', '.'));
    time.dateTime = p.date;
    li.append(time, mark(p.source), link(p.url, p.title));
    li.style.setProperty('--reveal-delay', (700 + list.children.length * 70) + 'ms');
    list.append(li);
  }
  section.querySelectorAll('[hidden]').forEach(n => { n.hidden = false; });

  // Reveal like the timeline: bars grow in month order once the section scrolls into view.
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches && 'IntersectionObserver' in window) {
    section.classList.add('motion-pending');
    const observer = new IntersectionObserver(changes => {
      if (!changes.some(c => c.isIntersecting)) return;
      section.classList.replace('motion-pending', 'is-revealed');
      observer.disconnect();
    }, { threshold: 0.25 });
    observer.observe(chart);
  }
})();
