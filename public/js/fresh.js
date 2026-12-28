// The game brings itself up to date: it asks now and then whether a newer one is out, takes it at the first quiet moment, and puts you back where you were.
const $ = id => document.getElementById(id), KEY = 'dheeb_back', num = v => Number.isFinite(v);
const store = { get(k) { try { return JSON.parse(sessionStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch { /* private window */ } } };
export class Fresh {
  constructor(o) { Object.assign(this, o); if (o.back1) return; this.mine = +(document.querySelector('meta[name="dheeb-v"]')?.content || 0); this.on = !!document.querySelector('meta[name="dheeb-live"]') && this.mine > 0; if (!this.on) return; this.next = 0; const ask = () => this.ask(); setInterval(ask, 45000); setTimeout(ask, 6000); addEventListener('online', ask); document.addEventListener('visibilitychange', () => { document.hidden ? this.away() : ask(); }); const b = $('upd'); if (b) b.onclick = () => this.take(); }
  async ask() { if (this.busy || document.hidden) return; this.busy = true; try { const r = await fetch('v.json?t=' + Date.now(), { cache: 'no-store' }); if (r.ok) { const v = +(await r.json()).v; if (v > this.mine) this.found(v); } } catch { /* no connection just now */ } this.busy = false; }
  found(v) { const u = store.get('dheeb_u') || {}; if (u.v === v && Date.now() - u.t < 240000) return; this.new_ = v; if (!this.playing()) this.take(); else $('upd') && ($('upd').hidden = false); }
  // the app was left for a moment: that is quiet enough, unless friends are here
  away() { if (this.new_ && !this.together()) this.take(); }
  take() { if (!this.new_ || this.gone) return; this.gone = true; store.set('dheeb_u', { v: this.new_, t: Date.now() }); if (this.playing()) store.set(KEY, { ...this.where(), t: Date.now() }); location.reload(); }
  // the same place again after a reload that something else asked for
  keep() { if (this.playing()) store.set(KEY, { ...this.where(), t: Date.now() }); }
  // where he was before the page was loaded again
  back() { const b = store.get(KEY); store.set(KEY, null); return b && Date.now() - b.t < 1200000 && num(b.x) && num(b.z) && num(b.a) ? b : null; }
}
