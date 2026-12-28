/**
 * The 3D stage: the MNI-152 brain and the relief of Nepal, drawn from the same 25,180 points.
 * Plain WebGL2, no libraries. Loads one 236 KB file (assets/stage.bin, built by scripts/build_stage.py).
 *
 * Under blue light a glioblastoma in the right frontal lobe fluoresces, as it does with 5-ALA in theatre.
 * Under white light the same points are there and are much harder to pick out.
 */

const LESION = [40 / 92, 10 / 92, -(40 + 18) / 92]; // MNI [40, 40, 14] in stage units
const RING_Y = -0.5;
const RING_R = 1.24;

const VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aB;   // brain position, MNI axes
layout(location=1) in vec3 aBN;  // brain normal
layout(location=2) in float aFold;
layout(location=3) in vec3 aT;   // relief position: east, south, height
layout(location=4) in vec2 aG;   // relief slope: east, south
uniform mat4 uProj; uniform mat3 uRot; uniform vec3 uOffset;
uniform float uMorph, uTime, uSize, uKind; // uKind 0 surface, 1 tumour, 2 frame
uniform vec3 uLesion;
out float vShade; out float vFront; out float vTumour; out float vHeight; out float vMid;
float hash(float n){ return fract(sin(n*12.9898)*43758.5453); }
void main(){
  float id=float(gl_VertexID), h=hash(id);
  vec3 b=vec3(aB.x,aB.z,-aB.y), bn=vec3(aBN.x,aBN.z,-aBN.y);
  vec3 t=vec3(aT.x,aT.z*0.5-0.16,aT.y);
  float k=uKind>0.5?0.0:smoothstep(0.0,1.0,clamp(uMorph*1.7-(0.5+b.z*0.35)*0.7+(h-0.5)*0.12,0.0,1.0));
  float mid=k*(1.0-k)*4.0;
  vec3 p=mix(b,t,k);
  p+=bn*mid*(0.10+0.28*h);
  if(uKind>0.5&&uKind<1.5) p=uLesion+(p-uLesion)*(1.0+0.02*sin(uTime*1.3+h*6.28));
  vec3 q=uRot*p; vec3 n=normalize(uRot*bn);
  vec3 tn=normalize(uRot*normalize(vec3(-aG.x*1.6,1.0,-aG.y*1.6)));
  vec3 L=normalize(vec3(-0.55,0.62,0.56));
  float bf=smoothstep(-0.05,0.55,n.z);
  float bs=(0.30+0.70*aFold)*(0.45+0.55*max(dot(n,L),0.0));
  float tf=smoothstep(-0.12,0.35,tn.z);
  float ts=clamp(0.20+0.55*max(dot(tn,L),0.0)+0.55*aT.z,0.0,1.0);
  vFront=mix(bf,tf,k); vShade=mix(bs,ts,k); vHeight=aT.z*k; vMid=mid;
  float d=distance(b,uLesion);
  vTumour=(1.0-smoothstep(0.15,0.42,d+(h-0.5)*0.12))*(1.0-k);
  if(uKind>0.5){ vFront=1.0; vShade=1.0; vTumour=1.0; }
  if(uKind>1.5){ vFront=mix(0.35,1.0,smoothstep(-1.1,1.1,q.z)); vTumour=0.0; }
  vec4 c=uProj*vec4(q+uOffset,1.0);
  gl_Position=c; gl_PointSize=max(1.0,uSize*(uKind>0.5?1.25:1.0)*(0.85+0.3*h)/c.w);
}`;

const FS = `#version 300 es
precision highp float;
in float vShade; in float vFront; in float vTumour; in float vHeight; in float vMid;
uniform float uLight, uAlpha, uKind, uMorph; uniform bool uPoint;
uniform vec3 uLow, uHigh, uGlow, uInk;
out vec4 o;
void main(){
  float m=1.0;
  if(uPoint){ vec2 c=gl_PointCoord*2.0-1.0; m=1.0-smoothstep(0.55,1.0,dot(c,c)); }
  if(uKind>1.5){ o=vec4(uInk,1.0)*uAlpha*vFront*m; return; }
  vec3 blue=mix(uLow,uHigh,vShade);
  vec3 col=mix(uInk,blue,uLight);
  float a=mix(vFront*(1.05-0.72*vShade), vFront*(0.22+0.85*vShade), uLight);
  a=max(a,vMid*0.4);
  if(uKind>0.5){ a=mix(0.13,0.62,uLight)*(1.0-smoothstep(0.0,0.35,uMorph)); col=mix(uInk,uGlow,uLight); }
  else { float t=vTumour*uLight; col=mix(col,mix(uGlow,vec3(1.0,0.86,0.90),vShade*0.35),t); a=mix(a,min(1.0,a*1.5+0.10*vFront),t); }
  a*=uAlpha*m; o=vec4(col*a,a);
}`;

const GLOW_VS = `#version 300 es
layout(location=0) in vec2 aQ; uniform mat4 uProj; uniform vec3 uC; uniform float uR; out vec2 v;
void main(){ v=aQ; gl_Position=uProj*vec4(uC+vec3(aQ*uR,0.0),1.0); }`;
const GLOW_FS = `#version 300 es
precision highp float; in vec2 v; uniform vec3 uGlow; uniform float uA; out vec4 o;
void main(){ float d=length(v); float a=pow(max(0.0,1.0-d),2.2)*uA; o=vec4(uGlow*a,a*0.15); }`;

function compile(gl, vs, fs) {
  const program = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  const uniforms = {};
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < count; i += 1) {
    const { name } = gl.getActiveUniform(program, i);
    uniforms[name] = gl.getUniformLocation(program, name);
  }
  return { program, u: uniforms };
}

async function loadPoints(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`stage data: ${response.status}`);
  let bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset);
  const n = view.getUint32(4, true);
  const scale = view.getUint32(8, true);
  let at = 12;
  const wide = () => {
    const out = new Float32Array(n);
    let sum = 0;
    for (let i = 0; i < n; i += 1) {
      sum = ((sum + (bytes[at + i] | (bytes[at + n + i] << 8))) << 16) >> 16; // 16-bit deltas wrap
      out[i] = sum / scale;
    }
    at += 2 * n;
    return out;
  };
  const narrow = (div) => {
    const out = new Float32Array(n);
    for (let i = 0; i < n; i += 1) out[i] = ((bytes[at + i] << 24) >> 24) / div;
    at += n;
    return out;
  };
  const [bx, by, bz, tx, tz, th] = [wide(), wide(), wide(), wide(), wide(), wide()];
  const [nx, ny, nz] = [narrow(127), narrow(127), narrow(127)];
  const fold = new Float32Array(n);
  for (let i = 0; i < n; i += 1) fold[i] = bytes[at + i] / 255;
  at += n;
  const [gx, gy] = [narrow(127), narrow(127)];

  // Pair each brain point with a relief point so the front of the brain flows east and the crown flows north.
  const rank = (primary, secondary) => {
    const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => primary[a] - primary[b]);
    const strip = Math.ceil(n / 150);
    const out = [];
    for (let s = 0; s < n; s += strip) out.push(...order.slice(s, s + strip).sort((a, b) => secondary[a] - secondary[b]));
    return out;
  };
  const up = Float32Array.from(bz, (v) => -v);
  const brainOrder = rank(by, up);
  const reliefOrder = rank(tx, tz);
  const partner = new Uint16Array(n); // brain index -> relief index
  const inverse = new Uint16Array(n);
  for (let i = 0; i < n; i += 1) {
    partner[brainOrder[i]] = reliefOrder[i];
    inverse[reliefOrder[i]] = brainOrder[i];
  }

  const data = new Float32Array(n * 12);
  const brainLines = [];
  const reliefLines = [];
  for (let i = 0; i < n; i += 1) {
    const r = partner[i];
    data.set([bx[i], by[i], bz[i], nx[i], ny[i], nz[i], fold[i], tx[r], tz[r], th[r], gx[r], gy[r]], i * 12);
    if (i + 1 < n && Math.hypot(bx[i] - bx[i + 1], by[i] - by[i + 1], bz[i] - bz[i + 1]) < 0.045) brainLines.push(i, i + 1);
    if (i + 1 < n && Math.abs(tz[i] - tz[i + 1]) < 1e-3 && Math.abs(tx[i] - tx[i + 1]) < 0.02) reliefLines.push(inverse[i], inverse[i + 1]);
  }
  /** Highest ground close to a place, so its marker rests on the relief. */
  const groundAt = (x, z) => {
    let top = 0;
    for (let i = 0; i < n; i += 1) if (Math.abs(tx[i] - x) < 0.018 && Math.abs(tz[i] - z) < 0.018 && th[i] > top) top = th[i];
    return top;
  };
  return { n, data, groundAt, brainLines: new Uint16Array(brainLines), reliefLines: new Uint16Array(reliefLines) };
}

/** Points filling an irregular shell with a hollow, necrotic core. Positions are stored on MNI axes. */
function tumourPoints(count) {
  const data = new Float32Array(count * 12);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < count; i += 1) {
    const u = rnd() * 2 - 1;
    const a = rnd() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    const d = [s * Math.cos(a), u, s * Math.sin(a)];
    const lump = 1 + 0.2 * Math.sin(d[0] * 4 + 1) * Math.cos(d[1] * 5) + 0.12 * Math.sin(d[2] * 7);
    const r = (0.085 + 0.085 * Math.pow(rnd(), 0.7)) * lump;
    const x = LESION[0] + d[0] * r;
    const y = LESION[1] + d[1] * r;
    const z = LESION[2] + d[2] * r;
    data.set([x, -z, y, 0, 0, 1, 1, 0, 0, 0, 0, 0], i * 12);
  }
  return data;
}

/** The frame: a graduated ring round the head and a probe aimed at the tumour. */
function frameLines() {
  const out = [];
  const add = (x, y, z) => out.push(x, -z, y, 0, 0, 1, 1, 0, 0, 0, 0, 0);
  const steps = 180;
  for (let i = 0; i < steps; i += 1) {
    const a = (i / steps) * Math.PI * 2;
    const b = ((i + 1) / steps) * Math.PI * 2;
    add(Math.sin(a) * RING_R, RING_Y, Math.cos(a) * RING_R);
    add(Math.sin(b) * RING_R, RING_Y, Math.cos(b) * RING_R);
    const len = i % 15 === 0 ? 0.075 : i % 5 === 0 ? 0.045 : 0.022;
    add(Math.sin(a) * RING_R, RING_Y, Math.cos(a) * RING_R);
    add(Math.sin(a) * (RING_R + len), RING_Y, Math.cos(a) * (RING_R + len));
  }
  const dir = [0.5, 0.74, -0.45];
  const l = Math.hypot(...dir);
  add(...LESION);
  add(...LESION.map((v, i) => v + (dir[i] / l) * 0.95));
  return new Float32Array(out);
}

const lerp = (a, b, t) => a + (b - a) * t;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

function hexToRgb(value) {
  const hex = value.trim().replace('#', '');
  return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
}

/**
 * @param {object} options
 * @param {HTMLCanvasElement} options.canvas
 * @param {Array} options.landmarks  { el, world: 'brain'|'nepal', mni?, geo?, ringAngle? }
 * @param {() => boolean} options.reducedMotion
 */
export async function createStage({ canvas, landmarks, reducedMotion, onReady }) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true });
  if (!gl || typeof DecompressionStream === 'undefined') return null;
  const points = await loadPoints(canvas.dataset.src);

  const main = compile(gl, VS, FS);
  const glow = compile(gl, GLOW_VS, GLOW_FS);

  const makeArray = (data) => {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    [[0, 3, 0], [1, 3, 12], [2, 1, 24], [3, 3, 28], [4, 2, 40]].forEach(([loc, size, off]) => {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 48, off);
    });
    return vao;
  };
  const surface = makeArray(points.data);
  const tumourData = tumourPoints(1500);
  const tumour = makeArray(tumourData);
  const frameData = frameLines();
  const frame = makeArray(frameData);
  const indexBuffer = (data) => {
    const buffer = gl.createBuffer();
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return buffer;
  };
  const brainIndex = indexBuffer(points.brainLines);
  const reliefIndex = indexBuffer(points.reliefLines);
  const quad = gl.createVertexArray();
  gl.bindVertexArray(quad);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  const HOME = { brain: { yaw: -2.2, pitch: 0.2 }, nepal: { yaw: 0.0, pitch: 0.62 } };
  const s = {
    world: 'brain', morph: 0, light: 1, lightTarget: 1,
    yaw: HOME.brain.yaw - 0.7, pitch: HOME.brain.pitch, aim: { ...HOME.brain },
    spin: true, playing: true, dragging: false, visible: true, active: null, intro: reducedMotion() ? 1 : 0,
    w: 0, h: 0, dpr: 1, cx: 0, cy: 0, scale: 1, colors: null, frameId: 0, last: 0, labelsAt: 0
  };

  const readColors = () => {
    const css = getComputedStyle(document.documentElement);
    const get = (name) => hexToRgb(css.getPropertyValue(name));
    s.colors = { low: get('--stage-low'), high: get('--stage-high'), glow: get('--stage-glow'), ink: get('--stage-ink') };
  };

  function resize() {
    const rect = canvas.getBoundingClientRect();
    s.w = rect.width;
    s.h = rect.height;
    s.dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(s.w * s.dpr);
    canvas.height = Math.round(s.h * s.dpr);
    const css = getComputedStyle(canvas);
    s.cx = parseFloat(css.getPropertyValue('--stage-x')) || 0.5;
    s.cy = parseFloat(css.getPropertyValue('--stage-y')) || 0.5;
    s.scale = parseFloat(css.getPropertyValue('--stage-zoom')) || 1;
  }

  const DIST = 6;
  const project = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  function matrices() {
    const aspect = s.w / s.h;
    const f = 3.55 * s.scale * (1 - 0.13 * s.morph) * Math.min(1, aspect);
    project.fill(0);
    project[0] = f / aspect;
    project[5] = f;
    project[8] = -(s.cx * 2 - 1);
    project[9] = s.cy * 2 - 1;
    project[10] = -1.2;
    project[11] = -1;
    project[14] = -4;
    const [cy, sy, cp, sp] = [Math.cos(s.yaw), Math.sin(s.yaw), Math.cos(s.pitch), Math.sin(s.pitch)];
    // rotate about the vertical axis, then tilt towards the viewer (column-major)
    return [cy, sp * sy, -cp * sy, 0, cp, sp, sy, -sp * cy, cp * cy];
  }
  const turn = (r, p) => [
    r[0] * p[0] + r[3] * p[1] + r[6] * p[2],
    r[1] * p[0] + r[4] * p[1] + r[7] * p[2],
    r[2] * p[0] + r[5] * p[1] + r[8] * p[2]
  ];
  const toScreen = (q) => {
    const z = q[2] - DIST;
    const x = project[0] * q[0] + project[8] * z;
    const y = project[5] * q[1] + project[9] * z;
    return [(x / -z / 2 + 0.5) * s.w, (0.5 - y / -z / 2) * s.h];
  };

  for (const mark of landmarks) {
    if (mark.world === 'nepal') mark.p = [mark.geo[0], points.groundAt(...mark.geo) * 0.5 - 0.15, mark.geo[1]];
    else if (mark.mni) mark.p = [mark.mni[0] / 92, (mark.mni[2] - 4) / 92, -(mark.mni[1] + 18) / 92];
    else mark.p = [Math.sin(mark.ringAngle) * RING_R, RING_Y, Math.cos(mark.ringAngle) * RING_R];
  }

  function placeLandmarks(rot, now) {
    const shown = [];
    for (const mark of landmarks) {
      const here = mark.world === s.world && Math.abs(s.morph - (s.world === 'nepal' ? 1 : 0)) < 0.12;
      const q = turn(rot, mark.p);
      const [x, y] = toScreen(q);
      const front = mark.world === 'nepal' ? 1 : Math.min(1, Math.max(0, (q[2] + 0.35) / 0.6));
      const inside = x > 6 && x < s.w - 6 && y > 6 && y < s.h - 6;
      mark.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      mark.el.style.setProperty('--front', here && inside ? (0.28 + 0.72 * front).toFixed(2) : '0');
      mark.el.classList.toggle('is-off', !here || !inside);
      if (here && inside && front > 0.75) shown.push({ mark, x, y, z: q[2] + (mark.el === s.active ? 10 : 0) });
      else mark.el.classList.remove('has-label');
    }
    if (now - s.labelsAt < 260) return;
    s.labelsAt = now;
    shown.sort((a, b) => b.z - a.z);
    const taken = shown.map(({ x, y, mark }) => ({ mark, box: [x - 8, y - 8, x + 8, y + 8] }));
    const left = s.cx > 0.55 ? s.w * 0.4 : 0;
    for (const { mark, x, y } of shown) {
      const width = mark.labelWidth || (mark.labelWidth = mark.el.lastElementChild.offsetWidth || 90);
      const sides = { right: [x + 9, y - 13, x + width + 16, y + 13], left: [x - width - 16, y - 13, x - 9, y + 13] };
      const fits = (box) => box[0] > left && box[2] < s.w - 4 &&
        !taken.some((t) => t.mark !== mark && box[0] < t.box[2] && box[2] > t.box[0] && box[1] < t.box[3] && box[3] > t.box[1]);
      const order = mark.side === 'left' ? ['left', 'right'] : ['right', 'left'];
      let side = order.find((name) => fits(sides[name]));
      if (!side && mark.el === s.active) side = sides.right[2] < s.w - 4 ? 'right' : 'left';
      mark.el.classList.toggle('has-label', Boolean(side));
      if (!side) continue;
      mark.side = side;
      mark.el.classList.toggle('is-flipped', side === 'left');
      taken.push({ mark, box: sides[side] });
    }
  }

  function draw(now) {
    const rot = matrices();
    const { colors } = s;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const away = Math.min(1, s.morph * 3);
    const near = 0.42 + 0.58 * Math.min(1, Math.max(0, (turn(rot, LESION)[2] + 0.35) / 0.6)); // dimmer when seen through the brain

    if (s.light > 0.01 && away < 1) {
      const q = turn(rot, LESION);
      gl.useProgram(glow.program);
      gl.bindVertexArray(quad);
      gl.uniformMatrix4fv(glow.u.uProj, false, project);
      gl.uniform3f(glow.u.uC, q[0], q[1], q[2] - DIST);
      gl.uniform1f(glow.u.uR, 0.78);
      gl.uniform1f(glow.u.uA, 0.62 * near * s.light * (1 - away) * s.intro);
      gl.uniform3fv(glow.u.uGlow, colors.glow);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    gl.useProgram(main.program);
    const { u } = main;
    gl.uniformMatrix4fv(u.uProj, false, project);
    gl.uniformMatrix3fv(u.uRot, false, rot);
    gl.uniform3f(u.uOffset, 0, 0, -DIST);
    gl.uniform1f(u.uMorph, s.morph);
    gl.uniform1f(u.uTime, reducedMotion() ? 0 : now / 1000);
    gl.uniform1f(u.uLight, s.light);
    gl.uniform3fv(u.uLesion, LESION);
    gl.uniform3fv(u.uLow, colors.low);
    gl.uniform3fv(u.uHigh, colors.high);
    gl.uniform3fv(u.uGlow, colors.glow);
    gl.uniform3fv(u.uInk, colors.ink);
    gl.uniform1f(u.uSize, Math.min(s.w, s.h) * s.dpr * 0.0165 * s.scale);

    if (away < 1) {
      gl.bindVertexArray(frame);
      gl.uniform1f(u.uKind, 2);
      gl.uniform1i(u.uPoint, 0);
      gl.uniform1f(u.uAlpha, 0.55 * (1 - away) * s.intro);
      gl.drawArrays(gl.LINES, 0, frameData.length / 12);
      gl.bindVertexArray(tumour);
      gl.uniform1f(u.uKind, 1);
      gl.uniform1i(u.uPoint, 1);
      gl.uniform1f(u.uAlpha, near * s.intro);
      gl.drawArrays(gl.POINTS, 0, tumourData.length / 12);
    }

    gl.bindVertexArray(surface);
    gl.uniform1f(u.uKind, 0);
    gl.uniform1i(u.uPoint, 0);
    const lines = [[brainIndex, points.brainLines, 1 - Math.min(1, s.morph * 6)], [reliefIndex, points.reliefLines, Math.max(0, s.morph * 6 - 5)]];
    for (const [buffer, list, strength] of lines) {
      if (strength <= 0) continue;
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffer);
      gl.uniform1f(u.uAlpha, 0.8 * strength * s.intro);
      gl.drawElements(gl.LINES, list.length, gl.UNSIGNED_SHORT, 0);
    }
    gl.uniform1i(u.uPoint, 1);
    gl.uniform1f(u.uAlpha, 0.85 * s.intro);
    gl.drawArrays(gl.POINTS, 0, points.n);
    placeLandmarks(rot, now);
  }

  function step(now) {
    s.frameId = 0;
    const dt = Math.min(0.05, (now - s.last) / 1000 || 0.016);
    s.last = now;
    const still = reducedMotion();
    const target = s.world === 'nepal' ? 1 : 0;
    if (still) {
      s.morph = target;
      s.light = s.lightTarget;
      s.yaw = s.aim.yaw;
      s.pitch = s.aim.pitch;
      s.intro = 1;
    } else {
      s.intro = Math.min(1, s.intro + dt * 1.1);
      const dm = target - s.morph;
      s.morph += Math.sign(dm) * Math.min(Math.abs(dm), dt * 0.62);
      const dl = s.lightTarget - s.light;
      s.light += Math.sign(dl) * Math.min(Math.abs(dl), dt * 1.7);
      if (s.spin && s.playing && !s.dragging) {
        if (s.world === 'brain') s.aim.yaw += dt * 0.09;
        else s.aim.yaw = HOME.nepal.yaw + Math.sin(now / 5200) * 0.16;
      }
      const ease = 1 - Math.exp(-dt * (s.dragging ? 18 : 3.4));
      s.yaw += wrap(s.aim.yaw - s.yaw) * ease;
      s.pitch = lerp(s.pitch, s.aim.pitch, ease);
    }
    draw(now);
    const busy = s.intro < 1 || s.morph !== target || s.light !== s.lightTarget || s.dragging ||
      Math.abs(wrap(s.aim.yaw - s.yaw)) > 0.001 || Math.abs(s.aim.pitch - s.pitch) > 0.001 || (s.spin && s.playing);
    if (!still && busy) wake();
    else if (now - s.labelsAt < 400 && !still) window.setTimeout(() => { s.labelsAt = 0; draw(performance.now()); }, 300);
  }
  function wake() {
    if (!s.frameId && s.visible && !document.hidden) s.frameId = requestAnimationFrame(step);
  }

  // Drag to turn
  let grab = null;
  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    grab = { x: event.clientX, y: event.clientY, yaw: s.aim.yaw, pitch: s.aim.pitch };
    s.dragging = true;
    canvas.setPointerCapture(event.pointerId);
    wake();
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!grab) return;
    const limit = s.world === 'nepal' ? [0.18, 1.35] : [-0.5, 1.2];
    s.aim.yaw = grab.yaw + (event.clientX - grab.x) * 0.0075;
    s.aim.pitch = Math.max(limit[0], Math.min(limit[1], grab.pitch + (event.clientY - grab.y) * 0.005));
    s.spin = false;
    wake();
  });
  const release = () => { grab = null; s.dragging = false; };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  new ResizeObserver(() => { resize(); s.labelsAt = 0; draw(performance.now()); wake(); }).observe(canvas);
  new IntersectionObserver(([entry]) => { s.visible = entry.isIntersecting; wake(); }, { threshold: 0.02 }).observe(canvas);
  document.addEventListener('visibilitychange', wake);
  canvas.addEventListener('webglcontextlost', (event) => { event.preventDefault(); s.visible = false; });

  readColors();
  resize();
  onReady?.();
  wake();

  return {
    setLight(isBlue) {
      s.lightTarget = isBlue ? 1 : 0;
      readColors();
      wake();
    },
    setWorld(world) {
      if (s.world === world) return;
      s.world = world;
      s.aim = { ...HOME[world] };
      s.spin = true;
      s.labelsAt = 0;
      wake();
    },
    setPlaying(playing) {
      s.playing = playing;
      if (playing) s.spin = true;
      wake();
    },
    /** Turn the model so that a landmark faces the viewer. */
    face(el) {
      const mark = landmarks.find((m) => m.el === el);
      s.active = el;
      s.labelsAt = 0;
      if (mark) {
        s.spin = false;
        if (mark.world === 'brain') {
          const angle = Math.atan2(mark.p[0], mark.p[2]);
          s.aim.yaw = s.yaw + wrap(-angle - 0.25 - s.yaw);
          s.aim.pitch = mark.p[1] > 0.45 ? 0.55 : mark.p[1] < -0.35 && mark.mni ? -0.12 : 0.2;
        } else {
          s.aim = { yaw: -mark.p[0] * 0.18, pitch: 0.62 };
        }
      }
      wake();
    },
    release() {
      s.active = null;
      s.labelsAt = 0;
      wake();
    },
    snapshot() {
      draw(performance.now());
      return canvas.toDataURL('image/png');
    }
  };
}
