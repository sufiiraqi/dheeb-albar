// How much each device draws. Five grades of detail, a resolution of its own, a frame rate to aim for; "auto" starts from a guess, learns, and remembers.
import { PC } from './glsl.js';
const get = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { /* private window */ } };
export const NAMES = ['خفيف جداً', 'خفيف', 'متوسط', 'عالي', 'أقصى شي'];
// px pixels drawn inside, out pixels of the canvas they are enlarged to, aa edge samples, tap softness of shadows, sw their sheet, du dust sheet, pl plants and gravel, sky clouds, gr how far the ground keeps its finest grain, fx the extras of a computer
const PH = [
  { px: .36e6, out: 1.1e6, aa: 0, tap: 3, sw: 1024, du: .36, pl: 0, sky: .14, gr: .50, fx: 0 },
  { px: .62e6, out: 1.7e6, aa: 0, tap: 5, sw: 2048, du: .42, pl: 1, sky: .24, gr: .74, fx: 0 },
  { px: 1.0e6, out: 2.6e6, aa: 4, tap: 9, sw: 2048, du: .50, pl: 2, sky: .28, gr: 1, fx: 0 },
  { px: 1.7e6, out: 3.2e6, aa: 4, tap: 10, sw: 2048, du: .50, pl: 2, sky: .34, gr: 1.2, fx: 0 },
  { px: 3.0e6, out: 4.6e6, aa: 4, tap: 14, sw: 2048, du: .50, pl: 2, sky: .50, gr: 1.5, fx: 0 }];
const DK = [
  { px: .55e6, out: 2.0e6, aa: 0, tap: 4, sw: 2048, du: .36, pl: 0, sky: .20, gr: .50, fx: 0 },
  { px: 1.0e6, out: 2.6e6, aa: 2, tap: 6, sw: 2048, du: .45, pl: 1, sky: .30, gr: .65, fx: 0 },
  { px: 1.7e6, out: 3.2e6, aa: 4, tap: 10, sw: 4096, du: .50, pl: 2, sky: .50, gr: 1, fx: 1 },
  { px: 3.7e6, out: 3.7e6, aa: 4, tap: 16, sw: 4096, du: .50, pl: 2, sky: .50, gr: 1, fx: 1 },
  { px: 5.0e6, out: 8.3e6, aa: 4, tap: 16, sw: 4096, du: .50, pl: 2, sky: .50, gr: 1.3, fx: 1 }];
export const GRADES = PC ? DK : PH;
// single things a player may set for himself: [weak, middle, strong]
export const FINE = { sh: PC ? [{ sw: 2048, tap: 4 }, { sw: 4096, tap: 9 }, { sw: 4096, tap: 16 }] : [{ sw: 1024, tap: 3 }, { sw: 2048, tap: 9 }, { sw: 2048, tap: 14 }], aa: [{ aa: 0 }, { aa: 2 }, { aa: 4 }], pl: [{ pl: 0 }, { pl: 1 }, { pl: 2 }], sky: [{ sky: .14 }, { sky: .28 }, { sky: .50 }], du: [{ du: .30 }, { du: .42 }, { du: .60 }] };
export const grade = (l, fine) => { const g = { ...GRADES[l] }; for (const k in fine || {}) if (FINE[k]?.[fine[k]]) Object.assign(g, FINE[k][fine[k]]); return g; };
// which of the three a grade stands for, so the sheet can show it
export const stands = (g, k) => { let b = 0, d = 1e9; FINE[k].forEach((f, i) => { let e = 0; for (const q in f) e += Math.abs(Math.log((f[q] + .01) / (g[q] + .01))); if (e < d - 1e-6) { d = e; b = i; } }); return b; };
/* ---------- which grade to begin with ---------- */
export const chip = gl => { try { const g = gl.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return String(e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER)); } catch { return ''; } };
export const guess = n => {
  const mem = navigator.deviceMemory || 0, cpu = navigator.hardwareConcurrency || 4; if (/SwiftShader|llvmpipe|Basic Render/i.test(n)) return PC ? 2 : 2;
  if (PC) return /Intel|UHD|Iris|Vega|Radeon\(TM\) Graphics|Mali|Adreno/i.test(n) && !/Arc/i.test(n) ? 2 : 3;
  const a = +(/Adreno[^0-9]*(\d{3})/i.exec(n)?.[1] || 0), old = a && a < 510 || /Mali-(4|T[678]|G31|G51)|PowerVR.*(GE8|G6|SGX|GX6)|VideoCore|Tegra/i.test(n), mild = a && (a < 640 && a !== 630 || a >= 700 && a < 710) || /Mali-(G52|G57|G68)|PowerVR/i.test(n);
  if (old || mem && mem <= 2) return 0; if (mild || mem && mem <= 3 || cpu <= 4 && mem && mem <= 4) return 1; return 2;
};
/* ---------- what auto has found out here ---------- */
const AUTO = 'dheeb-auto', LIVE = 'dheeb-alive';
export const learnt = () => { const a = get(AUTO); if (!a || a.pc !== PC || !(a.l >= 0 && a.l < 5)) return null; if (Date.now() - a.t > 4e8 && a.top < 3) a.top++; return a; };
export const learn = (l, s, top) => set(AUTO, { pc: PC, l, s: Math.round(Math.min(1, s) * 100) / 100, top, t: Date.now() });
// a game that ended without saying goodbye ran out of something: the next one starts a grade lower
// (another window that is open now keeps its mark fresh, and is not a dead one)
let me = ''; try { me = sessionStorage.getItem('dheeb-tab') || Math.random().toString(36).slice(2); sessionStorage.setItem('dheeb-tab', me); } catch { /* private window */ }
const last = get(LIVE), gone = last ? Date.now() - last.t : 0; export const died = last && gone < 36e5 && (last.me === me || gone > 15e3) ? last : null; if (died) set(LIVE, null);
export const alive = l => { let t = 0; const on = () => { set(LIVE, { t: Date.now(), l: l(), me }); clearInterval(t); t = setInterval(on, 5000); }, off = () => { clearInterval(t); set(LIVE, null); }; on(); addEventListener('pagehide', off); document.addEventListener('visibilitychange', () => document.hidden ? off() : on()); return { on, off }; };
// how many edge samples this chip can really take for this kind of sheet
export const samples = gl => { try { const g = gl.getContext(), s = g.getInternalformatParameter(g.RENDERBUFFER, g.RGBA16F, g.SAMPLES); return s?.length ? Math.max(...s) : 0; } catch { return 4; } };
