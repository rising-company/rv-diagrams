// Room layouts and furniture, judged from the listing photos. Metres, on each building's own floor plan:
// x and z as in scene.js, y up from the floor. Furniture stands with its back at z = 0, facing +z, then turns by ry
// (0 faces +z, PI/2 faces +x, PI faces -z, -PI/2 faces -x).
window.PINE_GROVE_ROOM_MATERIALS = (M, rows, kit) => {
  const planks = (n, base, dark, light) => M({ map: rows(n, base, dark, light), roughness: 0.6 });
  const drawn = (w, h, fn, tile) => kit.drawn(w, h, fn, tile ? { tile } : undefined);
  return {
    pane: M({ color: 0x1c262b, roughness: 0.08, metalness: 0.1 }),
    ceil: M({ color: 0xf2f1ee }), inWhite: M({ color: 0xeceae4 }), inGrey: M({ color: 0xc2c4c6 }), inBlue: planks(7, "#dbe6ea", "#b9c8cf", "#eaf2f4"), inSky: M({ color: 0xb9c6d3 }), inTeal: M({ color: 0x6fb3b3 }), inPanel: M({ color: 0xdedfe0 }),
    logIn: planks(6, "#4b2a20", "#241210", "#6b4030"), redPine: planks(7, "#6d2a1b", "#43170f", "#84382a"), knotty: planks(8, "#c98a4e", "#a2682f", "#d79c62"), darkWood: M({ color: 0x4a2c1c, roughness: 0.6 }), pine: M({ color: 0xc88a45, roughness: 0.55 }),
    ceilPine: planks(11, "#c98743", "#a5672c", "#d8995a"), ceilWhite: planks(8, "#efeeea", "#c9c8c3", "#f8f8f5"),
    fGrey: planks(8, "#8d867e", "#6f6962", "#9b948c"), fOak: planks(9, "#a9753f", "#85572b", "#bb874f"), fBrown: planks(8, "#7c5a41", "#5b3f2c", "#8d6a50"), fPale: planks(7, "#c9b49b", "#ab957c", "#d5c2ab"), fRed: planks(9, "#7f4122", "#5f2d16", "#925031"), carpet: M({ color: 0x5b554f, roughness: 1 }),
    fTile: M({ map: drawn(128, 128, (g, w, h) => { g.fillStyle = "#e9e8e3"; g.fillRect(0, 0, w, h); g.fillStyle = "#2a2a2c"; for (const [x, y] of [[0, 0], [64, 64]]) g.fillRect(x, y, 20, 20); }, 0.3), roughness: 0.4 }), fStone: M({ map: drawn(128, 128, (g, w, h) => { g.fillStyle = "#cfc0a4"; g.fillRect(0, 0, w, h); g.strokeStyle = "#ab9c82"; g.lineWidth = 4; g.strokeRect(0, 0, w, h); }, 0.45), roughness: 0.5 }),
    stripe: M({ map: drawn(64, 128, (g, w, h) => { g.fillStyle = "#f1f1ef"; g.fillRect(0, 0, w, h); g.fillStyle = "#23409a"; g.fillRect(0, 0, w, h / 2); }, 0.62) }), check: M({ map: drawn(128, 128, (g, w, h) => { g.fillStyle = "#eef2f4"; g.fillRect(0, 0, w, h); g.fillStyle = "rgba(43,101,150,.55)"; g.fillRect(0, 0, w / 2, h); g.fillRect(0, 0, w, h / 2); }, 0.22) }),
    navy: M({ color: 0x1f2c52, roughness: 0.95 }), linen: M({ color: 0xf1f0ec, roughness: 0.95 }), charcoal: M({ color: 0x2d2a2b, roughness: 0.95 }), greyFab: M({ color: 0x62666b, roughness: 0.95 }), brownFab: M({ color: 0x6b5338, roughness: 0.95 }), blueFab: M({ color: 0x1f5f9c, roughness: 0.95 }), leather: M({ color: 0x1f1a19, roughness: 0.4 }), taupe: M({ color: 0x837a6e, roughness: 0.95 }), floral: M({ color: 0xe7c9b8, roughness: 0.95 }), rug: M({ color: 0x6b4a35, roughness: 1 }),
    butcher: M({ color: 0xc08d55, roughness: 0.5 }), granite: M({ color: 0x55524f, roughness: 0.25 }), marble: M({ color: 0xdcdcdc, roughness: 0.25 }), cabGrey: M({ color: 0xa3a7a9 }), cabCream: M({ color: 0xe1dbc0 }), hickory: planks(5, "#c0874b", "#8f5c2c", "#d29a5c"), appl: M({ color: 0xf0f0ee, roughness: 0.35 }), steel: M({ color: 0xa8abad, roughness: 0.3, metalness: 0.7 }), mirror: M({ color: 0xc9d6da, roughness: 0.05, metalness: 0.6 }), cherry: M({ color: 0x6e2417, roughness: 0.45 }), mint: M({ color: 0x9bd0bd }), lampshade: M({ color: 0xf6e6c4, emissive: 0xffd89a, emissiveIntensity: 0.5 }), art1: M({ color: 0x4f8fa6 }), art2: M({ color: 0xc7a65a }), art3: M({ color: 0x7f9c86 }), porcelain: M({ color: 0xf7f7f5, roughness: 0.2 })
  };
};

