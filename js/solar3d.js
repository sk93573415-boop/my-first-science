// =========================================
// COSMOS · 태양계 3D (Three.js)
//
// - Three.js는 인터넷(CDN)에서 불러옵니다. 주소는 solar3d.html의 importmap에 있습니다.
// - 행성 표면 그림은 이미지 파일 없이 코드로 직접 그립니다(절차적 텍스처).
// - 천체 정보는 js/data/planets3d.js 에 있습니다.
//
// 구성
//   1) 불러오기       Three.js + 카메라 조작 + 빛 번짐(블룸) 효과
//   2) 텍스처 그리기   행성 표면, 구름, 고리, 빛무리
//   3) 장면 만들기     별, 은하수, 성운, 태양, 행성, 달, 소행성대, 궤도선
//   4) 화면 조작       클릭/이름표/바로가기 → 행성으로 날아가기, 패널 버튼
//   5) 매 프레임       공전·자전, 카메라 따라가기, 이름표 위치, 그리기
// =========================================

(async function () {
  const stage = document.getElementById("space-stage");
  const canvas = document.getElementById("space-canvas");
  const loading = document.getElementById("space-loading");
  const loadingText = loading.querySelector(".text");

  const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));
  function fail(message) {
    loading.classList.add("error");
    loadingText.textContent = message;
  }

  // ---------- 1) 불러오기 ----------
  let THREE, OrbitControls, EffectComposer, RenderPass, UnrealBloomPass, OutputPass;
  try {
    THREE = await import("three");
    [{ OrbitControls }, { EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }] = await Promise.all([
      import("three/addons/controls/OrbitControls.js"),
      import("three/addons/postprocessing/EffectComposer.js"),
      import("three/addons/postprocessing/RenderPass.js"),
      import("three/addons/postprocessing/UnrealBloomPass.js"),
      import("three/addons/postprocessing/OutputPass.js")
    ]);
  } catch (e) {
    fail("3D 도구(Three.js)를 불러오지 못했어요. 인터넷 연결을 확인한 뒤 새로고침(F5)해 주세요.");
    return;
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  } catch (e) {
    fail("이 브라우저에서는 3D(WebGL)를 쓸 수 없어요. 크롬 최신 버전에서 열어 주세요.");
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);

  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 4000);
  const HOME_CAM = new THREE.Vector3(0, 78, 168);
  const START_CAM = new THREE.Vector3(-60, 320, 560);
  camera.position.copy(START_CAM);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.minDistance = 10;
  controls.maxDistance = 480;
  controls.rotateSpeed = 0.6;
  controls.zoomSpeed = 0.8;

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.7, 0.45, 0.92);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // ---------- 2) 텍스처 그리기 ----------
  // 같은 결과가 나오는 난수 (새로고침해도 행성 무늬가 그대로)
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // 3차원 값 노이즈 + 프랙탈(fbm): 구 표면에서 샘플링해 이음새 없는 무늬를 만듭니다.
  function createNoise(seed) {
    const rand = mulberry32(seed);
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
    const perm = new Uint8Array(512);
    for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
    const vals = new Float32Array(256);
    for (let i = 0; i < 256; i++) vals[i] = rand();
    const h = (x, y, z) => vals[perm[perm[perm[x & 255] + (y & 255)] + (z & 255)]];
    const fade = t => t * t * (3 - 2 * t);

    function noise(x, y, z) {
      const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
      const u = fade(x - xi), v = fade(y - yi), w = fade(z - zi);
      const c000 = h(xi, yi, zi), c100 = h(xi + 1, yi, zi);
      const c010 = h(xi, yi + 1, zi), c110 = h(xi + 1, yi + 1, zi);
      const c001 = h(xi, yi, zi + 1), c101 = h(xi + 1, yi, zi + 1);
      const c011 = h(xi, yi + 1, zi + 1), c111 = h(xi + 1, yi + 1, zi + 1);
      const x00 = c000 + (c100 - c000) * u, x10 = c010 + (c110 - c010) * u;
      const x01 = c001 + (c101 - c001) * u, x11 = c011 + (c111 - c011) * u;
      const y0 = x00 + (x10 - x00) * v, y1 = x01 + (x11 - x01) * v;
      return y0 + (y1 - y0) * w;
    }
    function fbm(x, y, z, octaves = 5) {
      let v = 0, a = 0.5, f = 1, norm = 0;
      for (let i = 0; i < octaves; i++) {
        v += a * noise(x * f, y * f, z * f);
        norm += a; a *= 0.5; f *= 2.03;
      }
      return v / norm;
    }
    return { noise, fbm };
  }

  const N = createNoise(7);
  const N2 = createNoise(1234);

  const rgb = hex => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
  const clamp01 = t => Math.max(0, Math.min(1, t));
  const mix = (a, b, t) => { t = clamp01(t); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
  const smooth = (e0, e1, x) => { const t = clamp01((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };
  const angleDiff = (a, b) => ((((a - b + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;

  // 구 표면 좌표(x,y,z)마다 색을 정해 정사각 지도(equirectangular) 그림을 만듭니다.
  function paintSphere(w, h, fn) {
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const ctx = c.getContext("2d");
    const img = ctx.createImageData(w, h);
    const d = img.data;
    let i = 0;
    for (let y = 0; y < h; y++) {
      const lat = (0.5 - (y + 0.5) / h) * Math.PI;
      const cl = Math.cos(lat), sl = Math.sin(lat);
      for (let x = 0; x < w; x++) {
        const lon = ((x + 0.5) / w) * Math.PI * 2;
        const col = fn(cl * Math.cos(lon), sl, cl * Math.sin(lon), lat, lon);
        d[i++] = col[0]; d[i++] = col[1]; d[i++] = col[2];
        d[i++] = col.length > 3 ? col[3] : 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return tex;
  }

  const SURFACES = {
    mercury: (x, y, z) => {
      const n = N.fbm(x * 4 + 10, y * 4, z * 4);
      const crater = N2.fbm(x * 10, y * 10 + 3, z * 10, 3);
      let col = mix(rgb("#4d4945"), rgb("#aaa49b"), (n - 0.3) * 2);
      if (crater > 0.6) col = mix(col, rgb("#34312e"), (crater - 0.6) * 4);
      return col;
    },
    venus: (x, y, z) => {
      const warp = N.fbm(x * 3, y * 3, z * 3, 3) * 1.4;
      const n = N.fbm(x * 1.5 + warp, y * 7, z * 1.5 + warp);
      return mix(rgb("#9c6d36"), rgb("#f3dfb0"), (n - 0.3) * 2.2);
    },
    earth: (x, y, z, lat) => {
      const n = N.fbm(x * 2.2 + 40, y * 2.2, z * 2.2, 6);
      if (Math.abs(lat) > 1.22 + (n - 0.5) * 0.3) return mix(rgb("#cfdbe6"), [255, 255, 255], n);
      if (n > 0.53) {
        const dry = smooth(0.25, 0.0, Math.abs(Math.abs(lat) - 0.42)) * 0.7;
        const hi = (n - 0.53) / 0.2;
        let col = mix(rgb("#2c6a2e"), rgb("#8a7444"), dry + hi * 0.3);
        if (n < 0.545) col = mix(col, rgb("#c9b98a"), 0.35);
        return col;
      }
      return mix(rgb("#04173a"), rgb("#1d63ad"), (n - 0.28) / 0.25);
    },
    mars: (x, y, z, lat) => {
      const n = N.fbm(x * 3 + 7, y * 3, z * 3);
      const dark = N2.fbm(x * 1.6, y * 1.6, z * 1.6 + 9, 4);
      let col = mix(rgb("#6e2a12"), rgb("#d8783f"), (n - 0.3) * 2);
      if (dark > 0.56) col = mix(col, rgb("#4a2014"), (dark - 0.56) * 3);
      if (Math.abs(lat) > 1.36) col = mix(col, rgb("#f2e9e1"), 0.85);
      return col;
    },
    jupiter: (x, y, z, lat, lon) => {
      const w = N.fbm(x * 2, y * 2, z * 2, 4);
      const b = Math.sin(y * 22 + w * 3.0) * 0.5 + 0.5;
      const b2 = Math.sin(y * 9 + w * 1.5) * 0.5 + 0.5;
      let col = mix(rgb("#9e6440"), rgb("#efe0c4"), b);
      col = mix(col, rgb("#c99a6b"), b2 * 0.45);
      const dl = (lat + 0.39) / 0.09, dlo = angleDiff(lon, 4.0) / 0.24;   // 대적점
      const r = dl * dl + dlo * dlo;
      if (r < 1) col = mix(col, rgb("#b5502e"), (1 - r) * 0.9);
      return col;
    },
    saturn: (x, y, z) => {
      const w = N.fbm(x * 2, y * 2, z * 2, 4);
      const b = Math.sin(y * 16 + w * 1.2) * 0.5 + 0.5;
      return mix(rgb("#bfa166"), rgb("#f1e4bd"), b * 0.8 + w * 0.3);
    },
    uranus: (x, y, z) => {
      const w = N.fbm(x * 2, y * 2, z * 2, 3);
      return mix(rgb("#86cdd4"), rgb("#bdeef0"), 0.5 + 0.2 * Math.sin(y * 8 + w));
    },
    neptune: (x, y, z, lat, lon) => {
      const w = N.fbm(x * 2.5, y * 2.5, z * 2.5, 4);
      let col = mix(rgb("#243c9c"), rgb("#4f7ce6"), 0.5 + 0.5 * Math.sin(y * 10 + w * 2));
      const dl = (lat + 0.35) / 0.1, dlo = angleDiff(lon, 2.0) / 0.2;      // 대흑점
      const r = dl * dl + dlo * dlo;
      if (r < 1) col = mix(col, rgb("#14205e"), (1 - r) * 0.8);
      return col;
    }
  };

  function cloudTexture() {
    return paintSphere(512, 256, (x, y, z) => {
      const n = N2.fbm(x * 3, y * 4.2, z * 3, 5);
      return [255, 255, 255, Math.round(smooth(0.5, 0.72, n) * 235)];
    });
  }

  // 고리: 가로 한 줄 그림 (안쪽 → 바깥쪽)
  function ringTexture(kind) {
    const w = 1024, c = document.createElement("canvas");
    c.width = w; c.height = 4;
    const ctx = c.getContext("2d");
    const img = ctx.createImageData(w, 4);
    for (let x = 0; x < w; x++) {
      const t = x / (w - 1);
      let a, col;
      if (kind === "saturn") {
        const fine = N.noise(t * 180, 0.5, 0.5);
        const coarse = N.noise(t * 14, 3.5, 0.5);
        a = 0.25 + coarse * 0.45 + fine * 0.3;
        a *= smooth(0.0, 0.12, t) * smooth(1.0, 0.92, t);
        if (t > 0.6 && t < 0.645) a *= 0.06;            // 카시니 간극
        if (t > 0.88 && t < 0.895) a *= 0.25;           // 엥케 간극
        col = mix(rgb("#8c7a5b"), rgb("#efe2c2"), coarse + fine * 0.3);
      } else {
        a = (N.noise(t * 60, 1.5, 0.5) > 0.55 ? 0.35 : 0.05) * smooth(0, 0.1, t) * smooth(1, 0.9, t);
        col = rgb("#cfe6ea");
      }
      for (let y = 0; y < 4; y++) {
        const i = (y * w + x) * 4;
        img.data[i] = col[0]; img.data[i + 1] = col[1]; img.data[i + 2] = col[2];
        img.data[i + 3] = Math.round(clamp01(a) * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // 둥근 빛무리 (태양 빛, 성운)
  function glowTexture(stops) {
    const s = 256, c = document.createElement("canvas");
    c.width = c.height = s;
    const ctx = c.getContext("2d");
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    stops.forEach(([o, col]) => g.addColorStop(o, col));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // ---------- 3) 장면 만들기 ----------
  const rand = mulberry32(2026);

  // 3-1. 별 + 은하수 (반짝이는 점, 직접 만든 셰이더)
  const starMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPixelRatio: { value: renderer.getPixelRatio() } },
    vertexShader: `
      attribute float aSize; attribute float aPhase; attribute vec3 aColor;
      uniform float uTime; uniform float uPixelRatio;
      varying vec3 vColor; varying float vTw;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        float tw = 0.72 + 0.28 * sin(uTime * (0.8 + fract(aPhase) * 1.6) + aPhase * 6.2831);
        vTw = tw; vColor = aColor;
        gl_PointSize = aSize * uPixelRatio * (0.85 + 0.15 * tw);
      }`,
    fragmentShader: `
      varying vec3 vColor; varying float vTw;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d);
        a = pow(a, 1.6);
        gl_FragColor = vec4(vColor * vTw, a);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });

  function addStars() {
    const COUNT = 7000, BAND = 9000;
    const total = COUNT + BAND;
    const pos = new Float32Array(total * 3), col = new Float32Array(total * 3);
    const size = new Float32Array(total), phase = new Float32Array(total);
    const palette = [[1, 1, 1], [0.75, 0.85, 1], [1, 0.92, 0.78], [1, 0.8, 0.7], [0.8, 0.9, 1]];
    const v = new THREE.Vector3();

    // 은하수 띠가 놓일 기울어진 평면
    const bandQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(1.05, 0.3, 0.4));
    const gauss = () => (rand() + rand() + rand() + rand() - 2) / 2;

    for (let i = 0; i < total; i++) {
      const r = 1300 + rand() * 500;
      let c, s;
      if (i < COUNT) {
        // 하늘 전체에 고르게
        const u = rand() * 2 - 1, th = rand() * Math.PI * 2, k = Math.sqrt(1 - u * u);
        v.set(k * Math.cos(th), u, k * Math.sin(th));
        c = palette[Math.floor(rand() * palette.length)];
        const big = rand();
        s = big > 0.985 ? 3.6 + rand() * 2 : big > 0.9 ? 2.2 + rand() : 0.9 + rand() * 1.2;
        const b = 0.55 + rand() * 0.45;
        c = [c[0] * b, c[1] * b, c[2] * b];
      } else {
        // 은하수: 평면 근처에 촘촘히
        const th = rand() * Math.PI * 2;
        const spread = gauss() * 0.11 * (0.6 + 0.4 * Math.cos(th * 2));
        v.set(Math.cos(th), spread, Math.sin(th)).normalize().applyQuaternion(bandQuat);
        const tint = rand();
        c = tint > 0.7 ? [0.55, 0.5, 0.75] : tint > 0.4 ? [0.6, 0.62, 0.8] : [0.75, 0.68, 0.6];
        const b = 0.25 + rand() * 0.45;
        c = [c[0] * b, c[1] * b, c[2] * b];
        s = 0.7 + rand() * 1.1;
      }
      v.multiplyScalar(r);
      pos.set([v.x, v.y, v.z], i * 3);
      col.set(c, i * 3);
      size[i] = s;
      phase[i] = rand() * 10;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aColor", new THREE.BufferAttribute(col, 3));
    g.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
    g.setAttribute("aPhase", new THREE.BufferAttribute(phase, 1));
    const pts = new THREE.Points(g, starMat);
    pts.frustumCulled = false;
    scene.add(pts);

    // 성운: 은하수 근처에 은은한 색 구름
    const nebulaColors = [
      ["rgba(120,80,200,0.55)", "rgba(60,30,120,0)"],
      ["rgba(40,120,180,0.5)", "rgba(20,60,120,0)"],
      ["rgba(180,70,120,0.45)", "rgba(90,30,80,0)"],
      ["rgba(60,150,150,0.45)", "rgba(20,80,90,0)"]
    ];
    for (let i = 0; i < 14; i++) {
      const [c0, c1] = nebulaColors[i % nebulaColors.length];
      const mat = new THREE.SpriteMaterial({
        map: glowTexture([[0, c0], [0.45, c0.replace(/[\d.]+\)$/, "0.18)")], [1, c1]]),
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.35 + rand() * 0.25
      });
      const sp = new THREE.Sprite(mat);
      const th = rand() * Math.PI * 2;
      v.set(Math.cos(th), gauss() * 0.12, Math.sin(th)).normalize().applyQuaternion(bandQuat).multiplyScalar(1200);
      sp.position.copy(v);
      const sc = 260 + rand() * 380;
      sp.scale.set(sc, sc * (0.6 + rand() * 0.5), 1);
      mat.rotation = rand() * Math.PI;
      scene.add(sp);
    }
  }

  // 3-2. 태양: 움직이는 표면(셰이더) + 빛무리 + 빛
  const sunMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      varying vec3 vPos; varying vec3 vNormalV;
      void main() {
        vPos = position;
        vNormalV = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float uTime;
      varying vec3 vPos; varying vec3 vNormalV;
      float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float noise(vec3 x) {
        vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
      }
      float fbm(vec3 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.02; a *= 0.5; } return v; }
      void main() {
        vec3 p = normalize(vPos) * 2.6;
        float n1 = fbm(p + vec3(uTime * 0.04, uTime * 0.02, 0.0));
        float n2 = fbm(p * 2.3 - vec3(0.0, uTime * 0.06, uTime * 0.03));
        float t = n1 * 0.6 + n2 * 0.4;
        vec3 col = mix(vec3(0.9, 0.22, 0.02), vec3(1.0, 0.62, 0.16), smoothstep(0.25, 0.55, t));
        col = mix(col, vec3(1.0, 0.92, 0.6), smoothstep(0.55, 0.8, t));
        float facing = clamp(dot(vNormalV, vec3(0.0, 0.0, 1.0)), 0.0, 1.0);
        col *= 0.55 + 0.45 * pow(facing, 0.6);              // 가장자리가 어두워지는 효과
        gl_FragColor = vec4(col * 2.6, 1.0);
      }`
  });

  const sunGroup = new THREE.Group();
  const sunMesh = new THREE.Mesh(new THREE.SphereGeometry(SUN_3D.radius, 96, 96), sunMat);
  sunGroup.add(sunMesh);
  [[24, "rgba(255,190,90,0.85)", 0.75], [52, "rgba(255,130,40,0.5)", 0.32], [110, "rgba(255,110,30,0.25)", 0.14]]
    .forEach(([sc, c, op]) => {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glowTexture([[0, c], [0.25, c.replace(/[\d.]+\)$/, "0.25)")], [1, "rgba(0,0,0,0)"]]),
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: op
      }));
      sp.scale.set(sc, sc, 1);
      sunGroup.add(sp);
    });
  scene.add(sunGroup);

  scene.add(new THREE.PointLight(0xfff1dc, 3.3, 0, 0));
  scene.add(new THREE.AmbientLight(0x3a4a6a, 0.14));

  // 3-3. 행성
  const DEG = Math.PI / 180;
  const YEAR_SECONDS = 20;                    // 속도 1x에서 지구 1년 = 20초
  const bodies = [];                          // 클릭·이름표·바로가기에 쓰는 천체 목록
  const orbitLines = [];

  const sunBody = { data: SUN_3D, mesh: sunMesh, radius: SUN_3D.radius, color: "#ffb347" };
  bodies.push(sunBody);

  const BAR_COLORS = {
    mercury: "#a8a39b", venus: "#e8cf98", earth: "#3f86d6", mars: "#d0683a",
    jupiter: "#d8b48a", saturn: "#e8d59f", uranus: "#9fe0e4", neptune: "#4f74e0"
  };

  function atmosphere(radius, color, power, opacity) {
    return new THREE.Mesh(
      new THREE.SphereGeometry(radius, 64, 64),
      new THREE.ShaderMaterial({
        uniforms: { uColor: { value: new THREE.Color(color) }, uPower: { value: power }, uOpacity: { value: opacity } },
        vertexShader: `
          varying vec3 vN; varying vec3 vV;
          void main() {
            vN = normalize(normalMatrix * normal);
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vV = normalize(-mv.xyz);
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: `
          uniform vec3 uColor; uniform float uPower; uniform float uOpacity;
          varying vec3 vN; varying vec3 vV;
          void main() {
            float rim = 1.0 - max(dot(vN, vV), 0.0);
            gl_FragColor = vec4(uColor, pow(rim, uPower) * uOpacity);
          }`,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
      })
    );
  }

  function makeRing(inner, outer, kind, opacity) {
    const geo = new THREE.RingGeometry(inner, outer, 160, 1);
    const pos = geo.attributes.position, uv = geo.attributes.uv, v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {                // 안쪽→바깥쪽으로 그림이 펼쳐지게
      v.fromBufferAttribute(pos, i);
      uv.setXY(i, (v.length() - inner) / (outer - inner), 0.5);
    }
    const ring = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
      map: ringTexture(kind), side: THREE.DoubleSide, transparent: true, depthWrite: false, opacity
    }));
    ring.rotation.x = -Math.PI / 2;
    return ring;
  }

  async function buildPlanets() {
    for (const data of PLANETS_3D) {
      loadingText.textContent = `${data.name} 표면을 그리는 중…`;
      await nextFrame();

      const pivot = new THREE.Group();                 // 궤도 기울기
      pivot.rotation.x = data.incl * DEG;
      pivot.rotation.y = rand() * Math.PI * 2;
      scene.add(pivot);

      const holder = new THREE.Group();                // 궤도 위치 (매 프레임 이동)
      pivot.add(holder);
      const tilt = new THREE.Group();                  // 자전축 기울기 (우주에서 방향 고정)
      tilt.rotation.z = data.tilt * DEG;
      holder.add(tilt);

      const size = data.radius > 2 ? 1024 : 512;
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(data.radius, 64, 64),
        new THREE.MeshStandardMaterial({ map: paintSphere(size, size / 2, SURFACES[data.key]), roughness: 0.95, metalness: 0 })
      );
      tilt.add(mesh);

      const body = {
        data, mesh, holder, tilt, radius: data.radius, color: BAR_COLORS[data.key],
        phase: rand() * Math.PI * 2,
        spin: Math.sign(data.rotation) * 1.2 / Math.sqrt(Math.abs(data.rotation))
      };

      if (data.key === "earth") {
        loadingText.textContent = "지구 구름을 그리는 중…";
        await nextFrame();
        body.clouds = new THREE.Mesh(
          new THREE.SphereGeometry(data.radius * 1.015, 64, 64),
          new THREE.MeshStandardMaterial({ map: cloudTexture(), transparent: true, depthWrite: false, roughness: 1 })
        );
        tilt.add(body.clouds);
        tilt.add(atmosphere(data.radius * 1.07, "#5aa8ff", 2.6, 1.0));

        // 달
        const moonPivot = new THREE.Group();
        moonPivot.rotation.x = 5.1 * DEG;
        holder.add(moonPivot);
        const moon = new THREE.Mesh(
          new THREE.SphereGeometry(0.27, 32, 32),
          new THREE.MeshStandardMaterial({ map: paintSphere(256, 128, SURFACES.mercury), roughness: 1 })
        );
        moon.position.x = 2.4;
        moonPivot.add(moon);
        body.moonPivot = moonPivot;
      }
      if (data.key === "venus") tilt.add(atmosphere(data.radius * 1.05, "#ffd9a0", 3.0, 0.6));
      if (data.key === "uranus") {
        tilt.add(atmosphere(data.radius * 1.05, "#a8f0ff", 3.2, 0.5));
        tilt.add(makeRing(data.radius * 1.6, data.radius * 2.0, "uranus", 0.6));
      }
      if (data.key === "neptune") tilt.add(atmosphere(data.radius * 1.05, "#6f9bff", 3.0, 0.6));
      if (data.key === "saturn") tilt.add(makeRing(data.radius * 1.25, data.radius * 2.35, "saturn", 0.95));

      // 궤도선
      const pts = [];
      for (let i = 0; i <= 256; i++) {
        const a = (i / 256) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * data.distance, 0, -Math.sin(a) * data.distance));
      }
      const line = new THREE.LineLoop(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: 0x5b7bbf, transparent: true, opacity: 0.22, depthWrite: false })
      );
      pivot.add(line);
      orbitLines.push(line);

      bodies.push(body);
    }
  }

  // 3-4. 소행성대 (화성과 목성 사이)
  let belt;
  function addAsteroidBelt() {
    const COUNT = 2200;
    belt = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.14, 0),
      new THREE.MeshStandardMaterial({ color: 0x8a8278, roughness: 1, flatShading: true }),
      COUNT
    );
    const m = new THREE.Object3D();
    for (let i = 0; i < COUNT; i++) {
      const a = rand() * Math.PI * 2;
      const r = 39 + rand() * 7 + (rand() - 0.5) * 2;
      m.position.set(Math.cos(a) * r, (rand() - 0.5) * 1.6, Math.sin(a) * r);
      m.rotation.set(rand() * 6, rand() * 6, rand() * 6);
      const s = 0.4 + Math.pow(rand(), 3) * 2.2;
      m.scale.set(s, s * (0.6 + rand() * 0.5), s);
      m.updateMatrix();
      belt.setMatrixAt(i, m.matrix);
    }
    scene.add(belt);
  }

  // ---------- 4) 화면 조작 ----------
  const labelsEl = document.getElementById("space-labels");
  const barEl = document.getElementById("planet-bar");
  const infoEl = document.getElementById("space-info");
  const timeEl = document.getElementById("space-time");
  const pauseBtn = document.getElementById("btn-pause");
  const speedInput = document.getElementById("speed");
  const speedOut = document.getElementById("speed-out");
  const SPEEDS = [0.25, 0.5, 1, 2, 5, 10];

  let speed = 1, paused = false, labelsOn = true;
  let focus = null, last = new THREE.Vector3(), trans = null;

  function buildUI() {
    bodies.forEach(body => {
      // 이름표
      const lab = document.createElement("button");
      lab.type = "button";
      lab.className = "label3d";
      lab.textContent = body.data.name;
      lab.addEventListener("click", () => select(body));
      labelsEl.appendChild(lab);
      body.label = lab;

      // 아래 바로가기
      const btn = document.createElement("button");
      btn.type = "button";
      btn.innerHTML = `<span class="dot"></span><span></span>`;
      btn.querySelector(".dot").style.background = body.color;
      btn.lastChild.textContent = body.data.name;
      if (body.data.quiz) {
        const tag = document.createElement("span");
        tag.className = "cbt-tag";
        tag.textContent = "CBT";
        btn.appendChild(tag);
        lab.textContent += " · CBT";
      }
      btn.addEventListener("click", () => (focus === body ? overview() : select(body)));
      barEl.appendChild(btn);
      body.barBtn = btn;
    });
  }

  function setActive(body) {
    bodies.forEach(b => {
      b.label.classList.toggle("active", b === body);
      b.barBtn.classList.toggle("active", b === body);
    });
  }

  function showInfo(body) {
    const d = body.data;
    document.getElementById("info-order").textContent = d.order;
    document.getElementById("info-name").textContent = d.name;
    document.getElementById("info-desc").textContent = d.desc;
    const ul = document.getElementById("info-facts");
    ul.replaceChildren(...d.facts.map(([k, v]) => {
      const li = document.createElement("li");
      li.innerHTML = "<span></span><span></span>";
      li.children[0].textContent = k;
      li.children[1].textContent = v;
      return li;
    }));
    infoEl.hidden = false;
    infoEl.style.animation = "none"; void infoEl.offsetWidth; infoEl.style.animation = "";
  }

  const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const tmp = new THREE.Vector3();

  function select(body) {
    focus = body;
    const p = body.mesh.getWorldPosition(new THREE.Vector3());
    let dir;
    if (body === sunBody) {
      dir = camera.position.clone().sub(controls.target).normalize();
      dir.y = Math.max(dir.y, 0.22);
    } else {
      // 햇빛을 받는 쪽에서 비스듬히 바라보기 (낮과 밤의 경계가 보이게)
      const toSun = p.clone().negate().setY(0).normalize();
      const side = new THREE.Vector3(-toSun.z, 0, toSun.x);
      dir = toSun.multiplyScalar(0.8).add(side.multiplyScalar(0.75)).add(new THREE.Vector3(0, 0.35, 0));
    }
    dir.normalize();
    const dist = body === sunBody ? body.radius * 5 : body.radius * 6 + 2;
    trans = { t: 0, dur: 1.5, fromT: controls.target.clone(), fromC: camera.position.clone(), offset: dir.multiplyScalar(dist) };
    controls.minDistance = body.radius * 1.6;
    controls.enabled = false;
    showInfo(body);
    setActive(body);

    // 문제 묶음이 연결된 천체(수성): 오른쪽 사이드바에 CBT 모의고사 열기 + 효과음
    if (body.data.quiz && typeof CBT !== "undefined") {
      CBT.open(body.data.quiz, body.data.quizTitle || body.data.name);
      if (typeof playSfx === "function") playSfx("warp");
    }
  }

  function overview() {
    focus = null;
    trans = {
      t: 0, dur: 1.7, fromT: controls.target.clone(), fromC: camera.position.clone(),
      fixedTarget: new THREE.Vector3(0, 0, 0), fixedCam: HOME_CAM.clone()
    };
    controls.minDistance = 10;
    controls.enabled = false;
    infoEl.hidden = true;
    setActive(null);
  }

  function updateCamera(dt) {
    if (trans) {
      trans.t += dt / trans.dur;
      const e = ease(Math.min(trans.t, 1));
      const tgt = trans.fixedTarget || focus.mesh.getWorldPosition(tmp);
      const camGoal = trans.fixedCam || tgt.clone().add(trans.offset);
      controls.target.lerpVectors(trans.fromT, tgt, e);
      camera.position.lerpVectors(trans.fromC, camGoal, e);
      if (trans.t >= 1) {
        trans = null;
        controls.enabled = true;
        if (focus) last.copy(tgt);
      }
    } else if (focus) {
      // 고른 행성을 따라가기: 행성이 움직인 만큼 카메라도 같이 이동
      const p = focus.mesh.getWorldPosition(tmp);
      const delta = p.clone().sub(last);
      controls.target.add(delta);
      camera.position.add(delta);
      last.copy(p);
    }
  }

  // 클릭 (드래그와 구분)
  // 멀리서 보면 행성이 몇 픽셀밖에 안 되므로, 화면에서 행성 주변 14px까지 눌러도 잡히게 합니다.
  const pickPos = new THREE.Vector3(), camPos = new THREE.Vector3();
  let downAt = null;
  function pick(ev) {
    const r = canvas.getBoundingClientRect();
    const mx = ev.clientX - r.left, my = ev.clientY - r.top;
    const focal = r.height / (2 * Math.tan((camera.fov * DEG) / 2));
    camera.getWorldPosition(camPos);
    let best = null, bestScore = Infinity;
    for (const b of bodies) {
      b.mesh.getWorldPosition(pickPos);
      const dist = pickPos.distanceTo(camPos);
      pickPos.project(camera);
      if (pickPos.z > 1) continue;                          // 카메라 뒤
      const sx = (pickPos.x * 0.5 + 0.5) * r.width;
      const sy = (-pickPos.y * 0.5 + 0.5) * r.height;
      const screenR = (b.radius / dist) * focal;            // 화면에서 보이는 반지름(px)
      const d = Math.hypot(mx - sx, my - sy);
      if (d < screenR + 14 && d - screenR < bestScore) { best = b; bestScore = d - screenR; }
    }
    return best;
  }
  canvas.addEventListener("pointerdown", ev => { downAt = [ev.clientX, ev.clientY]; });
  canvas.addEventListener("pointerup", ev => {
    if (!downAt) return;
    const moved = Math.hypot(ev.clientX - downAt[0], ev.clientY - downAt[1]);
    downAt = null;
    if (moved > 6) return;
    const body = pick(ev);
    if (body) select(body);
  });
  let hoverQueued = null;
  canvas.addEventListener("pointermove", ev => { if (!downAt) hoverQueued = ev; });

  // 패널 버튼
  pauseBtn.addEventListener("click", () => {
    paused = !paused;
    pauseBtn.textContent = paused ? "▶ 재생" : "⏸ 일시정지";
  });
  speedInput.addEventListener("input", () => {
    speed = SPEEDS[Number(speedInput.value)];
    speedOut.textContent = `${speed}x`;
  });
  document.getElementById("btn-home").addEventListener("click", overview);
  document.getElementById("space-info-close").addEventListener("click", overview);
  document.getElementById("btn-orbits").addEventListener("click", e => {
    const on = e.currentTarget.getAttribute("aria-pressed") !== "true";
    e.currentTarget.setAttribute("aria-pressed", String(on));
    orbitLines.forEach(l => { l.visible = on; });
  });
  document.getElementById("btn-labels").addEventListener("click", e => {
    labelsOn = e.currentTarget.getAttribute("aria-pressed") !== "true";
    e.currentTarget.setAttribute("aria-pressed", String(labelsOn));
    labelsEl.classList.toggle("off", !labelsOn);
  });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && focus) overview();
  });

  // 크기 맞추기
  let viewW = 1, viewH = 1;
  function resize() {
    viewW = stage.clientWidth;
    viewH = stage.clientHeight;
    renderer.setSize(viewW, viewH, false);
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(viewW, viewH);
    camera.aspect = viewW / viewH;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(stage);

  // 이름표 위치: 3D 좌표 → 화면 좌표
  function updateLabels() {
    if (!labelsOn) return;
    for (const b of bodies) {
      b.mesh.getWorldPosition(tmp);
      tmp.y += b.radius * 1.25;
      tmp.project(camera);
      const visible = tmp.z < 1 && Math.abs(tmp.x) < 1.05 && Math.abs(tmp.y) < 1.05;
      b.label.hidden = !visible;
      if (visible) {
        const x = (tmp.x * 0.5 + 0.5) * viewW;
        const y = (-tmp.y * 0.5 + 0.5) * viewH;
        b.label.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
      }
    }
  }

  // ---------- 장면 준비 ----------
  loadingText.textContent = "별을 뿌리는 중…";
  await nextFrame();
  addStars();
  addAsteroidBelt();
  await buildPlanets();
  buildUI();
  resize();

  // ---------- 5) 매 프레임 ----------
  const clock = new THREE.Clock();
  let simTime = 0, elapsed = 0;

  function tick() {
    const dt = Math.min(clock.getDelta(), 0.1);
    const sdt = paused ? 0 : dt * speed;
    simTime += sdt;
    elapsed += dt;

    sunMat.uniforms.uTime.value = elapsed;
    starMat.uniforms.uTime.value = elapsed;
    sunMesh.rotation.y += dt * 0.03;

    for (const b of bodies) {
      if (b === sunBody) continue;
      const d = b.data;
      const a = b.phase + (simTime / (d.period * YEAR_SECONDS)) * Math.PI * 2;
      b.holder.position.set(Math.cos(a) * d.distance, 0, -Math.sin(a) * d.distance);
      b.mesh.rotation.y += sdt * b.spin;
      if (b.clouds) b.clouds.rotation.y += sdt * b.spin * 1.12;
      if (b.moonPivot) b.moonPivot.rotation.y = (simTime / (0.0748 * YEAR_SECONDS)) * Math.PI * 2;
    }
    belt.rotation.y += sdt * 0.06;

    if (hoverQueued) {
      canvas.classList.toggle("hovering", !!pick(hoverQueued));
      hoverQueued = null;
    }

    updateCamera(dt);
    controls.update();
    updateLabels();
    composer.render();

    timeEl.textContent = `지구 기준 +${(simTime / YEAR_SECONDS).toFixed(1)}년`;
    requestAnimationFrame(tick);
  }

  // 시작: 먼 우주에서 태양계로 날아오기
  trans = {
    t: 0, dur: 3.2, fromT: new THREE.Vector3(0, 0, 0), fromC: START_CAM.clone(),
    fixedTarget: new THREE.Vector3(0, 0, 0), fixedCam: HOME_CAM.clone()
  };
  controls.enabled = false;
  loading.classList.add("done");
  tick();
})();
