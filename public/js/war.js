// What a blow does: to the machines, which can burn out and be put right again, and to the two people, who can fall and come back fifty metres away.
import { LOAD, ARSENAL, HD } from './man.js';
import { say } from './lang.js';
import { Fall } from './fall.js';
import { seatOf } from './foot.js';
import { CARS } from './net.js';
import { FOE } from './army.js';
const $ = id => document.getElementById(id), R = Math.random, cl = (x, a, b) => x < a ? a : x > b ? b : x, len = a => Math.hypot(a[0], a[1], a[2]), nrm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, r2 = a => a.map(v => Math.round(v * 100) || 0), un = (a, i) => [a[i] / 100, a[i + 1] / 100, a[i + 2] / 100];
const HIT = 1, BOOM = 2, FLY = 3, DOWN = 4, FIX = 5, RAM = 8, SEEN = { hit: HIT, boom: BOOM, fly: FLY, down: DOWN, fix: FIX };
export class War {
  constructor(o) {
    Object.assign(this, o); this.hp = 100; this.dead = false; this.t = 0; this.rest = 9; this.red = 0; this.kills = 0; this.pools = []; const { boom, guns, net } = this;
    boom.onBoom = (P, k, c, foe) => net.emit(BOOM, k + (foe ? 10 : 0), ...r2(c ? c.tr.local(P) : P), c ? CARS.indexOf(c.id) : -1, c?.own || 0); boom.onCar = (c, a, P, d, o) => this.hurtCar(c, a, P, o.by); boom.onMan = (P, k, far, o) => this.near(P, k, far, o); guns.onHull = (c, a, P, by) => this.hurtCar(c, a, P, by); guns.onLaunch = (k, o, d) => net.emit(FLY, k === 'rk' ? 1 : 0, ...r2(o), ...d.map(v => Math.round(v * (k === 'rk' ? 1e4 : 100))));
    guns.onMan = (f, G, part, P, d) => { if (!f.m) return; const dmg = Math.round(G.hurt * (part === 'head' ? 3.2 : part === 'limb' ? .62 : 1)); net.emit(HIT, f.m.code || 0, dmg, ...r2(P), ...d.map(v => Math.round(v * 1000)), ARSENAL.indexOf(this.man.gun), part === 'head' ? 1 : 0); this.stainMan(f.m.man, P, G.hurt); };
    // everyone a round can meet: the others for what we fire, and us as well for what they fire
    guns.folk = opt => { const L = []; for (const m of this.mates.list) { if (!m.s || m === opt.by) continue; const st = m.s.mode; if (st === 1 && m.car) L.push({ m, q: m.man, seat: { c: m.car, p: this.sat(m.car, 0) } }); else if (st === 5) { const c = this.mates.hostCar(m); if (c) L.push({ m, q: m.man, seat: { c, p: this.sat(c, m.s.seat) } }); } else if (m.foot && m.man && st !== 4 && m.man.root.visible) L.push({ m, q: m.man }); } if (opt.by && !opt.skipMan && !this.dead) { if (this.foot.on) L.push({ q: this.man }); } return L; };
    net.onEvent = (m, e) => this.told(m, e);
  }
  sat(c, i) { const s = seatOf(c, i); return [s[0], s[1], s[2]]; }
  stainMan(q, P, h) { if (q && !q.dead) q.wound(P, .05 + h * .0007); }
  mine(c) { return !c.mate && (c === this.own() || c.used || c.own !== 0); }
  /* ---------- machines ---------- */
  hurtCar(c, a, P, by) {
    if (!c || c.mate || a <= 0) return; if (c.wreck) return; c.hull -= a; c.awake = Math.max(c.awake, 2); if (a > 6) c.by = by === undefined ? null : by; if (c.hull <= 0) { this.wreck(c, by); return; }
    if (c.hull < 32 && !c.lit) { c.lit = true; c.fuse = 7.5; this.boom.burn(c, 60); if (c === this.car() && (!this.foot.on || this.riding())) this.toast('السيارة تحترگ، انزل منها!', 2600); }
  }
  // it goes up
  wreck(c, by, told) {
    if (c.wreck) return; const t = c.tr, P = t.pt(0, .75, .3); c.wreck = true; c.lit = false; c.hull = 0; c.wt = performance.now(); c.dmg.blow(!!c.mate && c.mate.car === c); c.awake = 12; c.still = false; if (!c.mate) { t.v[1] += 4.6 + R() * 1.6; t.v[0] += (R() - .5) * 2; t.v[2] += (R() - .5) * 2; t.o[0] += (R() - .5) * 3.4; t.o[2] += (R() - .5) * 3.8; t.o[1] += (R() - .5) * 1.6; t.off = true; } this.boom.burst(P, 2, { self: c, by }); this.boom.burn(c, 30); if (!told) this.net.emit(BOOM, 2, ...r2(P), CARS.indexOf(c.id), c.own || 0);
  }
  // a name for each place that is the same on every phone
  key(s) { let h = 7; for (const c of s.name) h = h * 31 + c.charCodeAt(0) & 0xffffff; return h; }
  // something heavy came down on whoever stood there
  crushed(b, P, v) { const s = Math.hypot(...v); if (b.m < 25 || !(v[1] < -2.2 || s > 7)) return; if (this.foot.on && !this.dead && !this.foot.mount) { const m = this.man, dx = m.p[0] - P[0], dz = m.p[2] - P[2], dy = P[1] - m.p[1]; if (Math.hypot(dx, dz) < b.rad * .7 + .3 && dy > -.2 && dy < 2.1 + b.rad && !(b.hitMe > this.now())) { b.hitMe = this.now() + 600; const l = s || 1; this.hurt(Math.min(130, b.m * s * .085), { k: 'wall', P: [m.p[0], m.p[1] + 1.4, m.p[2]], dir: v.map(q => q / l), push: Math.min(5, b.m * s / 260) }); } } this.army?.crush(b, P, v, s); }
  now() { return performance.now(); }
  mended(c) { this.boom.douse(c); c.wreck = c.lit = false; c.hull = 100; }
  /* ---------- people ---------- */
  me() { return this.foot.on ? this.man.p : this.car().tr.p; }
  // an explosion somewhere near
  near(P, kind, far, o) {
    if (!this.playing()) return; const c = this.car(), inside = !this.foot.on; if (inside) { if (o.self === c) this.fall({ by: o.by, k: 'car', P, dir: [R() - .5, 1, R() - .5], push: 5.5 }); else { const d = Math.hypot(P[0] - c.tr.p[0], P[1] - c.tr.p[1], P[2] - c.tr.p[2]); if (d < far) this.red = Math.max(this.red, .3); } return; }
    if (this.dead || this.foot.mount) return; const m = this.man, B = [m.p[0], m.p[1] + (m.prone ? .3 : 1.0), m.p[2]], v = [B[0] - P[0], B[1] - P[1], B[2] - P[2]], d = len(v); if (d > far) return; const u = nrm(v), Q = [P[0] + u[0] * .3, P[1] + u[1] * .3 + .25, P[2] + u[2] * .3], w = this.guns.cast(Q, nrm([B[0] - Q[0], B[1] - Q[1], B[2] - Q[2]]), d, { view: 1 }), open = w.k === 'none' || w.k === 'ground' || w.t > d - .9 ? 1 : .12, k = 1 - d / far, dmg = [165, 230, 260, 420, 360, 46, 300, 620, 1300][kind] * Math.pow(k, 1.35) * open * (o.by?.foe ? .8 : 1); this.foot.shake += .35 * k; if (dmg > 3) this.hurt(dmg, { by: o.by, k: ['gr', 'rl', 'car', 'car', 'car', 'rl', 'c4', 'car', 'car'][kind], P: [B[0] - u[0] * .15, B[1] - u[1] * .1, B[2] - u[2] * .15], dir: nrm([u[0], u[1] + .75, u[2]]), push: 3 + 7.5 * k });
  }
  hurt(dmg, o) { if (this.dead || !this.playing()) return; this.hp -= dmg; this.rest = 0; this.red = Math.min(1, this.red + .25 + dmg * .012); this.sound.smack(cl(.4 + dmg / 90, 0, 1)); if (this.foot.on) this.foot.shake += Math.min(.05, dmg * .0009); if (this.hp <= 0) this.fall(o); }
  fall(o) {
    if (this.dead) return; const m = this.man, f = this.foot; let v = [...m.v], body = [0, 0, 0]; if (!f.on || f.trip) { const c = f.trip?.c || this.car(); v = [...c.tr.v]; if (f.trip) f.trip = null; if (!f.on) f.eject(); document.body.classList.remove('trip'); m.pose(.016); m.W = null; }
    this.dead = m.dead = true; this.hp = 0; this.t = 0; f.st.k = 0; f.sight(false); this.guns.trigger(false); m.thr = 0; const D = o.dir || [0, 0, 1], push = o.push || 0; if (push) body = D.map(q => q * push); const P = o.P && Math.hypot(o.P[0] - m.p[0], o.P[2] - m.p[2]) < 1.6 ? o.P : m.world([0, 1.25, .1]), imp = D.map(q => q * (push ? 2 : o.k === 'sn' ? 8 : 5));
    m.rag = new Fall(m, this.world, [v[0], m.vy || 0, v[2]], P, imp, body); if (o.P && !push) m.wound(P, .11); else for (let i = 0; i < 4; i++) m.wound(m.world([(R() - .5) * .4, .5 + R() * 1.1, .12]), .07 + R() * .07); this.guns.bleed(P, D, 2.2); this.pools.push({ q: m, t: 0, n: 0 }); this.sound.smack(1); this.net.emit(DOWN, o.by?.code || 0, Math.max(-1, ARSENAL.indexOf(o.k)), ...r2(P), ...D.map(q => Math.round(q * 1000)), Math.round(push * 10), ...r2([v[0], m.vy || 0, v[2]]));
    $('dieW').textContent = o.k === 'wall' ? say('وگعت عليك البناية') : o.by?.foe ? say('قتلك جندي') : o.by ? say('قتلك {0}', this.net.name(o.by)) : o.k === 'car' ? say('انفجرت بيك السيارة') : o.k ? say('فجّرت نفسك') : say('وگعت'); document.body.classList.add('dead');
  }
  // a clear, fairly level place about fifty metres off, and not on top of anyone
  spot(p, D = 50) {
    this.look({ p: [p[0], 0, p[2]] }); const W = this.world; let best = null, bs = 1e9; for (let i = 0; i < 40; i++) { const a = R() * 6.283, d = D, x = p[0] + Math.sin(a) * d, z = p[2] + Math.cos(a) * d, h = (i, j) => W.height(x + i, z + j); let k = (Math.abs(h(1.5, 0) - h(-1.5, 0)) + Math.abs(h(0, 1.5) - h(0, -1.5))) * 2 + R() * .3; if (W.solids(x, z, 2.4, null).length) k += 30; for (const b of this.army?.B || []) if (!b.cleared && b.d < 200) k += Math.max(0, b.s.R + 45 - Math.hypot(x - b.s.x, z - b.s.z)) * .12; W.near(x, z, s => { if (s[3] > .25 && Math.hypot(s[0] - x, s[2] - z) < s[3] + 1.2) k += 12; }, true); for (const m of this.mates.list) { const q = m.s && (m.foot ? m.s.m.p : m.s.p); if (q && Math.hypot(q[0] - x, q[2] - z) < 34) k += 8; } if (k < bs) { bs = k; best = [x, z]; } } return best;
  }
  rise() {
    const m = this.man, f = this.foot, p = [...m.p], s = this.spot(p); m.dead = this.dead = false; m.rag = null; m.clean(); f.stand(); const yaw = Math.atan2(p[0] - s[0], p[2] - s[1]); m.place(s[0], s[1], yaw); m.look = yaw; f.near = null; f.bl = null; f.py = m.p[1] + 1.5; this.hp = 100; this.red = 0; this.rest = 9; this.onBack?.(); m.ammo = { ...LOAD.ammo }; m.res = { ...LOAD.res }; f.panel(); document.body.classList.remove('dead'); this.onRise?.(); this.toast('رجعت، على بعد 50 متر', 2200);
  }
  update(dt) {
    this.rest += dt; if (!this.dead && this.hp < 100 && this.rest > 5) this.hp = Math.min(100, this.hp + dt * 12); this.red = Math.max(0, this.red - dt * 1.1); if (this.dead) { this.t += dt; if (this.t > 5) this.rise(); }
    for (let i = this.pools.length; i--;) { const b = this.pools[i], q = b.q; b.t += dt; if (b.t > 7 || !q.dead) { this.pools.splice(i, 1); continue; } if (b.t > .9 && b.t > .9 + b.n * .20) { const P = q.world(q.B[b.n & 1 ? 3 : 1].P), s = Math.sqrt(b.n / 30) * .42, a = b.n * 2.4; if (P[1] - this.world.height(P[0], P[2]) < .8) this.guns.stain(P[0] + Math.cos(a) * s, P[2] + Math.sin(a) * s, .16 + R() * .12); b.n++; } }
    for (const c of this.fleet.list) if (c.lit && !c.mate && !c.wreck && (c.fuse -= dt) <= 0) this.wreck(c, c.by); const lo = cl(1 - this.hp / 100, 0, 1), k = this.dead ? .85 : cl(this.red * .8 + (this.hp < 45 ? lo * .55 : 0), 0, .9); if (Math.abs(k - (this.sk ?? -1)) > .015) { this.sk = k; $('red').style.opacity = k.toFixed(2); } const h = Math.ceil(this.foot.mount && !this.dead ? this.foot.mount.v.hp : this.hp); if (h !== this.sh) { this.sh = h; $('hpB').style.transform = `scaleX(${cl(h / 100, 0, 1)})`; $('hp').classList.toggle('low', h < 40); $('hp').classList.toggle('hurt', h < 100); }
  }
  /* ---------- news from the others ---------- */
  told(m, e) {
    if (e[1] === 15) { this.sites.line.told(e); return; } if (e[1] > 9) { this.steel?.told(m, e); return; } if (e[1] > 5 && e[1] !== RAM) { this.army?.told(m, e); return; } if (e[1] === RAM && e.length === 9) { const s = this.sites.list.find(q => (q.key ??= this.key(q)) === e[2]); if (s?.ready) this.ruin.rammed(s, e.slice(3)); return; } const foe = e[1] === BOOM && e[2] > 9; if (foe) e = [e[0], e[1], e[2] - 10, ...e.slice(3)];
    const n = e.length, q = m.man; if (e[1] === HIT && n === 12) { const P = un(e, 4), d = [e[7] / 1000, e[8] / 1000, e[9] / 1000], g = ARSENAL[e[10]] || 'ak', dmg = cl(e[3], 0, 400); if (e[2] === this.net.code) { this.guns.bleed(P, d, 1.2); if (this.foot.on) this.stainMan(this.man, P, dmg); this.hurt(dmg, { by: m, k: g, P, dir: d }); } else { const o = this.mates.list.find(x => x.code === e[2]); if (o) { this.guns.bleed(P, d, 1, true); this.stainMan(o.man, P, dmg); } } }
    else if (e[1] === BOOM && n === 8) { const P = un(e, 3), k = e[2] > 5 ? cl(e[2], 6, 8) : cl(e[2], 0, 4); if (k > 2) { if (k === 6) this.steel?.gone(P); this.boom.burst(P, k, { by: m }); return; } if (k === 2) { const c = this.fleet.list.find(c => c.id === CARS[e[6]] && (c.own || 0) === e[7]); if (c) { if (!c.wreck) this.wreck(c, m, true); } else this.boom.burst(P, 2, { by: m }); return; } const L = this.boom.shots, i = L.findIndex(s => (foe ? s.by?.foe : s.by === m) && !s.own && s.k === (k ? 'rk' : 'gr')), dir = i >= 0 && k ? L[i].d : null; if (i >= 0) { L[i].m.visible = L[i].m.used = false; L.splice(i, 1); } const c = e[6] >= 0 ? this.fleet.list.find(c => c.id === CARS[e[6]] && (c.own || 0) === e[7]) : null; if (e[6] >= 0 && !c) return; this.boom.burst(c ? c.tr.pt(...P) : P, k, { by: foe ? FOE : m, car: c, dir }); }
    else if (e[1] === FLY && n === 9) { const o = un(e, 3); if (e[2]) this.boom.launch(o, nrm([e[6], e[7], e[8]]), false, m); else { this.boom.toss(o, [e[6] / 100, e[7] / 100, e[8] / 100].map(v => cl(v, -40, 40)), false, m); if (q) { q.ammo.gr = 3; if (q.thr < .4) { q.thr = .5; q.gone = false; } } } if (q && e[2]) q.kick(2.2); }
    else if (e[1] === DOWN && n === 14) { const P = un(e, 4), D = [e[7] / 1000, e[8] / 1000, e[9] / 1000], push = cl(e[10] / 10, 0, 14); m.fell = { P, D, push, v: un(e, 11).map(v => cl(v, -40, 40)), k: ARSENAL[e[3]] }; if (e[2] === this.net.code) { this.kills++; this.toast(say('قتلت {0}', this.net.name(m)), 2600); $('kd').hidden = false; $('nK').textContent = this.kills; this.guns.hitT = .5; } else { const by = this.mates.list.find(x => x.code === e[2]); this.toast(by ? say('{0} قتل {1}', this.net.name(by), this.net.name(m)) : say('{0} مات', this.net.name(m)), 2200); } }
    else if (e[1] === FIX && n === 4) { const c = this.fleet.list.find(c => c.id === CARS[e[2]] && (c.own || 0) === e[3]); if (c && !c.mate) this.repair(c); }
  }
  // one of the others goes down on our screen as well
  drop(m) { const q = m.man, o = m.fell || {}; m.fell = null; q.dead = true; q.fp = false; q.pose(.016); const P = o.P && Math.hypot(o.P[0] - q.p[0], o.P[2] - q.p[2]) < 1.8 ? o.P : q.world([0, 1.2, .1]), D = o.D || [0, 0, .2], push = o.push || 0; q.rag = new Fall(q, this.world, o.v || [...q.v], P, D.map(v => v * (push ? 2 : o.k === 'sn' ? 8 : 5)), D.map(v => v * push)); q.wound(P, .11); if (push) for (let i = 0; i < 3; i++) q.wound(q.world([(R() - .5) * .4, .5 + R() * 1.1, .12]), .07 + R() * .07); this.guns.bleed(P, D, 2); this.pools.push({ q, t: 0, n: 0 }); }
}
void HD; void SEEN;
