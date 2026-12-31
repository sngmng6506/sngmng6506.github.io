(async () => {
  const root = document.getElementById('st');
  if (!root) return;
  const kinds = { work: 'Work', research: 'Research', education: 'Education', build: 'Project', other: 'Other' };
  const status = document.querySelector('.timeline-status');
  // Fallback for older cached detail-page markup; prefer the current page mark.
  const institutionMarks = {
  "ieee-access": "https://pbs.twimg.com/profile_images/1093219098576801792/AV-6noOI.jpg",
  "sk-hynix-hackathon": "https://d18r0a86za96sg.cloudfront.net/wp-content/uploads/2026/06/16103701/SK-hynix_CI-Corporate-Identity.jpg",
  "samsung-project": "https://upload.wikimedia.org/wikipedia/commons/b/b4/Samsung_wordmark.svg",
  "hyundai-project": "https://upload.wikimedia.org/wikipedia/commons/b/b7/Hyundai_symbol.svg",
  "nsr-project": "https://static.wixstatic.com/media/a52ed6_9e3aa1ea1bab4f70b6f4879c041a57da~mv2.png/v1/fill/w_938%2Ch_511%2Cal_c%2Clg_1%2Cq_90/a52ed6_9e3aa1ea1bab4f70b6f4879c041a57da~mv2.png",
  "nslab": "./assets/nslab-mark.svg",
  "hanwha-momentum": "https://www.hanwhamomentum.com/_resource/momentum/images/company/ci/ci_logo_b.png",
  "hanyang-ms": "https://www.hanyang.ac.kr/documents/20122/350734610/HYU_symbol_basic_th.png/8b1ae965-0eb2-07de-565e-e6ce688e7356?download=true&t=1776057163083",
  "catholic-university-bs": "https://www.catholic.ac.kr/_res/cuk/ko/img/common/menu01/simbol_img01.jpg"
};
  const projectMarkVariants = {"samsung-project":"wordmark","hyundai-project":"wide","nsr-project":"nsr","ieee-access":"academic","sk-hynix-hackathon":"academic"};
  const shortTitles = {
    'catholic-university-bs': 'B.S. Physics',
    'hanyang-ms': 'M.S. AI',
    'hanwha-momentum': 'Hanwha Momentum',
    'defect-detection': 'Defect Detection',
    'llm-chatbot': 'LLM Chatbot',
    'measurement-alignment': 'Vision Measurement',
    'kiit-poster': 'KIIT 2026',
    'nslab': 'NSLab (B.S.)',
    'di-lab': 'DI Lab (M.S.)',
    'hyundai-project': 'Hyundai Motor Project',
    'samsung-project': 'Samsung Project',
    'study-group': 'IT & AI Study Group',
    'sk-hynix-hackathon': 'SK hynix Hackathon'
  };
  const collect = (doc, url) => [...doc.querySelectorAll('[data-timeline]')].map(el => {
    const dateSource = el.dataset.timelineDateFrom;
    const dates = (dateSource ? doc.getElementById(dateSource) : el)?.querySelector('.muted time')?.closest('.muted');
    if (!dates) return null;
    let title = el.dataset.title;
    if (!title) {
      const inner = /^H[1-6]$/.test(el.tagName) ? null : el.querySelector('strong, a');
      const source = (inner || el).cloneNode(true);
      source.querySelectorAll('.muted').forEach(n => n.remove());
      title = source.textContent.replace(/\s+/g, ' ').trim();
    }
    const anchor = el.closest('[id]')?.id;
    const institutionMark = [...doc.querySelectorAll('img[data-timeline-mark-for]')]
      .find(img => img.dataset.timelineMarkFor === anchor);
    const kind = el.dataset.kind || kinds[el.dataset.timeline] || '';
    return {
      id: anchor,
      parentId: el.dataset.timelineParent || null,
      affiliation: el.dataset.timelineAffiliation || null,
      inheritedDates: Boolean(dateSource),
      group: kind === 'Competition' ? 'competition' : el.dataset.timeline,
      kind,
      title,
      shortTitle: shortTitles[anchor] || title,
      institutionMark: institutionMark?.getAttribute('src') || institutionMarks[anchor] || null,
      institutionMarkHanwha: institutionMark?.classList.contains('institution-mark-hanwha') || false,
      projectMarkVariant: projectMarkVariants[anchor] || null,
      href: url + (anchor ? `#${anchor}` : ''),
      dates: document.importNode(dates, true),
    };
  }).filter(Boolean);
  const pages = [...new Set([...document.querySelectorAll('.site-pages a[href^="./"]')]
    .map(a => a.getAttribute('href')).filter(href => /^\.\/[^/]+\.html$/.test(href)))];
  const fetched = await Promise.allSettled(pages.map(async page => {
    const source = new URL(page, document.baseURI);
    const html = await window.PortfolioData.text(source.href, 5000);
    const items = collect(new DOMParser().parseFromString(html, 'text/html'), page);
    if (!items.length) throw Error('Page data unavailable');
    return items;
  }));
  const failures = fetched.filter(x => x.status === 'rejected').length;
  if (failures) {
    if (status) status.textContent = 'Interactive timeline unavailable. The complete activity list is shown below.';
    return;
  }
  const entries = collect(document, '').concat(...fetched.filter(x => x.status === 'fulfilled').map(x => x.value));
  if (!entries.length) return;

  const now = Date.now();
  const begin = v => { const [y, m = 1, d = 1] = v.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  const finish = v => {
    const [y, m, d] = v.split('-').map(Number);
    return d ? Date.UTC(y, m - 1, d + 1) : m ? Date.UTC(y, m, 1) : Date.UTC(y + 1, 0, 1);
  };
  entries.forEach(entry => {
    const times = [...entry.dates.querySelectorAll('time')].map(t => t.getAttribute('datetime'));
    entry.ongoing = /Present/.test(entry.dates.textContent);
    entry.point = !times[1] && !entry.ongoing;
    entry.s = begin(times[0]);
    entry.e = times[1] ? finish(times[1]) : entry.ongoing ? now : finish(times[0]);
    entry.dateLabel = entry.dates.textContent.trim().replace(/^\(|\)$/g, '') + (entry.inheritedDates ? ' (degree period)' : '');
    entry.year = new Date(entry.s).getUTCFullYear();
  });
  const firstYear = new Date(Math.min(...entries.map(e => e.s))).getUTCFullYear();
  const lastYear = new Date(Math.max(...entries.map(e => Math.max(e.s, e.e - 1)))).getUTCFullYear();
  // Compress the sparse early years before the first non-education activity.
  // Within either segment, every year retains the same width.
  const otherStarts = entries.filter(e => e.group !== 'education').map(e => e.s);
  const firstActiveYear = otherStarts.length
    ? new Date(Math.min(...otherStarts)).getUTCFullYear() : firstYear;
  const splitYear = firstActiveYear - firstYear >= 3 ? firstActiveYear : firstYear;
  const compressedYears = splitYear - firstYear;
  const earlyWeight = 0.2;
  const weightedYears = compressedYears * earlyWeight + lastYear - splitYear + 1;
  function position(timestamp) {
    const year = new Date(timestamp).getUTCFullYear();
    const start = Date.UTC(year, 0, 1);
    const fraction = (timestamp - start) / (Date.UTC(year + 1, 0, 1) - start);
    const offset = year - firstYear + fraction;
    const weighted = offset <= compressedYears ? offset * earlyWeight
      : compressedYears * earlyWeight + offset - compressedYears;
    return 100 * weighted / weightedYears;
  }
  function append(parent, tag, className, label) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (label) element.textContent = label;
    parent.append(element);
    return element;
  }
  function addGroup(parent, label) {
    const group = append(parent, 'div', 'st-group');
    append(group, 'h3', '', label);
    return group;
  }
  function addRow(group, entry) {
    const row = append(group, 'div', 'st-row');
    const label = append(row, 'span', 'st-label');
    const markSlot = append(label, 'span', 'st-mark-slot');
    markSlot.setAttribute('aria-hidden', 'true');
    const title = append(label, 'span', 'st-label-text');
    const name = append(title, entry.href ? 'a' : 'span', 'st-name');
    if (entry.href) name.setAttribute('href', entry.href);
    append(name, 'span', 'st-full', entry.title);
    append(name, 'span', 'st-short', entry.shortTitle);
    if (entry.affiliation) append(title, 'span', 'st-affiliation', entry.affiliation);
    append(title, 'span', 'st-date-accessible', ', ' + entry.dateLabel);
    if (entry.institutionMark) {
      const mark = document.createElement('img');
      mark.className = 'st-institution-mark' + (entry.institutionMarkHanwha ? ' st-institution-mark-hanwha' : '');
      if (entry.projectMarkVariant) mark.classList.add('project-mark', 'project-mark-' + entry.projectMarkVariant);
      mark.alt = '';
      mark.width = 14;
      mark.height = 14;
      mark.decoding = 'async';
      mark.referrerPolicy = 'no-referrer';
      mark.addEventListener('error', () => mark.remove(), { once: true });
      mark.src = entry.institutionMark;
      markSlot.append(mark);
    }
    return row;
  }
  entries.sort((a, b) => a.s - b.s || a.title.localeCompare(b.title));
  const desktop = root.querySelector('.st-desktop');
  root.dataset.compressed = String(compressedYears > 0);
  if (compressedYears) {
    root.style.setProperty('--compressed-end', position(Date.UTC(splitYear, 0, 1)) + '%');
    root.querySelector('.st-years').setAttribute('aria-label', firstYear + '–' + (splitYear - 1) + ' compressed; ' + splitYear + '–' + lastYear + ' uniform scale');
  }
  const years = root.querySelector('.st-years');
  const grid = [];
  const stride = Math.max(1, Math.ceil((lastYear - splitYear + 1) / 5));
  for (let year = splitYear; year <= lastYear; year++) {
    const x = position(Date.UTC(year, 0, 1));
    if (!(compressedYears && year === splitYear)) {
      grid.push('linear-gradient(to right, transparent ' + x + '%, var(--rule) ' + x + '% calc(' + x + '% + 1px), transparent calc(' + x + '% + 1px))');
    }
  }
  root.style.setProperty('--year-grid', grid.length ? grid.join(',') : 'none');
  const ticks = new Set([firstYear, splitYear]);
  for (let year = splitYear; year <= lastYear; year += stride) {
    if (lastYear - year >= stride || year === splitYear) ticks.add(year);
  }
  ticks.add(lastYear);
  for (const year of [...ticks].sort((a, b) => a - b)) {
    const compressedStart = compressedYears && year === firstYear;
    const label = append(years, 'span', 'st-year', compressedStart ? `${firstYear}–${String(splitYear - 1).slice(-2)}` : String(year));
    label.dataset.short = compressedStart ? `’${String(firstYear).slice(-2)}–${String(splitYear - 1).slice(-2)}` : '’' + String(year).slice(-2);
    label.style.left = position(Date.UTC(year, 0, 1)) + '%';
  }
  let motionObserver;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduceMotion && 'IntersectionObserver' in window) {
    motionObserver = new IntersectionObserver(changes => {
      for (const change of changes) {
        if (!change.isIntersecting) continue;
        change.target.classList.remove('motion-pending');
        change.target.classList.add('is-revealed');
        motionObserver.unobserve(change.target);
      }
    }, { threshold: 0.15 });
  }
  // A single, noninteractive tooltip avoids native link/status popups and layout shifts.
  const hoverCard = append(document.body, 'div', 'st-hover-card');
  hoverCard.hidden = true;
  hoverCard.setAttribute('aria-hidden', 'true'); // Dates already exist in each accessible row.
  const hoverTitle = append(hoverCard, 'span', 'st-hover-title');
  const hoverDate = append(hoverCard, 'span', 'st-hover-date');
  const hoverMedia = window.matchMedia('(hover: hover) and (pointer: fine)');
  let hoveredRow = null;
  function clearHover() {
    if (hoveredRow) hoveredRow.classList.remove('st-highlighted');
    hoveredRow = null;
    root.classList.remove('st-inspecting');
    hoverCard.hidden = true;
  }
  function showHover(row, entry, plot, event) {
    if (!hoverMedia.matches || event.pointerType !== 'mouse') return;
    clearHover();
    hoveredRow = row;
    row.classList.add('st-highlighted');
    root.classList.add('st-inspecting');
    hoverTitle.textContent = entry.title;
    hoverDate.textContent = entry.dateLabel;
    hoverCard.style.setProperty('--hover-accent', getComputedStyle(row).getPropertyValue('--k').trim() || 'var(--link)');
    hoverCard.hidden = false;
    const bounds = plot.getBoundingClientRect();
    const card = hoverCard.getBoundingClientRect();
    const margin = 12;
    const left = Math.max(margin, Math.min(event.clientX - card.width / 2, window.innerWidth - card.width - margin));
    const above = bounds.top - card.height - 10;
    const top = above >= margin ? above : Math.min(bounds.bottom + 10, window.innerHeight - card.height - margin);
    hoverCard.style.left = left + 'px';
    hoverCard.style.top = Math.max(margin, top) + 'px';
  }
  window.addEventListener('scroll', clearHover, { passive: true });
  window.addEventListener('resize', clearHover, { passive: true });
  window.addEventListener('blur', clearHover);
  // Cross-category affiliation tree. Cycles and missing parents are safely detached.
  function buildHierarchy(items) {
    const byId = new Map(items.filter(entry => entry.id).map(entry => [entry.id, entry]));
    const parentOf = new Map();
    for (const entry of items) {
      const parent = byId.get(entry.parentId);
      if (!parent || parent === entry) continue;
      const seen = new Set([entry]);
      let cursor = parent;
      while (cursor && !seen.has(cursor)) {
        seen.add(cursor);
        cursor = byId.get(cursor.parentId);
      }
      if (cursor) continue;
      parentOf.set(entry, parent);
    }
    const children = new Map();
    for (const [entry, parent] of parentOf) {
      if (!children.has(parent)) children.set(parent, []);
      children.get(parent).push(entry);
    }
    return { roots: items.filter(entry => !parentOf.has(entry)), children };
  }
  function flattenTree(entry, children, depth = 0, parent = null, continuations = [], lastChild = true) {
    const nested = children.get(entry) || [];
    return [
      { entry, depth, parent, lastChild, continuations, hasChildren: nested.length > 0 },
      ...nested.flatMap((child, index) => flattenTree(child, children, depth + 1, entry,
        depth ? [...continuations, !lastChild] : [], index === nested.length - 1))
    ];
  }
  const { roots, children } = buildHierarchy(entries);
  const groups = { work: 'Work', education: 'Education & Research', research: 'Other Research', build: 'Projects', competition: 'Competitions', other: 'Certifications & Community' };
  for (const [key, label] of Object.entries(groups)) {
    const items = roots.filter(entry => entry.group === key);
    if (!items.length) continue;
    const group = addGroup(desktop, label);
    group.dataset.group = key;
    const ordered = items.flatMap(entry => flattenTree(entry, children));
    for (const [index, item] of ordered.entries()) {
      const { entry, depth, parent, lastChild, continuations, hasChildren } = item;
      const row = addRow(group, entry);
      row.dataset.group = entry.group;
      row.style.setProperty('--st-depth', String(depth));
      if (hasChildren) row.classList.add('st-parent');
      if (depth || hasChildren) {
        const tree = append(row, 'span', 'st-tree-lines');
        tree.setAttribute('aria-hidden', 'true');
        if (hasChildren) append(tree, 'span', 'st-tree-down');
        if (depth) {
          row.classList.add('st-child');
          if (lastChild) row.classList.add('st-child-last');
          const labelText = row.querySelector('.st-label-text');
          continuations.forEach((continued, index) => {
            if (continued) {
              const line = append(tree, 'span', 'st-tree-continuation');
              line.style.setProperty('--st-level', String(index));
            }
          });
          append(labelText, 'span', 'st-date-accessible', ', affiliated with ' + parent.title + (parent.affiliation ? ' (' + parent.affiliation + ')' : ''));
        }
      }
      const start = position(entry.s);
      const delay = Math.round(start * 5) + Math.min(index, 5) * 45;
      row.style.setProperty('--reveal-delay', delay + 'ms');
      if (entry.ongoing) row.classList.add('st-ongoing');
      const plot = append(row, 'span', 'st-plot');
      plot.setAttribute('aria-hidden', 'true');
      const mark = append(plot, 'span', entry.point ? 'st-mark st-point' : 'st-mark');
      mark.style.left = 'min(' + start + '%, calc(100% - ' + (entry.point ? 8 : 3) + 'px))';
      if (!entry.point) {
        mark.style.width = Math.max(0, position(entry.e) - start) + '%';
        append(mark, 'span', 'st-glint');
      }
      if (entry.point || entry.ongoing) append(mark, 'span', 'st-halo');
      row.addEventListener('pointerenter', event => showHover(row, entry, plot, event));
      row.addEventListener('pointerleave', () => { if (hoveredRow === row) clearHover(); });
      row.addEventListener('pointercancel', clearHover);
      if (motionObserver) {
        row.classList.add('motion-pending');
        motionObserver.observe(row);
      } else if (!reduceMotion) row.classList.add('is-revealed');
    }
  }
  root.classList.add('st-ready');

  // Anchor elbows to the actual first-line logo slot, not the middle of a
  // potentially wrapped row. Measure all rows before updating CSS variables.
  const treeRows = [...root.querySelectorAll('.st-parent, .st-child')];
  let treeFrame = 0;
  function alignTree() {
    treeFrame = 0;
    // Each vertical line is drawn in pieces by several rows. Snap one x per depth
    // to the device pixel grid so rounding cannot shift a piece sideways by 1px.
    const ratio = window.devicePixelRatio || 1;
    const axes = [];
    const measures = treeRows.map(row => {
      const bounds = row.getBoundingClientRect();
      const slot = row.querySelector('.st-mark-slot').getBoundingClientRect();
      const title = row.querySelector('.st-label-text').getBoundingClientRect();
      const image = row.querySelector('.st-institution-mark')?.getBoundingClientRect();
      const depth = Number(row.style.getPropertyValue('--st-depth'));
      axes[depth] ??= Math.round((slot.left + slot.width / 2) * ratio) / ratio - bounds.left;
      const x = axes[depth];
      const y = slot.top + slot.height / 2 - bounds.top;
      const trunk = depth ? axes[depth - 1] : x;
      const target = (image?.width ? image.left : title.left) - bounds.left - 3;
      return { row, x, y, trunk, stem: image?.height ? image.bottom - bounds.top + 2 : y,
        width: Math.max(1, target - trunk) };
    });
    for (const { row, x, y, trunk, stem, width } of measures) {
      row.style.setProperty('--st-node-x', x + 'px');
      row.style.setProperty('--st-trunk-x', trunk + 'px');
      row.querySelectorAll('.st-tree-continuation').forEach(line => {
        line.style.insetInlineStart = axes[Number(line.style.getPropertyValue('--st-level'))] + 'px';
      });
      row.style.setProperty('--st-node-y', y + 'px');
      row.style.setProperty('--st-stem-start', stem + 'px');
      row.style.setProperty('--st-elbow-width', width + 'px');
    }
  }
  function scheduleTreeAlignment() {
    if (!treeFrame) treeFrame = requestAnimationFrame(alignTree);
  }
  alignTree();
  if ('ResizeObserver' in window) {
    const treeObserver = new ResizeObserver(scheduleTreeAlignment);
    treeObserver.observe(root);
    treeRows.forEach(row => {
      treeObserver.observe(row);
      treeObserver.observe(row.querySelector('.st-label'));
    });
  }
  window.addEventListener('resize', scheduleTreeAlignment, { passive: true });
  root.addEventListener('load', scheduleTreeAlignment, true);
  root.addEventListener('error', scheduleTreeAlignment, true);
  document.fonts?.ready?.then(scheduleTreeAlignment);
})();
