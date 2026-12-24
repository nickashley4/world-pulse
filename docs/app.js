import Globe from 'globe.gl';
import { feature, mesh } from 'topojson-client';
import { createSpace } from './space.js?v=a8a786d4bb';
import { createMarkets } from './markets.js?v=a8a786d4bb';
import { createEarth } from './earth.js?v=a8a786d4bb';

// Phones and small tablets get 2048px textures: the 4096px ones need ~130 MB of GPU memory,
// enough for mobile Safari to kill the tab. The screen size doesn't change on rotation.
const SMALL = Math.min(screen.width, screen.height) < 768;

const CATS = {
  conflict: { label: 'Conflict', color: '#ff4d5e' },
  politics: { label: 'Politics', color: '#6f8cff' },
  disaster: { label: 'Disasters', color: '#ff9a3d' },
  space: { label: 'Space', color: '#c77dff' },
  science: { label: 'Science', color: '#39d0ff' },
  sports: { label: 'Sports', color: '#3ddc84' },
  business: { label: 'Business', color: '#ffd166' },
  crime: { label: 'Crime', color: '#2ec4b6' },
  culture: { label: 'Culture', color: '#ff6fb5' },
  general: { label: 'World', color: '#c3cede' },
};
const LAYERS = {
  night: { label: 'Day / night', color: '#7a8cff' },
  clouds: { label: 'Clouds', color: '#dfe8f5', tip: 'A drifting cloud layer, for looks: not live weather' },
  glow: { label: 'Hotspot rings', color: '#ff4d5e', tip: 'Pulsing rings where conflict or disaster coverage is heaviest' },
  arcs: { label: 'Story arcs', color: '#5aa9ff', tip: 'Arcs join places covered by the same story (L)' },
  quakes: { label: 'Earthquakes', color: '#ffc850', tip: 'USGS earthquakes of magnitude 4.5 and up' },
  events: { label: 'Fires · storms · volcanoes', color: '#ff7a2f', tip: 'Active natural events from NASA EONET' },
  upcoming: { label: 'Coming up', color: '#ffd27a', tip: 'Flags for elections, finals, eclipses and meteor showers in the next 30 days' },
};
// Scheduled events from data/upcoming.json. Eclipse icons depend on which body goes dark.
const UPCOMING = {
  election: { label: 'Election', icon: '🗳️', color: '#6f8cff' },
  sports: { label: 'Sports', icon: '🏆', color: '#3ddc84' },
  eclipse: { label: 'Eclipse', icon: '🌘', color: '#ffd27a' },
  meteor: { label: 'Meteor shower', icon: '☄️', color: '#c77dff' },
};
const upIcon = (e) => (e.k === 'eclipse' && /lunar/.test(e.t) ? '🌕' : UPCOMING[e.k]?.icon || '📅');
const SPACE_LAYERS = {
  iss: { label: 'ISS live orbit', color: '#e6d2ff' },
  launches: { label: 'Launches', color: '#c77dff' },
  aurora: { label: 'Aurora forecast', color: '#50ffaa', tip: 'NOAA’s 30-minute aurora forecast' },
  night: { label: 'Day / night', color: '#7a8cff' },
  ...(SMALL ? {} : { clouds: LAYERS.clouds }),
};
// Settings are remembered per browser (no account/login — see Settings panel).
const PREFS_KEY = 'wp.prefs';
function loadPrefs() {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS_KEY));
    return p && typeof p === 'object' ? p : null;
  } catch { return null; }
}
function savePrefs(p) { try { localStorage.setItem(PREFS_KEY, JSON.stringify(p)); } catch {} }
// Pinned places live under their own key so "Reset to defaults" doesn't throw them away.
const PINS_KEY = 'wp.pins';
function loadPins() {
  try {
    const p = JSON.parse(localStorage.getItem(PINS_KEY));
    return Array.isArray(p) ? p.filter((k) => typeof k === 'string') : [];
  } catch { return []; }
}
const IMG = 'https://cdn.jsdelivr.net/npm/three-globe@2.45.0/example/img/';
const TEX = SMALL
  ? { day: 'img/earth-day-2k.jpg', night: 'img/earth-night-2k.jpg' }
  : { day: `${IMG}earth-blue-marble.jpg`, night: `${IMG}earth-night.jpg`, clouds: 'img/clouds-2k.jpg' };
Object.assign(TEX, { height: `${IMG}earth-topology.png`, water: `${IMG}earth-water.png` });
const WORLD_TOPO = 'https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-110m.json';
const US_TOPO = 'https://cdn.jsdelivr.net/npm/us-atlas@3.0.1/states-10m.json';
const EONET = 'https://eonet.gsfc.nasa.gov/api/v3/events?days=8&status=all&category=wildfires,severeStorms,volcanoes';
const USGS = 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson';

const $ = (s, el = document) => el.querySelector(s);
// Drawn icons for the interface chrome, so they match across platforms (emoji stay for flags and content).
const ICON = {
  close: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>',
  link: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/></svg>',
  chev: '<svg class="ic chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>',
};
// One polite status line for screen readers. The panel itself isn't a live region: it re-renders
// whole, and Space mode retimes countdowns every second.
let lastAnnounce = '';
function announce(msg) {
  if (!msg || msg === lastAnnounce) return;
  lastAnnounce = msg;
  const el = $('#sr-status');
  el.textContent = '';
  setTimeout(() => { el.textContent = msg; }, 60);
}
// While a dialog is open, everything else is inert: no tabbing out, no reading the page behind it.
function inertOthers(modal, on) {
  for (const el of document.body.children) if (el !== modal && el.tagName !== 'SCRIPT') el.inert = on;
}
const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
const etDay = (ms) => dayFmt.format(new Date(ms));
const getJSON = (u, opts) => fetch(u, opts).then((r) => { if (!r.ok) throw new Error(`${r.status} ${u}`); return r.json(); });
const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(',');

const savedPrefs = loadPrefs();
// Categories that didn't exist when the prefs were saved start switched on.
const PREFS_VERSION = 2;
const NEW_CATS = { 2: ['crime'] };
function savedCats() {
  const cats = savedPrefs?.cats?.filter((c) => CATS[c]);
  if (!cats?.length) return Object.keys(CATS);
  for (let v = (savedPrefs.v || 1) + 1; v <= PREFS_VERSION; v++) cats.push(...(NEW_CATS[v] || []));
  return cats;
}
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
// Phones are tall and narrow; pull the camera back so the whole globe fits the width.
const narrow = () => innerWidth < 640;
// The part of the window the rail and panel leave open, left to right.
function openSpace() {
  const rail = $('.rail').getBoundingClientRect(), panel = $('#panel').getBoundingClientRect();
  return [rail.width ? rail.right : 0, panel.width ? panel.left : innerWidth];
}
// Everywhere else, the closest the camera can be with the whole globe in the open space.
function homeAlt(space = false) {
  if (narrow()) return (space ? 3.1 : 2.4) * 1.55;
  const [l, r] = openSpace(), radius = Math.min((r - l) * 0.48, innerHeight * 0.4);
  const half = Math.atan((radius / (innerHeight / 2)) * Math.tan((world.camera().fov / 2) * Math.PI / 180));
  return Math.min(4.5, (1 / Math.sin(half) - 1) * (space ? 1.25 : 1));
}
function centerGlobe() {
  const [l, r] = openSpace();
  world.globeOffset([narrow() ? 0 : (l + r - innerWidth) / 2, 0]);
}
const motionMs = (ms) => (reduceMotion ? 0 : ms);

// "New" = published after the data this browser last saw. A visit only counts as over after
// 30 minutes, so reloading doesn't wipe the badges.
const VISIT_KEY = 'wp.visit';
let newSince = null;
function trackVisit(generated) {
  let v = null;
  try { v = JSON.parse(localStorage.getItem(VISIT_KEY)); } catch {}
  const now = Date.now();
  if (!v || typeof v !== 'object') v = { at: now, prev: null, seen: generated };
  else if (now - v.at > 30 * 60e3) v = { at: now, prev: v.seen, seen: generated };
  else v = { ...v, at: now, seen: generated };
  try { localStorage.setItem(VISIT_KEY, JSON.stringify(v)); } catch {}
  newSince = v.prev && v.prev !== generated ? Date.parse(v.prev) : null;
}
const isNew = (s) => newSince != null && s.ts > newSince;
// Story arcs are left out on phones (each is its own animated 3D tube), and so are clouds, to save memory.
const EARTH_LAYERS = SMALL ? Object.fromEntries(Object.entries(LAYERS).filter(([k]) => k !== 'arcs' && k !== 'clouds')) : LAYERS;
const DEFAULT_LAYERS = { night: true, clouds: true, glow: true, arcs: true, quakes: true, events: true, upcoming: true, iss: true, launches: true, aurora: true };
const S = {
  idx: null, day: null, sel: null,
  cats: new Set(savedCats()),
  layers: { ...DEFAULT_LAYERS, ...savedPrefs?.layers },
  mode: 'earth', view: null, // view 'markets' swaps the Earth overview and globe tint for stock markets; 'brief' for the catch-up
  brief: null, // { list, i }: the catch-up's stories and the one on screen
  cache: new Map(), stats: new Map(), hover: null,
  quakes: [], events: [], upcoming: [], upMarkers: [], panelToken: 0, pins: loadPins(),
  q: '', hits: null, hitIds: null,
  loaded: new Set(), failedDays: new Set(), liveFailed: [],
  // Which rail lists are open. Categories start open where there's room for them.
  ui: { cats: innerWidth >= 640, layers: false },
};
let world, polys, earth, SP, MK;
let autoRotateEnabled = savedPrefs?.autoRotate ?? !reduceMotion;

// ---------- Helpers ----------
const selDays = () => (S.day === 'week' ? S.idx.days : [S.day]);
const place = (k) => S.idx.places[k];
const marketsOn = () => S.view === 'markets' && S.mode === 'earth' && !S.sel && !S.hits;
const briefOn = () => S.view === 'brief' && S.mode === 'earth' && !S.sel && !S.hits;
const briefStory = () => (briefOn() ? S.brief.list[S.brief.i] : null);
const flag = (k) => { const p = place(k); return p?.f || (p?.t === 'state' ? '🇺🇸' : '📍'); };
const dayLabel = (d, opts = { weekday: 'long', month: 'short', day: 'numeric' }) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { ...opts, timeZone: 'UTC' });
const periodLabel = () => (S.day === 'week' ? 'Past 7 days' : S.day === todayET() ? `Today · ${dayLabel(S.day, { month: 'short', day: 'numeric' })}` : dayLabel(S.day));
const timeLabel = (ts) => new Date(ts).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

function loadDay(d) {
  if (!S.cache.has(d)) {
    S.cache.set(d, getJSON(`data/day-${d}.json?v=${encodeURIComponent(S.idx.generated)}`).then((j) => j.stories)
      .catch(() => { S.failedDays.add(d); return []; })
      .finally(() => S.loaded.add(d)));
  }
  return S.cache.get(d);
}
const daysLoaded = (days) => days.every((d) => S.loaded.has(d));

