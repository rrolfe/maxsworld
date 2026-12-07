// Max's Arcade: the multiplayer "hub". Plain logic, no Cloudflare-specific code, so the same file
// runs inside the Cloudflare Durable Object (worker.js) and in the local test server (test/server.mjs).
//
// Everything players need lives here: who is online, waiting rooms, races, results, reactions,
// name checks, and Rob's controls (switch off, block a name, Max's iPad token).

export const GAMES = {
  golf: { max: 4, variants: ['c1', 'pro'], def: 'c1' },
  sjb: { max: 4, levels: ['1-1', '1-2', '2-1', '2-2', '3-1', '3-2', '4-1', '4-2'] },
};
export const REACTION_COUNT = 6;
const COUNTDOWN_MS = 5000;
const MAX_SOCKETS = 300;
const ROOM_MAX_AGE_MS = 2 * 3600 * 1000;

// Names: first name (2 to 10 letters) and an optional last initial. Letters only, so number tricks
// like "p00p" can't get through; the lists below catch rude words.
const BAD_PARTS = ['fuck', 'shit', 'bitch', 'cunt', 'dick', 'cock', 'pussy', 'penis', 'vagina', 'porn', 'sex',
  'nigg', 'fag', 'slut', 'whore', 'rape', 'nazi', 'hitler', 'asshole', 'dumbass', 'boob', 'bastard', 'wank',
  'twat', 'jizz', 'dildo', 'horny', 'nude', 'naked', 'poop', 'butthole', 'booty'];
const BAD_WHOLE = ['ass', 'hell', 'damn', 'crap', 'piss', 'pee', 'poo', 'fart', 'turd', 'butt', 'tit', 'tits',
  'cum', 'anal', 'kill', 'die', 'dead', 'kkk', 'stupid', 'dumb', 'idiot', 'loser', 'hate', 'weiner', 'wiener',
  'knob', 'nob', 'jerk', 'sucks', 'suck', 'diaper', 'toilet', 'admin', 'mod', 'robot', 'claude'];
export const NAME_HELP = 'Type your first name, and a last initial if you want. Letters only, like: Liam B.';

export function cleanName(raw) {
  const s = String(raw || '').replace(/\s+/g, ' ').trim();
  const m = s.match(/^([A-Za-z]{2,10})(?: ([A-Za-z])\.?)?$/);
  if (!m) return { ok: false, why: NAME_HELP };
  const first = m[1].toLowerCase();
  const init = m[2] ? m[2].toLowerCase() : '';
  const all = first + init;
  if (BAD_WHOLE.indexOf(first) >= 0 || BAD_PARTS.some(w => first.indexOf(w) >= 0 || all.indexOf(w) >= 0)) {
    return { ok: false, why: 'Please pick a different name.' };
  }
  const name = first[0].toUpperCase() + first.slice(1) + (init ? ' ' + init.toUpperCase() + '.' : '');
  return { ok: true, name, key: first + (init ? ' ' + init : ''), first };
}

function rid(n) {
  const a = 'abcdefghjkmnpqrstuvwxyz23456789';
  let s = '';
  for (let i = 0; i < (n || 8); i++) s += a[Math.floor(Math.random() * a.length)];
  return s;
}
const pick = list => list[Math.floor(Math.random() * list.length)];

export class Hub {
  // io = { sockets(): [socket], load(): Promise<data|null>, save(data): Promise, now(): ms, maxToken(): Promise<string|null> }
  // socket = { att (object), setAtt(obj), send(text), close(code, reason) }
  constructor(io) {
    this.io = io;
    this.data = null;
    this.rate = new Map(); // socket id -> { st: [count, windowStart], re: lastReactionAt }
  }

  async ready() {
    if (this.data) return;
    const d = (await this.io.load()) || {};
    this.data = { rooms: d.rooms || {}, off: !!d.off, blocked: d.blocked || [] };
  }
  save() { return this.io.save(this.data); }

  // live sockets that said hello, minus one that is closing
  live(exceptId) {
    return this.io.sockets().filter(s => s.att && s.att.id && s.att.id !== exceptId);
  }
  byId(id, exceptId) { return this.live(exceptId).find(s => s.att.id === id); }

