/** A plain picture of the valley: enough to feel the hand. The painted look is the next milestone. */
import * as T from 'three';
import { C, L, NX, NY, W, cellOf, longways, sample } from '../core/land.ts';
import { DS } from '../core/river.ts';
import { SHORE, toTheSea } from '../core/shore.ts';
import { beyond, follow, groundOf, lift, toBeSeen } from '../core/camera.ts';
import { noise, rng } from '../core/rng.ts';
import { light, type Light } from '../core/season.ts';
import type { River, Node, Village } from '../core/river.ts';

const hex = (h: string) => new T.Color(h).toArray() as [number, number, number];
type RGB = [number, number, number];
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const DYES = ['#cf9b45', '#b8694f', '#5f7f93', '#7f9a55', '#e0c48c', '#8f5a4a', '#46696f'].map(hex);
const SNOW = hex('#eef0ea'), ROCK = hex('#868d87'), DRY = hex('#bba97c'), GREEN = hex('#7c9460'), SILT = hex('#d9bd90'), FIELDS = [hex('#d4b54a'), hex('#8fa84f')];
/** By day the river is the lightest thing in the picture; at evening it keeps the last of the sky. */
const SKY = [new T.Color('#c9d0c4'), new T.Color('#2b3f4e')] as const, WATER = [new T.Color('#e4f6f4'), new T.Color('#c9a98e')] as const;
/** The colour of melt water, where the river begins. */
const SPRING: RGB = [0.76, 0.9, 0.95];
const TREES = 9000, HUTS = 1600, STRIP = 48, GLINTS = 260, BOULDERS = 260, PEBBLES = 420;

/** Dark rock standing out of the snow, so that high ground is not one white sheet. */
const crags = (n: (x: number, y: number) => number, x: number, y: number, z: number) =>
  T.MathUtils.smoothstep(n(x / 34, y / 22) * 0.65 + n(x / 11, y / 9) * 0.35, 0.52, 0.68) * 0.85 * T.MathUtils.smoothstep(z, 240, 320);

/**
 * Each country has its own ground and air, so that the long middle is not one green: red rock in the gorge, deep
 * woods in the hills, ripening gold on the plain, pale salt ground at the mouth.
 */
const COUNTRIES: [upTo: number, ground: RGB, air: T.Color, share: number][] = [
  [0.12, SNOW, new T.Color('#cfd6d6'), 0],
  [0.27, hex('#9c6a52'), new T.Color('#c6c2b8'), 0.55],
  [0.48, hex('#3f6b4c'), new T.Color('#b9ccc0'), 0.55],
  [0.82, hex('#b7a44e'), new T.Color('#dbd2ab'), 0.5],
  [1, hex('#cdc7a6'), new T.Color('#c3d6dc'), 0.6],
];
/** The country at `u` of the way down, blended with the next near their border. */
function country(u: number): { ground: RGB; share: number; air: T.Color } {
  let i = COUNTRIES.findIndex((c) => u < c[0]);
  if (i < 0) i = COUNTRIES.length - 1;
  const [to, ground, air, share] = COUNTRIES[i]!, next = COUNTRIES[i + 1];
  if (!next) return { ground, share, air };
  const t = T.MathUtils.smoothstep(u, to - 0.05, to);
  return { ground: mix(ground, next[1], t), share: share + (next[3] - share) * t, air: air.clone().lerp(next[2], t) };
}

/** The sides of the valley go over into mist, so that the world has no cut edge however wide the screen. */
function misted<M extends T.Material>(m: M): M {
  m.onBeforeCompile = (s) => {
    s.vertexShader = `varying float across;\n${s.vertexShader}`.replace('#include <fog_vertex>', `#include <fog_vertex>
      vec4 spot = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
      spot = instanceMatrix * spot;
      #endif
      across = abs((modelMatrix * spot).z);`);
    s.fragmentShader = `varying float across;\n${s.fragmentShader}`.replace('#include <fog_fragment>', `#include <fog_fragment>
      gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, smoothstep(${(W / 2 - 170).toFixed(1)}, ${(W / 2 - 8).toFixed(1)}, across));`);
  };
  return m;
}

/** Stones and last year's grass showing through thin snow, in small patches. */
const stones = (n: (x: number, y: number) => number, x: number, y: number, z: number, c: RGB): RGB => {
  const thin = T.MathUtils.smoothstep(z, 240, 330) * T.MathUtils.smoothstep(n(x / 13, y / 9) * 0.7 + n(x / 4, y / 4) * 0.3, 0.56, 0.7);
  return mix(c, ROCK, thin * 0.55);
};

export class View {
  private readonly grain = noise(3);
  private readonly ren: T.WebGLRenderer;
  private readonly scene = new T.Scene();
  private readonly cam = new T.PerspectiveCamera(48, 1, 2, 7000);
  /** The ground in strips across the valley, so that it can be repainted a strip at a time. */
  private readonly strips: { from: number; to: number; geo: T.BufferGeometry }[] = [];
  private next = 0;
  private fieldsNow = new Map<number, RGB>();
  private readonly water: T.Mesh;
  private readonly huts: T.InstancedMesh;
  private readonly trees: T.InstancedMesh;
  private readonly sun = new T.DirectionalLight('#fff4de', 1.9);
  private readonly hemi = new T.HemisphereLight('#dfe8ea', '#8a7f66', 1.5);
  private readonly sky = SKY[0].clone();
  private readonly waterSkin = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  private readonly seaSkin = misted(new T.MeshBasicMaterial({ color: WATER[0] }));
  private readonly lampSkin: T.ShaderMaterial;
  private readonly lamps: T.Points;
  private dusk = 0;
  private readonly rain: T.LineSegments;
  private readonly bridges: T.InstancedMesh;
  private readonly walker = new T.Group();
  private readonly lantern = new T.Mesh(new T.IcosahedronGeometry(1.8, 1), new T.MeshBasicMaterial({ color: '#ffc163' }));
  private readonly wall: T.InstancedMesh;
  private season: Light = light(0);
  private readonly fish: T.Points;
  private readonly birds: T.InstancedMesh;
  private readonly boats: T.InstancedMesh;
  /** The birds that go the way you have just chosen. */
  private readonly answering: T.InstancedMesh;
  private answer: { x: number; y: number; side: number; age: number } | null = null;
  private readonly cattle: T.InstancedMesh;
  private readonly kites: T.InstancedMesh;
  private clock = 0;
  private readonly glints: T.LineSegments;
  private readonly beyond = new T.Mesh(new T.BufferGeometry(), misted(new T.MeshLambertMaterial({ vertexColors: true })));
  private beyondOf = -1;
  private readonly boulders = new T.InstancedMesh(new T.IcosahedronGeometry(1, 0), new T.MeshLambertMaterial({ color: '#6f7571', flatShading: true }), BOULDERS + PEBBLES);
  /** Melt water coming down to where you begin. */
  private rills?: T.Mesh;
  /** 0 to 1 along the way back up to the snow, or -1. */
  homeward = -1;
  /** How much of the evening has come, 0 to 1. */
  evening = 0;
  /** Nobody has touched anything for a long while: the light goes down, 0 to 1. */
  drowsy = 0;
  private drowsed = 0;
  /** Seconds into the tune of the whole river: a lamp is lit when its moment has come. */
  lampTime = -1;
  private readonly eye = new T.Vector3();
  private readonly aim = new T.Vector3();
  private side = 0;
  /** How far the eye has had to rise to see over what stands in the way. */
  private raised = 0;
  private placed = false;
  /** 0 follows the front; 1 looks back over the whole valley. */
  lookingBack = false;