// Full top stories for every day, so the overview renders without fetching all seven day files.
let topPromise;
function loadTop() {
  topPromise ||= getJSON(`data/top.json?v=${encodeURIComponent(S.idx.generated)}`).then((j) => j.stories)
    .catch(() => Promise.all(S.idx.days.map(loadDay)).then((all) => all.flat()));
  return topPromise;
}

function computeStats() {
  S.stats.clear();
  const bump = (k, c, n, sc) => {
    if (!S.cats.has(c)) return;
    const st = S.stats.get(k) || { count: 0, top: 0, cat: null, hot: 0 };
    st.count += n;
    if (sc > st.top) { st.top = sc; st.cat = c; }
    if ((c === 'conflict' || c === 'disaster') && sc > st.hot) st.hot = sc;
    S.stats.set(k, st);
  };
  if (S.hits) {
    // Search mode: the globe shows only where matching stories are, across the whole week.
    for (const s of S.hits) for (const k of s.p) bump(k, s.c, 1, s.sc);
  } else {
    for (const d of selDays()) {
      for (const [k, cats] of Object.entries(S.idx.stats[d] || {})) {
        for (const [c, [n, sc]] of Object.entries(cats)) bump(k, c, n, sc);
      }
    }
  }
  S.maxTop = Math.max(1, ...[...S.stats.values()].map((st) => st.top));
}

// Hide near-identical headlines (e.g. the same story on consecutive days in week view).
const STOP = new Set('the a an and or of to in on for with at by from as is are was were be has have after over into amid about says say said new more than not but will its it this that who what how why'.split(' '));
const toks = (t) => new Set(t.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2 && !STOP.has(w)));
function dedupe(list) {
  const kept = [];
  for (const s of list) {
    const tk = toks(s.t);
    const dup = kept.some((k) => {
      let sh = 0;
      for (const w of tk) if (k.tk.has(w)) sh++;
      return sh >= 3 && sh / Math.min(tk.size, k.tk.size) >= 0.6;
    });
    if (!dup) kept.push({ s, tk });
  }
  return kept.map((k) => k.s);
}

// ---------- Pointer ----------
// Countries and their names aren't separate 3D objects, so hover and clicks are worked out here from the
// spot on the globe. Arcs, natural events and launch pads are still handled by globe.gl.
const pointer = { x: 0, y: 0, inside: false, down: null, over: null, key: null };
const tip = Object.assign(document.createElement('div'), { className: 'globe-tip', hidden: true });
function spot(e) {
  const r = $('#globe').getBoundingClientRect();
  return [e.clientX - r.left, e.clientY - r.top];
}
const placeUnder = (x, y) => { const c = world.toGlobeCoords(x, y); return c ? earth.placeAt(c.lat, c.lng) : undefined; };
// What a click at this point would open: a name, then a tiny place nearby, then the country or state itself.
function targetAt(x, y, touch) {
  const f = placeUnder(x, y);
  const near = S.mode === 'earth' && (earth.labelAt(x, y) || earth.smallAt(x, y, touch ? 14 : 8, true)
    || (!S.stats.has(f?.key) && earth.smallAt(x, y, touch ? 24 : 14)));
  const key = near ? near.key : f?.key;
  return { f: near ? polys.find((p) => p.key === key) : f, key, near: !!near };
}
function updateHover() {
  const live = pointer.inside && !pointer.down;
  let { f, key, near } = live ? targetAt(pointer.x, pointer.y) : {};
  if (pointer.over && !near) f = key = undefined; // an arc or launch pad has its own tooltip
  if (key !== pointer.key) { pointer.key = key; earth.highlight(key); $('#globe').classList.toggle('on-place', !!near); }
  if ((f || null) !== S.hover) { S.hover = f || null; earth.paint(capColor); earth.outline(outlines()); }
  const html = f ? polyLabel(f) : key ? polyLabel({ key }) : '';
  if (tip.innerHTML !== html) tip.innerHTML = html;
  tip.hidden = !html;
  if (html) {
    const w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.transform = `translate(${Math.max(4, Math.min(innerWidth - w - 4, pointer.x - w / 2))}px, ${pointer.y + 22 + h > innerHeight ? pointer.y - h - 12 : pointer.y + 22}px)`;
  }
  $('#globe').style.cursor = key ? 'pointer' : '';
}
function listenToGlobe() {
  const el = $('#globe');
  el.append(earth.layer, tip);
  const marker = (e) => e.target.closest?.('.up-marker, .iss-marker');
  el.addEventListener('pointermove', (e) => {
    [pointer.x, pointer.y] = spot(e);
    pointer.inside = e.pointerType === 'mouse' && !marker(e);
    pointer.stale = true;
  });
  el.addEventListener('pointerleave', () => { pointer.inside = false; pointer.stale = true; });
  // On window: a drag can end over the panel, and the globe's controls capture the pointer.
  addEventListener('pointerup', () => { pointer.down = null; pointer.stale = true; });
  addEventListener('pointercancel', () => { pointer.down = null; });
  el.addEventListener('pointerdown', (e) => { pointer.down = e.isPrimary && e.button === 0 && !marker(e) ? [e.clientX, e.clientY] : null; pointer.stale = true; });
  el.addEventListener('pointerup', (e) => {
    if (!pointer.down || Math.hypot(e.clientX - pointer.down[0], e.clientY - pointer.down[1]) > 8) return;
    const [x, y] = spot(e), touch = e.pointerType !== 'mouse';
    const { f, key, near } = targetAt(x, y, touch);
    if (pointer.over && !near && !touch) return; // an arc or launch pad handles its own click
    if (key) select(key);
    else if (!f && world.toGlobeCoords(x, y)) waterClick();
  });
}
function waterClick() {
  if (S.mode !== 'earth' || (!S.sel && !S.hits && !S.view)) return;
  if (S.hits) clearSearch();
  overview();
}
// ---------- Globe ----------
function initGlobe() {
  earth = createEarth({
    textures: TEX, small: SMALL, reduceMotion,
    // Runs every drawn frame; the globe can also turn under a mouse that isn't moving.
    onFrame: (camera) => {
      earth.updateLabels(camera, innerWidth, innerHeight, narrow() ? [0, innerWidth] : openSpace(), S.mode === 'earth' && !marketsOn() ? upMarkers() : []);
      if (pointer.stale || (pointer.inside && performance.now() - (pointer.at || 0) > 150)) { pointer.stale = false; pointer.at = performance.now(); updateHover(); }
    },
  });
  // Sharp screens (2x and up) don't need antialiasing, and drawing every device pixel on a 3x phone
  // is 9x the work for little visible gain, so cap the pixel ratio.
  world = new Globe($('#globe'), { rendererConfig: { antialias: devicePixelRatio < 2 } })
    .width(innerWidth).height(innerHeight)
    .backgroundColor('#02040a')
    .globeMaterial(earth.material)
    .showAtmosphere(false) // earth.js draws its own, lit by the sun
    .pointLat('lat').pointLng('lng').pointColor('color').pointAltitude('alt').pointRadius('r')
    .pointsMerge(false).pointsTransitionDuration(0)
    .pointLabel((d) => d.label)
    .onPointClick((d) => d.onClick())
    .onPointHover((d) => { pointer.over = d; pointer.stale = true; })
    .onArcHover((d) => { pointer.over = d; pointer.stale = true; })
    .onLabelHover((d) => { pointer.over = d; pointer.stale = true; })
    .ringColor((d) => (t) => `rgba(${d.rgb},${(1 - t) * d.a})`)
    .ringMaxRadius('maxR').ringPropagationSpeed('speed').ringRepeatPeriod('period').ringAltitude(0.004)
    .arcStartLat('sLat').arcStartLng('sLng').arcEndLat('eLat').arcEndLng('eLng')
    .arcColor((d) => d.colors ?? [`rgba(${d.rgb},0.05)`, `rgba(${d.rgb},0.95)`])
    .arcCurveResolution(32).arcCircularResolution(4) // hover tests every triangle, every frame
    .arcStroke(0.5).arcDashLength((d) => d.dash ?? 0.45).arcDashGap((d) => d.gap ?? 0.25)
    .arcDashInitialGap((d) => d.initialGap ?? Math.random()).arcDashAnimateTime((d) => (reduceMotion ? 0 : d.animate ?? 2600))
    .arcAltitude((d) => d.alt ?? null).arcAltitudeAutoScale(0.45)
    .arcLabel((d) => d.label ?? `<div class="tt arc-tt" style="--c:${CATS[d.cat]?.color}">
      <span class="tag">${CATS[d.cat]?.label || ''}</span>
      <b>${esc(d.title || `${d.from} ↔ ${d.to}`)}</b>
      <span>${esc(d.from)} ↔ ${esc(d.to)} · click to open</span></div>`)
    .onArcClick((d) => (earth.labelAt(pointer.x, pointer.y) ? null : d.onClick ? d.onClick() : openStory(d.home, d.id)))
    .labelLat('lat').labelLng('lng').labelText(() => '').labelSize(0).labelDotRadius('rad').labelColor('color')
    .labelAltitude(0.003).labelResolution(1).labelsTransitionDuration(0)
    .labelLabel((d) => `<div class="tt"><b>${esc(d.icon)} ${esc(d.title)}</b><span>${esc(d.kind)} · NASA EONET</span></div>`)
    .htmlElementsData([])
    .htmlAltitude((d) => d.alt ?? 0.02)
    .htmlElement((d) => (d.iss ? SP.issElement() : upMarkerElement(d)));

  world.renderer().setPixelRatio(Math.min(devicePixelRatio, SMALL ? 1.5 : 2));
  world.scene().add(earth.group);
  centerGlobe();
  world.pointOfView({ lat: 28, lng: -35, altitude: homeAlt() });
  $('#globe canvas')?.setAttribute('aria-hidden', 'true');
  listenToGlobe();
  const ctr = world.controls();
  ctr.minDistance = SMALL ? 150 : 135; // any closer and the surface photo turns to blur
  ctr.autoRotate = autoRotateEnabled;
  ctr.autoRotateSpeed = 0.35;
  let idleTimer;
  $('#globe').addEventListener('pointerdown', () => {
    ctr.autoRotate = false;
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => { if (!S.sel && S.view !== 'brief' && autoRotateEnabled) ctr.autoRotate = true; }, 30000);
  });
  addEventListener('resize', () => {
    world.width(innerWidth).height(innerHeight);
    centerGlobe();
    if (!narrow() && !S.sel) world.pointOfView({ altitude: homeAlt(S.mode === 'space') });
    // Widening past phone size drops the sheet layout; don't leave the globe paused behind it.
    if (!narrow() && sheetState() === 2) setSheet(1);
  });
}

