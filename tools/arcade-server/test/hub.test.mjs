// Protocol test against the local test server: node test/hub.test.mjs (server must be running on 8899)
import crypto from 'node:crypto';
import { cleanName } from '../src/hub.js';
const BASE = 'http://127.0.0.1:' + (process.env.PORT || 8899);
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

function client(did, pg, tok) {
  const ws = new WebSocket(BASE.replace('http', 'ws') + '/ws');
  const c = { ws, msgs: [], room: null, pres: null, id: null };
  ws.onmessage = e => { if (e.data === 'pong') { c.msgs.push({ t: 'pong' }); return; } const m = JSON.parse(e.data); c.msgs.push(m); if (m.t === 'room') c.room = m.room; if (m.t === 'pres') c.pres = m; if (m.t === 'hi') c.id = m.id; if (m.t === 'left') c.room = null; };
  c.send = o => ws.send(typeof o === 'string' ? o : JSON.stringify(o));
  c.open = new Promise(r => { ws.onopen = () => { c.send({ t: 'hi', did, pg, tok }); r(); }; });
  c.last = t => [...c.msgs].reverse().find(m => m.t === t);
  return c;
}
const admin = async body => (await fetch(BASE + '/admin', { method: 'POST', body: JSON.stringify(Object.assign({ key: 'testkey' }, body)) })).json();

// names
ok(cleanName('liam b').name === 'Liam B.', 'name: liam b -> Liam B.');
ok(cleanName('  Ava  ').name === 'Ava', 'name: Ava');
ok(!cleanName('p00p').ok, 'name: p00p rejected (letters only)');
ok(!cleanName('poop').ok, 'name: poop rejected');
ok(!cleanName('Shithead').ok, 'name: rude part rejected');
ok(cleanName('Cassidy').ok && cleanName('Hassan').ok, 'name: Cassidy and Hassan allowed');
ok(!cleanName('Liam Brown').ok, 'name: full last name rejected');
ok(!cleanName('a').ok && !cleanName('Abcdefghijk').ok, 'name: too short / too long rejected');

const A = client('devA', 'golf'), B = client('devB', 'golf'), C = client('devC', 'arcade');
await Promise.all([A.open, B.open, C.open]); await sleep(300);
ok(A.id && B.id && C.id, 'everyone said hello');
ok(C.pres && C.pres.on === 3, 'presence counts 3 online (' + (C.pres && C.pres.on) + ')');

A.send({ t: 'join', g: 'golf', n: 'Max' }); await sleep(200);
ok(A.last('name') && /taken/.test(A.last('name').why), 'Max is reserved without the token');
A.send({ t: 'join', g: 'golf', n: 'p00p' }); await sleep(200);
ok(A.last('name') && /letters only/i.test(A.last('name').why), 'bad name gets the help text');
A.send({ t: 'join', g: 'golf', n: 'liam b', v: 'c1' }); await sleep(250);
ok(A.room && A.room.st === 'wait' && A.room.pl.length === 1 && A.room.pl[0].n === 'Liam B.', 'Liam waits in a golf room');
ok(C.pres.games.golf.w === 1, 'arcade sees 1 waiting in golf');

const tok = crypto.createHmac('sha256', 'testkey').update('max-ipad').digest('hex').slice(0, 32);
const atok = (await admin({ a: 'maxtok' })).tok;
ok(atok === tok, 'admin returns the Max token');
B.ws.close(); await sleep(200);
const M = client('devB', 'golf', tok); await M.open; await sleep(200);
ok(M.last('hi').m === true, 'Max iPad recognised by token');
M.send({ t: 'join', g: 'golf', n: 'whatever' }); await sleep(250);
ok(M.room && M.room.st === 'go' && M.room.pl.map(p => p.n).join() === 'Liam B.,Max', 'Max joins Liam: countdown starts');
ok(M.room.pl[1].m === true, 'Max has the badge flag');
ok(A.room.at - Date.now() > 3000, 'start time is about 5 seconds away');
ok(C.pres.games.golf.p === 2 && C.pres.games.golf.w === 0, 'arcade sees 2 playing');

// state relay + rate limit
M.send({ t: 'st', d: { h: 0, s: 1, x: 10, y: 20 } }); await sleep(150);
ok(A.last('st') && A.last('st').d.x === 10 && A.last('st').id === M.id, 'state relayed to the other player');
for (let i = 0; i < 40; i++) M.send({ t: 'st', d: { i } });
await sleep(300);
const got = A.msgs.filter(m => m.t === 'st').length;
ok(got <= 17, 'state messages are rate limited (' + got + ')');

