// Every machine in the desert: the one being driven, and the ones waiting in the garages.
import * as THREE from './three.module.min.js';
import { Truck } from './physics.js';
import { Damage } from './damage.js';
import { makeTruck } from './truck.js';
// the same skin with far fewer triangles, for shadows and for machines a long way off: points that share a small cell become one.
// Only the index list is new, so dents and missing panels carry over by themselves.
export function coarse(g, cell) {
  const I = g.index?.array, p = g.attributes.position; if (!I || I.length < 2400) return g; const P = p.array, n = p.count, rep = new Uint32Array(n), map = new Map(), q = v => Math.round(v / cell) + 2048; for (let i = 0; i < n; i++) { const k = (q(P[i * 3]) * 4096 + q(P[i * 3 + 1])) * 4096 + q(P[i * 3 + 2]); let r = map.get(k); if (r === undefined) map.set(k, r = i); rep[i] = r; }
  const out = [], seen = new Set(); for (let i = 0; i < I.length; i += 3) { const a = rep[I[i]], b = rep[I[i + 1]], c = rep[I[i + 2]]; if (a === b || b === c || a === c) continue; const l = Math.min(a, b, c), h = Math.max(a, b, c), k = (l * 65536 + (a + b + c - l - h)) * 65536 + h; if (n < 65536) { if (seen.has(k)) continue; seen.add(k); } out.push(a, b, c); }
  if (out.length > I.length * .8) return g; const o = new THREE.BufferGeometry(); o.attributes = g.attributes; o.setIndex(n > 65535 ? new THREE.BufferAttribute(new Uint32Array(out), 1) : new THREE.BufferAttribute(new Uint16Array(out), 1)); return o;
}
export class Fleet {
  constructor(o) { Object.assign(this, o); this.list = []; this.cur = null; this.sp = new THREE.Sphere(); this.fr = new THREE.Frustum(); this.pm = new THREE.Matrix4(); }
  add(id, spec, model, tr = new Truck(this.world, spec)) {
    const dmg = new Damage(model, tr, this.dust, this.sound, this.scene, this.world), c = { id, spec, model, tr, dmg, name: spec?.ar || 'ذيب', dirt: .05, hull: 100, own: 0, awake: 3, vis: true, home: null, ps: tr.wh.map(() => ({})), len: spec ? (spec.front - spec.rear) / 2 : 2.65 };
    tr.dmg = dmg; tr.car = c; model.root.matrixAutoUpdate = false; model.root.traverse(q => { q.frustumCulled = false; }); model.onMesh = this.addSwap; this.addSwap(model.root); this.scene.add(model.root); this.list.push(c); this.sound?.voice?.(id); if (!this.cur) this.cur = c; return c;
  }
  // brought in while the game is already running, a piece at a time
  async load(id, spec, get) { const [json, im] = await Promise.all([get(`c_${id}.json`), get(`d_${id}.${spec.tex || 'png'}`)]); const t = new THREE.Texture(im); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; return this.add(id, spec, await makeTruck(json, t, spec)); }
  park(c, x, z, yaw) { c.home = { x, z, yaw }; c.tr.place(x, z, yaw); c.tr.off = true; c.awake = 2.5; }
  solids(x, z, r, self, out) {
    for (const c of this.list) { const t = c.tr; if (t === self || c.ghost && self?.S) continue; const dx = t.p[0] - x, dz = t.p[2] - z; if (dx * dx + dz * dz > (r + 3.2) ** 2) continue; const B = t.S.box[0], M = t.M, l = Math.hypot(M[2], M[8]) || 1, s = M[2] / l, k = M[8] / l, m = (B[3] + B[4]) / 2 - t.P.com[2], up = Math.abs(M[4]) > .6; out.push({ x: t.p[0] + M[2] * m, z: t.p[2] + M[8] * m, c: k, s, hx: up ? B[0] - .03 : .95, hz: (B[4] - B[3]) / 2 - .03, y0: t.p[1] - .5, y1: t.p[1] + (up ? B[2] - t.P.com[1] : .9), tr: t, car: c }); }
    return out;
  }
  // machines nobody is driving roll to a stop, settle on their springs and then sleep
  frame(dt, cur) {
    for (const c of this.list) { if (c.mate) continue; if (c === cur) { c.awake = 3; continue; } if (c.awake <= 0) { if (c.dmg.loose.length) c.dmg.debris(dt); continue; } const t = c.tr, i = t.in; i.gas = i.brake = i.steer = 0; i.hand = 1; i.wheel = false; t.off = true; t.frame(dt); c.dmg.frame(dt); const e = Math.hypot(...t.v) + Math.hypot(...t.o); if (e > .12) c.awake = Math.max(c.awake, 1.2); c.awake -= dt; if (c.awake <= 0) { t.v = [0, 0, 0]; t.o = [0, 0, 0]; } }
  }
  matrix(c) { const t = c.tr, M = t.M, r = c.model.root.matrix, C = t.P.com, o = t.dir(-C[0], -C[1], -C[2]); r.set(M[0], M[1], M[2], t.p[0] + o[0], M[3], M[4], M[5], t.p[1] + o[1], M[6], M[7], M[8], t.p[2] + o[2], 0, 0, 0, 1); c.model.root.matrixWorldNeedsUpdate = true; }
  pose(cam, cur) {
    this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.fr.setFromProjectionMatrix(this.pm); for (const c of this.list) {
      const t = c.tr; if (c === cur || c.awake > 0 || !c.still) { this.matrix(c); const R = t.P.R; for (let i = 0; i < 4; i++) { const w = t.wh[i], p = c.ps[i]; p.y = .385 + w.s; p.steer = w.steer; p.spin = w.spin; p.cam = w.cam; p.ox = w.ox; p.oz = w.oz; p.rf = w.flat && w.on ? .262 : w.flat ? .36 : w.on ? R + .001 - Math.min(.03, w.load / 260000) : .5; } c.model.pose(c.ps); c.model.turn?.(-t.st / .645 * this.lock * Math.PI / 180, Math.abs(t.off ? 0 : t.speed)); c.still = c.awake <= 0; }
      if (c !== cur) c.model.uni.uDirt.value = c.dirt; const d = c.d = Math.hypot(t.p[0] - cam.position.x, t.p[2] - cam.position.z); this.sp.center.set(t.p[0], t.p[1], t.p[2]); this.sp.radius = 3.4; c.vis = c === cur || !c.hide && d < (c.site && !c.used ? 105 : 260) && this.fr.intersectsSphere(this.sp); c.model.root.visible = c.vis; const far = c !== cur && d > 34; if (far !== !!c.far) { c.far = far; c.model.root.traverse(m => { if (m.isMesh && m.userData.lo) m.geometry = far ? m.userData.lo : m.userData.hi; }); }
    }
  }
}
