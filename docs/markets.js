// Markets view: indexes, commodities and big companies with the headlines behind their moves, plus a
// globe where each country is tinted by how its own stock market did.
const UP = '#17a98c', DOWN = '#ff5a5f';
const STARS_KEY = 'wp.stocks', SORT_KEY = 'wp.stocksort';
const FIRST = 10;
const SORTS = { move: 'Biggest moves', size: 'Largest', name: 'A–Z' };
// Live charts open on Yahoo Finance. Its symbols mostly follow CNBC's (.SPX-style indexes become ^SPX,
// BRK.B becomes BRK-B); these are the ones that don't.
const YAHOO = {
  '.SPX': '^GSPC', US10Y: '^TNX', '@LCO.1': 'BZ=F', '@GC.1': 'GC=F', 'BTC.CM=': 'BTC-USD', 'EUR=': 'EURUSD=X',
  '.SSEC': '000001.SS', '.SETI': '^SET.BK', '.PSI': 'PSEI.PS', '.VNI': '^VNINDEX.VN', '.FTMIB': 'FTSEMIB.MI',
  '.OMXS30': '^OMX', '.XU100': 'XU100.IS', '.TA125': '^TA125.TA', '.EGX30': '^CASE30',
};
const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

export function createMarkets({ esc, place, flag, timeLabel, dayLabel, etDay, redraw, ICON }) {
  let data = null, open = null, all = false;
  let stars = [read(STARS_KEY) || []].flat().filter((s) => typeof s === 'string');
  let sort = SORTS[read(SORT_KEY)] ? read(SORT_KEY) : 'move';
  let byPlace = new Map();

  function setData(d) {
    if (!d?.us?.length) return;
    data = d;
    byPlace = new Map([...d.world.map((x) => [x.k, [x]]), ['c:USA', d.us.slice(0, 3)]]);
  }

  // ---------- Numbers ----------
  const q = (s) => data.q[s];
  const dir = (n) => (n > 0 ? 'up' : n < 0 ? 'down' : 'flat');
  const arrow = (n) => (n > 0 ? '▲' : n < 0 ? '▼' : '–');
  const fmt = (n) => n.toLocaleString('en-US', n >= 10000 ? { maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const spoken = (n) => (n ? `${n > 0 ? 'up' : 'down'} ${Math.abs(n).toFixed(2)} percent` : 'unchanged');
  const pct = (n) => `<span class="mk-pct ${dir(n)}"><span aria-hidden="true">${arrow(n)} ${Math.abs(n).toFixed(2)}%</span><span class="sr-only">${spoken(n)}</span></span>`;
  function price(x) {
    const v = q(x.s);
    if (x.f === 'yield') return `${v.p.toFixed(2)}%`;
    return `${x.f === '$' ? '$' : ''}${fmt(v.p)}`;
  }
  // A yield is already a percentage, so its move is quoted in points, not as a percentage of itself.
  const move = (x) => (x.f === 'yield' ? `<span class="mk-pct ${dir(q(x.s).c)}">${arrow(q(x.s).c)} ${Math.abs(q(x.s).c).toFixed(2)} pts</span>` : pct(q(x.s).pc));

  // The month's daily closes, plus the current price when it is from a later day.
  function series(s) {
    const pts = (data.h[s] || []).map((v, i) => [data.dates[i], v]).filter(([d, v]) => d && v);
    const v = q(s);
    const day = v.ts && etDay(v.ts);
    if (day && pts.length && day > pts.at(-1)[0]) pts.push([day, v.p]);
    else if (day && pts.length && day === pts.at(-1)[0]) pts[pts.length - 1] = [day, v.p];
    return pts;
  }
  function path(pts, w, h, pad) {
    const vs = pts.map(([, v]) => v), lo = Math.min(...vs), span = Math.max(...vs) - lo || 1;
    return pts.map(([, v], i) => [(i / (pts.length - 1)) * w, h - pad - ((v - lo) / span) * (h - 2 * pad)]);
  }
  const line = (xy) => xy.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  function spark(s) {
    const pts = series(s);
    if (pts.length < 3) return '<span class="mk-spark"></span>';
    return `<svg class="mk-spark" viewBox="0 0 64 22" preserveAspectRatio="none" aria-hidden="true"><polyline points="${line(path(pts, 64, 22, 2))}"/></svg>`;
  }
  const short = (d) => dayLabel(d, { month: 'short', day: 'numeric' });
  function chart(x) {
    const pts = series(x.s);
    if (pts.length < 3) return '';
    const vs = pts.map(([, v]) => v), lo = Math.min(...vs), hi = Math.max(...vs);
    const ch = (pts.at(-1)[1] / pts[0][1] - 1) * 100;
    return `<div class="mk-chart" data-sym="${esc(x.s)}">
      <div class="mk-read"><span>Past month</span> ${pct(ch)}</div>
      <div class="mk-plot"><svg viewBox="0 0 320 96" preserveAspectRatio="none" role="img" aria-label="${esc(x.n)}, ${short(pts[0][0])} to ${short(pts.at(-1)[0])}: ${spoken(ch)}. Low $${fmt(lo)}, high $${fmt(hi)}."><polyline points="${line(path(pts, 320, 96, 6))}"/></svg><i class="mk-cross" hidden></i></div>
      <div class="mk-axis"><span>${short(pts[0][0])}</span><span>Low $${fmt(lo)} · High $${fmt(hi)}</span><span>${short(pts.at(-1)[0])}</span></div>
    </div>`;
  }
  function hover(e) {
    const plot = e.target.closest?.('.mk-plot');
    if (!plot) return;
    const box = plot.closest('.mk-chart'), x = data.stocks.find((y) => y.s === box.dataset.sym);
    const r = plot.getBoundingClientRect(), pts = series(x.s), cross = plot.querySelector('.mk-cross');
    if (e.type === 'pointerout') {
      if (plot.contains(e.relatedTarget)) return;
      cross.hidden = true;
      box.querySelector('.mk-read').innerHTML = `<span>Past month</span> ${pct((pts.at(-1)[1] / pts[0][1] - 1) * 100)}`;
      return;
    }
    const i = Math.max(0, Math.min(pts.length - 1, Math.round(((e.clientX - r.left) / r.width) * (pts.length - 1))));
    const [px, py] = path(pts, r.width, r.height, 6 * (r.height / 96))[i];
    cross.hidden = false;
    cross.style.left = `${px}px`;
    cross.style.setProperty('--y', `${py}px`);
    box.querySelector('.mk-read').innerHTML = `<span>${short(pts[i][0])}</span> <b>$${fmt(pts[i][1])}</b>`;
  }

  // ---------- Pieces ----------
  const live = (x) => `href="https://finance.yahoo.com/quote/${encodeURIComponent(YAHOO[x.s] || x.s.replace(/^\./, '^').replace('.', '-'))}/" target="_blank" rel="noopener" title="Live chart on Yahoo Finance"`;
  const tile = (x, withSpark) => `<a class="mk-tile" ${live(x)}><small>${esc(x.n)} <span aria-hidden="true">↗</span></small><b>${price(x)}</b>${move(x)}${withSpark ? spark(x.s) : ''}<span class="sr-only">Live chart on Yahoo Finance</span></a>`;
  const ago = (ts) => { const h = Math.round((Date.now() - ts) / 36e5); return h < 1 ? 'Just now' : h < 24 ? `${h}h ago` : `${Math.round(h / 24)}d ago`; };
  const headline = (n) => `<a class="mk-hl" href="${esc(n.u)}" target="_blank" rel="noopener">${esc(n.t)}<small>${esc(n.n)} · ${ago(n.ts)}</small></a>`;
  function stockRow(x, lead) {
    const v = q(x.s), news = data.news[x.s] || [], on = open === x.s, starred = stars.includes(x.s);
    return `<div class="mk-stock ${on ? 'on' : ''}">
      <div class="mk-row">
        <button class="mk-star ${starred ? 'on' : ''}" data-mk="star:${esc(x.s)}" aria-pressed="${starred}" aria-label="Follow ${esc(x.n)}" title="${starred ? 'Stop following' : 'Follow: keep at the top'}">${starred ? '★' : '☆'}</button>
        <button class="mk-main" data-mk="stock:${esc(x.s)}" aria-expanded="${on}"><span class="mk-name"><b>${esc(x.n)}</b><small>${esc(x.s)}</small></span>${spark(x.s)}<span class="mk-num"><b>$${fmt(v.p)}</b>${pct(v.pc)}</span></button>
      </div>
      ${on ? `<div class="mk-detail">${chart(x)}<a class="mk-live" ${live(x)}>Live chart on Yahoo Finance ↗</a>${news.length ? news.map(headline).join('') : '<div class="mk-none">No headlines from trusted outlets this week.</div>'}</div>` : lead && news[0] ? headline(news[0]) : ''}
    </div>`;
  }
  const sorted = (list) => [...list].sort((a, b) => (sort === 'size' ? (q(b.s).cap || 0) - (q(a.s).cap || 0) : sort === 'name' ? a.n.localeCompare(b.n) : Math.abs(q(b.s).pc) - Math.abs(q(a.s).pc)));

  // stories: ready-made HTML for the site's own business stories.
  function panel(stories) {
    if (!data) return `<div class="p-head"><div class="p-top"><span></span><button class="close" data-action="overview" aria-label="Close">${ICON.close}</button></div><h2>Markets</h2></div><div class="empty">Market data couldn’t be loaded just now.</div>`;
    const mine = data.stocks.filter((x) => stars.includes(x.s));
    const rest = sorted(data.stocks.filter((x) => !stars.includes(x.s)));
    const shown = all ? rest : rest.slice(0, FIRST);
    const world = [...data.world].filter((x) => place(x.k)).sort((a, b) => q(b.s).pc - q(a.s).pc);
    return `<div class="p-head">
        <div class="p-top"><button class="back" data-action="overview">← Overview</button><button class="close" data-action="overview" aria-label="Close">${ICON.close}</button></div>
        <h2>Markets</h2>
        <div class="sub">S&P 500 as of <b>${timeLabel(q(data.us[0].s).ts)}</b>. Changes are since each market’s previous close.</div>
      </div>
      <div class="mk-tiles">${data.us.map((x) => tile(x, true)).join('')}</div>
      <div class="mk-tiles three">${data.assets.map((x) => tile(x)).join('')}</div>
      ${data.head.length ? `<h3>Moving markets</h3>${data.head.slice(0, 6).map(headline).join('')}` : ''}
      ${mine.length ? `<h3>Your stocks</h3>${mine.map((x) => stockRow(x, true)).join('')}` : ''}
      <h3>Companies</h3>
      <div class="league-tabs mk-sorts" role="group" aria-label="Sort companies">${Object.entries(SORTS).map(([k, l]) => `<button data-mk="sort:${k}" aria-pressed="${k === sort}" class="${k === sort ? 'on' : ''}">${l}</button>`).join('')}</div>
      ${shown.map((x, i) => stockRow(x, sort === 'move' && i < 5)).join('')}
      ${rest.length > FIRST ? `<button class="mk-more" data-mk="all">${all ? 'Show fewer' : `Show all ${rest.length} companies`}</button>` : ''}
      <h3>Around the world</h3>
      <div class="mk-key"><span><i style="background:${DOWN}"></i>Down</span><span><i style="background:${UP}"></i>Up</span><span>Stronger color on the globe means a bigger move</span></div>
      ${world.map((x) => `<div class="mk-row mk-line-row"><button class="mk-world" data-place="${x.k}"><span class="mk-name"><b>${flag(x.k)} ${esc(place(x.k).n)}</b><small>${esc(x.n)}</small></span><span class="mk-num"><b>${price(x)}</b>${pct(q(x.s).pc)}</span></button><a class="mk-out" ${live(x)} aria-label="${esc(x.n)} live chart on Yahoo Finance">↗</a></div>`).join('')}
      <h3>Business stories</h3>${stories}
      <div class="foot">Prices from CNBC, saved several times a day rather than live; ↗ opens the live chart on Yahoo Finance. Headlines from Reuters, Bloomberg, WSJ, CNBC, AP, the Financial Times and other trusted newsrooms, updated ${timeLabel(Date.parse(data.at))}. For information only, not investment advice.</div>`;
  }

  // Overview teaser: three indexes and the day's biggest company move.
  function strip() {
    if (!data) return '';
    const big = [...data.stocks].sort((a, b) => Math.abs(q(b.s).pc) - Math.abs(q(a.s).pc))[0];
    const why = data.news[big.s]?.[0];
    return `<h3>Markets</h3><button class="mk-strip" data-mk="open">
      <span class="mk-tiles three">${data.us.slice(0, 3).map((x) => `<span class="mk-tile"><small>${esc(x.n)}</small><b>${price(x)}</b>${move(x)}</span>`).join('')}</span>
      <span class="mk-big"><b>${esc(big.n)}</b> ${pct(q(big.s).pc)}${why ? `<small>${esc(why.t)}</small>` : ''}</span></button>`;
  }
  // One line under a country's name with its own index.
  function placeLine(k) {
    const list = data && byPlace.get(k);
    return list ? `<button class="mk-line" data-mk="open" title="Open Markets">${list.map((x) => `<span>${esc(x.n)} ${pct(q(x.s).pc)}</span>`).join('')}</button>` : '';
  }
  const railPct = () => (data ? pct(q('.SPX')?.pc ?? 0) : '');

  // ---------- Globe ----------
  const indexFor = (f) => data && byPlace.get(f.isState ? 'c:USA' : f.key)?.[0];
  function cap(f, hover) {
    const x = indexFor(f);
    if (!x) return hover ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.015)';
    const n = q(x.s).pc;
    const rgb = !n ? '195,206,222' : n > 0 ? '23,169,140' : '255,90,95';
    return `rgba(${rgb},${(0.22 + 0.45 * Math.min(1, Math.abs(n) / 2) + (hover ? 0.12 : 0)).toFixed(3)})`;
  }
  function label(f) {
    const x = indexFor(f), k = f.isState ? 'c:USA' : f.key, p = place(k);
    if (!p) return '';
    return `<div class="tt"><b>${flag(k)} ${esc(k === 'c:USA' ? 'United States' : p.n)}</b><span>${x ? `${esc(x.n)} ${price(x)} · ${pct(q(x.s).pc)}` : 'No index tracked here'}</span></div>`;
  }

  // ---------- Input ----------
  function handle(cmd) {
    const [k, v] = [cmd.split(':')[0], cmd.slice(cmd.indexOf(':') + 1)];
    if (k === 'stock') open = open === v ? null : v;
    else if (k === 'star') { stars = stars.includes(v) ? stars.filter((s) => s !== v) : [...stars, v]; write(STARS_KEY, stars); }
    else if (k === 'sort') { sort = v; write(SORT_KEY, v); }
    else if (k === 'all') all = !all;
    redraw();
  }
  return { setData, ready: () => !!data, panel, strip, placeLine, railPct, cap, label, handle, hover };
}