function capColor(f) {
  if (marketsOn()) return MK.cap(f, f === S.hover);
  if (S.mode === 'space') return f === S.hover ? 'rgba(199,125,255,0.10)' : 'rgba(120,130,255,0.012)';
  const st = S.stats.get(f.key);
  if (f.key === S.sel) return 'rgba(90,169,255,0.45)';
  if (!st) return f === S.hover ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.015)';
  const heat = Math.min(1, st.top / S.maxTop);
  const a = 0.08 + 0.32 * heat + (f === S.hover ? 0.15 : 0);
  return `rgba(${hexRgb(CATS[st.cat].color)},${a.toFixed(3)})`;
}
function outlines() {
  const pinned = S.mode === 'earth' ? S.pins : [];
  const inBrief = briefStory()?.p || [];
  const on = (f) => (f.key === S.sel || inBrief.includes(f.key) ? { color: '#ffffff', width: 2.2 }
    : pinned.includes(f.key) ? { color: '#ffd27a', width: 1.6 }
      : f === S.hover ? { color: '#ffffff', width: 1.5, opacity: 0.7 } : null);
  return polys.filter((f) => f.key && on(f)).map((f) => ({ f, ...on(f) }));
}

function polyLabel(f) {
  if (marketsOn()) return MK.label(f);
  const p = place(f.key);
  if (!p) return f.properties?.name ? `<div class="tt"><b>${esc(f.properties.name)}</b></div>` : '';
  const st = S.stats.get(f.key);
  const line = st ? `${st.count} ${st.count === 1 ? 'story' : 'stories'} · top: ${CATS[st.cat].label}` : 'Quiet — no major stories';
  return `<div class="tt"><b>${flag(f.key)} ${esc(p.n)}</b><span>${line}</span></div>`;
}

// Names for places with stories, busiest first. States wait until you're close enough to read them;
// the United States hands over to its states at the same point.
function placeNames() {
  const out = [];
  for (const [key, st] of S.stats) {
    const p = place(key), us = key === 'c:USA', state = p?.t === 'state';
    if (!p || p.t === 'space' || (p.lat == null && !us)) continue;
    out.push({
      key, name: us ? 'United States' : p.n, lat: us ? 39.5 : p.lat, lng: us ? -98.5 : p.lng,
      rank: st.top * (1 + Math.log(st.count + 1)), near: us ? 1.3 : 0, far: state ? 1.3 : 99, always: (key === S.sel || !!briefStory()?.p.includes(key)) && !us,
    });
  }
  return out;
}

function rings() {
  const out = [];
  if (S.layers.glow) {
    [...S.stats].filter(([k, st]) => st.hot >= 6 && place(k)?.lat != null).sort((a, b) => b[1].hot - a[1].hot).slice(0, SMALL ? 10 : 16)
      .forEach(([k, st]) => {
        const p = place(k), n = st.hot / S.maxTop;
        out.push({ lat: p.lat, lng: p.lng, rgb: hexRgb(CATS[st.cat === 'disaster' ? 'disaster' : 'conflict'].color), a: 0.85, maxR: 2.5 + 5 * n, speed: 1.4, period: 1500 - 500 * n });
      });
  }
  if (S.layers.quakes) {
    const days = new Set(selDays());
    S.quakes.filter((q) => days.has(q.day)).sort((a, b) => b.mag - a.mag).slice(0, SMALL ? 30 : 60)
      .forEach((q) => out.push({ lat: q.lat, lng: q.lng, rgb: '255,200,80', a: 0.7, maxR: Math.max(0.8, (q.mag - 4) * 2.2), speed: 1.8, period: Math.max(700, 2600 - q.mag * 250) }));
  }
  return out;
}

function arcs() {
  if (!S.layers.arcs || SMALL) return [];
  const all = (S.hits ? S.idx.days : selDays()).flatMap((d) => S.idx.arcs[d] || [])
    .filter(([, , c, , id]) => S.cats.has(c) && (!S.hits || S.hitIds.has(id)));
  const seen = new Set();
  return all.sort((a, b) => b[3] - a[3]).filter(([a, b]) => { const k = [a, b].sort().join(); if (seen.has(k)) return false; seen.add(k); return true; })
    .slice(0, 45).map(([a, b, c, sc, id, title, home]) => {
      const pa = place(a), pb = place(b);
      if (pa?.lat == null || pb?.lat == null) return null;
      return { a, sLat: pa.lat, sLng: pa.lng, eLat: pb.lat, eLng: pb.lng, rgb: hexRgb(CATS[c].color), cat: c, from: pa.n, to: pb.n, id, title, home: home || a };
    }).filter(Boolean);
}

// ---------- Coming up ----------
const todayET = () => etDay(Date.now());
const daysUntil = (d) => Math.round((Date.parse(`${d}T12:00:00Z`) - Date.parse(`${todayET()}T12:00:00Z`)) / 864e5);
// Still ahead or underway today; the file can be up to a day old.
const liveUpcoming = () => S.upcoming.filter((e) => (e.d2 || e.d) >= todayET());
function whenLabel(e) {
  const n = daysUntil(e.d);
  if (n < 0) return `Underway · ends ${dayLabel(e.d2, { month: 'short', day: 'numeric' })}`;
  return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `In ${n} days`;
}
function upcomingRows(events) {
  return events.map((e) => {
    const c = UPCOMING[e.k] || UPCOMING.election;
    const pk = e.p.find((k) => place(k) && k !== S.sel);
    const title = e.k === 'election' ? `${e.t} votes` : e.t;
    const until = e.d2 && daysUntil(e.d) >= 0 ? ` · until ${dayLabel(e.d2, { month: 'short', day: 'numeric' })}` : '';
    return `<div class="up-ev" style="--c:${c.color}">
      <span class="up-date"><small>${dayLabel(e.d, { month: 'short' })}</small><b>${dayLabel(e.d, { day: 'numeric' })}</b></span>
      <span class="up-body">
        <span class="s-meta"><span class="tag">${upIcon(e)} ${c.label}</span><span>${whenLabel(e)}${until}</span></span>
        ${pk ? `<button class="up-t" data-place="${pk}">${esc(title)}</button>` : `<a class="up-t" href="${esc(e.u)}" target="_blank" rel="noopener">${esc(title)}</a>`}
        ${e.s ? `<small>${esc(e.s)}</small>` : ''}
        <a class="up-more" href="${esc(e.u)}" target="_blank" rel="noopener">Wikipedia ↗</a>
      </span></div>`;
  }).join('');
}
// One marker per place (or per eclipse point), rebuilt only when the data loads so globe.gl keeps
// the same DOM elements across renders.
function buildUpMarkers() {
  const byKey = new Map();
  for (const e of liveUpcoming()) {
    const spots = e.lat != null ? [[`@${e.lat},${e.lng}`, e.lat, e.lng]]
      : e.p.map((k) => place(k)).map((p, i) => p?.lat != null && [e.p[i], p.lat, p.lng]).filter(Boolean);
    for (const [key, lat, lng] of spots) {
      if (!byKey.has(key)) byKey.set(key, { key, lat, lng, alt: 0.012, events: [] });
      byKey.get(key).events.push(e);
    }
  }
  S.upMarkers = [...byKey.values()];
}
function upMarkerElement(m) {
  const el = document.createElement('button');
  const e = m.events[0];
  el.className = 'up-marker';
  el.style.setProperty('--c', (UPCOMING[e.k] || UPCOMING.election).color);
  el.innerHTML = `<span>${upIcon(e)}</span><b>${dayLabel(e.d, { month: 'short', day: 'numeric' })}</b>${m.events.length > 1 ? `<i>+${m.events.length - 1}</i>` : ''}`;
  el.title = m.events.map((x) => `${upIcon(x)} ${x.k === 'election' ? `${x.t} votes` : x.t} · ${dayLabel(x.d, { month: 'short', day: 'numeric' })}${x.s ? ` — ${x.s}` : ''}`).join('\n');
  el.setAttribute('aria-label', el.title);
  // Out of the tab order: 3D depth-sorting gives these a random order, and every event is also a row in the panel.
  el.tabIndex = -1;
  el.onclick = () => (place(m.key) ? select(m.key) : window.open(e.u, '_blank', 'noopener'));
  return el;
}
const upMarkers = () => (S.layers.upcoming && !S.hits ? S.upMarkers : []);

function naturalEvents() {
  if (!S.layers.events) return [];
  const days = new Set(selDays());
  return S.events.filter((e) => days.has(e.day));
}

// ---------- Render ----------
function render({ panel = true } = {}) {
  computeStats();
  const space = S.mode === 'space';
  document.body.classList.toggle('space-mode', space);
  earth.paint(capColor);
  earth.outline(outlines());
  earth.setLabels(space || marketsOn() ? [] : placeNames());
  pointer.stale = true;
  if (space) SP.renderGlobe();
  else if (marketsOn()) world.pointsData([]).ringsData([]).arcsData([]).labelsData([]).hexBinPointsData([]).pathsData([]).htmlElementsData([]);
  else world.pointsData([]).ringsData(rings()).arcsData(arcs()).labelsData(naturalEvents()).hexBinPointsData([]).pathsData([]).htmlElementsData(upMarkers());
  earth.uniforms.nightOn.value = S.layers.night ? 1 : 0;
  earth.uniforms.cloudsOn.value = S.layers.clouds ? 1 : 0;
  const us = S.stats.get('c:USA');
  const usEl = $('#us-count');
  if (usEl) usEl.textContent = us ? us.count : '';
  $('#us-nav').classList.toggle('on', S.sel === 'c:USA');
  $('#mk-nav').classList.toggle('on', marketsOn());
  $('#mk-nav').setAttribute('aria-pressed', marketsOn());
  $('#mk-pct').innerHTML = MK.railPct();
  renderChrome();
  if (panel) { if (space && !S.hits) SP.renderPanel($('#panel-body')); else renderPanel(); }
  writeHash();
}

