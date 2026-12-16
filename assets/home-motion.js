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
  }
  function syncSnake() {
    if (timer !== null && (!active() || !snakeVisible)) {
      clearInterval(timer); timer = null;
    }
    if (timer === null && active() && snakeVisible && route.length) {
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
    if (!active()) resetSnake();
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
