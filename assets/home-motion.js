(() => {
  'use strict';
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const toggle = document.getElementById('motion-toggle');
  const network = document.getElementById('network-background');
  const snake = document.getElementById('gh-snake');
  const snakeGrid = document.getElementById('gh-snake-grid');
  const graph = document.getElementById('gh-graph');
  if (!toggle || !network || !snake || !snakeGrid || !graph) return;
  let paused = false;
  try { paused = localStorage.getItem('home-motion-paused') === '1'; } catch {}
  let headerVisible = true, snakeVisible = false;
  let effect = null, loading = null, loadFailed = false;
  let route = [], body = [], eaten = [], step = 0, count = 0, timer = null;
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
  function resetSnake() {
    for (const cell of [...body, ...eaten]) cell.classList.remove('is-eaten', 'is-head', 'is-body');
    body = []; eaten = []; step = 0; count = 0;
  }
  function advance() {
    if (!route.length) return;
    if (step >= route.length) resetSnake();
    const cell = route[step++];
    if (body.length) body[body.length - 1].classList.replace('is-head', 'is-body');
    if (Number(cell.dataset.l) > 0 && !cell.classList.contains('is-eaten')) {
      cell.classList.add('is-eaten'); eaten.push(cell); count++;
    }
    cell.classList.add('is-head'); body.push(cell);
    if (body.length > Math.min(11, 5 + Math.floor(count / 15))) {
      body.shift().classList.remove('is-body', 'is-head');
    }
  }
  function syncSnake() {
    if (timer !== null && (!active() || !snakeVisible)) {
      clearInterval(timer); timer = null;
    }
    if (timer === null && active() && snakeVisible && route.length) {
      timer = setInterval(advance, 85);
    }
  }
  // Make a separate animation from the already-rendered real contribution cells.
  // The original grid and tooltips are untouched. A serpentine route visits the grid
  // with adjacent moves, and clears colored cells in the copy only.
  function buildSnake() {
    const originals = [...graph.querySelectorAll('.gh-cell')];
    if (!originals.length || route.length) return;
    const coordinates = originals.map(cell => ({
      row: Number(cell.style.gridArea.split('/')[0].trim()) - 2,
      col: Number(cell.style.gridArea.split('/')[1].trim()) - 1,
      level: cell.dataset.l
    })).filter(p => Number.isInteger(p.row) && p.row >= 0 && p.row < 7 && Number.isInteger(p.col) && p.col >= 0);
    if (!coordinates.length) return;
    const width = Math.max(...coordinates.map(p => p.col)) + 1;
    const levels = new Map(coordinates.map(p => [p.col * 7 + p.row, p.level]));
    snakeGrid.style.gridTemplateColumns = 'repeat(' + width + ', minmax(0, 1fr))';
    const frag = document.createDocumentFragment();
    for (let col = 0; col < width; col++) {
      for (let i = 0; i < 7; i++) {
        const row = col % 2 ? 6 - i : i;
        const cell = document.createElement('span');
        cell.className = 'gh-snake-cell';
        cell.dataset.l = levels.get(col * 7 + row) || '0';
        cell.style.gridArea = (row + 1) + ' / ' + (col + 1);
        frag.append(cell);
        route.push(cell);
      }
    }
    snakeGrid.append(frag);
    snake.hidden = false;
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
        else if (entry.target === snake) snakeVisible = entry.isIntersecting;
        else entry.target.classList.toggle('motion-offscreen', !entry.isIntersecting);
      }
      syncNetwork(); syncSnake();
    }, { rootMargin: '0px', threshold: 0 });
    [network.parentElement, snake, ...document.querySelectorAll('#timeline, #github-activity, #tech-stack')].forEach(el => observer.observe(el));
  } else snakeVisible = true;
  function sync() {
    root.classList.toggle('motion-paused', !active());
    toggle.hidden = reduce.matches;
    toggle.textContent = paused ? 'Resume animations' : 'Pause animations';
    if (reduce.matches) resetSnake();
    syncNetwork(); syncSnake();
  }
  toggle.addEventListener('click', () => {
    paused = !paused;
    try { localStorage.setItem('home-motion-paused', paused ? '1' : '0'); } catch {}
    sync();
  });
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