function renderChrome() {
  const { idx } = S;
  const totals = idx.days.map((d) => Object.values(idx.stats[d] || {}).reduce((s, cats) => s + Object.values(cats).reduce((a, [n]) => a + n, 0), 0));
  const max = Math.max(1, ...totals);
  $('#days').innerHTML = idx.days.map((d, i) => `
    <button class="day ${S.day === d ? 'on' : ''}" data-day="${d}" aria-pressed="${S.day === d}" aria-label="${d === todayET() ? 'Today, ' : ''}${dayLabel(d)}, ${totals[i]} stories" title="${dayLabel(d)} — ${totals[i]} stories">
      <small aria-hidden="true">${d === todayET() ? 'Today' : dayLabel(d, { weekday: 'short' })}</small><b aria-hidden="true">${dayLabel(d, { day: 'numeric' })}</b>
      <span class="bar"><i style="width:${(totals[i] / max) * 100}%"></i></span>
    </button>`).join('') + `<button class="day ${S.day === 'week' ? 'on' : ''}" data-day="week" aria-pressed="${S.day === 'week'}" aria-label="The whole past week"><small aria-hidden="true">All</small><b aria-hidden="true">Week</b></button>`;

  const catCounts = {};
  for (const d of selDays()) for (const cats of Object.values(idx.stats[d] || {})) for (const [c, [n]] of Object.entries(cats)) catCounts[c] = (catCounts[c] || 0) + n;
  const allCats = S.cats.size === Object.keys(CATS).length;
  $('#cats').innerHTML = (allCats ? '' : '<button class="rail-all" data-action="all-cats">Show all categories</button>') + Object.entries(CATS).map(([k, c]) => `
    <button class="chip ${S.cats.has(k) ? '' : 'off'}" data-cat="${k}" aria-pressed="${S.cats.has(k)}" style="--c:${c.color}" title="Click to toggle · double-click to show only this">
      <span class="sw"></span>${c.label}<span class="n">${catCounts[k] || 0}</span></button>`).join('');
  $('#cats-state').textContent = allCats ? '' : `${S.cats.size} of ${Object.keys(CATS).length}`;
  document.querySelectorAll('.modes [data-mode]').forEach((b) => { b.classList.toggle('on', b.dataset.mode === S.mode); b.setAttribute('aria-pressed', b.dataset.mode === S.mode); });
  const layerSet = S.mode === 'space' ? SPACE_LAYERS : EARTH_LAYERS;
  $('#layers').innerHTML = Object.entries(layerSet).map(([k, l]) => `
    <button class="chip toggle ${S.layers[k] ? '' : 'off'}" data-layer="${k}" aria-pressed="${!!S.layers[k]}" style="--c:${l.color}"${l.tip ? ` title="${esc(l.tip)}"` : ''}><span class="sw"></span>${l.label}</button>`).join('');
  const layersOn = Object.keys(layerSet).filter((k) => S.layers[k]).length;
  $('#layers-state').textContent = layersOn === Object.keys(layerSet).length ? '' : `${layersOn} of ${Object.keys(layerSet).length}`;
  syncRail();
  $('#days .day.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
// Rail lists open and close like disclosures. On phones they drop down over the globe, so only one is open at a time.
function syncRail() {
  for (const k of ['cats', 'layers']) {
    $(`#${k}`).hidden = !S.ui[k];
    $(`#${k}-btn`).setAttribute('aria-expanded', S.ui[k]);
  }
}
function toggleRail(k) {
  S.ui[k] = !S.ui[k];
  if (narrow() && S.ui[k]) for (const o of ['cats', 'layers']) if (o !== k) S.ui[o] = false;
  syncRail();
  // On a short window the rail scrolls; bring a list that just opened into view.
  if (S.ui[k] && !narrow()) $(`#${k}`).lastElementChild?.scrollIntoView({ block: 'nearest' });
}

// Stories on screen, by id, so a share button can build that story's link.
const shown = new Map();
function card(s) {
  shown.set(s.id, s);
  const c = CATS[s.c] || CATS.general;
  const others = [...new Set([...(s.p || []), ...(s.x || [])])]
    .filter((k) => k !== S.sel && place(k) && !(k === 'x:SPACE' && S.mode === 'space')).slice(0, 3);
  const srcs = s.src.map(([n, u]) => (u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(n)}</a>` : `<span>${esc(n)}</span>`)).join('');
  const more = s.ns > s.src.length ? `<span class="more">+${s.ns - s.src.length} more</span>` : '';
  return `<article class="story" data-story="${s.id}" style="--c:${c.color}">
    ${s.img ? `<img class="thumb" src="${esc(s.img)}" alt="" loading="lazy" onerror="this.remove()">` : ''}
    <div class="s-meta"><span class="tag">${c.label}${s.k === 'college' ? ' · College' : ''}</span><span>${timeLabel(s.ts)}</span>${s.sc >= 14 ? '<span class="major">Major</span>' : ''}${isNew(s) ? '<span class="new">New</span>' : ''}<button class="share" data-share="${s.id}" title="Copy a link to this story" aria-label="Copy a link to this story">${ICON.link}</button></div>
    <a class="hl" href="${esc(s.u)}" target="_blank" rel="noopener">${esc(s.t)}</a>
    ${s.s ? `<p>${esc(s.s)}</p>` : ''}
    <div class="srcs">${srcs}${more}</div>
    ${others.length ? `<div class="also">${others.map((k) => (k === 'x:SPACE' ? '<button data-mode="space">🚀 Space</button>' : `<button data-place="${k}">${flag(k)} ${esc(place(k).n)}</button>`)).join('')}</div>` : ''}
  </article>`;
}

const filtered = () => S.cats.size < Object.keys(CATS).length;
function storyList(stories, group = S.day === 'week') {
  stories = dedupe(stories);
  if (!stories.length) {
    return filtered()
      ? '<div class="empty">No major stories in the categories you’ve picked. <button class="linklike" data-action="all-cats">Show all categories</button></div>'
      : `<div class="empty">No major stories from trusted outlets ${S.day === 'week' ? 'this week' : 'on this day'}.</div>`;
  }
  if (!group) return stories.map(card).join('');
  let html = '', cur = null;
  for (const s of stories) {
    if (s.d !== cur) { cur = s.d; html += `<div class="day-head">${dayLabel(cur)}</div>`; }
    html += card(s);
  }
  return html;
}

const SEARCH_CAP = 60;
function searchView() {
  const raw = $('#q').value.trim();
  const hits = S.hits.filter((s) => S.cats.has(s.c));
  const shown = dedupe(hits);
  const hidden = dedupe(S.hits).length - shown.length;
  const places = Object.entries(S.idx.places).filter(([, p]) => p.t !== 'space' && p.n.toLowerCase().includes(S.q)).slice(0, 8);
  const notes = [
    hidden > 0 && `${hidden} more ${hidden === 1 ? 'story matches' : 'stories match'} in categories you’ve hidden. <button class="linklike" data-action="all-cats">Show all categories</button>`,
    shown.length > SEARCH_CAP && `Showing the ${SEARCH_CAP} most recent. Add a word to narrow it down.`,
  ].filter(Boolean);
  announce(`Search: ${shown.length} ${shown.length === 1 ? 'story' : 'stories'}${places.length ? ` and ${places.length} ${places.length === 1 ? 'place' : 'places'}` : ''} for ${raw}`);
  return `
    <div class="p-head">
      <div class="p-top"><span class="sub">Search · past 7 days</span><button class="close" data-action="clear-search" aria-label="Clear search">${ICON.close}</button></div>
      <h2>“${esc(raw)}”</h2>
      <div class="sub">${shown.length} ${shown.length === 1 ? 'story' : 'stories'}${places.length ? ` · ${places.length} ${places.length === 1 ? 'place' : 'places'}` : ''}</div>
    </div>
    ${notes.map((n) => `<div class="note-line">${n}</div>`).join('')}
    ${places.length ? `<h3>Places</h3><div class="hotspots">${places.map(([k, p]) => `<button class="place-chip" data-place="${k}" style="--c:${CATS[S.stats.get(k)?.cat || 'general'].color}"><span class="dot"></span>${flag(k)} ${esc(p.n)}</button>`).join('')}</div>` : ''}
    <h3>Stories</h3>${shown.length || hidden ? storyList(shown.slice(0, SEARCH_CAP), true) : `<div class="empty">Nothing in the past week matches “${esc(raw)}”. Try a place, an outlet, or fewer words.</div>`}`;
}

async function runSearch() {
  const q = $('#q').value.trim().toLowerCase();
  S.q = q;
  if (q.length < 2) { clearSearch(); return render(); }
  // The first search loads the whole week, which can take a moment on a slow connection.
  if (!daysLoaded(S.idx.days)) $('#panel-body').innerHTML = '<div class="loading-row">Searching the past week…</div>';
  const all = (await Promise.all(S.idx.days.map(loadDay))).flat();
  if (S.q !== q) return;
  const words = q.split(/\s+/);
  S.hits = all.filter((s) => {
    const names = [...s.p, ...(s.x || [])].map((k) => place(k)?.n || '').join(' ');
    const hay = `${s.t} ${s.s} ${s.src.map((x) => x[0]).join(' ')} ${names} ${CATS[s.c]?.label || ''}${s.k === 'college' ? ' college' : ''}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  }).sort((a, b) => (b.d > a.d ? 1 : b.d < a.d ? -1 : b.sc - a.sc));
  S.hitIds = new Set(S.hits.map((s) => s.id));
  document.body.classList.add('search-dim');
  render();
}

function clearSearch() {
  $('#q').value = '';
  S.q = '';
  S.hits = S.hitIds = null;
  document.body.classList.remove('search-dim');
}

// Opening a company, following it or re-sorting redraws the panel, so keep the scroll position and keyboard focus.
let marketStories = null;
function renderMarkets(stories) {
  marketStories = stories && stories.filter((s) => s.c === 'business').sort((a, b) => b.sc - a.sc).slice(0, 12);
  drawMarkets();
}
function drawMarkets() {
  const body = $('#panel-body');
  const at = body.scrollTop, held = body.contains(document.activeElement) && document.activeElement.dataset.mk;
  body.innerHTML = MK.panel(!marketStories ? '<div class="loading-row">Loading stories…</div>'
    : marketStories.length ? dedupe(marketStories).map(card).join('') : '<div class="empty">No major business stories for this day.</div>');
  body.scrollTop = at;
  if (held) body.querySelector(`[data-mk="${CSS.escape(held)}"]`)?.focus({ preventScroll: true });
}

async function renderPanel() {
  const token = ++S.panelToken;
  const body = $('#panel-body');
  if (S.hits) { body.innerHTML = searchView(); body.scrollTop = 0; return; }
  if (briefOn()) return renderBrief(body);
  const days = new Set(selDays());
  // Opening a place fetches its full day files; show where you're going while they load.
  if (S.sel && !daysLoaded(selDays())) {
    const p = place(S.sel);
    body.innerHTML = `<div class="p-head"><div class="p-top"><span></span><button class="close" data-action="overview" aria-label="Close">${ICON.close}</button></div>
      <h2>${flag(S.sel)} ${esc(S.sel === 'c:USA' ? 'United States' : p.n)}</h2></div><div class="loading-row">Loading stories…</div>`;
  }
  if (marketsOn() && !daysLoaded(selDays())) renderMarkets(null);
  const stories = (S.sel || marketsOn() ? (await Promise.all(selDays().map(loadDay))).flat() : (await loadTop()).filter((s) => days.has(s.d)))
    .filter((s) => S.cats.has(s.c) || marketsOn());
  if (token !== S.panelToken) return;
  const byRecency = (a, b) => (b.d > a.d ? 1 : b.d < a.d ? -1 : b.sc - a.sc);

  if (marketsOn()) {
    announce('Markets');
    renderMarkets(stories);
    return;
  }
  if (!S.sel) {
    const topIds = new Set(selDays().flatMap((d) => S.idx.top[d] || []));
    const top = dedupe(stories.filter((s) => topIds.has(s.id)).sort((a, b) => b.sc - a.sc)).slice(0, S.day === 'week' ? 15 : 12);
    // News first, then ways to explore, then the rest of the news.
    const lead = top.slice(0, 4), more = top.slice(4);
    const hot = [...S.stats].filter(([k]) => place(k)?.lat != null).sort((a, b) => b[1].top - a[1].top).slice(0, 12);
    const quakes = S.quakes.filter((q) => selDays().includes(q.day) && q.mag >= 5.5).sort((a, b) => b.mag - a.mag).slice(0, 6);
    const ev = naturalEventsSummary();
    const soon = liveUpcoming();
    const catchUp = briefCard(await loadTop());
    const pinned = await pinnedCards();
    if (token !== S.panelToken) return;
    const heading = S.day === 'week' ? 'The week on Earth' : 'What’s happening';
    announce(`${heading}, ${periodLabel()}`);
    body.innerHTML = `
      <div class="p-head"><h2>${heading}</h2>
      <div class="sub"><b>${periodLabel()}</b> · ${S.idx.stories.toLocaleString()} stories this week from ${S.idx.outlets} trusted outlets. Click any country or state.</div>
      ${newSince ? `<div class="since"><span class="new">New</span> marks stories since your last visit (${timeLabel(newSince)})</div>` : ''}
      ${legend()}</div>
      ${catchUp}
      ${pinned ? `<h3>Your places</h3><div class="pins">${pinned}</div>` : ''}
      <h3>Top stories</h3>${storyList(lead, false)}
      ${MK.strip()}
      ${SP.teaser()}
      <h3>Hotspots</h3>
      <div class="hotspots">${hot.map(([k, st]) => `<button class="place-chip" data-place="${k}" style="--c:${CATS[st.cat].color}"><span class="dot"></span>${flag(k)} ${esc(place(k).n)}</button>`).join('')}</div>
      ${azList()}
      ${soon.length ? `<h3>Coming up</h3>${upcomingRows(soon.slice(0, 3))}${soon.length > 3 ? `<details class="up-all"><summary>${soon.length - 3} more in the next ${S.upcomingDays} days</summary>${upcomingRows(soon.slice(3))}</details>` : ''}` : ''}
      ${more.length ? `<h3>More top stories</h3>${storyList(more, false)}` : ''}
      ${quakes.length ? `<h3>Significant earthquakes</h3>${quakes.map((q) => `<a class="list-row" href="${esc(q.url)}" target="_blank" rel="noopener"><span class="mag">M${q.mag.toFixed(1)}</span><span>${esc(q.place)}<small>${timeLabel(q.time)} · USGS</small></span></a>`).join('')}` : ''}
      ${ev ? `<h3>Natural events</h3>${ev}` : ''}
      ${S.liveFailed.length ? `<div class="note-line">${S.liveFailed.join(' and ')} couldn’t be reached just now, so ${S.liveFailed.length === 1 ? 'that layer is' : 'those layers are'} empty. They’ll load on your next visit.</div>` : ''}
      <div class="foot">Sources: AP, Reuters, BBC, NPR, PBS, The Guardian, Al Jazeera, DW, France 24, UN News, ESPN, NASA, and vetted state outlets. Stories are clustered across outlets and ranked by how many trusted sources cover them. Live layers from USGS and NASA EONET. College sports limited to AP Top 25 football and men’s basketball (via ESPN). Coming up: Wikipedia’s election and sports calendars and NASA eclipse predictions.<br>Updated ${new Date(S.idx.generated).toLocaleString()}.</div>`;
    // Done was just pressed: keep keyboard focus in the panel instead of dropping it to the page.
    if (S.brief?.closed) { S.brief.closed = false; body.querySelector('.brief-card')?.focus({ preventScroll: true }); }
    return;
  }

  const k = S.sel, p = place(k);
  const mine = stories.filter((s) => s.p.includes(k)).sort(byRecency);
  const here = liveUpcoming().filter((e) => e.p.includes(k));
  const sports = k === 'c:USA' || p.t === 'state';
  const games = sports ? await loadGames() : null;
  const gamesHtml = games ? gamesSection(k) : '';
  if (token !== S.panelToken) return;
  const st = S.stats.get(k);
  const type = k === 'c:USA' ? 'National' : p.t === 'state' ? 'U.S. state' : 'Country';
  const name = k === 'c:USA' ? 'United States' : p.n;
  const count = st ? `${st.count} ${st.count === 1 ? 'story' : 'stories'}` : 'Quiet';
  // National: the states grid sits one click away at the top, news comes next, and the week's games go last.
  let states = '';
  if (k === 'c:USA') {
    const list = Object.entries(S.idx.places).filter(([, v]) => v.t === 'state')
      .map(([sk, v]) => [sk, v, S.stats.get(sk)?.count || 0]).sort((a, b) => b[2] - a[2] || a[1].n.localeCompare(b[1].n));
    states = `<details class="states-box"><summary>Browse the 50 states ›</summary><div class="states">${list.map(([sk, v, n]) => `<button data-place="${sk}" class="${n ? '' : 'zero'}" title="${esc(v.n)}" aria-label="${esc(v.n)}, ${n || 'no'} ${n === 1 ? 'story' : 'stories'}">${v.ab}<b>${n || ''}</b></button>`).join('')}</div></details>`;
  }
  const gamesBlock = gamesHtml ? `<h3>Upcoming games</h3><div id="games">${gamesHtml}</div>`
    : sports && !games ? '<h3>Upcoming games</h3><div class="empty">Game schedules couldn’t be loaded just now.</div>' : '';
  announce(`${name}, ${count}, ${periodLabel()}`);
  body.innerHTML = `
    <div class="p-head">
      <div class="p-top">
        ${p.t === 'state' ? '<button class="back" data-place="c:USA">← U.S. National</button>' : `<button class="back" data-action="overview">← ${S.view === 'markets' ? 'Markets' : S.view === 'brief' ? 'Briefing' : 'Overview'}</button>`}
        <span class="p-actions">${pinButton(k)}<button class="close" data-action="overview" aria-label="Close">${ICON.close}</button></span>
      </div>
      <h2>${flag(k)} ${esc(name)}</h2>
      <div class="sub">${type} · <b>${periodLabel()}</b> · ${count}</div>
      ${MK.placeLine(k)}
      ${states}
    </div>
    ${here.length ? `<h3>Coming up here</h3>${upcomingRows(here)}` : ''}
    ${k === 'c:USA' ? '<h3>National news</h3>' : here.length || gamesBlock ? '<h3>Stories</h3>' : ''}${storyList(mine)}
    ${gamesBlock}`;
  body.scrollTop = 0;
  applyFocus(body);
}

// ---------- Catch me up ----------
// The biggest stories since your last visit, one at a time, with the globe turning to each. It only
// moves when you press Next. A first visit, or one with nothing new, gets the latest day instead.
const BRIEF_KEY = 'wp.brief';
const BRIEF_MAX = 7;
const briefDone = () => { try { return localStorage.getItem(BRIEF_KEY) === S.idx.generated; } catch { return false; } };
function briefPick(top) {
  const ranked = top.filter((s) => S.cats.has(s.c)).sort((a, b) => b.sc - a.sc || b.ns - a.ns);
  const fresh = ranked.filter(isNew);
  const list = [], used = new Map();
  for (const s of dedupe(fresh.length ? fresh : ranked.filter((x) => x.d === S.idx.days.at(-1)))) {
    // Follow-ups on one event share a category and places but not a headline, so take only the biggest.
    const key = `${s.c}|${[...s.p].sort()}`, n = used.get(key) || 0;
    if (n >= (key.endsWith('|c:USA') ? 2 : 1)) continue;
    used.set(key, n + 1);
    if (list.push(s) === BRIEF_MAX) break;
  }
  return { list, since: fresh.length ? newSince : null };
}
const briefSince = (since) => (!since ? `from ${S.idx.days.at(-1) === todayET() ? 'today' : dayLabel(S.idx.days.at(-1))}`
  : etDay(since) < S.idx.days[0] ? 'from the past week' : `since your last visit, ${timeLabel(since)}`);
const briefCount = (n) => (n === 1 ? 'The biggest story' : `The ${n} biggest stories`);
function briefCard(top) {
  const { list, since } = briefPick(top);
  if (!list.length) return '';
  const done = briefDone();
  return `<button class="brief-card ${done ? 'done' : ''}" data-brief="open" title="Catch me up (B)">
    <span><b>${done ? 'You’re caught up' : 'Catch me up'}</b><small>${done ? 'Go through the biggest stories again' : `${briefCount(list.length)} ${briefSince(since)}`}</small></span>${ICON.chev}</button>`;
}
async function openBrief() {
  const pick = briefPick(await loadTop());
  if (!pick.list.length) return;
  if (S.hits) clearSearch();
  if (S.mode === 'space') { S.mode = 'earth'; SP.exit(); }
  S.sel = null;
  S.view = 'brief';
  S.brief = { ...pick, i: 0 };
  world.controls().autoRotate = false;
  if (sheetState() === 0) setSheet(1);
  showBrief();
  $('#panel-body [data-brief="1"]')?.focus({ preventScroll: true });
}
function showBrief() {
  const home = briefStory().p.find((k) => place(k)?.lat != null || k === 'c:USA');
  if (home) flyTo(home, 1.15); else world.pointOfView({ altitude: homeAlt() }, motionMs(1200));
  render();
}
// Arrow keys stop at the last story; only the Done button closes the briefing.
function stepBrief(dir, fromKey = false) {
  const { list, i } = S.brief;
  if (i + dir < 0 || (fromKey && i + dir >= list.length)) return;
  if (i + dir >= list.length) {
    S.brief.closed = true;
    return overview();
  }
  S.brief.i = i + dir;
  showBrief();
}
function renderBrief(body) {
  const { list, i, since } = S.brief, last = i === list.length - 1;
  if (last) { try { localStorage.setItem(BRIEF_KEY, S.idx.generated); } catch {} }
  const held = body.contains(document.activeElement) && document.activeElement.dataset.brief;
  body.innerHTML = `
    <div class="p-head brief-head">
      <div class="p-top"><h2>Catch me up</h2><button class="close" data-action="overview" aria-label="Close the briefing">${ICON.close}</button></div>
      <div class="sub">${briefCount(list.length)} ${briefSince(since)}</div>
      <div class="brief-bar" aria-hidden="true">${list.map((_, n) => `<i class="${n <= i ? 'on' : ''}"></i>`).join('')}</div>
      <div class="brief-nav"><button data-brief="-1" ${i ? '' : 'disabled'}>Previous</button><span>${i + 1} of ${list.length}</span><button class="go-next" data-brief="1">${last ? 'Done' : 'Next'}</button></div>
    </div>
    ${card(list[i])}`;
  body.scrollTop = 0;
  if (held) (body.querySelector(`[data-brief="${held}"]:not(:disabled)`) || body.querySelector('[data-brief="1"]')).focus({ preventScroll: true });
  announce(`Story ${i + 1} of ${list.length}: ${list[i].t}`);
}

function legend() {
  return `<details class="legend"><summary>How to read the globe ${ICON.chev}</summary><ul>
    <li><span class="lg lg-fill"></span>A country’s colour is its biggest story’s category; stronger colour means more coverage</li>
    <li><span class="lg lg-name">Aa</span>Names mark the busiest places; zoom in for more. Click a name, or anywhere on a country or state, to open it</li>
    <li><span class="lg lg-ring"></span>Pulsing rings mark conflict and disaster hotspots</li>
    <li><span class="lg lg-quake"></span>Yellow rings are earthquakes of magnitude 4.5 and up</li>
    <li><span class="lg lg-arc"></span>An arc joins two places covered by the same story</li>
    <li><span class="lg lg-flag">🗳️</span>Flags mark elections, finals and sky events coming up</li>
  </ul></details>`;
}

// Every country A to Z, so any place can be opened without pointing at the globe.
function azList() {
  const list = Object.entries(S.idx.places).filter(([, p]) => p.t === 'country')
    .map(([k, p]) => [k, p.n, S.stats.get(k)?.count || 0])
    .sort((a, b) => a[1].localeCompare(b[1]));
  if (!list.length) return '';
  return `<details class="up-all az"><summary>All ${list.length} countries, A to Z</summary><div class="az-grid">${list.map(([k, n, c]) => `
    <button data-place="${k}" class="${c ? '' : 'zero'}" aria-label="${esc(n)}, ${c || 'no'} ${c === 1 ? 'story' : 'stories'}"><span>${flag(k)} ${esc(n)}</span>${c ? `<b>${c}</b>` : ''}</button>`).join('')}</div></details>`;
}

// Opened from a story link or an arc: scroll to that story and flash it. A shared link can outlive
// its story (it drops out of the week, or merges into a bigger one), so say so instead of failing quietly.
function applyFocus(body) {
  if (!S.focus) return;
  const el = body.querySelector(`[data-story="${S.focus}"]`);
  const fromLink = S.focusFromLink;
  S.focus = null;
  S.focusFromLink = false;
  if (el) {
    el.scrollIntoView({ block: 'center' });
    el.classList.add('focus');
  } else if (fromLink) {
    body.querySelector('.p-head')?.insertAdjacentHTML('beforeend', '<div class="since">The linked story isn’t here anymore. It may have dropped out of the past week or merged into a bigger story.</div>');
  }
}

// Links open the story's own day and place, so they keep working after "today" moves on.
function storyUrl(s) {
  const home = S.sel && s.p.includes(S.sel) ? S.sel : s.p.find((k) => !k.startsWith('x:')) || s.p[0];
  const h = new URLSearchParams({ day: s.d });
  if (home === 'x:SPACE') h.set('mode', 'space'); else h.set('place', home);
  h.set('story', s.id);
  return `${location.origin}${location.pathname}#${h}`;
}
async function shareStory(btn) {
  const s = shown.get(btn.dataset.share);
  if (!s) return;
  const url = storyUrl(s);
  // Phones get the system share sheet; desktops copy the link.
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ title: s.t, url }); } catch {}
    return;
  }
  try { await navigator.clipboard.writeText(url); } catch { window.prompt('Copy this link:', url); return; }
  btn.classList.add('done');
  btn.innerHTML = `${ICON.link} Link copied`;
  announce('Link copied');
  setTimeout(() => { btn.classList.remove('done'); btn.innerHTML = ICON.link; }, 1600);
}

