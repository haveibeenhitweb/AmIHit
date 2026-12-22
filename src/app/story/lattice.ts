/**
 * One canvas behind the whole site. `scene` blends between arrangements:
 * 0 open field, 1 sorted columns, 2 locked crystal, 3 almost nothing.
 * Its colour and temper follow the answer to "Am I hit?".
 */
export type Mood = 'idle' | 'scan' | 'good' | 'near' | 'hit';
export interface Ripple { u: number; v: number; strength: number }
export interface Lattice {
  set(x: { scene?: number; broken?: number; columns?: number; dim?: number }): void;
  mood(m: Mood): void;
  ripples(r: Ripple[]): void;
  still(on: boolean): void;
  destroy(): void;
}

const VERT = `
attribute vec2 aUv; attribute vec4 aSeed;
uniform float uScene, uTime, uBreak, uCols, uPx, uCalm, uRage, uScan, uShock; uniform vec2 uView; uniform vec3 uRip[5]; uniform vec4 uTouch[4]; uniform vec3 uPtr; uniform mediump float uLine; uniform vec2 uGrid;
varying float vA; varying float vGlow; varying float vTint; varying float vBad;
float ease(float x){ x = clamp(x, 0., 1.); return x*x*(3.-2.*x); }
float rand(vec2 c, float k){ return fract(sin(dot(c, vec2(12.9898,78.233)) + k)*43758.5453) - .5; }
float at(float n){ return ease((uScene - n + 1.) * 1.35 - aSeed.w * .35); }
void main(){
  float asp = uView.x / uView.y; float narrow = 1.-smoothstep(.7,1.2,asp);
  vec2 g = aUv - .5; vec2 flat_ = aUv*vec2(1.9,1.);
  // 0: a wide field seen at a low angle
  float swell = sin(aUv.x*9. + uTime*.4)*.045 + sin(aUv.y*13. - uTime*.33 + aUv.x*4.)*.04 + sin((aUv.x+aUv.y)*23. + uTime*.7)*.012;
  float w = swell * (1. - uCalm*.8);
  float glow = 0.;
  for (int i=0;i<5;i++){ vec3 r = uRip[i]; if (r.z <= 0.) continue;
    float d = distance(flat_, r.xy*vec2(1.9,1.)); float t = mod(uTime*.16 + float(i)*.21, 1.);
    float ring = exp(-pow((d - t*.42)*26., 2.)) * (1.-t) * r.z * (1.-uCalm);
    w += ring*.15; glow += ring*.7; }
  // Clicks throw a ring; the pointer lifts the field under it
  for (int i=0;i<4;i++){ vec4 r = uTouch[i]; float t = uTime - r.z; if (r.w <= 0. || t > 3.) continue;
    float d = distance(flat_, r.xy*vec2(1.9,1.)); float ring = exp(-pow((d - t*.45)*20., 2.)) * (1.-t/3.) * r.w; w += ring*.26; glow += ring*1.5; }
  float pd = distance(flat_, uPtr.xy*vec2(1.9,1.)); float lift = exp(-pd*pd*60.)*uPtr.z; w += lift*.2; glow += lift*1.1;
  // Hit: the ground tears upward
  float spike = pow(abs(rand(floor(aUv*uGrid), 2.)*2.), 7.) * (.55 + .45*sin(uTime*(3.+aSeed.y*5.) + aSeed.x*30.));
  float quake = sin(aUv.x*41. + uTime*5.)*sin(aUv.y*37. - uTime*4.2)*.035;
  // On wide screens it erupts beside the words, not behind them.
  spike *= mix(mix(.12, 1.5, smoothstep(.42,.72,aUv.x)), .8, narrow);
  w += uRage*(spike*.62 + quake); glow += uRage*(spike*2.2 + .12);
  // The scan: a bright crest crossing from front to back
  float sd = aUv.y - uScan; float crest = exp(-sd*sd*900.)*step(-.05,uScan)*step(uScan,1.05); w += crest*.13; glow += crest*2.4;
  // The answer lands: one ring from the front
  float sh = distance(flat_, vec2(.95, 0.)); float wave = exp(-pow((sh - uShock*.85)*9., 2.))*max(0., 1.-uShock*.55)*step(0.,uShock); w += wave*.2; glow += wave*1.6;
  float depth = 1.05 + aUv.y*4.4;
  vec3 p0 = vec3(g.x*9.2/depth*1.25, (-.62 + w*1.5)/depth*1.75 - mix(.26, .22, narrow), 1./depth);
  // 1: columns
  float c = floor(aSeed.x*uCols); float cw = 2.*asp/uCols;
  vec3 p1 = vec3(-asp + cw*(c+.5) + (aSeed.y-.5)*cw*.62, (fract(aSeed.z + uTime*.012*(1.+aSeed.w))-.5)*2.2, .5);
  // 2: a sheared crystal. One bad byte breaks it into shards that no longer line up.
  float sx = max(3.4, asp*2.5);
  vec2 k = vec2(g.x*sx + g.y*.95, g.y*2.5);
  vec2 cell = floor(aUv*uGrid/7.); vec2 mid = (cell*7. + 3.)/uGrid - .5; mid = vec2(mid.x*sx + mid.y*.95, mid.y*2.5);
  float turn = rand(cell, 3.)*2.2*uBreak + sin(uTime*.5 + rand(cell, 5.)*6.)*.05*uBreak;
  vec2 q = k - mid; q = vec2(q.x*cos(turn) - q.y*sin(turn), q.x*sin(turn) + q.y*cos(turn))*(1.-.22*uBreak);
  vec3 p2 = vec3(mid + q + vec2(rand(cell, 1.), rand(cell, 2.))*.42*uBreak, .5);
  // 3: nearly empty
  vec3 p3 = vec3(g.x*2.6*asp, -.98 + sin(aUv.x*20.+uTime*.3)*.004, .5);
  float t1=at(1.), t2=at(2.), t3=at(3.);
  vec3 p = mix(mix(mix(p0,p1,t1),p2,t2),p3,t3);
  gl_Position = vec4(p.x/asp, p.y, 0., 1.);
  float o = mix(smoothstep(.17,.45,p.z)*.6 + .1, .5, t1); o = mix(o, .75, t2); o = mix(o, step(aUv.y,.02)*.4, t3);
  float crystal = t2*(1.-t3); float field = 1.-smoothstep(0.,.35,uScene);
  float side = mix(mix(mix(.3, 1., smoothstep(-.5,.25,p.x/asp)), 1., max(narrow, 1.-field)), mix(mix(.2, 1., smoothstep(-.15,.55,p.x/asp)), .4, narrow), crystal);
  vGlow = glow*field*(1.-t1)*side; vTint = max(field, 1.-t3); vBad = uBreak*crystal;
  vA = mix(o, o*(field*.34 + crystal*.42), uLine)*side;
  gl_PointSize = uPx * (mix(1.2+p.z*3.4, 2.4, t1) + min(vGlow,2.)*2.6 + crystal*.8);
}`;
const FRAG = `
precision mediump float; varying float vA; varying float vGlow; varying float vTint; varying float vBad;
uniform vec3 uBase, uMood, uBadC; uniform float uLine, uTintAmt, uDim;
void main(){
  float d = length(gl_PointCoord-.5)*2.; float s = mix(1.-smoothstep(.35,1.,d), 1., uLine);
  vec3 c = mix(mix(uBase, uMood, uTintAmt*vTint), uBadC, vBad);
  c = mix(c, vec3(1.), clamp(vGlow-1.1,0.,.6));
  float a = clamp(vA + vGlow*.42, 0., 1.)*s*uDim; gl_FragColor = vec4(c*a, a*.6);
}`;

