(() => {
  'use strict';
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const toggle = document.getElementById('motion-toggle');
  const network = document.getElementById('network-background');
  const graph = document.getElementById('gh-graph');
  if (!toggle || !network || !graph) return;
  let paused = false;
  try { paused = localStorage.getItem('home-motion-paused') === '1'; } catch {}
  let headerVisible = true, snakeVisible = false;
  let effect = null, loading = null, loadFailed = false;
  let route = [], body = [], eaten = [], step = 0, count = 0, hold = 0, timer = null;
  let vector = null, outline = null, spine = null, face = null, headCircle = null, eyes = [];
  const active = () => !paused && !reduce.matches && !document.hidden;
  const script = src => new Promise((resolve, reject) => {
    const element = document.createElement('script');
    element.src = src;
    element.onload = resolve; element.onerror = reject;
    document.head.append(element);
  });
  // Vanta.js NET (MIT), by Teng Bao; https://github.com/tengbao/vanta.
  // Pin dependencies. The rest of the page works if these scripts are unavailable.
  async function syncNetwork() {
    if (!active() || !headerVisible) {
      if (effect) { effect.destroy(); effect = null; }
      return;
    }
    if (effect || loading || loadFailed) return;
    try {
      if (!window.VANTA?.NET) {
        loading = (async () => {
          if (!window.THREE) await script('https://cdn.jsdelivr.net/npm/three@0.134.0/build/three.min.js');
          await script('https://cdn.jsdelivr.net/npm/vanta@0.5.24/dist/vanta.net.min.js');
        })();
        await loading;
      }
      if (!active() || !headerVisible) return;
      const dark = root.dataset.theme === 'dark';
      effect = window.VANTA.NET({
        el: network, mouseControls: false, touchControls: false, gyroControls: false,
        minHeight: 80, minWidth: 100, scale: 1.5, scaleMobile: 2,
        color: dark ? 0x91c7ae : 0x44745d,
        backgroundColor: dark ? 0x1b211e : 0xfbFAF7, backgroundAlpha: 0,
        points: 8, maxDistance: 18, spacing: 19, showDots: true
      });
    } catch {
      loadFailed = true;
      network.replaceChildren();
    } finally { loading = null; }
  }
  // A continuous, rounded snake on top of the real grid (not a second grid).
  function makeVector() {
    const svg = name => document.createElementNS('http://www.w3.org/2000/svg', name);
    vector = svg('svg');
    vector.setAttribute('class', 'gh-snake-overlay');
    vector.setAttribute('aria-hidden', 'true');
    outline = svg('polyline'); outline.setAttribute('class', 'snake-outline');
    spine = svg('polyline'); spine.setAttribute('class', 'snake-spine');
    face = svg('g'); headCircle = svg('circle'); headCircle.setAttribute('class', 'snake-face');
    face.append(headCircle);
    for (let i = 0; i < 2; i++) {
      const eye = svg('circle'); eye.setAttribute('class', 'snake-eye');
      eyes.push(eye); face.append(eye);
    }
    vector.append(outline, spine, face);
    graph.append(vector);
    graph.classList.add('snake-vector-ready');
  }
  function drawSnake(cells = body.length ? body : route.slice(0, 5)) {
    if (!cells.length) { if (vector) vector.style.visibility = 'hidden'; return; }
    if (!vector) makeVector();
    const box = graph.getBoundingClientRect();
    if (!box.width || !box.height) return;
    let points = cells.map(cell => {
      const r = cell.getBoundingClientRect();
      return { x: r.left - box.left + r.width / 2, y: r.top - box.top + r.height / 2, w: r.width };
    });
    const tailGap = Math.max(1, points.at(-1).w * 1.75);
    // Do not bridge a missing date at the edge of a partial week.
    let cut = 0;
    for (let i = 1; i < points.length; i++) {
      if (Math.hypot(points[i].x - points[i-1].x, points[i].y - points[i-1].y) > tailGap) cut = i;
    }
    points = points.slice(cut);
    const head = points.at(-1), prev = points.at(-2) || head;
    const width = Math.max(2, head.w * .86);
    const path = points.map(p => p.x + ',' + p.y).join(' ');
    vector.setAttribute('viewBox', '0 0 ' + box.width + ' ' + box.height);
    vector.style.visibility = 'visible';
    outline.setAttribute('points', path); outline.setAttribute('stroke-width', width + Math.max(1, width * .18));
    spine.setAttribute('points', path); spine.setAttribute('stroke-width', width);
    face.setAttribute('transform', 'translate(' + head.x + ' ' + head.y + ') rotate(' + Math.atan2(head.y-prev.y,head.x-prev.x)*180/Math.PI + ')');
    headCircle.setAttribute('r', width * .64);
    headCircle.setAttribute('stroke-width', Math.max(.5, width * .12));
    eyes.forEach((eye, i) => {
      eye.setAttribute('cx', width * .24);
      eye.setAttribute('cy', width * (i === 0 ? -.27 : .27));
      eye.setAttribute('r', Math.max(.65, width * .14));
    });
  }
  function resetSnake() {
    for (const cell of [...body, ...eaten]) cell.classList.remove('snake-head', 'snake-body', 'snake-eaten');
    body = []; eaten = []; step = 0; count = 0; hold = 0;
  }
  function advance() {
    if (!route.length) return;
    if (step >= route.length) {
      if (hold++ < 10) return;
      resetSnake();
    }
    const cell = route[step++];
    if (body.length) body[body.length - 1].classList.replace('snake-head', 'snake-body');
    if (Number(cell.dataset.l) > 0) {
      cell.classList.add('snake-eaten'); eaten.push(cell); count++;
    }
    cell.classList.add('snake-head'); body.push(cell);
    if (body.length > Math.min(11, 5 + Math.floor(count / 15))) {
      body.shift().classList.remove('snake-body', 'snake-head');
    }
    drawSnake();
  }
  function syncSnake() {
    if (timer !== null && (!active() || !snakeVisible)) {
      clearInterval(timer); timer = null;
    }
    if (timer === null && active() && snakeVisible && route.length) {
      advance();
      timer = setInterval(advance, 85);
    }
  }
  // The snake consumes the animated display's colored cells, then restores them.
  // Counts, dates and contribution levels are never rewritten.
  function buildSnake() {
    const originals = [...graph.querySelectorAll('.gh-cell')];
    if (!originals.length || route.length) return;
    const coordinates = originals.map(cell => ({
      row: Number(cell.style.gridArea.split('/')[0].trim()) - 1,
      col: Number(cell.style.gridArea.split('/')[1].trim()) - 1,
      cell
    })).filter(p => Number.isInteger(p.row) && p.row >= 0 && p.row < 7 && Number.isInteger(p.col) && p.col >= 0);
    if (!coordinates.length) return;
    coordinates.sort((a, b) => a.col - b.col || (a.col % 2 ? b.row - a.row : a.row - b.row));
    route = coordinates.map(p => p.cell);
    const firstActive = route.findIndex(cell => Number(cell.dataset.l) > 0);
    if (firstActive > 0) route = route.slice(firstActive);
    drawSnake();
    if (!('IntersectionObserver' in window)) snakeVisible = true;
    syncSnake();
  }
  const graphObserver = new MutationObserver(() => {
    buildSnake();
    if (route.length) graphObserver.disconnect();
  });
  graphObserver.observe(graph, { childList: true });
  buildSnake();
  if (route.length) graphObserver.disconnect();
  document.querySelectorAll('#tech-stack .tech-list img').forEach((img, i) => {
    img.style.setProperty('--stack-delay', (i * 1.6) + 's');
  });
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.target === network.parentElement) headerVisible = entry.isIntersecting;
        else if (entry.target === graph) snakeVisible = entry.isIntersecting;
        else entry.target.classList.toggle('motion-offscreen', !entry.isIntersecting);
      }
      syncNetwork(); syncSnake();
    }, { rootMargin: '0px', threshold: 0 });
    [network.parentElement, graph, ...document.querySelectorAll('#timeline, #github-activity, #tech-stack')].forEach(el => observer.observe(el));
  } else snakeVisible = true;
  function sync() {
    root.classList.toggle('motion-paused', !active());
    toggle.hidden = reduce.matches;
    toggle.textContent = paused ? 'Resume animations' : 'Pause animations';
    if (!active()) { resetSnake(); drawSnake(); }
    syncNetwork(); syncSnake();
  }
  toggle.addEventListener('click', () => {
    paused = !paused;
    try { localStorage.setItem('home-motion-paused', paused ? '1' : '0'); } catch {}
    sync();
  });
  if ('ResizeObserver' in window) new ResizeObserver(() => drawSnake()).observe(graph);
  else window.addEventListener('resize', () => drawSnake(), { passive: true });
  reduce.addEventListener('change', sync);
  document.addEventListener('visibilitychange', sync);
  new MutationObserver(() => {
    if (effect) {
      const dark = root.dataset.theme === 'dark';
      effect.setOptions({
        color: dark ? 0x91c7ae : 0x44745d,
        backgroundColor: dark ? 0x1b211e : 0xfbFAF7
      });
    }
  }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  sync();
})();