  // Drop players whose connection is gone (after a restart or a lost close event) and old rooms.
  tidy(exceptId) {
    const ids = new Set(this.live(exceptId).map(s => s.att.id));
    const now = this.io.now();
    let changed = false;
    for (const [rid_, r] of Object.entries(this.data.rooms)) {
      for (const p of r.pl) {
        if (!p.left && !ids.has(p.id)) { p.left = true; changed = true; }
      }
      if (r.st === 'wait') r.pl = r.pl.filter(p => !p.left);
      if (!r.pl.some(p => !p.left) || now - r.made > ROOM_MAX_AGE_MS) { delete this.data.rooms[rid_]; changed = true; continue; }
      if (this.checkDone(r)) changed = true;
    }
    return changed;
  }

  presence(exceptId) {
    const socks = this.live(exceptId);
    const devices = new Set(socks.map(s => s.att.did || s.att.id));
    const games = {};
    for (const g of Object.keys(GAMES)) games[g] = { p: 0, w: 0 };
    for (const r of Object.values(this.data.rooms)) {
      const n = r.pl.filter(p => !p.left).length;
      if (!games[r.g]) continue;
      if (r.st === 'wait') games[r.g].w += n; else games[r.g].p += n;
    }
    return { t: 'pres', on: devices.size, games, off: this.data.off };
  }
  broadcastPresence(exceptId) {
    const msg = JSON.stringify(this.presence(exceptId));
    for (const s of this.live(exceptId)) s.send(msg);
  }

  roomMsg(r) {
    return JSON.stringify({ t: 'room', now: this.io.now(), room: {
      id: r.id, g: r.g, v: r.v, st: r.st, at: r.at || 0, round: r.round || 1,
      pl: r.pl.map(p => ({ id: p.id, n: p.n, m: !!p.m, fin: !!p.fin, sc: p.sc, lbl: p.lbl || '', again: !!p.again, left: !!p.left })),
    } });
  }
  sendRoom(r, exceptId) {
    const msg = this.roomMsg(r);
    for (const p of r.pl) {
      if (p.left) continue;
      const s = this.byId(p.id, exceptId);
      if (s) s.send(msg);
    }
  }

  // A race is done when every player still in it has finished.
  checkDone(r) {
    if (r.st !== 'go') return false;
    const active = r.pl.filter(p => !p.left);
    if (active.length && active.every(p => p.fin)) { r.st = 'done'; return true; }
    return false;
  }

  // Start the next round when everyone still there wants a rematch.
  checkRematch(r) {
    if (r.st !== 'done') return false;
    const active = r.pl.filter(p => !p.left);
    if (active.length < 2 || !active.every(p => p.again)) return false;
    r.pl = active.map(p => ({ id: p.id, n: p.n, m: p.m, fin: false, sc: null, lbl: '', again: false, left: false }));
    r.st = 'go';
    r.at = this.io.now() + COUNTDOWN_MS;
    r.round = (r.round || 1) + 1;
    if (r.g === 'sjb') {
      const others = GAMES.sjb.levels.filter(l => l !== r.v);
      r.v = pick(others);
    }
    return true;
  }

  leaveRoom(s, exceptId) {
    const a = s.att;
    if (!a || !a.rid) return;
    const r = this.data.rooms[a.rid];
    s.setAtt(Object.assign({}, a, { rid: '' }));
    if (!r) return;
    const p = r.pl.find(q => q.id === a.id);
    if (p) {
      if (r.st === 'wait') r.pl = r.pl.filter(q => q.id !== a.id);
      else p.left = true;
    }
    if (!r.pl.some(q => !q.left)) { delete this.data.rooms[r.id]; return; }
    // the countdown is cancelled if only one player is left before the start
    if (r.st === 'go' && this.io.now() < r.at && r.pl.filter(q => !q.left).length < 2) {
      r.st = 'wait'; r.at = 0; r.pl = r.pl.filter(q => !q.left);
    }
    this.checkDone(r);
    this.checkRematch(r);
    this.sendRoom(r, exceptId);
  }