// ---------- Upcoming games (U.S. national and state panels) ----------
// NFL, MLB, NBA, NHL and AP Top 25 college games for the next week, one league at a time. A state
// panel lists games its teams play (home or away) and games played there. Clicking the open league
// collapses the list. The choice, including "collapsed", is remembered in this browser.
const LEAGUE_KEY = 'wp.league';
let gamesPromise;
function loadGames() {
  gamesPromise ||= getJSON(`data/games.json?v=${encodeURIComponent(S.idx.generated)}`).then((j) => { S.games = j; return j; }).catch(() => null);
  return gamesPromise;
}
const localDay = (ts) => new Date(ts).toLocaleDateString('en-CA');
function gameDayLabel(ts) {
  const d = localDay(ts), today = localDay(Date.now()), tomorrow = localDay(Date.now() + 864e5);
  return d === today ? 'Today' : d === tomorrow ? 'Tomorrow' : new Date(ts).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
}
function gamesSection(k) {
  const data = S.games;
  if (!data) return '';
  // Keep games that started in the last few hours: likely still on, and the file is refreshed only twice a day.
  const live = data.games.filter((g) => g.ts > Date.now() - 3.5 * 3600e3 && (k === 'c:USA' || g.s?.includes(k)));
  const count = (id) => live.filter((g) => g.l === id).length;
  // States only show leagues they have games in; the national panel shows every league.
  const leagues = k === 'c:USA' ? data.leagues : data.leagues.filter((L) => count(L.id));
  if (!leagues.length) return '';
  let saved = null;
  try { saved = localStorage.getItem(LEAGUE_KEY); } catch {}
  // A new visitor sees one line of league counts; the schedule opens when they pick a league.
  const want = S.league ?? saved ?? 'none';
  const collapsed = want === 'none';
  const pick = collapsed ? null : [want].find((id) => id && count(id)) || leagues.find((L) => count(L.id))?.id || leagues[0].id;
  const label = data.leagues.find((L) => L.id === pick)?.label || '';
  const list = live.filter((g) => g.l === pick);
  const team = (t) => `${t.r ? `<i class="g-rank">${t.r}</i>` : ''}${esc(t.n)}`;
  const row = (g) => {
    const started = g.ts <= Date.now();
    const time = g.tbd ? 'TBD' : started ? 'Started' : new Date(g.ts).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    return `<div class="game">
      <span class="g-time">${time}${g.tv ? `<small>${esc(g.tv)}</small>` : ''}</span>
      <span class="g-body">
        ${g.note ? `<span class="g-note">${esc(g.note)}</span>` : ''}
        <a href="${esc(g.u)}" target="_blank" rel="noopener">${team(g.a)} <span class="g-at">${g.neutral ? 'vs' : '@'}</span> ${team(g.h)}</a>
        <small>${esc([g.v, g.at].filter(Boolean).join(' · '))}${g.st && g.st !== k && place(g.st) ? ` <button class="g-place" data-place="${g.st}">${esc(place(g.st).n)} →</button>` : ''}</small>
      </span></div>`;
  };
  let html = '', cur = null;
  list.forEach((g, i) => {
    if (i === 10) html += `<details class="up-all"><summary>${list.length - 10} more ${esc(label)} games this week</summary>`;
    const d = gameDayLabel(g.ts);
    if (d !== cur) { cur = d; html += `<div class="day-head">${d}</div>`; }
    html += row(g);
  });
  if (list.length > 10) html += '</details>';
  const tz = new Intl.DateTimeFormat('en-US', { timeZoneName: 'short' }).formatToParts(new Date()).find((p) => p.type === 'timeZoneName')?.value || '';
  const tabs = `<div class="league-tabs" role="group" aria-label="League">${leagues.map((L) => `<button aria-pressed="${L.id === pick}" aria-expanded="${L.id === pick}" data-league="${L.id}" title="${L.id === pick ? 'Click again to collapse' : `Show ${esc(L.label)} games`}" class="${L.id === pick ? 'on' : ''} ${count(L.id) ? '' : 'zero'}">${esc(L.label)}${count(L.id) ? `<b>${count(L.id)}</b>` : ''}</button>`).join('')}</div>`;
  if (collapsed) return `${tabs}<div class="games-note">${live.length} ${live.length === 1 ? 'game' : 'games'} in the next 7 days. Pick a league to see its schedule.</div>`;
  return `${tabs}
    <div class="games-note">Next 7 days · times in ${esc(tz || 'your time zone')}${/^(cfb|cbb)$/.test(pick) ? ' · games with an AP Top 25 team' : ''}</div>
    ${html || `<div class="empty">No ${esc(label)} regular-season or playoff games in the next 7 days.</div>`}`;
}
// Clicking the open league collapses the list; clicking any other league opens it.
function pickLeague(btn) {
  S.league = btn.classList.contains('on') ? 'none' : btn.dataset.league;
  try { localStorage.setItem(LEAGUE_KEY, S.league); } catch {}
  const el = $('#games');
  if (el) el.innerHTML = gamesSection(S.sel);
}

