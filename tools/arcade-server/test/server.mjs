// Local test server: serves the Max's World files and runs the same hub.js as the Cloudflare server,
// with a tiny WebSocket implementation. Usage: node test/server.mjs [port] [siteRoot]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Hub } from '../src/hub.js';
import { Vault, vaultHttp } from '../src/vault.js';

const PORT = Number(process.argv[2] || 8899);
const ROOT = path.resolve(process.argv[3] || new URL('../../..', import.meta.url).pathname);
const ADMIN_KEY = process.env.ADMIN_KEY || 'testkey';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };

let stored = null;
const sockets = new Set();
const hub = new Hub({
  sockets: () => [...sockets].filter(s => !s.closed),
  load: async () => stored && JSON.parse(stored),
  save: async d => { stored = JSON.stringify(d); },
  now: () => Date.now(),
  maxToken: async () => crypto.createHmac('sha256', ADMIN_KEY).update('max-ipad').digest('hex').slice(0, 32),
});

// the Card Vault, with storage in memory and a pretend Card Mailbox that keeps uploads in memory
const vstore = new Map();
const vault = new Vault({
  get: async k => vstore.has(k) ? JSON.parse(vstore.get(k)) : undefined,
  put: async (k, v) => { vstore.set(k, JSON.stringify(v)); },
  delete: async k => { vstore.delete(k); },
  list: async prefix => new Map([...vstore].filter(([k]) => k.startsWith(prefix)).map(([k, v]) => [k, JSON.parse(v)])),
}, ADMIN_KEY);
export const uploads = [];
const fakeMailbox = async (p, init) => {
  const u = new URL('https://mailbox' + p);
  const out = o => new Response(JSON.stringify(o), { status: 200, headers: { 'Content-Type': 'application/json' } });
  if (u.pathname === '/status') return out({ ok: true, open: true, waiting: 0 });
  const q = u.searchParams;
  uploads.push({ name: q.get('name'), slug: q.get('slug'), up: q.get('up'), i: +q.get('i'), n: +q.get('n'), len: String(init.body || '').length });
  return out({ ok: true, saved: +q.get('i') + 1, of: +q.get('n') });
};
const jsonRes = (o, status) => new Response(JSON.stringify(o), { status: status || 200, headers: { 'Content-Type': 'application/json' } });
async function toFetchRequest(req, url) {
  const chunks = []; for await (const c of req) chunks.push(c);
  const body = Buffer.concat(chunks);
  return new Request('http://x' + url.pathname + url.search, { method: req.method, headers: { 'Content-Type': req.headers['content-type'] || 'text/plain' }, body: req.method === 'GET' ? undefined : body });
}

function frame(text) {
  const p = Buffer.from(text);
  let h;
  if (p.length < 126) h = Buffer.from([0x81, p.length]);
  else if (p.length < 65536) { h = Buffer.alloc(4); h[0] = 0x81; h[1] = 126; h.writeUInt16BE(p.length, 2); }
  else { h = Buffer.alloc(10); h[0] = 0x81; h[1] = 127; h.writeBigUInt64BE(BigInt(p.length), 2); }
  return Buffer.concat([h, p]);
}

function makeSocket(sock) {
  const s = {
    att: {}, closed: false, last: Date.now(),
    seen() { return s.last; },
    setAtt(a) { s.att = a; },
    send(t) { if (!s.closed && !s.dead) try { sock.write(frame(t)); } catch (e) { /* gone */ } },
    close(code) { if (s.closed) return; const b = Buffer.alloc(4); b[0] = 0x88; b[1] = 2; b.writeUInt16BE(code || 1000, 2); try { sock.write(b); sock.end(); } catch (e) { /* gone */ } finish(); },
  };
  let buf = Buffer.alloc(0);
  async function finish() { if (s.closed) return; s.closed = true; sockets.delete(s); await hub.ready(); await hub.close(s); }
  sock.on('data', async chunk => {
    if (s.dead) return; // a test pretending this connection died without closing (an iPad asleep)
    s.last = Date.now();
    buf = Buffer.concat([buf, chunk]);
    while (buf.length >= 2) {
      const op = buf[0] & 15, masked = buf[1] & 128;
      let len = buf[1] & 127, off = 2;
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
      const need = off + (masked ? 4 : 0) + len;
      if (buf.length < need) return;
      let data = buf.subarray(off + (masked ? 4 : 0), need);
      if (masked) { const k = buf.subarray(off, off + 4); data = Buffer.from(data.map((b, i) => b ^ k[i % 4])); }
      buf = buf.subarray(need);
      if (op === 8) { s.close(1000); return; }
      if (op === 9) continue;
      if (op === 1) { await hub.ready(); await hub.message(s, data.toString()); }
    }
  });
  sock.on('close', finish);
  sock.on('error', finish);
  return s;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type', 'Cache-Control': 'no-store' };
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); res.end(); return; }
  if (url.pathname === '/status') { await hub.ready(); res.writeHead(200, { ...cors, 'Content-Type': 'application/json' }); res.end(JSON.stringify(hub.presence())); return; }
  // test only: make a player's connection go silent, like an iPad that fell asleep (?id=player id)
  if (url.pathname === '/test/deaden') {
    let n = 0; for (const x of sockets) if (x.att && x.att.id === url.searchParams.get('id')) { x.dead = true; n++; }
    res.writeHead(200, { ...cors, 'Content-Type': 'application/json' }); res.end(JSON.stringify({ deadened: n })); return;
  }
  if (url.pathname === '/vault/uploads') { res.writeHead(200, { ...cors, 'Content-Type': 'application/json' }); res.end(JSON.stringify(uploads)); return; }
  if (url.pathname.startsWith('/vault/')) {
    const r = await vaultHttp(await toFetchRequest(req, url), vault, ADMIN_KEY, fakeMailbox, jsonRes);
    res.writeHead(r.status, { ...cors, 'Content-Type': 'application/json' }); res.end(await r.text()); return;
  }
  if (url.pathname === '/admin' && req.method === 'POST') {
    let body = '';
    req.on('data', c => { body += c; });
    req.on('end', async () => {
      await hub.ready();
      let b = null; try { b = JSON.parse(body); } catch (e) { /* bad */ }
      if (!b || b.key !== ADMIN_KEY) { res.writeHead(403, { ...cors, 'Content-Type': 'application/json' }); res.end('{"ok":false,"error":"Wrong key"}'); return; }
      res.writeHead(200, { ...cors, 'Content-Type': 'application/json' });
      res.end(JSON.stringify(b.a === 'vkeys' || b.a === 'vreset' ? await vault.admin(b) : await hub.admin(b)));
    });
    return;
  }
  let p = path.join(ROOT, decodeURIComponent(url.pathname));
  if (!p.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
  if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
  if (!fs.existsSync(p)) { res.writeHead(404); res.end('not found'); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(p).pipe(res);
});

server.on('upgrade', (req, sock) => {
  if (!req.url.startsWith('/ws')) { sock.destroy(); return; }
  const accept = crypto.createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
  sockets.add(makeSocket(sock));
});

server.listen(PORT, () => console.log('test server on http://127.0.0.1:' + PORT + ' serving ' + ROOT));
