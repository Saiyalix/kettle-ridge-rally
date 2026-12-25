// Counts what really goes to the graphics card, at the door of WebGL itself, so it cannot miss anything: every draw call and triangle of every pass
// (shadows, depth, ambient occlusion, bloom, small post passes), every texture and buffer in memory, every shader program made and when.
// three's own counter forgets passes: it starts again at 0 for every render().
// Runs in the page before the game: openGame(..., { init: meter }). Read it with __meter.*; all numbers are plain.
export function meter() {
  const P = WebGL2RenderingContext.prototype, M = window.__meter = {
    calls: 0, triangles: 0, passes: 0, pixels: 0, programs: 0, programMs: 0, programLog: [], uploads: 0, uploadMs: 0, 
    zero() { this.calls = this.triangles = this.passes = this.pixels = 0; fresh = true; },
    read() { return { calls: this.calls, triangles: Math.round(this.triangles), passes: this.passes, pixels: this.pixels }; },
    memory() {                                                                  // megabytes, and how many
      let t = 0, b = 0, r = 0, n = 0; const list = []; for (const q of tex.values()) { const v = q.bytes * (q.mips ? 4 / 3 : 1); t += v; n++; list.push([Math.round(v / 1e4) / 100, q.what]); } for (const v of buf.values()) b += v; for (const v of rb.values()) r += v;
      list.sort((x, y) => y[0] - x[0]); return { textures: n, textureMB: t / 1e6, buffers: buf.size, bufferMB: b / 1e6, targetMB: r / 1e6, biggest: list.slice(0, 12).map(q => `${q[0]} MB ${q[1]}`) };
    },
  };
  const tex = new Map(), buf = new Map(), rb = new Map(); let fresh = true; const T = WebGL2RenderingContext;
  const wrap = (o, name, before, after) => { const f = o[name]; if (!f) return; o[name] = function (...a) { if (before && before.call(this, a) === false) return; const r = f.apply(this, a); if (after) after.call(this, a, r); return r; }; };
  const count = (mode, n, k) => { M.calls++; M.triangles += mode === 4 ? n / 3 * k : mode === 5 || mode === 6 ? Math.max(0, n - 2) * k : 0; if (fresh) { M.passes++; fresh = false; M.pixels += vp[0] * vp[1]; } }; let vp = [0, 0];
  wrap(P, 'viewport', function (a) { vp = [a[2], a[3]]; });
  wrap(P, 'bindFramebuffer', function () { fresh = true; });
  wrap(P, 'drawElements', function (a) { count(a[0], a[1], 1); }); wrap(P, 'drawArrays', function (a) { count(a[0], a[2], 1); }); wrap(P, 'drawRangeElements', function (a) { count(a[0], a[3], 1); });
  wrap(P, 'drawElementsInstanced', function (a) { count(a[0], a[1], a[4]); }); wrap(P, 'drawArraysInstanced', function (a) { count(a[0], a[2], a[3]); });
  const ext = P.getExtension; P.getExtension = function (n) {
    const e = ext.call(this, n); if (n === 'WEBGL_multi_draw' && e && !e.__m) { e.__m = true; for (const [k, c, i, N] of [['multiDrawElementsWEBGL', 1, 0, 6], ['multiDrawArraysWEBGL', 3, 0, 5], ['multiDrawElementsInstancedWEBGL', 1, 6, 8], ['multiDrawArraysInstancedWEBGL', 3, 5, 7]]) wrap(e, k, a => { const n = a[N]; for (let j = 0; j < n; j++) { count(a[0], a[c][(a[c + 1] || 0) + j], i ? a[i][(a[i + 1] || 0) + j] : 1); if (j) M.calls--; } }); } return e;
  };
  // ---- memory
  const BYTES = { 0x8058: 4, 0x8C43: 4, 0x881A: 8, 0x8814: 16, 0x822F: 4, 0x8230: 8, 0x822D: 2, 0x822E: 4, 0x8229: 1, 0x822B: 2, 0x8C3A: 4, 0x8059: 4, 0x81A5: 2, 0x81A6: 4, 0x8CAC: 4, 0x88F0: 4, 0x8CAD: 8, 0x1908: 4, 0x1907: 3, 0x1903: 1, 0x8227: 2, 0x8051: 3, 0x8C41: 3, 0x8815: 12, 0x881B: 6, 0x906F: 4, 0x8056: 2, 0x8D62: 2 };
  const BIND = { [T.TEXTURE_2D]: T.TEXTURE_BINDING_2D, [T.TEXTURE_2D_ARRAY]: T.TEXTURE_BINDING_2D_ARRAY, [T.TEXTURE_3D]: T.TEXTURE_BINDING_3D, [T.TEXTURE_CUBE_MAP]: T.TEXTURE_BINDING_CUBE_MAP }, face = t => (t >= 0x8515 && t <= 0x851A ? T.TEXTURE_CUBE_MAP : t);
  const note = (gl, target, level, fmt, w, h, d, all) => { const cube = face(target) === T.TEXTURE_CUBE_MAP, t = gl.getParameter(BIND[face(target)]); if (!t || level > 0) return; const one = w * h * d * (BYTES[fmt] || 4), q = tex.get(t); if (cube && !all && q && q.w === w && target !== 0x8515) q.bytes += one; else tex.set(t, { bytes: one * (cube && all ? 6 : 1), w, mips: false, what: `${w}x${h}${d > 1 ? 'x' + d : cube ? ' cube' : ''}` }); };
  wrap(P, 'texStorage2D', null, function (a) { note(this, a[0], 0, a[2], a[3], a[4], 1, true); if (a[1] > 1) mips(this, a[0]); }); wrap(P, 'texStorage3D', null, function (a) { note(this, a[0], 0, a[2], a[3], a[4], a[5]); if (a[1] > 1) mips(this, a[0]); });
  const mips = (gl, target) => { const q = tex.get(gl.getParameter(BIND[face(target)])); if (q) q.mips = true; }, up = P.texImage2D, up3 = P.texImage3D;
  P.texImage2D = function (...a) { const t = performance.now(), r = up.apply(this, a); M.uploads++; M.uploadMs += performance.now() - t; const src = a.length < 9 ? a[5] : null; note(this, a[0], a[1], a[2], src ? src.width || src.videoWidth : a[3], src ? src.height : a[4], 1); return r; };
  P.texImage3D = function (...a) { const t = performance.now(), r = up3.apply(this, a); M.uploads++; M.uploadMs += performance.now() - t; note(this, a[0], a[1], a[2], a[3], a[4], a[5]); return r; };
  for (const n of ['texSubImage2D', 'texSubImage3D']) { const f = P[n]; P[n] = function (...a) { const t = performance.now(), r = f.apply(this, a); M.uploads++; M.uploadMs += performance.now() - t; return r; }; }
  wrap(P, 'generateMipmap', null, function (a) { mips(this, a[0]); }); wrap(P, 'deleteTexture', function (a) { tex.delete(a[0]); });
  const BB = { [T.ARRAY_BUFFER]: T.ARRAY_BUFFER_BINDING, [T.ELEMENT_ARRAY_BUFFER]: T.ELEMENT_ARRAY_BUFFER_BINDING, [T.UNIFORM_BUFFER]: T.UNIFORM_BUFFER_BINDING, [T.PIXEL_PACK_BUFFER]: T.PIXEL_PACK_BUFFER_BINDING };
  wrap(P, 'bufferData', null, function (a) { const b = BB[a[0]] && this.getParameter(BB[a[0]]); if (b) buf.set(b, typeof a[1] === 'number' ? a[1] : a[4] ? a[4] * a[1].BYTES_PER_ELEMENT : a[1]?.byteLength || 0); }); wrap(P, 'deleteBuffer', function (a) { buf.delete(a[0]); });
  wrap(P, 'renderbufferStorage', null, function (a) { rb.set(this.getParameter(T.RENDERBUFFER_BINDING), a[2] * a[3] * (BYTES[a[1]] || 4)); }); wrap(P, 'renderbufferStorageMultisample', null, function (a) { rb.set(this.getParameter(T.RENDERBUFFER_BINDING), Math.max(1, a[1]) * a[3] * a[4] * (BYTES[a[2]] || 4)); }); wrap(P, 'deleteRenderbuffer', function (a) { rb.delete(a[0]); });
  // ---- shaders: making one can freeze the picture for a moment, so there should be none while riding
  const link = P.linkProgram, ask = P.getProgramParameter, info = P.getProgramInfoLog; P.linkProgram = function (p) { M.programs++; M.programLog.push(Math.round(performance.now())); const t = performance.now(); link.call(this, p); M.programMs += performance.now() - t; };
  for (const [n, f] of [['getProgramParameter', ask], ['getProgramInfoLog', info]]) P[n] = function (...a) { const t = performance.now(), r = f.apply(this, a); M.programMs += performance.now() - t; return r; };
}
