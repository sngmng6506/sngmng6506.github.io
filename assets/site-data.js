/* Shared, bounded data access for the static portfolio. */
(() => {
  const request = async (url, format, timeout = 5000) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const response = await fetch(url, { cache: 'no-cache', signal: controller.signal });
      if (!response.ok) throw Error('Unavailable');
      return await response[format]();
    } finally { clearTimeout(timer); }
  };
  const json = async (url, validate, timeout) => {
    const value = await request(url, 'json', timeout);
    if (!validate(value)) throw Error('Invalid snapshot');
    return value;
  };
  const cached = (key, validate) => {
    try {
      const value = JSON.parse(localStorage.getItem(key));
      return validate(value) ? value : null;
    } catch { return null; }
  };
  const save = (key, value) => {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
  };
  const candidates = async (sources, validate, key) => {
    const results = await Promise.all(sources.map(async source => {
      try { return { ...source, data: await json(source.url, validate) }; }
      catch { return null; }
    }));
    const cache = cached(key, validate);
    return results.filter(Boolean).concat(cache ? [{ source: 'cache', data: cache }] : []);
  };
  window.PortfolioData = { json, text: (url, timeout) => request(url, 'text', timeout), cached, save, candidates };
})();