  constructor(canvas: HTMLCanvasElement) {
    this.ren = new T.WebGLRenderer({ canvas, antialias: true });
    this.ren.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.scene.background = this.sky;
    this.scene.fog = new T.Fog(this.sky.getHex(), 1400, 5200);
    this.sun.position.set(-0.4, 0.55, -0.7);
    this.scene.add(this.sun, this.hemi);
    const skin = misted(new T.MeshLambertMaterial({ vertexColors: true })), ground = new T.Group();
    for (let from = 0; from < NX - 1; from += STRIP) {
      // Each strip shares its last row with the next, and both work it out from the same heights.
      const to = Math.min(NX - 1, from + STRIP), rows = to - from + 1, geo = new T.BufferGeometry();
      const index = new Uint32Array((rows - 1) * (NY - 1) * 6);
      for (let i = 0, k = 0; i < rows - 1; i++) {
        for (let j = 0; j < NY - 1; j++) {
          const a = i * NY + j;
          index.set([a, a + 1, a + NY, a + 1, a + NY + 1, a + NY], k);
          k += 6;
        }
      }
      for (const name of ['position', 'color', 'normal']) geo.setAttribute(name, new T.BufferAttribute(new Float32Array(rows * NY * 3), 3));
      geo.setIndex(new T.BufferAttribute(index, 1));
      const mesh = new T.Mesh(geo, skin);
      mesh.frustumCulled = false;
      ground.add(mesh);
      this.strips.push({ from, to, geo });
    }
    this.water = new T.Mesh(new T.BufferGeometry(), this.waterSkin);
    this.water.frustumCulled = false;
    const sea = new T.Mesh(new T.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2), this.seaSkin);
    sea.position.set(L + 4440, SHORE, 0);
    this.huts = new T.InstancedMesh(new T.ConeGeometry(1, 1, 4).rotateY(Math.PI / 4), new T.MeshLambertMaterial({ color: '#a8603f' }), HUTS);
    // A tree is one round dab.
    this.trees = new T.InstancedMesh(new T.IcosahedronGeometry(1, 0), misted(new T.MeshLambertMaterial({ color: '#4f6e45', flatShading: true })), TREES);
    this.huts.frustumCulled = this.trees.frustumCulled = false;
    this.lampSkin = new T.ShaderMaterial({
      uniforms: { time: { value: -1 }, night: { value: 0 }, size: { value: 1 } },
      transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      vertexShader: 'attribute float when;uniform float time;uniform float size;varying float on;void main(){on=clamp((time-when)*2.5,0.,1.);vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=size*clamp(6500./-p.z,7.,34.)*(1.+.8*on*exp(-max(time-when,0.)));}',
      fragmentShader: 'uniform float night;varying float on;void main(){float d=length(gl_PointCoord-.5)*2.;float a=(exp(-d*d*20.)*1.3+exp(-d*d*4.)*.35)*(1.-smoothstep(.8,1.,d));gl_FragColor=vec4(vec3(1.,.66,.30)*a*night*on,1.);}',
    });
    this.lamps = new T.Points(new T.BufferGeometry(), this.lampSkin);
    this.lamps.frustumCulled = false;
    this.bridges = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshLambertMaterial({ color: '#6b4a32' }), 200);
    this.bridges.frustumCulled = false;
    this.wall = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshLambertMaterial({ color: '#8c8478' }), 2);
    this.wall.frustumCulled = false;
    this.wall.count = 0;
    this.scene.add(this.wall);
    // A small figure with a bundle, and one lamp a little apart from the others.
    const dress = new T.MeshLambertMaterial({ color: '#b8694f' });
    const body = new T.Mesh(new T.ConeGeometry(2.6, 7, 6), dress), head = new T.Mesh(new T.IcosahedronGeometry(1.5, 0), dress);
    const bundle = new T.Mesh(new T.IcosahedronGeometry(1.7, 0), new T.MeshLambertMaterial({ color: '#efe6cf' }));
    body.position.y = 3.5;
    head.position.y = 8;
    bundle.position.set(-1.8, 6.5, 0);
    this.lantern.position.set(-3, 9.5, 2.5);
    this.lantern.visible = false;
    this.walker.add(body, head, bundle, this.lantern);
    this.walker.visible = false;
    const drops = new Float32Array(700 * 6), g = rng(11);
    for (let i = 0; i < 700; i++) {
      const x = (g() - 0.5) * 520, y = g() * 260, z = (g() - 0.5) * 520;
      drops.set([x, y, z, x - 1, y - 11, z], i * 6);
    }
    const falling = new T.BufferGeometry();
    falling.setAttribute('position', new T.BufferAttribute(drops, 3));
    this.rain = new T.LineSegments(falling, new T.LineBasicMaterial({ color: '#dfe9ee', transparent: true, opacity: 0, depthWrite: false }));
    this.rain.frustumCulled = false;
    this.fish = new T.Points(new T.BufferGeometry(), new T.PointsMaterial({ color: '#ffffff', size: 3, sizeAttenuation: false, transparent: true, depthWrite: false }));
    // A bird is a small bent stroke; herons are dark, gulls are white.
    const wing = new T.BufferGeometry();
    wing.setAttribute('position', new T.Float32BufferAttribute([0, 0, 0, -3, 1.4, -5, -1.6, 0, 0, 0, 0, 0, -1.6, 0, 0, -3, 1.4, 5], 3));
    this.birds = new T.InstancedMesh(wing, new T.MeshBasicMaterial({ side: T.DoubleSide }), 60);
    this.answering = new T.InstancedMesh(wing.clone().scale(1.1, 1.1, 1.1), new T.MeshBasicMaterial({ color: '#f7fbf6', side: T.DoubleSide }), 14);
    this.answering.frustumCulled = false;
    this.answering.count = 0;
    this.scene.add(this.answering);
    this.boats = new T.InstancedMesh(new T.ConeGeometry(1.6, 9, 4).rotateZ(-Math.PI / 2).scale(1, 0.55, 1), new T.MeshLambertMaterial({ color: '#5a3b2a' }), 24);
    this.fish.frustumCulled = this.birds.frustumCulled = this.boats.frustumCulled = false;
    this.cattle = new T.InstancedMesh(new T.BoxGeometry(3.4, 2, 1.8), new T.MeshLambertMaterial({ color: '#d8cdb8' }), 60);
    this.kites = new T.InstancedMesh(new T.OctahedronGeometry(2.6, 0).scale(1, 1.25, 0.15), new T.MeshBasicMaterial({ color: '#c9503a' }), 30);
    this.cattle.frustumCulled = this.kites.frustumCulled = false;
    this.cattle.count = this.kites.count = 0;
    this.scene.add(this.cattle, this.kites);
    this.birds.count = this.boats.count = 0;
    // Short strokes that ride the water, so that it is seen to move.
    const strokes = new T.BufferGeometry();
    strokes.setAttribute('position', new T.BufferAttribute(new Float32Array(GLINTS * 6), 3));
    this.glints = new T.LineSegments(strokes, new T.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthWrite: false }));
    this.glints.frustumCulled = false;
    this.scene.add(this.glints);
    this.boulders.frustumCulled = false;
    this.scene.add(this.boulders, this.beyond, ground, this.water, sea, this.trees, this.huts, this.lamps, this.bridges, this.walker, this.rain, this.fish, this.birds, this.boats);
  }

  resize(w: number, h: number) {
    this.ren.setSize(w, h, false);
    this.cam.aspect = w / h;
    this.cam.updateProjectionMatrix();
    this.lampSkin.uniforms['size']!.value = this.ren.getPixelRatio() * Math.min(1.4, Math.max(0.7, h / 800));
  }

  /** Repaint everything at once: for the first picture and the last. */
  paint(r: River, lampMoments?: Map<Village, number>) {
    this.paintBeyond(r);
    this.fieldsNow = this.fields(r);
    for (const strip of this.strips) this.paintStrip(r, strip);
    this.paintThings(r, lampMoments);
  }

  /**
   * While playing: a little of the work each picture, so that no picture is late. The water every half second
   * or so, houses and trees in their turn, and the ground a strip at a time, the strip in front of you often.
   */
  repaint(r: River) {
    const step = this.next++ % 24;
    if (step % 8 === 0) this.paintWater(r);
    else if (step === 1) {
      this.fieldsNow = this.fields(r);
      this.paintHuts(r);
    } else if (step === 3) this.paintTrees(r, this.fieldsNow);
    else if (step === 5) {
      this.paintBridges(r);
      this.paintDam(r);
    } else if (step % 2 === 0) {
      const head = Math.min(this.strips.length - 1, Math.floor(r.head.x / (C * STRIP)));
      // Every other turn the front, between them the rest of the valley behind it, one after another.
      const behind = Math.floor(this.next / 4) % Math.min(this.strips.length, head + 3);
      this.paintStrip(r, this.strips[step % 4 === 2 ? head : behind]!);
    }
  }

  private paintThings(r: River, lampMoments?: Map<Village, number>) {
    this.paintWater(r);
    this.paintHuts(r, lampMoments);
    this.paintTrees(r, this.fieldsNow);
    this.paintBridges(r);
    this.paintDam(r);
  }

  /** Behind the spring the mountains go on up into the snow, so that the world has no cut edge. */
  private paintBeyond(r: River) {
    if (this.beyondOf === r.seed) return;
    this.beyondOf = r.seed;
    const P: number[] = [], K: number[] = [], I: number[] = [], rows = 90, n = noise(r.seed + 7), dabs = rng(r.seed + 9);
    const ground = beyond(r.land);
    for (let i = 0; i <= rows; i++) {
      // Fine close to the spring, where the eye is, and coarse far off.
      const back = i < 50 ? i * 6 : 300 + (i - 50) * 17;
      for (let j = 0; j < NY; j++) {
        const y = j * C - W / 2;
        // Peaks and gullies, growing as you go back from where the last of the known ground ends.
        const z = ground(back, j);
        P.push(-back, z, y);
        let c = mix(GREEN, DRY, T.MathUtils.clamp((z - 414) / 45, 0, 1));
        c = mix(c, ROCK, T.MathUtils.clamp((z - 190) / 90, 0, 1));
        c = mix(c, SNOW, T.MathUtils.clamp((z - 330) / 80, 0, 0.95));
        c = mix(c, ROCK, crags(n, -back, y, z));
        c = stones(n, -back, y, z, c);
        const dab = 0.93 + 0.14 * dabs();
        K.push(c[0] * dab, c[1] * dab, c[2] * dab);
      }
    }
    const wide = NY;
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < wide - 1; j++) {
        const a = i * wide + j;
        I.push(a, a + wide, a + 1, a + 1, a + wide, a + wide + 1);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(K, 3));
    geo.setIndex(I);
    geo.computeVertexNormals();
    // Boulders lie about the spring, to show how small it is.
    const m = new T.Matrix4(), q = new T.Quaternion(), spring = r.nodes[0]!;
    for (let i = 0; i < BOULDERS; i++) {
      const x = dabs() * 520 - 40, y = spring.y + (dabs() - 0.5) * 420, s = 1 + dabs() ** 3 * 4;
      const aside = Math.abs(y - spring.y) < 16 ? 24 : 0;
      q.setFromEuler(new T.Euler(dabs() * 3, dabs() * 3, dabs() * 3));
      const z = x < 0 ? ground(-x, T.MathUtils.clamp(Math.round((y + aside + W / 2) / C), 0, NY - 1)) : sample(r.land.height, x, y + aside);
      m.compose(new T.Vector3(x, z, y + aside), q, new T.Vector3(s, s * 0.7, s));
      this.boulders.setMatrixAt(i, m);
    }
    // Threads of melt water come down out of the snow and meet where you begin.
    const up = (back: number, y: number) => {
      const at = T.MathUtils.clamp((y + W / 2) / C, 0, NY - 1.001), j = Math.floor(at);
      return ground(back, j) * (1 - (at - j)) + ground(back, j + 1) * (at - j);
    };
    const RP: number[] = [], RK: number[] = [], RI: number[] = [], paths: [number, number][][] = [];
    // Where the river lies over its first paces: the threads run on into it at its own height, so there is no step.
    const level = (x: number, y: number) => {
      const N = r.nodes, at = T.MathUtils.clamp(x / DS, 0, N.length - 1.001), i = Math.floor(at), f = at - i, a = N[i]!, b = N[i + 1]!;
      return Math.max((a.b + r.depth(a)) * (1 - f) + (b.b + r.depth(b)) * f + 0.55, sample(r.g, Math.max(0, x), y) + 1.6);
    };
    for (let k = 0; k < 5; k++) {
      const from = 60 + dabs() * 180, off = (k - 2) * 34 + (dabs() - 0.5) * 30, sway = 5 + dabs() * 8, phase = dabs() * 6.28, path: [number, number][] = [];
      for (let i = 0; i <= 46; i++) {
        // Past 40 the thread has met the others, and runs on a little way inside the river.
        const t = Math.min(1, i / 40), back = i > 40 ? -(i - 40) * 3.5 : from * (1 - t);
        const y = spring.y + off * (1 - t) ** 1.5 + (Math.sin(t * 11 + phase) * sway + Math.sin(t * 29 + phase * 2) * sway * 0.3) * (1 - t);
        path.push([back, y]);
      }
      paths.push(path);
      const first = RP.length / 3;
      path.forEach(([back, y], i) => {
        // Never the same width for long, as water finds its way between stones.
        const t = Math.min(1, i / 40), half = (0.12 + 0.75 * t * t) * (1 + 0.45 * Math.sin(i * 1.7 + phase) * (1 - t * t));
        const near = 1 - T.MathUtils.smoothstep(back, 0, 40), gone = 1 - T.MathUtils.smoothstep(-back, 6, 21);
        for (const side of [-2, 0, 2]) {
          const at = y + side * half;
          // Above the river's head the threads lie on the snow, lifted near the end to meet the water.
          RP.push(-back, back > 0 ? up(back, at) + 0.5 + (near ? (level(0, at) - up(0, at) - 0.5) * near : 0) : level(-back, at), at);
          // Thin and faint where it starts.
          if (side) RK.push(0.3, 0.42, 0.45, 0);
          else RK.push(...SPRING, Math.min(0.85, t * 1.6) * gone);
        }
        if (i) {
          const v = first + i * 3;
          for (const j of [0, 1]) RI.push(v - 3 + j, v - 2 + j, v + j, v - 2 + j, v + j + 1, v + j);
        }
      });
    }
    if (this.rills) {
      this.scene.remove(this.rills);
      this.rills.geometry.dispose();
    }
    const rg = new T.BufferGeometry();
    rg.setAttribute('position', new T.Float32BufferAttribute(RP, 3));
    rg.setAttribute('color', new T.Float32BufferAttribute(RK, 4));
    rg.setIndex(RI);
    this.rills = new T.Mesh(rg, this.waterSkin);
    this.rills.frustumCulled = false;
    this.scene.add(this.rills);
    // Small wet stones along them, so that it is seen how small all this is.
    for (let i = 0; i < PEBBLES; i++) {
      const [back, y] = paths[i % 5]![Math.floor(dabs() * 40)]!, aside = (dabs() < 0.5 ? -1 : 1) * (1.6 + dabs() ** 2 * 26), s = 0.25 + dabs() ** 4 * 1.6;
      q.setFromEuler(new T.Euler(dabs() * 3, dabs() * 3, dabs() * 3));
      // Some lie a little way down the far side too, but none in your bed.
      const x = back < 1 ? dabs() * 60 : -back;
      const py = x > 0 ? spring.y + (aside < 0 ? -10 : 10) + aside * 2 : y + aside;
      m.compose(new T.Vector3(x, (x > 0 ? sample(r.land.height, x, py) : up(back, py)) + s * 0.25, py), q, new T.Vector3(s, s * 0.6, s));
      this.boulders.setMatrixAt(BOULDERS + i, m);
    }
    this.boulders.instanceMatrix.needsUpdate = true;
    this.beyond.geometry.dispose();
    this.beyond.geometry = geo;
    this.beyond.frustumCulled = false;
  }

  private paintStrip(r: River, { from, to, geo }: (typeof this.strips)[number]) {
    const attr = (name: string) => geo.attributes[name] as T.BufferAttribute;
    const pos = attr('position').array, col = attr('color').array, norm = attr('normal').array, base = r.land.height, g = r.g, fields = this.fieldsNow;
    // How deep the water has cut at a point; taken with its neighbours, so that rock does not come in teeth.
    const cut = (k: number) => Math.max(0, base[k]! - g[k]!);
    for (let i = from; i <= to; i++) {
      for (let j = 0; j < NY; j++) {
        const k = i * NY + j, at = (k - from * NY) * 3, x = i * C, z = g[k]!, u = Math.min(x / L, 1);
        pos[at] = x;
        pos[at + 1] = z;
        pos[at + 2] = j * C - W / 2;
        // The slope is taken over a wide patch, three lines of it each way, or a steep flank lying across the grid
        // is lit in saw teeth.
        let nx = 0, nz = 0;
        for (let d = -2; d <= 2; d++) {
          const w = (3 - Math.abs(d)) / 9, row = T.MathUtils.clamp(i + d, 0, NX - 1) * NY, col = T.MathUtils.clamp(j + d, 0, NY - 1);
          nx += w * (g[Math.max(0, i - 2) * NY + col]! - g[Math.min(NX - 1, i + 2) * NY + col]!);
          nz += w * (g[row + T.MathUtils.clamp(j - 2, 0, NY - 1)]! - g[row + T.MathUtils.clamp(j + 2, 0, NY - 1)]!);
        }
        const m = Math.hypot(nx, 4 * C, nz);
        norm[at] = nx / m;
        norm[at + 1] = (4 * C) / m;
        norm[at + 2] = nz / m;
        let c = mix(GREEN, DRY, T.MathUtils.clamp((z - (longways(u) + 14)) / 45, 0, 1));
        const here = country(u);
        c = mix(c, here.ground, here.share);
        c = mix(c, ROCK, T.MathUtils.clamp((z - 190) / 90, 0, 1));
        c = mix(c, SNOW, T.MathUtils.clamp((z - 330) / 50, 0, 0.95));
        if (z > 240) c = mix(c, ROCK, crags(this.grain, x, j * C - W / 2, z));
        if (z > 240) c = stones(this.grain, x, j * C - W / 2, z, c);
        const born = r.course[k]!;
        if (born >= 0) c = mix(SILT, mix(DYES[Math.floor(born / 420) % 7]!, c, 0.22), T.MathUtils.clamp((r.t - born) / 60, 0, 1));
        else if (z > 60) {
          const deep = (2 * cut(k) + cut(i ? k - NY : k) + cut(i < NX - 1 ? k + NY : k) + cut(j ? k - 1 : k) + cut(j < NY - 1 ? k + 1 : k)) / 6;
          c = mix(c, ROCK, 0.5 * T.MathUtils.smoothstep(deep, 0.3, 4));
        }
        const f = fields.get(k);
        if (f) c = mix(c, f, 0.78);
        // Faint contour lines, so that the shape of the land can be read.
        const line = 1 - 0.1 * Math.max(0, 1 - Math.abs((((z / 12) % 1) + 1) % 1 - 0.5) * 9);
        col[at] = c[0] * line;
        col[at + 1] = c[1] * line;
        col[at + 2] = c[2] * line;
      }
    }
    for (const name of ['position', 'color', 'normal']) attr(name).needsUpdate = true;
  }

  /** A wall across the narrow place: whole, opened in the middle, or two stumps. */
  private paintDam(r: River) {
    const dam = r.dam;
    if (!dam) return;
    const m = new T.Matrix4(), q = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), -dam.turn);
    const nx = -Math.sin(dam.turn), ny = Math.cos(dam.turn), z = sample(r.g, dam.x, dam.y);
    const parts: [off: number, long: number][] = dam.state === 'standing' ? [[0, 1.5]] : dam.state === 'gate' ? [[-0.5, 0.55], [0.5, 0.55]] : [[-0.75, 0.3], [0.75, 0.3]];
    parts.forEach(([off, long], i) => {
      const d = (off * dam.span) / 2;
      m.compose(new T.Vector3(dam.x + nx * d, z + 6, dam.y + ny * d), q, new T.Vector3(7, dam.state === 'broken' ? 9 : 14, long * dam.span));
      this.wall.setMatrixAt(i, m);
    });
    this.wall.count = parts.length;
    this.wall.instanceMatrix.needsUpdate = true;
  }

  /** Where a place in the valley is on the screen, or null when it is behind or off it. */
  onScreen(r: River, x: number, y: number, w: number, h: number): { x: number; y: number } | null {
    const p = new T.Vector3(x, sample(r.g, x, y) + 10, y).project(this.cam);
    return p.z < 1 && Math.abs(p.x) < 0.95 && Math.abs(p.y) < 0.9 ? { x: ((p.x + 1) / 2) * w, y: ((1 - p.y) / 2) * h } : null;
  }

  private paintBridges(r: River) {
    const m = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0);
    let n = 0;
    for (const v of r.villages) {
      const b = v.bridge;
      // The river may have left its bridge behind; then it stands over dry ground, as old bridges do.
      if (!b || n >= 200) continue;
      q.setFromAxisAngle(up, -b.turn);
      m.compose(new T.Vector3(b.x, sample(r.g, b.x + Math.sin(b.turn) * b.span * 0.6, b.y - Math.cos(b.turn) * b.span * 0.6) + 2.4, b.y), q, new T.Vector3(3, 1.2, b.span + 6));
      this.bridges.setMatrixAt(n++, m);
    }
    this.bridges.count = n;
    this.bridges.instanceMatrix.needsUpdate = true;
  }

  /** Strips of crops round each village, turned the way its first people turned them. */
  private fields(r: River) {
    const out = new Map<number, RGB>();
    for (const v of r.villages) {
      const turn = rng(Math.round(v.x))() * 3, reach = 4 + v.homes / 5;
      for (let i = -9; i <= 9; i++) {
        for (let j = -9; j <= 9; j++) {
          const d = Math.hypot(i, j);
          if (d > reach || d < 1) continue;
          const x = v.x + i * C, y = v.y + j * C, k = cellOf(x, y);
          if (r.chan[k] === r.stamps || Math.abs(r.g[k]! - sample(r.g, v.x, v.y)) > 5) continue;
          out.set(k, FIELDS[Math.abs(Math.floor((i * Math.cos(turn) + j * Math.sin(turn)) / 2)) % 2]!);
        }
      }
    }
    return out;
  }

  /** Woods follow the water: thick on old beds and beside the river, thin on the dry sides. */
  private paintTrees(r: River, fields: Map<number, RGB>) {
    const wet = new Uint8Array(NX * NY);
    for (const o of r.nodes) for (let i = -10; i <= 10; i++) for (let j = -10; j <= 10; j++) if (i * i + j * j < 100) wet[cellOf(o.x + i * C * 1.6, o.y + j * C * 1.6)] = 1;
    const g = rng(r.seed), m = new T.Matrix4();
    let n = 0;
    for (let i = 0; i < 90000 && n < TREES; i++) {
      const x = g() * L, y = (g() - 0.5) * W * 0.85, k = cellOf(x, y), chance = g(), s = 1.1 + g() * 1.5;
      const clump = Math.sin(x / 23 + r.seed + Math.sin(y / 31) * 2) + Math.sin(y / 17 + Math.sin(x / 37 + 1) * 3) + chance * 0.6;
      const z = r.g[k]!;
      if (z > 230 || z < 1 || r.chan[k] === r.stamps || fields.has(k) || clump < (wet[k] ? 0.35 : 1.5)) continue;
      // Nothing grows ahead of the water but the sparse hill woods.
      if (x > r.head.x + 30 && clump < 1.9) continue;
      m.makeScale(s, s * 1.2, s).setPosition(x, sample(r.g, x, y) + s * 0.7, y);
      this.trees.setMatrixAt(n++, m);
    }
    this.trees.count = n;
    this.trees.instanceMatrix.needsUpdate = true;
  }

  private paintWater(r: River) {
    const P: number[] = [], I: number[] = [], K: number[] = [];
    // Across the water: wet bank, shallow edge, the body of it, the other edge and bank. The outer side of a bend is
    // the deep side and darker; a bank fades into the ground.
    const ACROSS = [-1.55, -1, -0.45, 0.2, 1, 1.55];
    // The river's points are far apart for so narrow a thing: two more between each pair, on a smooth curve, so that
    // a bend is round and the ground does not come through between them.
    const smoothed = (n: readonly { x: number; y: number; w: number }[], lift: (i: number) => number) => {
      const out: { x: number; y: number; w: number; z: number }[] = [], at = (i: number) => n[T.MathUtils.clamp(i, 0, n.length - 1)]!;
      const spline = (a: number, b: number, c: number, d: number, t: number) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
      // A corner sharper than the water is wide is eased, or the two edges of the ribbon would cross.
      const eased = n.map((o, i) => {
        const a = at(i - 1), b = at(i + 1), ux = o.x - a.x, uy = o.y - a.y, vx = b.x - o.x, vy = b.y - o.y;
        const sharp = T.MathUtils.smoothstep(Math.abs(Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)), 0.5, 1.4);
        return { x: o.x + ((a.x + b.x) / 2 - o.x) * sharp * 0.7, y: o.y + ((a.y + b.y) / 2 - o.y) * sharp * 0.7, w: o.w };
      });
      const p = (i: number) => eased[T.MathUtils.clamp(i, 0, n.length - 1)]!;
      for (let i = 0; i < n.length - 1; i++) {
        const [a, b, c, d] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
        for (let k = 0; k < 3; k++) {
          const t = k / 3;
          out.push({ x: spline(a.x, b.x, c.x, d.x, t), y: spline(a.y, b.y, c.y, d.y, t), w: b.w + (c.w - b.w) * t, z: lift(i) + (lift(i + 1) - lift(i)) * t });
        }
      }
      if (n.length) out.push({ x: p(n.length - 1).x, y: p(n.length - 1).y, w: p(n.length - 1).w, z: lift(n.length - 1) });
      return out;
    };
    const strip = (points: readonly { x: number; y: number; w: number }[], lift: (i: number) => number, tint: RGB, { tip = 0, spring = false, round = false, sea = -1 } = {}) => {
      const n = smoothed(points, lift), s = P.length / 3, across = ACROSS.length, last = n.length - 1;
      // How tight each place turns, and to which hand. A ribbon wider than its bend would lie over itself.
      const tight = n.map((o, i) => {
        const a = n[Math.max(0, i - 3)]!, b = n[Math.min(last, i + 3)]!;
        const ux = o.x - a.x, uy = o.y - a.y, vx = b.x - o.x, vy = b.y - o.y, u = Math.hypot(ux, uy), v = Math.hypot(vx, vy);
        if (!u || !v) return 0;
        return Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy) / ((u + v) / 2);
      });
      /** The widest the ribbon may be on the side `off`, taken over the neighbours so that the edge stays smooth. */
      const room = (i: number, off: number) => {
        let most = Infinity;
        for (let k = Math.max(0, i - 4); k <= Math.min(last, i + 4); k++) {
          const t = tight[k]!;
          if (t * off < 0) most = Math.min(most, 0.85 / Math.abs(t));
        }
        return most;
      };
      n.forEach((o, i) => {
        const a = n[Math.max(0, i - 1)]!, b = n[Math.min(last, i + 1)]!, m = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        const tx = (b.x - a.x) / m, ty = (b.y - a.y) / m;
        // Which way it is turning here, -1 to 1.
        const c = n[Math.max(0, i - 9)]!, d = n[Math.min(last, i + 9)]!;
        const turn = T.MathUtils.clamp(Math.atan2((o.x - c.x) * (d.y - o.y) - (o.y - c.y) * (d.x - o.x), (o.x - c.x) * (d.x - o.x) + (o.y - c.y) * (d.y - o.y)) * 1.8, -1, 1);
        // The front is a tongue of water, not a cut end, and so are both ends of water left behind.
        const taper = (left: number, over: number) => Math.sqrt(Math.min(1, (left + 0.4) / over));
        const ends = (tip ? taper(last - i, tip * 3) : 1) * (round ? taper(i, 14) * taper(last - i, 14) : 1);
        // The spring comes up small out of the threads, in their colour, and grows into the river.
        const young = spring ? 1 - T.MathUtils.smoothstep(i, 0, 30) : 0;
        // Into the sea: the banks go first, then the water itself, in a widening fan.
        const out = sea >= 0 && i > sea * 3 ? (i - sea * 3) / Math.max(1, last - sea * 3) : 0;
        const full = Math.max(o.w * 0.5, 2.8) * ends, h = full + (Math.min(full, 1.3) - full) * young, z = o.z;
        const here = mix(tint, SPRING, young), seen = spring ? Math.min(1, i / 4) : 1;
        for (const off of ACROSS) {
          const wide = Math.min(h * Math.abs(off), room(i, off)) * Math.sign(off);
          const x = o.x + ty * wide, y = o.y - tx * wide, bank = Math.abs(off) > 1;
          // Never under the ground it lies on, which is drawn on a coarser grid than a young river.
          const at = bank ? sample(r.g, x, y) + (o.w < 9 ? 1.2 : 0.45) : Math.max(z, sample(r.g, x, y) + (o.w < 9 ? 1.5 : 0.6));
          P.push(x, at, y);
          const outer = T.MathUtils.clamp(off * turn, 0, 1), edge = Math.abs(off) === 1;
          const calm = 1 - out, deep = (v: RGB) => mix([1, 1, 1], v, calm);
          const shade: RGB = bank ? [0.3, 0.36, 0.36] : edge ? deep(mix([0.66, 0.82, 0.84], [0.4, 0.6, 0.68], outer)) : deep(mix([1, 1, 1], [0.6, 0.78, 0.84], outer));
          K.push(here[0] * shade[0], here[1] * shade[1], here[2] * shade[2], bank ? 0 : seen * (edge ? calm * calm : Math.min(1, calm * 1.6)));
        }
        if (i) {
          const k = s + i * across;
          for (let j = 0; j < across - 1; j++) I.push(k - across + j, k - across + j + 1, k + j, k - across + j + 1, k + j + 1, k + j);
        }
      });
    };
    const bed: Node[] = r.nodes;
    // Just over the bank: the grid of the ground is coarser than a young river, and would show through it.
    const flow = (pts: readonly { x: number; y: number; w: number }[], lift: (i: number) => number, tint: RGB, tip: number, spring: boolean) => {
      // Once you have reached the sea every way you took is seen to run into it.
      if (!r.atSea) return strip(pts, lift, tint, { tip, spring });
      const m = toTheSea(r.g, pts);
      const height = (i: number) => (i < pts.length ? lift(i) : Math.max(sample(r.g, m.water[i]!.x, m.water[i]!.y) + 0.6, SHORE + 0.3));
      strip(m.water, height, tint, { spring, sea: m.sea });
    };
    flow(bed, (i) => bed[i]!.b + r.depth(bed[i]!) + 0.5, [1, 1, 1], 6, true);
    for (const arm of r.arms) if (arm.pts.length > 1) flow(arm.pts, (i) => arm.pts[i]!.b + 2.4, [0.97, 0.98, 0.98], arm.atSea ? 0 : 4, false);
    // Behind a whole wall the water stands wide.
    const at = r.damNode;
    if (r.dam && r.dam.state !== 'broken' && at > 14) {
      const full = Math.min(1, r.dam.V / 5000), top = bed[at]!.b + r.depth(bed[at]!) + 1;
      strip(bed.slice(at - 14, at + 1).map((o, i) => ({ x: o.x, y: o.y, w: o.w * (1 + 2.6 * full * Math.sin(Math.PI * 0.55 * (i / 14))) })), (i) => Math.max(top, bed[at - 14 + i]!.b + r.depth(bed[at - 14 + i]!) + 0.7), [0.86, 0.92, 0.92]);
    }
    for (const lake of r.lakes) if (lake.V > lake.V0 * 0.1) strip(lake.pts, (i) => lake.pts[i]!.z + 0.2, [0.74, 0.8, 0.8], { round: true });
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(K, 4));
    g.setIndex(I);
    this.water.geometry.dispose();
    this.water.geometry = g;
  }

  private paintHuts(r: River, moments?: Map<Village, number>) {
    const m = new T.Matrix4(), at: number[] = [], when: number[] = [];
    let n = 0;
    for (const v of r.villages) {
      const g = rng(Math.round(v.x * 31 + v.y)), lit = moments?.get(v) ?? 0;
      for (let i = 0; i < Math.round(v.homes) && n < HUTS; i++) {
        const a = g() * 6.28, d = 4 + Math.sqrt(g()) * 17, x = v.x + Math.cos(a) * d, y = v.y + Math.sin(a) * d, s = 0.8 + g() * 0.5, late = g() * 0.5;
        if (r.chan[cellOf(x, y)] === r.stamps) continue;
        const z = sample(r.g, x, y);
        m.makeScale(3 * s, 4 * s, 3 * s).setPosition(x, z + 1.8 * s, y);
        this.huts.setMatrixAt(n++, m);
        at.push(x + 2.6, z + 3, y);
        when.push(lit + late);
      }
    }
    this.huts.count = n;
    this.huts.instanceMatrix.needsUpdate = true;
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(at, 3));
    geo.setAttribute('when', new T.Float32BufferAttribute(when, 1));
    this.lamps.geometry.dispose();
    this.lamps.geometry = geo;
  }

  /** A flock lifts before you and goes off to the side of the hill you chose. */
  flock(x: number, y: number, side: number) {
    this.answer = { x, y, side, age: 0 };
  }

  private fly(r: River, dt: number) {
    const a = this.answer, m = new T.Matrix4(), q = new T.Quaternion(), one = new T.Vector3(1, 1, 1);
    if (!a) return;
    a.age += dt;
    if (a.age > 7) {
      this.answer = null;
      this.answering.count = 0;
      return;
    }
    const h = r.head;
    for (let i = 0; i < 14; i++) {
      // No two in a line.
      const own = (Math.sin(i * 12.9) * 43758) % 1, other = (Math.sin(i * 78.2) * 24634) % 1;
      const x = h.x + 34 + a.age * (20 + own * 9) + other * 26;
      const y = h.y + a.side * (a.age * a.age * 3 + other * 12) + own * 24 + Math.sin(a.age * 2 + i) * 3;
      q.setFromAxisAngle(new T.Vector3(0, 1, 0), -a.side * Math.min(0.9, a.age * 0.25));
      // The wings beat.
      m.compose(new T.Vector3(x, sample(r.g, x, y) + 14 + a.age * 5 + Math.abs(own) * 14, y), q, one.set(1, 0.4 + Math.abs(Math.sin(a.age * 7 + i)), 1));
      this.answering.setMatrixAt(i, m);
    }
    this.answering.count = 14;
    this.answering.instanceMatrix.needsUpdate = true;
  }

  /** Fish glitter, birds wheel, boats go down with the water. */
  private creatures(r: River, still: boolean) {
    const has = new Set(r.events.map((e) => e.kind)), N = r.nodes, t = still ? 0 : this.clock, m = new T.Matrix4(), q = new T.Quaternion(), one = new T.Vector3(1, 1, 1);
    const glitter: number[] = [];
    if (has.has('fish')) {
      for (let i = 20; i < N.length - 4; i += 3) {
        const o = N[i]!;
        if (o.w > 6 && Math.sin(i * 12.9 + t * 2.3) > 0.93) glitter.push(o.x + Math.sin(i * 4.1) * o.w * 0.3, o.b + r.depth(o) + 1, o.y + Math.cos(i * 7.7) * o.w * 0.3);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(glitter, 3));
    this.fish.geometry.dispose();
    this.fish.geometry = g;
    let n = 0;
    const flock = (kind: 'birds' | 'herons' | 'gulls', many: number, high: number, wide: number, colour: string) => {
      const e = r.events.find((v) => v.kind === kind);
      if (!e) return;
      const ink = new T.Color(colour);
      for (let i = 0; i < many; i++, n++) {
        const a = t * (0.22 + (i % 5) * 0.02) + i * 2.4, d = wide * (0.5 + ((i * 37) % 10) / 10);
        q.setFromAxisAngle(new T.Vector3(0, 1, 0), -a - Math.PI / 2);
        m.compose(new T.Vector3(e.x + Math.cos(a) * d, sample(r.g, e.x, e.y) + high + Math.sin(a * 3 + i) * 3, e.y + Math.sin(a) * d), q, one);
        this.birds.setMatrixAt(n, m);
        this.birds.setColorAt(n, ink);
      }
    };
    flock('birds', 14, 24, 30, '#2b3b42');
    flock('herons', 7, 14, 20, '#4a5560');
    flock('gulls', 22, 40, 70, '#f7fbf6');
    this.birds.count = n;
    this.birds.instanceMatrix.needsUpdate = true;
    if (this.birds.instanceColor) this.birds.instanceColor.needsUpdate = true;
    let boats = 0;
    if (has.has('boat')) {
      const from = Math.floor(N.length * 0.35), span = N.length - 6 - from;
      for (let i = 0; i < Math.min(12, r.villages.filter((v) => v.bridge).length) && span > 2; i++) {
        const at = from + ((i * span) / 12 + t * 0.5) % span, k = Math.floor(at), a = N[k]!, b = N[k + 1]!, f = at - k;
        q.setFromAxisAngle(new T.Vector3(0, 1, 0), -Math.atan2(b.y - a.y, b.x - a.x));
        m.compose(new T.Vector3(a.x + (b.x - a.x) * f, a.b + r.depth(a) + 1.3, a.y + (b.y - a.y) * f), q, one);
        this.boats.setMatrixAt(boats++, m);
      }
    }
    // Cattle stand about beside each village; one red kite goes up from each in the clear evening.
    let cows = 0, kites = 0;
    const clear = this.season.warm > 0.4 && this.season.rain < 0.1;
    r.villages.slice(0, 30).forEach((v, i) => {
      if (has.has('cattle') && i % 2 === 1) {
        const d = rng(Math.round(v.x * 3 + 1));
        for (let k = 0; k < 4 && cows < 60; k++) {
          const x = v.x + (d() - 0.5) * 50, y = v.y + 24 + d() * 16;
          if (r.chan[cellOf(x, y)] === r.stamps) continue;
          m.compose(new T.Vector3(x, sample(r.g, x, y) + 1.1, y), q.setFromAxisAngle(new T.Vector3(0, 1, 0), d() * 6.28), one);
          this.cattle.setMatrixAt(cows++, m);
        }
      }
      if (has.has('kites') && clear && i % 3 === 2) {
        const sway = Math.sin(t * 1.3 + i) * 3;
        m.compose(new T.Vector3(v.x + sway, sample(r.g, v.x, v.y) + 30 + (i % 5) * 4, v.y + sway), q.setFromAxisAngle(new T.Vector3(0, 0, 1), sway * 0.1), one);
        this.kites.setMatrixAt(kites++, m);
      }
    });
    this.cattle.count = cows;
    this.kites.count = kites;
    this.cattle.instanceMatrix.needsUpdate = this.kites.instanceMatrix.needsUpdate = true;
    this.boats.count = boats;
    this.boats.instanceMatrix.needsUpdate = true;
  }

  /** The water moves, and gathers on the side you lean to. */
  private ride(r: River, still: boolean) {
    const N = r.nodes, at = this.glints.geometry.attributes['position'] as T.BufferAttribute, p = at.array, t = still ? 0 : this.clock;
    const from = Math.max(0, N.length - 160), span = N.length - 3 - from;
    // As many strokes as there is water for: on a river a few paces long, hundreds would stand on it like a brush.
    const many = span < 2 ? 0 : Math.min(GLINTS, Math.round(span * 1.6));
    p.fill(0, many * 6);
    for (let k = 0; k < many; k++) {
      const s = from + ((k * 7.31 + t * (1.6 + (k % 5) * 0.12)) % span), i = Math.floor(s), f = s - i, a = N[i]!, b = N[i + 1]!;
      const tx = b.x - a.x, ty = b.y - a.y, m = Math.hypot(tx, ty) || 1, near = Math.max(0, 1 - (N.length - i) / 30);
      const off = a.w * (Math.sin(k * 12.9) * 0.34 + r.hand.lean * 0.28 * near);
      const x = a.x + tx * f - (ty / m) * off, y = a.y + ty * f + (tx / m) * off, z = a.b + r.depth(a) + 0.8, long = Math.min(2.5 + (k % 3) + (r.hand.pace > 0 ? 3 : 0), 0.8 + a.w * 0.3);
      p.set([x, z, y, x + (tx / m) * long, z, y + (ty / m) * long], k * 6);
    }
    at.needsUpdate = true;
  }

  /** Fewer dots on the screen, for a device that cannot keep up. */
  coarser() {
    const now = this.ren.getPixelRatio();
    if (now <= 1) return;
    this.ren.setPixelRatio(Math.max(1, now - 0.25));
    const size = this.ren.getSize(new T.Vector2());
    this.resize(size.x, size.y);
  }

  /** What the last picture cost the graphics card. */
  info() {
    return { triangles: this.ren.info.render.triangles, calls: this.ren.info.render.calls };
  }

  /** `dt` in seconds. With `still`, the view does not glide or swing. */
  draw(r: River, dt: number, still: boolean) {
    const h = r.head, tall = this.cam.aspect < 1;
    // The view swings toward the side that is leaned to, so that a lean is seen at once.
    this.side += ((still ? 0 : r.hand.lean) - this.side) * Math.min(1, dt * 3);
    // It rises as the river grows, and stays behind and above the front.
    const near = follow(r, tall, this.side);
    // Looking back: high over the front, far enough that the snow and every village are in one picture.
    const span = Math.max(500, h.x), e = this.lookingBack
      ? new T.Vector3(h.x + span * (tall ? 0.3 : 0.27), h.b + span * (tall ? 0.5 : 0.36), h.y * 0.3)
      : new T.Vector3(near.eye.x, near.eye.y, near.eye.z);
    const a = this.lookingBack ? new T.Vector3(h.x - span * (tall ? 0.34 : 0.36), h.b, 0) : new T.Vector3(near.aim.x, near.aim.y, near.aim.z);
    // Home: low over the whole length of it, upstream, to the snow.
    const fog = this.scene.fog as T.Fog;
    if (this.homeward >= 0) {
      const N = r.nodes, mid = Math.round((1 - this.homeward) * (N.length - 1)), part = N.slice(Math.max(0, mid - 20), mid + 21);
      const x = part.reduce((s, o) => s + o.x, 0) / part.length, y = part.reduce((s, o) => s + o.y, 0) / part.length, b = part.reduce((s, o) => s + o.b, 0) / part.length;
      e.set(x + 230, b + (tall ? 300 : 210), y * 0.7);
      a.set(x - 60, b, y * 0.7);
    }
    // Mist closes about you on the way, and opens at the top.
    const mist = this.homeward >= 0 ? Math.sin(Math.PI * this.homeward) : 0;
    fog.near = 1400 - 1250 * mist;
    fog.far = 5200 - 4200 * mist;
    // Evening comes slowly, never as a jump. The end is one long evening; until then the year turns like a day.
    this.dusk += (this.evening - this.dusk) * (this.placed ? Math.min(1, dt * 0.45) : 1);
    const now = light(r.year), soft = still ? 0.5 : 1;
    this.season = { bright: 1 - (1 - now.bright) * soft, warm: now.warm * soft, rain: now.rain * (1 - this.dusk), lamps: now.lamps };
    const gone = this.dusk, dim = (1 - this.season.bright) * (1 - gone), warm = this.season.warm * (1 - gone);
    this.drowsed += (this.drowsy - this.drowsed) * Math.min(1, dt * (this.drowsy ? 0.15 : 1.5));
    const night = Math.max(gone, dim * 0.75, this.drowsed * 0.9);
    this.sky.copy(country(h.x / L).air).lerp(new T.Color('#e6b98a'), warm * 0.45).lerp(SKY[1], night);
    (this.scene.fog as T.Fog).color.copy(this.sky);
    this.waterSkin.color.copy(WATER[0]).lerp(new T.Color('#f2d9b8'), warm * 0.7).lerp(WATER[1], night);
    this.seaSkin.color.copy(this.waterSkin.color);
    this.sun.intensity = 1.9 - 1.3 * night;
    this.hemi.intensity = 1.5 - 0.6 * night;
    this.sun.color.set('#fff4de').lerp(new T.Color('#ff9d63'), Math.max(gone, warm * 0.6));
    this.hemi.color.set('#dfe8ea').lerp(new T.Color('#7f9fc4'), night);
    const hour = this.season.lamps * (1 - gone);
    this.lampSkin.uniforms['night']!.value = Math.max(gone, hour * 0.9);
    this.lampSkin.uniforms['time']!.value = this.evening ? this.lampTime : hour ? 1e9 : -1;
    let at = r.walkerAt();
    // Every third year, at the hour of the lamps, they have caught you up: just behind the front, on your bank.
    const beside = !!at && this.evening === 0 && Math.floor(r.year) % 3 === 0 && this.season.lamps > 0.05 && r.nodes.length > 20;
    if (beside) {
      const a = r.nodes[r.nodes.length - 9]!, b = r.nodes[r.nodes.length - 8]!, m = Math.hypot(b.x - a.x, b.y - a.y) || 1, off = a.w * 0.5 + 9;
      at = { x: a.x - ((b.y - a.y) / m) * off, y: a.y + ((b.x - a.x) / m) * off };
    }
    this.lantern.visible = beside;
    this.walker.visible = !!at;
    this.walker.scale.setScalar((r.walker && r.year > r.walker.since + 8 ? 1.4 : 1) * (beside ? 1.6 : 1));
    if (at) this.walker.position.set(at.x, sample(r.g, at.x, at.y), at.y);
    // Rain falls round wherever you are looking.
    this.clock += dt;
    this.creatures(r, still);
    if (!still) this.fly(r, dt);
    this.ride(r, still);
    (this.rain.material as T.LineBasicMaterial).opacity = still ? 0 : 0.4 * this.season.rain;
    this.rain.position.set(h.x, h.b - ((this.clock * 160) % 40), h.y);
    const k = !this.placed ? 1 : Math.min(1, dt * (still ? 0.5 : this.lookingBack ? 0.7 : 1.8));
    this.placed = true;
    this.eye.lerp(e, k);
    this.aim.lerp(a, k);
    this.cam.position.copy(this.eye);
    // Never a crest of snow between you and your own water: the eye rises until the line to the front is free.
    const want = this.lookingBack || this.homeward >= 0 ? 0 : lift(groundOf(r), this.eye, toBeSeen(r));
    this.raised = k === 1 || want > this.raised ? want : this.raised + (want - this.raised) * Math.min(1, dt * 0.7);
    this.cam.position.y += this.raised;
    this.cam.lookAt(this.aim);
    // So that a measure can tell how much of a picture's light is the river's.
    this.water.visible = this.glints.visible = !document.body.classList.contains('nowater');
    this.ren.render(this.scene, this.cam);
  }
}
