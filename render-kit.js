// Shared rendering for the diagrams. A classic script so pages still open straight from disk;
// the modules it needs come from the page's import map.
//
//   moving camera → WebGPU raster: soft shadows, screen-space GI + AO, temporal AA
//   still camera  → GPU path tracing over the same scene, then an Open Image Denoise pass
//
// Without WebGPU the renderer falls back to WebGL 2 and stays on the raster path.
// Query switches: ?raster (no path tracing), ?webgl (force the fallback), ?spp=N (samples per pixel).
(() => {
  const OIDN_WEIGHTS = "https://cdn.jsdelivr.net/npm/oidn-weights@2.3.0-1/rt_hdr_alb_nrm.tza";
  const STILL_MS = 450; // how long the view must rest before path tracing starts
  const MAX_PT_PIXELS = 2.4e6;
  const params = new URLSearchParams(location.search);

  async function start({ container, fov = 42, near = 0.1, far = 100, samples = 160, gi = {}, bloom = 0.12, vignette = 0.28, trace = true, onStatus = () => {} }) {
    samples = Number(params.get("spp")) || samples;
    const [THREE, TSL, { ssgi }, { traa }, { reprojectedBeauty }, { bloom: bloomNode }] = await Promise.all([
      import("three/webgpu"),
      import("three/tsl"),
      import("three/addons/tsl/display/SSGINode.js"),
      import("three/addons/tsl/display/TRAANode.js"),
      import("three/addons/tsl/display/ReprojectedBeautyNode.js"),
      import("three/addons/tsl/display/BloomNode.js")
    ]);

    const renderer = new THREE.WebGPURenderer({ antialias: false, powerPreference: "high-performance", forceWebGL: params.has("webgl") });
    await renderer.init();
    const webgpu = renderer.backend.isWebGPUBackend === true;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(fov, innerWidth / innerHeight, near, far);

    // ─── Raster pipeline: pre-pass → SSGI → beauty → TRAA, resolved into an HDR target ───────
    const { pass, mrt, normalView, velocity, velocityViewZ, vec2, vec3, vec4, float, packNormalToRGB, unpackRGBToNormal, sample, screenUV, rtt, builtinIndirectDiffuseContext, uniform, texture, mix, renderOutput, smoothstep, length, interleavedGradientNoise, screenCoordinate } = TSL;

    const hdrTarget = () => new THREE.RenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    const rasterRT = hdrTarget();
    const tracedRT = hdrTarget();

    const prePass = pass(scene, camera, { type: THREE.UnsignedByteType });
    prePass.setMRT(mrt({ output: packNormalToRGB(normalView), velocity: vec3(velocity, velocityViewZ) }));
    prePass.getTexture("velocity").type = THREE.HalfFloatType;
    const depthTex = prePass.getTextureNode("depth");
    const normalTex = prePass.getTextureNode();
    const sceneNormal = sample((uv) => unpackRGBToNormal(normalTex.sample(uv)));

    const beauty = pass(scene, camera);
    const beautyColor = beauty.getTextureNode("output");
    const giPass = ssgi(rtt(reprojectedBeauty(beauty, prePass)), depthTex, sceneNormal, camera);
    giPass.sliceCount.value = 2;
    giPass.stepCount.value = 8;
    giPass.radius.value = gi.radius ?? 1;
    giPass.thickness.value = gi.thickness ?? 0.3;
    giPass.giIntensity.value = gi.intensity ?? 4;
    giPass.aoIntensity.value = gi.ao ?? 1;
    beauty.contextNode = builtinIndirectDiffuseContext(
      vec4(giPass.getGINode().sample(screenUV).rgb.mul(Math.PI), giPass.getAONode().sample(screenUV).r.oneMinus())
    );
    const rasterPipeline = new THREE.RenderPipeline(renderer);
    rasterPipeline.outputColorTransform = false;
    rasterPipeline.outputNode = traa(beautyColor, depthTex, prePass.getTextureNode("velocity"), camera);

    // ─── Final composite: raster ⇄ path traced, bloom, vignette, tone map, dither ────────────
    const uTraced = uniform(0);
    const uExposure = uniform(1);
    const hdr = mix(texture(rasterRT.texture, screenUV), texture(tracedRT.texture, screenUV), uTraced).rgb;
    const hdrNode = rtt(vec4(hdr.min(64), 1), null, null, { type: THREE.HalfFloatType });
    const glow = bloomNode(hdrNode, bloom, 0.45, 1.6);
    const corner = smoothstep(0.35, 0.95, length(screenUV.sub(0.5).mul(vec2(1, 0.9)))).mul(vignette).oneMinus();
    const graded = hdrNode.rgb.add(glow.rgb).mul(uExposure).mul(corner);
    const composite = new THREE.RenderPipeline(renderer);
    composite.outputColorTransform = false;
    const display = renderOutput(vec4(graded, 1), THREE.AgXToneMapping, THREE.SRGBColorSpace).rgb;
    const luma = display.dot(vec3(0.2126, 0.7152, 0.0722));
    const punchy = mix(vec3(luma), display, 1.22).sub(0.5).mul(1.1).add(0.5); // AgX is deliberately flat; put contrast back
    composite.outputNode = vec4(punchy.add(interleavedGradientNoise(screenCoordinate.xy).sub(0.5).div(255)), float(1));

    // ─── Size ────────────────────────────────────────────────────────────────────────────────
    let rasterScale = Math.min(devicePixelRatio, 1.5);
    function resize() {
      camera.aspect = innerWidth / innerHeight;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(rasterScale);
      renderer.setSize(innerWidth, innerHeight);
      const s = renderer.getDrawingBufferSize(new THREE.Vector2());
      rasterRT.setSize(s.x, s.y);
      wake();
    }

    // ─── Path tracer ─────────────────────────────────────────────────────────────────────────
    let tracer = null, tracerScene = "none"; // none | building | ready
    let tracing = trace && webgpu && !params.has("raster");
    let enabled = tracing, stillSince = 0, dirty = new Set(["scene"]), traced = false, failed = false, finished = false;
    let lastSamples = 0, denoiseWait = false;
    const hooks = { beforeTrace: [], afterTrace: [], beforeView: [] };

    // Fetched in the background, so the first still view doesn't wait on the network.
    const tracerModules = () => Promise.all([import("three-gpu-pathtracer/webgpu"), import("oidn-webgpu"), import("three-mesh-bvh/worker")]);
    if (tracing) {
      tracerModules().catch(() => {});
      fetch(OIDN_WEIGHTS).catch(() => {}); // warms the HTTP cache
    }

    async function buildTracer() {
      tracerScene = "building";
      const [{ WebGPUPathTracer, OIDNDenoiser, TRANSMISSIVE_BACKGROUND_ENVIRONMENT }, { initUNetFromURL }, { GenerateMeshBVHWorker }] = await tracerModules();
      const t = new WebGPUPathTracer(renderer);
      t.setBVHWorker(GenerateMeshBVHWorker);
      t.renderToCanvas = false;
      t.dynamicLowRes = false;
      t.fadeDuration = 0;
      t.renderDelay = 0;
      t.maxBounces = 8;
      t.maxSamples = samples;
      t.targetFrameTime = 22;
      t.filterGlossyFactor = 0.5;
      t.transmissiveBackground = TRANSMISSIVE_BACKGROUND_ENVIRONMENT;
      t.setDenoiser(new OIDNDenoiser({ initUNetFromURL, auxWeightsUrl: OIDN_WEIGHTS }));
      t.addEventListener("progress", (e) => {
        if (e.stage === "rendering" && e.samples) lastSamples = e.samples.avg;
        denoiseWait = e.stage === "denoising";
      });
      tracer = t;
    }

    async function syncTracer() {
      tracerScene = "building";
      const jobs = dirty;
      dirty = new Set();
      try {
        if (!tracer) await buildTracer();
        hooks.beforeTrace.forEach((f) => f());
        scene.updateMatrixWorld();
        if (jobs.has("scene")) {
          const p = tracer.setScene(scene, camera);
          hooks.afterTrace.forEach((f) => f());
          await p;
        } else {
          if (jobs.has("transforms")) tracer.updateTransforms();
          if (jobs.has("materials")) tracer.updateMaterials();
          if (jobs.has("lights")) tracer.updateLights();
          hooks.afterTrace.forEach((f) => f());
        }
        tracerScene = "ready";
      } catch (e) {
        console.error("Path tracing unavailable, staying on real-time rendering.", e);
        failed = true;
        tracing = false;
      }
    }

    // Something changed: back to real-time at once, and re-trace when it settles.
    function wake(what) {
      if (what) dirty.add(what);
      stillSince = performance.now();
      traced = finished = false;
      lastSamples = 0;
    }

    const lastView = new THREE.Matrix4(), lastProj = new THREE.Matrix4();
    let slow = 0, frames = 0, lastT = performance.now(), rasterFrames = 0;
    const stats = { ms: 16, mode: "real-time" };

    function frame() {
      const now = performance.now(), ms = now - lastT;
      lastT = now;
      camera.updateMatrixWorld();
      if (!lastView.equals(camera.matrixWorld) || !lastProj.equals(camera.projectionMatrix)) {
        lastView.copy(camera.matrixWorld);
        lastProj.copy(camera.projectionMatrix);
        wake();
      }
      const still = now - stillSince > STILL_MS;
      if (tracing && still && tracerScene !== "building" && (tracerScene === "none" || dirty.size)) syncTracer();

      const canTrace = tracing && still && tracerScene === "ready" && !dirty.size;
      if (canTrace) {
        if (!traced) {
          const s = renderer.getDrawingBufferSize(new THREE.Vector2());
          tracer.renderScale = Math.min(1, Math.sqrt(MAX_PT_PIXELS / (s.x * s.y)));
          hooks.beforeView.forEach((f) => f());
          tracer.setCamera(camera);
          traced = true;
        }
        if (!finished) {
          tracer.renderSample();
          if (!tracer.compiling) tracer.renderTo(tracedRT);
          finished = !tracer.compiling && tracer.complete;
        }
      }
      // Hold the real-time image until the traced one is clean enough to beat it.
      const target = canTrace && (finished || lastSamples >= 24) ? 1 : 0;
      const step = Math.min(1, ms / 1000 / (target ? 0.9 : 0.12));
      uTraced.value += Math.sign(target - uTraced.value) * Math.min(step, Math.abs(target - uTraced.value));

      if (uTraced.value < 1 && !(canTrace && rasterFrames > 48)) {
        renderer.setRenderTarget(rasterRT);
        rasterPipeline.render();
        renderer.setRenderTarget(null);
        rasterFrames = still ? rasterFrames + 1 : 0;
      }
      composite.render();

      // Trade resolution for frame rate on slower GPUs, measured only while real-time.
      if (!canTrace && ++frames > 90) {
        slow = slow * 0.95 + (ms > 30 ? 0.05 : 0);
        if (slow > 0.6 && rasterScale > 0.6) {
          rasterScale = Math.max(0.6, rasterScale * 0.8);
          slow = 0;
          frames = 0;
          resize();
        }
      }
      stats.ms = stats.ms * 0.95 + ms * 0.05;
      const label = !canTrace
        ? { mode: "REAL-TIME", detail: webgpu ? "GI · WEBGPU" : "GI · WEBGL 2" }
        : finished ? { mode: "PATH TRACED", detail: `${samples} SPP · DENOISED` }
        : denoiseWait || lastSamples >= samples ? { mode: "DENOISING", detail: `${samples} SPP` }
        : lastSamples > 0 ? { mode: "PATH TRACING", detail: `${Math.floor(lastSamples)} / ${samples} SPP` }
        : { mode: "REAL-TIME", detail: "PREPARING TRACE" };
      if (label.mode !== stats.mode || label.detail !== stats.detail) {
        Object.assign(stats, label);
        onStatus({ ...label, canTrace: trace && webgpu && !failed, enabled });
      }
    }

    function setTracing(on) {
      enabled = tracing = on && webgpu && !failed;
      stats.mode = "";
      wake();
    }

    addEventListener("resize", resize);
    resize();
    const kit = { THREE, TSL, renderer, scene, camera, webgpu, giPass, uExposure, frame, wake, hooks, setTracing, stats, get tracing() { return tracing; }, get tracer() { return tracer; }, get finished() { return finished; } };
    return Object.assign(kit, assets(THREE, renderer), shapes(THREE));
  }

  // ─── Textures ──────────────────────────────────────────────────────────────────────────────
  function assets(THREE, renderer) {
    async function bitmap(url) {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    }
    const canvasOf = (w, h = w) => {
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      return c;
    };
    function finish(tex, srgb, tile) {
      tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = 16;
      if (tile) tex.repeat.set(1 / tile, 1 / tile);
      tex.needsUpdate = true;
      return tex;
    }
    // Scanned material → { map, normalMap, roughnessMap }, tiled every `tile` world units.
    async function scan(name, tile) {
      const a = window.RV_ASSETS[name];
      const [col, nor, rough] = await Promise.all([a.col, a.nor, a.rough].map(bitmap));
      return {
        map: finish(new THREE.Texture(col), true, tile),
        normalMap: finish(new THREE.Texture(nor), false, tile),
        roughnessMap: finish(new THREE.Texture(rough), false, tile)
      };
    }
    function drawn(w, h, draw, { srgb = true, tile = 0 } = {}) {
      const c = canvasOf(w, h);
      draw(c.getContext("2d", { willReadFrequently: true }), w, h);
      return finish(new THREE.CanvasTexture(c), srgb, tile);
    }
    // Height field (0…1 per texel, wrapping) → tangent-space normal map.
    function normalFrom(w, h, height, strength, tile = 0) {
      const src = new Float32Array(w * h);
      height(src, w, h);
      const out = new Uint8Array(w * h * 4);
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const at = (dx, dy) => src[((y + dy + h) % h) * w + ((x + dx + w) % w)];
          const nx = (at(-1, 0) - at(1, 0)) * strength, ny = (at(0, 1) - at(0, -1)) * strength;
          const l = 1 / Math.hypot(nx, ny, 1), i = (y * w + x) * 4;
          // Canvas-style rows run top to bottom, so +y in texture space is the previous row.
          out[i] = (nx * l * 0.5 + 0.5) * 255;
          out[i + 1] = (ny * l * 0.5 + 0.5) * 255;
          out[i + 2] = (l * 0.5 + 0.5) * 255;
          out[i + 3] = 255;
        }
      const c = canvasOf(w, h);
      c.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(out.buffer), w, h), 0, 0);
      return finish(new THREE.CanvasTexture(c), false, tile);
    }
    // Equirect environment from a function of direction → [r, g, b] radiance.
    function envFrom(w, h, fn) {
      const data = new Uint16Array(w * h * 4), half = THREE.DataUtils.toHalfFloat, d = new THREE.Vector3();
      for (let y = 0; y < h; y++) {
        const phi = (0.5 - (y + 0.5) / h) * -Math.PI; // row 0 is the bottom
        for (let x = 0; x < w; x++) {
          const a = ((x + 0.5) / w - 0.5) * 2 * Math.PI, i = (y * w + x) * 4;
          d.set(Math.cos(phi) * Math.cos(a), Math.sin(phi), Math.cos(phi) * Math.sin(a));
          const c = fn(d);
          data[i] = half(c[0]);
          data[i + 1] = half(c[1]);
          data[i + 2] = half(c[2]);
          data[i + 3] = half(1);
        }
      }
      return equirect(data, w, h);
    }
    function equirect(data, w, h) {
      const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
      t.mapping = THREE.EquirectangularReflectionMapping;
      t.colorSpace = THREE.LinearSRGBColorSpace;
      t.minFilter = t.magFilter = THREE.LinearFilter;
      t.wrapS = THREE.RepeatWrapping;
      t.needsUpdate = true;
      return t;
    }
    // Photographic sky: 8-bit base plus a log gain map, merged back to HDR.
    async function sky() {
      const { sky: a, skyMax } = window.RV_ASSETS;
      const [base, gain] = await Promise.all([a.base, a.gain].map(bitmap));
      const w = base.width, h = base.height, c = canvasOf(w, h), g = c.getContext("2d", { willReadFrequently: true });
      g.drawImage(base, 0, 0);
      const b = g.getImageData(0, 0, w, h).data;
      g.drawImage(gain, 0, 0, w, h);
      const k = g.getImageData(0, 0, w, h).data;
      const lin = Float32Array.from({ length: 256 }, (_, i) => new THREE.Color().setRGB(i / 255, 0, 0, THREE.SRGBColorSpace).r);
      const boost = Float32Array.from({ length: 256 }, (_, i) => 2 ** ((i / 255) * Math.log2(skyMax)));
      const data = new Uint16Array(w * h * 4), half = THREE.DataUtils.toHalfFloat, one = half(1);
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const s = (y * w + x) * 4, o = ((h - 1 - y) * w + x) * 4, m = boost[k[s]];
          data[o] = half(lin[b[s]] * m);
          data[o + 1] = half(lin[b[s + 1]] * m);
          data[o + 2] = half(lin[b[s + 2]] * m);
          data[o + 3] = one;
        }
      return { texture: equirect(data, w, h), base };
    }
    return { bitmap, scan, drawn, normalFrom, envFrom, sky, canvasOf, finish };
  }

  // ─── Geometry ──────────────────────────────────────────────────────────────────────────────
  function shapes(THREE) {
    // Box with rounded edges: `seg` arc steps per edge, faces stay single quads.
    function roundedBox(w, h, d, r = 0.1, seg = 3) {
      r = Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4);
      const n = 2 * seg + 2, half = [w / 2 - r, h / 2 - r, d / 2 - r];
      const pos = [], nor = [], idx = [];
      const steps = [];
      for (let i = 0; i <= seg; i++) steps.push([-1, Math.tan(-Math.PI / 4 + (i / seg) * (Math.PI / 4))]);
      for (let i = 0; i <= seg; i++) steps.push([1, Math.tan((i / seg) * (Math.PI / 4))]);
      const v = new THREE.Vector3();
      for (const [a, b, c, s] of [[0, 1, 2, 1], [0, 1, 2, -1], [2, 1, 0, 1], [2, 1, 0, -1], [0, 2, 1, 1], [0, 2, 1, -1]]) {
        const base = pos.length / 3;
        for (const [sv, tv] of steps)
          for (const [su, tu] of steps) {
            const p = [0, 0, 0];
            p[a] = tu;
            p[b] = tv;
            p[c] = s;
            v.set(...p).normalize();
            nor.push(v.x, v.y, v.z);
            const o = [0, 0, 0];
            o[a] = su * half[a];
            o[b] = sv * half[b];
            o[c] = s * half[c];
            pos.push(o[0] + v.x * r, o[1] + v.y * r, o[2] + v.z * r);
          }
        const flip = (c === 2 ? 1 : -1) * s > 0;
        for (let j = 0; j < n - 1; j++)
          for (let i = 0; i < n - 1; i++) {
            const q = base + j * n + i;
            flip ? idx.push(q, q + 1, q + n, q + 1, q + n + 1, q + n) : idx.push(q, q + n, q + 1, q + 1, q + n, q + n + 1);
          }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
      g.setIndex(idx);
      return g;
    }
    // Real-size planar UVs per triangle. `along` is the axis the grain follows; `vertical`
    // textures carry their grain in v instead of u.
    function planarUV(geo, along = "x", { vertical = false, offset = [0, 0], flat = null } = {}) {
      const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, uv = new Float32Array(p.count * 2);
      const A = [0, 1, 2].map(() => new THREE.Vector3()), n = new THREE.Vector3(), e = new THREE.Vector3(), L = "xyz".indexOf(along);
      for (let i = 0; i < p.count; i += 3) {
        A.forEach((q, j) => q.fromBufferAttribute(p, i + j));
        n.subVectors(A[1], A[0]).cross(e.subVectors(A[2], A[0]));
        const abs = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)];
        const c = flat ? "xyz".indexOf(flat) : abs.indexOf(Math.max(...abs));
        const rest = [0, 1, 2].filter((k) => k !== c);
        const u = rest.includes(L) ? L : rest[0], w = rest.find((k) => k !== u);
        A.forEach((q, j) => {
          const s = q.getComponent(u) + offset[0], t = q.getComponent(w) + offset[1];
          uv[(i + j) * 2] = vertical ? t : s;
          uv[(i + j) * 2 + 1] = vertical ? s : t;
        });
      }
      g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
      return g;
    }
    // Solid of revolution from [radius, y] pairs; repeated points make a hard edge.
    const lathe = (pts, seg = 48) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
    // Polyline with its corners rounded to radius `r`, for bent tube and cable runs.
    function bentPath(points, r, seg = 8) {
      const P = points.map((p) => (p.isVector3 ? p : new THREE.Vector3(...p))), out = [P[0].clone()];
      for (let i = 1; i < P.length - 1; i++) {
        const a = P[i - 1], b = P[i], c = P[i + 1];
        const u = a.clone().sub(b), w = c.clone().sub(b), k = Math.min(r, u.length() / 2, w.length() / 2);
        const s = b.clone().addScaledVector(u.normalize(), k), e = b.clone().addScaledVector(w.normalize(), k);
        for (let j = 0; j <= seg; j++) {
          const t = j / seg;
          out.push(s.clone().multiplyScalar((1 - t) ** 2).addScaledVector(b, 2 * t * (1 - t)).addScaledVector(e, t * t));
        }
      }
      out.push(P[P.length - 1].clone());
      const curve = new THREE.CurvePath();
      for (let i = 1; i < out.length; i++) if (out[i].distanceTo(out[i - 1]) > 1e-5) curve.add(new THREE.LineCurve3(out[i - 1], out[i]));
      return curve;
    }
    const tube = (points, radius, { bend = radius * 3, step = radius * 0.8, sides = 16 } = {}) => {
      const c = bentPath(points, bend);
      return new THREE.TubeGeometry(c, Math.max(4, Math.ceil(c.getLength() / step)), radius, sides, false);
    };
    return { roundedBox, planarUV, lathe, bentPath, tube };
  }

  // Render readout + toggle, shared by both pages' stat panels.
  function bindStatus(button) {
    return (s) => {
      button.querySelector(".stat-value").textContent = s.mode;
      button.querySelector(".stat-detail").textContent = s.canTrace && !s.enabled ? "PATH TRACING OFF" : s.detail;
      button.disabled = !s.canTrace;
      button.setAttribute("aria-pressed", String(s.enabled));
    };
  }

  const guarded = (options) =>
    start(options).catch((e) => {
      const note = document.getElementById("loading");
      if (note) note.textContent = "THIS BROWSER COULD NOT DRAW THE SCENE";
      throw e;
    });

  window.RenderKit = { start: guarded, bindStatus };
})();
