// Dropped connections: "reconnecting", coming back to the same game, and giving up after a while.
// In-process with a pretend clock: node test/resume.test.mjs
import { Hub } from '../src/hub.js';
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };

let clock = 1e12;
const socks = [];
const hub = new Hub({ sockets: () => socks.filter(s => !s.closed), load: async () => null, save: async () => {}, now: () => clock, maxToken: async () => 'MAXTOK' });
await hub.ready();
function sock() {
  const s = { att: {}, msgs: [], closed: false };
  s.setAtt = a => { s.att = a; };
  s.send = t => { if (t !== 'pong') s.msgs.push(JSON.parse(t)); };
  s.close = () => { s.closed = true; };
  s.last = t => [...s.msgs].reverse().find(m => m.t === t);
  s.room = () => { const m = s.last('room'); return m && m.room; };
  s.do = o => hub.message(s, JSON.stringify(o));
  socks.push(s);
  return s;
}
const drop = async s => { s.closed = true; await hub.close(s); };
const me = (s, n) => s.room().pl.find(p => p.n === n);

const max = sock(), rob = sock();
await max.do({ t: 'hi', did: 'dMax', pg: 'sjb', tok: 'MAXTOK' });
await rob.do({ t: 'hi', did: 'dRob', pg: 'sjb', n: 'Rob' });
await max.do({ t: 'join', g: 'sjb', n: 'Max' });
await rob.do({ t: 'join', g: 'sjb', n: 'Rob' });
const rid = rob.room().id, maxId = max.att.id;
clock += 6000;
ok(rob.room().st === 'go', 'race on');

// the iPad's connection drops in the middle of the race
await drop(max);
ok(me(rob, 'Max').away && !me(rob, 'Max').left, 'Rob sees Max as reconnecting, not gone');
clock += 8000;
const max2 = sock();
await max2.do({ t: 'hi', did: 'dMax', pg: 'sjb', tok: 'MAXTOK', rid, pid: maxId });
ok(max2.last('hi').resumed && max2.att.id === maxId && max2.att.rid === rid, 'the iPad comes back into the same race with the same player');
ok(!me(rob, 'Max').away && max2.room() && max2.room().id === rid, 'Max is back for both of them');

// someone else's device can't take Max's place
const sneak = sock();
await sneak.do({ t: 'hi', did: 'dOther', pg: 'sjb', rid, pid: maxId });
ok(!sneak.last('hi').resumed && sneak.att.id !== maxId, 'another device cannot take over Max’s place');

// Rob finishes; Max's iPad drops on the results screen and comes back; rematch works
await rob.do({ t: 'fin', sc: 20000, lbl: '0:20.0' });
await max2.do({ t: 'fin', sc: 30000, lbl: '0:30.0' });
ok(rob.room().st === 'done', 'results');
await max2.do({ t: 'again' });
await drop(max2);
ok(me(rob, 'Max').away && me(rob, 'Max').again, 'Max tapped Rematch, then his connection dropped');
await rob.do({ t: 'again' });
ok(rob.room().st === 'go' && rob.room().round === 2, 'the rematch starts (Max is only reconnecting)');
const max3 = sock();
await max3.do({ t: 'hi', did: 'dMax', pg: 'sjb', tok: 'MAXTOK', rid, pid: maxId });
ok(max3.last('hi').resumed && max3.room().st === 'go' && max3.room().round === 2, 'Max’s iPad comes back straight into the rematch');

// gone for good: after 45 seconds the other player isn't kept waiting
clock += 6000;
await drop(max3);
await rob.do({ t: 'fin', sc: 15000, lbl: '0:15.0' });
ok(rob.room().st === 'go', 'Rob finished; the game waits a little for Max');
clock += 46000;
await rob.do({ t: 'chk' });
ok(me(rob, 'Max').left && rob.room().st === 'done', 'after 45 seconds Max counts as left and Rob gets his results');
const late = sock();
await late.do({ t: 'hi', did: 'dMax', pg: 'sjb', tok: 'MAXTOK', rid, pid: maxId });
ok(!late.last('hi').resumed, 'too late to come back to that game');

// someone on the results screen can be challenged
await late.do({ t: 'join', g: 'golf', n: 'Max' });
clock += 5000;
const pres = late.last('pres');
const robWho = pres && pres.who.find(w => w.i === rob.att.id);
ok(robWho && robWho.s === 'd', 'Rob shows as "just finished a game"');
await late.do({ t: 'ch', to: rob.att.id });
ok(rob.last('chin') && rob.last('chin').n === 'Max', 'Max can challenge Rob while Rob is on the results screen');

// a reload without coming back (a second tab): the old connection leaves properly
const a1 = sock(), b1 = sock();
await a1.do({ t: 'hi', did: 'dA', pg: 'golf', n: 'Ann' });
await b1.do({ t: 'hi', did: 'dB', pg: 'golf', n: 'Ben' });
await a1.do({ t: 'join', g: 'golf', v: 'pro', n: 'Ann' });
await b1.do({ t: 'join', g: 'golf', v: 'pro', n: 'Ben' });
clock += 6000;
const a2 = sock();
await a2.do({ t: 'hi', did: 'dA', pg: 'golf', n: 'Ann' });
ok(a1.closed && me(b1, 'Ann').left, 'a fresh page on the same device (not coming back) leaves the old game');
ok(b1.room().st === 'done' || b1.room().pl.filter(p => !p.left).length === 1, 'Ben is not stuck waiting for Ann');

console.log(fails ? fails + ' FAILED' : 'ALL OK');
process.exit(fails ? 1 : 0);
