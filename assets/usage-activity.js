/* Daily active devices of Stock Peek, read from the anonymous counts published in the stock-peek repository. */
(async () => {
  const figure = document.getElementById('stock-peek-usage');
  const loader = window.PortfolioData;
  if (!figure || !loader) return;
  const url = 'https://raw.githubusercontent.com/sngmng6506/stock-peek/badges/usage.csv';
  const key = 'stock-peek-usage-cache-v1';
  const DAY = 86400000;
  const valid = rows => Array.isArray(rows) && rows.length >= 7 &&
    rows.every(r => /^\d{4}-\d{2}-\d{2}$/.test(r?.date) && Number.isFinite(r.count) && r.count >= 0);
  const parse = text => {
    const [head, ...lines] = text.trim().split(/\r?\n/).map(line => line.split(','));
    const date = head.indexOf('date'), users = head.indexOf('daily_users');
    if (date < 0 || users < 0) return [];
    const rows = [];
    for (const line of lines) {
      if (!line[users]) continue;
      const count = Number(line[users]);
      const previous = rows.at(-1);
      const gap = previous ? Math.round((Date.parse(line[date]) - Date.parse(previous.date)) / DAY) : 1;
      // A skipped collection leaves its count in the next row: share it between the days it covers.
      for (let i = gap - 1; i >= 0; i--) {
        rows.push({ date: new Date(Date.parse(line[date]) - i * DAY).toISOString().slice(0, 10), count: Math.round(count / gap) });
      }
    }
    return rows;
  };
  let rows = null;
  try { rows = parse(await loader.text(url)); } catch {}
  if (valid(rows)) loader.save(key, rows);
  else rows = loader.cached(key, valid);
  if (!rows) return;

  const NS = 'http://www.w3.org/2000/svg';
  const svgEl = (name, attrs, text) => {
    const node = document.createElementNS(NS, name);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const el = (cls, text) => {
    const node = document.createElement('p');
    node.className = cls;
    node.textContent = text;
    return node;
  };
  const format = (date, options) => new Date(date + 'T00:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', ...options });
  const mean = i => {
    const week = rows.slice(i - 6, i + 1);
    return week.reduce((sum, r) => sum + r.count, 0) / week.length;
  };
  const last = rows.length - 1;
  const average = Math.round(mean(last));

  const caption = document.createElement('figcaption');
  caption.append(el('su-title', 'Stock Peek daily active devices'), el('su-value', `${average} a day, average of the last 7 days`));
  const legend = el('su-legend', '');
  for (const [cls, label] of [['su-key-bar', 'Daily'], ['su-key-line', '7-day average']]) {
    const item = document.createElement('span');
    const mark = document.createElement('i');
    mark.className = cls;
    mark.setAttribute('aria-hidden', 'true');
    item.append(mark, label);
    legend.append(item);
  }
  caption.append(legend);
  const plot = document.createElement('div');
  plot.className = 'su-plot';
  plot.tabIndex = 0;
  plot.setAttribute('role', 'group');
  plot.setAttribute('aria-label', `Daily active devices from ${format(rows[0].date, { month: 'long', day: 'numeric', year: 'numeric' })} to ${format(rows[last].date, { month: 'long', day: 'numeric', year: 'numeric' })}. Use the left and right arrow keys to read each day.`);
  const readout = el('su-readout', '');
  readout.setAttribute('aria-live', 'polite');
  const note = el('su-note', `Anonymous counts, one per device per day. Updated daily, latest ${format(rows[last].date, { month: 'short', day: 'numeric', year: 'numeric' })}.`);
  figure.append(caption, plot, readout, note);
  figure.hidden = false;

  let active = -1;
  let place = () => {};
  const show = index => {
    active = index;
    place();
    if (index < 0) { readout.textContent = ''; return; }
    const row = rows[index];
    const week = index >= 6 ? `, 7-day average ${Math.round(mean(index))}` : '';
    readout.textContent = `${format(row.date, { weekday: 'short', month: 'short', day: 'numeric' })}: ${row.count} devices${week}`;
  };
  const draw = () => {
    const width = Math.round(plot.clientWidth);
    if (!width) return;
    const height = 150, left = 30, top = 8, bottom = height - 20;
    const step = 50;
    const max = Math.max(step, Math.ceil(Math.max(...rows.map(r => r.count)) / step) * step);
    const slot = (width - left) / rows.length;
    const bar = Math.max(1, Math.min(24, slot > 5 ? slot - 2 : slot * .7));
    const x = i => left + slot * (i + .5);
    const y = value => bottom - value / max * (bottom - top);
    const svg = svgEl('svg', { width, height, viewBox: `0 0 ${width} ${height}`, 'aria-hidden': 'true' });
    for (let value = 0; value <= max; value += step) {
      svg.append(svgEl('line', { class: 'su-grid', x1: left, x2: width, y1: y(value), y2: y(value) }),
        svgEl('text', { class: 'su-tick', x: left - 6, y: y(value) + 4, 'text-anchor': 'end' }, value));
    }
    const mark = svgEl('rect', { class: 'su-active', y: top, width: Math.max(slot, 3), height: bottom - top, visibility: 'hidden' });
    svg.append(mark);
    let labelEnd = -Infinity;
    rows.forEach((row, i) => {
      const h = bottom - y(row.count), r = Math.min(4, bar / 2, h), l = x(i) - bar / 2;
      if (h > 0) svg.append(svgEl('path', { class: 'su-bar', d: `M${l} ${bottom}v${r - h}q0 ${-r} ${r} ${-r}h${bar - 2 * r}q${r} 0 ${r} ${r}v${h - r}z` }));
      const nearMonth = i === 0 && rows.slice(1).some((r, n) => r.date.endsWith('-01') && slot * (n + 1) < 34);
      if ((row.date.endsWith('-01') || (i === 0 && !nearMonth)) && x(i) > labelEnd && x(i) + 26 < width) {
        const january = row.date.slice(5, 7) === '01';
        svg.append(svgEl('text', { class: 'su-tick', x: l, y: height - 4 }, format(row.date, january ? { month: 'short', year: 'numeric' } : { month: 'short' })));
        labelEnd = l + (january ? 62 : 34);
      }
    });
    const line = rows.map((_, i) => i >= 6 ? `${i === 6 ? 'M' : 'L'}${x(i).toFixed(1)} ${y(mean(i)).toFixed(1)}` : '').join('');
    svg.append(svgEl('path', { class: 'su-line', d: line }));
    plot.replaceChildren(svg);
    place = () => {
      mark.setAttribute('visibility', active < 0 ? 'hidden' : 'visible');
      if (active >= 0) mark.setAttribute('x', x(active) - Math.max(slot, 3) / 2);
    };
    place();
    plot.onpointermove = plot.onpointerdown = event => {
      const index = Math.floor((event.clientX - plot.getBoundingClientRect().left - left) / slot);
      show(Math.max(0, Math.min(last, index)));
    };
  };
  plot.addEventListener('pointerleave', () => show(-1));
  plot.addEventListener('blur', () => show(-1));
  plot.addEventListener('keydown', event => {
    const from = active < 0 ? last + 1 : active;
    const next = { ArrowLeft: from - 1, ArrowRight: from + 1, Home: 0, End: last }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    show(Math.max(0, Math.min(last, next)));
  });
  new ResizeObserver(draw).observe(plot);
})();