const COLOUR: Record<Mood, [number, number, number]> = { idle: [0.72, 0.86, 0.92], scan: [0.9, 0.97, 1], good: [0.2, 0.96, 0.62], near: [1, 0.67, 0.1], hit: [1, 0.13, 0.2] };
/** Repeatable random numbers, so the picture is the same on every visit. */
const random = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export function createLattice(canvas: HTMLCanvasElement): Lattice | null {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true, powerPreference: 'low-power' });
  if (!gl) return null;
  const small = innerWidth < 720;
  const NX = small ? 70 : 140;
  const NY = small ? 42 : 63;
  const N = NX * NY;
  const shader = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader'); return s; };
  const prog = gl.createProgram()!;
  try {
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, `precision highp float;${VERT}`));
    gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? 'link');
  } catch (e) { console.warn('Lattice disabled', e); return null; }
  gl.useProgram(prog);

  const rnd = random(7);
  const uv = new Float32Array(N * 2);
  const seed = new Float32Array(N * 4);
  const lines: number[] = [];
  const seams: number[] = [];
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    const n = j * NX + i;
    uv.set([i / (NX - 1), j / (NY - 1)], n * 2);
    seed.set([rnd(), rnd(), rnd(), rnd()], n * 4);
    const cut = (x: number, max: number) => Math.floor(((x / (max - 1)) * max) / 7 + 1e-6);
    if (i + 1 < NX) (cut(i, NX) === cut(i + 1, NX) ? lines : seams).push(n, n + 1);
    if (j + 1 < NY) (cut(j, NY) === cut(j + 1, NY) ? lines : seams).push(n, n + NX);
  }
  // Lines that cross a shard edge go last, so they can be left out once the crystal breaks.
  const inside = lines.length;
  lines.push(...seams);
  const attr = (name: string, data: Float32Array, size: number) => { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); const l = gl.getAttribLocation(prog, name); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, 0, 0); };
  attr('aUv', uv, 2);
  attr('aSeed', seed, 4);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(lines), gl.STATIC_DRAW);
  const names = ['uScene', 'uTime', 'uBreak', 'uCols', 'uPx', 'uCalm', 'uRage', 'uScan', 'uShock', 'uView', 'uRip', 'uTouch', 'uPtr', 'uLine', 'uGrid', 'uBase', 'uMood', 'uBadC', 'uTintAmt', 'uDim'] as const;
  const U = Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(prog, n)])) as Record<(typeof names)[number], WebGLUniformLocation | null>;
  gl.uniform2f(U.uGrid, NX, NY);
  gl.uniform3f(U.uBase, 0.42, 0.55, 0.6);
  gl.uniform3f(U.uBadC, 1, 0.13, 0.2);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  const now = { scene: 0, broken: 0, dim: 1, calm: 0, rage: 0, tint: 0.35 };
  const want = { ...now };
  const tone = [...COLOUR.idle];
  let toneTo = COLOUR.idle;
  let columns = 4;
  let scan = -1;
  let scanning = false;
  let shock = 9;
  const rip = new Float32Array(15);
  const touch = new Float32Array(16);
  let touchAt = 0;
  const ptr = [0.5, 0.2, 0];
  let ptrTo = 0;
  let raf = 0; let visible = true; let frozen = false; let last = 0; let time = 12;

  const size = () => {
    const dpr = Math.min(devicePixelRatio || 1, small ? 2 : 1.75);
    canvas.width = Math.round(canvas.clientWidth * dpr); canvas.height = Math.round(canvas.clientHeight * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height); gl.uniform2f(U.uView, canvas.width, canvas.height); gl.uniform1f(U.uPx, dpr);
  };
  const draw = () => {
    gl.uniform1f(U.uScene, now.scene); gl.uniform1f(U.uTime, time); gl.uniform1f(U.uBreak, now.broken); gl.uniform1f(U.uCols, columns); gl.uniform1f(U.uCalm, now.calm); gl.uniform1f(U.uRage, now.rage);
    gl.uniform1f(U.uScan, scan); gl.uniform1f(U.uShock, shock); gl.uniform3fv(U.uRip, rip); gl.uniform4fv(U.uTouch, touch); gl.uniform3f(U.uPtr, ptr[0]!, ptr[1]!, ptr[2]!);
    gl.uniform3f(U.uMood, tone[0]!, tone[1]!, tone[2]!); gl.uniform1f(U.uTintAmt, now.tint); gl.uniform1f(U.uDim, now.dim);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (now.scene < 1 || now.scene > 1.5) { gl.uniform1f(U.uLine, 1); gl.drawElements(gl.LINES, now.scene > 1.5 && now.broken > 0.04 ? inside : lines.length, gl.UNSIGNED_SHORT, 0); }
    gl.uniform1f(U.uLine, 0); gl.drawArrays(gl.POINTS, 0, N);
  };
  const frame = (t: number) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000 || 0.016); last = t; time += dt;
    const k = 1 - Math.exp(-dt * 6);
    for (const key of ['scene', 'broken', 'dim', 'calm', 'rage', 'tint'] as const) now[key] += (want[key] - now[key]) * k;
    for (let i = 0; i < 3; i++) tone[i]! += (toneTo[i]! - tone[i]!) * k;
    ptr[2]! += (ptrTo - ptr[2]!) * (1 - Math.exp(-dt * 4));
    if (scanning) scan = scan > 1.05 ? -0.05 : scan + dt * 1.15; else if (scan >= 0) { scan += dt * 1.6; if (scan > 1.1) scan = -1; }
    shock += dt;
    draw();
    if (visible && !document.hidden && !frozen) raf = requestAnimationFrame(frame);
  };
  const wake = () => {
    if (frozen) { Object.assign(now, want); for (let i = 0; i < 3; i++) tone[i] = toneTo[i]!; scan = -1; shock = 9; draw(); } else if (!raf && visible && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); }
  };

  /** Where a point on the screen meets the field, or null above the horizon. */
  const ground = (x: number, y: number): [number, number] | null => {
    const box = canvas.getBoundingClientRect();
    const asp = box.width / box.height;
    const ny = 1 - (2 * (y - box.top)) / box.height;
    const inv = -(ny + (asp < 0.95 ? 0.22 : 0.26)) / (0.62 * 1.75);
    if (inv < 0.17) return null;
    const depth = 1 / inv;
    const nx = (2 * (x - box.left)) / box.width - 1;
    return [(nx * asp * depth) / 11.5 + 0.5, Math.max(0, (depth - 1.05) / 4.4)];
  };
  const move = (e: PointerEvent) => { const g = ground(e.clientX, e.clientY); if (g && e.pointerType === 'mouse') { ptr[0] = g[0]; ptr[1] = g[1]; ptrTo = 1; } else ptrTo = 0; };
  const press = (e: PointerEvent) => { const g = ground(e.clientX, e.clientY); if (g) { touch.set([g[0], g[1], time, 1], touchAt * 4); touchAt = (touchAt + 1) % 4; } };
  const leave = () => { ptrTo = 0; };
  addEventListener('pointermove', move, { passive: true });
  addEventListener('pointerdown', press, { passive: true });
  document.addEventListener('pointerleave', leave);

  const io = new IntersectionObserver(([e]) => { visible = !!e?.isIntersecting; wake(); });
  io.observe(canvas);
  const ro = new ResizeObserver(() => { size(); draw(); });
  ro.observe(canvas);
  document.addEventListener('visibilitychange', wake);
  size(); wake();

  return {
    set({ columns: c, ...x }) { Object.assign(want, x); if (c) columns = c; if (frozen) wake(); },
    mood(m) {
      toneTo = COLOUR[m];
      want.tint = m === 'idle' ? 0.35 : m === 'scan' ? 0.5 : 0.92;
      want.calm = m === 'good' ? 1 : m === 'scan' ? 0.7 : 0;
      want.rage = m === 'hit' ? 1 : m === 'near' ? 0.12 : 0;
      if (m === 'scan') { scanning = true; scan = 0; } else { scanning = false; if (m !== 'idle') shock = 0; }
      if (frozen) wake();
    },
    ripples(r) { rip.fill(0); r.slice(0, 5).forEach((x, i) => rip.set([x.u, x.v, x.strength], i * 3)); if (frozen) wake(); },
    still(on) { frozen = on; wake(); },
    destroy() { cancelAnimationFrame(raf); visible = false; io.disconnect(); ro.disconnect(); removeEventListener('pointermove', move); removeEventListener('pointerdown', press); document.removeEventListener('pointerleave', leave); document.removeEventListener('visibilitychange', wake); gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
}