// ---------- Pinned places ----------
const pinButton = (k) => {
  const on = S.pins.includes(k);
  return `<button class="pin-btn ${on ? 'on' : ''}" data-pin="${k}" aria-pressed="${on}" title="${on ? 'Unpin' : 'Pin to the top of the overview'} (P)">${on ? '★ Pinned' : '☆ Pin'}</button>`;
};
function togglePin(k) {
  if (!place(k) || place(k).t === 'space') return;
  S.pins = S.pins.includes(k) ? S.pins.filter((x) => x !== k) : [...S.pins, k];
  try { localStorage.setItem(PINS_KEY, JSON.stringify(S.pins)); } catch {}
  document.querySelectorAll(`[data-pin="${k}"]`).forEach((b) => { b.outerHTML = pinButton(k); });
  earth.outline(outlines());
}
// One card per pinned place for the selected period: story count, how many are new since the last
// visit, and the top headline. Needs the full day files, so they only load for people who pin.
async function pinnedCards() {
  const keys = S.pins.filter((k) => place(k));
  if (!keys.length) return '';
  const all = (await Promise.all(selDays().map(loadDay))).flat().filter((s) => S.cats.has(s.c));
  return keys.map((k) => {
    const mine = dedupe(all.filter((s) => s.p.includes(k)).sort((a, b) => b.sc - a.sc));
    const fresh = mine.filter(isNew).length;
    const top = mine[0];
    const soon = liveUpcoming().find((e) => e.p.includes(k));
    const c = CATS[top?.c || 'general'].color;
    return `<button class="pin-card" data-place="${k}" style="--c:${c}">
      <span class="pc-top"><b>${flag(k)} ${esc(place(k).n)}</b><span class="pc-n">${mine.length ? `${mine.length} ${mine.length === 1 ? 'story' : 'stories'}` : 'Quiet'}</span>${fresh ? `<span class="new">${fresh} new</span>` : ''}</span>
      ${top ? `<span class="pc-hl">${esc(top.t)}</span>` : ''}
      ${soon ? `<span class="pc-soon">${upIcon(soon)} ${esc(soon.k === 'election' ? `${soon.t} votes` : soon.t)} · ${whenLabel(soon)}</span>` : ''}
    </button>`;
  }).join('');
}

