// The game's line to its own little server: everyone who has the page open, and what each of them says about himself.
// It speaks like the room of a shared page: presence(patch), onPeers(fn), peers(). Only the newest state matters, so on a slow line old ones are merged, never queued.
export class Wire {
  constructor(path) { this.url = new URL(path, location.href); this.url.protocol = this.url.protocol === 'http:' ? 'ws:' : 'wss:'; this.me = {}; this.out = null; this.P = new Map(); this.L = []; this.C = []; this.F = []; this.try = 0; this.heard = 0; this.up = false; this.open(); setInterval(() => this.beat(), 5000); document.addEventListener('visibilitychange', () => { if (!document.hidden && !this.up) this.open(); }); addEventListener('online', () => { if (!this.up) this.open(); }); addEventListener('pagehide', () => { try { this.ws?.close(1000); } catch {} }); addEventListener('pageshow', e => { if (e.persisted) this.open(); }); }
  open() {
    clearTimeout(this.tm); const old = this.ws; if (old && old.readyState < 2) { if (this.up) return; old.onclose = null; old.close(); } let w; try { w = this.ws = new WebSocket(this.url); } catch { this.again(); return; } this.t0 = performance.now();
    w.onopen = () => { this.heard = performance.now(); }; w.onmessage = e => { if (w !== this.ws) return; this.heard = performance.now(); if (e.data !== ',') this.read(e.data); }; w.onclose = () => { if (w !== this.ws) return; this.lost(); this.again(); }; w.onerror = () => {};
  }
  again() { clearTimeout(this.tm); this.tm = setTimeout(() => { if (!document.hidden) this.open(); }, Math.min(12000, 700 * 1.8 ** this.try++) * (.8 + Math.random() * .4)); }
  lost() { const was = this.up; this.up = false; if (!was) return; const left = this.peers(); this.P.clear(); this.tell({ left }); for (const f of this.C) f(false); }
  beat() { const w = this.ws, t = performance.now(); if (!w || document.hidden) return; if (w.readyState === 1) { if (t - this.heard > 16000) { w.onclose = null; w.close(); this.lost(); this.again(); } else if (t - this.heard > 4000) w.send('.'); } else if (w.readyState === 0 && t - this.t0 > 12000) { w.onclose = null; w.close(); this.again(); } this.flush(); }
  read(s) {
    let m; try { m = JSON.parse(s); } catch { return; } if (!Array.isArray(m)) return; const ok = o => o && typeof o === 'object' && !Array.isArray(o), [k, a, b] = m;
    if (k === 'h' && ok(b)) { this.id = a; this.try = 0; const left = this.peers(); this.P.clear(); for (const i in b) if (ok(b[i])) this.put(i, b[i]); this.up = true; this.out = null; if (Object.keys(this.me).length) this.ws.send(JSON.stringify(this.me)); this.tell({ left: left.filter(p => !this.P.has(p.peer)) }); for (const f of this.C) f(true); }
    else if (k === 'f' && ok(b)) { this.put(String(a), b); this.tell({}); } else if (k === 'p' && ok(b)) { const i = String(a), o = { ...this.P.get(i)?.presence }; for (const q in b) if (b[q] === null) delete o[q]; else o[q] = b[q]; this.put(i, o); this.tell({}); }
    else if (k === 'x') { const p = this.P.get(String(a)); if (p) { this.P.delete(String(a)); this.tell({ left: [p] }); } } else if (k === 'r') { this.ws.send(JSON.stringify(this.me)); } else if (k === 'full') { delete this.me.r; for (const f of this.F) f(); }
  }
  put(i, presence) { if (i !== this.id && (this.P.has(i) || this.P.size < 64)) this.P.set(i, { peer: i, by: null, isMe: false, sameTab: false, kind: 'viewer', guest: true, presence }); }
  tell(c) { const o = { peers: this.peers(), joined: [], left: [], updated: [], ...c }; for (const f of this.L) try { f(o); } catch (e) { console.error(e); } }
  presence(o) { for (const k in o) { if (o[k] === null) delete this.me[k]; else this.me[k] = o[k]; (this.out ??= {})[k] = o[k]; } this.flush(); return Promise.resolve(); }
  flush() { const w = this.ws; if (!this.up || !this.out || w.readyState !== 1 || w.bufferedAmount > 3000) return; const s = JSON.stringify(this.out); this.out = null; w.send(s); }
  peers() { return [...this.P.values()]; }
  onPeers(f) { this.L.push(f); queueMicrotask(() => f({ peers: this.peers(), joined: this.peers(), left: [], updated: [] })); }
  onConnection(f) { this.C.push(f); queueMicrotask(() => f(this.up)); }
  onFull(f) { this.F.push(f); }
}