  async message(s, raw) {
    if (raw === 'ping') { s.send('pong'); return; }
    if (typeof raw !== 'string' || raw.length > 2000) return;
    let m;
    try { m = JSON.parse(raw); } catch (e) { return; }
    if (!m || typeof m.t !== 'string') return;
    const a = s.att || {};

    if (m.t === 'hi') {
      if (this.live().length > MAX_SOCKETS) { s.send(JSON.stringify({ t: 'full' })); s.close(4001, 'full'); return; }
      const tok = await this.io.maxToken();
      const did = String(m.did || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40) || rid(12);
      const att = { id: a.id || rid(10), did, pg: String(m.pg || '').slice(0, 20), m: !!(tok && m.tok && m.tok === tok), rid: a.rid || '' };
      s.setAtt(att);
      // the same device opened the site again (a second tab or a reload): close the old connection
      for (const o of this.live(att.id)) {
        if (o.att.did === did) { this.leaveRoom(o, o.att.id); o.close(4000, 'replaced'); }
      }
      s.send(JSON.stringify({ t: 'hi', id: att.id, m: att.m, off: this.data.off, now: this.io.now() }));
      if (this.tidy()) await this.save();
      this.broadcastPresence();
      return;
    }
    if (!a.id) return; // must say hello first

    if (m.t === 'join') {
      if (this.data.off) { s.send(JSON.stringify({ t: 'closed' })); return; }
      const g = GAMES[m.g] ? m.g : null;
      if (!g) return;
      let name;
      if (a.m) name = 'Max';
      else {
        const c = cleanName(m.n);
        if (!c.ok) { s.send(JSON.stringify({ t: 'name', why: c.why })); return; }
        if (c.first === 'max') { s.send(JSON.stringify({ t: 'name', why: 'Max is already taken on this site. Try a nickname!' })); return; }
        if (this.data.blocked.indexOf(c.key) >= 0 || this.data.blocked.indexOf(c.first) >= 0) { s.send(JSON.stringify({ t: 'name', why: 'Please pick a different name.' })); return; }
        name = c.name;
      }
      this.leaveRoom(s);
      const cfg = GAMES[g];
      const now = this.io.now();
      const want = g === 'golf' && cfg.variants.indexOf(m.v) >= 0 ? m.v : null;
      const open = Object.values(this.data.rooms)
        .filter(r => r.g === g && (!want || r.v === want) && r.pl.filter(p => !p.left).length < cfg.max &&
          (r.st === 'wait' || (r.st === 'go' && r.at - now > 1500)))
        .sort((x, y) => (y.st === 'go') - (x.st === 'go') || x.made - y.made);
      let r = open[0];
      if (!r) {
        r = { id: rid(8), g, v: g === 'golf' ? (want || cfg.def) : pick(cfg.levels), st: 'wait', at: 0, made: now, round: 1, pl: [] };
        this.data.rooms[r.id] = r;
      }
      // two players with the same name in one game get a number
      let shown = name, k = 2;
      while (r.pl.some(p => !p.left && p.n === shown)) shown = name + ' ' + (k++);
      r.pl.push({ id: a.id, n: shown, m: !!a.m, fin: false, sc: null, lbl: '', again: false, left: false });
      s.setAtt(Object.assign({}, a, { rid: r.id }));
      if (r.st === 'wait' && r.pl.filter(p => !p.left).length >= 2) { r.st = 'go'; r.at = now + COUNTDOWN_MS; }
      await this.save();
      this.sendRoom(r);
      this.broadcastPresence();
      return;
    }

    const r = a.rid ? this.data.rooms[a.rid] : null;

    if (m.t === 'leave') {
      this.leaveRoom(s);
      s.send(JSON.stringify({ t: 'left' }));
      await this.save();
      this.broadcastPresence();
      return;
    }

    if (m.t === 'st') {
      if (!r || r.st === 'wait') return;
      const rt = this.rate.get(a.id) || { st: [0, 0], re: 0 };
      const now = this.io.now();
      if (now - rt.st[1] > 1000) rt.st = [0, now];
      if (++rt.st[0] > 15) { this.rate.set(a.id, rt); return; }
      this.rate.set(a.id, rt);
      const d = JSON.stringify(m.d === undefined ? null : m.d);
      if (d.length > 400) return;
      const msg = '{"t":"st","id":"' + a.id + '","d":' + d + '}';
      for (const p of r.pl) {
        if (p.left || p.id === a.id) continue;
        const o = this.byId(p.id);
        if (o) o.send(msg);
      }
      return;
    }

    if (m.t === 'fin') {
      if (!r || r.st !== 'go' || this.io.now() < r.at) return;
      const p = r.pl.find(q => q.id === a.id);
      if (!p || p.fin || p.left) return;
      const sc = Number(m.sc);
      if (!isFinite(sc) || sc < 0 || sc > 1e8) return;
      p.fin = true; p.sc = sc; p.lbl = String(m.lbl || '').slice(0, 24);
      this.checkDone(r);
      await this.save();
      this.sendRoom(r);
      this.broadcastPresence();
      return;
    }

    if (m.t === 're') {
      if (!r) return;
      const i = Number(m.i);
      if (!(i >= 0 && i < REACTION_COUNT && i === Math.floor(i))) return;
      const rt = this.rate.get(a.id) || { st: [0, 0], re: 0 };
      const now = this.io.now();
      if (now - rt.re < 1500) return;
      rt.re = now; this.rate.set(a.id, rt);
      const me = r.pl.find(q => q.id === a.id);
      if (!me || me.left) return;
      const msg = JSON.stringify({ t: 're', id: a.id, n: me.n, i });
      for (const p of r.pl) {
        if (p.left || p.id === a.id) continue;
        const o = this.byId(p.id);
        if (o) o.send(msg);
      }
      return;
    }

    if (m.t === 'again') {
      if (!r || r.st !== 'done') return;
      const p = r.pl.find(q => q.id === a.id);
      if (!p || p.left) return;
      p.again = true;
      this.checkRematch(r);
      await this.save();
      this.sendRoom(r);
      this.broadcastPresence();
      return;
    }
  }