// reactions
M.send({ t: 're', i: 1 }); M.send({ t: 're', i: 2 }); await sleep(200);
ok(A.msgs.filter(m => m.t === 're').length === 1 && A.last('re').n === 'Max' && A.last('re').i === 1, 'reaction relayed, spam limited');
M.send({ t: 're', i: 99 }); await sleep(100);

// finishing too early is ignored
A.send({ t: 'fin', sc: 12, lbl: '12 hits' }); await sleep(150);
ok(!A.room.pl[0].fin, 'finishing before the start is ignored');
await sleep(Math.max(0, A.room.at - Date.now() + 100));
A.send({ t: 'fin', sc: 12, lbl: '12 hits' }); await sleep(150);
ok(A.room.pl[0].fin && A.room.st === 'go', 'Liam finished, Max still playing');
M.send({ t: 'fin', sc: 10, lbl: '10 hits' }); await sleep(150);
ok(A.room.st === 'done' && M.room.st === 'done', 'both finished: results');

// rematch
A.send({ t: 'again' }); await sleep(150);
ok(M.room.pl[0].again && M.room.st === 'done', 'Liam wants a rematch');
M.send({ t: 'again' }); await sleep(150);
ok(M.room.st === 'go' && M.room.round === 2 && !M.room.pl[0].fin, 'rematch starts round 2');

// someone leaves during the race
A.send({ t: 'leave' }); await sleep(200);
ok(!A.room, 'Liam left');
ok(M.room.pl[0].left === true || M.room.st === 'wait', 'Max sees Liam left (' + M.room.st + ')');

// SJB room gets a level, a 3rd player can join a waiting race
const D = client('devD', 'sjb'), E = client('devE', 'sjb'), F = client('devF', 'sjb');
await Promise.all([D.open, E.open, F.open]); await sleep(150);
D.send({ t: 'join', g: 'sjb', n: 'Ava' }); await sleep(150);
ok(D.room && /^[1-4]-[12]$/.test(D.room.v), 'race level picked: ' + (D.room && D.room.v));
E.send({ t: 'join', g: 'sjb', n: 'Ava' }); await sleep(150);
ok(E.room.pl.map(p => p.n).join() === 'Ava,Ava 2', 'same names get a number');
F.send({ t: 'join', g: 'sjb', n: 'Noah' }); await sleep(150);
ok(F.room.id === D.room.id && F.room.pl.length === 3, 'third player joins during the countdown');

// a dropped connection: the player is "reconnecting" for a little while (they can come back), not gone
F.ws.close(); await sleep(250);
ok(D.room.pl.find(p => p.n === 'Noah').away === true && !D.room.pl.find(p => p.n === 'Noah').left, 'a dropped player shows as reconnecting');

// admin: block a name, turn off
let st = await admin({ a: 'block', name: 'Ava' }); await sleep(200);
ok(st.blocked.indexOf('ava') >= 0 && D.last('kicked'), 'blocking Ava kicks her');
const G = client('devG', 'sjb'); await G.open; await sleep(100);
G.send({ t: 'join', g: 'sjb', n: 'ava' }); await sleep(150);
ok(G.last('name'), 'blocked name cannot join');
st = await admin({ a: 'unblock', name: 'Ava' });
ok(st.blocked.indexOf('ava') < 0, 'unblock works');
st = await admin({ a: 'off' }); await sleep(150);
ok(st.off === true && C.pres.off === true, 'multiplayer switched off, arcade told');
G.send({ t: 'join', g: 'sjb', n: 'Zoe' }); await sleep(150);
ok(G.last('closed'), 'joining while off is refused');
st = await admin({ a: 'on' });
ok(st.off === false, 'switched back on');
ok((await fetch(BASE + '/admin', { method: 'POST', body: '{"key":"nope","a":"off"}' })).status === 403, 'wrong admin key refused');

// ping auto-response, same device reopening replaces the old connection
G.send('ping'); await sleep(100);
ok(G.msgs.some(m => m.t === 'pong'), 'ping gets pong');
const G2 = client('devG', 'arcade'); await G2.open; await sleep(200);
ok(G.ws.readyState === 3 || G.ws.readyState === 2, 'old tab of the same device is closed');

for (const c of [A, M, C, D, E, G2]) try { c.ws.close(); } catch (e) {}
await sleep(300);
const fin = await (await fetch(BASE + '/status')).json();
ok(fin.on === 0, 'everyone gone: 0 online');
console.log(fails ? fails + ' FAILED' : 'ALL OK');
process.exit(fails ? 1 : 0);
