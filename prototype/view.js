// Prototype picture. ?seed=3&habit=left&to=sea&cam=back&light=dusk   or without habit: arrows lean, down rests, up rushes, L looks back, M the map.
import * as T from 'three';
import { C, HABITS, L, NX, NY, River, W, longways, rng } from './river.js';
const q = new URLSearchParams(location.search), seed = +(q.get('seed') ?? 3), habit = q.get('habit'), r = new River(seed);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
// Each seven years of the river has its own dye: that is how old a bed is.
export const DYES = ['#cf9b45', '#b8694f', '#5f7f93', '#7f9a55', '#e0c48c', '#8f5a4a', '#46696f'].map(hex);
const snow = hex('#eef0ea'), rock = hex('#868d87'), dry = hex('#bba97c'), green = hex('#7c9460'), silt = hex('#d9bd90'), field = [hex('#d4b54a'), hex('#8fa84f')];
const ren = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); document.body.append(ren.domElement); ren.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new T.Scene(), cam = new T.PerspectiveCamera(46, 1, 1, 6000);
const U = { night: { value: 0 }, sun: { value: new T.Vector3(-0.4, 0.55, -0.7).normalize() } };
// The last light stands behind the snow, and the water keeps it.
const sky = new T.Mesh(new T.SphereGeometry(5000, 32, 16), new T.ShaderMaterial({ uniforms: U, side: T.BackSide, depthWrite: false, vertexShader: 'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform float night;varying vec3 v;void main(){vec3 n=normalize(v);float h=max(n.y,0.);float w=pow(max(-n.x,0.),1.5);vec3 e=mix(vec3(.93,.66,.46)*w+vec3(.42,.47,.50)*(1.-w),vec3(.15,.25,.34),smoothstep(0.,.42,h));gl_FragColor=vec4(mix(mix(vec3(.88,.87,.80),vec3(.62,.72,.74),smoothstep(0.,.6,h)),e,night),1.);}' })); sky.frustumCulled = false; sky.renderOrder = -1; scene.add(sky);
const land = new T.BufferGeometry(), pos = new Float32Array(NX * NY * 3), col = new Float32Array(NX * NY * 3), idx = new Uint32Array((NX - 1) * (NY - 1) * 6);
for (let i = 0, k = 0; i < NX - 1; i++) for (let j = 0; j < NY - 1; j++) { const a = i * NY + j; idx.set([a, a + 1, a + NY, a + 1, a + NY + 1, a + NY], k); k += 6; }
land.setAttribute('position', new T.BufferAttribute(pos, 3)); land.setAttribute('dye', new T.BufferAttribute(col, 3)); land.setIndex(new T.BufferAttribute(idx, 1));
const air = `vec3 far=mix(vec3(.86,.85,.79),vec3(.50,.45,.42),night); float d=length(vP-cameraPosition); c=mix(c,far,1.-exp(-pow(d/3300.,2.)));`;
const shade = (body, extra = {}) => new T.ShaderMaterial({ uniforms: U, ...extra, vertexShader: 'attribute vec3 dye;varying vec3 vP,vN,vC;void main(){vC=dye;vec4 p=vec4(position,1.);vN=normal;\n#ifdef USE_INSTANCING\np=instanceMatrix*p;vN=normalize(mat3(instanceMatrix)*normal);\n#endif\nvP=(modelMatrix*p).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);\n#ifdef NEARER\ngl_Position.z-=.0012*gl_Position.w;\n#endif\n}',
  fragmentShader: `uniform float night;uniform vec3 sun;varying vec3 vP,vN,vC;void main(){vec3 c;${body}${air}gl_FragColor=vec4(c,1.);}` });
