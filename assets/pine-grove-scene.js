// Pine Grove Cottages and its surroundings, in metres.
// World axes: +x east, +y up, +z south. Site data is [east, north] from the address point.
(async () => {
  const D = window.PINE_GROVE, $ = (id) => document.getElementById(id);
  const say = (t) => { $("loading").textContent = t; return new Promise((r) => setTimeout(r, 30)); };
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const kit = await RenderKit.start({ container: $("canvas-container"), fov: 55, near: 0.25, far: 16000, trace: false, bloom: 0.05, vignette: 0.16, gi: { radius: 3, thickness: 0.6, intensity: 1.6, ao: 0.9 }, onStatus: RenderKit.bindStatus($("stat-render")) });
  const { THREE, TSL, scene, camera, renderer } = kit, V3 = THREE.Vector3;
  const { mergeGeometries, mergeVertices } = await import("three/addons/utils/BufferGeometryUtils.js");

  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const range = (a, b) => a + (b - a) * rnd();
  const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ─── Heights ───────────────────────────────────────────────────────────────────────────────
  const ints = (s) => new Int16Array(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer);
  function heightGrid(g, scale) {
    const h = ints(g.h), w = (g.x1 - g.x0) / g.step + 1;
    return { ...g, h, w, rows: h.length / w, at: (i, j) => h[i * w + j] / scale };
  }
  const near = heightGrid(D.near, 100), mid = heightGrid(D.mid, 100), far = heightGrid(D.far, 50);
  const inside = (g, e, n, m = 0) => e >= g.x0 + m && e <= g.x1 - m && n >= g.y0 + m && n <= g.y1 - m;
  // Same triangles as the mesh, so anything placed with this sits exactly on the ground.
  function sample(g, e, n) {
    const c = clamp((e - g.x0) / g.step, 0, g.w - 1.0001), r = clamp((g.y1 - n) / g.step, 0, g.rows - 1.0001);
    const j = Math.floor(c), i = Math.floor(r), u = c - j, v = r - i;
    const a = g.at(i, j), b = g.at(i, j + 1), d = g.at(i + 1, j), f = g.at(i + 1, j + 1);
    return u + v < 1 ? a + (b - a) * u + (d - a) * v : f + (d - f) * (1 - u) + (b - f) * (1 - v);
  }
  const groundY = (e, n) => sample(inside(near, e, n) ? near : inside(mid, e, n) ? mid : far, e, n);
  const SEA = 0.4;

  // The elevation data smears the bank beside the garage across the pavement. In the photos the apron is
  // level at the garage door and a stone wall holds the bank, so grade it. X runs seaward, Z away from the wall.
  const WING = { at: [-36.7, -5.2], y: groundY(-36.7, -5.2), apron: (X) => (X < -3.2 ? 0.16 : 0.16 - 0.36 * clamp((X + 3.2) / 10.2, 0, 1)) };
  for (let i = 0; i < near.rows; i++)
    for (let j = 0; j < near.w; j++) {
      const e = near.x0 + j * near.step - WING.at[0], n = near.y1 - i * near.step - WING.at[1], X = e * 0.788 - n * 0.615, Z = -e * 0.615 - n * 0.788;
      const k = clamp((X + 8.9) / 1.2, 0, 1) * clamp((11.5 - X) / 3.5, 0, 1) * clamp((Z - 0.5) / 1.5, 0, 1) * clamp((12 - Z) / 5, 0, 1);
      if (k > 0) near.h[i * near.w + j] = Math.round(lerp(near.at(i, j), WING.y + WING.apron(X), k) * 100);
    }

  // ─── Site plan, from the drone photos ──────────────────────────────────────────────────────
  const ROAD = [0.615, 0.788]; // unit vector along Route 1, toward Lincolnville Beach
  const SEAWARD = [0.788, -0.615];
  const YAW = -0.6625; // turns a building's local +x seaward
  const PLAN = {
    asphalt: { poly: [[-33, -12.5], [-45, -5.5], [-48, -13], [-50.5, -21], [-54, -26], [-52.5, -32], [-44, -32.5], [-41, -34], [-32.5, -20.5]],
      lines: [[[[6, -20], [-3, -24], [-10, -24], [-20, -19], [-30, -15.5], [-38, -14]], 5.6], [[[-47, -30], [-51, -36], [-55, -41.5]], 5], [[[-50, -25], [-58, -22.5], [-64, -26], [-67.5, -31]], 7], [[[-57, -21], [-60, -14], [-61.5, -8], [-66.5, -1]], 5.2]] },
    gravel: [[[[-60, -12], [-57, -8.2], [-53.7, -4.5], [-50.5, 0.6], [-49.2, 3.5], [-48.2, 6.4], [-47.1, 9.4], [-45.8, 12.2], [-44.2, 14.8], [-40.4, 19.4], [-36.6, 24.0], [-33.9, 29.6], [-31.1, 35.0], [-29.6, 37.6]], 3.4], [[[-67, -30], [-70, -36], [-72.5, -42]], 6]],
    lawns: [[[-32, -21.5], [-26, -17.8], [-16.5, -22], [-9, -28.5], [-37, -64], [-49, -58], [-52, -45], [-42, -35]], [[-54, -28.5], [-52, -32], [-57.5, -40], [-64, -36], [-60, -29]],
      [[-27.9, 14], [-21.7, 9.9], [-19, 2], [-29, -3], [-37, 2.5]], [[-12, 27], [-14, 13], [-19, 3], [-23, -12], [-29, -14.5], [-18, -14.3], [-6, -21], [13, 3], [4, 12]], [[-58, 1], [-55, -5], [-49.5, 4.5], [-54, 6]]],
    clearing: [[-72, 45], [-82, 41], [-88, 30], [-91, 20], [-92, 8], [-86, 12], [-79.5, 27], [-75, 37]],
    trail: [[-29, 39], [-35, 46], [-46, 50], [-58, 50], [-67, 47], [-74, 41]],
    needles: [[[-66, -4], [-61, -14], [-60, -24], [-66, -29], [-71, -44], [-86, -44], [-80, -10]]]
  };
  const inPoly = (P, e, n) => {
    let c = false;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i][1] > n !== P[j][1] > n && e < ((P[j][0] - P[i][0]) * (n - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) c = !c;
    return c;
  };
  const toSeg = (P, e, n) => {
    let m = 1e9;
    for (let i = 1; i < P.length; i++) {
      const [ax, ay] = P[i - 1], dx = P[i][0] - ax, dy = P[i][1] - ay, t = clamp(((e - ax) * dx + (n - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
      m = Math.min(m, Math.hypot(e - ax - dx * t, n - ay - dy * t));
    }
    return m;
  };

  const deckLog = { depth: 2.4, width: 5.2, mat: "stain", stairs: "z-" };
  const COTTAGES = [
    { no: 3, name: "Beech Hill", type: "STUDIO · LOG CABIN", at: [-78.6, -36.2], L: 6, W: 5, siding: "log", roof: "oldRoof", deck: deckLog, windows: [["z-", 1.2], ["z+", 1.5], ["z+", -1.8]], desc: "Position matched to aerial photos." },
    { no: 4, name: "Lily Pond", type: "STUDIO · LOG CABIN", at: [-76.2, -28.4], L: 6, W: 5, siding: "log", roof: "oldRoof", deck: deckLog, windows: [["z-", 1.2], ["z+", 1.5], ["z+", -1.8]], desc: "Position matched to aerial photos." },
    { no: 5, name: "Fernalds Neck", type: "STUDIO · LOG CABIN", at: [-73.6, -20], L: 6.2, W: 5.2, siding: "log", roof: "oldRoof", deck: deckLog, windows: [["z-", 1.2], ["z+", 1.5], ["z+", -1.8]], desc: "Position matched to aerial photos." },
    { no: 6, name: "Murray Hill", type: "STUDIO · LOG, GREY FRONT", at: [-67.8, -10.2], L: 6.2, W: 4.8, siding: "log", front: "clap", roof: "oldRoof", deck: { depth: 2, width: 4.8, stairs: "z-" }, windows: [["z+", 1.2], ["z-", 1.2], ["z-", -2.3, 0.6, 0.8]], desc: "Position matched to aerial photos." },
    { no: 7, name: "Moose Point", type: "1 BEDROOM", at: [-62.8, 3.3], L: 9.6, W: 5.6, raise: 1.1, doorAt: ["z+", 1.2], deck: { depth: 3, width: 7.1, off: 0.55, skirt: "white", landing: 0.6 }, windows: [["z+", 3.2], ["z+", -0.9, 0.7, 0.8], ["z-", 2.2], ["z-", -0.9, 0.7, 0.8], ["z-", -3.3]], desc: "The highest deck, facing the bay." },
    { no: 8, name: "Bald Rock Mountain", type: "2 BEDROOM", at: [-50.7, 18.5], L: 6.6, W: 6.4, raise: 0.5, door: 1.6, wins: [-1.9, -0.2], deck: { side: "z+", depth: 3, width: 5, shift: 1.1, exit: 1 }, windows: [["x+", -1.3], ["x+", 1.3], ["x-", -0.35], ["x-", 0.75], ["z-", -1.7], ["z-", 1.6]], desc: "Position matched to aerial photos." },
    { no: 9, hinge: 1, name: "Mount Megunticook", type: "2 BEDROOM", at: [-43.5, 26.9], L: 8.6, W: 5, turn: Math.PI / 2, door: 1.1, wins: [-2.7, -0.6, 3.2], deck: { side: "z+", depth: 2.3, width: 4.6, shift: -0.3, exit: -1, inner: true }, windows: [["x-", -1.2], ["x-", 1.2], ["z-", -1], ["z-", 3], ["x+", 0.6]], desc: "Position estimated from ground photos and the slope: trees hide it from the air." },
    { no: 10, hinge: 1, name: "Tanglewood", type: "1 BEDROOM", at: [-58.2, -47.3], L: 8, W: 4.6, turn: Math.PI, raise: 0.7, deck: { side: "z+", depth: 2.2, width: 7.4, mat: "greyDeck", shade: "sand" }, windows: [["x+", 0], ["z-", -0.6], ["z-", 2.8]], desc: "Beside the parking lot." },
    { no: 11, name: "Maiden Cliff", type: "STUDIO", at: [-23.6, 35.4], L: 6, W: 6, turn: Math.PI, raise: 0.25, rise: 1.5, windows: [["x-", -0.95, 0.7, 0.9], ["z+", 1.6]], desc: "Ground-level patio, nearest the owner's yard." }
  ];
  for (const c of COTTAGES) c.floor = groundY(...c.at) + (c.raise ?? 0.9);
  const HOUSE = { at: [-25.9, -4.7], yaw: YAW + Math.PI / 2 };
  HOUSE.y = groundY(...HOUSE.at) + 0.55;
  // Keep the ground under each building below its floor
  for (const [at, yaw, X0, X1, Z0, Z1, top] of [...COTTAGES.map((c) => [c.at, YAW + (c.turn || 0), -c.L / 2, c.L / 2, -c.W / 2, c.W / 2, c.floor - Math.min(0.35, (c.raise ?? 0.9) * 0.6)]), [HOUSE.at, HOUSE.yaw, -5.3, 5.3, -3.7, 6.5, HOUSE.y - 0.35]])
    for (let i = 0; i < near.rows; i++)
      for (let j = 0; j < near.w; j++) {
        const e = near.x0 + j * near.step - at[0], n = near.y1 - i * near.step - at[1], X = e * Math.cos(yaw) + n * Math.sin(yaw), Z = e * Math.sin(yaw) - n * Math.cos(yaw);
        if (X > X0 - 0.75 && X < X1 + 0.75 && Z > Z0 - 0.75 && Z < Z1 + 0.75 && near.at(i, j) > top) near.h[i * near.w + j] = Math.floor(top * 100);
      }

  // ─── Light and sky ─────────────────────────────────────────────────────────────────────────
  await say("RAISING THE SKY");
  const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  const noise = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
    return lerp(lerp(hash(i, j), hash(i + 1, j), a), lerp(hash(i, j + 1), hash(i + 1, j + 1), a), b);
  };
  const fbm = (x, y, o = 5) => { let s = 0, a = 0.5; for (let k = 0; k < o; k++) { s += a * noise(x, y); x = x * 2.03 + 17; y = y * 2.03 + 9; a /= 2; } return s; };
  const SUN = { az: (158 * Math.PI) / 180, el: (50 * Math.PI) / 180 };
  const sunDir = new V3(Math.sin(SUN.az) * Math.cos(SUN.el), Math.sin(SUN.el), -Math.cos(SUN.az) * Math.cos(SUN.el));
  const sky = kit.envFrom(1536, 768, (d) => {
    const y = d.y;
    if (y < -0.02) return [0.16, 0.2, 0.17];
    const h = Math.pow(1 - clamp(y, 0, 1), 3.2), s = Math.max(0, d.dot(sunDir));
    const c = [lerp(0.13, 0.62, h), lerp(0.3, 0.78, h), lerp(0.74, 0.95, h)];
    if (y > 0.015) {
      const k = 1 / (y + 0.12), n = fbm(d.x * k * 1.5 + 4, d.z * k * 1.5 + 8), m = clamp((n - 0.5) * 5, 0, 1) * clamp((y - 0.015) * 9, 0, 1) * 0.85;
      const l = 1.05 + (0.62 - n) * 0.9;
      for (let i = 0; i < 3; i++) c[i] = lerp(c[i], l * [1, 0.99, 0.98][i], m);
    }
    const g = Math.pow(s, 90) * 1.6 + Math.pow(s, 8) * 0.16;
    return [c[0] + g, c[1] + g * 0.94, c[2] + g * 0.82];
  });
  scene.background = sky;
  scene.environment = sky;
  scene.environmentIntensity = 0.72;
  const lamplight = kit.envFrom(64, 32, (d) => { const k = 0.82 + 0.14 * d.y + 0.12 * d.x; return [k, k * 0.95, k * 0.87]; }); // even, warm light for rooms
  scene.fog = new THREE.FogExp2(0xb4c8da, 0.000085);
  const sun = new THREE.DirectionalLight(new THREE.Color(1, 0.94, 0.82), 4.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.06;
  sun.shadow.autoUpdate = false;
  scene.add(sun, sun.target);

  // ─── Ground ────────────────────────────────────────────────────────────────────────────────
  await say("LAYING OUT THE GROUND");
  function terrain(g, hole) {
    const pos = new Float32Array(g.w * g.rows * 3), uv = new Float32Array(g.w * g.rows * 2), nor = new Float32Array(g.w * g.rows * 3), idx = [], v = new V3();
    for (let i = 0; i < g.rows; i++)
      for (let j = 0; j < g.w; j++) {
        const k = i * g.w + j, y = g.at(i, j);
        pos.set([g.x0 + j * g.step, y < 0 && g === far ? -30 : y, -(g.y1 - i * g.step)], k * 3);
        uv.set([j / (g.w - 1), 1 - i / (g.rows - 1)], k * 2);
        const a = g.at(i, Math.max(0, j - 1)), b = g.at(i, Math.min(g.w - 1, j + 1)), c = g.at(Math.max(0, i - 1), j), d = g.at(Math.min(g.rows - 1, i + 1), j);
        v.set(a - b, 2 * g.step, c - d).normalize();
        nor.set([v.x, v.y, v.z], k * 3);
        if (i === g.rows - 1 || j === g.w - 1) continue;
        const e = g.x0 + j * g.step, n = g.y1 - (i + 1) * g.step;
        if (hole && e >= hole.x0 && e < hole.x1 && n >= hole.y0 && n < hole.y1) continue;
        idx.push(k, k + g.w, k + 1, k + 1, k + g.w, k + g.w + 1);
      }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geo.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1));
    return geo;
  }
  const grain = kit.drawn(512, 512, (g, w, h) => {
    const im = g.createImageData(w, h);
    const f = (x, y) => { const p = (x / w) * 32, q = (y / h) * 32, s = (a, b) => noise(((a % 32) + 32) % 32 === a ? a : a % 32, b % 32); return s(p, q); };
    for (let i = 0; i < w * h; i++) {
      const v = 128 + (hash(i % w, (i / w) | 0) - 0.5) * 90 + (f(i % w, (i / w) | 0) - 0.5) * 90;
      im.data.set([v, v, v, 255], i * 4);
    }
    g.putImageData(im, 0, 0);
  }, { srgb: false });
  const { texture, positionWorld, vec2, vec3, float, time, mx_noise_float, normalViewGeometry, transformNormalToView, cameraPosition, uniform } = TSL;
  function groundMaterial(map) {
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.96 });
    const p = positionWorld.xz, d = texture(grain, p.mul(0.9)).r.mul(0.55).add(texture(grain, p.mul(0.13)).r.mul(0.45));
    m.colorNode = texture(map).rgb.mul(d.mul(0.9).add(0.55));
    return m;
  }

  // Painted plan of the property, 12.8 px per metre.
  const PX = 4096, S = PX / 320;
  const plan = kit.drawn(PX, PX, (g) => {
    const blot = (n, colours, r0, r1, a) => {
      for (let i = 0; i < n; i++) {
        g.globalAlpha = a * rnd();
        g.fillStyle = colours[(rnd() * colours.length) | 0];
        g.beginPath();
        g.ellipse(rnd() * PX, rnd() * PX, range(r0, r1), range(r0, r1), rnd() * 3, 0, 7);
        g.fill();
      }
      g.globalAlpha = 1;
    };
    g.fillStyle = "#4a5228";
    g.fillRect(0, 0, PX, PX);
    blot(5000, ["#3b5222", "#565230", "#5f5535", "#38481f", "#4f6828"], 12, 90, 0.35);
    blot(26000, ["#6f5a38", "#7d6a45", "#33401e", "#5c7030"], 1, 6, 0.7);
    const at = ([e, n]) => [(e - near.x0) * S, (near.y1 - n) * S];
    const shape = (P, close) => {
      g.beginPath();
      if (close) P.forEach((q, i) => g[i ? "lineTo" : "moveTo"](...at(q)));
      else {
        g.moveTo(...at(P[0]));
        for (let i = 1; i < P.length - 1; i++) { const a = at(P[i]), b = at(P[i + 1]); i === P.length - 2 ? g.quadraticCurveTo(...a, ...b) : g.quadraticCurveTo(...a, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }
        if (P.length === 2) g.lineTo(...at(P[1]));
      }
    };
    g.lineJoin = g.lineCap = "round";
    const speck = (P, w, colours, count, r0, r1, a) => {
      g.save();
      const xs = P.map((p) => at(p)[0]), ys = P.map((p) => at(p)[1]), x0 = Math.min(...xs) - w * S, x1 = Math.max(...xs) + w * S, y0 = Math.min(...ys) - w * S, y1 = Math.max(...ys) + w * S;
      for (let i = 0; i < count; i++) {
        const x = range(x0, x1), y = range(y0, y1), e = near.x0 + x / S, n = near.y1 - y / S;
        if (w ? toSeg(P, e, n) > w / 2 : !inPoly(P, e, n)) continue;
        g.globalAlpha = a * rnd();
        g.fillStyle = colours[(rnd() * colours.length) | 0];
        g.beginPath();
        g.arc(x, y, range(r0, r1), 0, 7);
        g.fill();
      }
      g.restore();
    };
    const soft = (P) => { const cut = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.min(l / 2, 3 * S) / l; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; }, Q = P.map(at), n = Q.length; g.beginPath(); Q.forEach((q, i) => { const a = cut(q, Q[(i + n - 1) % n]), b = cut(q, Q[(i + 1) % n]); g[i ? "lineTo" : "moveTo"](...a); g.quadraticCurveTo(...q, ...b); }); g.closePath(); };
    const fill = (P, c, edge = 0.8) => { soft(P); g.fillStyle = g.strokeStyle = c; g.lineWidth = edge * S; g.stroke(); g.fill(); };
    // neighbours' lawns and yards
    for (const h of D.houses) if (inside(near, h[0], h[1], 4)) { const [x, y] = at(h); g.fillStyle = "#66812f"; g.beginPath(); g.ellipse(x, y, 17 * S, 13 * S, -h[4], 0, 7); g.fill(); }
    PLAN.needles.forEach((P) => { fill(P, "#7a5433", 3); speck(P, 0, ["#a8663a", "#8c5a34", "#5b4327", "#b87a48"], 14000, 1, 7, 0.6); });
    // Route 1 verge, then lawns
    const main = D.roads.find((r) => r.main);
    shape(main.p); g.strokeStyle = "#6b7d38"; g.lineWidth = 17 * S; g.stroke();
    for (const P of PLAN.lawns) { fill(P, "#6d8c34", 1.4); speck(P, 0, ["#86a23f", "#5a7a2b", "#94a550", "#a59a55"], 16000, 2, 14, 0.3); }
    fill(PLAN.clearing, "#8c8a4c", 1.6); speck(PLAN.clearing, 0, ["#a99c5c", "#6f8038", "#9b8250", "#7d7a45"], 9000, 2, 13, 0.4);
    shape(PLAN.trail); g.strokeStyle = "#8a6a44"; g.lineWidth = 1.5 * S; g.stroke(); speck(PLAN.trail, 1.7, ["#a07c50", "#6d5434"], 16000, 1, 5, 0.6);
    // gravel lanes
    const gravel = (P, w) => { shape(P); g.strokeStyle = "#7c7350"; g.lineWidth = (w + 0.9) * S; g.stroke(); shape(P); g.strokeStyle = "#a59680"; g.lineWidth = w * S; g.stroke(); speck(P, w, ["#c4b79f", "#857660", "#b5a68d", "#6f624e"], 42000, 1, 3, 0.7); };
    D.roads.filter((r) => !r.main && r.p.some((q) => inside(near, ...q))).forEach((r) => gravel(r.p, r.w));
    PLAN.gravel.forEach(([P, w]) => gravel(P, w));
    // asphalt
    const tar = "#5d5b5c";
    PLAN.asphalt.lines.forEach(([P, w]) => { shape(P); g.strokeStyle = tar; g.lineWidth = w * S; g.stroke(); });
    fill(PLAN.asphalt.poly, tar, 1);
    speck(PLAN.asphalt.poly, 0, ["#77757a", "#4a484a", "#69676a"], 9000, 2, 22, 0.16);
    shape(main.p); g.strokeStyle = "#6c6a6a"; g.lineWidth = main.w * S; g.stroke();
    const side = (o) => main.p.map((q, i) => { const a = main.p[Math.max(0, i - 1)], b = main.p[Math.min(main.p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [q[0] - ((b[1] - a[1]) / l) * o, q[1] + ((b[0] - a[0]) / l) * o]; });
    for (const [o, c, w] of [[3.35, "#e4e2dc", 0.13], [-3.35, "#e4e2dc", 0.13], [0.14, "#d2a02c", 0.11], [-0.14, "#d2a02c", 0.11]]) { shape(side(o)); g.strokeStyle = c; g.lineWidth = w * S; g.stroke(); }
    // parking bays
    g.strokeStyle = "#d9d8d2"; g.lineWidth = 0.1 * S;
    for (let i = 0; i < 6; i++) { const a = [-33.2 - i * 1.72, -21.6 - i * 2.2]; g.beginPath(); g.moveTo(...at(a)); g.lineTo(...at([a[0] - 3.9, a[1] + 3.05])); g.stroke(); }
  });
  plan.anisotropy = 16;
  const photo = async (url) => kit.finish(new THREE.Texture(await kit.bitmap(url)), true, 0);
  const [midTex, farTex] = await Promise.all([photo(D.midTex), photo(D.farTex)]);
  for (const t of [plan, midTex, farTex]) t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  const ground = [new THREE.Mesh(terrain(near), groundMaterial(plan)), new THREE.Mesh(terrain(mid, near), groundMaterial(midTex)), new THREE.Mesh(terrain(far, mid), groundMaterial(farTex))];
  ground.forEach((m) => { m.receiveShadow = true; scene.add(m); });
  ground[0].castShadow = true;

  // Water: a flat sheet with moving ripples that calm down in the distance.
  {
    const m = new THREE.MeshStandardNodeMaterial({ color: 0x1d4356, roughness: 0.16 });
    const p = positionWorld.xz, t = time.mul(reduceMotion ? 0 : 0.5), dist = positionWorld.sub(cameraPosition).length();
    const wave = (s, a, b) => mx_noise_float(vec3(p.mul(s).add(vec2(t.mul(a), t.mul(b))), t.mul(0.4)));
    const amp = float(0.3).div(dist.mul(0.006).add(1));
    m.normalNode = transformNormalToView(vec3(wave(0.55, 0.5, 0.2).add(wave(0.12, 0.2, 0.1)).mul(amp), 1, wave(0.5, -0.2, 0.5).add(wave(0.11, 0.1, -0.2)).mul(amp)).normalize());
    const w = new THREE.Mesh(new THREE.PlaneGeometry(40000, 40000).rotateX(-Math.PI / 2), m);
    w.position.y = SEA;
    scene.add(w);
  }

  // Roads beyond the painted plan are thin ribbons draped on the terrain.
  const tarStrip = kit.drawn(512, 512, (g, w, h) => {
    g.fillStyle = "#6c6a6a"; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) { g.fillStyle = rnd() > 0.5 ? "#7b797a" : "#5c5a5b"; g.fillRect(rnd() * w, rnd() * h, 2, 2); }
    const x = (o) => (0.5 + o / 8.4) * w;
    g.fillStyle = "#e4e2dc"; for (const o of [-3.4, 3.3]) g.fillRect(x(o), 0, 7, h);
    g.fillStyle = "#d2a02c"; for (const o of [-0.2, 0.08]) g.fillRect(x(o), 0, 6, h);
  });
  const gravelStrip = kit.drawn(256, 256, (g, w, h) => {
    g.fillStyle = "#a0917a"; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) { g.fillStyle = ["#c0b39b", "#7f715c", "#b1a289", "#6f624e"][(rnd() * 4) | 0]; g.fillRect(rnd() * w, rnd() * h, 2, 2); }
    g.globalAlpha = 0.35; g.fillStyle = "#6d7a3c"; g.fillRect(w * 0.44, 0, w * 0.12, h);
  });
  const ribbons = { tar: [], gravel: [] };
  for (const r of D.roads) {
    const c = new THREE.CatmullRomCurve3(r.p.map(([e, n]) => new V3(e, 0, n)), false, "centripetal"), n = Math.max(2, Math.ceil(c.getLength() / 2)), P = c.getSpacedPoints(n);
    let run = [], len = 0;
    const flush = () => {
      if (run.length > 1) {
        const pos = [], uv = [], idx = [], K = 5;
        run.forEach((q, i) => {
          for (let k = 0; k < K; k++) { const o = (k / (K - 1) - 0.5) * r.w, e = q.e - q.ny * o, m = q.n + q.nx * o; pos.push(e, groundY(e, m) + 0.13, -m); uv.push(k / (K - 1), q.s / 10); }
          if (i) for (let k = 0; k < K - 1; k++) { const a = (i - 1) * K + k, b = i * K + k; idx.push(a, a + 1, b, a + 1, b + 1, b); }
        });
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
        g.setIndex(idx);
        g.computeVertexNormals();
        ribbons[r.main || !r.gravel ? "tar" : "gravel"].push([g, r.main]);
      }
      run = [];
    };
    P.forEach((p, i) => {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(n, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      if (i) len += p.distanceTo(P[i - 1]);
      const q = { e: p.x, n: p.z, nx: (b.x - a.x) / l, ny: (b.z - a.z) / l, s: len };
      if (inside(near, p.x, p.z, 1) || !inside(mid, p.x, p.z, 6)) flush(); else run.push(q);
    });
    flush();
  }
  const plainTar = new THREE.MeshStandardMaterial({ color: 0x5f5d5d, roughness: 0.95, side: THREE.DoubleSide });
  for (const [list, mat] of [[ribbons.tar.filter((r) => r[1]), new THREE.MeshStandardMaterial({ map: tarStrip, roughness: 0.93, side: THREE.DoubleSide })], [ribbons.tar.filter((r) => !r[1]), plainTar], [ribbons.gravel, new THREE.MeshStandardMaterial({ map: gravelStrip, roughness: 1, side: THREE.DoubleSide })]])
    if (list.length) { const m = new THREE.Mesh(mergeGeometries(list.map((r) => r[0])), mat); m.receiveShadow = true; scene.add(m); }

  // ─── Building kit ──────────────────────────────────────────────────────────────────────────
  await say("BUILDING THE COTTAGES");
  const rows = (n, base, dark, light) => kit.drawn(512, 512, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < n; i++) { const y = (i * h) / n; g.fillStyle = dark; g.fillRect(0, y, w, 4); g.fillStyle = light; g.fillRect(0, y + 4, w, 3); }
  }, { tile: 1.2 });
  const shingle = (a, b, c) => kit.drawn(512, 512, (g, w, h) => {
    for (let r = 0; r < 12; r++) for (let k = 0; k < 9; k++) { const x = ((k + (r % 2) / 2) * w) / 8.5 - 30, y = (r * h) / 12; g.fillStyle = [a, b, c][(rnd() * 3) | 0]; g.fillRect(x, y, w / 8.5 - 2, h / 12 - 2); }
  }, { tile: 1.8 });
  const M = (o) => new THREE.MeshStandardMaterial({ roughness: 0.85, ...o });
  const ROOMS_MATS = window.PINE_GROVE_ROOM_MATERIALS;
  const mats = {
    log: M({ color: 0x4a2a1f, roughness: 0.7 }), clap: M({ map: rows(9, "#7d7a79", "#57545400", "#8b8887") }), white: M({ map: rows(9, "#ecece8", "#b9b9b6", "#f7f7f4") }),
    trim: M({ color: 0xf0efea }), shingle: M({ map: shingle("#6b6968", "#5b5958", "#757270") }), oldRoof: M({ map: shingle("#6b6a5c", "#5a5b4a", "#72705f") }),
    metal: M({ map: kit.drawn(256, 64, (g, w, h) => { g.fillStyle = "#3f7d62"; g.fillRect(0, 0, w, h); for (let i = 0; i < 4; i++) { g.fillStyle = "#2c5f49"; g.fillRect(i * 64, 0, 6, h); g.fillStyle = "#5b9a7e"; g.fillRect(i * 64 + 6, 0, 4, h); } }, { tile: 1.6 }), roughness: 0.45, metalness: 0.3 }),
    stain: M({ color: 0x8a4a2a }), greyDeck: M({ color: 0xa3a6a8 }), whiteDeck: M({ color: 0xdfe0dc }), glass: M({ color: 0x1c262b, roughness: 0.08, metalness: 0.1 }),
    lattice: M({ map: kit.drawn(256, 256, (g, w) => { g.fillStyle = "#2b2a26"; g.fillRect(0, 0, w, w); g.strokeStyle = "#e9e9e4"; g.lineWidth = 15; for (let i = -4; i < 9; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64 + 256, 256); g.moveTo(i * 64, 0); g.lineTo(i * 64 - 256, 256); g.stroke(); } }, { tile: 0.5 }) }),
    red: M({ color: 0xc22a24, side: THREE.DoubleSide }), sand: M({ color: 0xd8cdb8, side: THREE.DoubleSide }), black: M({ color: 0x1d1e20, roughness: 0.5 }), teal: M({ color: 0x2aa6b8 }), brick: M({ color: 0x8a4334 }), grey: M({ color: 0x84888b }), awning: M({ color: 0x14664c }), stone: M({ color: 0x8b8780 }), wood: M({ color: 0x7f776b }), pole: M({ color: 0x6f6252 }), yellow: M({ color: 0xc99a45 }), panel: M({ color: 0xd3d6d8 }), doorBlue: M({ color: 0xaebccb }), concrete: M({ color: 0x9a968e }), mat: M({ color: 0x2f6fae }), stoneDark: M({ color: 0x77726a }), ...ROOMS_MATS(M, rows, kit)
  };
  const parts = Object.fromEntries(Object.keys(mats).map((k) => [k, []]));
  const root = new THREE.Matrix4(), local = new THREE.Matrix4(), q4 = new THREE.Quaternion(), eul = new THREE.Euler(), one = new V3(1, 1, 1);
  // Real-size UVs with v always vertical on walls, so siding and logs run level
  function wallUV(geo) {
    const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, uv = new Float32Array(p.count * 2), A = [new V3(), new V3(), new V3()], n = new V3(), e = new V3();
    for (let i = 0; i < p.count; i += 3) {
      A.forEach((q, j) => q.fromBufferAttribute(p, i + j));
      n.subVectors(A[1], A[0]).cross(e.subVectors(A[2], A[0]));
      const x = Math.abs(n.x), y = Math.abs(n.y), z = Math.abs(n.z);
      A.forEach((q, j) => uv.set(x > y && x > z ? [q.z, q.y] : y > z ? [q.x, q.z] : [q.x, q.y], (i + j) * 2));
    }
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    return g;
  }
  function put(mat, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    let g = wallUV(geo);
    for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(k)) g.deleteAttribute(k);
    g.applyMatrix4(local.compose(new V3(x, y, z), q4.setFromEuler(eul.set(rx, ry, rz)), one));
    parts[mat].push(g.applyMatrix4(root));
  }
  const box = (mat, w, h, d, x, y, z, rx, ry, rz) => put(mat, new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz);
  const cyl = (mat, r0, r1, h, x, y, z, rx, ry, rz, seg = 10) => put(mat, new THREE.CylinderGeometry(r0, r1, h, seg), x, y, z, rx, ry, rz);
  const frame = { at: [0, 0], yaw: 0, y: 0 };
  const place = (e, n, y, yaw) => (Object.assign(frame, { at: [e, n], yaw, y }), root).compose(new V3(e, y, -n), new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), yaw), one);
  const picks = [], solids = [], footprints = [], floors = [], rooms = [];
  // Local floor-plan point → [east, north]
  const plot = (at, yaw, x, z) => [at[0] + Math.cos(yaw) * x + Math.sin(yaw) * z, at[1] + Math.sin(yaw) * x - Math.cos(yaw) * z];
  function pickable(at, yaw, L, W, y0, y1, info, solid = true) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(L, y1 - y0, W));
    m.position.set(at[0], (y0 + y1) / 2, -at[1]);
    m.rotation.y = yaw;
    m.updateMatrixWorld();
    m.userData = info;
    picks.push(m);
    if (solid) (solid === "open" ? footprints : solids).push({ at, yaw, x: L / 2 + 0.35, z: W / 2 + 0.35 });
  }
  function gable(L, W, wallH, rise, siding, roof, over = 0.45, x = 0, z = 0) { // siding null leaves the ends to panel()
    const run = W / 2 + over, slope = Math.hypot(run, (rise * run) / (W / 2)), a = Math.atan2(rise, W / 2);
    for (const s of [-1, 1]) {
      box(roof, L + over * 2, 0.1, slope, x, wallH + rise - (rise * run) / W + 0.09, z + (s * run) / 2, s * a);
      box("trim", 0.06, 0.2, slope, x + L / 2 + over, wallH + rise - (rise * run) / W + 0.02, z + (s * run) / 2, s * a);
      box("trim", 0.06, 0.2, slope, x - L / 2 - over, wallH + rise - (rise * run) / W + 0.02, z + (s * run) / 2, s * a);
      if (!siding) continue;
      const tri = new THREE.BufferGeometry(), X = x + (s * L) / 2, p = [[X, wallH, z - (s * -W) / 2], [X, wallH, z + (s * -W) / 2], [X, wallH + rise, z]];
      tri.setAttribute("position", new THREE.Float32BufferAttribute(p.flat(), 3));
      tri.computeVertexNormals();
      put(siding === "log" ? "log" : siding, tri);
    }
  }
  // ── Hollow buildings ──
  // Anything you can bump into, as a line on the current floor plan
  function barrier(x0, z0, x1, z1, y0, y1, half) { solids.push({ at: plot(frame.at, frame.yaw, (x0 + x1) / 2, (z0 + z1) / 2), yaw: frame.yaw - Math.atan2(z1 - z0, x1 - x0), x: Math.hypot(x1 - x0, z1 - z0) / 2, z: half, y0: frame.y + y0, y1: frame.y + y1 }); }
  // Something to stand on: flat, or sloping from y at the x0/z0 edge to yb at the far edge
  function stand(x0, x1, z0, z1, y = 0, yb = y, along = "x") { floors.push({ at: frame.at, c: Math.cos(frame.yaw), s: Math.sin(frame.yaw), x0, x1, z0, z1, y: frame.y + y, yb: frame.y + yb, along }); }
  const within = (f, e, n) => { const a = e - f.at[0], b = n - f.at[1], X = a * f.c + b * f.s, Z = a * f.s - b * f.c; return X >= f.x0 && X <= f.x1 && Z >= f.z0 && Z <= f.z1 ? [X, Z] : null; };
  function surface(e, n, feet) {
    const g = groundY(e, n); let best = g <= feet + 0.6 ? g : -1e9;
    for (const f of floors) { const p = within(f, e, n); if (!p) continue; const t = f.along === "x" ? (p[0] - f.x0) / (f.x1 - f.x0) : (p[1] - f.z0) / (f.z1 - f.z0), y = lerp(f.y, f.yb, t); if (y <= feet + 0.6 && y > best) best = y; }
    return best < -1e8 ? g : best;
  }
  const deckbox = (mat, x0, x1, z0, z1, y = 0) => { box(mat, x1 - x0, 0.05, z1 - z0, (x0 + x1) / 2, y - 0.025, (z0 + z1) / 2); stand(x0, x1, z0, z1, y); };
  function room(name, x0, x1, z0, z1, y = 0) { rooms.push({ at: frame.at, c: Math.cos(frame.yaw), s: Math.sin(frame.yaw), x0, x1, z0, z1, y: frame.y + y, name }); }
  const ring = (mat, w, h, t, d, z, sill = true) => { for (const s of [-1, 1]) box(mat, t, h + (sill ? 2 * t : t), d, s * (w / 2 + t / 2), sill ? 0 : t / 2, z); box(mat, w, t, d, 0, h / 2 + t / 2, z); if (sill) box(mat, w, t, d, 0, -h / 2 - t / 2, z); };
  /* One wall from (x0, z0) to (x1, z1); its outside is to the left of that direction, seen from above with z down.
     holes: { p: x or z position of the centre, w, y0, y1, kind: "win" | "door" | "gap", shut, leaf } */
  function panel(x0, z0, x1, z1, { h = 2.35, top, y0 = 0, t = 0.16, out, inn = out, holes = [], casing = "trim", solid = true }) {
    const len = Math.hypot(x1 - x0, z1 - z0), a = -Math.atan2(z1 - z0, x1 - x0), alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0), from = alongX ? x0 : z0, sg = Math.sign(alongX ? x1 - x0 : z1 - z0);
    const H = holes.map((q) => ({ ...q, u: (q.p - from) * sg })).sort((m, n) => m.u - n.u), doors = H.filter((q) => q.y0 <= y0 + 0.02);
    const shape = new THREE.Shape(); shape.moveTo(0, y0);
    for (const d of doors) { shape.lineTo(d.u - d.w / 2, y0); shape.lineTo(d.u - d.w / 2, d.y1); shape.lineTo(d.u + d.w / 2, d.y1); shape.lineTo(d.u + d.w / 2, y0); }
    shape.lineTo(len, y0);
    if (top) for (let i = 48; i >= 0; i--) shape.lineTo((len * i) / 48, top(from + (sg * len * i) / 48)); else { shape.lineTo(len, h); shape.lineTo(0, h); }
    for (const q of H) if (!doors.includes(q)) { const p = new THREE.Path(), l = q.u - q.w / 2, k = q.u + q.w / 2; p.moveTo(l, q.y0); p.lineTo(l, q.y1); p.lineTo(k, q.y1); p.lineTo(k, q.y0); p.closePath(); shape.holes.push(p); }
    const face = new THREE.ShapeGeometry(shape).toNonIndexed(), back = face.clone(), P = back.attributes.position, A = new V3(), B = new V3();
    for (let i = 0; i < P.count; i += 3) { A.fromBufferAttribute(P, i + 1); B.fromBufferAttribute(P, i + 2); P.setXYZ(i + 1, B.x, B.y, B.z); P.setXYZ(i + 2, A.x, A.y, A.z); }
    back.computeVertexNormals();
    const keep = root.clone(); root.multiply(new THREE.Matrix4().makeRotationY(a).setPosition(x0, 0, z0));
    if (out) put(out, face); if (inn) put(inn, back, 0, 0, -t);
    const inside = root.clone();
    for (const q of H) {
      root.copy(inside).multiply(local.makeTranslation(q.u, (q.y0 + q.y1) / 2, 0));
      const w = q.w, hh = q.y1 - q.y0, sill = !doors.includes(q), ct = q.casing || casing;
      ring(ct, w - 0.03, hh - 0.03, 0.03, t, -t / 2, sill);
      ring(q.kind === "win" || t > 0.12 ? q.outer || "trim" : ct, w, hh, 0.09, 0.05, 0.025, sill); ring(ct, w, hh, 0.09, 0.04, -t - 0.02, sill);
      if (q.kind === "win") {
        box("trim", 0.035, hh, 0.03, 0, 0, -0.05); for (const k of [-0.25, 0, 0.25]) box("trim", w, k ? 0.022 : 0.045, 0.03, 0, k * hh, -0.05);
        put("pane", new THREE.PlaneGeometry(w, hh), 0, 0, -0.03);
        if (q.shut) for (const s of [-1, 1]) box("trim", 0.3, hh + 0.12, 0.05, s * (w / 2 + 0.25), 0, 0.03);
      } else if (q.leaf) { const s = q.hinge || -1; box(q.leaf, 0.045, hh - 0.04, w - 0.06, s * (w / 2 - 0.03), 0, -t - w / 2); if (q.glazed) box("glass", 0.055, hh * 0.45, w * 0.6, s * (w / 2 - 0.03), hh * 0.2, -t - w / 2); }
    }
    root.copy(keep);
    if (!solid) return;
    const nx = Math.sin(a) * (-t / 2), nz = Math.cos(a) * (-t / 2), dx = (x1 - x0) / len, dz = (z1 - z0) / len, hi = top ? Math.max(...[0, 0.25, 0.5, 0.75, 1].map((k) => top(from + sg * len * k))) : h;
    let u = 0; for (const d of [...doors, { u: len, w: 0 }]) { const v = d.u - d.w / 2; if (v - u > 0.02) barrier(x0 + dx * u + nx, z0 + dz * u + nz, x0 + dx * v + nx, z0 + dz * v + nz, y0 < 1 ? -9 : y0, hi, t / 2 + 0.1); u = d.u + d.w / 2; }
  }
  const WIN = (p, w = 0.85, h = 1.05, y = 1.4, o = {}) => ({ p, w, y0: y - h / 2, y1: y + h / 2, kind: "win", ...o });
  const DOOR = (p, w = 0.9, o = {}) => ({ p, w, y0: 0, y1: 2.05, kind: "door", ...o });
  // Pitched slab following ridge - k·|z|, between two z on the same side
  function slope(mat, x0, x1, za, zb, ridge, k, off = 0.09, thick = 0.1) { const s = Math.sign(za + zb), m = (za + zb) / 2; box(mat, x1 - x0, thick, Math.abs(zb - za) * Math.hypot(1, k), (x0 + x1) / 2, ridge - k * Math.abs(m) + off, m, s * Math.atan(k)); }
  // Steps down to the ground from a floor edge, heading along +z (dir 1) or -z
  function stepsDown(mat, x, w, z, dir, y = 0) {
    let run = 1, g = -1; for (let i = 0; i < 4; i++) { g = groundY(...plot(frame.at, frame.yaw, x, z + dir * run)) - frame.y; run = Math.max(1, Math.round((y - g) / 0.19)) * 0.27; }
    const n = Math.round(run / 0.27); for (let i = 1; i <= n; i++) { const h = lerp(y, g, i / n); box(mat, w, Math.max(0.06, h - g), 0.28, x, (h + g) / 2, z + dir * (i - 0.5) * 0.27); }
    dir > 0 ? stand(x - w / 2, x + w / 2, z, z + run, y, g, "z") : stand(x - w / 2, x + w / 2, z - run, z, g, y, "z");
  }

  // Wall item on a face: side "x+", "x-", "z+", "z-"; u runs along the wall.
  function onWall(L, W, side, u, y, fn) {
    const keep = root.clone(), t = { "x+": [L / 2, u, Math.PI / 2], "x-": [-L / 2, u, -Math.PI / 2], "z+": [u, W / 2, 0], "z-": [u, -W / 2, Math.PI] }[side];
    root.multiply(new THREE.Matrix4().compose(new V3(t[0], y, t[1]), new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), t[2]), one));
    fn();
    root.copy(keep);
  }
  const win = (w = 0.9, h = 1.1, shutters = false) => () => {
    box("trim", w + 0.18, h + 0.18, 0.1, 0, 0, 0.03);
    box("glass", w, h, 0.06, 0, 0, 0.07);
    box("trim", 0.04, h, 0.03, 0, 0, 0.1);
    for (const k of [-0.25, 0, 0.25]) box("trim", w, k ? 0.025 : 0.05, 0.03, 0, k * h, 0.1);
    if (shutters) for (const s of [-1, 1]) box("trim", 0.32, h + 0.1, 0.06, s * (w / 2 + 0.28), 0, 0.05);
  };
  const door = (mat = "trim") => () => { box("trim", 1.1, 2.15, 0.1, 0, 0, 0.02); box(mat, 0.9, 2.02, 0.06, 0, -0.02, 0.07); box("glass", 0.62, 1.15, 0.05, 0, 0.3, 0.09); };
  function rail(mat, x0, z0, x1, z1, y0, y1 = y0) {
    const l = Math.hypot(x1 - x0, z1 - z0), a = -Math.atan2(z1 - z0, x1 - x0), p = Math.atan2(y1 - y0, l), n = Math.max(1, Math.round(l / 0.15));
    for (const h of [0.95, 0.12]) box(mat, Math.hypot(l, y1 - y0), 0.06, h > 0.5 ? 0.12 : 0.05, (x0 + x1) / 2, (y0 + y1) / 2 + h, (z0 + z1) / 2, 0, a, p);
    for (let i = 0; i <= n; i++) { const t = i / n, post = i === 0 || i === n; box(mat, post ? 0.1 : 0.04, post ? 1.05 : 0.82, post ? 0.1 : 0.04, lerp(x0, x1, t), lerp(y0, y1, t) + (post ? 0.52 : 0.53), lerp(z0, z1, t), 0, a); }
    barrier(x0, z0, x1, z1, -9, Math.max(y0, y1) + 0.95, 0.16);
  }
  function umbrella(mat, x, y, z) {
    cyl("greyDeck", 0.025, 0.025, 2.5, x, y + 1.25, z);
    put(mat, new THREE.ConeGeometry(1.35, 0.5, 8, 1, true), x, y + 2.45, z);
    cyl("black", 0.5, 0.5, 0.04, x, y + 0.72, z, 0, 0, 0, 16);
    for (const s of [-1, 1]) { box("black", 0.5, 0.05, 0.5, x + s * 0.95, y + 0.44, z); box("black", 0.05, 0.55, 0.5, x + s * 1.2, y + 0.7, z); for (const k of [-0.2, 0.2]) box("black", 0.45, 0.44, 0.03, x + s * 0.95, y + 0.22, z + k); }
  }
  const grill = (x, y, z) => { box("black", 0.7, 0.35, 0.45, x, y + 0.95, z); box("black", 0.6, 0.75, 0.4, x, y + 0.4, z); };

  /* One cottage. The ridge runs along local x; the deck is on the gable end ("x+") or the long side ("z+"). */
  const ROOMS = window.PINE_GROVE_ROOMS({ THREE, V3, box, cyl, put, root, local, plot, frame, solids, footprints, panel, WIN, DOOR, deckbox, stand, room, slope, stepsDown, barrier, rail, lerp, kit, groundY, onWall, COTTAGES, HOUSE, WING });
  function cottage(c) {
    const { at, L, W, turn = 0, raise = 0.9, wall = 2.35, rise = 1.35, siding = "clap", front = siding, roof = "shingle", deck, windows = [] } = c;
    const yaw = YAW + turn, floor = c.floor, fin = ROOMS.finish[c.no];
    let low = 1e9;
    for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) low = Math.min(low, groundY(...plot(at, yaw, (x * L) / 2, (z * W) / 2)));
    const down = floor - low + 0.4;
    place(at[0], at[1], floor, yaw);
    const gx = deck?.side !== "z+", V = (z) => wall + rise * (1 - Math.abs(z) / (W / 2)) - 0.03, H = { "x+": [], "x-": [], "z+": [], "z-": [] };
    const doorAt = c.doorAt || (gx ? ["x+", 0] : ["z+", c.door || 0]), shut = siding === "clap" || front === "clap", face = { casing: fin.casing, outer: "trim" };
    H[doorAt[0]].push(DOOR(doorAt[1], 0.9, { leaf: "trim", glazed: true, hinge: c.hinge, ...face }));
    if (c.doorAt) for (const s of [-1, 1]) H["x+"].push(WIN(s * 1.25, 1.45, 1.1, 1.45, { shut, ...face }));
    else if (gx) for (const s of [-1, 1]) H["x+"].push(WIN(s * W * 0.32, W * 0.17, 1.05, 1.35, { shut: front === "clap" && W < 5.6, ...face }));
    else for (const u of c.wins || [-L * 0.31, L * 0.31]) H["z+"].push(WIN(u, 0.95, 1.1, 1.35, { shut, ...face }));
    for (const [side, u, w, h] of windows) H[side].push(WIN(u, w, h, 1.4, { shut: shut && siding !== "log" && !w, ...face }));
    const skin = (side) => (side === "x+" ? front : siding), a = L / 2, b = W / 2;
    const ends = { "x+": [a, b, a, -b], "x-": [-a, -b, -a, b], "z+": [-a, b, a, b], "z-": [a, -b, -a, -b] };
    for (const side of Object.keys(H)) panel(...ends[side], { h: wall, top: side[0] === "x" ? V : null, out: skin(side), inn: (fin.sides || {})[side] || fin.wall, holes: H[side], casing: fin.casing });
    if (siding === "log") {
      const n = 12, q = wall / n / 2, spans = (lo, hi, y, list) => { const s = []; let p = lo; for (const k of [...list].sort((m, l) => m.p - l.p)) if (y > k.y0 - 0.1 && y < k.y1 + 0.1) { s.push([p, k.p - k.w / 2 - 0.08]); p = k.p + k.w / 2 + 0.08; } s.push([p, hi]); return s.filter((k) => k[1] - k[0] > 0.05); };
      for (let i = 0; i < n; i++) {
        const y = q + i * q * 2;
        for (const s of [-1, 1]) {
          for (const [l, k] of spans(-a - 0.17, a + 0.17, y, H[s > 0 ? "z+" : "z-"])) cyl("log", q * 1.12, q * 1.12, k - l, (l + k) / 2, y, s * (b - 0.03), 0, 0, Math.PI / 2, 8);
          if (front !== "clap" || s < 0) for (const [l, k] of spans(-b - 0.17, b + 0.17, y + q, H[s > 0 ? "x+" : "x-"])) cyl("log", q * 1.12, q * 1.12, k - l, s * (a - 0.03), y + q, (l + k) / 2, Math.PI / 2, 0, 0, 8);
        }
      }
      for (let i = 0; i < 6; i++) for (const s of [-1, 1]) if (front !== "clap" || s < 0) cyl("log", q * 1.1, q * 1.1, W * (1 - (i + 0.6) / 7), s * (a - 0.02), wall + q + i * q * 2, 0, Math.PI / 2, 0, 0, 8);
    } else for (const X of [-1, 1]) for (const Z of [-1, 1]) box("trim", 0.14, wall, 0.14, X * a, wall / 2, Z * b);
    if (front === "clap" && siding === "log") for (const s of [-1, 1]) box("trim", 0.16, wall, 0.14, a + 0.02, wall / 2, s * (b + 0.06));
    if (siding === "clap") onWall(L, W, "x+", 0, wall + rise * 0.55, () => box("trim", 0.45, 0.45, 0.05, 0, 0, 0.03));
    box(raise > 1.4 ? "white" : "lattice", L - 0.15, down, W - 0.15, 0, -down / 2 - 0.06, 0);
    gable(L, W, wall, rise, null, roof);
    if (fin.vault) { for (const s of [-1, 1]) slope(fin.vault, -a + 0.1, a - 0.1, s * 0.001, s * (b - 0.1), wall + rise, rise / b, -0.04, 0.03); if (fin.rafters) for (let X = -a + 0.5; X < a; X += 0.85) for (const s of [-1, 1]) slope(fin.rafters, X - 0.04, X + 0.04, s * 0.001, s * (b - 0.15), wall + rise, rise / b, -0.11, 0.12); if (fin.rafters) for (let X = -a + 0.5; X < a; X += 1.7) box(fin.rafters, 0.08, 0.14, W - 0.4, X, wall + 0.12, 0); }
    else box("ceil", L - 0.2, 0.04, W - 0.2, 0, wall - 0.03, 0);
    ROOMS.cottage[c.no]?.({ V, L, W });
    root.compose(new V3(at[0], floor, -at[1]), new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), yaw), one);
    // deck
    if (deck) {
      const { depth, width, mat = "greyDeck", stairs = "end", shade = "red", shift = 0, exit = 0, off = 0 } = deck, y = -0.08;
      const X0 = gx ? L / 2 : shift - width / 2, X1 = gx ? L / 2 + depth : shift + width / 2, Z0 = gx ? off - width / 2 : W / 2, Z1 = gx ? off + width / 2 : W / 2 + depth;
      stand(X0 - 0.2, X1, Z0 - (gx ? 0 : 0.2), Z1, y);
      const under = floor - Math.min(...[[X0, Z0], [X1, Z0], [X0, Z1], [X1, Z1]].map(([x, z]) => groundY(...plot(at, yaw, x, z)))) + 0.2;
      const n = Math.round((Z1 - Z0) / 0.15);
      for (let i = 0; i < n; i++) box(mat, X1 - X0, 0.05, 0.135, (X0 + X1) / 2, y, Z0 + (i + 0.5) * 0.15);
      box(deck.skirt || "lattice", X1 - X0 - 0.1, under, Z1 - Z0 - 0.1, (X0 + X1) / 2, y - under / 2 - 0.05, (Z0 + Z1) / 2);
      for (const x of [X0, X1]) for (const z of [Z0, Z1]) box(mat, 0.14, under, 0.14, x, y - under / 2, z);
      const w = 1.15, g = groundY(...plot(at, yaw, gx ? X1 - w / 2 : 0, gx ? (stairs === "z-" ? Z0 - 1 : Z1 + 1) : Z1 + 1)) - floor, steps = Math.max(1, Math.round(-g / 0.19));
      const step = (dir) => {
        for (let i = 1; i <= steps; i++) {
          const h = lerp(y, g, i / steps), o = i * 0.27;
          gx ? box(mat, w, 0.05, 0.3, X1 - w / 2, h, (dir > 0 ? Z1 : Z0) + dir * o) : box(mat, w, 0.05, 0.3, 0, h, Z1 + o);
        }
        const run = steps * 0.27;
        if (!gx) stand(-w / 2, w / 2, Z1, Z1 + run, y, g, "z"); else if (dir > 0) stand(X1 - w, X1, Z1, Z1 + run, y, g, "z"); else stand(X1 - w, X1, Z0 - run, Z0, g, y, "z");
        for (const k of [0, w]) gx ? rail(mat, X1 - k, dir > 0 ? Z1 : Z0, X1 - k, (dir > 0 ? Z1 : Z0) + dir * run, y, g) : rail(mat, -w / 2 + k, Z1, -w / 2 + k, Z1 + run, y, g);
      };
      if (deck.landing !== undefined) {
        // the deck wraps to the side door, then a ramp runs back along the wall
        const x0 = deck.landing, z0 = W / 2, zr = z0 + 1.15; let run = 3, g = -1;
        for (let k = 0; k < 5; k++) { g = groundY(...plot(at, yaw, x0 - run, (z0 + zr) / 2)) - floor; run = clamp((y - g) / 0.22, 1.2, 6.5); }
        box(mat, L / 2 - x0, 0.05, Z1 - z0, (L / 2 + x0) / 2, y, (Z1 + z0) / 2); stand(x0, L / 2 + 0.1, z0 - 0.2, Z1, y);
        box(deck.skirt, L / 2 - x0, under, Z1 - z0 - 0.1, (L / 2 + x0) / 2, y - under / 2 - 0.05, (Z1 + z0) / 2);
        box(mat, Math.hypot(run, y - g), 0.06, zr - z0, x0 - run / 2, (y + g) / 2, (z0 + zr) / 2, 0, 0, Math.atan2(y - g, run)); stand(x0 - run, x0, z0, zr, g, y);
        rail(mat, X0, Z0, X1, Z0, y); rail(mat, X1, Z0, X1, Z1, y); rail(mat, X1, Z1, x0, Z1, y); rail(mat, x0, zr, x0 - run, zr, y, g); if (Z1 - zr > 0.2) rail(mat, x0, zr, x0, Z1, y);
        umbrella(shade, X0 + depth * 0.55, y, -width * 0.2); grill(X0 + 0.8, y, Z1 - 1.6);
      } else if (gx) {
        rail(mat, X1, Z0, X1, Z1, y);
        const s = stairs === "z-" ? -1 : 1;
        rail(mat, X0, s > 0 ? Z0 : Z1, X1, s > 0 ? Z0 : Z1, y);
        rail(mat, X0, s > 0 ? Z1 : Z0, X1 - w, s > 0 ? Z1 : Z0, y);
        step(s);
        umbrella(shade, X0 + depth * 0.55, y, s * -width * 0.24);
        grill(X0 + depth * 0.7, y, s * width * 0.22);
      } else if (exit) {
        // steps leave one end of the deck and run along the building
        const X = exit > 0 ? X1 : X0, za = deck.inner ? Z0 + 0.1 : Z1 - w, zb = za + w;
        let run = 1, drop = -1;
        for (let k = 0; k < 4; k++) { drop = groundY(...plot(at, yaw, X + exit * run, (za + zb) / 2)) - floor; run = Math.max(1, Math.round((y - drop) / 0.19)) * 0.27; }
        const count = Math.round(run / 0.27);
        exit > 0 ? stand(X, X + run, za, zb, y, drop) : stand(X - run, X, za, zb, drop, y);
        for (let i = 1; i <= count; i++) box(mat, 0.3, 0.05, w, X + exit * i * 0.27, lerp(y, drop, i / count), (za + zb) / 2);
        for (const z of [za, zb]) rail(mat, X, z, X + exit * run, z, y, drop);
        rail(mat, X0 + X1 - X, Z0, X0 + X1 - X, Z1, y); rail(mat, X0, Z1, X1, Z1, y);
        deck.inner ? rail(mat, X, zb, X, Z1, y) : rail(mat, X, Z0, X, za, y);
        umbrella(shade, X - exit * (X1 - X0) * 0.68, y, Z0 + depth * 0.55);
        grill(X - exit * 1.7, y, Z0 + 0.6);
      } else {
        rail(mat, X0, Z0, X0, Z1, y); rail(mat, X1, Z0, X1, Z1, y); rail(mat, X0, Z1, -w / 2, Z1, y); rail(mat, w / 2, Z1, X1, Z1, y);
        step(1);
        umbrella(shade, X0 + 1.4, y, Z0 + depth * 0.55);
        grill(X1 - 0.6, y, Z0 + 0.6);
      }
      const mx = (X0 + X1) / 2, mz = (Z0 + Z1) / 2;
      footprints.push({ at: plot(at, yaw, mx, mz), yaw, x: (X1 - X0) / 2 + 1, z: (Z1 - Z0) / 2 + 1 });
    }
    pickable(at, yaw, L, W, low, floor + wall + rise, { name: `Cottage ${c.no} · ${c.name}`, mat: c.type, desc: c.desc + (fin.assumed ? " Interior assumed from Cottage 5." : " Walk in through the door.") }, "open");
    markers.push({ no: c.no, p: new V3(at[0], floor + wall + rise + 1.3, -at[1]) });
  }
  const markers = [];
  COTTAGES.forEach(cottage);
  { // Cottage 11's patio
    const c = COTTAGES[8], f = c.floor;
    place(c.at[0], c.at[1], f, YAW + Math.PI);
    box("stone", 2.6, 0.4, 6, 4.3, -0.22, 0);
    stand(2.9, 5.6, -3, 3, -0.02);
    umbrella("red", 4.3, 0, -1.4);
    grill(3.7, 0, 2);
    for (const s of [-1, 1]) box("wood", 1.6, 1.9, 0.08, 3.9, 0.9, s * 3);
  }

  // Owner's house, from its mapped footprint
  {
    const at = HOUSE.at, f = HOUSE.y, yaw = HOUSE.yaw; // ridge parallel to Route 1; local +z is seaward
    place(at[0], at[1], f, yaw);
    const L = 10.6, W = 7.4, wall = 2.7, rise = 3.3;
    ROOMS.house();
    root.compose(new V3(at[0], f, -at[1]), new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), yaw), one);
    for (const s of [-1, 0]) box("metal", L + 0.66, 0.05, 2.35, 0, wall + rise * (s ? 0.28 : 0.78) + 0.28, s ? -2.85 : -0.98, -Math.atan2(rise, W / 2));
    onWall(L, W, "x-", 1.9, 1.35, () => { box("shingle", 2.2, 0.08, 0.5, 0, 0.85, 0.2, 0.4); });
    put("shingle", new THREE.CylinderGeometry(0.5, 0.74, 1.05, 4, 1).rotateY(Math.PI / 4).scale(7.6, 1, 3.2), 0.6, 3.02, W / 2 + 1.62);
    box("brick", 0.6, 1.8, 0.6, 1.4, wall + rise + 0.5, 0);
    const y = groundY(...at);
    pickable(at, yaw, L, W, y, f + wall + rise, { name: "Owner's house", mat: "2 BEDROOMS UP · 1 BATH DOWN", desc: "Walk in through the office or the sun porch. The staircase is assumed; the rest follows the photos." }, "open");
    footprints.push({ at: plot(at, yaw, 0.6, W / 2 + 1.4), yaw, x: 3.9, z: 1.7 });

    // office, laundry and garage wing
    const wa = WING.at, wf = WING.y + 0.15, front = (u, y, fn) => onWall(14, 8, "z+", u, y, fn), lot = (X) => WING.apron(X) - 0.15;
    place(wa[0], wa[1], wf, YAW);
    ROOMS.wing();
    root.compose(new V3(wa[0], wf, -wa[1]), new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), YAW), one);
    for (const s of [-1, 1]) box("trim", 0.16, 3.6, 0.16, s * 7, 1, 4);
    // garage door, level with the pavement
    front(-4.7, lot(-5), () => {
      box("panel", 2.3, 2.3, 0.04, 0, 1.15, 0.02);
      for (let i = 1; i < 4; i++) box("grey", 2.3, 0.015, 0.02, 0, i * 0.575, 0.04);
      for (const s of [-1, 1]) box("trim", 0.16, 2.42, 0.14, s * 1.23, 1.21, 0.05);
      box("trim", 2.62, 0.16, 0.14, 0, 2.38, 0.05);
      box("black", 0.12, 0.2, 0.12, 1.5, 1.75, 0.08);
    });
    // second bay, boarded over with vertical panelling
    front(-1.35, 0.05, () => {
      box("trim", 3.4, 2.4, 0.06, 0, 1.2, 0.02);
      for (let i = 0; i <= 14; i++) box("trim", 0.035, 2.4, 0.03, -1.7 + (i * 3.4) / 14, 1.2, 0.06);
      box("trim", 0.95, 0.85, 0.08, -0.1, 1.72, 0.06);
      box("glass", 0.75, 0.65, 0.05, -0.1, 1.72, 0.09);
    });
    // office door, awning, stoop
    front(5.35, 1.05, () => {
      box("black", 0.28, 0.32, 0.14, -0.95, 0.1, 0.1);
      put("awning", new THREE.CylinderGeometry(0.8, 0.8, 2.5, 24, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).scale(1, 0.68, 1), -0.45, 1.05, 0.02);
      box("awning", 2.5, 0.26, 0.03, -0.45, 0.93, 0.81);
      for (const s of [-1, 1]) box("awning", 0.03, 0.26, 0.8, -0.45 + s * 1.25, 0.93, 0.41);
      label("OFFICE", 1.1, 0.24, -0.45, 0.93, 0.83, "#14664c", "#ffffff");
      cyl("black", 0.02, 0.02, 0.9, 1.05, 1.02, 0.45, Math.PI / 2);
      box("black", 0.04, 0.42, 0.6, 1.05, 0.76, 0.5);
    });
    box("concrete", 3, 0.5, 1.25, 4.9, -0.29, 4.6); stand(3.4, 6.4, 3.8, 5.25, -0.04);
    box("mat", 1.3, 0.03, 0.7, 5.3, -0.03, 4.55);
    // end wall: double window and the heat pump on its stand
    onWall(14, 8, "x+", 2.3, 0, () => { box("trim", 0.95, 0.75, 0.38, 0, 0.42, 0.42); cyl("grey", 0.28, 0.28, 0.03, -0.1, 0.42, 0.62, Math.PI / 2, 0, 0, 20); for (const s of [-0.4, 0.4]) box("trim", 0.07, 0.75, 0.4, s, -0.3, 0.42); });
    // plank bench and the round table
    { const y = lot(-3.2); box("yellow", 2.5, 0.12, 0.55, -3.2, y + 0.46, 5.1); for (const s of [-0.85, 0.85]) box("yellow", 0.3, 0.4, 0.42, -3.2 + s, y + 0.2, 5.1); }
    { const y = lot(0.7); cyl("awning", 0.6, 0.6, 0.04, 0.7, y + 0.72, 5.4, 0, 0, 0, 22); cyl("awning", 0.04, 0.25, 0.7, 0.7, y + 0.35, 5.4); for (const s of [-1, 1]) { box("awning", 0.45, 0.04, 0.45, 0.7 + s * 0.95, y + 0.44, 5.4); box("awning", 0.04, 0.5, 0.45, 0.7 + s * 1.17, y + 0.68, 5.4); for (const k of [-0.2, 0.2]) box("awning", 0.4, 0.42, 0.03, 0.7 + s * 0.95, y + 0.22, 5.4 + k); } }
    // stone retaining wall with a board fence on top
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) box(j + i & 1 ? "stone" : "stoneDark", 0.5 - i * 0.05, 0.27, 0.98, -7.45 - i * 0.03, lot(-7) + 0.12 + i * 0.27, 4.4 + j + (i % 2 ? 0.2 : 0));
    box("wood", 0.05, 1.3, 4.1, -7.6, lot(-7) + 1.8, 6); box("wood", 0.14, 0.07, 4.1, -7.6, lot(-7) + 2.48, 6);
    for (let i = 0; i < 3; i++) box("wood", 0.14, 1.5, 0.14, -7.6, lot(-7) + 1.8, 4 + i * 2);
    solids.push({ at: plot(wa, YAW, -7.55, 6), yaw: YAW, x: 0.35, z: 2.1 });
    pickable(wa, YAW, 14, 8, wf - 0.5, wf + 4, { name: "Office, laundry and garage", mat: "ATTACHED WING", desc: "Walk in under the green awning. The garage stays shut: no photos of it." }, "open");
  }
  function label(text, w, h, x, y, z, bg, fg, sub) {
    const tex = kit.drawn(1024, Math.round((1024 * h) / w), (g, W, H) => { g.fillStyle = bg; g.fillRect(0, 0, W, H); g.fillStyle = fg; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `700 ${H * (sub ? 0.36 : 0.62)}px Rajdhani, Arial`; g.fillText(text, W / 2, H * (sub ? 0.38 : 0.54), W * 0.92); if (sub) { g.font = `500 ${H * 0.2}px Rajdhani, Arial`; g.fillText(sub, W / 2, H * 0.74, W * 0.9); } });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), M({ map: tex }));
    m.applyMatrix4(local.makeTranslation(x, y, z).premultiply(root));
    scene.add(m);
    return m;
  }

  // Small outbuilding north of the house
  { const a = [-6.4, 27], y = groundY(...a); place(a[0], a[1], y, YAW); box("white", 4.4, 2.6, 2.6, 0, 1, 0); gable(4.4, 2.6, 2.2, 0.8, "white", "shingle", 0.2); pickable(a, YAW, 4.4, 2.6, y, y + 3, { name: "Shed", mat: "OUTBUILDING", desc: "Seen from the air only; its use is not known." }); }

  // ─── Fences, sign, flag, poles, cars, fire pits ────────────────────────────────────────────
  function fence(P, style) {
    for (let i = 1; i < P.length; i++) {
      const [a, b] = [P[i - 1], P[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 2.2)), yaw = Math.atan2(b[1] - a[1], b[0] - a[0]);
      for (let k = 0; k < n; k++) {
        const p = [lerp(a[0], b[0], (k + 0.5) / n), lerp(a[1], b[1], (k + 0.5) / n)], w = l / n;
        place(p[0], p[1], groundY(...p), yaw);
        if (style === "rail") { box("trim", w, 0.2, 0.06, 0, 0.62, 0); box("trim", w, 0.2, 0.06, 0, 0.3, 0); box("trim", 0.12, 1, 0.12, -w / 2, 0.4, 0); }
        else if (style === "picket") { for (const h of [0.3, 0.85]) box("trim", w, 0.08, 0.05, 0, h, 0); for (let j = 0; j < w / 0.16; j++) box("trim", 0.08, 1.05, 0.03, -w / 2 + j * 0.16, 0.6, 0.04); }
        else { box("wood", w, 1.45, 0.05, 0, 0.75, 0); box("wood", 0.14, 1.65, 0.14, -w / 2, 0.75, 0); box("wood", w, 0.07, 0.14, 0, 1.5, 0); }
      }
      solids.push({ at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], yaw, x: l / 2, z: 0.35 });
    }
  }
  fence([[-32.6, -22], [-41.2, -34.3], [-44.8, -32.2], [-54, -43.2]], "rail");
  fence([[-36.5, 3.6], [-28.4, 14.4], [-21.4, 9.8], [-22.4, 3]], "picket");
  fence([[-21.8, -11.6], [-14.4, -15.4], [-10.6, -10.2], [-18, -3.4]], "board");
  { const p = [-5.6, -15.4], y = groundY(...p); place(p[0], p[1], y, YAW + 0.1); for (const s of [-1.3, 1.3]) box("trim", 0.14, 2.6, 0.14, s, 1.3, 0); for (const r of [0, Math.PI]) { root.multiply(local.makeRotationY(r)); label("PINE GROVE COTTAGES", 2.7, 1.1, 0, 1.95, 0.08, "#f4f3ee", "#1f4a3a", "LODGING · OFFICE"); } pickable(p, YAW, 3, 0.4, y, y + 3, { name: "Road sign", mat: "ROUTE 1 ENTRANCE", desc: "Placed from the drone photos." }); }
  { const p = [-43.6, -31.4]; place(p[0], p[1], groundY(...p), YAW); cyl("trim", 0.04, 0.06, 7, 0, 3.5, 0); const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.8), M({ side: THREE.DoubleSide, map: kit.drawn(190, 100, (g, w, h) => { for (let i = 0; i < 13; i++) { g.fillStyle = i % 2 ? "#f4f4f0" : "#b32638"; g.fillRect(0, (i * h) / 13, w, h / 13 + 1); } g.fillStyle = "#2b3a67"; g.fillRect(0, 0, w * 0.4, h * 0.54); }) })); flag.position.set(0.78, 6.4, 0); flag.applyMatrix4(root); flag.castShadow = true; scene.add(flag); }
  [["#2b2f36", 0], ["#6d6a58", 1], ["#e9e9e6", 2], ["#b3201f", 3], ["#33465c", 4]].forEach(([col, i]) => {
    const p = [-35.6 - i * 1.72, -20.9 - i * 2.2], truck = i === 3, paint = "car" + i;
    mats[paint] = M({ color: col, roughness: 0.3, metalness: 0.35 }); parts[paint] = [];
    place(p[0], p[1], groundY(...p), YAW);
    put(paint, kit.roundedBox(truck ? 5.4 : 4.5, 0.75, 1.85, 0.2), 0, 0.72, 0);
    put("glass", kit.roundedBox(truck ? 2 : 2.7, 0.62, 1.55, 0.22), truck ? 0.1 : -0.15, 1.32, 0);
    put(paint, kit.roundedBox(truck ? 1.6 : 2, 0.1, 1.45, 0.05), truck ? 0.1 : -0.2, 1.62, 0);
    for (const x of [-1.4, 1.4]) for (const z of [-0.82, 0.82]) cyl("black", 0.34, 0.34, 0.24, x, 0.34, z, Math.PI / 2, 0, 0, 18);
    solids.push({ at: p, yaw: YAW, x: 2.7, z: 1.1 });
  });
  const main = D.roads.find((r) => r.main).p;
  const poles = [];
  for (let k = -9; k <= 9; k++) {
    const goal = -19.4 + k * 36;
    for (let i = 1; i < main.length; i++) {
      const [a, b] = [main[i - 1], main[i]];
      if (goal < a[1] || goal >= b[1]) continue;
      const t = (goal - a[1]) / (b[1] - a[1]), l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l;
      poles.push([lerp(a[0], b[0], t) + nx * 6.2, goal + ny * 6.2]);
    }
  }
  poles.forEach((p, i) => {
    const y = groundY(...p);
    place(p[0], p[1], y, YAW);
    cyl("pole", 0.11, 0.16, 10.5, 0, 5.2, 0); box("pole", 2.2, 0.1, 0.1, 0, 9.6, 0);
    if (!i) return;
    const b = poles[i - 1], yb = groundY(...b);
    root.identity();
    for (const [o, h] of [[-1, 9.7], [0, 9.7], [1, 9.7], [0.1, 7.4]]) {
      const A = new V3(p[0] + SEAWARD[0] * o, y + h, -(p[1] + SEAWARD[1] * o)), B = new V3(b[0] + SEAWARD[0] * o, yb + h, -(b[1] + SEAWARD[1] * o)), C = A.clone().lerp(B, 0.5); C.y -= 1.6;
      put("black", new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(A, C, B), 12, h < 8 ? 0.03 : 0.018, 4));
    }
  });
  const adirondack = (mat, e, n, face) => { place(e, n, groundY(e, n), face); box(mat, 0.62, 0.05, 0.6, 0, 0.36, 0, 0, 0, 0.18); box(mat, 0.05, 0.85, 0.6, -0.34, 0.72, 0, 0, 0, 0.35); for (const s of [-1, 1]) { box(mat, 0.7, 0.04, 0.13, 0.02, 0.6, s * 0.36); box(mat, 0.06, 0.6, 0.06, 0.3, 0.3, s * 0.36); } };
  function firepit(e, n, mat, count) {
    const y = groundY(e, n);
    place(e, n, y, YAW); box("black", 0.95, 0.6, 0.95, 0, 0.3, 0);
    for (let i = 0; i < count; i++) { const a = (i / count) * Math.PI * 2 + 0.7; adirondack(mat, e + Math.cos(a) * 1.8, n + Math.sin(a) * 1.8, a + Math.PI); }
  }
  firepit(-80.4, 36.4, "red", 4);
  firepit(-59.6, -32.6, "grey", 2);
  for (let i = 0; i < 5; i++) adirondack(i % 4 ? "teal" : "trim", -86.2 - i * 0.55, 30.6 - i * 1.05, -0.45);
  pickable([-82, 32], YAW, 9, 16, groundY(-82, 32), groundY(-82, 32) + 1.2, { name: "The Hilltop", mat: "CLEARING · FIRE PIT · LAWN GAMES", desc: "Up Gracie's Trail, behind the cottages." }, false);

  // Neighbours: mapped footprints, invented roofs
  for (const [e, n, l, w, a] of D.houses) {
    const long = l >= w, L = Math.max(l, w), W = Math.min(l, w), y = groundY(e, n), h = L * W > 110 ? 4.6 : 2.7;
    place(e, n, y, a + (long ? 0 : Math.PI / 2));
    const s = rnd() > 0.45 ? "white" : "clap";
    box(s, L, h + 1.5, W, 0, (h - 1.5) / 2, 0);
    gable(L, W, h, Math.min(3, W * 0.36), s, "shingle", 0.35);
    for (const sd of ["z+", "z-"]) for (let u = -L / 2 + 1.6; u < L / 2 - 1; u += 2.8) onWall(L, W, sd, u, 1.5, () => { box("trim", 1.05, 1.3, 0.06, 0, 0, 0.02); box("glass", 0.9, 1.15, 0.04, 0, 0, 0.05); });
    if (Math.hypot(e, n) < 700) solids.push({ at: [e, n], yaw: a, x: l / 2 + 0.4, z: w / 2 + 0.4 });
  }
  for (const [k, list] of Object.entries(parts)) if (list.length) { const m = new THREE.Mesh(mergeGeometries(list), mats[k]); m.castShadow = k !== "pane"; m.receiveShadow = true; scene.add(m); }

  // ─── Plants ────────────────────────────────────────────────────────────────────────────────
  await say("PLANTING THE WOODS");
  const leafTex = kit.drawn(512, 512, (g, w) => {
    for (let i = 0; i < 1500; i++) {
      const a = rnd() * 6.28, r = Math.sqrt(rnd()) * w * 0.43, v = 120 + rnd() * 120;
      g.fillStyle = `rgb(${v * 0.86},${v},${v * 0.52})`;
      g.beginPath(); g.ellipse(w / 2 + Math.cos(a) * r, w / 2 + Math.sin(a) * r, range(5, 10), range(3, 6), rnd() * 3.1, 0, 7); g.fill();
    }
  });
  const needleTex = kit.drawn(512, 256, (g, w, h) => {
    g.strokeStyle = "#5a4632"; g.lineWidth = 5; g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w * 0.92, h / 2); g.stroke();
    for (let i = 0; i < 150; i++) {
      const t = 0.12 + 0.86 * rnd(), s = (rnd() - 0.5) * 2, x = t * w * 0.95, y = h / 2 + s * h * 0.4 * Math.sin(Math.min(1, t * 1.7) * 1.57) * (1.12 - t * 0.55), v = 95 + rnd() * 110;
      for (let k = 0; k < 17; k++) { const a = -0.4 + rnd() * 6.28, l = range(13, 29); g.strokeStyle = `rgba(${v * 0.78},${v},${v * 0.6},1)`; g.lineWidth = 2.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l + 6, y + Math.sin(a) * l * 0.8); g.stroke(); }
    }
  });
  const fernTex = kit.drawn(256, 256, (g, w) => {
    for (const a of [-0.9, -0.5, -0.12, 0.25, 0.62, 1]) for (let t = 0.08; t < 1; t += 0.035) { const x = w / 2 + Math.sin(a) * t * w * 0.48, y = w - t * w * 0.88 + Math.abs(a) * t * t * 60, l = (1 - t) * 30 + 5, v = 130 + rnd() * 90; g.strokeStyle = `rgb(${v * 0.72},${v},${v * 0.4})`; g.lineWidth = 5; g.beginPath(); g.moveTo(x - l, y + 8); g.lineTo(x, y); g.lineTo(x + l, y + 8); g.stroke(); }
  });
  const grassTex = kit.drawn(128, 64, (g, w, h) => { for (let i = 0; i < 46; i++) { const x = rnd() * w, v = 130 + rnd() * 100; g.strokeStyle = `rgb(${v * 0.82},${v},${v * 0.45})`; g.lineWidth = 2.4; g.beginPath(); g.moveTo(x, h); g.quadraticCurveTo(x, h * 0.5, x + range(-14, 14), h * range(0.05, 0.6)); g.stroke(); } });
  for (const t of [leafTex, needleTex, fernTex, grassTex]) t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  const foliage = (map, alphaTest = 0.4) => { const m = new THREE.MeshStandardNodeMaterial({ map, alphaTest, side: THREE.DoubleSide, vertexColors: true, roughness: 0.9 }); m.normalNode = normalViewGeometry; m.envMapIntensity = 1; return m; };
  const leafM = foliage(leafTex), needleM = foliage(needleTex, 0.35), fernM = foliage(fernTex), grassM = foliage(grassTex);
  const barkM = new THREE.MeshStandardMaterial({ roughness: 0.95, vertexColors: true });

  function cards(list) {
    // each: origin, right, up (half extents as vectors), normal, shade
    const n = list.length, pos = new Float32Array(n * 12), nor = new Float32Array(n * 12), uv = new Float32Array(n * 8), col = new Float32Array(n * 12), idx = [];
    list.forEach((c, i) => {
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b], k) => {
        const o = i * 4 + k;
        pos.set([c.p.x + c.r.x * a + c.u.x * b, c.p.y + c.r.y * a + c.u.y * b, c.p.z + c.r.z * a + c.u.z * b], o * 3);
        nor.set([c.n.x, c.n.y, c.n.z], o * 3);
        uv.set([(a + 1) / 2, (b + 1) / 2], o * 2);
        col.set([c.s, c.s, c.s], o * 3);
      });
      idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    });
    const g = new THREE.BufferGeometry();
    for (const [k, a, s] of [["position", pos, 3], ["normal", nor, 3], ["uv", uv, 2], ["color", col, 3]]) g.setAttribute(k, new THREE.BufferAttribute(a, s));
    g.setIndex(idx);
    return g;
  }
  const vec = (x, y, z) => new V3(x, y, z);
  function trunk(h, r, colour, lean = 0, limbs = []) {
    const paint = (g) => { const c = new THREE.Color(colour), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const k = range(0.8, 1.15); a.set([c.r * k, c.g * k, c.b * k], i * 3); } g.setAttribute("color", new THREE.BufferAttribute(a, 3)); return g; };
    const g = [paint(new THREE.CylinderGeometry(r * 0.25, r, h, 9, 4).translate(0, h / 2 - 0.4, 0))];
    for (const [y, a, l] of limbs) g.push(paint(new THREE.CylinderGeometry(r * 0.12, r * 0.34, l, 5).translate(0, l / 2, 0).rotateZ(-0.75).rotateY(a).translate(0, y, 0)));
    return mergeGeometries(g);
  }
  function broadleaf(h, n, size, blobs) {
    const out = [], core = vec(0, blobs[0][1], 0);
    for (let i = 0; i < n; i++) {
      const b = blobs[(rnd() * blobs.length) | 0], a = rnd() * 6.28, z = rnd() * 2 - 1, k = 0.55 + 0.45 * Math.sqrt(rnd()), q = Math.sqrt(1 - z * z);
      const d = vec(Math.cos(a) * q, z, Math.sin(a) * q), p = vec(b[0] + d.x * b[3] * k, b[1] + d.y * b[4] * k, b[2] + d.z * b[3] * k);
      const r = vec(-d.z, range(-0.4, 0.4), d.x).normalize(), u = d.clone().cross(r).normalize().add(vec(range(-0.4, 0.4), 0, range(-0.4, 0.4))).normalize(), s = size * range(0.75, 1.25);
      out.push({ p, r: r.multiplyScalar(s), u: u.multiplyScalar(s), n: d.clone().multiplyScalar(0.55).add(p.clone().sub(core).normalize()).add(vec(0, 0.4, 0)).normalize(), s: clamp(0.45 + 0.55 * k * (0.6 + 0.4 * (p.y / h)) + z * 0.14, 0.3, 1.1) });
    }
    return cards(out);
  }
  function conifer(h, from, reach, gap, arms, droop, plate) {
    const out = [];
    for (let y = from * h; y < h * 0.985; y += gap * range(0.75, 1.25)) {
      const t = (y / h - from) / (1 - from), len = reach(t) * range(0.8, 1.15), a0 = rnd() * 6.28;
      for (let i = 0; i < arms; i++) {
        const a = a0 + (i / arms) * 6.28 + range(-0.3, 0.3), l = len * range(0.7, 1.15), d = vec(Math.cos(a), droop * range(0.6, 1.4), Math.sin(a)).normalize(), side = vec(-Math.sin(a), 0, Math.cos(a));
        for (const tilt of plate ? [range(-0.35, 0.35)] : [0.5, -0.5]) out.push({ p: vec(0, y, 0).addScaledVector(d, l / 2), r: d.clone().multiplyScalar(l / 2), u: side.clone().addScaledVector(vec(0, 1, 0), tilt).normalize().multiplyScalar(l * 0.36 + 0.12), n: vec(d.x * 0.55, 0.85, d.z * 0.55).normalize(), s: 0.62 + 0.4 * t });
      }
    }
    return cards(out);
  }
  const bare = 0x6f6860;
  const SPECIES = {
    pine: [0, 1].map((i) => ({ wood: trunk(25, 0.34, bare), leaf: conifer(25, 0.36 + i * 0.1, (t) => 5.2 * Math.pow(Math.sin(Math.min(1, t * 1.25 + 0.22) * 2.1), 0.8) * (1 - t * 0.55) + 0.5, 1.15, 6, 0.2, true), mat: needleM })),
    spruce: [0, 1].map(() => ({ wood: trunk(15, 0.2, 0x5b4a3c), leaf: conifer(15, 0.05, (t) => 3.3 * (1 - t) + 0.35, 0.62, 7, -0.22, true), mat: needleM })),
    maple: [0, 1, 2].map((i) => ({ wood: trunk(11, 0.24, 0x6e675e, 0, [[4, 0.4, 5], [5, 2.4, 4.6], [5.6, 4.4, 4.2]]), leaf: broadleaf(16, 330, 0.95, [[0, 10.6, 0, 3.5, 4.8], [0, 10.6, 0, 3.5, 4.8], [2.2 - i, 8.6, 1.6, 2.4, 2.2], [-2.2, 9.4, -1.4 + i, 2.1, 2.3], [0.8, 7.2, -2.3, 1.8, 1.6], [-1, 12.4, 1.9, 1.7, 2], [1.6, 12.8, -0.9, 1.6, 1.9]]), mat: leafM })),
    birch: [0].map(() => ({ wood: trunk(13, 0.15, 0xd9d6cc), leaf: broadleaf(16, 130, 0.85, [[0, 11, 0, 2.2, 4.2], [0.7, 8, 0.4, 1.9, 2.4]]), mat: leafM })),
    bush: [0, 1].map(() => ({ leaf: broadleaf(1.8, 42, 0.55, [[0, 0.8, 0, 1, 0.8], [0.5, 0.7, 0.4, 0.8, 0.7]]), mat: leafM })),
    fern: [0].map(() => ({ leaf: cards([0, 1.05, 2.1].map((a) => ({ p: vec(0, 0.38, 0), r: vec(Math.cos(a) * 0.55, 0, Math.sin(a) * 0.55), u: vec(0, 0.42, 0), n: vec(0, 1, 0), s: 0.95 }))), mat: fernM })),
    grass: [0].map(() => ({ leaf: cards([0, 1.57].map((a) => ({ p: vec(0, 0.07, 0), r: vec(Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2), u: vec(0, 0.1, 0), n: vec(0, 1, 0), s: 1 }))), mat: grassM })),
    farLeaf: [0].map(() => ({ leaf: broadleaf(15, 20, 2.5, [[0, 9, 0, 3, 4.2], [1.6, 6.4, 1, 2.4, 3], [-1.4, 7.4, -1.2, 2.2, 3]]), mat: leafM })),
    farNeedle: [0].map(() => ({ leaf: cards([0, 1.05, 2.1].flatMap((a) => [0.2, 0.42, 0.62, 0.8].map((t) => ({ p: vec(0, 18 * t + 1.5, 0), r: vec(Math.cos(a), 0, Math.sin(a)).multiplyScalar(4.1 * (1.08 - t)), u: vec(0, 3.1 * (1.15 - t * 0.6), 0), n: vec(Math.sin(a) * 0.3, 0.95, Math.cos(a) * 0.3).normalize(), s: 0.5 + t * 0.5 })))), mat: leafM }))
  };
  const TINT = { pine: [0.185, 0.46, 0.25], spruce: [0.2, 0.36, 0.17], maple: [0.215, 0.62, 0.32], birch: [0.205, 0.6, 0.4], bush: [0.21, 0.58, 0.33], fern: [0.22, 0.65, 0.42], farLeaf: [0.21, 0.56, 0.26], farNeedle: [0.2, 0.46, 0.15], grass: [0.19, 0.5, 0.42] };
  const planted = {}, trunks = [];
  const inRooms = (e, n, m = 0.5) => rooms.some((q) => { const a = e - q.at[0], b = n - q.at[1], X = a * q.c + b * q.s, Z = a * q.s - b * q.c; return X > q.x0 - m && X < q.x1 + m && Z > q.z0 - m && Z < q.z1 + m; });
  const plant = (kind, e, n, s = 1) => { if (kind === "bush") while (s > 0.5 && inRooms(e, n, 0.2 + s * 1.6)) s *= 0.85; /* keep leaves out of the rooms */ if (!inRooms(e, n) && !(kind === "bush" && s <= 0.5)) (planted[kind] ||= []).push([e, n, s]); };
  function grow(shadow) {
    const m4 = new THREE.Matrix4(), c = new THREE.Color(), up = vec(0, 1, 0);
    for (const [kind, list] of Object.entries(planted)) {
      SPECIES[kind].forEach((sp, v, all) => {
        const chunks = new Map(), wide = kind.startsWith("far");
        list.forEach((t, i) => { if (i % all.length !== v) return; const k = wide ? `${Math.floor(t[0] / 256)},${Math.floor(t[1] / 256)}` : "all"; chunks.has(k) ? chunks.get(k).push(t) : chunks.set(k, [t]); });
        for (const set of chunks.values()) {
          const meshes = [new THREE.InstancedMesh(sp.leaf, sp.mat, set.length)];
          if (sp.wood) meshes.push(new THREE.InstancedMesh(sp.wood, barkM, set.length));
          set.forEach(([e, n, s], i) => {
            m4.compose(vec(e, groundY(e, n) - 0.05, -n), q4.setFromAxisAngle(up, rnd() * 6.28), vec(s * range(0.9, 1.1), s, s * range(0.9, 1.1)));
            meshes.forEach((m) => m.setMatrixAt(i, m4));
            const [h, sa, l] = TINT[kind];
            c.setHSL(h + range(-0.025, 0.02), sa * range(0.8, 1.1), l * range(0.82, 1.2) + 0.12);
            meshes[0].setColorAt(i, c);
          });
          meshes.forEach((m) => { m.castShadow = shadow && !wide; m.receiveShadow = !wide; scene.add(m); });
        }
      });
      delete planted[kind];
    }
  }

  // Where trees may not stand
  const clearLines = [...PLAN.asphalt.lines, ...PLAN.gravel, [PLAN.trail, 1.6], ...D.roads.map((r) => [r.p, r.w + (r.main ? 6 : 1)])];
  const clearPolys = [PLAN.asphalt.poly, PLAN.clearing, ...PLAN.lawns];
  const blocked = (e, n, m, feet) => (feet === undefined ? [...solids, ...footprints] : solids).some((s) => { if (feet !== undefined && s.y1 !== undefined && (feet > s.y1 - 0.3 || feet + 1.4 < s.y0)) return false; const dx = e - s.at[0], dy = n - s.at[1], c = Math.cos(s.yaw), k = Math.sin(s.yaw); return Math.abs(dx * c + dy * k) < s.x + m && Math.abs(dx * k - dy * c) < s.z + m; });
  const open = (e, n, m) => clearPolys.some((P) => inPoly(P, e, n)) || clearLines.some(([P, w]) => toSeg(P, e, n) < w / 2 + m) || blocked(e, n, m);
  const tree = (kind, e, n, s) => { plant(kind, e, n, s); if (!inRooms(e, n)) trunks.push([e, n, 0.35 * s]); };

  // The pines among the log cabins and the trees that frame the house, placed from photos
  for (const [k, e, n, s] of [["pine", -70.2, -26, 1.1], ["pine", -69, -23.6, 1.05], ["pine", -67.6, -21.4, 1.12], ["pine", -61.4, -17.2, 1.15], ["pine", -72, -33.4, 1], ["pine", -82.5, -26, 1.1], ["pine", -80.5, -20, 1.05], ["pine", -83, -33, 1.1], ["pine", -77.5, -13, 1.1], ["pine", -73, -6, 1], ["pine", -84, -15, 1.12], ["pine", -53.6, -14.5, 1.05],
    ["maple", -50.8, -11.5, 0.6], ["birch", -49.2, -5.8, 0.5], ["maple", -12.4, 3.4, 0.95], ["birch", -14, 8.6, 0.95], ["maple", -8.5, 12, 0.9], ["spruce", -57, 9.8, 0.75], ["spruce", -34.5, 12.6, 0.9], ["pine", -37.5, 17.5, 0.7], ["spruce", -63.5, -44.5, 0.8], ["pine", -62, -52, 0.8]]) tree(k, e, n, s);
  for (const [e, n, s] of [[-50.6, -11, 3.4], [-52.8, -17.2, 2.8], [-48, -5, 2.5], [-43.8, 2.4, 2.5], [-40.6, 7.4, 2.4], [-38, 12, 2.2], [-64.6, -37.6, 2.8], [-66, -40.5, 2.2], [-14.6, -26.4, 1.5], [-21.4, -14.2, 1.7], [-24.2, -13.6, 1.4], [-48, -2.6, 1.3], [-46.4, 1.4, 1.2], [-51.5, -13.6, 1.6], [-53.8, -19.6, 1.4], [-55.8, 0.2, 1.1], [-41.6, 7.6, 1.5], [-39.4, 9.8, 1.4], [-60, -40.5, 0.9], [-50, -46.5, 1.3], [-39.6, -35.4, 0.8]]) plant("bush", e, n, s);

  const nt = ints(D.nearTrees);
  for (let i = 0; i < nt.length; i += 2) {
    const e = nt[i] / 100, n = nt[i + 1] / 100;
    if (open(e, n, 2.2)) continue;
    const upland = (e - 0) * SEAWARD[0] + (n + 24) * SEAWARD[1] < -8, r = rnd(), dHill = Math.hypot(e + 82, n - 26);
    const shrubby = upland && dHill > 6 && dHill < 34 && e > -84; // regrowth between the cottages and the clearing
    if (shrubby && r < 0.86) { plant("bush", e, n, range(2, 3.4)); plant("bush", e + range(-2.5, 2.5), n + range(-2.5, 2.5), range(1.2, 2)); if (r < 0.2) tree("birch", e, n, range(0.3, 0.55)); continue; }
    const kind = upland ? (r < 0.4 ? "pine" : r < 0.62 ? "spruce" : r < 0.92 ? "maple" : "birch") : r < 0.72 ? "maple" : r < 0.84 ? "birch" : r < 0.93 ? "pine" : "spruce";
    tree(kind, e, n, range(0.72, 1.12));
  }
  for (let i = 0; i < 9000; i++) { const e = range(near.x0 + 2, near.x1 - 2), n = range(-near.y1 + 2, near.y1 - 2); if (!open(e, n, 0.7)) plant(rnd() < 0.86 ? "fern" : "bush", e, n, range(0.6, 1.25)); }
  grow(true);
  for (let i = 0; i < 90000; i++) { const P = [...PLAN.lawns, PLAN.clearing][i % 6], a = P[(rnd() * P.length) | 0], b = P[(rnd() * P.length) | 0], c = P[(rnd() * P.length) | 0], u = rnd(), v = rnd() * (1 - u), e = a[0] + (b[0] - a[0]) * u + (c[0] - a[0]) * v, n = a[1] + (b[1] - a[1]) * u + (c[1] - a[1]) * v; if (inPoly(P, e, n) && !PLAN.asphalt.lines.some(([Q, w]) => toSeg(Q, e, n) < w / 2 + 0.2) && !inPoly(PLAN.asphalt.poly, e, n)) plant("grass", e, n, range(0.6, 1.3)); }
  grow(false);
  const mt = ints(D.trees);
  for (let i = 0; i < mt.length; i += 2) { const e = mt[i] / 30, n = mt[i + 1] / 30, r = noise(e / 90, n / 90) * 0.6 + rnd() * 0.4; plant(r < (e * SEAWARD[0] + (n + 24) * SEAWARD[1] < 0 ? 0.52 : 0.33) ? "farNeedle" : "farLeaf", e, n, range(0.75, 1.2)); if (Math.hypot(e - 200, n + 130) < 330) trunks.push([e, n, 0.3]); }
  grow(false);

  // Boulders: the shoreline, and the ledge beside the Hilltop clearing
  {
    let rock = new THREE.IcosahedronGeometry(1, 3); rock.deleteAttribute("uv"); rock.deleteAttribute("normal"); rock = mergeVertices(rock, 1e-3); const p = rock.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.72 + 0.5 * noise(x * 1.7 + 5 + z, y * 1.7 + 9 - z); p.setXYZ(i, x * k, y * k * 0.7, z * k); }
    rock.computeVertexNormals();
    const spots = [];
    for (let i = 0; i < 400000 && spots.length < 4200; i++) { const local = i % 3, e = local ? range(330, 500) : range(-120, 1000), n = local ? range(-400, -190) : range(-1000, 640), h = groundY(e, n); if (h > 0.05 && h < 2.7) spots.push([e, n, h > 1.5 ? range(0.2, 0.9) : range(0.12, 0.5)]); }
    for (let i = 0; i < 46; i++) spots.push([-93 + range(-3, 3), 24 + range(-9, 9), range(0.4, 1.5)]);
    const m = new THREE.InstancedMesh(rock, new THREE.MeshStandardMaterial({ roughness: 0.95 }), spots.length), m4 = new THREE.Matrix4(), c = new THREE.Color();
    spots.forEach(([e, n, s], i) => { m.setMatrixAt(i, m4.compose(vec(e, groundY(e, n) + s * 0.1, -n), q4.setFromEuler(eul.set(rnd(), rnd() * 6, rnd())), vec(s, s * range(0.6, 1), s))); m.setColorAt(i, c.setHSL(range(0.06, 0.12), range(0.03, 0.12), range(0.2, 0.4))); });
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
  }

  // ─── Views ─────────────────────────────────────────────────────────────────────────────────
  const EYE = 1.65;
  const state = { mode: "orbit", yaw: 0, pitch: 0, spin: !reduceMotion, busy: null };
  const orbit = { t: vec(-45, groundY(-45, -10) + 1, 10), r: 125, th: 0.5, ph: 0.95 };
  const pos = vec(0, 0, 0);
  const heading = (e, n) => Math.atan2(-e, n); // yaw that looks toward east e, north n
  const lookDir = (yaw, pitch) => vec(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
  function applyOrbit() {
    const { t, r, th, ph } = orbit;
    camera.position.set(t.x + r * Math.sin(ph) * Math.sin(th), t.y + r * Math.cos(ph), t.z + r * Math.sin(ph) * Math.cos(th));
    camera.position.y = Math.max(camera.position.y, Math.max(SEA, groundY(camera.position.x, -camera.position.z)) + 1.5);
    camera.lookAt(t);
  }
  function applyLook() { camera.position.copy(pos); camera.lookAt(pos.clone().add(lookDir(state.yaw, state.pitch))); }
  function adoptCamera() { const d = camera.getWorldDirection(vec(0, 0, 0)); pos.copy(camera.position); state.yaw = Math.atan2(-d.x, -d.z); state.pitch = Math.asin(clamp(d.y, -0.99, 0.99)); }
  function setMode(m) {
    if (m === state.mode) return;
    state.spin = false; keys.clear(); state.walkTo = null;
    if (m === "orbit") {
      const d = lookDir(state.yaw, state.pitch), hit = march(pos, d, 260) || pos.clone().addScaledVector(d, 60);
      orbit.t.copy(hit); const o = pos.clone().sub(hit); orbit.r = clamp(o.length(), 12, 4000); orbit.ph = clamp(Math.acos(clamp(o.y / o.length(), -1, 1)), 0.05, 1.53); orbit.th = Math.atan2(o.x, o.z);
    } else {
      if (state.mode === "orbit") adoptCamera();
      if (m === "walk") {
        const hit = state.mode === "orbit" ? orbit.t : pos;
        let e = hit.x, n = -hit.z;
        const near0 = state.mode === "fly" ? pos.y - EYE + 0.4 : groundY(e, n) + 1.9;
        for (let k = 0; k < 60 && (blocked(e, n, 0.1, surface(e, n, near0)) || groundY(e, n) < SEA); k++) { e -= SEAWARD[0]; n -= SEAWARD[1]; }
        pos.set(e, Math.max(SEA, surface(e, n, near0)) + EYE, -n); state.pitch = 0;
      }
    }
    state.mode = m;
    hud();
  }
  // First ground hit along a ray, by stepping
  function march(o, d, max = 1500) {
    const p = o.clone();
    for (let s = 0; s < max; ) { const gap = p.y - Math.max(SEA, groundY(p.x, -p.z)); if (gap < 0.03) return p; const st = Math.max(0.05, gap * 0.45); p.addScaledVector(d, st); s += st; }
    return null;
  }
  // Floors and decks under the cursor, for click-to-walk
  function floorHit(r) {
    let best = null, bt = 60;
    for (const f of floors) { const y = f.yb === f.y ? f.y : (f.y + f.yb) / 2, t = (y - r.origin.y) / r.direction.y; if (!(t > 0.2 && t < bt)) continue; const p = r.origin.clone().addScaledVector(r.direction, t); if (within(f, p.x, -p.z)) { best = p; bt = t; } }
    const g = best && march(r.origin, r.direction, bt); return g && g.distanceTo(r.origin) < bt - 0.5 ? null : best;
  }
  const VIEWS = {
    overview: { mode: "orbit", t: [-45, -10], r: 125, th: 0.75, ph: 0.98 },
    entrance: { mode: "walk", at: [-3, -26], to: [-34, -12] },
    office: { mode: "walk", at: [-41.5, -17.5], to: [-32, -9.5] },
    cabins: { mode: "walk", at: [-60, -29.5], to: [-76, -24] },
    seven: { mode: "walk", at: [-58.4, -19.5], to: [-60.4, 1] },
    hilltop: { mode: "walk", at: [-88.5, 14], to: [-79, 40] },
    ten: { mode: "walk", at: [-48.6, -34], to: [-60, -47] },
    shore: { mode: "walk", at: [398, -276], to: [560, -205] },
    coast: { mode: "fly", at: [470, -420], y: 95, to: [-60, 10], ty: 45 }
  };
  for (const [id, v] of Object.entries(ROOMS.views)) VIEWS[id] = { mode: "walk", at: plot(v.b.at, v.b.yaw, v.x, v.z), to: plot(v.b.at, v.b.yaw, v.tx, v.tz), y: v.b.y + (v.up || 0) + EYE, indoors: true };
  rooms.sort((a, b) => (a.x1 - a.x0) * (a.z1 - a.z0) - (b.x1 - b.x0) * (b.z1 - b.z0)); // a bathroom inside a bigger outline wins
  const indoors = (p = camera.position) => rooms.find((q) => { const w = within(q, p.x, -p.z); return w && p.y > q.y - 0.2 && p.y < q.y + 2.8; });
  function jump(id) {
    const v = VIEWS[id], from = camera.position.clone(), q0 = camera.quaternion.clone();
    state.spin = false; state.walkTo = null; keys.clear();
    if (v.mode === "orbit") { orbit.t.set(v.t[0], groundY(...v.t) + 1, -v.t[1]); Object.assign(orbit, { r: v.r, th: v.th, ph: v.ph }); }
    else { const y = v.y ?? Math.max(SEA, surface(...v.at, groundY(...v.at) + 0.5)) + EYE; pos.set(v.at[0], y, -v.at[1]); const dx = v.to[0] - v.at[0], dn = v.to[1] - v.at[1]; state.yaw = heading(dx, dn); state.pitch = v.indoors ? -0.12 : v.ty === undefined ? 0.03 : Math.atan2(v.ty - y, Math.hypot(dx, dn)); }
    state.mode = v.mode;
    v.mode === "orbit" ? applyOrbit() : applyLook();
    const to = camera.position.clone(), q1 = camera.quaternion.clone(), dist = from.distanceTo(to);
    if (!reduceMotion && dist > 1) { state.busy = { from, to, q0, q1, t: 0, dur: clamp(dist / 130, 1.1, 3.2), lift: clamp(dist * 0.16, 2, 90) }; camera.position.copy(from); camera.quaternion.copy(q0); }
    hud();
  }

  const canvas = renderer.domElement, keys = new Set(), pointers = new Map(), ray = new THREE.Raycaster();
  let moved = 0, hover = null, pinch = null;
  const rayAt = (x, y) => { ray.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), camera); return ray; };
  function pick(x, y) { const h = rayAt(x, y).intersectObjects(picks, false)[0]; if (!h || h.distance > 420) return null; const g = march(ray.ray.origin, ray.ray.direction, h.distance); return g && g.distanceTo(ray.ray.origin) < h.distance - 3 ? null : h; }
  function pan(dx, dy) { const k = orbit.r * 0.0014, s = Math.sin(orbit.th), c = Math.cos(orbit.th); orbit.t.x += (-dx * c - dy * s) * k; orbit.t.z += (dx * s - dy * c) * k; orbit.t.x = clamp(orbit.t.x, -1500, 1500); orbit.t.z = clamp(orbit.t.z, -1500, 1500); orbit.t.y = Math.max(SEA, groundY(orbit.t.x, -orbit.t.z)) + 1; }
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  canvas.addEventListener("pointerdown", (e) => { canvas.setPointerCapture(e.pointerId); pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, pan: e.button === 2 || e.shiftKey }); moved = 0; state.spin = false; if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), r: orbit.r }; } });
  canvas.addEventListener("pointermove", (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) { if (e.pointerType === "mouse") hover = [e.clientX, e.clientY]; return; }
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
    if (state.busy || moved < 4) return;
    $("tooltip").style.display = "none";
    if (state.mode === "orbit") {
      if (pointers.size === 2) { const [a, b] = [...pointers.values()]; orbit.r = clamp((pinch.r * pinch.d) / Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), 8, 4000); pan(dx / 2, dy / 2); }
      else if (p.pan) pan(dx, dy);
      else { orbit.th -= dx * 0.005; orbit.ph = clamp(orbit.ph - dy * 0.005, 0.05, 1.53); }
      applyOrbit();
    } else { state.yaw += dx * 0.0035; state.pitch = clamp(state.pitch + dy * 0.0035, -1.45, 1.45); }
  });
  const lift = (e) => {
    if (!pointers.has(e.pointerId)) return;
    const single = pointers.size === 1; pointers.delete(e.pointerId);
    if (single && moved < 6 && e.type === "pointerup" && state.mode === "walk" && !state.busy) { const r = rayAt(e.clientX, e.clientY).ray, g = floorHit(r) || march(r.origin, r.direction, 160); if (g) state.walkTo = [g.x, -g.z]; }
  };
  canvas.addEventListener("pointerup", lift); canvas.addEventListener("pointercancel", lift);
  canvas.addEventListener("pointerleave", () => { hover = null; $("tooltip").style.display = "none"; });
  canvas.addEventListener("wheel", (e) => { e.preventDefault(); if (state.busy) return; state.spin = false; if (state.mode === "orbit") { orbit.r = clamp(orbit.r * Math.exp(e.deltaY * 0.0011), 8, 4000); applyOrbit(); } else if (state.mode === "fly") pos.addScaledVector(lookDir(state.yaw, state.pitch), -e.deltaY * 0.05); }, { passive: false });
  const MOVES = ["KeyW", "KeyA", "KeyS", "KeyD", "KeyQ", "KeyE", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "ShiftLeft", "ShiftRight"];
  addEventListener("keydown", (e) => { if (!MOVES.includes(e.code) || e.metaKey || e.ctrlKey || e.altKey || state.mode === "orbit") return; if (document.activeElement?.tagName === "BUTTON") document.activeElement.blur(); keys.add(e.code); $("tooltip").style.display = "none"; if (!e.code.startsWith("Shift")) { state.walkTo = null; e.preventDefault(); } });
  addEventListener("keyup", (e) => keys.delete(e.code));
  addEventListener("blur", () => keys.clear());

  const free = (e, n, feet = pos.y - EYE) => !blocked(e, n, 0, feet) && !trunks.some((t) => (e - t[0]) ** 2 + (n - t[1]) ** 2 < (t[2] + 0.2) ** 2) && groundY(e, n) > SEA - 0.35 && inside(mid, e, n, 30);
  function step(dx, dn) { // slide along whatever is in the way
    const e = pos.x, n = -pos.z, stuck = !free(e, n);
    const ok = (a, b) => stuck || free(a, b);
    if (ok(e + dx, n + dn)) { pos.x += dx; pos.z -= dn; return true; }
    if (ok(e + dx, n)) { pos.x += dx; return Math.abs(dx) > 1e-3; }
    if (ok(e, n + dn)) { pos.z -= dn; return Math.abs(dn) > 1e-3; }
    return false;
  }

  // ─── HUD ───────────────────────────────────────────────────────────────────────────────────
  const labels = markers.map((m) => { const d = document.createElement("div"); d.className = "marker"; d.textContent = m.no; $("markers").append(d); return { ...m, d }; });
  let showLabels = true;
  const PLACES = [["Parking lot", -44, -22, 14], ["Office", -34, -11, 7], ["Owner's house", -26, -4, 9], ["Log cabins", -72, -28, 14], ["Cottage 6", -66, -11, 6], ["Cottage 7", -61, 1, 8], ["Cottages 8 and 9", -46, 18, 11], ["Cottage 11", -27, 36, 8], ["Cottage 10", -57, -46, 8], ["The Hilltop", -82, 28, 18], ["Front lawn", -32, -42, 18]];
  function where(e, n) {
    const q = state.mode !== "orbit" && indoors(); if (q) return q.name;
    const p = PLACES.find((q) => Math.hypot(e - q[1], n - q[2]) < q[3]);
    if (p) return p[0];
    if (groundY(e, n) < 0.3) return "Penobscot Bay";
    if (groundY(e, n) < 6.5 && inside(mid, e, n)) return "Shoreline";
    if (toSeg(main, e, n) < 7) return "Route 1";
    const lane = D.roads.find((r) => !r.main && toSeg(r.p, e, n) < 5);
    if (lane) return lane.name || "Gravel lane";
    return e < 0 && e > -100 && Math.abs(n) < 60 ? "Pine Grove woods" : "Woods";
  }
  function hud() {
    $("tooltip").style.display = "none";
    const m = state.mode;
    $("stat-mode").textContent = { orbit: "OVERHEAD", walk: "ON FOOT", fly: "FLYING" }[m];
    for (const k of ["orbit", "walk", "fly"]) { $("btn-" + k).setAttribute("aria-pressed", String(k === m)); $("hint-" + k).hidden = k !== m; }
  }
  for (const k of ["orbit", "walk", "fly"]) $("btn-" + k).addEventListener("click", () => setMode(k));
  $("btn-labels").addEventListener("click", (e) => { showLabels = !showLabels; e.currentTarget.setAttribute("aria-pressed", String(showLabels)); });
  document.querySelectorAll("[data-jump]").forEach((b) => b.addEventListener("click", () => jump(b.dataset.jump)));

  // ─── Loop ──────────────────────────────────────────────────────────────────────────────────
  const shade = { c: vec(1e9, 0, 0), size: 0 };
  let lit = false;
  function aimSun() {
    const inside1 = !state.busy && state.mode !== "orbit" && !!indoors();
    if (inside1 !== lit) { lit = inside1; scene.environment = lit ? lamplight : sky; scene.environmentIntensity = lit ? 0.95 : 0.72; }
    const d = camera.getWorldDirection(vec(0, 0, 0)), high = camera.position.y - groundY(camera.position.x, -camera.position.z);
    const hit = high > 12 ? march(camera.position, d, 700) : null, c = hit || camera.position.clone().addScaledVector(d.setY(0).normalize(), 34);
    c.x = clamp(c.x, -900, 900); c.z = clamp(c.z, -900, 900); c.y = groundY(c.x, -c.z);
    if (inside1) c.copy(camera.position);
    const want = inside1 ? 26 : high > 12 ? clamp(camera.position.distanceTo(c) * 0.85, 70, 230) : 62;
    sun.shadow.normalBias = inside1 ? 0.012 : 0.06;
    if (c.distanceTo(shade.c) < shade.size * 0.12 && Math.abs(want - shade.size) < shade.size * 0.2) return;
    shade.c.copy(c); shade.size = want;
    const s = sun.shadow.camera;
    s.left = s.bottom = -want; s.right = s.top = want; s.near = 1; s.far = 900; s.updateProjectionMatrix();
    sun.target.position.copy(c); sun.position.copy(c).addScaledVector(sunDir, 420);
    sun.updateMatrixWorld(); sun.target.updateMatrixWorld();
    sun.shadow.needsUpdate = true;
  }
  let last = performance.now(), tick = 0;
  applyOrbit(); hud();
  function animate() {
    requestAnimationFrame(animate);
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (state.busy) {
      const b = state.busy; b.t = Math.min(1, b.t + dt / b.dur);
      const k = b.t * b.t * (3 - 2 * b.t);
      camera.position.lerpVectors(b.from, b.to, k); camera.position.y = Math.max(camera.position.y + Math.sin(k * Math.PI) * b.lift, groundY(camera.position.x, -camera.position.z) + 1.4);
      camera.quaternion.slerpQuaternions(b.q0, b.q1, k);
      if (b.t === 1) state.busy = null;
    } else if (state.mode === "orbit") { if (state.spin) { orbit.th += dt * 0.05; applyOrbit(); } }
    else {
      const on = (...k) => k.some((c) => keys.has(c)), fast = on("ShiftLeft", "ShiftRight");
      const f = +on("KeyW", "ArrowUp") - +on("KeyS", "ArrowDown"), s = +on("KeyD") - +on("KeyA");
      state.yaw += (+on("ArrowLeft") - +on("ArrowRight")) * dt * 1.6;
      if (state.mode === "walk") {
        const v = (fast ? 9 : 2.6) * dt, fe = -Math.sin(state.yaw), fn = Math.cos(state.yaw), l = Math.hypot(f, s) || 1;
        if (f || s) step(((fe * f + fn * s) / l) * v, ((fn * f - fe * s) / l) * v);
        else if (state.walkTo) { const dx = state.walkTo[0] - pos.x, dn = state.walkTo[1] + pos.z, d = Math.hypot(dx, dn), w = Math.min(d, 4 * dt); if (d < 0.3 || !step((dx / d) * w, (dn / d) * w)) state.walkTo = null; }
        const y = Math.max(SEA, surface(pos.x, -pos.z, pos.y - EYE)) + EYE; pos.y += (y - pos.y) * Math.min(1, dt * 12);
      } else {
        const v = (fast ? 110 : 26) * dt, d = lookDir(state.yaw, state.pitch);
        pos.addScaledVector(d, f * v).addScaledVector(vec(Math.cos(state.yaw), 0, -Math.sin(state.yaw)), s * v); pos.y += (+on("KeyE") - +on("KeyQ")) * v;
        pos.x = clamp(pos.x, -4000, 4000); pos.z = clamp(pos.z, -4000, 4000); pos.y = clamp(pos.y, Math.max(SEA, groundY(pos.x, -pos.z)) + 1.2, 2500);
      }
      applyLook();
    }
    aimSun();
    camera.updateMatrixWorld();
    const v = vec(0, 0, 0), fwd = camera.getWorldDirection(vec(0, 0, 0)), inRoom = !!indoors(), nearPlane = state.mode === "walk" && !state.busy ? 0.06 : 0.25;
    if (camera.near !== nearPlane) { camera.near = nearPlane; camera.updateProjectionMatrix(); }
    for (const m of labels) {
      const dist = m.p.distanceTo(camera.position), ahead = v.copy(m.p).sub(camera.position).dot(fwd) > 0;
      const vis = showLabels && !inRoom && ahead && dist < 330 && dist > 5; m.d.hidden = !vis;
      if (vis) { v.copy(m.p).project(camera); m.d.style.transform = `translate(${((v.x + 1) / 2) * innerWidth}px, ${((1 - v.y) / 2) * innerHeight}px) translate(-50%, -50%)`; m.d.style.opacity = clamp(1.25 - dist / 330, 0.35, 1); }
    }
    if (hover && !pointers.size) {
      const h = !inRoom && pick(...hover), t = $("tooltip");
      if (h) { const u = h.object.userData; $("tt-name").textContent = u.name; $("tt-mat").textContent = u.mat; $("tt-desc").textContent = u.desc; t.style.display = "block"; t.style.left = Math.min(innerWidth - 260, hover[0] + 16) + "px"; t.style.top = Math.min(innerHeight - 130, hover[1] + 16) + "px"; } else t.style.display = "none";
      hover = null;
    }
    if (tick++ % 12 === 0) {
      const at = state.mode === "orbit" ? orbit.t : camera.position, e = at.x, n = -at.z, d = (Math.atan2(fwd.x, -fwd.z) * 180) / Math.PI;
      $("stat-loc").textContent = where(e, n).toUpperCase();
      $("stat-alt").textContent = `${Math.round(Math.max(0, state.mode === "fly" ? camera.position.y : groundY(e, n)) * 3.281)} FT`;
      $("stat-dir").textContent = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(((d + 360) % 360) / 45) % 8];
    }
    kit.frame();
  }
  animate();
  document.body.classList.add("ready");
  window.diagram = { kit, state, orbit, pos, jump, setMode, groundY, free, step, picks, keys, VIEWS, get shade() { return shade; }, rooms, surface, blocked, solids, plot, indoors };
})().catch((e) => {
  console.error(e);
  window.diagramError = String(e.stack || e);
  document.getElementById("loading").textContent = "THIS BROWSER COULD NOT DRAW THE SCENE";
});
