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

  const loader = window.PortfolioData;
  if (!loader) return;
  const valid = data => Array.isArray(data?.posts) && data.posts.length > 0 && data.posts.every(p =>
    p && Object.hasOwn(sources, p.source) && typeof p.title === 'string' && /^https:\/\//.test(p.url) && Number.isFinite(Date.parse(p.date)));
  const choices = await loader.candidates([
    { source: 'snapshot', url: 'https://raw.githubusercontent.com/sngmng6506/sngmng6506.github.io/main/assets/posts.json' },
    { source: 'snapshot', url: './assets/posts.json' }
  ], valid, 'writing-activity-cache-v1');
  const choice = choices[0];
  if (!choice) return;
  const posts = [...choice.data.posts].sort((a,b) => Date.parse(b.date) - Date.parse(a.date));
  if (choice.source !== 'cache') loader.save('writing-activity-cache-v1', choice.data);

  // Preserve the entire recorded history, including quiet months, in Korea time.
  const now = new Date(Date.now() + 9 * 3600e3);
  const monthIndex = d => d.getUTCFullYear() * 12 + d.getUTCMonth();
  const current = monthIndex(now);
  const earliest = posts.reduce((min, p) => Math.min(min, monthIndex(new Date(Date.parse(p.date) + 9 * 3600e3))), current);
  const months = [];
  for (let i = earliest; i <= current; i++) {
    const d = new Date(Date.UTC(Math.floor(i / 12), i % 12, 1));
    months.push({ key: d.toISOString().slice(0, 7), label: d.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' }), counts: { tistory: 0, velog: 0 }, posts: [] });
  }
  const byKey = Object.fromEntries(months.map(m => [m.key, m]));
  for (const p of posts) {
    const m = byKey[new Date(Date.parse(p.date) + 9 * 3600e3).toISOString().slice(0, 7)];
    if (m) {
      m.counts[p.source]++;
      m.posts.push(p);
    }
  }
  const totals = { tistory: 0, velog: 0 };
  months.forEach(m => order.forEach(s => { totals[s] += m.counts[s]; }));
  const allTotal = totals.tistory + totals.velog;
  const max = Math.max(1, ...months.map(m => m.counts.tistory + m.counts.velog));

  const summary = document.getElementById('wa-summary');
  summary.replaceChildren(el('span', null, `${allTotal} post${allTotal === 1 ? '' : 's'} since ${months[0].label} ${months[0].key.slice(0, 4)}${choice.source === 'cache' ? ' (cached)' : ''}`));
  for (const s of order) {
    const item = el('span', 'wa-legend');
    item.append(mark(s), link(sources[s].href, sources[s].name), el('span', 'wa-count', String(totals[s])));
    summary.append(item);
  }

  const chart = document.getElementById('wa-chart');
  chart.setAttribute('role', 'group');
  chart.setAttribute('aria-label', 'Posts per month');
  const axis = chart.nextElementSibling;
  section.style.setProperty('--wa-month-count', months.length);

  // Hover previews stay compact; clicking converts the preview into a pinned post list.
  const preview = el('div', 'wa-preview');
  preview.id = 'wa-month-preview';
  preview.setAttribute('role', 'tooltip');
  preview.hidden = true;
  section.append(preview);
  let active = null;
  let pinned = false;
  const previewLimit = 5;
  const hidePreview = (restoreFocus = false) => {
    if (restoreFocus && active) active.focus({ preventScroll: true });
    if (active) {
      active.removeAttribute('aria-describedby');
      active.setAttribute('aria-expanded', 'false');
      active.classList.remove('wa-active');
    }
    active = null;
    pinned = false;
    preview.classList.remove('wa-pinned');
    preview.hidden = true;
  };
  const positionPreview = () => {
    if (!active || preview.hidden) return;
    const anchor = active.getBoundingClientRect();
    const bounds = preview.getBoundingClientRect();
    const margin = 12;
    const gap = 8;
    const x = Math.max(margin, Math.min(anchor.left + (anchor.width - bounds.width) / 2, document.documentElement.clientWidth - bounds.width - margin));
    // Every column spans the whole chart; anchor to the visible bar (and its count), not the column.
    const stack = active.querySelector('.wa-stack');
    const count = active.querySelector('.wa-total');
    const barTop = stack ? stack.getBoundingClientRect().top : anchor.bottom;
    const countTop = count?.textContent && !chart.classList.contains('wa-compact')
      ? count.getBoundingClientRect().top : barTop;
    const above = Math.min(barTop, countTop) - bounds.height - gap;
    const below = anchor.bottom + gap;
    const y = above >= margin && above + bounds.height <= window.innerHeight - margin
      ? above : Math.max(margin, Math.min(below, window.innerHeight - bounds.height - margin));
    preview.style.left = x + 'px';
    preview.style.top = y + 'px';
  };
  const showPreview = (col, m, pin = false, keyboard = false) => {
    hidePreview();
    pinned = pin;
    active = col;
    const count = m.posts.length;
    const title = `${m.label} ${m.key.slice(0, 4)} · ${count} post${count === 1 ? '' : 's'}`;
    const heading = el('div', 'wa-preview-heading');
    heading.append(el('div', 'wa-preview-title', title));
    if (pin) {
      const close = el('button', 'wa-preview-close', '×');
      close.type = 'button';
      close.setAttribute('aria-label', 'Close post list');
      close.addEventListener('click', () => hidePreview(true));
      heading.append(close);
    }
    preview.replaceChildren(heading);
    const recent = [...m.posts].sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
    const rows = el('div', 'wa-preview-posts');
    for (const p of pin ? recent : recent.slice(0, previewLimit)) {
      const row = el('div', 'wa-preview-row');
      const item = pin ? link(p.url, p.title) : el('span', null, p.title);
      item.className = 'wa-preview-text';
      row.append(el('span', `wa-preview-dot wa-bar-${p.source}`), item);
      rows.append(row);
    }
    preview.append(rows);
    if (!pin && count > previewLimit) preview.append(el('div', 'wa-preview-more', `+${count - previewLimit} more posts`));
    preview.classList.toggle('wa-pinned', pin);
    preview.setAttribute('role', pin ? 'dialog' : 'tooltip');
    if (pin) {
      preview.setAttribute('aria-label', title);
      col.setAttribute('aria-expanded', 'true');
    } else {
      preview.removeAttribute('aria-label');
      col.setAttribute('aria-describedby', preview.id);
    }
    preview.hidden = false;
    rows.scrollTop = 0;
    col.classList.add('wa-active');
    positionPreview();
    if (pin && keyboard) (rows.querySelector('a') || heading.querySelector('button'))?.focus({ preventScroll: true });
  };
  const movePreview = () => { if (pinned) positionPreview(); else hidePreview(); };
  window.addEventListener('scroll', movePreview, { passive: true });
  window.addEventListener('resize', movePreview);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && active) {
      if (pinned) e.preventDefault();
      hidePreview(pinned && preview.contains(document.activeElement));
    }
  });
  document.addEventListener('pointerdown', e => {
    if (active && !active.contains(e.target) && !preview.contains(e.target)) hidePreview();
  });
  for (const m of months) {
    const total = m.counts.tistory + m.counts.velog;
    const col = el('button', 'wa-col');
    col.type = 'button';
    col.setAttribute('aria-label', `${m.label} ${m.key.slice(0, 4)}: ${total} post${total === 1 ? '' : 's'}`);
    col.setAttribute('aria-controls', preview.id);
    col.setAttribute('aria-haspopup', 'dialog');
    col.setAttribute('aria-expanded', 'false');
    col.addEventListener('pointerenter', e => {
      if (!pinned && e.pointerType !== 'touch') showPreview(col, m);
    });
    col.addEventListener('pointerleave', e => {
      if (!pinned && e.pointerType !== 'touch' && active === col && !col.matches(':focus-visible')) hidePreview();
    });
    col.addEventListener('focus', () => {
      if (!pinned && col.matches(':focus-visible')) showPreview(col, m);
    });
    col.addEventListener('blur', () => {
      if (!pinned && active === col) hidePreview();
    });
    col.addEventListener('click', e => {
      if (pinned && active === col) hidePreview();
      else showPreview(col, m, true, e.detail === 0);
    });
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
    col.style.setProperty('--reveal-delay', (months.indexOf(m) * Math.min(55, 660 / Math.max(1, months.length - 1))) + 'ms');
    chart.append(col);
    const tick = el('span', 'wa-tick');
    tick.append(el('span', 'wa-month-label', m.label));
    if (m === months[0] || m.key.endsWith('-01')) tick.append(el('span', 'wa-year-label', m.key.slice(0, 4)));
    axis.append(tick);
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
  // Only reveal chart content, never the inactive hover preview.
  [chart, axis, list, section.querySelector('.wa-recent-label')].forEach(n => { if (n) n.hidden = false; });
  const resizeChart = () => {
    const width = chart.clientWidth;
    if (!width) return;
    const pitch = width / months.length;
    section.style.setProperty('--wa-month-gap', Math.max(0, Math.min(8, pitch * .2)) + 'px');
    chart.classList.toggle('wa-compact', pitch < 20);
    const stride = Math.max(1, Math.ceil(25 / pitch));
    [...axis.children].forEach((tick, i) => {
      tick.firstElementChild.style.visibility = i % stride === 0 ? 'visible' : 'hidden';
    });
  };
  resizeChart();
  if ('ResizeObserver' in window) new ResizeObserver(resizeChart).observe(chart);
  else window.addEventListener('resize', resizeChart);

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
