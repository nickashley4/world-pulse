// The planet itself: surface shader, atmosphere, stars, country fills and borders, and place names.
// Everything here is a handful of draw calls. Country fills come from a lookup map (which country is
// at each point) plus a small palette, so recolouring or hovering never re-uploads a big texture.
import * as THREE from 'three';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { geoEquirectangular, geoInterpolate, geoDistance, geoPath } from 'd3-geo';

const R = 100; // globe.gl's globe radius
const RAD = Math.PI / 180;

export function toVec(lat, lng, r = 1) {
  const phi = (90 - lat) * RAD, th = (90 - lng) * RAD;
  return new THREE.Vector3(r * Math.sin(phi) * Math.cos(th), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(th));
}

function sunLatLng(date = new Date()) {
  const d = date.getTime() / 864e5 + 2440587.5 - 2451545.0;
  const g = (357.529 + 0.98560028 * d) * RAD, q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD, e = (23.439 - 0.00000036 * d) * RAD;
  const dec = Math.asin(Math.sin(e) * Math.sin(L));
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)) / RAD;
  const gmst = (18.697374558 + 24.06570982441908 * d) % 24;
  return [dec / RAD, ((ra - gmst * 15 + 540) % 360) - 180];
}

// Which feature covers each point of an equirectangular map: 0 for open water, else index + 1.
// Filled by hand, not on a canvas, because edge smoothing and anti-fingerprinting noise corrupt the numbers.
function rasterize(polys, W, H) {
  const map = new Uint8Array(W * H);
  const proj = geoEquirectangular().scale(W / (2 * Math.PI)).translate([W / 2, H / 2]);
  polys.forEach((f, n) => {
    const rows = new Map();
    let sx, sy, px, py;
    const edge = (x0, y0, x1, y1) => {
      if (y0 === y1) return;
      if (y0 > y1) [x0, y0, x1, y1] = [x1, y1, x0, y0];
      for (let y = Math.max(0, Math.ceil(y0 - 0.5)); y < H && y + 0.5 < y1; y++) {
        if (!rows.has(y)) rows.set(y, []);
        rows.get(y).push(x0 + ((y + 0.5 - y0) / (y1 - y0)) * (x1 - x0));
      }
    };
    geoPath(proj, {
      beginPath() {}, arc() {},
      moveTo(x, y) { sx = px = x; sy = py = y; },
      lineTo(x, y) { edge(px, py, x, y); px = x; py = y; },
      closePath() { edge(px, py, sx, sy); px = sx; py = sy; },
    })(f);
    for (const [y, xs] of rows) {
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        map.fill(n + 1, y * W + Math.max(0, Math.ceil(xs[i] - 0.5)), y * W + Math.min(W, Math.ceil(xs[i + 1] - 0.5)));
      }
    }
  });
  return map;
}

// Lines on the sphere, with long edges split so they follow the curve.
function linePositions(lines, r) {
  const out = [];
  for (const line of lines) {
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i];
      if (Math.abs(a[0]) > 179.9 && Math.abs(b[0]) > 179.9) continue; // map-edge seam, not a border
      const n = Math.max(1, Math.ceil(geoDistance(a, b) / (1.5 * RAD))), at = geoInterpolate(a, b);
      let p = toVec(a[1], a[0], r);
      for (let k = 1; k <= n; k++) {
        const c = k === n ? b : at(k / n), q = toVec(c[1], c[0], r);
        out.push(p.x, p.y, p.z, q.x, q.y, q.z);
        p = q;
      }
    }
  }
  return out;
}
const ringsOf = (f) => (f.geometry.type === 'Polygon' ? f.geometry.coordinates : f.geometry.coordinates.flat());

