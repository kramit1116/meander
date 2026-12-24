/** A plain picture of the valley: enough to feel the hand. The painted look is the next milestone. */
import * as T from 'three';
import { C, L, NX, NY, W, cellOf, longways, sample } from '../core/land.ts';
import { rng } from '../core/rng.ts';
import type { River, Node, Village } from '../core/river.ts';

const hex = (h: string) => new T.Color(h).toArray() as [number, number, number];
type RGB = [number, number, number];
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const DYES = ['#cf9b45', '#b8694f', '#5f7f93', '#7f9a55', '#e0c48c', '#8f5a4a', '#46696f'].map(hex);
const SNOW = hex('#eef0ea'), ROCK = hex('#868d87'), DRY = hex('#bba97c'), GREEN = hex('#7c9460'), SILT = hex('#d9bd90');

export class View {
  private readonly ren: T.WebGLRenderer;
  private readonly scene = new T.Scene();
  private readonly cam = new T.PerspectiveCamera(48, 1, 2, 7000);
  private readonly land = new T.BufferGeometry();
  private readonly pos = new Float32Array(NX * NY * 3);
  private readonly col = new Float32Array(NX * NY * 3);
  private readonly water: T.Mesh;
  private readonly huts: T.InstancedMesh;
  private readonly eye = new T.Vector3();
  private readonly aim = new T.Vector3();
  private side = 0;
  private placed = false;
  /** 0 follows the front; 1 looks back over the whole valley. */
  lookingBack = false;

  constructor(canvas: HTMLCanvasElement) {
    this.ren = new T.WebGLRenderer({ canvas, antialias: true });
    this.ren.setPixelRatio(Math.min(devicePixelRatio, 2));
    const sky = new T.Color('#dbd9ca');
    this.scene.background = sky;
    this.scene.fog = new T.Fog(sky, 900, 4200);
    const sun = new T.DirectionalLight('#fff4de', 1.9);
    sun.position.set(-0.4, 0.55, -0.7);
    this.scene.add(sun, new T.HemisphereLight('#dfe8ea', '#8a7f66', 1.5));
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
    this.water = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 }));
    this.water.frustumCulled = false;
    const sea = new T.Mesh(new T.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#cfe5e3' }));
    sea.position.set(L + 4440, -0.6, 0);
    this.huts = new T.InstancedMesh(new T.ConeGeometry(1, 1, 4).rotateY(Math.PI / 4), new T.MeshLambertMaterial({ color: '#a8603f' }), 1600);
    this.huts.frustumCulled = false;
    this.scene.add(ground, this.water, sea, this.huts);
  }

  resize(w: number, h: number) {
    this.ren.setSize(w, h, false);
    this.cam.aspect = w / h;
    this.cam.updateProjectionMatrix();
  }

  /** Repaint the ground, the water and the houses. Dear: a few times a second is enough. */
  paint(r: River) {
    const { pos, col } = this, base = r.land.height;
    for (let k = 0; k < NX * NY; k++) {
      const x = Math.floor(k / NY) * C, z = r.g[k]!, u = Math.min(x / L, 1);
      pos[k * 3] = x;
      pos[k * 3 + 1] = z;
      pos[k * 3 + 2] = (k % NY) * C - W / 2;
      let c = mix(GREEN, DRY, T.MathUtils.clamp((z - (longways(u) + 14)) / 45, 0, 1));
      c = mix(c, ROCK, T.MathUtils.clamp((z - 190) / 90, 0, 1));
      c = mix(c, SNOW, T.MathUtils.clamp((z - 330) / 50, 0, 0.95));
      const born = r.course[k]!;
      if (born >= 0) c = mix(SILT, mix(DYES[Math.floor(born / 420) % 7]!, c, 0.42), T.MathUtils.clamp((r.t - born) / 60, 0, 1));
      else if (base[k]! - z > 1.5 && z > 60) c = mix(c, ROCK, 0.5);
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
    this.paintHuts(r);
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
    strip(bed, (i) => bed[i]!.b + r.depth(bed[i]!) + 0.5, hex('#cfe5e3'));
    for (const lake of r.lakes) if (lake.V > lake.V0 * 0.1) strip(lake.pts, (i) => lake.pts[i]!.z + 0.2, hex('#9bbab6'));
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(K, 3));
    g.setIndex(I);
    this.water.geometry.dispose();
    this.water.geometry = g;
  }

  private paintHuts(r: River) {
    const m = new T.Matrix4();
    let n = 0;
    for (const v of r.villages as Village[]) {
      const g = rng(Math.round(v.x * 31 + v.y));
      for (let i = 0; i < Math.round(v.homes) && n < 1600; i++) {
        const a = g() * 6.28, d = 4 + Math.sqrt(g()) * 17, x = v.x + Math.cos(a) * d, y = v.y + Math.sin(a) * d, s = 0.8 + g() * 0.5;
        if (r.chan[cellOf(x, y)] === r.stamps) continue;
        m.makeScale(3 * s, 4 * s, 3 * s).setPosition(x, sample(r.g, x, y) + 1.8 * s, y);
        this.huts.setMatrixAt(n++, m);
      }
    }
    this.huts.count = n;
    this.huts.instanceMatrix.needsUpdate = true;
  }

  /** `dt` in seconds. With `still`, the view does not glide or swing. */
  draw(r: River, dt: number, still: boolean) {
    const h = r.head, tall = this.cam.aspect < 1;
    // The view swings toward the side that is leaned to, so that a lean is seen at once.
    this.side += ((still ? 0 : r.hand.lean) - this.side) * Math.min(1, dt * 3);
    // It rises as the river grows, and stays behind and above the front, looking over it into what comes.
    const grown = h.x / L, back = (tall ? 120 : 150) + grown * 70, up = (tall ? 170 : 115) + grown * 60;
    const e = this.lookingBack
      ? new T.Vector3(h.x + (tall ? 380 : 220), h.b + (tall ? 380 : 250), h.y * 0.4)
      : new T.Vector3(h.x - back, h.b + up, h.y - this.side * 22);
    const a = this.lookingBack ? new T.Vector3(h.x - 720, h.b + 40, 0) : new T.Vector3(h.x + (tall ? 60 : 90), h.b, h.y + this.side * 34);
    const k = !this.placed ? 1 : Math.min(1, dt * (still ? 0.5 : 1.8));
    this.placed = true;
    this.eye.lerp(e, k);
    this.aim.lerp(a, k);
    this.cam.position.copy(this.eye);
    this.cam.lookAt(this.aim);
    this.ren.render(this.scene, this.cam);
  }
}