const lit = `vec3 n=normalize(vN);float l=clamp(dot(n,sun),0.,1.);c=vC*mix(.55+.62*l,(.30+.34*l),night)*mix(vec3(1.),vec3(.78,.96,1.12),night);`;
const ground = new T.Mesh(land, shade(`${lit}float h=vP.y/12.;float w=fwidth(h);float k=1.-smoothstep(0.,1.3,abs(fract(h-.5)-.5)/max(w,1e-4));c*=1.-.13*k*(1.-smoothstep(.25,.6,w));`)); ground.frustumCulled = false; scene.add(ground);
const water = new T.Mesh(new T.BufferGeometry(), shade(`c=mix(vec3(.80,.90,.89),vec3(.93,.80,.66),night)*vC;`, { side: T.DoubleSide, defines: { NEARER: 1 } })); water.frustumCulled = false; scene.add(water);
const sea = new T.Mesh(new T.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2), water.material); sea.position.set(L + 4440, -0.6, 0); scene.add(sea);
const seaDye = sea.geometry.setAttribute('dye', new T.Float32BufferAttribute(Array(12).fill(1), 3)), trees = new T.InstancedMesh(new T.IcosahedronGeometry(1, 1), shade(lit), 16000), huts = new T.InstancedMesh(new T.ConeGeometry(1, 1, 4).rotateY(0.78), shade(lit), 1500);
for (const [m, h] of [[trees, '#5c7a4c'], [huts, '#a8603f']]) { const n = m.geometry.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(hex(h), i * 3); m.geometry.setAttribute('dye', new T.BufferAttribute(a, 3)); m.frustumCulled = false; scene.add(m); }
const lampG = new T.BufferGeometry(), lamps = new T.Points(lampG, new T.ShaderMaterial({ uniforms: { ...U, px: { value: 1 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
  vertexShader: 'uniform float px;void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=px*max(9.,5200./-p.z);}', fragmentShader: 'uniform float night;void main(){float d=length(gl_PointCoord-.5)*2.;float a=exp(-d*d*26.)*1.4+exp(-d*d*5.)*.28;gl_FragColor=vec4(vec3(1.,.68,.34)*a*night*(1.-smoothstep(.8,1.,d)),1.);}' })); lamps.frustumCulled = false; scene.add(lamps);
const lampsOf = (v) => { const g = rng(Math.round(v.x * 31 + v.y)), out = []; for (let i = 0; i < Math.round(v.homes); i++) { const a = g() * 6.28, d = 4 + Math.sqrt(g()) * 17; out.push([v.x + Math.cos(a) * d, v.y + Math.sin(a) * d, 0.8 + g() * 0.5]); } return out; };
function colourAt(k) {
  const x = Math.floor(k / NY) * C, z = r.g[k], u = x / L, up = clamp((z - r.old[k]) + 1, 0, 1);
  let c = mix(green, dry, clamp((z - (longways(Math.min(u, 1)) + 14)) / 45, 0, 1)); c = mix(c, rock, clamp((z - 190) / 90, 0, 1)); c = mix(c, snow, clamp((z - 330) / 50, 0, 1) * 0.95);
  if (r.course[k] >= 0) c = mix(silt, mix(DYES[Math.floor(r.course[k] / 420) % 7], c, 0.42), clamp((r.t - r.course[k]) / 60, 0, 1)); else if (r.old[k] - z > 1.5 && z > 60) c = mix(c, rock, 0.5);
  return c;
}
function ribbon() {
  const P = [], I = [], D = [], strip = (n, lift, tint = [1, 1, 1]) => { const s = P.length / 3; n.forEach((o, i) => { const a = n[Math.max(0, i - 1)], b = n[Math.min(n.length - 1, i + 1)], m = Math.hypot(b.x - a.x, b.y - a.y) || 1, h = (o.w / 2) * 0.96, z = lift(o); P.push(o.x + ((b.y - a.y) / m) * h, z, o.y - ((b.x - a.x) / m) * h, o.x - ((b.y - a.y) / m) * h, z, o.y + ((b.x - a.x) / m) * h); D.push(...tint, ...tint); if (i) { const k = s + i * 2; I.push(k - 2, k - 1, k, k - 1, k + 1, k); } }); };
  strip(r.nodes, (o) => o.b + r.deep(o) * 0.86); for (const k of r.lakes) if (k.V > k.V0 * 0.1) strip(k.pts, (o) => o.z + 0.2, [0.62, 0.68, 0.66]);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(P.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('dye', new T.Float32BufferAttribute(D, 3)); g.setIndex(I); water.geometry.dispose(); water.geometry = g;
}
function paint(full) {
  const fields = new Map(); for (const v of r.villages) { const g = rng(Math.round(v.x)), a = g() * 3; for (let i = -9; i <= 9; i++) for (let j = -9; j <= 9; j++) { const d = Math.hypot(i, j); if (d > 4 + v.homes / 5 || d < 1) continue; const k = r.cell(v.x + i * C, v.y + j * C); if (r.chan[k] === r.tick || Math.abs(r.g[k] - r.at(v.x, v.y)) > 5) continue; fields.set(k, field[Math.abs(Math.floor((i * Math.cos(a) + j * Math.sin(a)) / 2)) % 2]); } }
  for (let k = 0; k < NX * NY; k++) { pos[k * 3] = Math.floor(k / NY) * C; pos[k * 3 + 1] = r.g[k]; pos[k * 3 + 2] = (k % NY) * C - W / 2; const c = colourAt(k), f = fields.get(k); col.set(f ? mix(c, f, 0.75) : c, k * 3); }
  land.attributes.position.needsUpdate = land.attributes.dye.needsUpdate = true; land.computeVertexNormals(); ribbon(); if (!full) return;
  const g = rng(seed), m = new T.Matrix4(); let n = 0, h = 0; const P = [], wet = new Uint8Array(NX * NY); for (const o of r.nodes) for (let i = -12; i <= 12; i++) for (let j = -12; j <= 12; j++) if (i * i + j * j < 144) wet[r.cell(o.x + i * C * 1.6, o.y + j * C * 1.6)] = 1;
  for (let i = 0; i < 200000 && n < 16000; i++) { const x = g() * L, y = (g() - 0.5) * W, k = r.cell(x, y), clump = Math.sin(x / 23 + seed + Math.sin(y / 31) * 2) + Math.sin(y / 17 + Math.sin(x / 37 + 1) * 3) + g() * 0.6; if (r.g[k] > 230 || r.g[k] < 1 || r.chan[k] === r.tick || fields.has(k) || clump < (wet[k] ? 0.1 : 1.25)) continue; const s = 0.9 + g() * 1.3; m.makeScale(s, s * 1.15, s).setPosition(x, r.at(x, y) + s * 0.7, y); trees.setMatrixAt(n++, m); }
  for (const v of r.villages) for (const [x, y, s] of lampsOf(v)) { const z = r.at(x, y); if (r.chan[r.cell(x, y)] === r.tick || h > 1498) continue; m.makeScale(3 * s, 4 * s, 3 * s).setPosition(x, z + 1.8 * s, y); huts.setMatrixAt(h++, m); P.push(x + 2.6, z + 2.4, y); }
  trees.count = n; huts.count = h; trees.instanceMatrix.needsUpdate = huts.instanceMatrix.needsUpdate = true; lampG.setAttribute('position', new T.Float32BufferAttribute(P, 3));
}
const eye = new T.Vector3(), look = new T.Vector3(); let back = q.get('cam') === 'back';
function camera(k) {
  const h = r.head, o = r.nodes[Math.max(0, r.nodes.length - 9)], up = 8 + (h.x / L) * 40, tall = cam.aspect < 1;
  const e = back ? new T.Vector3(h.x + (tall ? 330 : 190), h.b + (tall ? 330 : 215), h.y * 0.4) : new T.Vector3(o.x - 45, o.b + up + 26, o.y), l = back ? new T.Vector3(h.x - 720, h.b + 40, 0) : new T.Vector3(h.x + 60, h.b + 4, h.y);
  eye.lerp(e, k); look.lerp(l, k); cam.position.copy(eye); cam.lookAt(look); sky.position.copy(eye);
}
function size() { ren.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); lamps.material.uniforms.px.value = ren.getPixelRatio() * innerHeight / 900; } addEventListener('resize', size); size();
export function drawMap(cv, w = 2000) {
  const s = w / (L + 80), h = Math.round(W * s), x = cv.getContext('2d'); cv.width = w; cv.height = h; x.fillStyle = '#efe6cf'; x.fillRect(0, 0, w, h);
  const dot = C * s + 0.7; for (let k = 0; k < NX * NY; k++) if (r.course[k] >= 0) { const c = DYES[Math.floor(r.course[k] / 420) % 7]; x.fillStyle = `rgba(${c.map((v) => v * 255 | 0)},.62)`; x.fillRect(Math.floor(k / NY) * C * s - dot / 2, (k % NY) * C * s - dot / 2, dot, dot); }
  x.lineCap = 'butt'; x.strokeStyle = '#4b4236'; x.globalAlpha = 0.5; const st = 14; // hill strokes run downhill, as on old maps
  for (let i = st; i < L; i += st) for (let j = st; j < W - st; j += st) { const jx = i + ((j * 7) % 9) - 4, y = j - W / 2, gx = (r.at(jx + 6, y) - r.at(jx - 6, y)) / 12, gy = (r.at(jx, y + 6) - r.at(jx, y - 6)) / 12, m = Math.hypot(gx, gy); if (m < 0.24) continue; const l = 5 * Math.min(1.5, m) + 3; x.lineWidth = Math.min(2, m * 1.7) * s; x.beginPath(); x.moveTo(jx * s, j * s); x.lineTo((jx - (gx / m) * l) * s, (j - (gy / m) * l) * s); x.stroke(); } x.globalAlpha = 1;
  const path = (n, c, e) => { x.strokeStyle = c; for (let i = 1; i < n.length; i++) { x.lineWidth = (n[i].w + e) * s; x.lineCap = 'round'; x.beginPath(); x.moveTo(n[i - 1].x * s, (n[i - 1].y + W / 2) * s); x.lineTo(n[i].x * s, (n[i].y + W / 2) * s); x.stroke(); } };
  for (const k of r.lakes) { path(k.pts, '#2b3b42', 3); path(k.pts, '#cfe0dd', 0); } path(r.nodes, '#2b3b42', 4); path(r.nodes, '#f7fbf6', 0);
  for (const v of r.villages) for (const [a, b] of lampsOf(v)) { x.fillStyle = '#9c3f26'; x.fillRect(a * s - 2, (b + W / 2) * s - 2, 4, 4); }
}
const keys = new Set(), say = document.querySelector('#say'); addEventListener('keydown', (e) => { keys.add(e.key); if (e.key === 'l') back = !back; if (e.key === 'm') { const m = document.querySelector('#map'); m.style.display = m.style.display === 'block' ? 'none' : 'block'; drawMap(m); } }); addEventListener('keyup', (e) => keys.delete(e.key));
let px = 0; ren.domElement.onpointerdown = (e) => { px = e.clientX < innerWidth / 2 ? -1 : 1; }; onpointerup = () => { px = 0; };
const light = q.get('light'); U.night.value = light === 'dusk' ? 0.93 : 0; ren.setClearColor(light === 'dusk' ? '#21343f' : '#dbd9ca'); if (light === 'dusk') U.sun.value.set(-0.8, 0.25, 0.4).normalize();
if (habit) { const h = HABITS[habit], end = q.get('to') === 'sea' ? 1e9 : +(q.get('to') ?? 10) * 60; while (r.t < Math.min(end, 5400) && !(r.atSea && r.t > r.seaT + 120)) { [r.lean, r.mode] = h(r, r.t); r.step(0.1); } paint(true); camera(1); ren.render(scene, cam); window.shot = { t: r.t, ...r.ledger(), villages: r.villages.length, lakes: r.lakes.length }; window.drawMap = drawMap; if (q.has('map')) { const m = document.querySelector('#map'); m.style.display = 'block'; drawMap(m, 2400); } window.ready = true; } else {
  paint(true); camera(1); let last = performance.now(), n = 0; const fast = +(q.get('fast') ?? 1);
  const frame = (now) => { const dt = Math.min(0.1, (now - last) / 1000) * fast; last = now; r.lean = px || (keys.has('ArrowRight') ? 1 : keys.has('ArrowLeft') ? -1 : 0); r.mode = keys.has('ArrowUp') ? 1 : keys.has('ArrowDown') ? -1 : 0; for (let t = 0; t < dt; t += 0.1) r.step(Math.min(0.1, dt - t)); if (++n % 30 === 0) paint(n % 240 === 0); camera(0.03); ren.render(scene, cam); say.textContent = `year ${Math.floor(r.year) + 1}`; requestAnimationFrame(frame); }; requestAnimationFrame(frame); window.ready = true;
}