  async close(s) {
    const a = s.att;
    if (!a || !a.id) return;
    this.rate.delete(a.id);
    this.leaveRoom(s, a.id);
    this.tidy(a.id);
    await this.save();
    this.broadcastPresence(a.id);
  }

  // Rob's controls (the worker checks the admin key before calling this)
  async admin(body) {
    const act = body && body.a;
    if (act === 'off' || act === 'on') {
      this.data.off = act === 'off';
      if (this.data.off) {
        for (const s of this.live()) {
          if (s.att.rid) { this.leaveRoom(s); s.send(JSON.stringify({ t: 'closed' })); }
        }
        this.data.rooms = {};
      }
      await this.save();
      this.broadcastPresence();
    } else if (act === 'block' || act === 'unblock') {
      const c = cleanName(body.name);
      const key = c.ok ? c.key : String(body.name || '').toLowerCase().trim();
      if (!key) return { ok: false, error: 'Type a name' };
      this.data.blocked = this.data.blocked.filter(x => x !== key);
      if (act === 'block') {
        this.data.blocked.push(key);
        for (const r of Object.values(this.data.rooms)) {
          for (const p of r.pl) {
            const pc = cleanName(p.n.replace(/ \d+$/, ''));
            if (!p.left && pc.ok && (pc.key === key || pc.first === key)) {
              const s = this.byId(p.id);
              if (s) { this.leaveRoom(s); s.send(JSON.stringify({ t: 'kicked' })); }
            }
          }
        }
      }
      await this.save();
      this.broadcastPresence();
    } else if (act === 'maxtok') {
      return { ok: true, tok: await this.io.maxToken() };
    }
    this.tidy();
    const pres = this.presence();
    return {
      ok: true, off: this.data.off, blocked: this.data.blocked, online: pres.on, games: pres.games,
      rooms: Object.values(this.data.rooms).map(r => ({ g: r.g, v: r.v, st: r.st, players: r.pl.filter(p => !p.left).map(p => p.n) })),
    };
  }
}