function naturalEventsSummary() {
  const ev = naturalEvents();
  if (!ev.length) return '';
  const counts = {};
  ev.forEach((e) => { counts[e.kind] = (counts[e.kind] || 0) + 1; });
  const notable = [...new Map(ev.filter((e) => e.kind !== 'Wildfire').map((e) => [e.title, e])).values()].slice(0, 6);
  return `<div class="sub" style="color:var(--muted);font-size:13px">${Object.entries(counts).map(([k, n]) => `${n} ${k.toLowerCase()}${n > 1 ? 's' : ''}`).join(' · ')}</div>
    ${notable.map((e) => `<div class="list-row"><span class="mag" style="color:${e.color}">${e.icon}</span><span>${esc(e.title)}<small>${e.kind} · ${dayLabel(e.day, { month: 'short', day: 'numeric' })}</small></span></div>`).join('')}`;
}

// ---------- Interaction ----------
function flyTo(key, zoomOut = 1) {
  const p = place(key), us = key === 'c:USA';
  const alt = (us ? 1.15 : p.t === 'state' ? 0.75 : 1.5) * zoomOut;
  world.pointOfView({ lat: (us ? 38 : p.lat) - (narrow() ? 8 * alt : 0), lng: us ? -98.5 : p.lng, altitude: alt * (narrow() ? 1.3 : 1) }, motionMs(1200));
}
function select(key, { fly = true } = {}) {
  if (!place(key)) return;
  if (place(key).t === 'space') return setMode('space');
  if (S.hits) clearSearch();
  if (S.mode === 'space') { S.mode = 'earth'; SP.exit(); }
  S.sel = key;
  world.controls().autoRotate = false;
  if (fly) flyTo(key);
  if (sheetState() === 0) setSheet(1);
  render();
}

// Steps back one level: a place opened from Markets or the briefing returns there, then to the overview.
function overview() {
  if (S.sel) S.sel = null; else S.view = null;
  $('#panel-body').scrollTop = 0;
  if (briefOn()) return showBrief();
  world.pointOfView({ altitude: homeAlt() }, motionMs(1000));
  render();
}

function toggleMarkets() {
  if (marketsOn()) return overview();
  if (S.hits) clearSearch();
  if (S.mode === 'space') { S.mode = 'earth'; SP.exit(); }
  S.sel = null;
  S.view = 'markets';
  world.pointOfView({ altitude: homeAlt() }, motionMs(1000));
  if (sheetState() === 0) setSheet(1);
  $('#panel-body').scrollTop = 0;
  render();
}

function openStory(key, id) {
  S.focus = id;
  select(key);
}

function toggleLinks() {
  S.layers.arcs = !S.layers.arcs;
  persistPrefs();
  render({ panel: false });
}

function setMode(mode) {
  if (S.mode === mode) return;
  S.mode = mode;
  if (mode === 'space') {
    S.sel = S.view = null;
    world.controls().autoRotate = autoRotateEnabled;
    world.pointOfView({ altitude: homeAlt(true) }, motionMs(1200));
    if (sheetState() === 0) setSheet(1);
    render();
    SP.enter();
  } else {
    SP.exit();
    world.pointOfView({ altitude: homeAlt() }, motionMs(1000));
    render();
  }
}

function setDay(d) {
  if (S.view === 'brief') S.view = null; // the briefing spans days, so picking one leaves it
  S.day = d;
  render();
}

document.addEventListener('click', (e) => {
  // Tapping outside an open rail list on a phone closes it.
  if (narrow() && !e.target.closest('.rail-box') && (S.ui.cats || S.ui.layers)) { S.ui.cats = S.ui.layers = false; syncRail(); }
  const t = e.target.closest('[data-day],[data-cat],[data-layer],[data-place],[data-action],[data-mode],[data-sp],[data-share],[data-pin],[data-league],[data-mk],[data-brief],#mk-nav,#keys-btn,#settings-btn,#grip,#cats-btn,#layers-btn');
  if (!t) return;
  if (t.dataset.action === 'retry') return location.reload();
  if (t.id === 'cats-btn') return toggleRail('cats');
  if (t.id === 'layers-btn') return toggleRail('layers');
  if (t.dataset.share) return shareStory(t);
  if (t.dataset.pin) return togglePin(t.dataset.pin);
  if (t.dataset.league) return pickLeague(t);
  if (t.id === 'keys-btn') return showKeys(true);
  if (t.id === 'settings-btn') return showSettings(true);
  if (!S.idx) return; // data still loading
  if (t.id === 'mk-nav' || t.dataset.mk === 'open') return toggleMarkets();
  if (t.dataset.mk) return MK.handle(t.dataset.mk);
  if (t.dataset.brief) return t.dataset.brief === 'open' ? openBrief() : stepBrief(+t.dataset.brief);
  if (t.dataset.layer === 'arcs') return toggleLinks();
  if (t.id === 'grip') return;
  if (t.dataset.day) return setDay(t.dataset.day);
  if (t.dataset.cat) {
    const c = t.dataset.cat;
    if (e.detail === 2) { S.cats = new Set([c]); } else if (S.cats.has(c)) { S.cats.delete(c); } else { S.cats.add(c); }
    if (!S.cats.size) S.cats = new Set(Object.keys(CATS));
    return render();
  }
  if (t.dataset.layer) { S.layers[t.dataset.layer] = !S.layers[t.dataset.layer]; return render({ panel: false }); }
  if (t.dataset.mode) return setMode(t.dataset.mode);
  if (t.dataset.sp) return SP.handle(t.dataset.sp);
  if (t.dataset.place) return select(t.dataset.place);
  if (t.dataset.action === 'overview') return overview();
  if (t.dataset.action === 'clear-search') { clearSearch(); return render(); }
  if (t.dataset.action === 'all-cats') { S.cats = new Set(Object.keys(CATS)); return render(); }
});

// ---------- Phone bottom sheet ----------
// Three heights: peek (collapsed), half, and full. Tap the grip to step through them, or swipe it.
function sheetState() { const p = $('#panel'); return p.classList.contains('collapsed') ? 0 : p.classList.contains('full') ? 2 : 1; }
function setSheet(i) {
  const p = $('#panel');
  p.classList.toggle('collapsed', i === 0);
  p.classList.toggle('full', i === 2);
  const g = $('#grip');
  g.setAttribute('aria-expanded', i > 0);
  g.setAttribute('aria-label', i === 2 ? 'Collapse panel' : 'Expand panel');
  // The full sheet covers the globe, so stop drawing it until the sheet comes back down.
  if (world) i === 2 ? world.pauseAnimation() : world.resumeAnimation();
}
{
  let y0 = null;
  const grip = $('#grip');
  grip.addEventListener('pointerdown', (e) => { y0 = e.clientY; grip.setPointerCapture(e.pointerId); });
  grip.addEventListener('pointerup', (e) => {
    if (y0 == null) return;
    const dy = e.clientY - y0;
    y0 = null;
    const i = sheetState();
    if (dy < -24) setSheet(Math.min(2, i + 1));
    else if (dy > 24) setSheet(Math.max(0, i - 1));
    else setSheet((i + 1) % 3);
  });
  grip.addEventListener('pointercancel', () => { y0 = null; });
  // Keyboard users press Enter/Space on the grip; pointer events don't fire for that.
  grip.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSheet((sheetState() + 1) % 3); } });
}
// The phone keyboard covers half the screen, so searching opens the sheet all the way.
$('#q').addEventListener('focus', () => { if (narrow()) setSheet(2); });

function showKeys(open) {
  $('#keys').hidden = !open;
  inertOthers($('#keys'), open);
  if (open) $('#keys .keys-close').focus();
  else $('#keys-btn').focus();
}
$('#keys').addEventListener('click', (e) => {
  if (e.target.id === 'keys' || e.target.closest('.keys-close')) showKeys(false);
});

// ---------- Settings ----------
// Everything here writes to a single localStorage key; there's no account, so
// "settings" just means "what this browser remembers for next time."
function persistPrefs() {
  savePrefs({ v: PREFS_VERSION, view: S.mode, period: S.day === 'week' ? 'week' : 'today', autoRotate: autoRotateEnabled, cats: [...S.cats], layers: { ...S.layers } });
}
function showSettings(open) {
  if (open) renderSettings();
  $('#settings').hidden = !open;
  inertOthers($('#settings'), open);
  if (open) $('#settings .settings-close').focus();
  else $('#settings-btn').focus();
}
function renderSettings() {
  const mark = (b, on) => { b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); };
  $('#set-view').querySelectorAll('button').forEach((b) => mark(b, b.dataset.val === S.mode));
  const isToday = S.day === S.idx.days.at(-1);
  $('#set-period').querySelectorAll('button').forEach((b) => mark(b, b.dataset.val === 'week' ? S.day === 'week' : isToday));
  $('#set-autorotate').checked = autoRotateEnabled;
  $('#set-cats').innerHTML = Object.entries(CATS).map(([k, c]) => `
    <button class="chip ${S.cats.has(k) ? '' : 'off'}" data-set-cat="${k}" aria-pressed="${S.cats.has(k)}" style="--c:${c.color}"><span class="sw"></span>${c.label}</button>`).join('');
  $('#set-layers').innerHTML = Object.entries({ ...EARTH_LAYERS, ...SPACE_LAYERS }).map(([k, l]) => `
    <button class="chip toggle ${S.layers[k] ? '' : 'off'}" data-set-layer="${k}" aria-pressed="${!!S.layers[k]}" style="--c:${l.color}"><span class="sw"></span>${l.label}</button>`).join('');
  const pins = S.pins.filter((k) => place(k));
  $('#set-pins').innerHTML = pins.length
    ? pins.map((k) => `<button class="chip" data-unpin="${k}" title="Unpin" aria-label="Unpin ${esc(place(k).n)}">${flag(k)} ${esc(place(k).n)}<span class="n">${ICON.close}</span></button>`).join('')
    : '<span class="settings-note">Open a country or state and press ☆ Pin (or P) to keep it at the top of the overview.</span>';
}
function resetSettings() {
  if (S.mode === 'space') setMode('earth');
  S.cats = new Set(Object.keys(CATS));
  S.layers = { ...DEFAULT_LAYERS };
  autoRotateEnabled = !reduceMotion;
  world.controls().autoRotate = autoRotateEnabled;
  setDay(S.idx.days.at(-1));
  try { localStorage.removeItem(PREFS_KEY); } catch {}
  renderSettings();
}
$('#settings').addEventListener('click', (e) => {
  if (e.target.id === 'settings' || e.target.closest('.settings-close')) return showSettings(false);
  const viewBtn = e.target.closest('#set-view button');
  if (viewBtn) { setMode(viewBtn.dataset.val); persistPrefs(); return renderSettings(); }
  const perBtn = e.target.closest('#set-period button');
  if (perBtn) { setDay(perBtn.dataset.val === 'week' ? 'week' : S.idx.days.at(-1)); persistPrefs(); return renderSettings(); }
  const catBtn = e.target.closest('[data-set-cat]');
  if (catBtn) {
    const k = catBtn.dataset.setCat;
    if (S.cats.has(k)) S.cats.delete(k); else S.cats.add(k);
    if (!S.cats.size) S.cats = new Set(Object.keys(CATS));
    render(); persistPrefs(); return renderSettings();
  }
  const layerBtn = e.target.closest('[data-set-layer]');
  if (layerBtn) {
    S.layers[layerBtn.dataset.setLayer] = !S.layers[layerBtn.dataset.setLayer];
    render({ panel: false }); persistPrefs(); return renderSettings();
  }
  const unpin = e.target.closest('[data-unpin]');
  if (unpin) { togglePin(unpin.dataset.unpin); if (!S.sel) renderPanel(); return renderSettings(); }
  if (e.target.id === 'set-reset') return resetSettings();
});
$('#set-autorotate').addEventListener('change', (e) => {
  autoRotateEnabled = e.target.checked;
  world.controls().autoRotate = autoRotateEnabled;
  persistPrefs();
});

