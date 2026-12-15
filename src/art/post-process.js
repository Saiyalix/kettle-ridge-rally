  /* ---------- post-process: the late-90s console picture ----------
     The scene is drawn SMALL (about 300-400 lines tall) and shown big with crisp square pixels: the canvas itself is that small picture
     and the page blows it up with CSS `image-rendering: pixelated` (page/style.css), so the post pass below also runs at the small size
     and the browser does the scaling for free. On ordinary monitors every picture pixel covers a whole number of screen pixels (2x2, 3x3),
     so they are all the same size. On top: a soft bloom on bright areas, the per-stage colour grade, a vignette, radial motion blur at
     high speed, and last the colour depth of the era: 16-bit colour (32 / 64 / 32 levels) with an ordered (Bayer) dither. */
  // about how many lines tall the picture is drawn (fewer = chunkier pixels and a cheaper frame); the width follows the screen shape.
  // phone = a touch screen whose short side is at most 520 px (the phone layout in page/style.css)
  const LINES = { high: 400, low: 320, phoneHigh: 320, phoneLow: 256 };
  // the scene is drawn here in linear light (half float, so bright highlights are not clipped before the tone mapping); a plain 8-bit target if the phone can't
  const rtColor = new THREE.WebGLRenderTarget(1, 1, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, type: hdrOk ? THREE.HalfFloatType : THREE.UnsignedByteType });
  const postScene = new THREE.Scene(), postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const postMat = new THREE.ShaderMaterial({
    uniforms: {
      tColor: { value: rtColor.texture }, res: { value: new THREE.Vector2(1, 1) }, blur: { value: 0 },
      // colour grade per stage look (applyGrade): tint multiplies, lift adds to the shadows, bloom = glow on bright areas above `thresh`
      tint: { value: new THREE.Vector3(1, 1, 1) }, lift: { value: new THREE.Vector3(0, 0, 0) }, sat: { value: 1.14 }, con: { value: 1.05 },
      bloom: { value: 0.4 }, bloom2: { value: 0 }, thresh: { value: 0.86 }, vig: { value: 0.32 },
      // colour depth: levels - 1 per channel (31 / 63 / 31 = 16-bit colour); 0 = full 8-bit colour, no dither
      bits: { value: new THREE.Vector3(31, 63, 31) },
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      uniform sampler2D tColor; uniform vec2 res; uniform float blur; uniform vec3 tint; uniform vec3 lift; uniform float sat; uniform float con; uniform float bloom; uniform float bloom2; uniform float thresh; uniform float vig; uniform vec3 bits; varying vec2 vUv;
      // 4x4 ordered dither pattern (Bayer), 0..15/16, fixed to the picture's pixels
      float bayer2(vec2 a) { a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
      float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
      void main(){
        vec2 dir = vUv - 0.5;
        vec3 c = texture2D(tColor, vUv).rgb;
        if (blur > 0.001) {
          vec3 acc = c;
          for (int i = 1; i < 7; i++) acc += texture2D(tColor, vUv - dir * (float(i) / 7.0) * blur * 0.07).rgb;
          c = mix(c, acc / 7.0, smoothstep(0.12, 0.5, length(dir)));
        }
        vec2 o = 2.5 / res; vec3 b = vec3(0.0);
        b += max(texture2D(tColor, vUv + vec2(o.x, o.y)).rgb - thresh, 0.0);
        b += max(texture2D(tColor, vUv + vec2(-o.x, o.y)).rgb - thresh, 0.0);
        b += max(texture2D(tColor, vUv + vec2(o.x, -o.y)).rgb - thresh, 0.0);
        b += max(texture2D(tColor, vUv + vec2(-o.x, -o.y)).rgb - thresh, 0.0);
        c += b * bloom;
        if (bloom2 > 0.0) {                                    // wider, softer glow (night and sunset on high quality)
          vec2 w = 8.0 / res; vec3 b2 = vec3(0.0);
          b2 += max(texture2D(tColor, vUv + vec2(w.x, 0.0)).rgb - thresh, 0.0);
          b2 += max(texture2D(tColor, vUv + vec2(-w.x, 0.0)).rgb - thresh, 0.0);
          b2 += max(texture2D(tColor, vUv + vec2(0.0, w.y)).rgb - thresh, 0.0);
          b2 += max(texture2D(tColor, vUv + vec2(0.0, -w.y)).rgb - thresh, 0.0);
          c += b2 * bloom2;
        }
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        c = gl_FragColor.rgb;                                  // from here on: display (sRGB) values, the grade works like it always did
        c = c * tint + lift;
        float l = dot(c, vec3(0.299, 0.587, 0.114));
        c = mix(vec3(l), c, sat);
        c = (c - 0.5) * con + 0.5;
        c *= 1.0 - vig * dot(dir, dir);
        if (bits.y > 0.0) {                                    // 16-bit colour: snap to the era's colour steps, the dither pattern hides the banding
          float d = bayer4(gl_FragCoord.xy) + 1.0 / 32.0;
          c = floor(clamp(c, 0.0, 1.0) * bits + d) / bits;
        }
        gl_FragColor = vec4(c, 1.0);
      }`,
    depthWrite: false, depthTest: false,
  });
  postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat));
  let gradeWide = 0;
  function applyGrade(L) {
    const G = L.grade || {}, u = postMat.uniforms;
    u.tint.value.set(...(G.tint || [1, 1, 1])); u.lift.value.set(...(G.lift || [0, 0, 0]));
    u.sat.value = G.sat != null ? G.sat : 1.14; u.con.value = G.con != null ? G.con : 1.05;
    u.bloom.value = G.bloom != null ? G.bloom : 0.4; u.thresh.value = G.thresh != null ? G.thresh : 0.86; u.vig.value = G.vig != null ? G.vig : 0.32;
    u.bits.value.set(...(G.bits || [31, 63, 31]));
    gradeWide = G.bloom2 || 0;
  }
  /* Shader pre-warm. three.js builds a shader program the first time a material is drawn; that is a hitch of a few ms to 100+ ms,
     and it used to happen when the first rival car (or a new material) came into view. renderer.compile() builds the programs of every
     material in the scene, visible or not (three 0.186 traverses invisible objects too), so after a stage loads or the quality changes we
     dress all rivals, upload their pictures and compile once. It runs inside the first rendered frame, while the menu / pause menu is up.
     The work the rivals needed anyway (painting 14 liveries, one per frame) is done here at once instead. */
  let prewarmFor = null, prewarmQ = null;
  function prewarm() {
    dressAllRivals();
    renderer.setRenderTarget(rtColor);                              // programs depend on the target (tone mapping and colour space differ on screen): compile for the one the scene is really drawn into
    renderer.compile(scene, camera);
    renderer.setRenderTarget(null);
  }
  function renderFrame(dt) {
    if (stageGroup && (prewarmFor !== stageGroup || prewarmQ !== quality)) { prewarmFor = stageGroup; prewarmQ = quality; prewarm(); }
    updateTrees(dt); settle.update(dt); updateCrowd(); updateCastleFx(dt); updateSky(dt); updateNight(); cullFar(); updateRivalLOD();
    if (envDirty && envPM && quality === 'high') envPMREM();                 // new stage: refresh the car paint's reflection of the sky
    postMat.uniforms.bloom2.value = quality === 'low' ? 0 : gradeWide;      // the wide glow costs 4 more taps: high quality only
    glowPointMat.uniforms.uScale.value = rtColor.height * 0.5;
    const kmh = car.speed * 3.6;
    postMat.uniforms.blur.value = state === 'menu' ? 0 : clamp((kmh - 110) / 80, 0, 1) * (camMode === 3 ? 0.35 : 0.6);     // lighter than it was: blur smears the square pixels
    renderer.setRenderTarget(rtColor); renderer.render(scene, camera);
    renderer.setRenderTarget(null); renderer.render(postScene, postCam);
  }

  // the picture size for a w x h (CSS px) window: [width, height] in picture pixels
  function pictureSize(w, h) {
    const dpr = window.devicePixelRatio || 1, dw = w * dpr, dh = h * dpr, low = quality === 'low';
    let k;                                                                          // screen pixels per picture pixel
    if (isTouch && Math.min(w, h) <= 520) k = dh / Math.min(dh, low ? LINES.phoneLow : LINES.phoneHigh);     // phones: exact line count; their pixels are too fine to show uneven sizes
    else k = Math.max(1, Math.round(dh / (low ? LINES.low : LINES.high)));         // monitors and tablets: whole screen pixels, so every picture pixel is the same size
    return [Math.max(160, Math.round(dw / k)), Math.max(120, Math.round(dh / k))];
  }
  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    if (isTouch && h > w && state === 'running') togglePause();          // turned to portrait mid-stage
    const [W, Hh] = pictureSize(w, h);
    renderer.setSize(W, Hh, false);                                     // the canvas IS the small picture; CSS stretches it over the window with square pixels
    const ms = quality === 'low' || !hdrOk ? 0 : 4;                    // high: 4x multisampled scene (smoother stair steps on road edges, car and fences)
    if (rtColor.samples !== ms) { rtColor.samples = ms; rtColor.dispose(); }
    rtColor.setSize(W, Hh);
    postMat.uniforms.res.value.set(W, Hh);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    pMat.uniforms.uScale.value = Hh * 0.5;
  }
  window.addEventListener('resize', resize);
  resize();
