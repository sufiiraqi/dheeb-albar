// A struck animal: 21 linked points carry the body's momentum, so it tumbles, slides and settles the way the blow sends it.
// The first moments keep some tension in the limbs; then everything goes slack.
const cl = (x, a, b) => x < a ? a : x > b ? b : x, R = Math.random;
const LEG = [5, 8, 11, 14], N = 21;
const KIND = { camel: { m: 430, half: .34, top: [0, 1.72, 0], muz: [0, 1.93, 1.86], hz: .06 }, gazelle: { m: 24, half: .13, top: [0, .69, 0], muz: [0, .86, .60], hz: .02 }, fox: { m: 6, half: .075, top: [0, .325, 0], muz: [0, .33, .35], hz: .015 } };
export const MASS = k => KIND[k].m, HALF = k => KIND[k].half;
export class Ragdoll {
  // M: the 17 bone matrices the animal was drawn with when it was hit
  constructor(kind, J, sc, M, v) {
    const K = this.K = KIND[kind]; this.kind = kind; this.J = J; this.sc = sc; this.t = 0; this.vm = 12; this.still = 0; this.sleep = false; this.gnd = 0; const B = this.B = [], at = (b, p) => { const o = b * 12, r = [0, 0, 0]; for (let q = 0; q < 3; q++) r[q] = M[o + q * 4] * p[0] + M[o + q * 4 + 1] * p[1] + M[o + q * 4 + 2] * p[2] + M[o + q * 4 + 3]; return r; };
    const src = []; for (const b of LEG) src.push([b, J[b]]); src.push([0, K.top], [1, J[1]], [2, J[2]], [3, J[3]], [3, K.muz]); for (const b of LEG) src.push([b + 1, J[b + 1]], [b + 2, J[b + 2]], [b + 2, [J[b + 2][0], .012, J[b + 2][2] + K.hz]]);
    this.x = new Float64Array(N * 3); this.o = new Float64Array(N * 3); this.w = new Float64Array(N).fill(1); this.r = new Float64Array(N); src.forEach(([b, p], i) => { B.push(p.map(q => q * sc)); const c = at(b, p); for (let q = 0; q < 3; q++) { this.x[i * 3 + q] = c[q]; this.o[i * 3 + q] = c[q] - v[q] / 180; } });
    const h = K.half * sc; for (let i = 0; i < N; i++) { this.r[i] = i < 4 ? h - Math.abs(J[5][0]) * sc : i === 4 ? h * .78 : i === 5 ? h * .5 : i < 8 ? h * .30 : i === 8 ? h * .20 : h * .13; this.w[i] = i < 5 ? .35 : i === 5 ? .6 : 1; }
    const L = this.L = [], d = (a, b) => Math.hypot(B[a][0] - B[b][0], B[a][1] - B[b][1], B[a][2] - B[b][2]), add = (a, b, s = 1, lo = 0) => L.push([a, b, d(a, b) * (lo || 1), s, lo ? 1 : 0]);
    for (let a = 0; a < 6; a++) for (let b = a + 1; b < 6; b++) add(a, b); add(5, 6); add(6, 7); add(7, 8); add(5, 7, .5, .72); add(6, 8, .6, .70); add(0, 6, .4, .72); add(1, 6, .4, .72);
    for (let l = 0; l < 4; l++) { const k = 9 + l * 3; add(l, k); add(k, k + 1); add(k + 1, k + 2); add(l, k + 1, .5, .50); add(k, k + 2, .6, .62); } add(9, 12, .4, .35); add(15, 18, .4, .35); add(9, 15, .3, .35); add(12, 18, .3, .35);
    this.F = new Float64Array(9); this.c = [0, 0, 0]; this.cb = [0, 0, 0]; for (let i = 0; i < 4; i++) for (let q = 0; q < 3; q++) this.cb[q] += B[i][q] / 4; this.out = new Float64Array(17 * 12); this.frame();
  }
  frame() { // orientation of the trunk from its corners
    const x = this.x, F = this.F, g = (i, q) => x[i * 3 + q]; const z = [0, 1, 2].map(q => g(0, q) + g(1, q) - g(2, q) - g(3, q)), l = [0, 1, 2].map(q => g(0, q) - g(1, q) + g(2, q) - g(3, q)); let n = Math.hypot(...z) || 1; for (let q = 0; q < 3; q++) z[q] /= n; const s = l[0] * z[0] + l[1] * z[1] + l[2] * z[2]; for (let q = 0; q < 3; q++) l[q] -= z[q] * s; n = Math.hypot(...l) || 1; for (let q = 0; q < 3; q++) l[q] /= n; const y = [z[1] * l[2] - z[2] * l[1], z[2] * l[0] - z[0] * l[2], z[0] * l[1] - z[1] * l[0]];
    for (let q = 0; q < 3; q++) { F[q * 3] = l[q]; F[q * 3 + 1] = y[q]; F[q * 3 + 2] = z[q]; this.c[q] = (g(0, q) + g(1, q) + g(2, q) + g(3, q)) / 4; }
  }
  // returns the hardest blow against the truck this frame: {v, x, y, z, n:[..], glass}
  step(dt, W, tr, fx) {
    this.t += dt; const X = this.x, O = this.o, r = this.r, B = this.B, F = this.F, S = 3, h = Math.min(dt, .05) / S, near = tr && Math.hypot(tr.p[0] - this.c[0], tr.p[2] - this.c[2]) < 6.5; if (this.sleep) { if (near && Math.hypot(tr.v[0], tr.v[2]) > .4) { this.sleep = false; this.still = 0; } else return null; }
    let hit = null, ke = 0; const ten = .022 * Math.exp(-this.t * 5) + .00003, tn = .020 * Math.exp(-this.t * 4) + .00004; this.lean ??= R() < .5 ? -1 : 1;
    for (let s = 0; s < S; s++) {
      const dv = h / (this.ph || h); this.ph = h; const mean = [0, 0, 0]; for (let i = 0; i < N; i++) for (let q = 0; q < 3; q++) mean[q] += (X[i * 3 + q] - O[i * 3 + q]) * dv / N; const g1 = 1 - Math.min(.06, .010 + this.gnd * .010), g2 = 1 - this.gnd * .0022, vm = this.vm * h; this.vm = Math.max(7, this.vm - 5 * h); this.gnd = 0;
      for (let i = 0; i < N; i++) { const a = i * 3; let vx = mean[0] * g2 + (X[a] - O[a] - mean[0] / dv) * dv * g1, vy = mean[1] + (X[a + 1] - O[a + 1] - mean[1] / dv) * dv * g1, vz = mean[2] * g2 + (X[a + 2] - O[a + 2] - mean[2] / dv) * dv * g1; const l = Math.hypot(vx, vy, vz); if (l > vm) { const k = vm / l; vx *= k; vy *= k; vz *= k; } O[a] = X[a]; O[a + 1] = X[a + 1]; O[a + 2] = X[a + 2]; X[a] += vx; X[a + 1] += vy - 9.81 * h * h; X[a + 2] += vz; }
      this.frame(); const c = this.c, cb = this.cb, sum = [0, 0, 0]; // slack muscles still pull each limb toward a natural lie
      for (let i = 6; i < N; i++) { const k = i < 9 ? tn : ten, b = B[i], u = b[0] - cb[0], v = b[1] - cb[1], w = b[2] - cb[2]; for (let q = 0; q < 3; q++) { const e = (c[q] + F[q * 3] * u + F[q * 3 + 1] * v + F[q * 3 + 2] * w - X[i * 3 + q]) * k; X[i * 3 + q] += e; sum[q] += e; } } for (let i = 0; i < 6; i++) for (let q = 0; q < 3; q++) X[i * 3 + q] -= sum[q] / 16;
      if (this.t > .35 && F[4] > .22) { const k = .0011 * this.lean * this.sc * F[4]; for (const q of [0, 2]) { X[12 + q] += F[q * 3] * k; X[15 + q] += F[q * 3] * k * .6; } } // nothing holds it upright: it rolls onto a flank
      for (let it = 0; it < 6; it++) for (const [a, b, d, k, lim] of this.L) { const i = a * 3, j = b * 3; let x = X[j] - X[i], y = X[j + 1] - X[i + 1], z = X[j + 2] - X[i + 2]; const l = Math.sqrt(x * x + y * y + z * z) + 1e-9; if (lim && l > d) continue; const wa = this.w[a], wb = this.w[b], e = (l - d) / l * k / (wa + wb); x *= e; y *= e; z *= e; X[i] += x * wa; X[i + 1] += y * wa; X[i + 2] += z * wa; X[j] -= x * wb; X[j + 1] -= y * wb; X[j + 2] -= z * wb; }
      for (let i = 0; i < N; i++) {
        const a = i * 3; if (near) { const g = this.truck(i, tr, h); if (g && (!hit || g.v > hit.v)) hit = g; }
        const gy = W.height(X[a], X[a + 2]) + r[i]; if (X[a + 1] < gy) { let vx = (X[a] - O[a]) / h, vy = (X[a + 1] - O[a + 1]) / h, vz = (X[a + 2] - O[a + 2]) / h; const imp = Math.max(0, -vy); if (i < 9) this.gnd++; X[a + 1] += (gy - X[a + 1]) * .8; const vt = Math.hypot(vx, vz), f = Math.min(1, .62 * (Math.min(imp, 6) + 9.81 * h * 2.2) / (vt + 1e-6)); vx *= 1 - f; vz *= 1 - f; vy = imp > 1.2 ? imp * .10 : 0; O[a] = X[a] - vx * h; O[a + 1] = X[a + 1] - vy * h; O[a + 2] = X[a + 2] - vz * h; if (imp > 2.4 && i < 9) fx?.(X[a], X[a + 1] - r[i], X[a + 2], imp, vx, vz); }
        if (s === S - 1) ke += (X[a] - O[a]) ** 2 + (X[a + 1] - O[a + 1]) ** 2 + (X[a + 2] - O[a + 2]) ** 2;
      }
    }
    const e = Math.sqrt(ke / N) / h; this.speed = e; if (this.t > 2.6 && e < .10) { if ((this.still += dt) > .7) this.sleep = true; } else this.still = 0; this.frame(); return hit;
  }
  truck(i, tr, h) { // the truck is far heavier: points are carried to its surface and take on its speed
    const X = this.x, O = this.o, a = i * 3, r = this.r[i], M = tr.M, dx = X[a] - tr.p[0], dy = X[a + 1] - tr.p[1], dz = X[a + 2] - tr.p[2]; let x = dx * M[0] + dy * M[3] + dz * M[6], y = dx * M[1] + dy * M[4] + dz * M[7] + tr.P.com[1], z = dx * M[2] + dy * M[5] + dz * M[8] + tr.P.com[2]; const B = tr.S.box, W0 = B[0][0], F0 = B[0][4] - .05, B0 = -B[0][3] + .03, T0 = B[1][2], K0 = B[0][2] - .12, cw = B[1][0] + .04, c1 = B[1][4] + .20, c0 = -B[1][3] + .10; if (Math.abs(x) > W0 + .02 + r || z > F0 + r || z < -B0 - r || y > T0 + r || y < -.3) return null;
    let nx = 0, ny = 0, nz = 0, pen = 9; const t = (p, a, b, c) => { if (p < pen) { pen = p; nx = a; ny = b; nz = c; } };
    if (y > .40 - r * .3 && y < K0 + r && !(y > K0 && Math.abs(x) < cw && z < c1 && z > -c0)) { t(F0 + r - z, 0, 0, 1); t(z + B0 + r, 0, 0, -1); t(W0 + r - x, 1, 0, 0); t(x + W0 + r, -1, 0, 0); t((K0 + r - y) * .75, 0, 1, 0); if (ny) pen /= .75; }
    else if (y >= K0 - .13 && Math.abs(x) < cw + r) { const fr = c1 - Math.max(0, y - K0) * .78; if (z > fr + r || z < -c0 - r) return null; t((fr + r - z) * .8, 0, .55, .835); t(z + c0 + r, 0, 0, -1); t(cw + r - x, 1, 0, 0); t(x + cw + r, -1, 0, 0); t(T0 + r - y, 0, 1, 0); }
    else if (y < .85) { for (const wz of [tr.P.Z, -tr.P.Z]) for (const wx of [tr.P.X, -tr.P.X]) { const d = Math.hypot(y - .385, z - wz); if (d < .40 + r && Math.abs(x - wx) < .15 + r) { const s = Math.sign(z - wz) || 1; t(.40 + r - d, Math.sign(x - wx) * .35, .1, s); } } }
    if (pen > 8 || pen <= 0) return null; const n = [M[0] * nx + M[1] * ny + M[2] * nz, M[3] * nx + M[4] * ny + M[5] * nz, M[6] * nx + M[7] * ny + M[8] * nz], tv = tr.velAt([dx, dy, dz]); const v = [0, 1, 2].map(q => (X[a + q] - O[a + q]) / h - tv[q]), vn = v[0] * n[0] + v[1] * n[1] + v[2] * n[2]; pen = Math.min(pen, .020 + Math.max(0, -vn) * h * 1.05); for (let q = 0; q < 3; q++) X[a + q] += n[q] * pen; this.vm = Math.max(this.vm, Math.hypot(tv[0], tv[1], tv[2]) * 1.08 + 2);
    if (vn < 0) for (let q = 0; q < 3; q++) v[q] -= n[q] * vn * 1.06; const vm = v[0] * n[0] + v[1] * n[1] + v[2] * n[2], f = 1 - Math.min(.5, .10 + Math.max(0, -vn) * .02); for (let q = 0; q < 3; q++) { const k = n[q] * vm; O[a + q] = X[a + q] - ((v[q] - k) * f + k + tv[q]) * h; }
    return vn < -1.5 ? { v: -vn, x, y, z, n, l: [nx, ny, nz], glass: y > K0 + .03 && z > c1 - .65 && z < c1 + .30 + r && Math.abs(x) < cw } : null;
  }
  // bone matrices for the skin
  pose(out) {
    const X = this.x, F = this.F, sc = this.sc, J = this.J, M = this.out, put = (b, Q, px, py, pz, j) => { const o = b * 12; for (let q = 0; q < 3; q++) { const x = Q[q * 3] * sc, y = Q[q * 3 + 1] * sc, z = Q[q * 3 + 2] * sc; M[o + q * 4] = x; M[o + q * 4 + 1] = y; M[o + q * 4 + 2] = z; M[o + q * 4 + 3] = (q === 0 ? px : q === 1 ? py : pz) - (x * j[0] + y * j[1] + z * j[2]); } };
    const c = this.c, cb = this.cb.map(v => v / sc); put(0, F, c[0], c[1], c[2], cb); const T = [0, 1, 2].map(q => c[q] + (F[q * 3] * (J[4][0] - cb[0]) + F[q * 3 + 1] * (J[4][1] - cb[1]) + F[q * 3 + 2] * (J[4][2] - cb[2])) * sc);
    const aim = (P, d, i, j) => { // turn frame P so that its direction d points from particle i to j
      const u = [0, 1, 2].map(q => P[q * 3] * d[0] + P[q * 3 + 1] * d[1] + P[q * 3 + 2] * d[2]), l1 = Math.hypot(...u), v = [0, 1, 2].map(q => X[j * 3 + q] - X[i * 3 + q]), l2 = Math.hypot(...v); for (let q = 0; q < 3; q++) { u[q] /= l1; v[q] /= l2; } const k = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], co = Math.max(-.9995, u[0] * v[0] + u[1] * v[1] + u[2] * v[2]), f = 1 / (1 + co), Q = new Float64Array(9), G = [co + k[0] * k[0] * f, k[0] * k[1] * f - k[2], k[0] * k[2] * f + k[1], k[1] * k[0] * f + k[2], co + k[1] * k[1] * f, k[1] * k[2] * f - k[0], k[2] * k[0] * f - k[1], k[2] * k[1] * f + k[0], co + k[2] * k[2] * f]; for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) Q[a * 3 + b] = G[a * 3] * P[b] + G[a * 3 + 1] * P[3 + b] + G[a * 3 + 2] * P[6 + b]; return Q; };
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], at = i => [X[i * 3], X[i * 3 + 1], X[i * 3 + 2]]; put(4, F, T[0], T[1], T[2], J[4]);
    const n1 = aim(F, sub(J[2], J[1]), 5, 6), n2 = aim(n1, sub(J[3], J[2]), 6, 7), n3 = aim(n2, sub(this.K.muz, J[3]), 7, 8); put(1, n1, ...at(5), J[1]); put(2, n2, ...at(6), J[2]); put(3, n3, ...at(7), J[3]);
    for (let l = 0; l < 4; l++) { const b = LEG[l], k = 9 + l * 3, a = aim(F, sub(J[b + 1], J[b]), l, k), e = aim(a, sub(J[b + 2], J[b + 1]), k, k + 1), g = aim(e, [0, .012 - J[b + 2][1], this.K.hz], k + 1, k + 2); put(b, a, ...at(l), J[b]); put(b + 1, e, ...at(k), J[b + 1]); put(b + 2, g, ...at(k + 1), J[b + 2]); }
    return M; void out;
  }
}
