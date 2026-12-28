// Vehicle dynamics: a 6-degree body on four sprung, damped wheels with real load transfer and loose-ground tyres.
// Truck space: x left, y up, z forward. Origin on the ground between the axles at rest.
export const BASE = {
  m: 1980, g: 9.81, com: [0, .70, .10], I: [4100, 4600, 980],   // pitch, yaw, roll inertia
  X: .775, Z: 1.55, R: .385, mw: [42, 42, 62, 62], Iw: 1.9,
  k: [31000, 33500], bump: [2100, 2300], reb: [3600, 3900], arb: [9500, 3500], droop: -.15, top: .125, kt: 215000,
  gear: [3.9, 2.25, 1.46, 1.0, .74], final: 3.75, rev: 3.7, steer: .60
};
// a machine's own numbers: weight, stance, tyres and pull, from its description
export function machine(s) {
  if (!s) return BASE; const k = (s.k || 1) * (s.m / 1980), P = { ...BASE, m: s.m, X: s.X || .775, Z: s.Z, R: s.R, tq: s.tq || 1, com: [0, .68 + (s.roof - 1.84) * .16 + (s.R - .385) * .3, s.kind === 1 ? -.05 : .12], I: [4100 * s.m / 1980 * ((s.front - s.rear) / 5.2) ** 2, 4600 * s.m / 1980 * ((s.front - s.rear) / 5.2) ** 2, 980 * s.m / 1980 * (s.hw / .93) ** 2], k: [31000 * k, 33500 * k], bump: [2100 * k, 2300 * k], reb: [3600 * k, 3900 * k], arb: [9500 * k, 3500 * k], kt: 215000 * Math.sqrt(k), mw: [48, 48, 68, 68] };
  return P;
}
// contact points and solid boxes of a body
export function shape(s) {
  if (!s) return { hull: HULL, box: [[.93, -.30 + .70, .55 + .70, -2.75, 2.50], [.74, .55 + .70, 1.10 + .70, -.95, .85]] };
  const lo = s.low ? s.low - .44 : 0, H = [], w = s.hw, F = s.front, B = s.rear, g = s.belt - .14, rf = s.roof; for (const q of [-1, 1]) { for (const z of [B + .06, B * .45, 0, F * .42, F - .08]) H.push([q * w * .92, (z > F * .7 || z < B * .8 ? .52 : .44) + lo, z]); for (const z of [B + .12, B * .55, 0, F * .5]) H.push([q * w * .97, g, z]); H.push([q * w * .86, g - .08, F - .12], [q * s.chw * .86, rf - .10, s.cabF - .55], [q * s.chw * .86, rf - .10, s.cabR + .28], [q * s.chw * .95, (s.belt + rf) / 2 - .06, s.cabF - .2]); }
  H.push([0, .44 + lo, F], [0, .40 + lo, 0], [0, .44 + lo, B], [0, rf - .01, (s.cabF + s.cabR) / 2], [0, g - .1, F], [0, g - .1, B]); if (s.kind !== 1) H.push([.6, 1.8, s.cabR - .1], [-.6, 1.8, s.cabR - .1]); return { hull: H, box: [[w, .40 + lo, s.belt, B, F], [s.chw * .88, s.belt, rf, s.cabR + .1, s.cabF - .15]] };
}
const cl = (x, a, b) => x < a ? a : x > b ? b : x;
export class Truck {
  constructor(world, spec) {
    const P = this.P = machine(spec); this.spec = spec || null; this.S = shape(spec); this.walls = []; this.w = world; this.p = [0, 0, 0]; this.q = [0, 0, 0, 1]; this.v = [0, 0, 0]; this.o = [0, 0, 0]; this.M = new Float64Array(9);
    const F = P.m * P.g, L = 2 * P.Z, ff = (P.Z + P.com[2]) / L; this.F0 = [F * ff / 2, F * ff / 2, F * (1 - ff) / 2, F * (1 - ff) / 2];
    this.wh = [0, 1, 2, 3].map(i => ({ s: 0, sv: 0, om: 0, spin: 0, steer: 0, zx: 0, zy: 0, load: 0, on: false, cx: 0, cz: 0, cy: 0, slip: 0, slide: 0, dig: 0, sink: 0, vx: 0, vy: 0, dx: 0, dz: 1, soft: .4, drv: 0, hp: 1, lost: false, flat: false, toe: 0, cam: 0, ox: 0, oz: 0 }));
    this.in = { gas: 0, brake: 0, steer: 0, hand: 0, wheel: false, pad: false }; this.gear = 1; this.rev = false; this.we = 85; this.shift = 0; this.st = 0; this.gas = 0; this.brk = 0; this.speed = 0; this.ax = 0; this.ay = 0; this.hit = 0; this.air = 0; this.land = 0; this.time = 0; this.oy = 0; this.eng = 1; this.hot = 1; this.temp = 80; this.dmg = null; this.scrape = 0; this.loose = 0; this.burn = 0;
  }
  place(x, z, yaw) {
    const P = this.P;
    if (!isFinite(this.st + this.we + this.gas + this.brk)) { this.st = this.gas = this.brk = 0; this.we = 85; }
    this.p = [x, this.w.height(x, z) + P.com[1] + .10, z]; this.q = [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)]; this.v = [0, 0, 0]; this.o = [0, 0, 0]; this.gear = 1; this.rev = false;
    // lie flat on the slope
    this.mat(); const f = this.dir(0, 0, 1), l = this.dir(1, 0, 0), h = (a, b) => this.w.height(x + f[0] * a + l[0] * b, z + f[2] * a + l[2] * b), pt = Math.atan2(h(1.55, 0) - h(-1.55, 0), 3.1), rl = Math.atan2(h(0, .8) - h(0, -.8), 1.6);
    this.p[1] = (h(P.Z, .8) + h(P.Z, -.8) + h(-P.Z, .8) + h(-P.Z, -.8)) / 4 + P.com[1] + P.R - .355; this.rot(l[0] * -pt, 0, l[2] * -pt); this.rot(f[0] * rl, 0, f[2] * rl);
    for (const w of this.wh) Object.assign(w, { s: 0, sv: 0, om: 0, zx: 0, zy: 0, dig: 0 }); this.mat();
  }
  rot(x, y, z) { const q = this.q, a = q[0], b = q[1], c = q[2], d = q[3]; q[0] += .5 * (x * d + y * c - z * b); q[1] += .5 * (y * d + z * a - x * c); q[2] += .5 * (z * d + x * b - y * a); q[3] += .5 * (-x * a - y * b - z * c); const n = 1 / Math.hypot(q[0], q[1], q[2], q[3]); for (let i = 0; i < 4; i++) q[i] *= n; }
  mat() { const [x, y, z, w] = this.q, M = this.M; M[0] = 1 - 2 * (y * y + z * z); M[1] = 2 * (x * y - z * w); M[2] = 2 * (x * z + y * w); M[3] = 2 * (x * y + z * w); M[4] = 1 - 2 * (x * x + z * z); M[5] = 2 * (y * z - x * w); M[6] = 2 * (x * z - y * w); M[7] = 2 * (y * z + x * w); M[8] = 1 - 2 * (x * x + y * y); }
  dir(a, b, c) { const M = this.M; return [M[0] * a + M[1] * b + M[2] * c, M[3] * a + M[4] * b + M[5] * c, M[6] * a + M[7] * b + M[8] * c]; }
  pt(a, b, c) { const q = this.P.com, d = this.dir(a - q[0], b - q[1], c - q[2]); return [d[0] + this.p[0], d[1] + this.p[1], d[2] + this.p[2]]; }
  velAt(r) { const o = this.o, v = this.v; return [v[0] + o[1] * r[2] - o[2] * r[1], v[1] + o[2] * r[0] - o[0] * r[2], v[2] + o[0] * r[1] - o[1] * r[0]]; }
  force(f, r) { const F = this.F, T = this.T; F[0] += f[0]; F[1] += f[1]; F[2] += f[2]; T[0] += r[1] * f[2] - r[2] * f[1]; T[1] += r[2] * f[0] - r[0] * f[2]; T[2] += r[0] * f[1] - r[1] * f[0]; }
  ground(x, z, st) { let h = this.w.height(x, z); for (const s of st) { const dx = x - s[0], dz = z - s[2], r = s[3], d = dx * dx + dz * dz; if (d < r * r * .8) { const y = s[1] + Math.sqrt(1 - d / (r * r)) * r * .66 * s[5]; if (y > h) h = y; } } return h; }
  // a shove from another machine
  push(f, w, dt) { const r = [w[0] - this.p[0], w[1] - this.p[1], w[2] - this.p[2]], m = this.P.m, I = this.P.I[1]; for (let i = 0; i < 3; i++) this.v[i] = cl(this.v[i] + f[i] / m * dt * (i === 1 ? .4 : 1), -60, 60); this.o[1] = cl(this.o[1] + (r[2] * f[0] - r[0] * f[2]) / I * dt, -5, 5); if (this.car) this.car.awake = 3; }
  local(w) { const M = this.M, x = w[0] - this.p[0], y = w[1] - this.p[1], z = w[2] - this.p[2], C = this.P.com; return [x * M[0] + y * M[3] + z * M[6] + C[0], x * M[1] + y * M[4] + z * M[7] + C[1], x * M[2] + y * M[5] + z * M[8] + C[2]]; }
  step(dt) {
    const P = this.P; this.time += dt; this.mat(); const M = this.M, W = this.w, inp = this.in; this.F = [0, -P.m * P.g, 0]; this.T = [0, 0, 0];
    const f = [M[2], M[5], M[8]], l = [M[0], M[3], M[6]], u = [M[1], M[4], M[7]], v = this.v; const vf = v[0] * f[0] + v[1] * f[1] + v[2] * f[2], vl = v[0] * l[0] + v[1] * l[1] + v[2] * l[2]; this.speed = vf;
    // pedals have travel, the steering wheel has a rate
    this.gas += cl(inp.gas - this.gas, -dt * 6, dt * 3.2); this.brk += cl(inp.brake - this.brk, -dt * 8, dt * 4.5);
    const sp = Math.abs(vf), lim = P.steer * (1 / (1 + Math.pow(sp / 15.5, 1.55))) + .045; let want = inp.steer * lim;
    if (inp.wheel) want = cl(inp.steer * (P.steer + .045), -lim * 1.4 - .03, lim * 1.4 + .03);
    // front wheels trail toward the direction of travel, like a loose grip on the wheel in a slide
    if (vf > 3) { const b = Math.atan2(vl + this.oy * P.Z * .55, vf); want += cl(b, -.55, .55) * (inp.wheel ? .22 : .62) * cl((vf - 3) / 5, 0, 1); }
    want = cl(want, -P.steer, P.steer); const sr0 = inp.wheel ? 6 : inp.pad ? .55 + Math.min(2, sp * .13) : 2.6 - sp * .025; this.st += cl(want - this.st, -dt * sr0, dt * sr0);
    // ---- engine, converter, gearbox
    let gas = this.gas, brk = this.brk; const wh = this.wh;
    // sliding on purpose: a pull on the handbrake, or full throttle with the wheel turned, sends the pull to the back axle and lets the tail go;
    // straighten up or ease off and all four wheels work together again
    const beta = vf > 2 ? Math.atan2(vl, vf) : 0, play = !this.rev && gas > .35 && sp > 2.2 && (inp.hand > .3 || this.loose > .25 && Math.abs(beta) > .20 && sp > 4), firm = wh[2].soft < .6 && gas > .85 && Math.abs(inp.steer) > .8 && sp > 6 && sp < 22 ? .5 : 0; this.loose = cl(this.loose + (play ? dt * 2.6 : this.loose < firm ? dt : -dt * (gas < .3 ? 1.6 : sp < 4 ? 2.2 : .8)), 0, 1);
    // brake and throttle together on the spot: the front holds, the back wheels dig
    this.burn = cl(this.burn + (!this.rev && inp.gas > .5 && inp.brake > .4 && sp < 7 ? dt * 5 : -dt * 6), 0, 1); const LS = Math.max(this.loose * cl(1 - Math.max(0, f[1] - .06) * 6, 0, 1), this.burn);   // uphill all four keep pulling
    if (!this.rev && brk > .1 && inp.gas < .05 && vf < .7 && inp.brake > .3) { this.rev = true; this.shift = .25; } else if (this.rev && inp.gas > .1 && vf > -.7) { this.rev = false; this.gear = 1; this.shift = .25; }
    if (this.rev) { const t = gas; gas = brk; brk = t; } this.drive = gas;
    const O = wh.map((w, i) => w.lost ? (wh[i ^ 1].lost ? wh[(i + 2) % 4].om : wh[i ^ 1].om) : w.om), lo = i => wh[i].lost || wh[i ^ 1].lost; const avg = (O[0] + O[1]) * .5 * .36 + (O[2] + O[3]) * .5 * .64; const G = (this.rev ? -P.rev : P.gear[this.gear - 1]) * P.final; const wt = Math.max(avg * G, 0); const rpm = this.we * 9.549; this.rpm = rpm;
    if (this.shift > 0) this.shift -= dt; else if (!this.rev) { const up = 2300 + gas * 1500, dn = 1250 + gas * 900; const tr = wt * 9.549; if (tr > up && this.gear < 5 && !(this.slipMax > .5 && this.gear > 1 && sp < 8)) { this.gear++; this.shift = .32; } else if (tr < dn * (this.gear > 2 ? 1 : .85) && this.gear > 1) { this.gear--; this.shift = .26; } }
    const cut = this.shift > 0 ? .15 : 1; const tq = r => r < 800 ? 180 : r < 1700 ? 180 + (r - 800) / 900 * 290 : r < 2900 ? 470 : r < 4300 ? 470 - (r - 2900) / 1400 * 170 : Math.max(0, 300 - (r - 4300) * .9);
    const idle = cl((86 - this.we) * 9, 0, 160); const alive = this.eng > 0 && !this.off; let Te = (tq(rpm) * (P.tq || 1) * gas * cut * this.eng * this.hot + idle) * (alive ? 1 : 0) - (22 + .085 * this.we + (gas < .05 ? 28 : 0)); const sr = this.we > 1 ? wt / this.we : 0; let Tc = .0068 * this.we * this.we * (1 - Math.min(sr, 1) ** 3); if (sr > 1) Tc = -.55 * (wt - this.we); if (sr > .86) Tc += 6.5 * (this.we - wt) * cl((sr - .86) * 9, 0, 1); Tc = cl(Tc, -170, 620 * (P.tq || 1)) * (vf > 2.5 && gas > .3 ? 1 - .82 * Math.min(1, inp.hand) : 1);   // handbrake with the foot down frees the engine: it screams, and hits the wheels when the lever drops
    this.we = cl(this.we + (Te - Tc) / .32 * dt, alive ? 60 : 0, 480); const mul = sr < .86 ? 1 + .95 * (1 - sr / .86) : 1; const Tw = Tc * mul * G * .90 * (1 + .22 * this.loose);
    const df = (O[2] + O[3] - O[0] - O[1]) * .5, cpl = cl(df * 130, -1100, 1100) * (1 - LS), fr_ = .36 * (1 - .88 * LS);  // centre coupling
    const ax = [Tw * fr_ + cpl, Tw * (1 - fr_) - cpl]; const lsd = [lo(0) ? 0 : cl((wh[1].om - wh[0].om) * 45, -260, 260), lo(2) ? 0 : cl((wh[3].om - wh[2].om) * 150, -900, 900)];
    // ---- wheels
    const st = this.stones || []; let on = 0, slipMax = 0; const Fs = [0, 0, 0, 0];
    for (let i = 0; i < 4; i++) { const w = wh[i], a = i >> 1; let F = this.F0[i] + P.k[a] * w.s + (w.sv > 0 ? P.bump[a] : P.reb[a]) * w.sv / (1 + Math.abs(w.sv) * .22); const arb = P.arb[a] * (w.s - wh[i ^ 1].s); F += arb; if (w.s > .085) F += (w.s - .085) ** 2 * 5.2e6 + w.sv * 1500; if (w.s < -.12) F += (w.s + .12) * 160000 + w.sv * 900; Fs[i] = Math.max(F, w.s < -.12 ? -9000 : 0); }
    for (let i = 0; i < 4; i++) {
      const w = wh[i], ai = i >> 1, front = i < 2, sx = i & 1 ? -1 : 1; const ack = this.st * (1 + sx * this.st * .16); w.steer = (front ? cl(ack, -.66, .66) : 0) + w.toe; const RR = w.lost ? .17 : w.flat ? .305 : P.R;
      const c = this.pt(sx * P.X + w.ox, .39 + w.s, (front ? P.Z : -P.Z) + w.oz); const cs = Math.cos(w.steer), sn = Math.sin(w.steer); const hf = [f[0] * cs + l[0] * sn, f[1] * cs + l[1] * sn, f[2] * cs + l[2] * sn];
      const near = st.length ? st.filter(s => Math.abs(s[0] - c[0]) < .8 && Math.abs(s[2] - c[2]) < .8) : st; const hl = Math.hypot(hf[0], hf[2]) || 1, hx = hf[0] / hl, hz = hf[2] / hl;
      // the tyre wraps over bumps: sample the ground along its footprint
      let pen = -9, off = 0; const hs = []; for (let k = -2; k <= 2; k++) { const o = k * .115 * (RR / P.R), h = this.ground(c[0] + hx * o, c[2] + hz * o, near) - w.sink; hs.push(h); const q = h - (c[1] - Math.sqrt(RR * RR - o * o)); if (q > pen) { pen = q; off = o; } }
      let gx = (hs[4] - hs[0]) / .46, e = .16, hL = W.height(c[0] - hz * e * -1, c[2] + hx * e * -1), hR = W.height(c[0] - hz * e, c[2] + hx * e); let gs = (hR - hL) / (2 * e); gx = cl(gx, -1, 1); gs = cl(gs, -1, 1);
      let n = [-gx * hx + gs * hz, 1, -gx * hz - gs * hx]; const nl = 1 / Math.hypot(n[0], n[1], n[2]); n = [n[0] * nl, n[1] * nl, n[2] * nl];
      const soft = w.soft; let Ft = 0; w.on = pen > 0;
      const pv = this.velAt([c[0] - this.p[0], c[1] - this.p[1] - RR, c[2] - this.p[2]]); const vy = pv[1] + w.sv * u[1];
      if (pen > 0) { Ft = Math.max(0, P.kt * pen * Math.min(1, .6 + pen * 9) - 900 * vy); Ft = Math.min(Ft, 60000); on++; if (Ft > 51000 && !w.lost) w.hp -= (Ft - 51000) * 5e-7 * (dt * 300); }
      w.load += (Ft - w.load) * Math.min(1, dt * 60);
      w.sv += ((Ft * u[1] - Fs[i]) / P.mw[i] - 9.81) * dt; w.sv = cl(w.sv, -6, 6); w.s += w.sv * dt; if (w.s > P.top + .03) { w.s = P.top + .03; if (w.sv > 0) w.sv *= -.1; } if (w.s < P.droop) { w.s = P.droop; if (w.sv < 0) w.sv = 0; }
      const rh = [c[0] - this.p[0], c[1] - this.p[1] - .10, c[2] - this.p[2]]; this.force([u[0] * Fs[i], u[1] * Fs[i], u[2] * Fs[i]], [rh[0], rh[1], rh[2]]);
      // tyre: a brush of rubber that bends, then slides
      const bt = [hf[0] - n[0] * (hf[0] * n[0] + hf[1] * n[1] + hf[2] * n[2]), 0, 0]; bt[1] = hf[1] - n[1] * (hf[0] * n[0] + hf[1] * n[1] + hf[2] * n[2]); bt[2] = hf[2] - n[2] * (hf[0] * n[0] + hf[1] * n[1] + hf[2] * n[2]); const bl = 1 / Math.hypot(...bt); const tf = [bt[0] * bl, bt[1] * bl, bt[2] * bl], ts = [tf[1] * n[2] - tf[2] * n[1], tf[2] * n[0] - tf[0] * n[2], tf[0] * n[1] - tf[1] * n[0]]; // ts points right
      const lon = pv[0] * tf[0] + pv[1] * tf[1] + pv[2] * tf[2], lat = -(pv[0] * ts[0] + pv[1] * ts[1] + pv[2] * ts[2]) * -1; w.vx = lon; w.vy = lat; let fx = 0, fy = 0;
      if (Ft > 0) {
        const mu = (1 - .16 * (this.wet || 0)) * (w.lost ? .62 : w.flat ? .5 : .75 - .18 * soft) * cl(1.10 - .10 * Ft / 5000, .7, 1.12) * (front ? 1 + .05 * this.loose : 1 - .13 * this.loose * cl(gas * 1.6, 0, 1)), N = Ft, sxv = w.om * RR - lon, syv = -lat, Lr = .34, roll = Math.abs(w.om * RR) * .5 + Math.abs(lon) * .5;
        const kp = .13 + .10 * soft, ap = .17 + .06 * soft; w.zx += (sxv - roll / Lr * w.zx) * dt; w.zy += (syv - roll / Lr * w.zy) * dt; let s = Math.hypot(w.zx / (Lr * kp), w.zy / (Lr * ap)); const mx = 3.2; if (s > mx) { w.zx *= mx / s; w.zy *= mx / s; s = mx; }
        const shp = s < 1e-5 ? 0 : Math.sin(1.42 * Math.atan(1.75 * s)) / s; fx = mu * N * shp * w.zx / (Lr * kp); fy = mu * N * shp * w.zy / (Lr * ap); const damp = Math.min(1, 1 / (.4 + s)); fx += sxv * 260 * damp * (N / 5000); fy += syv * 420 * damp * (N / 5000); const m = Math.hypot(fx, fy), cap = mu * N; if (m > cap) { fx *= cap / m; fy *= cap / m; }
        w.slip = sxv; w.slide = syv; slipMax = Math.max(slipMax, Math.abs(sxv) / (Math.abs(lon) + 2));
        // ploughing through loose ground
        const vm = Math.hypot(lon, lat) + .15; const pl = N * (.012 + soft * .055 + w.dig * 1.1 + (w.flat ? .07 : 0)); fx -= pl * lon / vm; fy -= pl * lat / vm * 1.4; const scrub = Math.hypot(sxv, syv), cut = soft * Math.min(1, Math.max(0, scrub - 1.2) / 8) * (.052 + .034 * Math.max(0, soft - .42)) * Math.min(1.5, N / 5000) * (.72 + .56 * W.detail(c[0] * 9, c[2] * 9)); w.dig += (Math.max(cut, Math.min(.08, Math.max(0, Math.abs(sxv) - 1) * .02 * soft) * (1.2 / (1 + Math.abs(lon) * .8))) - w.dig) * Math.min(1, dt * (.8 + Math.abs(lon) * .9)); w.sink += ((soft * (.012 + .030 * Math.min(2, N / 5000)) + w.dig) - w.sink) * Math.min(1, dt * 14);
        const r = [c[0] + hx * off * .5 - this.p[0], c[1] - RR * .74 - this.p[1], c[2] + hz * off * .5 - this.p[2]]; // slightly raised: anti-dive and roll-centre height
        const hN = [n[0] * Ft, 0, n[2] * Ft]; this.force([tf[0] * fx + ts[0] * fy + hN[0], tf[1] * fx + ts[1] * fy, tf[2] * fx + ts[2] * fy + hN[2]], r);
      } else { w.zx *= .9; w.zy *= .9; w.slip = 0; w.slide = 0; w.sink *= .9; w.dig *= .95; }
      // spin
      let bk = brk * (front ? 3300 : 2100 * (1 - this.burn)); if (bk > 0 && Math.abs(lon) > 2 && w.om * RR / lon < .72) bk *= .25; if (!front && inp.hand) bk += 4200 * inp.hand; if (Math.abs(vf) < .4 && gas < .04) bk = Math.max(bk, 500);
      const Td = w.lost ? 0 : ax[ai] * (lo(i) ? .85 : .5) + lsd[ai] * (i & 1 ? -1 : 1); w.drv = Td; let om = w.om + (Td - fx * RR) / P.Iw * dt; if (w.lost) om = 0; const bd = bk / P.Iw * dt; om = om > bd ? om - bd : om < -bd ? om + bd : 0; w.om = om; w.spin = (w.spin + om * dt) % 6.283185307; w.cx = c[0]; w.cz = c[2]; w.cy = c[1]; w.dx = hx; w.dz = hz; w.gy = hs[2];
    }
    this.slipMax = slipMax; if (!on) this.air += dt; else { if (this.air > .25) this.land = Math.min(1, this.air); this.air = 0; }
    // ---- body against ground and boulders. Panels are elastic up to a yield force, then they fold and keep the dent
    let hit = 0, scr = 0; const dm = this.dmg, C0 = P.com;
    for (const b of this.S.hull) {
      let bx = b[0], by = b[1], bz = b[2]; if (dm && dm.any) { const e = dm.at(bx, by, bz); bx += e[0]; by += e[1]; bz += e[2]; } const c = this.pt(bx, by, bz); if (c[1] - this.p[1] > .42 && this.M[4] > .5) continue; const d = W.height(c[0], c[2]) - c[1]; if (d <= 0) continue;
      const gx = (W.height(c[0] + .25, c[2]) - W.height(c[0] - .25, c[2])) * 2, gz = (W.height(c[0], c[2] + .25) - W.height(c[0], c[2] - .25)) * 2, nl = 1 / Math.hypot(gx, 1, gz), n = [-gx * nl, nl, -gz * nl]; let pen = Math.min(d * nl, .8); const r = [c[0] - this.p[0], c[1] - this.p[1], c[2] - this.p[2]], q = this.velAt(r), vn = q[0] * n[0] + q[1] * n[1] + q[2] * n[2];
      const la = n[0] * l[0] + n[1] * l[1] + n[2] * l[2], lb = n[0] * u[0] + n[1] * u[1] + n[2] * u[2], lc = n[0] * f[0] + n[1] * f[1] + n[2] * f[2], K = 360000, Fy = b[1] > 1.3 ? 9000 : lb > .75 && b[1] < .6 ? 1e9 : Math.abs(lc) > .6 ? 86000 : 25000; if (dm && (b[1] > 1 || lb < .5) && vn < -1.2) dm.shock(b[0], b[2], -vn, b[1]);
      if (dm && K * pen > Fy) { const cr = Math.min(pen - Fy / K, .08); if (cr > .004) { const g = Math.min(cr, dm.dent(bx, by, bz, b[0], b[1], b[2], la, lb, lc, cr, 0, .62)); if (g > .001) dm.hit(b[0], b[1], b[2], la, lb, lc, Fy * g, -vn, false); pen -= g; } }
      let N = Math.max(0, Math.min(K * pen, 420000) - (vn < 0 ? (b[1] > 1 ? 1800 : 8000) : 2500) * vn); if (vn > 0) N *= Math.max(.12, .5 - vn * .3); const tx = q[0] - vn * n[0], ty = q[1] - vn * n[1], tz = q[2] - vn * n[2], t = Math.hypot(tx, ty, tz) + .25, fr = N * .52 / t; this.force([n[0] * N - tx * fr, n[1] * N - ty * fr, n[2] * N - tz * fr], r); hit = Math.max(hit, Math.min(1, Math.abs(vn) * .12 + t * .02)); scr = Math.max(scr, Math.min(1, t * .08));
    }
    for (const s of this.rocks || []) {
      const R = s[3] * .88, dx = s[0] - this.p[0], dy = s[1] - this.p[1], dz = s[2] - this.p[2], a = dx * l[0] + dy * l[1] + dz * l[2], b = dx * u[0] + dy * u[1] + dz * u[2], c = dx * f[0] + dy * f[1] + dz * f[2];
      for (let k = 0; k < 2; k++) { const Bk = this.S.box[k], qa = cl(a, -Bk[0], Bk[0]), qb = cl(b, Bk[1] - C0[1], Bk[2] - C0[1]), qc = cl(c, Bk[3] - C0[2], Bk[4] - C0[2]), ea = a - qa, eb = b - qb, ec = c - qc, e = Math.hypot(ea, eb, ec); if (e >= R || e < 1e-4) continue;
        const na = -ea / e, nb = -eb / e, nc = -ec / e, X = qa + C0[0], Y = qb + C0[1], Z = qc + C0[2]; let ox = 0, oy = 0, oz = 0; if (dm && dm.any) { const D = dm.at(X, Y, Z); ox = D[0]; oy = D[1]; oz = D[2]; } let pen = R - e - (ox * na + oy * nb + oz * nc); if (pen <= 0) continue;
        const n = [na * l[0] + nb * u[0] + nc * f[0], na * l[1] + nb * u[1] + nc * f[1], na * l[2] + nb * u[2] + nc * f[2]], r = [(qa + ox) * l[0] + (qb + oy) * u[0] + (qc + oz) * f[0], (qa + ox) * l[1] + (qb + oy) * u[1] + (qc + oz) * f[1], (qa + ox) * l[2] + (qb + oy) * u[2] + (qc + oz) * f[2]], q = this.velAt(r); if (s.b) for (let i = 0; i < 3; i++) q[i] -= s.b.v[i]; const vn = q[0] * n[0] + q[1] * n[1] + q[2] * n[2];
        const K = 1500000, Fy = k ? 60000 : Math.abs(nc) > .6 ? 115000 + 105000 * Math.min(1.4, s[3]) : 70000 + 50000 * Math.min(1.4, s[3]); if (dm && K * pen > Fy) { const cr = Math.min(pen - Fy / K, .10); if (cr > .003) { const g = Math.min(cr, dm.dent(X + ox, Y + oy, Z + oz, X, Y, Z, na, nb, nc, cr, R, Math.min(1.15, R + .35))); if (g > .001) dm.hit(X, Y, Z, na, nb, nc, Fy * g, -vn, true); pen -= g; } }
        let N = Math.max(0, Math.min(K * pen, 700000) - (vn < 0 ? 9000 : 3000) * vn); if (vn > 0) N *= Math.max(.02, .3 - vn * .45); const tx = q[0] - vn * n[0], ty = q[1] - vn * n[1], tz = q[2] - vn * n[2], t = Math.hypot(tx, ty, tz) + .25, fr = N * .35 / t; this.force([n[0] * N - tx * fr, n[1] * N * .75 - ty * fr, n[2] * N - tz * fr], r); if (s[3] < 1.25 && this.dmg) W.shove?.(s, n, N * dt); hit = Math.max(hit, Math.min(1, -vn * .15)); scr = Math.max(scr, Math.min(1, t * .1)); }
    }
    // ---- walls, pillars and posts: hull points inside a wall, and wall corners inside the body
    const wall = (X, Y, Z, n, pen, hard, O, W) => { // X,Y,Z on the undamaged body; n points out of the wall
      let ox = 0, oy = 0, oz = 0; if (dm && dm.any) { const D = dm.at(X, Y, Z); ox = D[0]; oy = D[1]; oz = D[2]; } const nl = [n[0] * l[0] + n[2] * l[2], n[0] * u[0] + n[2] * u[2], n[0] * f[0] + n[2] * f[2]]; pen -= ox * nl[0] + oy * nl[1] + oz * nl[2]; if (pen <= 0) return; const w3 = this.pt(X + ox, Y + oy, Z + oz), r = [w3[0] - this.p[0], w3[1] - this.p[1], w3[2] - this.p[2]], q = this.velAt(r); if (O) { const e = O.velAt([w3[0] - O.p[0], w3[1] - O.p[1], w3[2] - O.p[2]]); q[0] -= e[0]; q[1] -= e[1]; q[2] -= e[2]; } const vn = q[0] * n[0] + q[2] * n[2], K = 900000, Fy = Y > s2 ? 42000 : Math.abs(nl[2]) > .6 ? 98000 : 62000;
      const lax = W?.l?.o.loose; if (dm && !lax && K * pen > Fy) { const cr = Math.min(pen - Fy / K, .10); if (cr > .003) { const g = Math.min(cr, dm.dent(X + ox, Y + oy, Z + oz, X, Y, Z, nl[0], nl[1], nl[2], cr, 0, hard)); if (g > .001) { dm.hit(X, Y, Z, nl[0], nl[1], nl[2], Fy * g, -vn, !O); if (O?.dmg && !O.net) { const b = O.local(w3), B = O.S.box[0], M = O.M, m = [-(n[0] * M[0] + n[2] * M[6]), 0, -(n[0] * M[2] + n[2] * M[8])], X2 = cl(b[0], -B[0], B[0]), Y2 = cl(b[1], B[1] + .1, B[2] - .1), Z2 = cl(b[2], B[3], B[4]), e = O.dmg.at(X2, Y2, Z2); O.dmg.dent(X2 + e[0], Y2 + e[1], Z2 + e[2], X2, Y2, Z2, m[0], 0, m[2], Math.min(.06, g), 0, .62); O.dmg.hit(X2, Y2, Z2, m[0], 0, m[2], Fy * g * .8, -vn, false); } } pen -= g; } }
      let N = Math.max(0, Math.min(K * pen, 560000) - (vn < 0 ? 9000 : 3000) * vn); if (vn > 0) N *= Math.max(.02, .3 - vn * .45); if (lax) N = Math.min(N, 26000); const tx = q[0] - vn * n[0], tz = q[2] - vn * n[2], t = Math.hypot(tx, q[1], tz) + .25, fr = (O?.net ? N = Math.min(N * .6, 260000) : N) * .38 / t, ff = [n[0] * N - tx * fr, -q[1] * fr, n[2] * N - tz * fr]; this.force(ff, r); if (O && !O.net && N > 0) O.push([-ff[0], -ff[1], -ff[2]], w3, dt); if (W.brk && vn < 0) { const S = W.l?.o || W; if (this.time - (S.at || 0) > .12) S.J = S.V = 0; S.at = this.time; S.V = Math.max((S.V || 0) * .985, -vn); if (S.V > .8) S.J += Math.max(0, N - (lax ? 0 : 20000)) * dt; if (S.J > (lax ? 120 : W.brk)) { const J = S.J / P.m, k = this.w.ram?.(this, W, w3, n, -vn + J, S.V) || 0; S.J = 0; if (k > 0) { for (const e of this.walls) if (e === W || W.pn && e.pn === W.pn) e.gone = true; const x = Math.max(0, k - J); for (let i = 0; i < 3; i += 2) v[i] += n[i] * x; } } } hit = Math.max(hit, Math.min(1, -vn * .15)); scr = Math.max(scr, Math.min(1, t * .1)); };
    const s2 = this.S.box[0][2] + .03; for (const w of this.walls) { if (w.gone) continue;
      for (const b of this.S.hull) { const c = this.pt(b[0], b[1], b[2]); if (c[1] < w.y0 || c[1] > w.y1) continue; const dx = c[0] - w.x, dz = c[2] - w.z, a = dx * w.c - dz * w.s, e = dx * w.s + dz * w.c, pa = w.hx - Math.abs(a), pe = w.hz - Math.abs(e); if (pa <= 0 || pe <= 0) continue; const s = pa < pe ? Math.sign(a) || 1 : Math.sign(e) || 1; wall(b[0], b[1], b[2], pa < pe ? [w.c * s, 0, -w.s * s] : [w.s * s, 0, w.c * s], Math.min(pa, pe), .62, w.tr, w); if (w.gone) break; }
      const B0 = this.S.box[0]; for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const wx = w.x + i * w.hx * w.c + j * w.hz * w.s, wz = w.z - i * w.hx * w.s + j * w.hz * w.c, dx = wx - this.p[0], dz = wz - this.p[2], h = cl(this.p[1] + .1, w.y0, w.y1), dy = h - this.p[1], a = dx * l[0] + dy * l[1] + dz * l[2], c = dx * f[0] + dy * f[1] + dz * f[2] + C0[2], y = dx * u[0] + dy * u[1] + dz * u[2] + C0[1]; if (y < B0[1] - .1 || y > B0[2] + .3) continue; const pa = B0[0] - Math.abs(a), pf = B0[4] - c, pr = c - B0[3]; if (pa <= 0 || pf <= 0 || pr <= 0) continue; const m = Math.min(pa, pf, pr); let n; if (m === pa) { const s = Math.sign(a) || 1; n = [-l[0] * s, 0, -l[2] * s]; } else { const s = m === pf ? 1 : -1; n = [-f[0] * s, 0, -f[2] * s]; } const nn = Math.hypot(n[0], n[2]) || 1; n[0] /= nn; n[2] /= nn; wall(m === pa ? Math.sign(a) * B0[0] : a, cl(y, B0[1] + .1, B0[2] - .1), m === pf ? B0[4] : m === pr ? B0[3] : c, n, m, .36, w.tr, w); if (w.gone) break; }
    }
    this.scrape = Math.max(this.scrape * (1 - dt * 9), scr, ...wh.map(w => w.lost && w.on ? Math.min(1, Math.abs(vf) * .09) : 0));
    this.hit = Math.max(this.hit * (1 - dt * 6), hit);
    // ---- air drag, then move
    const F = this.F, T = this.T, wv = this.wind || [0, 0]; const rx = v[0] - wv[0], rz = v[2] - wv[1], rs = Math.hypot(rx, v[1], rz); F[0] -= .82 * rs * rx; F[1] -= .82 * rs * v[1]; F[2] -= .82 * rs * rz;
    const o = this.o; const Tl = [T[0] * l[0] + T[1] * l[1] + T[2] * l[2], T[0] * u[0] + T[1] * u[1] + T[2] * u[2], T[0] * f[0] + T[1] * f[1] + T[2] * f[2]]; const ol = [o[0] * l[0] + o[1] * l[1] + o[2] * l[2], o[0] * u[0] + o[1] * u[1] + o[2] * u[2], o[0] * f[0] + o[1] * f[1] + o[2] * f[2]]; const I = P.I;
    ol[0] += (Tl[0] - (I[2] - I[1]) * ol[1] * ol[2]) / I[0] * dt; ol[1] += (Tl[1] - (I[0] - I[2]) * ol[0] * ol[2]) / I[1] * dt; ol[2] += (Tl[2] - (I[1] - I[0]) * ol[0] * ol[1]) / I[2] * dt; const k = 1 - dt * .08; for (let i = 0; i < 3; i++) o[i] = cl((l[i] * ol[0] + u[i] * ol[1] + f[i] * ol[2]) * k, -9, 9); { // a slide is meant to be held, not to end in a spin: past a wide angle the tail is caught little by little
      const b = Math.abs(beta); if (this.loose > .2 && b > .72 && ol[1] * beta < 0 && on > 2) ol[1] *= 1 - Math.min(.5, dt * 5.5 * (b - .72) / .5); } this.oy = ol[1];
    const a = [F[0] / P.m, F[1] / P.m, F[2] / P.m]; const al = a[0] * f[0] + a[1] * f[1] + a[2] * f[2], as = a[0] * l[0] + a[1] * l[1] + a[2] * l[2]; this.ax += (al - this.ax) * dt * 10; this.ay += (as - this.ay) * dt * 10;
    for (let i = 0; i < 3; i++) { v[i] += a[i] * dt; this.p[i] += v[i] * dt; } this.rot(o[0] * dt, o[1] * dt, o[2] * dt);
  }
  frame(dt) { const rk = this.stones = [], bo = this.rocks = []; this.w.near && this.w.near(this.p[0], this.p[2], s => { const d = Math.hypot(s[0] - this.p[0], s[2] - this.p[2]); if (s[3] < .5) { if (d < 3.4) rk.push(s); } else if (d < 5.2 + s[3]) bo.push(s); }, true); this.walls = this.w.solids ? this.w.solids(this.p[0], this.p[2], 4.2, this) : this.walls; for (const w of this.wh) { w.soft = this.w.soft(w.cx || this.p[0], w.cz || this.p[2]); } const n = Math.max(1, Math.min(18, Math.ceil(dt * 300))); for (let i = 0; i < n; i++) this.step(dt / n); if (!isFinite(this.p[0] + this.v[0] + this.o[0] + this.q[0] + this.st + this.we)) this.place(this.safe?.[0] || 0, this.safe?.[1] || 0, 0); }
}
export const HULL = []; for (const x of [-.86, .86]) { for (const z of [-2.75, -1.0, 0, 1.0, 2.40]) HULL.push([x, z > 2 || z < -2 ? .50 : .42, z]); for (const z of [-2.6, -1.4, 0, 1.2]) HULL.push([x * 1.04, 1.12, z]); HULL.push([x * .92, 1.02, 2.34], [x * .75, 1.76, .1], [x * .75, 1.78, -.8], [x * .84, 1.40, .72]); } HULL.push([0, .42, 2.45], [0, .38, 0], [0, .42, -2.7], [0, 1.83, -.3], [0, 1.0, 2.42], [0, 1.0, -2.68], [.62, 1.80, -1.16], [-.62, 1.80, -1.16]);