window.PINE_GROVE_ROOMS = (X) => {
  const { THREE, box, cyl, put, root, local, plot, frame, solids, footprints, panel, WIN, DOOR, deckbox, stand, room, slope, stepsDown, rail, kit, COTTAGES, HOUSE, WING, groundY } = X, PI = Math.PI;
  let level = 0; // floor height within the building, for upstairs

  // ─── Furniture ─────────────────────────────────────────────────────────────────────────────
  function item(x, z, ry, w, d, fn, solid = 1) {
    const keep = root.clone();
    root.multiply(new THREE.Matrix4().makeRotationY(ry).setPosition(x, level, z));
    fn(w, d);
    root.copy(keep);
    if (solid) solids.push({ at: plot(frame.at, frame.yaw, x + (Math.sin(ry) * d) / 2, z + (Math.cos(ry) * d) / 2), yaw: frame.yaw + ry, x: w / 2 + 0.03, z: d / 2 + 0.03, y0: frame.y + level, y1: frame.y + level + solid });
  }
  const legs = (mat, w, d, h, t = 0.05) => { for (const a of [-1, 1]) for (const b of [0, 1]) box(mat, t, h, t, a * (w / 2 - t), h / 2, b ? d - t : t); };
  const bed = (x, z, ry, w = 1.5, cover = "navy", head = "iron") => item(x, z, ry, w, 2.05, () => {
    box("charcoal", w, 0.22, 1.95, 0, 0.24, 1.05); box("linen", w, 0.2, 1.95, 0, 0.44, 1.05); box(cover, w + 0.08, 0.3, 1.45, 0, 0.44, 1.33);
    for (const s of [-1, 1]) put("linen", kit.roundedBox(w * 0.44, 0.16, 0.42, 0.07), s * w * 0.24, 0.62, 0.36);
    if (head === "iron") { for (const s of [-1, 1]) cyl("black", 0.025, 0.025, 1.2, (s * w) / 2, 0.6, 0.04); for (let i = 1; i < 7; i++) cyl("black", 0.01, 0.01, 0.55, -w / 2 + (i * w) / 7, 0.9, 0.04, 0, 0, 0, 6); box("black", w, 0.03, 0.03, 0, 1.17, 0.04); box("black", w, 0.03, 0.03, 0, 0.64, 0.04); }
    else { box(head, w + 0.1, 1.25, 0.1, 0, 0.62, 0.05); box(head, w + 0.1, 0.62, 0.08, 0, 0.31, 2.05); }
  }, 0.7);
  const sofa = (x, z, ry, w = 2, mat = "brownFab") => item(x, z, ry, w, 0.9, () => {
    put(mat, kit.roundedBox(w, 0.42, 0.88, 0.08), 0, 0.23, 0.46); put(mat, kit.roundedBox(w, 0.5, 0.24, 0.09), 0, 0.62, 0.14);
    for (const s of [-1, 1]) put(mat, kit.roundedBox(0.2, 0.6, 0.88, 0.08), s * (w / 2 - 0.1), 0.32, 0.46);
    const n = w > 1.2 ? 3 : 1; for (let i = 0; i < n; i++) put(mat, kit.roundedBox((w - 0.44) / n - 0.02, 0.14, 0.62, 0.05), -w / 2 + 0.22 + ((i + 0.5) * (w - 0.44)) / n, 0.5, 0.56);
  });
  const armchair = (x, z, ry, mat = "leather") => sofa(x, z, ry, 0.85, mat);
  const chair = (x, z, ry, mat = "cherry") => item(x, z, ry, 0.42, 0.42, () => { box(mat, 0.42, 0.04, 0.42, 0, 0.45, 0.21); legs(mat, 0.42, 0.42, 0.45, 0.035); for (let i = -2; i <= 2; i++) box(mat, 0.035, 0.45, 0.02, i * 0.085, 0.7, 0.02); box(mat, 0.42, 0.07, 0.03, 0, 0.94, 0.02); }, 0);
  const table = (x, z, w, d, top = "cherry", leg = top, h = 0.75) => item(x, z - d / 2, 0, w, d, () => { box(top, w, 0.045, d, 0, h - 0.02, d / 2); legs(leg, w, d, h - 0.04, 0.06); });
  const roundTable = (x, z, r, top, leg = top) => item(x, z - r, 0, r * 1.6, r * 2, () => { cyl(top, r, r, 0.04, 0, 0.74, r, 0, 0, 0, 28); cyl(leg, 0.05, 0.05, 0.72, 0, 0.36, r); cyl(leg, r * 0.5, r * 0.55, 0.04, 0, 0.03, r); });
  const low = (x, z, w, d, top = "butcher", leg = "black") => { table(x, z, w, d, top, leg, 0.45); };
  const counter = (x, z, ry, w, cab, top, o = {}) => item(x, z, ry, w, 0.62, () => {
    box(cab, w, 0.8, 0.56, 0, 0.46, 0.3); box("black", w, 0.08, 0.5, 0, 0.04, 0.28); box(top, w + 0.02, 0.04, 0.64, 0, 0.88, 0.32); box(top, w, 0.1, 0.02, 0, 0.95, 0.02);
    const n = Math.max(1, Math.round(w / 0.45)); for (let i = 0; i < n; i++) { const u = -w / 2 + ((i + 0.5) * w) / n; box(cab, w / n - 0.04, 0.68, 0.02, u, 0.47, 0.59); box("black", 0.02, 0.1, 0.03, u + w / n / 2 - 0.08, 0.68, 0.61); }
    if (o.sink !== undefined) { box("steel", 0.55, 0.015, 0.42, o.sink, 0.902, 0.34); box("black", 0.45, 0.012, 0.32, o.sink, 0.908, 0.34); cyl("steel", 0.012, 0.012, 0.26, o.sink, 1.03, 0.1); box("steel", 0.02, 0.02, 0.18, o.sink, 1.16, 0.18); }
    if (o.kit) { box("black", 0.2, 0.3, 0.2, w / 2 - 0.2, 1.05, 0.25); box("appl", 0.45, 0.26, 0.34, -w / 2 + 0.3, 1.03, 0.25); }
  });
  const uppers = (x, z, ry, w, cab, y = 1.75, h = 0.7) => item(x, z, ry, w, 0.33, () => { box(cab, w, h, 0.32, 0, y, 0.17); const n = Math.max(1, Math.round(w / 0.42)); for (let i = 0; i < n; i++) box(cab, w / n - 0.03, h - 0.05, 0.02, -w / 2 + ((i + 0.5) * w) / n, y, 0.34); }, 0);
  const shelves = (x, z, ry, w, ys, mat = "butcher", stuff = ["linen", "mint", "navy", "art2"]) => item(x, z, ry, w, 0.25, () => ys.forEach((y, r) => { box(mat, w, 0.03, 0.24, 0, y, 0.12); for (let i = 0; i < w / 0.16 - 1; i++) box(stuff[(i + r) % stuff.length], 0.1, 0.09 + ((i * 7 + r * 3) % 4) * 0.035, 0.1, -w / 2 + 0.12 + i * 0.16, y + 0.09, 0.12); }), 0);
  const stove = (x, z, ry, mat = "appl") => item(x, z, ry, 0.62, 0.64, () => { box(mat, 0.6, 0.9, 0.6, 0, 0.45, 0.31); box("black", 0.46, 0.32, 0.02, 0, 0.45, 0.62); box("black", 0.56, 0.02, 0.5, 0, 0.91, 0.33); box(mat, 0.6, 0.18, 0.05, 0, 1.0, 0.03); });
  const fridge = (x, z, ry, mat = "appl", h = 1.65, w = 0.7) => item(x, z, ry, w, 0.7, () => { box(mat, w, h, 0.62, 0, h / 2, 0.31); box("black", w - 0.02, 0.012, 0.63, 0, h * 0.68, 0.312); box("steel", 0.02, 0.4, 0.04, -w / 2 + 0.08, h * 0.85, 0.64); box("steel", 0.02, 0.5, 0.04, -w / 2 + 0.08, h * 0.45, 0.64); }, 1.6);
  const toilet = (x, z, ry) => item(x, z, ry, 0.42, 0.7, () => { put("porcelain", kit.roundedBox(0.42, 0.36, 0.18, 0.04), 0, 0.6, 0.1); put("porcelain", new THREE.CylinderGeometry(0.2, 0.14, 0.4, 18).scale(1, 1, 1.25), 0, 0.2, 0.42); cyl("porcelain", 0.21, 0.21, 0.04, 0, 0.42, 0.43, 0, 0, 0, 20); });
  const basin = (x, z, ry, w = 0.7, cab = "appl", top = "porcelain") => item(x, z, ry, w, 0.5, () => { if (cab) { box(cab, w, 0.78, 0.46, 0, 0.41, 0.24); box(top, w + 0.03, 0.05, 0.5, 0, 0.83, 0.25); } else cyl("porcelain", 0.08, 0.12, 0.75, 0, 0.38, 0.22); put("porcelain", new THREE.CylinderGeometry(0.24, 0.17, 0.1, 22).scale(1.1, 1, 0.8), 0, 0.85, 0.26); cyl("steel", 0.012, 0.012, 0.14, 0, 0.95, 0.07); box("steel", 0.02, 0.02, 0.12, 0, 1.01, 0.12); box("darkWood", 0.62, 0.82, 0.03, 0, 1.5, 0.02); box("mirror", 0.54, 0.74, 0.03, 0, 1.5, 0.03); });
  const tub = (x, z, ry, w = 1.5) => item(x, z, ry, w, 0.74, () => { box("porcelain", w, 0.45, 0.74, 0, 0.23, 0.37); box("steel", w, 0.025, 0.025, 0, 2.0, 0.74); box("stripe", w * 0.96, 1.72, 0.03, 0, 1.12, 0.76); }, 1.5);
  const shower = (x, z, ry, back = "appl") => item(x, z, ry, 0.95, 0.95, () => { box("porcelain", 0.95, 0.1, 0.95, 0, 0.05, 0.47); box(back, 0.95, 2, 0.02, 0, 1.05, 0.01); for (const s of [-1, 1]) box("steel", 0.03, 2, 0.03, s * 0.46, 1.05, 0.94); box("steel", 0.95, 0.03, 0.03, 0, 2.05, 0.94); cyl("steel", 0.05, 0.05, 0.03, 0, 1.95, 0.2); }, 1.5);
  const lamp = (x, y, z) => { cyl("darkWood", 0.05, 0.07, 0.24, x, level + y + 0.12, z); cyl("lampshade", 0.09, 0.15, 0.2, x, level + y + 0.34, z, 0, 0, 0, 18); };
  const stand4 = (x, z, ry, mat = "appl", lit = true) => { item(x, z, ry, 0.42, 0.4, () => { box(mat, 0.42, 0.56, 0.38, 0, 0.28, 0.2); box("black", 0.05, 0.02, 0.02, 0, 0.42, 0.4); box("black", 0.05, 0.02, 0.02, 0, 0.2, 0.4); if (lit) { cyl("darkWood", 0.05, 0.07, 0.24, 0, 0.68, 0.2); cyl("lampshade", 0.09, 0.15, 0.2, 0, 0.9, 0.2, 0, 0, 0, 18); } }); };
  const dresser = (x, z, ry, w = 1, mat = "taupe", h = 0.8) => item(x, z, ry, w, 0.45, () => { box(mat, w, h, 0.44, 0, h / 2, 0.22); for (let i = 1; i < 4; i++) { box("black", w - 0.04, 0.01, 0.01, 0, (i * h) / 4, 0.445); } for (let i = 0; i < 4; i++) box("steel", w * 0.4, 0.015, 0.02, 0, ((i + 0.5) * h) / 4, 0.45); });
  const pic = (x, y, z, ry, w, h, mat = "art1") => item(x, z, ry, w, 0.03, () => { box("darkWood", w, h, 0.025, 0, y, 0.02); box("linen", w - 0.05, h - 0.05, 0.02, 0, y, 0.028); box(mat, w - 0.14, h - 0.14, 0.02, 0, y, 0.032); }, 0);
  const heatPump = (x, y, z, ry, w = 0.85) => item(x, z, ry, w, 0.22, () => { put("appl", kit.roundedBox(w, 0.29, 0.21, 0.05), 0, y, 0.12); box("greyDeck", w * 0.9, 0.03, 0.02, 0, y - 0.1, 0.22); }, 0);
  const tv = (x, y, z, ry, w = 0.9) => item(x, z, ry, w, 0.1, () => { box("black", w, w * 0.57, 0.05, 0, y, 0.08); }, 0);
  const fan = (x, y, z, mat = "darkWood") => { cyl("black", 0.02, 0.02, 0.3, x, level + y + 0.2, z); cyl("black", 0.1, 0.12, 0.12, x, level + y, z, 0, 0, 0, 16); cyl("lampshade", 0.12, 0.06, 0.1, x, level + y - 0.11, z, 0, 0, 0, 16); for (let i = 0; i < 5; i++) { const a = (i * 2 * PI) / 5; box(mat, 0.5, 0.015, 0.13, x + Math.cos(a) * 0.38, level + y + 0.02, z - Math.sin(a) * 0.38, 0, a); } };
  const curtain = (x, z, ry, w, mat = "navy", y = 1.45, h = 1.3) => item(x, z, ry, w, 0.1, () => { box("black", w + 0.3, 0.02, 0.02, 0, y + h / 2, 0.08); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) cyl(mat, 0.045, 0.045, h, s * (w / 2 + i * 0.06), y, 0.08, 0, 0, 0, 8); }, 0);
  const rug = (x, z, w, d, mat = "rug") => box(mat, w, 0.012, d, x, level + 0.012, z);
  const washer = (x, z, ry) => item(x, z, ry, 0.7, 0.72, () => { for (const y of [0.5, 1.45]) { box("steel", 0.68, 0.92, 0.68, 0, y, 0.35); cyl("black", 0.23, 0.23, 0.03, 0, y, 0.7, PI / 2, 0, 0, 26); cyl("appl", 0.17, 0.17, 0.035, 0, y, 0.7, PI / 2, 0, 0, 26); } }, 1.8);
  const P = (x0, z0, x1, z1, wall, o = {}) => panel(x0, z0, x1, z1, { t: 0.1, h: 2.31, out: wall, inn: o.other || wall, ...o });
  const inner = (p, leaf = "pine", w = 0.8, o = {}) => DOOR(p, w, { leaf, ...o });

  // ─── Cottages ──────────────────────────────────────────────────────────────────────────────
  const finish = {
    5: { wall: "logIn", vault: "ceilWhite", rafters: "ceil", casing: "trim" },
    6: { wall: "logIn", sides: { "x+": "inBlue", "x-": "inBlue" }, vault: "ceilWhite", rafters: "ceil", casing: "trim" },
    7: { wall: "inWhite", vault: "ceilPine", casing: "pine" }, 8: { wall: "inGrey", casing: "darkWood" }, 9: { wall: "inGrey", casing: "darkWood" }, 10: { wall: "inWhite", sides: { "z-": "knotty" }, casing: "darkWood" }, 11: { wall: "inWhite", vault: "ceilPine", casing: "trim" }
  };
  finish[3] = finish[4] = { ...finish[5], assumed: true };

  const logStudio = (no) => ({ V }) => {
    const n = `Cottage ${no}`;
    deckbox("fGrey", -0.75, 3, -2.5, 2.5); deckbox("fRed", -3, -0.75, -2.5, 2.5);
    room(`${n} · Studio`, -0.75, 3.1, -2.6, 2.6); room(`${n} · Kitchen`, -3.1, -0.75, -0.3, 2.6); room(`${n} · Bathroom`, -3.1, -0.75, -2.6, -0.3);
    P(-0.7, -0.3, -0.7, -2.5, "redPine", { top: (z) => V(z) });
    P(-3, -0.3, -0.7, -0.3, "redPine", { h: 2.3, holes: [inner(-1.5, "redPine", 0.75, { hinge: 1 })], casing: "redPine" });
    bed(-0.65, -1.4, PI / 2, 1.5); stand4(-0.62, -0.42, PI / 2, "appl"); pic(-0.68, 1.75, -1.4, PI / 2, 0.95, 0.55, "art1");
    armchair(1.4, 2.42, PI, "greyFab"); armchair(0.35, 2.42, PI, "greyFab"); tv(1.95, 1.7, -2.42, 0, 0.75);
    counter(-2.05, 2.44, PI, 1.75, "redPine", "butcher", { sink: -0.1, kit: true }); item(-0.72, 1.62, PI / 2, 1.5, 0.5, () => { box("redPine", 1.5, 0.86, 0.44, 0, 0.43, 0.25); box("butcher", 1.56, 0.05, 0.56, 0, 0.9, 0.25); });
    curtain(-1.8, 2.42, PI, 0.85, "navy", 1.45, 0.9);
    stove(-2.98, 1.35, PI / 2); fridge(-2.98, 0.62, PI / 2, "appl", 1.6, 0.62); heatPump(-2.95, 2.35, 0.5, PI / 2);
    basin(-2.98, -0.75, PI / 2, 0.55, null); toilet(-2.98, -1.4, PI / 2); tub(-1.65, -2.45, 0, 1.6);
    fan(1.1, 2.65, 0);
  };
  const cottage = {
    3: logStudio(3), 4: logStudio(4), 5: logStudio(5),
    6: ({ V }) => {
      const n = "Cottage 6";
      deckbox("fBrown", -3, 3, -2.3, 2.3);
      room(`${n} · Studio`, -0.7, 3.1, -2.4, 2.4); room(`${n} · Kitchen`, -3.1, -0.7, -0.6, 2.4); room(`${n} · Bathroom`, -3.1, -0.7, -2.4, -0.6);
      // log half walls either side of the opening, full-height logs behind the bed
      P(-0.65, -0.6, -0.65, -2.3, "logIn", { other: "inBlue", h: 2.0 }); P(-0.65, 2.3, -0.65, 1.5, "logIn", { h: 0.95 }); P(-0.65, 0.25, -0.65, -0.55, "logIn", { h: 0.95 });
      P(-3, -0.6, -0.7, -0.6, "inBlue", { holes: [inner(-2.3, "appl", 0.72)], top: () => 2.4 });
      bed(-0.6, -1.45, PI / 2, 1.5); dresser(-0.6, -0.15, PI / 2, 0.8, "taupe"); lamp(-0.4, 0.8, -0.15);
      armchair(2.1, 2.22, PI, "leather"); armchair(0.5, 2.22, PI, "leather"); stand4(1.3, 2.22, PI, "pine"); tv(2.86, 1.75, -1.95, -PI / 2, 0.6);
      stove(-2.92, 1.85, PI / 2); counter(-2.92, 0.95, PI / 2, 1.1, "cabCream", "marble", { kit: true }); basin(-2.92, 0.05, PI / 2, 0.55, "darkWood"); shelves(-2.95, 1.0, PI / 2, 0.9, [1.5, 1.85], "butcher", ["linen", "art3", "linen"]);
      roundTable(-1.55, 1.45, 0.34, "red"); chair(-1.55, 2.25, PI, "red"); chair(-1.55, 0.6, 0, "red");
      toilet(-2.92, -1.2, PI / 2); shower(-1.3, -2.22, 0); pic(-1.6, 1.6, 2.26, PI, 0.35, 0.6, "art1"); fan(1.2, 2.5, 0);
    },
    7: ({ V }) => {
      const n = "Cottage 7", top = (z) => V(z);
      deckbox("fOak", -4.7, 4.7, -2.7, 2.7);
      room(`${n} · Living room`, -1.85, 4.8, -2.8, 2.8); room(`${n} · Bedroom`, -4.8, -1.9, -2.8, 2.8);
      P(-1.9, 2.7, -1.9, -2.7, "inWhite", { top, holes: [inner(0.05)], casing: "pine" });
      P(-0.05, -0.9, -0.05, -2.7, "inWhite", { top, casing: "pine" }); P(-1.9, -0.9, -0.05, -0.9, "inWhite", { other: "inSky", top: () => V(0.9), holes: [inner(-0.75, "pine", 0.72, { hinge: 1 })], casing: "pine" });
      rooms7(n);
      bed(-4.65, -1.55, PI / 2, 1.4, "charcoal"); bed(-4.65, 1.1, PI / 2, 1.4, "charcoal"); stand4(-4.65, -0.25, PI / 2, "appl"); fan(-3.3, 2.9, 0);
      counter(-0.75, 2.64, PI, 1.75, "hickory", "granite", { sink: 0.1, kit: true }); uppers(-1.55, 2.64, PI, 0.5, "hickory"); uppers(0.02, 2.64, PI, 0.5, "hickory");
      stove(-1.83, 1.75, PI / 2); fridge(-1.83, 1.0, PI / 2, "appl", 1.65, 0.68);
      sofa(2.0, -2.64, 0, 2.1, "greyFab"); armchair(0.02, -1.75, PI / 2, "leather"); rug(1.9, -1.1, 2.2, 1.6);
      roundTable(3.4, 1.2, 0.55, "butcher"); chair(3.4, 2.15, PI, "pine"); chair(3.4, 0.2, 0, "pine"); chair(2.4, 1.2, PI / 2, "pine"); chair(4.4, 1.2, -PI / 2, "pine");
      table(4.4, -0.6, 0.45, 0.8, "pine"); tv(4.3, 1.02, -0.6, -PI / 2, 0.6); heatPump(4.62, 2.7, 0, -PI / 2, 0.95); fan(1.6, 3.0, 0);
      basin(-0.12, -1.35, -PI / 2, 0.75, "hickory"); toilet(-0.12, -2.05, -PI / 2); tub(-1.83, -1.85, PI / 2, 1.5);
      pic(-1.83, 2.1, 0.95, PI / 2, 0.5, 0.5, "linen");
    },
    8: () => {
      const n = "Cottage 8";
      deckbox("fPale", -3.2, 3.2, -3.1, 3.1);
      room(`${n} · Living room`, -3.3, 3.3, -0.95, 3.2); room(`${n} · Bedroom 1`, -3.3, -0.05, -3.2, -0.95); room(`${n} · Bedroom 2`, -0.05, 3.3, -3.2, -0.95);
      P(-3.2, -0.9, 3.2, -0.9, "inGrey", { holes: [inner(-1.75, "appl", 0.78), inner(1.2, "appl", 0.78)] }); P(-0.05, -3.1, -0.05, -0.95, "inGrey");
      P(3.2 - 4.5, 1.25, -3.2, 1.25, "inGrey", { holes: [inner(-1.8, "appl", 0.72)] }); P(-1.3, 1.25, -1.3, 3.1, "inGrey");
      room(`${n} · Bathroom`, -3.3, -1.3, 1.25, 3.2);
      counter(-0.35, 3.05, PI, 1.35, "hickory", "butcher", { sink: -0.1 }); stove(-1.22, 2.05, PI / 2); fridge(0.72, 3.05, PI, "appl", 1.6, 0.64); shelves(-1.24, 2.5, PI / 2, 0.8, [1.5, 1.8]);
      table(2.55, 0.9, 0.8, 1.15, "cherry"); chair(2.55, 1.95, PI); chair(2.55, -0.1, 0); chair(1.75, 0.9, PI / 2);
      sofa(-0.25, -0.82, 0, 1.9, "brownFab"); low(-0.25, 0.7, 1.0, 0.42, "butcher"); armchair(-3.08, -0.35, PI / 2, "blueFab"); armchair(-3.08, 0.75, PI / 2, "blueFab"); tv(-2.8, 1.75, 1.13, PI, 0.75);
      pic(-0.25, 1.6, -0.83, 0, 1.0, 0.65, "linen");
      bed(-0.12, -2.35, -PI / 2, 1.35); stand4(-2.9, -3.02, 0, "cabCream"); bed(2.3, -3.02, 0, 1.4); stand4(1.25, -3.02, 0, "cabCream");
      basin(-3.08, 1.65, PI / 2, 0.6); toilet(-3.08, 2.3, PI / 2); tub(-1.4, 2.35, -PI / 2, 1.35);
    },
    9: () => {
      const n = "Cottage 9";
      deckbox("fBrown", -4.2, 4.2, -2.4, 2.4);
      room(`${n} · Dining and kitchen`, -1.95, 1.8, -2.5, 2.5); room(`${n} · Living room`, 1.8, 4.3, -2.5, 2.5); room(`${n} · Bedroom 1`, -4.3, -1.95, 0, 2.5); room(`${n} · Bedroom 2`, -4.3, -1.95, -2.5, 0);
      P(-1.95, 2.4, -1.95, -2.4, "inGrey", { holes: [inner(0.85, "darkWood", 0.76), inner(-0.75, "darkWood", 0.76)], casing: "darkWood" }); P(-4.2, 0.05, -2, 0.05, "inGrey");
      P(1.8, 2.4, 1.8, -2.4, "inGrey", { holes: [{ p: 0.75, w: 1.5, y0: 0, y1: 2.1, kind: "gap" }] });
      P(-0.1, -0.75, -0.1, -2.4, "inGrey"); P(-0.1, -0.75, 1.75, -0.75, "inGrey", { other: "inSky", holes: [inner(0.72, "darkWood", 0.72, { hinge: 1 })], casing: "darkWood" }); room(`${n} · Bathroom`, -0.1, 1.8, -2.5, -0.75);
      counter(-1.05, -2.36, 0, 1.75, "cabCream", "butcher", { sink: 0.05, kit: true }); uppers(-1.75, -2.36, 0, 0.36, "cabCream"); uppers(-0.36, -2.36, 0, 0.4, "cabCream"); stove(-0.18, -1.4, -PI / 2);
      table(-0.35, 0.95, 1.2, 0.75, "cherry"); chair(-0.65, 1.7, PI); chair(-0.05, 1.7, PI); chair(-0.65, 0.2, 0); chair(-0.05, 0.2, 0); pic(1.45, 1.7, -0.68, 0, 0.35, 0.5, "red");
      bed(-3.2, 2.34, PI, 1.35); bed(-3.2, -2.34, 0, 1.35); stand4(-4.0, -2.34, 0, "darkWood");
      basin(0.0, -1.2, PI / 2, 0.6, "darkWood"); toilet(0.0, -1.85, PI / 2); tub(1.72, -1.6, -PI / 2, 1.4);
      sofa(4.12, 0.6, -PI / 2, 1.9, "brownFab"); armchair(2.7, 2.32, PI, "leather"); low(2.95, 0.55, 0.6, 1.0, "darkWood", "cabCream"); armchair(3.7, -2.32, 0, "leather"); item(1.88, -1.5, PI / 2, 0.95, 0.5, () => { box("cabCream", 0.95, 1.75, 0.48, 0, 0.88, 0.25); box("black", 0.75, 0.48, 0.02, 0, 1.25, 0.5); }, 1.6);
      curtain(3, -2.34, 0, 1.1, "navy"); heatPump(4.1, 2.12, -1.4, -PI / 2);
    },
    10: () => {
      const n = "Cottage 10";
      deckbox("fGrey", -3.9, 3.9, -2.2, 2.2);
      room(`${n} · Living room`, -2.4, 1.2, -2.3, 2.3); room(`${n} · Kitchen`, -4, -2.4, -0.4, 2.3); room(`${n} · Bedroom`, 1.2, 4, -2.3, 2.3); room(`${n} · Bathroom`, -4, -2.4, -2.3, -0.4);
      P(1.2, 2.2, 1.2, -2.2, "inWhite", { holes: [inner(0.2, "darkWood", 0.78)], casing: "darkWood" });
      P(-2.4, -0.45, -2.4, -2.2, "inWhite", { other: "inSky" }); P(-3.9, -0.45, -2.4, -0.45, "inSky", { holes: [inner(-2.95, "darkWood", 0.72)], casing: "darkWood" });
      counter(-3.0, 2.14, PI, 1.3, "cabGrey", "butcher", { sink: -0.45 }); stove(-3.82, 1.15, PI / 2); fridge(-3.82, 0.4, PI / 2, "appl", 1.65, 0.66); uppers(-3.84, 1.15, PI / 2, 0.8, "cabGrey");
      table(-1.45, 1.3, 1.15, 0.78, "check", "appl"); chair(-1.75, 2.08, PI); chair(-1.15, 0.5, 0); chair(-1.8, 0.5, 0);
      sofa(-0.5, -2.08, 0, 2.0, "brownFab"); low(-0.5, -0.6, 1.1, 0.45, "appl", "appl"); item(-2.0, -2.08, 0, 0.5, 0.35, () => { box("hickory", 0.5, 1.8, 0.32, 0, 0.9, 0.17); }, 1.6); heatPump(0.7, 2.08, -2.08, 0); tv(0.95, 1.75, 2.1, PI, 0.6);
      bed(3.82, -1.25, -PI / 2, 1.35, "charcoal"); bed(3.82, 1.25, -PI / 2, 1.35, "charcoal"); stand4(3.82, 0, -PI / 2, "cherry");
      tub(-3.15, -2.14, 0, 1.25); basin(-3.82, -0.85, PI / 2, 0.55, "cabGrey"); toilet(-2.48, -1.05, -PI / 2);
    },
    11: ({ V }) => {
      const n = "Cottage 11", top = (z) => V(z);
      deckbox("fOak", -2.9, 2.9, -2.9, 2.9);
      room(`${n} · Studio`, -3, 3, -3, 3); room(`${n} · Bathroom`, -3, -1.4, -0.5, 1.15);
      P(-1.4, 1.15, -1.4, -0.5, "inWhite", { other: "inSky", top, holes: [inner(0.72, "appl", 0.72, { hinge: 1 })] }); P(-2.9, 1.15, -1.4, 1.15, "inWhite", { other: "inSky", top: () => V(1.15) }); P(-1.4, -0.5, -2.9, -0.5, "inWhite", { other: "inSky", top: () => V(0.5) });
      counter(-2.0, 2.84, PI, 1.6, "hickory", "butcher", { sink: 0, kit: true }); stove(-2.84, 1.85, PI / 2); fridge(-0.75, 2.84, PI, "appl", 1.65, 0.66); shelves(-2.0, 2.86, PI, 1.5, [1.65], "butcher", ["linen", "art3"]);
      table(1.1, 2.2, 1.0, 0.75, "check", "pine"); chair(0.75, 1.45, 0); chair(1.45, 1.45, 0);
      bed(-2.84, -1.75, PI / 2, 1.5); stand4(-2.84, -0.8, PI / 2, "pine"); pic(-1.6, 1.7, -2.84, 0, 0.6, 0.45, "art1"); heatPump(-2.86, 2.55, -1.7, PI / 2);
      armchair(0.6, -2.82, 0, "charcoal"); armchair(1.7, -2.82, 0, "charcoal");
      basin(-1.52, -0.1, -PI / 2, 0.5, null); toilet(-2.84, 0.82, PI / 2); shower(-2.4, -0.42, 0, "charcoal");
    }
  };
  function rooms7(n) { room(`${n} · Bathroom`, -1.85, -0.05, -2.8, -0.9); }

  // ─── Office and laundry wing ───────────────────────────────────────────────────────────────
  function wing() {
    level = 0;
    const H = (z) => 2.8 + 1.25 * (1 - Math.abs(z) / 4) - 0.03, sash = (p, y) => [WIN(p - 0.46, 0.76, 1.2, y), WIN(p + 0.46, 0.76, 1.2, y)];
    box("white", 14, 0.86, 8, 0, -0.44, 0);
    panel(-7, 4, 7, 4, { h: 2.8, out: "white", inn: "inPanel", holes: [...sash(1.85, 1.5), DOOR(5.35, 0.9, { leaf: "doorBlue", glazed: true, casing: "darkWood" })] });
    panel(7, 4, 7, -1.72, { top: H, out: "white", inn: "inPanel", holes: sash(1.1, 1.65).map((q) => ({ ...q, casing: "darkWood" })) });
    panel(4.45, -4, -7, -4, { h: 2.8, out: "white", inn: "inWhite", holes: [WIN(-0.9, 1.2, 1.1, 1.6, { casing: "pine" })] });
    panel(-7, -4, -7, 4, { top: H, out: "white", inn: "inWhite" });
    // the roof stops where the house begins
    slope("metal", -7.35, 7.35, 0.001, 4.35, 4.05, 0.3125); slope("metal", -7.35, 7.35, -0.001, -1.72, 4.05, 0.3125); slope("metal", -7.35, 4.45, -1.72, -4.35, 4.05, 0.3125);
    for (const x of [-7.35, 7.35]) { slope("trim", x - 0.03, x + 0.03, 0.001, 4.35, 4.05, 0.3125, 0.02, 0.2); slope("trim", x - 0.03, x + 0.03, -0.001, x > 0 ? -1.72 : -4.35, 4.05, 0.3125, 0.02, 0.2); }
    box("ceil", 9.7, 0.04, 7.8, 2.0, 2.52, 0);
    // garage stays shut behind this wall
    P(-2.9, 3.85, -2.9, -3.85, "inWhite", { h: 2.52 });
    P(2.3, -3.85, 2.3, 3.85, "inWhite", { h: 2.52, other: "inPanel", holes: [inner(0.4, "darkWood", 0.8, { hinge: 1 })], casing: "darkWood" });
    P(2.3, -1.6, 6.85, -1.6, "inPanel", { h: 2.52, holes: [DOOR(5.8, 0.85, { leaf: "darkWood", glazed: true, casing: "darkWood" })], casing: "darkWood" });
    deckbox("carpet", 2.3, 6.85, -1.9, 3.85); deckbox("fStone", -2.9, 2.3, -3.85, 3.85);
    room("Office · Reception", 2.3, 7, -1.7, 4); room("Office · Laundry", -2.9, 2.3, -4, 4);
    box("white", 0.2, 3, 0.3, 6.93, 1.2, -1.75);
    // reception desk, coffee counter, shop shelves, brochure rack, café table
    item(3.1, 1.9, PI, 1.5, 0.6, () => { box("redPine", 1.5, 1.05, 0.55, 0, 0.53, 0.3); box("darkWood", 1.6, 0.06, 0.68, 0, 1.08, 0.3); box("black", 0.4, 0.28, 0.04, -0.2, 1.28, 0.3); });
    pic(2.36, 1.75, 1.7, PI / 2, 1.2, 0.6, "art2");
    counter(3.55, -1.55, 0, 1.5, "hickory", "butcher"); item(4.62, -1.55, 0, 0.55, 0.58, () => { box("steel", 0.55, 0.88, 0.56, 0, 0.44, 0.3); box("black", 0.45, 0.7, 0.02, 0, 0.48, 0.59); }); pic(3.45, 1.7, -1.55, 0, 1.35, 0.85, "art1"); box("black", 0.25, 0.35, 0.25, 3.1, 1.08, -1.25);
    shelves(6.8, -0.75, -PI / 2, 1.2, [0.55, 0.95, 1.35, 1.75]);
    item(3.75, 3.82, PI, 1.3, 0.12, () => { box("black", 1.3, 1.4, 0.04, 0, 1.45, 0.02); for (let r = 0; r < 4; r++) for (let i = 0; i < 7; i++) box(["art1", "linen", "art2", "art3", "red"][(r * 3 + i) % 5], 0.14, 0.24, 0.03, -0.54 + i * 0.18, 0.95 + r * 0.34, 0.06); }, 0); heatPump(3.75, 2.33, 3.82, PI, 1.0);
    roundTable(6.3, 1.1, 0.33, "mint"); chair(6.3, 2.0, PI, "mint"); chair(6.3, 0.2, 0, "mint"); box("navy", 1.0, 0.015, 0.65, 5.35, 0.01, 3.3); curtain(6.82, 1.1, -PI / 2, 1.9, "linen", 1.45, 1.7);
    // laundry: counters under the back window, linen shelves, stacked machines
    counter(-1.0, -3.82, 0, 3.4, "cabGrey", "marble"); shelves(0.45, -3.82, 0, 1.0, [1.45], "butcher", ["black", "linen", "black"]); heatPump(0.45, 2.15, -3.82, 0, 1.0); uppers(-2.3, -3.82, 0, 1.0, "cabGrey");
    item(-2.84, 0.2, PI / 2, 4.6, 0.6, () => { for (const y of [0.5, 0.95, 1.4, 1.85]) { box("pine", 4.6, 0.04, 0.58, 0, y, 0.3); for (let i = 0; i < 9; i++) box(["navy", "linen", "linen", "blueFab"][(i + Math.round(y * 2)) % 4], 0.42, 0.26, 0.45, -2.05 + i * 0.51, y + 0.16, 0.3); } for (const s of [-1, 0, 1]) box("pine", 0.07, 2, 0.58, s * 2.26, 1, 0.3); }, 1.8);
    washer(2.24, -2.9, -PI / 2); washer(2.24, -2.1, -PI / 2); table(0.2, 1.7, 1.6, 0.8, "butcher");
  }

  // ─── Owner's house ─────────────────────────────────────────────────────────────────────────
  function house() {
    level = 0;
    const UP = 2.85, R = (z) => 6 - 0.8919 * Math.abs(z), eave = (z) => R(z) - 0.03, under = (z) => Math.min(4.92, R(z) - 0.1), inDormer = (z) => (z > 0 ? 4.92 : under(z));
    box("white", 10.6, 1.6, 7.4, 0, -0.81, 0); box("white", 7.2, 1.5, 2.8, 0.6, -0.76, 5.1);
    const step = WING.y + 0.15 - HOUSE.y;
    // outside walls
    panel(-5.3, -3.7, -5.3, 3.7, { top: eave, out: "white", inn: "inGrey", holes: [DOOR(-2.4, 0.85, { casing: "darkWood" }), WIN(1.9, 1.7, 1.05, 1.5), WIN(-0.9, 0.8, 1.25, 3.95), WIN(0.9, 0.8, 1.25, 3.95)] });
    panel(5.3, 3.7, 5.3, -3.7, { top: eave, out: "white", inn: "inGrey", holes: [WIN(1.4, 0.9, 1.2, 1.45), WIN(-2.7, 0.65, 0.9, 1.5), WIN(-0.9, 0.8, 1.25, 3.95), WIN(0.9, 0.8, 1.25, 3.95)] });
    panel(5.3, -3.7, -5.3, -3.7, { h: 2.7, out: "white", inn: "inGrey", holes: [WIN(-3.4)] });
    const pass = (p) => ({ p, w: 1.75, y0: 1.0, y1: 1.95, kind: "gap" });
    panel(-5.3, 3.7, 5.3, 3.7, { h: 2.7, out: "white", inn: "inGrey", holes: [pass(-2.05), pass(2.95), DOOR(0.5, 0.95, { kind: "gap", outer: "pine" })] });
    for (const x of [-2.35, -1.75, 2.65, 3.25]) box("trim", 0.09, 0.95, 0.16, x, 1.475, 3.62);
    // sun porch
    const pw = (p, w = 0.88) => WIN(p, w, 1.35, 1.45, { casing: "pine" });
    panel(-3, 3.7, -3, 6.5, { h: 2.5, out: "white", inn: "inWhite", holes: [pw(4.55), pw(5.6)] }); panel(4.2, 6.5, 4.2, 3.7, { h: 2.5, out: "white", inn: "inWhite", holes: [pw(4.55), pw(5.6)] });
    panel(-3, 6.5, 4.2, 6.5, { h: 2.5, out: "white", inn: "inWhite", holes: [pw(-2.2), pw(-1.2), DOOR(0, 0.9, { leaf: "black", glazed: true, casing: "pine" }), pw(1.2), pw(2.2), pw(3.2)] });
    box("ceilWhite", 7, 0.04, 2.7, 0.6, 2.45, 5.1); fan(2.2, 2.2, 5.1, "ceil"); fan(-1.4, 2.2, 5.1, "ceil"); stepsDown("concrete", 0, 1.2, 6.5, 1);
    // roof, open under the long dormer
    slope("shingle", -5.65, 5.65, -0.001, -4.05, 6, 0.8919); slope("shingle", -5.65, 5.65, 0.001, 0.75, 6, 0.8919); slope("shingle", -5.65, -3.6, 0.75, 4.05, 6, 0.8919); slope("shingle", 4, 5.65, 0.75, 4.05, 6, 0.8919); slope("shingle", -3.6, 4, 2.85, 4.05, 6, 0.8919);
    for (const x of [-5.65, 5.65]) for (const s of [-1, 1]) slope("trim", x - 0.03, x + 0.03, s * 0.001, s * 4.05, 6, 0.8919, 0.02, 0.2);
    panel(-3.6, 2.85, 4, 2.85, { y0: UP, h: 4.95, out: "white", inn: "inSky", holes: [-2.95, -2.05, 2.55, 3.45].map((p) => WIN(p, 0.75, 1.05, 4.3)), solid: false });
    for (const x of [-3.6, 4]) for (const flip of [0, 1]) { const g = new THREE.BufferGeometry(), a = [[x, 5.36, 0.72], [x, 4.95, 2.85], [x, 3.4, 2.85]]; if (flip) a.reverse(); g.setAttribute("position", new THREE.Float32BufferAttribute(a.flat(), 3)); g.computeVertexNormals(); put("white", g); }
    for (const [x, w] of [[-3.56, "inTeal"], [3.96, "inSky"]]) for (const flip of [0, 1]) { const g = new THREE.BufferGeometry(), a = [[x, 4.92, 1.1], [x, 4.92, 2.8], [x, 3.38, 2.8]]; if (flip) a.reverse(); g.setAttribute("position", new THREE.Float32BufferAttribute(a.flat(), 3)); g.computeVertexNormals(); put(w, g); }
    box("shingle", 8.2, 0.12, 3.6, 0.2, 5.25, 1.7, 0.2);
    // ground floor
    deckbox("fOak", -5.2, 5.2, -3.6, 3.62); deckbox("fOak", -2.9, 4.1, 3.6, 6.4); deckbox("fTile", 1.65, 5.2, -3.6, -1.65, 0.012);
    stand(-5.75, -5.15, -2.85, -1.95, step, 0);
    P(-5.15, -0.5, -1, -0.5, "inGrey", { h: 2.6, holes: [{ p: -4.45, w: 0.85, y0: 0, y1: 2.05, kind: "gap" }] }); P(-1, -0.5, 5.15, -0.5, "inGrey", { h: 2.6 });
    P(-1, 3.55, -1, -0.5, "inGrey", { h: 2.6, holes: [{ p: 1.2, w: 1.5, y0: 0, y1: 2.15, kind: "gap" }] });
    P(-1.5, -1.65, 1.65, -1.65, "inGrey", { h: 2.6 }); P(1.65, -1.65, 1.65, -3.6, "inSky", { h: 2.6, other: "inGrey", holes: [inner(-2.7, "appl", 0.78)] }); P(1.65, -1.65, 5.15, -1.65, "inSky", { h: 2.6 });
    room("Owner's house · Kitchen", -5.3, -1, -0.5, 3.7); room("Owner's house · Living room", -1, 5.3, -0.5, 3.7); room("Owner's house · Sun porch", -3, 4.2, 3.7, 6.5); room("Owner's house · Bathroom", 1.65, 5.3, -3.7, -1.65); room("Owner's house · Back hall", -5.3, 1.65, -3.7, -0.5);
    counter(-5.12, 1.55, PI / 2, 3.9, "cabGrey", "marble", { sink: -0.35, kit: true }); counter(-3.75, -0.44, 0, 0.55, "cabGrey", "marble"); stove(-3.1, -0.44, 0, "steel"); fridge(-1.75, -0.44, 0, "steel", 1.78, 0.92); counter(-2.5, -0.44, 0, 0.5, "cabGrey", "marble"); uppers(-3.1, -0.44, 0, 1.8, "cabGrey", 1.85); uppers(-5.12, 3.15, PI / 2, 0.7, "cabGrey", 1.85); uppers(-5.12, 0.35, PI / 2, 0.9, "cabGrey", 1.85);
    table(-2.55, 2.6, 0.75, 1.15, "linen", "cabCream"); chair(-3.2, 2.6, PI / 2); chair(-1.85, 2.6, -PI / 2);
    sofa(5.12, 1.6, -PI / 2, 2.6, "taupe"); roundTable(3.1, 1.5, 0.5, "cherry"); dresser(-0.92, -0.05, PI / 2, 0.7, "cherry", 0.9); armchair(2.2, -0.4, 0, "leather"); heatPump(5.1, 2.25, 2.9, -PI / 2);
    bed(4.05, 5.1, -PI / 2, 1.6, "blueFab", "appl"); table(-2.3, 5.1, 0.7, 1.3, "darkWood", "black"); chair(-1.7, 5.1, -PI / 2, "darkWood"); shelves(1.35, 3.76, 0, 0.7, [0.4, 0.8, 1.2, 1.6], "pine", ["black", "linen"]);
    shower(5.1, -2.1, -PI / 2); toilet(4.1, -3.52, 0); tubOpen(5.1, -3.05); basin(2.6, -1.75, PI, 1.3, "appl", "granite");
    // stairs: no photo shows them, so their position is a guess
    const n = 14, x0 = -1.5, x1 = 1.4; for (let i = 0; i < n; i++) { const h = (UP * (i + 1)) / n; box("fOak", (x1 - x0) / n + 0.02, 0.05, 0.92, x0 + ((i + 0.5) * (x1 - x0)) / n, h - 0.025, -1.08); box("linen", 0.02, UP / n, 0.92, x0 + (i * (x1 - x0)) / n, h - UP / n / 2, -1.08); }
    stand(x0, x1, -1.55, -0.6, 0, UP);
    // upper floor around the stairwell
    for (const [a, b, c, d] of [[-5.2, 5.2, -0.6, 3.6], [1.4, 5.2, -3.6, -0.6], [-5.2, -1.5, -3.6, -0.6], [-1.5, 1.4, -3.6, -1.6]]) box("ceil", b - a, 0.2, d - c, (a + b) / 2, 2.7, (c + d) / 2);
    deckbox("fRed", -5.2, 5.2, -0.6, 2.8, UP); deckbox("fRed", 1.4, 5.2, -2.5, -0.6, UP); deckbox("fGrey", -5.2, -1.5, -2.5, -0.6, UP); box("fGrey", 3.45, 0.012, 5.3, -3.42, UP + 0.006, 0.15);
    level = UP;
    const up = (x0, z0, x1, z1, wall, o = {}) => P(x0, z0, x1, z1, wall, { y0: UP, top: x0 === x1 ? under : () => under(z0), ...o }), door = (p, o) => ({ ...inner(p, "appl", 0.78, o), y0: UP, y1: UP + 1.95 });
    up(2.2, -2.5, 2.2, 2.8, "inWhite", { other: "inSky", top: inDormer, holes: [door(-0.03)] }); up(-1.65, 2.8, -1.65, -2.5, "inWhite", { other: "inTeal", top: inDormer, holes: [door(-0.03)] });
    up(-1.65, 0.5, 2.2, 0.5, "inWhite"); up(-1.65, -1.6, 2.2, -1.6, "inWhite", { y0: 2.6 });
    for (const [a, b, w] of [[-5.15, -1.7, "inTeal"], [2.25, 5.15, "inSky"]]) { up(a, -2.5, b, -2.5, w); up(b, 2.79, a, 2.79, w, { top: () => 3.5 }); }
    // coloured skins inside the gable ends
    for (const [a, b, x, w] of [[2.79, -2.5, -5.13, "inTeal"], [-2.5, 2.79, 5.13, "inSky"]]) panel(x, a, x, b, { y0: UP, t: 0.01, top: under, out: w, inn: null, solid: false, holes: [-0.9, 0.9].map((p) => ({ ...WIN(p, 0.82, 1.27, 3.95), kind: "gap" })) });
    box("ceil", 10.4, 0.03, 2.2, 0, 4.935, 0); box("ceil", 7.5, 0.03, 1.75, 0.2, 4.935, 1.97); for (const [a, b, zs] of [[-5.2, 5.2, [-1.05, -2.6]], [-5.2, -3.6, [1.05, 2.9]], [4, 5.2, [1.05, 2.9]]]) slope("ceil", a, b, zs[0], zs[1], 6, 0.8919, -0.07, 0.03);
    rail("trim", -1.45, -0.55, 1.35, -0.55, UP);
    // stop where the sloped ceiling leaves no headroom
    for (const [a, b, z] of [[-5.2, 5.2, -1.55], [-5.2, -3.6, 1.55], [4, 5.2, 1.55]]) X.barrier(a, z, b, z, UP, UP + 2, 0.17);
    room("Owner's house · Blue bedroom", 2.2, 5.3, -2.6, 2.9, UP); room("Owner's house · Teal bedroom", -5.3, -1.65, -2.6, 2.9, UP); room("Owner's house · Landing", -1.65, 2.2, -1.6, 0.5, UP);
    bed(3.16, 2.72, PI, 1.5, "blueFab", "taupe"); stand4(4.3, 2.6, PI, "cherry", false); fan(3.7, 1.95, 0, "ceil"); heatPump(2.27, 1.8, 1.4, PI / 2, 0.8); dresser(5.08, -1.6, -PI / 2, 0.9, "cherry");
    bed(-2.78, 2.72, PI, 1.4, "floral"); dresser(-5.08, -1.6, PI / 2, 1.0, "charcoal", 0.9); heatPump(-1.75, 1.8, 1.6, -PI / 2, 0.8);
    level = 0;
  }
  const tubOpen = (x, z) => item(x, z, -PI / 2, 1.0, 0.7, () => { box("porcelain", 1.0, 0.5, 0.7, 0, 0.25, 0.35); box("inSky", 0.84, 0.02, 0.54, 0, 0.5, 0.35); });

  // ─── Where the "Go inside" buttons land ────────────────────────────────────────────────────
  const wingAt = { at: WING.at, yaw: COTTAGES[0] && frameYaw(), get y() { return WING.y + 0.15; } }, cot = (no) => { const c = COTTAGES.find((q) => q.no === no); return { at: c.at, yaw: frameYaw() + (c.turn || 0), y: c.floor }; };
  function frameYaw() { return HOUSE.yaw - PI / 2; }
  const views = {
    "in-office": { b: wingAt, x: 5.4, z: 3.0, tx: 4.4, tz: -1.5 }, "in-laundry": { b: wingAt, x: 0.6, z: 0.5, tx: -1.2, tz: -3.8 },
    "in-kitchen": { b: HOUSE, x: -1.5, z: 1.4, tx: -5, tz: 0.4 }, "in-living": { b: HOUSE, x: -0.4, z: 0.9, tx: 4.5, tz: 3 }, "in-porch": { b: HOUSE, x: -0.9, z: 5.2, tx: 4, tz: 4.6 }, "in-upstairs": { b: HOUSE, x: 4.3, z: -1.15, tx: 3.3, tz: 2.4, up: 2.85 },
    "in-3": { b: cot(3), x: 1.9, z: 0.1, tx: -2, tz: -0.1 }, "in-4": { b: cot(4), x: 1.9, z: 0.1, tx: -2, tz: -0.1 }, "in-5": { b: cot(5), x: 1.9, z: 0.1, tx: -2, tz: -0.1 }, "in-6": { b: cot(6), x: 1.9, z: 0.1, tx: -2.5, tz: 0.1 },
    "in-7": { b: cot(7), x: 0.6, z: 0.4, tx: 4.6, tz: -0.4 }, "in-8": { b: cot(8), x: 1.7, z: 1.7, tx: -1.6, tz: -0.6 }, "in-9": { b: cot(9), x: 1.1, z: 1.5, tx: -1.6, tz: -0.9 }, "in-10": { b: cot(10), x: 0.0, z: 1.4, tx: -2.6, tz: -0.6 }, "in-11": { b: cot(11), x: 1.9, z: 0.1, tx: -2.4, tz: 0.4 }
  };
  return { finish, cottage, wing, house, views };
};
