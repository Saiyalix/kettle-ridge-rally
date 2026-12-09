  /* ---------- renderer, scene, lights ---------- */
  const canvas = document.getElementById('scene');
  // Colour-managed pipeline: hex colours and canvas textures are sRGB (what you see in a paint program), three.js converts
  // them to linear for lighting and fog. The scene is drawn into a linear (half-float) target; the post pass does the
  // tone mapping and the sRGB conversion once, at the very end (art/post-process.js). Stage looks set `exposure`.
  THREE.ColorManagement.enabled = true;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;               // only the post pass draws to the screen
  renderer.toneMapping = THREE.NeutralToneMapping;                // Khronos PBR Neutral: keeps the painted colours, only squeezes highlights
  renderer.toneMappingExposure = 1;
  // Vertex colours and instance colours in this game are authored as sRGB-looking numbers (0..1). three.js treats the
  // attribute as linear, so decode it in the shader (one cheap pow per vertex), once for every material.
  {
    // (If a future three.js changes this chunk, the game would silently lose its colours: say so loudly instead.)
    let cv = THREE.ShaderChunk.color_vertex;
    const patches = [[/(\bvColor\.rgb \*= color;)/, 'vColor.rgb *= pow(color, vec3(2.2));', 'vColor.rgb *= color;'], [/(\bvColor\.rgb \*= instanceColor\.rgb;)/, 'vColor.rgb *= pow(instanceColor.rgb, vec3(2.2));', 'vColor.rgb *= instanceColor.rgb;']];
    for (const [re, rep, what] of patches) {
      if (re.test(cv)) cv = cv.replace(re, rep);
      else console.error('art/renderer.js: three.js color_vertex shader chunk has changed: could not find "' + what + '", so vertex colours would be wrong (too bright). Update this patch for three ' + THREE.REVISION + '.');
    }
    THREE.ShaderChunk.color_vertex = cv;
  }
  const hdrOk = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');   // can draw into half-float targets (post-process and the sky reflection need it)
  const srgb = (t) => { t.colorSpace = THREE.SRGBColorSpace; return t; };           // mark a colour texture (data textures stay linear)
  renderer.setPixelRatio(1);                                      // the post pass renders at a lower internal resolution anyway
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.BasicShadowMap;                 // hard-edged shadows with chunky steps, like everything else in the low-res picture (and cheaper than filtered)
  const scene = new THREE.Scene();
  const skyCol = new THREE.Color(0xc4e8ff);                     // horizon haze
  scene.background = skyCol;
  scene.fog = new THREE.Fog(skyCol, 140, 620);
  const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 2600);

  /* Late-90s console look: per-vertex (Gouraud) lighting, chunky tiled bitmap textures, glossy car paint with a sky reflection */
  const lit = (p) => new THREE.MeshLambertMaterial(p);
  const maxAniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  /* Chunky texels. Textures are painted in code at a comfortable size, then shrunk f times: every f x f block becomes one texel
     (its average colour; colour weighted by alpha so cut-out edges do not go dark). Up close the texture then shows its texels as
     hard-edged squares (magFilter Nearest), in the distance it stays smooth (mipmaps). The texel size roughly matches the size of a
     picture pixel near the car, so textures and the low-res picture (art/post-process.js) look like one pixel grid. */
  function shrinkCanvas(c, f) {
    if (!(f > 1)) return c;
    const W = c.width, H = c.height, w = Math.max(1, Math.floor(W / f)), h = Math.max(1, Math.floor(H / f)), n = f * f;
    const src = c.getContext('2d').getImageData(0, 0, W, H).data, out = document.createElement('canvas'); out.width = w; out.height = h;
    const og = out.getContext('2d'), img = og.createImageData(w, h), d = img.data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let j = 0; j < f; j++) for (let i = 0, k = ((y * f + j) * W + x * f) * 4; i < f; i++, k += 4) { const al = src[k + 3]; r += src[k] * al; g += src[k + 1] * al; b += src[k + 2] * al; a += al; }
      const o = (y * w + x) * 4;
      if (a > 0) { d[o] = r / a; d[o + 1] = g / a; d[o + 2] = b / a; }
      d[o + 3] = a / n;
    }
    og.putImageData(img, 0, 0);
    return out;
  }
  // shrink a canvas texture's picture f times (before its first upload) and show its texels as squares
  function pixelTex(t, f) { if (f > 1) t.image = shrinkCanvas(t.image, f); t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; }
  function makeTex(w, h, draw, f = 2) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = maxAniso; t.userData.keep = true; return pixelTex(srgb(t), f);
  }
  const trng = mulberry32(99);
  const wrapDraw = (g, w, h, x, y, fn) => { for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) fn(x + dx, y + dy); };   // seamless tiling
  const TEX = {
    // ground and road textures are generated per surface in art/textures.js
    rock: makeTex(128, 128, (g, w, h) => {
      g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 500; i++) { g.fillStyle = trng() < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.18)'; g.fillRect(trng() * w, trng() * h, 1 + trng() * 4, 1 + trng() * 2); }
    }),
  };
  // tiny cube map of the sky and ground, so car paint and glass catch a reflection (repainted per stage by paintEnv)
  const envFaces = [0, 1, 2, 3, 4, 5].map(() => { const c = document.createElement('canvas'); c.width = c.height = 64; return c; });
  const envMap = srgb(new THREE.CubeTexture(envFaces));
  function paintEnv(top, horizon, ground) {
    const hex = (n) => '#' + n.toString(16).padStart(6, '0'), mix = (a, b, t) => { const f = (s) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t); return (f(16) << 16) | (f(8) << 8) | f(0); };
    envFaces.forEach((c, i) => {
      const g = c.getContext('2d');
      if (i === 2) { g.fillStyle = hex(top); g.fillRect(0, 0, 64, 64); }
      else if (i === 3) { g.fillStyle = hex(ground); g.fillRect(0, 0, 64, 64); }
      else { const grd = g.createLinearGradient(0, 0, 0, 64); grd.addColorStop(0, hex(top)); grd.addColorStop(0.48, hex(horizon)); grd.addColorStop(0.52, hex(mix(ground, horizon, 0.3))); grd.addColorStop(1, hex(ground)); g.fillStyle = grd; g.fillRect(0, 0, 64, 64); }
    });
    envMap.needsUpdate = true; envDirty = true;
  }
  // the clear-coated car paint (high quality only) needs the sky picture as a blurred environment map: made on first use after each stage change
  let envDirty = true, envPM = null, pmremGen = null;
  function envPMREM() {
    if (!hdrOk) return null;                                       // no float render targets (PMREM would warn "Attachment is not renderable"): callers use the plain env reflection
    if (!pmremGen) pmremGen = new THREE.PMREMGenerator(renderer);
    if (envDirty || !envPM) { envPM = pmremGen.fromCubemap(envMap, envPM); envDirty = false; }
    return envPM.texture;
  }
  paintEnv(0x8ec5ff, 0xe8f4ff, 0x5a6a3a);
  const paintMat = (color) => new THREE.MeshPhongMaterial({ color, specular: 0x666666, shininess: 80, envMap, reflectivity: 0.22, combine: THREE.MixOperation });
  const glassMat = () => new THREE.MeshPhongMaterial({ color: 0x1a2430, specular: 0xaaaaaa, shininess: 120, envMap, reflectivity: 0.55, combine: THREE.MixOperation });

  // mud on the cars (art/car-model.js muddy()): the player's level follows the run (art/effects.js updateDamage), the rivals' is set per stage
  const MUD = { uMud: { value: 0 }, uMudCol: { value: new THREE.Color(0x6a4a2c) } }, RIVAL_MUD = { uMud: { value: 0.3 }, uMudCol: MUD.uMudCol };
  const clouds = new THREE.Group(); scene.add(clouds);       // (kept empty: the sky is painted in art/sky.js)

  const hemi = new THREE.HemisphereLight(0xdcefff, 0x6a7fb0, 0.5);   // cool fill: shaded sides go blue, like anime backgrounds
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff3dc, 0.85);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);                            // 9 cm shadow texels over the 90 m box: about the size of the ground texels
  Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 300 });
  sun.shadow.bias = -0.0008;
  scene.add(sun, sun.target);
  const sunOffset = new THREE.Vector3(-70, 110, -45);
  const inkColor = new THREE.Color(0x1c2440);

  let curLook = null;
  function applyLook(L) {
    curLook = L;
    skyCol.setHex(L.horizon); scene.fog.color.setHex(L.horizon);        // (the fog keeps its own copy of the colour)
    scene.fog.near = L.fogNear; scene.fog.far = L.fogFar;
    hemi.color.setHex(L.hemiSky); hemi.groundColor.setHex(L.hemiGround); hemi.intensity = L.hemi;
    // the sun (or the moon at night): colour, strength and direction, from an elevation and compass bearing in degrees
    const el = (L.lightEl != null ? L.lightEl : L.sunEl) * Math.PI / 180, az = (L.lightAz != null ? L.lightAz : L.sunAz) * Math.PI / 180;      // lightEl / lightAz: when the light comes from somewhere other than the disc in the sky
    sun.color.setHex(L.sun); sun.intensity = L.sunI; renderer.toneMappingExposure = L.exposure != null ? L.exposure : 1;
    sunOffset.set(Math.sin(az) * Math.cos(el) * 140, Math.sin(el) * 140, Math.cos(az) * Math.cos(el) * 140);
    sun.shadow.bias = L.shadowBias != null ? L.shadowBias : -0.0008; sun.shadow.normalBias = L.shadowNormal || 0;
    inkColor.setHex(L.ink); dustK = L.dust != null ? L.dust : 1;
    const dc = L.dirt || [0.7, 0.55, 0.4]; MUD.uMudCol.value.setRGB(dc[0] * 0.62, dc[1] * 0.56, dc[2] * 0.5, THREE.SRGBColorSpace);      // wet, darker version of the stage's dirt colour
    {                                                                                                 // rivals arrive as dirty as the stage is loose
      let loose = 0; const sc = ST.surfaceChanges || [], end = track ? track.finishS : 2500;
      sc.forEach((c, i) => { const to = i + 1 < sc.length ? sc[i + 1][0] : end; if (c[1] !== 'tarmac') loose += Math.max(0, to - c[0]); });
      RIVAL_MUD.uMud.value = L.night ? 0.12 : 0.1 + 0.4 * Math.min(1, loose / end);
    }
    paintEnv(L.env[0], L.env[1], L.env[2]);
    buildSky(L);                       // art/sky.js
    buildNight(L);                     // art/night.js (does nothing by day)
    applyGrade(L);                     // art/post-process.js
    const fl = document.getElementById('flare'); if (fl) fl.style.display = L.flare === false ? 'none' : '';
  }

  // Japanese signs need a font with kana/kanji; start fetching it now (falls back to system fonts)
  const JP_FONT = '"M PLUS Rounded 1c", "Hiragino Maru Gothic ProN", "Yu Gothic", "Meiryo", sans-serif';
  const fontReady = (document.fonts && document.fonts.load)
    ? Promise.race([document.fonts.load('800 60px "M PLUS Rounded 1c"', 'ラーメン居酒屋カラオケ薬局ホテル寿司喫茶本屋花道町ゲーム焼鳥'), new Promise(r => setTimeout(r, 2500))]).catch(() => {})
    : Promise.resolve();

