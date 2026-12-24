/** A plain picture of the valley: enough to feel the hand. The painted look is the next milestone. */
import * as T from 'three';
import { C, L, NX, NY, W, cellOf, longways, sample } from '../core/land.ts';
import { rng } from '../core/rng.ts';
import type { River, Node, Village } from '../core/river.ts';

const hex = (h: string) => new T.Color(h).toArray() as [number, number, number];
type RGB = [number, number, number];
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const DYES = ['#cf9b45', '#b8694f', '#5f7f93', '#7f9a55', '#e0c48c', '#8f5a4a', '#46696f'].map(hex);
const SNOW = hex('#eef0ea'), ROCK = hex('#868d87'), DRY = hex('#bba97c'), GREEN = hex('#7c9460'), SILT = hex('#d9bd90'), FIELDS = [hex('#d4b54a'), hex('#8fa84f')];
/** By day the river is the lightest thing in the picture; at evening it keeps the last of the sky. */
const SKY = [new T.Color('#c9d0c4'), new T.Color('#2b3f4e')] as const, WATER = [new T.Color('#e4f6f4'), new T.Color('#c9a98e')] as const;
const TREES = 9000, HUTS = 1600;

export class View {
  private readonly ren: T.WebGLRenderer;
  private readonly scene = new T.Scene();
  private readonly cam = new T.PerspectiveCamera(48, 1, 2, 7000);
  private readonly land = new T.BufferGeometry();
  private readonly pos = new Float32Array(NX * NY * 3);
  private readonly col = new Float32Array(NX * NY * 3);
  private readonly water: T.Mesh;
  private readonly huts: T.InstancedMesh;
  private readonly trees: T.InstancedMesh;
  private readonly sun = new T.DirectionalLight('#fff4de', 1.9);
  private readonly hemi = new T.HemisphereLight('#dfe8ea', '#8a7f66', 1.5);
  private readonly sky = SKY[0].clone();
  private readonly waterSkin = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 });
  private readonly seaSkin = new T.MeshBasicMaterial({ color: WATER[0] });
  private readonly lampSkin: T.ShaderMaterial;
  private readonly lamps: T.Points;
  private dusk = 0;
  /** How much of the evening has come, 0 to 1. */
  evening = 0;
  /** Seconds into the tune of the whole river: a lamp is lit when its moment has come. */
  lampTime = -1;
  private readonly eye = new T.Vector3();
  private readonly aim = new T.Vector3();
  private side = 0;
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
    const index = new Uint32Array((NX - 1) * (NY - 1) * 6);
    for (let i = 0, k = 0; i < NX - 1; i++) {
      for (let j = 0; j < NY - 1; j++) {
        const a = i * NY + j;
        index.set([a, a + 1, a + NY, a + 1, a + NY + 1, a + NY], k);
        k += 6;
      }
    }
    this.land.setAttribute('position', new T.BufferAttribute(this.pos, 3));
    this.land.setAttribute('color', new T.BufferAttribute(this.col, 3));
    this.land.setIndex(new T.BufferAttribute(index, 1));
    const ground = new T.Mesh(this.land, new T.MeshLambertMaterial({ vertexColors: true }));
    ground.frustumCulled = false;
    this.water = new T.Mesh(new T.BufferGeometry(), this.waterSkin);
    this.water.frustumCulled = false;
    const sea = new T.Mesh(new T.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2), this.seaSkin);
    sea.position.set(L + 4440, -0.6, 0);
    this.huts = new T.InstancedMesh(new T.ConeGeometry(1, 1, 4).rotateY(Math.PI / 4), new T.MeshLambertMaterial({ color: '#a8603f' }), HUTS);
    // A tree is one round dab.
    this.trees = new T.InstancedMesh(new T.IcosahedronGeometry(1, 0), new T.MeshLambertMaterial({ color: '#4f6e45', flatShading: true }), TREES);
    this.huts.frustumCulled = this.trees.frustumCulled = false;
    this.lampSkin = new T.ShaderMaterial({
      uniforms: { time: { value: -1 }, night: { value: 0 }, size: { value: 1 } },
      transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      vertexShader: 'attribute float when;uniform float time;uniform float size;varying float on;void main(){on=clamp((time-when)*2.5,0.,1.);vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=size*clamp(6500./-p.z,7.,34.)*(1.+.8*on*exp(-max(time-when,0.)));}',
      fragmentShader: 'uniform float night;varying float on;void main(){float d=length(gl_PointCoord-.5)*2.;float a=(exp(-d*d*20.)*1.3+exp(-d*d*4.)*.35)*(1.-smoothstep(.8,1.,d));gl_FragColor=vec4(vec3(1.,.66,.30)*a*night*on,1.);}',
    });
    this.lamps = new T.Points(new T.BufferGeometry(), this.lampSkin);
    this.lamps.frustumCulled = false;
    this.scene.add(ground, this.water, sea, this.trees, this.huts, this.lamps);
  }

  resize(w: number, h: number) {
    this.ren.setSize(w, h, false);
    this.cam.aspect = w / h;
    this.cam.updateProjectionMatrix();
    this.lampSkin.uniforms['size']!.value = this.ren.getPixelRatio() * Math.min(1.4, Math.max(0.7, h / 800));
  }

  /** Repaint the ground, the water and the houses. Dear: a few times a second is enough. */
  paint(r: River, lampMoments?: Map<Village, number>) {
    const { pos, col } = this, base = r.land.height, fields = this.fields(r);
    for (let k = 0; k < NX * NY; k++) {
      const x = Math.floor(k / NY) * C, z = r.g[k]!, u = Math.min(x / L, 1);
      pos[k * 3] = x;
      pos[k * 3 + 1] = z;
      pos[k * 3 + 2] = (k % NY) * C - W / 2;
      let c = mix(GREEN, DRY, T.MathUtils.clamp((z - (longways(u) + 14)) / 45, 0, 1));
      c = mix(c, ROCK, T.MathUtils.clamp((z - 190) / 90, 0, 1));
      c = mix(c, SNOW, T.MathUtils.clamp((z - 330) / 50, 0, 0.95));
      const born = r.course[k]!;
      if (born >= 0) c = mix(SILT, mix(DYES[Math.floor(born / 420) % 7]!, c, 0.22), T.MathUtils.clamp((r.t - born) / 60, 0, 1));
      else if (base[k]! - z > 1.5 && z > 60) c = mix(c, ROCK, 0.5);
      const f = fields.get(k);
      if (f) c = mix(c, f, 0.78);
      // Faint contour lines, so that the shape of the land can be read.
      const line = 1 - 0.1 * Math.max(0, 1 - Math.abs((((z / 12) % 1) + 1) % 1 - 0.5) * 9);
      col[k * 3] = c[0] * line;
      col[k * 3 + 1] = c[1] * line;
      col[k * 3 + 2] = c[2] * line;
    }
    this.land.attributes['position']!.needsUpdate = true;
    this.land.attributes['color']!.needsUpdate = true;
    this.land.computeVertexNormals();
    this.paintWater(r);
    this.paintHuts(r, lampMoments);
    this.paintTrees(r, fields);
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
    const strip = (n: readonly { x: number; y: number; w: number }[], lift: (i: number) => number, tint: RGB) => {
      const s = P.length / 3;
      n.forEach((o, i) => {
        const a = n[Math.max(0, i - 1)]!, b = n[Math.min(n.length - 1, i + 1)]!, m = Math.hypot(b.x - a.x, b.y - a.y) || 1, h = Math.max(o.w * 0.5, 3.2), z = lift(i);
        P.push(o.x + ((b.y - a.y) / m) * h, z, o.y - ((b.x - a.x) / m) * h, o.x - ((b.y - a.y) / m) * h, z, o.y + ((b.x - a.x) / m) * h);
        K.push(...tint, ...tint);
        if (i) {
          const k = s + i * 2;
          I.push(k - 2, k - 1, k, k - 1, k + 1, k);
        }
      });
    };
    const bed: Node[] = r.nodes;
    // Just over the bank: the grid of the ground is coarser than a young river, and would show through it.
    strip(bed, (i) => bed[i]!.b + r.depth(bed[i]!) + 0.5, [1, 1, 1]);
    for (const lake of r.lakes) if (lake.V > lake.V0 * 0.1) strip(lake.pts, (i) => lake.pts[i]!.z + 0.2, [0.74, 0.8, 0.8]);
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(K, 3));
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

  /** `dt` in seconds. With `still`, the view does not glide or swing. */
  draw(r: River, dt: number, still: boolean) {
    const h = r.head, tall = this.cam.aspect < 1;
    // The view swings toward the side that is leaned to, so that a lean is seen at once.
    this.side += ((still ? 0 : r.hand.lean) - this.side) * Math.min(1, dt * 3);
    // It rises as the river grows, and stays behind and above the front, looking over it into what comes.
    const grown = h.x / L, back = (tall ? 120 : 150) + grown * 70, up = (tall ? 170 : 115) + grown * 60;
    // Looking back: high over the front, far enough that the snow and every village are in one picture.
    const span = Math.max(500, h.x), e = this.lookingBack
      ? new T.Vector3(h.x + span * (tall ? 0.3 : 0.27), h.b + span * (tall ? 0.5 : 0.36), h.y * 0.3)
      : new T.Vector3(h.x - back, h.b + up, h.y - this.side * 22);
    const a = this.lookingBack ? new T.Vector3(h.x - span * (tall ? 0.34 : 0.36), h.b, 0) : new T.Vector3(h.x + (tall ? 60 : 90), h.b, h.y + this.side * 34);
    // Evening comes slowly, never as a jump.
    this.dusk += (this.evening - this.dusk) * (this.placed ? Math.min(1, dt * 0.45) : 1);
    const night = this.dusk;
    this.sky.copy(SKY[0]).lerp(SKY[1], night);
    (this.scene.fog as T.Fog).color.copy(this.sky);
    this.waterSkin.color.copy(WATER[0]).lerp(WATER[1], night);
    this.seaSkin.color.copy(this.waterSkin.color);
    this.sun.intensity = 1.9 - 1.3 * night;
    this.hemi.intensity = 1.5 - 0.6 * night;
    this.sun.color.set('#fff4de').lerp(new T.Color('#ff9d63'), night);
    this.hemi.color.set('#dfe8ea').lerp(new T.Color('#7f9fc4'), night);
    this.lampSkin.uniforms['night']!.value = night;
    this.lampSkin.uniforms['time']!.value = this.lampTime;
    const k = !this.placed ? 1 : Math.min(1, dt * (still ? 0.5 : this.lookingBack ? 0.7 : 1.8));
    this.placed = true;
    this.eye.lerp(e, k);
    this.aim.lerp(a, k);
    this.cam.position.copy(this.eye);
    this.cam.lookAt(this.aim);
    this.ren.render(this.scene, this.cam);
  }
}