let searchTimer;
$('#q').addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(runSearch, 180); });

// Keys that a focused control needs for itself: Space and Enter press it, arrows move within it.
const OWN_KEYS = new Set([' ', 'Enter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);
function stepStory(dir) {
  const list = [...$('#panel-body').querySelectorAll('.story .hl')];
  if (!list.length) return;
  const cur = list.indexOf(document.activeElement);
  const next = list[cur < 0 ? (dir > 0 ? 0 : list.length - 1) : Math.max(0, Math.min(list.length - 1, cur + dir))];
  next.focus({ preventScroll: true });
  next.closest('.story').scrollIntoView({ block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' });
}
document.addEventListener('keydown', (e) => {
  if (e.target.closest?.('input,textarea,select')) {
    // First Esc leaves the box and keeps the results; a second Esc clears the search.
    if (e.key === 'Escape') { e.target.blur(); if (!S.hits && e.target.id === 'q') { clearSearch(); render(); } }
    return;
  }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  // The day buttons keep the arrow keys, since stepping through days is what they're for.
  const ownArrows = e.key.startsWith('Arrow') && e.target.closest?.('.timeline,.brief-nav');
  if (OWN_KEYS.has(e.key) && !ownArrows && e.target.closest?.('button,a,summary,[role=button],[tabindex]')) return;
  // "?" is Shift + / on US keyboards; some keyboards/browsers report key "/" with shiftKey instead.
  const isHelpKey = e.key === '?' || (e.shiftKey && (e.key === '/' || e.code === 'Slash'));
  if (!$('#settings').hidden) {
    if (e.key === 'Escape') { e.preventDefault(); showSettings(false); }
    return;
  }
  if (!$('#keys').hidden) {
    if (e.key === 'Escape' || isHelpKey) { e.preventDefault(); showKeys(false); }
    return;
  }
  if (SP?.disc.isOpen()) {
    if (e.key === 'Escape') { e.preventDefault(); SP.disc.escape(); }
    return;
  }
  if (isHelpKey) { e.preventDefault(); showKeys(true); return; }
  if (e.key === '/') { e.preventDefault(); $('#q').focus(); return; }
  if (!S.idx) return; // data still loading
  if (e.key.toLowerCase() === 'd' && S.mode === 'space') { SP.handle('disc'); return; }
  const days = [...S.idx.days, 'week'];
  const i = days.indexOf(S.day);
  if (briefOn() && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); stepBrief(e.key === 'ArrowLeft' ? -1 : 1, true); }
  else if (e.key === 'ArrowLeft' && i > 0) setDay(days[i - 1]);
  else if (e.key === 'ArrowRight' && i < days.length - 1) setDay(days[i + 1]);
  else if (e.key === 'Escape' && narrow() && (S.ui.cats || S.ui.layers)) { S.ui.cats = S.ui.layers = false; syncRail(); }
  else if (e.key === 'Escape' && S.hits) { clearSearch(); render(); }
  else if (e.key === 'Escape' && S.mode === 'space') setMode('earth');
  else if (e.key === 'Escape' && (S.sel || S.view)) overview();
  else if (e.key.toLowerCase() === 'j') stepStory(1);
  else if (e.key.toLowerCase() === 'k') stepStory(-1);
  else if (e.key.toLowerCase() === 'l' && S.mode === 'earth' && !SMALL) toggleLinks();
  else if (e.key.toLowerCase() === 'm') toggleMarkets();
  else if (e.key.toLowerCase() === 'b') { if (briefOn()) overview(); else openBrief(); }
  else if (e.key.toLowerCase() === 'p' && S.sel) togglePin(S.sel);
});

function writeHash() {
  const h = new URLSearchParams();
  if (S.day !== S.idx.days.at(-1)) h.set('day', S.day);
  if (S.sel) h.set('place', S.sel);
  if (S.mode === 'space') h.set('mode', 'space');
  if (S.view === 'markets' && !S.sel) h.set('view', S.view);
  history.replaceState(null, '', h.toString() ? `#${h}` : location.pathname);
}
function readHash() {
  const h = new URLSearchParams(location.hash.slice(1));
  const d = h.get('day');
  if (d && (d === 'week' || S.idx.days.includes(d))) S.day = d;
  const p = h.get('place');
  if (h.get('view') === 'markets' && MK.ready()) S.view = 'markets';
  if (h.get('story')) { S.focus = h.get('story'); S.focusFromLink = true; }
  if (h.get('mode') === 'space' && !p) return 'x:SPACE';
  return p && place(p) ? p : null;
}

// ---------- Live layers ----------
async function loadLive() {
  const [q, ev] = await Promise.allSettled([getJSON(USGS), getJSON(EONET)]);
  S.liveFailed = [q.status === 'rejected' && 'Earthquakes', ev.status === 'rejected' && 'Fires, storms and volcanoes'].filter(Boolean);
  if (q.status === 'fulfilled') {
    S.quakes = q.value.features.map((f) => ({
      mag: f.properties.mag, place: f.properties.place, time: f.properties.time, url: f.properties.url,
      lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], day: etDay(f.properties.time),
    }));
  }
  if (ev.status === 'fulfilled') {
    const KIND = { wildfires: ['Wildfire', '🔥', '#ff7a2f', 0.16], severeStorms: ['Storm', '🌀', '#6fd3ff', 0.35], volcanoes: ['Volcano', '🌋', '#ff3b3b', 0.4] };
    const seen = new Set();
    for (const e of ev.value.events) {
      const [kind, icon, color, rad] = KIND[e.categories[0].id] || [];
      if (!kind) continue;
      for (const g of e.geometry) {
        if (g.type !== 'Point') continue;
        const day = etDay(Date.parse(g.date));
        const key = `${e.id}|${day}`;
        if (seen.has(key)) continue;
        seen.add(key);
        S.events.push({ title: e.title, kind, icon, color, rad, day, lng: g.coordinates[0], lat: g.coordinates[1] });
      }
    }
  }
  // Quakes and fires only feed the Earth overview; re-rendering any other panel would just reset its scroll.
  render({ panel: !S.sel && S.mode === 'earth' && S.view !== 'brief' });
}


// ---------- Analytics ----------
// Cookie-free page counts via GoatCounter, only when a code is set in index.html.
const gcCode = document.querySelector('meta[name=goatcounter]')?.content.trim();
const localHost = /^(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(location.hostname);
if (gcCode && /^[\w-]+$/.test(gcCode) && !localHost) {
  const sc = Object.assign(document.createElement('script'), { async: true, src: 'https://gc.zgo.at/count.js' });
  sc.dataset.goatcounter = `https://${gcCode}.goatcounter.com/count`;
  document.head.append(sc);
}

// A tab left open keeps showing the news it loaded. On return after half an hour away, reload if a
// newer refresh is out; the address holds the open place, day and view.
let leftAt = 0;
document.addEventListener('visibilitychange', async () => {
  if (document.hidden) { leftAt = Date.now(); return; }
  if (!S.idx || !leftAt || Date.now() - leftAt < 30 * 60e3 || S.hits) return;
  const idx = await getJSON('data/index.json', { cache: 'no-cache' }).catch(() => null);
  if (idx && idx.generated !== S.idx.generated) location.reload();
});

// ---------- Boot ----------
async function main() {
  const [idx, wt, ut, up, mk] = await Promise.all([
    getJSON('data/index.json', { cache: 'no-cache' }), getJSON(WORLD_TOPO), getJSON(US_TOPO),
    getJSON('data/upcoming.json', { cache: 'no-cache' }).catch(() => null),
    getJSON('data/markets.json', { cache: 'no-cache' }).catch(() => null),
  ]);
  S.idx = idx;
  if (up) { S.upcoming = up.events || []; S.upcomingDays = daysUntil(up.to); buildUpMarkers(); }
  trackVisit(idx.generated);
  S.day = savedPrefs?.period === 'week' ? 'week' : idx.days.at(-1);
  const countries = feature(wt, wt.objects.countries).features
    .filter((f) => f.id !== '840' && f.properties.name !== 'Antarctica')
    .map((f) => Object.assign(f, { key: idx.poly[f.id] }));
  const states = feature(ut, ut.objects.states).features
    .map((f) => Object.assign(f, { key: idx.poly[`us${f.id}`], isState: true }));
  polys = [...countries, ...states];

  const gen = new Date(idx.generated);
  $('#meta').textContent = `Updated ${gen.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, ${gen.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })} · ${idx.stories.toLocaleString()} stories`;

  initGlobe();
  // Shared borders once each. The U.S. is left to the finer state outlines.
  const skip = (g) => g.id === '840' || g.properties.name === 'Antarctica';
  earth.setPlaces(polys,
    mesh(wt, wt.objects.countries, (a, b) => !skip(a) && !skip(b)).coordinates,
    mesh(ut, ut.objects.states).coordinates);
  SP = createSpace({ world, S, esc, timeLabel, dayLabel, selDays, periodLabel, storyList, loadDay, polys, render, upcomingRows, liveUpcoming, applyFocus, announce, inertOthers, ICON });
  MK = createMarkets({ esc, place, flag, timeLabel, dayLabel, etDay, redraw: drawMarkets, ICON });
  MK.setData(mk);
  $('#mk-nav').hidden = !MK.ready();
  for (const t of ['pointermove', 'pointerdown', 'pointerout']) $('#panel-body').addEventListener(t, MK.hover);
  const initial = readHash();
  setSheet(narrow() ? 0 : 1);
  if (initial) select(initial);
  else if (savedPrefs?.view === 'space') setMode('space');
  else render();
  if (S.view && sheetState() === 0) setSheet(1);
  centerGlobe(); // the rail has its real width now
  setTimeout(() => $('#loading').classList.add('done'), 600);
  loadLive();
  SP.load().then(() => { if (S.mode === 'earth' && !S.sel && !S.hits && S.view !== 'brief') renderPanel(); });
}

main().catch((err) => {
  console.error(err);
  $('#loading').innerHTML = '<span>Couldn’t load this week’s news. Check your connection, then</span><button class="retry" data-action="retry">Try again</button>';
  $('#loading .retry').focus();
});