const SURFACE_VERT = `
  varying vec3 vN; varying vec3 vW; varying vec2 vUv;
  void main() {
    vN = normalize(mat3(modelMatrix) * normal); vUv = uv;
    vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;
const SURFACE_FRAG = `
  uniform sampler2D dayTex, nightTex, heightTex, waterTex, cloudTex, palette;
  uniform highp sampler2D idTex;
  uniform vec3 sunDir; uniform float nightOn, cloudsOn, drift; uniform vec2 idSize;
  varying vec3 vN; varying vec3 vW; varying vec2 vUv;

  vec4 tintAt(ivec2 p) {
    p.x = (p.x + int(idSize.x)) % int(idSize.x);
    p.y = clamp(p.y, 0, int(idSize.y) - 1);
    vec4 c = texelFetch(palette, ivec2(int(texelFetch(idTex, p, 0).r * 255.0 + 0.5), 0), 0);
    return vec4(c.rgb * c.a, c.a);
  }
  // Blend the four nearest map cells so fills have smooth edges.
  vec4 tint(vec3 n) {
    float lng = 1.5707963 - atan(n.z, n.x);
    vec2 p = vec2(fract(lng / 6.2831853 + 0.5), acos(clamp(n.y, -1.0, 1.0)) / 3.1415927) * idSize - 0.5;
    ivec2 i = ivec2(floor(p)); vec2 f = fract(p);
    return mix(mix(tintAt(i), tintAt(i + ivec2(1, 0)), f.x), mix(tintAt(i + ivec2(0, 1)), tintAt(i + ivec2(1, 1)), f.x), f.y);
  }

  void main() {
    vec3 N = normalize(vN), V = normalize(cameraPosition - vW);
    vec3 E = normalize(vec3(N.z, 0.0, -N.x) + vec3(1e-5, 0.0, 0.0)), U = cross(N, E);
    // With day/night off, light the globe from over the viewer's shoulder.
    vec3 C = normalize(cameraPosition);
    vec3 S = normalize(nightOn > 0.5 ? sunDir : C + 0.7 * normalize(cross(C, vec3(0.0, 1.0, 0.0))) + vec3(0.0, 0.7, 0.0));
    float i = dot(N, S);
    float day = mix(1.0, smoothstep(-0.14, 0.2, i), nightOn);

    vec2 t = vec2(1.0 / 2048.0, 1.0 / 1024.0);
    float dE = texture2D(heightTex, vUv + vec2(t.x, 0.0)).r - texture2D(heightTex, vUv - vec2(t.x, 0.0)).r;
    float dU = texture2D(heightTex, vUv + vec2(0.0, t.y)).r - texture2D(heightTex, vUv - vec2(0.0, t.y)).r;
    float cosLat = max(0.25, sqrt(1.0 - N.y * N.y));
    vec3 B = normalize(N - 4.0 * (E * dE / cosLat + U * dU));
    float relief = clamp(dot(B, S) - i, -0.45, 0.45);
    float water = texture2D(waterTex, vUv).r;

    vec3 dayC = texture2D(dayTex, vUv).rgb * (0.62 + 0.24 * max(i, 0.0)) * (1.0 + 1.5 * relief);
    dayC += water * vec3(0.01, 0.04, 0.075) * max(i, 0.0);
    vec3 H = normalize(S + V);
    float spec = max(dot(N, H), 0.0);
    dayC += water * smoothstep(0.0, 0.3, i) * (vec3(1.0, 0.86, 0.66) * pow(spec, 90.0) * 0.26 + vec3(0.45, 0.62, 0.85) * pow(spec, 14.0) * 0.16);

    vec3 n = texture2D(nightTex, vUv).rgb;
    float lights = smoothstep(0.22, 0.85, n.r);
    vec3 nightC = n * 1.25 + vec3(0.012, 0.018, 0.04) + vec3(1.0, 0.68, 0.32) * lights * 0.55;
    nightC *= 1.0 + 0.8 * clamp(dot(B, C) - dot(N, C), -0.4, 0.4);

    #ifdef CLOUDS
    vec2 cu = vUv + vec2(drift, 0.0);
    vec2 toSun = vec2(dot(S, E) / cosLat, dot(S, U) * 2.0) * 0.0016;
    float cloud = pow(texture2D(cloudTex, cu).r, 1.4) * cloudsOn;
    float shade = pow(texture2D(cloudTex, cu + toSun).r, 1.4) * cloudsOn;
    dayC = mix(dayC * (1.0 - 0.3 * shade), vec3(0.8, 0.85, 0.92) * (0.4 + 0.6 * max(i, 0.0)), cloud * 0.48);
    nightC = mix(nightC, vec3(0.05, 0.065, 0.1), cloud * 0.4);
    #endif

    vec3 col = mix(nightC, dayC, day);
    // Sunset band: warm on the lit side, fading to rose just past the edge of night.
    col += (vec3(0.55, 0.24, 0.07) * exp(-pow((i - 0.05) / 0.075, 2.0)) + vec3(0.2, 0.05, 0.12) * exp(-pow((i + 0.06) / 0.06, 2.0))) * 0.24 * nightOn;

    vec4 k = tint(N);
    col = col * (1.0 - k.a) + k.rgb;
    // Air thickens toward the edge of the disc.
    float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0);
    col += vec3(0.24, 0.5, 1.0) * rim * (0.1 + 0.6 * day);
    gl_FragColor = vec4(col, 1.0);
  }`;

const AIR_FRAG = `
  uniform vec3 sunDir; uniform float nightOn; varying vec3 vW;
  void main() {
    vec3 d = normalize(vW - cameraPosition);
    vec3 p = cameraPosition - d * dot(cameraPosition, d); // where the view ray passes closest to the planet
    float h = (length(p) - ${R}.0) / 15.0;
    if (h > 1.0) discard;
    float s = mix(1.0, dot(normalize(p), sunDir), nightOn);
    float day = smoothstep(-0.3, 0.45, s);
    float a = exp(-max(h, 0.0) * 4.5) * (1.0 - h);
    vec3 c = mix(vec3(0.16, 0.32, 0.8), vec3(0.36, 0.66, 1.0), day) * (0.13 + 0.87 * day);
    c += vec3(0.9, 0.36, 0.14) * exp(-pow((s - 0.02) / 0.13, 2.0)) * exp(-max(h, 0.0) * 9.0) * 0.45 * nightOn;
    gl_FragColor = vec4(c * a, 1.0);
  }`;

export function createEarth({ textures, small, reduceMotion, onFrame }) {
  const loader = new THREE.TextureLoader();
  const load = (url, { gray = false } = {}) => {
    const t = loader.load(url);
    t.wrapS = THREE.RepeatWrapping;
    t.anisotropy = small ? 2 : 8;
    if (gray) t.format = THREE.RedFormat; // one byte per pixel instead of four
    return t;
  };
  const paletteData = new Uint8Array(256 * 4);
  const palette = new THREE.DataTexture(paletteData, 256, 1);
  const [W, H] = small ? [2048, 1024] : [4096, 2048];
  let ids = null, polys = [];
  const area = new Map(); // place key -> size on the map, in square degrees
  const uniforms = {
    dayTex: { value: load(textures.day) }, nightTex: { value: load(textures.night) },
    heightTex: { value: load(textures.height, { gray: true }) }, waterTex: { value: load(textures.water, { gray: true }) },
    cloudTex: { value: small ? null : load(textures.clouds, { gray: true }) },
    palette: { value: palette }, idTex: { value: null }, idSize: { value: new THREE.Vector2(W, H) },
    sunDir: { value: toVec(...sunLatLng()) }, nightOn: { value: 1 }, cloudsOn: { value: 1 }, drift: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({ defines: small ? {} : { CLOUDS: '' }, uniforms, vertexShader: SURFACE_VERT, fragmentShader: SURFACE_FRAG });
  setInterval(() => uniforms.sunDir.value.copy(toVec(...sunLatLng())), 60000);

  const group = new THREE.Group();
  const add = (o, order = 0) => { o.renderOrder = order; o.frustumCulled = false; group.add(o); return o; };
  const px = { value: 1 };

  // ---------- Atmosphere ----------
  const air = add(new THREE.Mesh(new THREE.SphereGeometry(R + 16, 64, 48), new THREE.ShaderMaterial({
    uniforms: { sunDir: uniforms.sunDir, nightOn: uniforms.nightOn },
    vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: AIR_FRAG, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  })), -1);
  air.onBeforeRender = (renderer, scene, camera) => {
    px.value = renderer.getPixelRatio();
    if (!reduceMotion) uniforms.drift.value = (performance.now() / 1000 / 2400) % 1; // one lap in 40 minutes
    onFrame?.(camera);
  };

  // ---------- Stars ----------
  {
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const n = small ? 2600 : 6500, pos = [], look = [];
    const pole = new THREE.Vector3(0.45, 0.6, -0.66).normalize();
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3();
      do v.set(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1); while (v.lengthSq() > 1 || v.lengthSq() < 0.01);
      v.normalize();
      const band = i % 5 < 2; // two in five sit in a faint Milky Way band
      if (band) v.addScaledVector(pole, -v.dot(pole) * (0.72 + 0.28 * rnd())).normalize();
      pos.push(v.x * 40000, v.y * 40000, v.z * 40000);
      const m = rnd() ** (band ? 14 : 7); // many faint stars, few bright ones
      look.push(1 + 2.2 * m, 0.22 + 0.78 * m, rnd());
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('look', new THREE.Float32BufferAttribute(look, 3));
    add(new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { px }, transparent: true, depthWrite: false,
      vertexShader: `uniform float px; attribute vec3 look; varying vec4 vC;
        void main() {
          vC = vec4(mix(vec3(0.7, 0.8, 1.0), vec3(1.0, 0.88, 0.74), look.z), look.y);
          gl_PointSize = max(1.5, look.x * px); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `varying vec4 vC; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vC.rgb, vC.a * smoothstep(1.0, 0.3, d)); }`,
    })), -2);
  }

  // ---------- Countries ----------
  function setPlaces(features, countryLines, stateLines) {
    polys = features;
    ids = rasterize(polys, W, H);
    const cells = new Uint32Array(256);
    for (const id of ids) cells[id]++;
    const perDegree = (W / 360) ** 2;
    polys.forEach((f, i) => { if (f.key) area.set(f.key, (area.get(f.key) || 0) + cells[i + 1] / perDegree); });
    const t = new THREE.DataTexture(ids, W, H, THREE.RedFormat);
    t.needsUpdate = true;
    uniforms.idTex.value = t;
    for (const [lines, opacity] of [[countryLines, 0.42], [stateLines, 0.26]]) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(linePositions(lines, R * 1.0015), 3));
      add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xaacdff, transparent: true, opacity, depthWrite: false })), 1);
    }
  }
  function placeAt(lat, lng) {
    if (!ids) return undefined;
    const x = Math.floor(((((lng + 180) % 360) + 360) % 360) / 360 * W), y = Math.min(H - 1, Math.floor(((90 - lat) / 180) * H));
    return polys[ids[y * W + Math.min(W - 1, x)] - 1];
  }
  // color(f) returns an rgba() string, the same format the rest of the app uses.
  function paint(color) {
    polys.forEach((f, i) => {
      const [r, g, b, a = 1] = color(f).match(/[\d.]+/g).map(Number);
      paletteData.set([r, g, b, Math.round(a * 255)], (i + 1) * 4);
    });
    palette.needsUpdate = true;
  }
  // Thick outlines for the open place and pinned places: [{ f, color, width }].
  let outlines = [], outlineKey = '';
  const shapes = new Map(); // outline geometry is kept, since hovering asks for the same ones repeatedly
  function outline(list) {
    const key = list.map((o) => `${polys.indexOf(o.f)}${o.color}${o.opacity}`).join();
    if (key === outlineKey) return;
    outlineKey = key;
    for (const o of outlines) { group.remove(o); o.material.dispose(); }
    outlines = list.map(({ f, color, width, opacity = 0.92 }) => {
      if (!shapes.has(f)) shapes.set(f, new LineSegmentsGeometry().setPositions(linePositions(ringsOf(f), R * 1.002)));
      const g = shapes.get(f);
      const l = add(new LineSegments2(g, new LineMaterial({ color, linewidth: width, transparent: true, opacity, depthWrite: false })), 2);
      l.raycast = () => {};
      return l;
    });
  }

  // ---------- Place names ----------
  // Plain HTML text laid over the globe. It ignores the pointer, so a drag that starts on a name still
  // turns the globe; labelAt() finds the name under a click instead.
  const layer = Object.assign(document.createElement('div'), { className: 'place-names' });
  layer.setAttribute('aria-hidden', 'true');
  const tmp = new THREE.Vector3();
  let labels = new Map(), spots = [], picked = 0;
  // [{ key, name, lat, lng, rank, near, far, always }]: rank orders them; near/far is the camera range they show in.
  function setLabels(list) {
    const next = new Map();
    for (const p of list) {
      let l = labels.get(p.key);
      if (!l) {
        l = { el: document.createElement('span'), on: false };
        l.el.textContent = p.name;
        layer.append(l.el);
      }
      labels.delete(p.key);
      next.set(p.key, Object.assign(l, p, { dir: toVec(p.lat, p.lng) }));
    }
    for (const l of labels.values()) l.el.remove();
    labels = next;
    spots = [...labels.values()];
    for (const l of spots) if (!l.w) l.w = l.el.offsetWidth; // measured together, after all are in place
    picked = 0;
  }
  // Runs every frame. Positions always follow the globe; which names fit is only worked out a few times a second.
  function updateLabels(camera, w, h, bounds, blocks) {
    const dist = camera.position.length(), alt = dist / R - 1;
    for (const l of spots) {
      l.front = l.dir.dot(camera.position) / dist - R / dist; // above 0 on the visible side
      if (l.front < 0) continue;
      tmp.copy(l.dir).multiplyScalar(R * 1.002).project(camera);
      l.x = (tmp.x + 1) / 2 * w; l.y = (1 - tmp.y) / 2 * h;
    }
    const now = performance.now();
    if (now - picked > 250) {
      picked = now;
      const taken = blocks.map(({ lat, lng }) => {
        tmp.copy(toVec(lat, lng, R)).project(camera);
        const x = (tmp.x + 1) / 2 * w, y = (1 - tmp.y) / 2 * h;
        return [x - 48, y - 16, x + 48, y + 16];
      });
      const max = small ? 10 : alt > 1.3 ? 16 : 30;
      let shown = 0;
      // Names already up get a head start, so near-ties don't flicker as the globe turns.
      for (const l of [...spots].sort((a, b) => (b.always - a.always) || (b.rank * (b.on ? 1.3 : 1) - a.rank * (a.on ? 1.3 : 1)))) {
        const box = [l.x - l.w / 2 - 7, l.y - 11, l.x + l.w / 2 + 7, l.y + 11];
        l.on = l.front > 0.1 && shown < max && (l.always || (alt >= l.near && alt < l.far))
          && box[0] > bounds[0] && box[2] < bounds[1]
          && !taken.some((t) => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1]);
        if (l.on) { shown++; taken.push(box); }
        l.el.classList.toggle('on', l.on);
      }
    }
    for (const l of spots) if (l.front >= 0) l.el.style.transform = `translate(${(l.x - l.w / 2).toFixed(1)}px, ${(l.y - 8).toFixed(1)}px)`;
  }
  const labelAt = (x, y) => spots.find((l) => l.on && Math.abs(x - l.x) < l.w / 2 + 6 && Math.abs(y - l.y) < 12) || null;
  // Places too small to point at (Israel, Rhode Island) or missing from the map (Singapore) catch a near miss.
  function smallAt(x, y, reach, missingOnly) {
    let best = null, bestD = reach;
    for (const l of spots) {
      if (l.front < 0.02 || (missingOnly ? area.has(l.key) : area.get(l.key) > 6)) continue;
      const d = Math.hypot(l.x - x, l.y - y);
      if (d < bestD) { best = l; bestD = d; }
    }
    return best;
  }
  let hovered = null;
  function highlight(key) {
    if (key === hovered) return;
    labels.get(hovered)?.el.classList.remove('hot');
    labels.get(key)?.el.classList.add('hot');
    hovered = key;
  }

  return { material, group, uniforms, setPlaces, placeAt, paint, outline, layer, setLabels, updateLabels, labelAt, smallAt, highlight };
}
