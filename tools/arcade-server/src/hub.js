// Max's Arcade: the multiplayer "hub". Plain logic, no Cloudflare-specific code, so the same file
// runs inside the Cloudflare Durable Object (worker.js) and in the local test server (test/server.mjs).
//
// Everything players need lives here: who is online, waiting rooms, races, results, reactions,
// challenges, name checks, and Rob's controls (switch off, block a name, Max's iPad token).
//
// Challenges: a player waiting in a room can challenge someone who is online anywhere on Max's World.
// The friend gets a popup ("Max challenged you to Golf!"). Yes: they are sent to the game and join
// that room. No, or no answer: the challenger is told and the room opens up to anyone again.

export const GAMES = {
  golf: { max: 4, variants: ['c1', 'pro'], def: 'c1' },
  sjb: { max: 4, levels: ['1-1', '1-2', '2-1', '2-2', '3-1', '3-2', '4-1', '4-2'] },
  spin: { max: 4, levels: ['sky', 'lava', 'ice'] }, // Spin Blades: a new arena each battle
  capy: { max: 4, levels: ['meadow', 'forest', 'snow'] }, // Capybara Hot Spring Race: a new course each race
  wrestle: { max: 2, levels: ['ring'] }, // Pixel Wrestling: 1 vs 1
  soccer: { max: 2, levels: ['pitch'] }, // Pixel Soccer: team vs team
  derby: { max: 4, levels: ['0', '1', '2', '3'] }, // Pixel Kickball home run derby: a stadium
  football: { max: 2, levels: ['field'] }, // Pixel Football: team vs team
  galaxy: { max: 4, levels: ['0', '1', '2'] }, // score battles: same mission, best score wins
  skystrike: { max: 4, levels: ['0', '1', '2'] },
  skyhero: { max: 4, levels: ['0', '1', '2'] },
  skyclassic: { max: 4, levels: ['0', '1', '2'] },
  plane: { max: 4, levels: ['throw'] }, // Paper Plane: 3 throws each, longest wins
  pizza: { max: 4, levels: ['0', '1', '2'] }, // Pizza Rocket: same 3 orders for everyone, most tips wins
  castle: { max: 4, levels: ['0', '1', '2'] }, // Castle Defense: same land and waves for everyone, most waves stopped wins
  hatch: { max: 4, levels: ['0', '1', '2', '3', '4', '5'] }, // Dragon Egg Hatchery: same egg for everyone, fastest hatch wins
  bull: { max: 4, levels: ['range'] }, // Bullseye Quest: 10 shots each, most points wins
  snow: { max: 4, levels: ['90'] }, // Snowball Fort Fight: 90 seconds, most kids splatted wins
  squirt: { max: 4, levels: ['90'] }, // Squirt Gun Showdown: 90 seconds, most kids soaked wins
  elf: { max: 4, levels: ['90'] }, // North Pole Helper: 90 seconds, same orders, most presents wins
  pong: { max: 2, levels: ['0', '1', '2', '3', '4'] }, // Ping Pong Houses: 1 vs 1, first to 5, a new place each match
  santa: { max: 4, levels: ['0', '1', '2'] }, // Sneaky Santa: same house, best score wins
};
export const REACTION_COUNT = 6;
const COUNTDOWN_MS = 5000;
const MAX_SOCKETS = 300;
const ROOM_MAX_AGE_MS = 2 * 3600 * 1000;
const WHO_MAX = 40;
const AWAY_MS = 45000;
const QUIET_MS = 40000;         // a connection that hasn't been heard from this long is treated as gone (pages ping every 10 s)          // a player whose connection drops has this long to come back to the same game            // names shown in "who's here"
const CH_ANSWER_MS = 30000;    // time to answer a challenge
const CH_ARRIVE_MS = 45000;    // time to get to the game after saying yes
const CH_COOL_MS = 60000;      // after "no thanks", the same player can't be challenged by the same friend for a minute
const CH_GAP_MS = 4000;        // one challenge every few seconds at most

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
    this.cfg = Object.assign({ answer: CH_ANSWER_MS, arrive: CH_ARRIVE_MS, cool: CH_COOL_MS, gap: CH_GAP_MS }, io.cfg || {});
    this.data = null;
    this.rate = new Map(); // socket id -> { st: [count, windowStart], re: lastReactionAt }
  }

  async ready() {
    if (this.data) return;
    const d = (await this.io.load()) || {};
    this.data = { rooms: d.rooms || {}, off: !!d.off, blocked: d.blocked || [], cool: d.cool || {} };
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
        if (p.left || ids.has(p.id)) continue;
        // no connection: in a waiting room they're gone; in a game they get a little while to come back
        if (r.st === 'wait') { p.left = true; changed = true; continue; }
        if (!p.away) { p.away = now; changed = true; }
        else if (now - p.away > AWAY_MS) { p.left = true; changed = true; }
      }
      if (r.st === 'wait') r.pl = r.pl.filter(p => !p.left);
      if (!r.pl.some(p => !p.left) || now - r.made > ROOM_MAX_AGE_MS) { delete this.data.rooms[rid_]; changed = true; continue; }
      if (this.checkDone(r)) changed = true;
    }
    if (this.sweep(exceptId)) changed = true;
    return changed;
  }

  /* ---------- challenges ---------- */
  sendDid(did, obj, exceptId) {
    const msg = JSON.stringify(obj);
    for (const s of this.live(exceptId)) if (s.att.did === did) s.send(msg);
  }
  // can player a challenge socket t? '' = yes, otherwise the reason
  canInvite(a, t, roomId) {
    const now = this.io.now();
    if (this.data.off) return 'off';
    if (!t || t.att.id === a.id || t.att.did === a.did) return 'gone';
    if ((this.data.cool[a.did + '>' + t.att.did] || 0) > now) return 'cool';
    const tr = t.att.rid ? this.data.rooms[t.att.rid] : null;
    if (tr && tr.st === 'go') return 'busy';
    if (Object.values(this.data.rooms).some(x => x.inv && x.inv.did === t.att.did && x.id !== roomId)) return 'busy2';
    if (now - (a.chAt || 0) < this.cfg.gap) return 'fast';
    return '';
  }
  invite(s, r, t) {
    const a = s.att, now = this.io.now();
    if (r.inv) this.uninvite(r, 'x');
    const me = r.pl.find(p => p.id === a.id);
    r.inv = { did: t.att.did, n: t.att.n || '', from: a.id, fd: a.did, fn: me ? me.n : (a.n || ''), fm: !!a.m, until: now + this.cfg.answer, acc: false };
    r.priv = true;
    s.setAtt(Object.assign({}, s.att, { chAt: now }));
    this.sendDid(t.att.did, this.chinMsg(r));
  }
  chinMsg(r) {
    return { t: 'chin', r: r.id, n: r.inv.fn, m: r.inv.fm, g: r.g, v: r.v, until: r.inv.until, now: this.io.now() };
  }
  // a challenge ends: why = no (said no thanks), time (no answer), late (said yes, never came), x (cancelled)
  uninvite(r, why, exceptId) {
    const inv = r.inv;
    if (!inv) return;
    r.inv = null; r.priv = false;
    if (!inv.acc && why !== 'no') this.sendDid(inv.did, { t: 'chend', r: r.id, n: inv.fn, why }, exceptId);
    if (why !== 'x') {
      const c = this.byId(inv.from, exceptId);
      if (c) c.send(JSON.stringify({ t: 'chno', n: inv.n, why }));
    }
    this.sendRoom(r, exceptId);
  }
  // connections that went quiet (an iPad asleep, Wi-Fi gone) never say goodbye: close them ourselves
  reap() {
    const now = this.io.now();
    if (now - (this.reapAt || 0) < 5000) return false;
    this.reapAt = now;
    let changed = false;
    for (const s of this.live()) {
      const seen = s.seen ? s.seen() : now;
      if (seen && now - seen > QUIET_MS) {
        this.leaveRoom(s, s.att.id, true);
        s.setAtt({});
        s.close(4002, 'quiet');
        changed = true;
      }
    }
    if (changed) this.broadcastPresence();
    return changed;
  }
  sweep(exceptId) {
    const now = this.io.now();
    let changed = this.reap();
    for (const r of Object.values(this.data.rooms)) {
      if (r.inv && now > r.inv.until) { this.uninvite(r, r.inv.acc ? 'late' : 'time', exceptId); changed = true; }
      let gone = false;
      for (const p of r.pl) if (!p.left && p.away && now - p.away > AWAY_MS) { p.left = true; gone = true; }
      if (gone) {
        changed = true;
        if (!r.pl.some(q => !q.left)) { delete this.data.rooms[r.id]; continue; }
        if (r.st === 'go' && now < r.at && r.pl.filter(q => !q.left).length < 2) { r.st = 'wait'; r.at = 0; r.pl = r.pl.filter(q => !q.left); }
        this.checkDone(r); this.checkRematch(r);
        this.sendRoom(r, exceptId);
      }
    }
    for (const k of Object.keys(this.data.cool)) if (this.data.cool[k] <= now) { delete this.data.cool[k]; changed = true; }
    return changed;
  }

  // the same name rules everywhere: Max only on Max's iPad, rude and blocked names refused
  checkName(a, raw) {
    if (a.m) return { ok: true, name: 'Max' };
    const c = cleanName(raw);
    if (!c.ok) return c;
    if (c.first === 'max') return { ok: false, why: 'Max is already taken on this site. Try a nickname!' };
    if (this.data.blocked.indexOf(c.key) >= 0 || this.data.blocked.indexOf(c.first) >= 0) return { ok: false, why: 'Please pick a different name.' };
    return c;
  }

  presence(exceptId, withWho) {
    const socks = this.live(exceptId);
    const devices = new Set(socks.map(s => s.att.did || s.att.id));
    const games = {};
    for (const g of Object.keys(GAMES)) games[g] = { p: 0, w: 0 };
    for (const r of Object.values(this.data.rooms)) {
      const n = r.pl.filter(p => !p.left).length;
      if (!games[r.g]) continue;
      if (r.st === 'wait') { if (!r.priv) games[r.g].w += n; } else games[r.g].p += n;
    }
    const out = { t: 'pres', on: devices.size, games, off: this.data.off };
    if (withWho) {
      // who's here: first name (or nothing), the page they're on, and whether they're in a friends game
      out.who = socks.slice(0, WHO_MAX).map(s => {
        const r = s.att.rid ? this.data.rooms[s.att.rid] : null;
        return { i: s.att.id, n: s.att.n || '', m: !!s.att.m, pg: s.att.pg || '', s: r ? (r.st === 'wait' ? 'w' : r.st === 'done' ? 'd' : 'p') : '' };
      });
    }
    return out;
  }
  broadcastPresence(exceptId) {
    const msg = JSON.stringify(this.presence(exceptId, true));
    for (const s of this.live(exceptId)) s.send(msg);
  }

  roomMsg(r) {
    return JSON.stringify({ t: 'room', now: this.io.now(), room: {
      id: r.id, g: r.g, v: r.v, st: r.st, at: r.at || 0, round: r.round || 1,
      inv: r.inv ? { n: r.inv.n, acc: r.inv.acc, until: r.inv.until } : null,
      pl: r.pl.map(p => ({ id: p.id, n: p.n, m: !!p.m, fin: !!p.fin, sc: p.sc, lbl: p.lbl || '', again: !!p.again, left: !!p.left, away: !!(p.away && !p.left) })),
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
    r.pl = active.map(p => ({ id: p.id, did: p.did, n: p.n, m: p.m, fin: false, sc: null, lbl: '', again: false, left: false, away: p.away || 0 }));
    r.st = 'go';
    r.at = this.io.now() + COUNTDOWN_MS;
    r.round = (r.round || 1) + 1;
    if (GAMES[r.g] && GAMES[r.g].levels) {
      const others = GAMES[r.g].levels.filter(l => l !== r.v);
      if (others.length) r.v = pick(others);
    }
    return true;
  }

  // away = the connection dropped (they may come back); otherwise they chose to leave
  leaveRoom(s, exceptId, away) {
    const a = s.att;
    if (!a || !a.rid) return;
    const r = this.data.rooms[a.rid];
    s.setAtt(Object.assign({}, a, { rid: '' }));
    if (!r) return;
    if (r.inv && r.inv.from === a.id) this.uninvite(r, 'x', exceptId);
    const p = r.pl.find(q => q.id === a.id);
    if (p) {
      if (r.st === 'wait') r.pl = r.pl.filter(q => q.id !== a.id);
      else if (away) p.away = p.away || this.io.now();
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
      // coming back after the connection dropped (or the page reloaded): the same place in the same game
      const rr = m.rid ? this.data.rooms[String(m.rid).slice(0, 12)] : null;
      const rp = rr && m.pid ? rr.pl.find(q => q.id === String(m.pid).slice(0, 12) && q.did === did && !q.left) : null;
      const olds = this.live().filter(o => o.att.did === did && !(a.id && o.att.id === a.id));
      const att = { t0: this.io.now(), id: rp ? rp.id : (a.id || rid(10)), did, pg: String(m.pg || '').replace(/[^a-z0-9-]/g, '').slice(0, 20), m: !!(tok && m.tok && m.tok === tok), rid: rp ? rr.id : '', n: '' };
      if (att.m) att.n = 'Max';
      else if (m.n) { const c = this.checkName(att, m.n); if (c.ok) att.n = c.name; }
      // the same device opened the site again (a second tab or a reload): close the old connection
      for (const o of olds) {
        if (!(rp && o.att.id === rp.id)) this.leaveRoom(o, o.att.id);
        o.setAtt({});
        o.close(4000, 'replaced');
      }
      s.setAtt(att);
      if (rp) rp.away = 0;
      s.send(JSON.stringify({ t: 'hi', id: att.id, m: att.m, n: att.n, off: this.data.off, now: this.io.now(), resumed: !!rp }));
      if (rp) { this.sendRoom(rr); await this.save(); }
      if (this.tidy()) await this.save();
      // a challenge that came in while this device was switching pages
      for (const r of Object.values(this.data.rooms)) {
        if (r.inv && !r.inv.acc && r.inv.did === did) { if (!r.inv.n && att.n) r.inv.n = att.n; s.send(JSON.stringify(this.chinMsg(r))); }
      }
      this.broadcastPresence();
      return;
    }
    if (!a.id) return; // must say hello first
    if (this.sweep()) await this.save();

    if (m.t === 'me') {
      const c = this.checkName(a, m.n);
      if (!c.ok) { s.send(JSON.stringify({ t: 'mename', ok: false, why: c.why })); return; }
      s.setAtt(Object.assign({}, a, { n: c.name }));
      s.send(JSON.stringify({ t: 'mename', ok: true, n: c.name }));
      this.broadcastPresence();
      return;
    }

    if (m.t === 'cha') { // the answer to a challenge
      const r = this.data.rooms[String(m.r || '')];
      if (!r || !r.inv || r.inv.did !== a.did || r.inv.acc || this.data.off) { s.send(JSON.stringify({ t: 'chgone', r: String(m.r || '').slice(0, 12) })); return; }
      if (!m.ok) {
        this.data.cool[r.inv.fd + '>' + a.did] = this.io.now() + this.cfg.cool;
        if (!r.inv.n && a.n) r.inv.n = a.n;
        this.uninvite(r, 'no');
      } else {
        if (!r.inv.n && a.n) r.inv.n = a.n;
        r.inv.acc = true; r.inv.until = this.io.now() + this.cfg.arrive;
        this.sendRoom(r);
        s.send(JSON.stringify({ t: 'chgo', r: r.id, g: r.g, v: r.v }));
      }
      await this.save();
      this.broadcastPresence();
      return;
    }

    if (m.t === 'join') {
      if (this.data.off) { s.send(JSON.stringify({ t: 'closed' })); return; }
      const g = GAMES[m.g] ? m.g : null;
      if (!g) return;
      const c = this.checkName(a, m.n || a.n);
      if (!c.ok) { s.send(JSON.stringify({ t: 'name', why: c.why })); return; }
      const name = c.name;
      if (a.n !== name) s.setAtt(Object.assign({}, s.att, { n: name }));
      this.leaveRoom(s);
      const cfg = GAMES[g];
      const now = this.io.now();
      const want = g === 'golf' && cfg.variants.indexOf(m.v) >= 0 ? m.v : null;
      const fresh = () => {
        const x = { id: rid(8), g, v: g === 'golf' ? (want || cfg.def) : pick(cfg.levels), st: 'wait', at: 0, made: now, round: 1, pl: [] };
        this.data.rooms[x.id] = x;
        return x;
      };
      let r = null, target = null, chWhy = '';
      // coming to play a friend who challenged me
      if (m.room) {
        const x = this.data.rooms[String(m.room)];
        if (x && x.g === g && x.st === 'wait' && x.inv && x.inv.acc && x.inv.did === s.att.did) { r = x; r.inv = null; r.priv = false; }
        else s.send(JSON.stringify({ t: 'chgone', r: String(m.room).slice(0, 12) }));
      }
      // challenging someone: a room of my own, kept for the two of us
      if (!r && m.ch) {
        target = this.byId(String(m.ch).slice(0, 20));
        chWhy = this.canInvite(s.att, target, '');
        if (!chWhy) r = fresh();
      }
      if (!r) {
        const open = Object.values(this.data.rooms)
          .filter(x => x.g === g && !x.priv && (!want || x.v === want) && x.pl.filter(p => !p.left).length < cfg.max &&
            (x.st === 'wait' || (x.st === 'go' && x.at - now > 1500)))
          .sort((x, y) => (y.st === 'go') - (x.st === 'go') || x.made - y.made);
        r = open[0] || fresh();
      }
      // two players with the same name in one game get a number
      let shown = name, k = 2;
      while (r.pl.some(p => !p.left && p.n === shown)) shown = name + ' ' + (k++);
      r.pl.push({ id: a.id, did: s.att.did, n: shown, m: !!a.m, fin: false, sc: null, lbl: '', again: false, left: false });
      s.setAtt(Object.assign({}, s.att, { rid: r.id }));
      if (m.ch && !chWhy && target) this.invite(s, r, target);
      else if (m.ch) s.send(JSON.stringify({ t: 'chfail', why: chWhy || 'gone', n: target ? target.att.n : '' }));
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

    if (m.t === 'ch') { // challenge someone from the waiting room
      if (!r || r.st !== 'wait' || r.pl.filter(p => !p.left).length !== 1) return;
      const t = this.byId(String(m.to || '').slice(0, 20));
      const why = this.canInvite(a, t, r.id);
      if (why) { s.send(JSON.stringify({ t: 'chfail', why, n: t ? t.att.n : '' })); return; }
      this.invite(s, r, t);
      await this.save();
      this.sendRoom(r);
      this.broadcastPresence();
      return;
    }

    if (m.t === 'chx') { // cancel my challenge
      if (r && r.inv && r.inv.from === a.id) { this.uninvite(r, 'x'); await this.save(); this.broadcastPresence(); }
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
    this.leaveRoom(s, a.id, true);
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
        for (const r of Object.values(this.data.rooms)) if (r.inv) this.uninvite(r, 'x');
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
        for (const s of this.live()) {
          const sc = s.att.n ? cleanName(s.att.n) : null;
          if (sc && sc.ok && (sc.key === key || sc.first === key)) s.setAtt(Object.assign({}, s.att, { n: '' }));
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
