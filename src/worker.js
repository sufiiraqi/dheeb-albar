// ذيب البر: the game's page and its live server.
// The page's files are served as they are; /live is one small room that passes on where everyone is. It stores nothing.
import { DurableObject } from 'cloudflare:workers';
const SEATS = 4, ALL = 60, MAX = 4096, KEYS = new Set(['v', 'r', 'h', 'n', 's', 'd', 'k', 'u', 'w', 'sh', 'e', 'g', 'b', 'a']), FRONT = ['v', 'r', 'h', 'n'];
const pick = p => { const o = {}; for (const k of FRONT) if (k in p) o[k] = p[k]; return o; }, NAME = /^[a-z0-9]{4,12}$/;
export class Desert extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.m = new Map(); ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('.', ','));
    for (const ws of ctx.getWebSockets()) { const id = ws.deserializeAttachment()?.id; if (id) this.m.set(ws, { id, p: {}, left: 90, t: Date.now() }); this.to(ws, '["r"]'); } // back from a nap: ask everyone to say again who they are
  }
  to(ws, s) { try { ws.send(s); } catch {} }
  async fetch() {
    if (this.m.size >= ALL) return new Response('full', { status: 503 }); const [a, b] = Object.values(new WebSocketPair()), id = crypto.randomUUID().replaceAll('-', '').slice(0, 10);
    this.ctx.acceptWebSocket(b); b.serializeAttachment({ id }); const all = {}; for (const q of this.m.values()) if (q.p.r) all[q.id] = pick(q.p); this.m.set(b, { id, p: {}, left: 90, t: Date.now() }); this.to(b, JSON.stringify(['h', id, all])); return new Response(null, { status: 101, webSocket: a });
  }
  webSocketMessage(ws, msg) {
    const me = this.m.get(ws); if (!me) return ws.close(1011); const now = Date.now(); me.left = Math.min(90, me.left + (now - me.t) * .045); me.t = now; if (me.left < 1) return; me.left--; // about 45 messages a second at most
    if (typeof msg !== 'string' || msg.length > MAX) return ws.close(1009); let o; try { o = JSON.parse(msg); } catch { return ws.close(1007); } if (!o || typeof o !== 'object' || Array.isArray(o)) return ws.close(1007);
    const was = me.p.r, d = {}, p = { ...me.p }; for (const k in o) { if (!KEYS.has(k)) continue; d[k] = o[k]; if (o[k] === null) delete p[k]; else p[k] = o[k]; } if (p.r !== undefined && !(typeof p.r === 'string' && NAME.test(p.r))) return; if (JSON.stringify(p).length > MAX) return;
    const mine = p.r; if (mine && mine !== was) { let n = 0; for (const [w, q] of this.m) if (w !== ws && q.p.r === mine) n++; if (n >= SEATS) { this.to(ws, '["full"]'); return; } } me.p = p;
    if (mine !== was) { // he moved from one server to another: those he joins get all of him and he gets all of them, the rest only see the sign on the door
      const full = JSON.stringify(['f', me.id, p]), sign = JSON.stringify(['f', me.id, pick(p)]); for (const [w, q] of this.m) { if (w === ws) continue; const same = mine && q.p.r === mine; this.to(w, same ? full : sign); if (same) this.to(ws, JSON.stringify(['f', q.id, q.p])); } return;
    }
    if (!mine) return; const inner = JSON.stringify(['p', me.id, d]), f = pick(d), sign = Object.keys(f).some(k => k !== 'v') ? JSON.stringify(['p', me.id, f]) : ''; for (const [w, q] of this.m) if (w !== ws) { if (q.p.r === mine) this.to(w, inner); else if (sign) this.to(w, sign); }
  }
  drop(ws) { const me = this.m.get(ws); if (!me) return; this.m.delete(ws); if (me.p.r) for (const w of this.m.keys()) this.to(w, JSON.stringify(['x', me.id])); }
  webSocketClose(ws) { this.drop(ws); try { ws.close(1000); } catch {} }
  webSocketError(ws) { this.drop(ws); }
}
export default {
  async fetch(req, env) {
    const u = new URL(req.url); if (u.pathname !== '/live') return env.ASSETS.fetch(req);
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('ذيب البر', { status: 426 }); const o = req.headers.get('Origin'); if (o && new URL(o).host !== u.host) return new Response('no', { status: 403 }); // only the game's own page
    return env.DESERT.get(env.DESERT.idFromName('barr'), { locationHint: 'me' }).fetch(req);
  }
};
