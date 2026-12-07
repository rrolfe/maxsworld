// Challenges, tested in-process with a pretend clock: node test/challenge.test.mjs
import { Hub } from '../src/hub.js';
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };

let clock = 1e12;
const socks = [];
let stored = null;
const hub = new Hub({
  sockets: () => socks.filter(s => !s.closed),
  load: async () => stored, save: async d => { stored = JSON.parse(JSON.stringify(d)); },
  now: () => clock, maxToken: async () => 'MAXTOK',
});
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
const leave = async s => { s.closed = true; await hub.close(s); };

const max = sock(), liam = sock(), ava = sock(), kid = sock();
await max.do({ t: 'hi', did: 'dMax', pg: 'arcade', tok: 'MAXTOK' });
await liam.do({ t: 'hi', did: 'dLiam', pg: 'turbo-kart', n: 'liam b' });
await ava.do({ t: 'hi', did: 'dAva', pg: 'sky-hero', n: 'Ava' });
await kid.do({ t: 'hi', did: 'dKid', pg: 'arcade' });
const pres = max.last('pres');
const whoL = pres.who.find(w => w.i === liam.att.id);
ok(whoL && whoL.n === 'Liam B.' && whoL.pg === 'turbo-kart', "who's here shows Liam B. playing Turbo Kart");
ok(pres.who.find(w => w.i === max.att.id).m && pres.who.find(w => w.i === max.att.id).n === 'Max', 'Max shows as Max with the star');
ok(pres.who.find(w => w.i === kid.att.id).n === '', 'a player with no name shows without one');
const bad = sock(); await bad.do({ t: 'hi', did: 'dBad', pg: 'arcade', n: 'poop' });
ok(max.last('pres').who.find(w => w.i === bad.att.id).n === '', 'a rude name never reaches the list');
const fake = sock(); await fake.do({ t: 'hi', did: 'dFake', pg: 'arcade', n: 'Max' });
ok(max.last('pres').who.find(w => w.i === fake.att.id).n === '', 'someone else typing Max is not shown as Max');

// Max goes to golf (new socket) and challenges Liam from the arcade's list
await leave(max);
const maxG = sock(); await maxG.do({ t: 'hi', did: 'dMax', pg: 'golf', tok: 'MAXTOK' });
await maxG.do({ t: 'join', g: 'golf', v: 'pro', ch: liam.att.id });
let r = maxG.room();
ok(r && r.st === 'wait' && r.v === 'pro' && r.inv && r.inv.n === 'Liam B.' && !r.inv.acc, 'Max waits in his own Pro room for Liam');
const chin = liam.last('chin');
ok(chin && chin.n === 'Max' && chin.m && chin.g === 'golf' && chin.v === 'pro' && chin.r === r.id, 'Liam gets "Max challenged you" for Golf Pro');
ok(!ava.last('chin'), 'nobody else gets it');
ok(maxG.last('pres').games.golf.w === 0, 'a challenge room is not shown as open to join');
// a stranger looking for golf does not end up in Max's challenge room
const rnd = sock(); await rnd.do({ t: 'hi', did: 'dRnd', pg: 'golf' });
await rnd.do({ t: 'join', g: 'golf', v: 'pro', n: 'Zoe' });
ok(rnd.room().id !== r.id, 'a random player is not put in the challenge room');
await leave(rnd);
// busy checks
await ava.do({ t: 'hi', did: 'dAva', pg: 'sky-hero', n: 'Ava' });
const ava2 = sock(); await ava2.do({ t: 'hi', did: 'dAva2', pg: 'golf', n: 'Nia' });
await ava2.do({ t: 'join', g: 'golf', ch: liam.att.id });
ok(ava2.last('chfail') && ava2.last('chfail').why === 'busy2', 'Liam can only have one challenge at a time');
ok(ava2.room() && ava2.room().inv === null, 'the second challenger just waits normally');
await leave(ava2);

// Liam says yes
await liam.do({ t: 'cha', r: chin.r, ok: true });
const go = liam.last('chgo');
ok(go && go.r === r.id && go.g === 'golf', 'Liam is sent to Golf');
ok(maxG.room().inv.acc, 'Max sees "Liam said yes"');
// Liam's page changes to golf (old socket closes, new one joins the room)
await leave(liam);
ok(maxG.room().inv && maxG.room().inv.acc, 'the challenge waits while Liam switches pages');
const liamG = sock(); await liamG.do({ t: 'hi', did: 'dLiam', pg: 'golf', n: 'Liam B.' });
await liamG.do({ t: 'join', g: 'golf', n: 'Liam B.', room: go.r });
r = liamG.room();
ok(r && r.id === go.r && r.st === 'go' && r.pl.length === 2 && r.inv === null, 'Liam joins Max and the countdown starts');
ok(maxG.room().st === 'go', 'Max sees the countdown too');

// Ava says no thanks
const maxS = sock(); await maxS.do({ t: 'hi', did: 'dMax2', pg: 'sjb', n: 'Sam' });
await maxS.do({ t: 'join', g: 'sjb', n: 'Sam' });
ok(maxS.room().st === 'wait' && !maxS.room().inv, 'Sam waits in Super Jacob');
await maxS.do({ t: 'ch', to: ava.att.id });
ok(maxS.room().inv && ava.last('chin') && ava.last('chin').n === 'Sam' && ava.last('chin').g === 'sjb', 'Sam challenges Ava from the waiting room');
await ava.do({ t: 'cha', r: ava.last('chin').r, ok: false });
ok(maxS.last('chno') && maxS.last('chno').why === 'no' && maxS.last('chno').n === 'Ava', 'Sam hears Ava said no');
ok(maxS.room().inv === null, 'the room is open to anyone again');
clock += 5000;
await maxS.do({ t: 'ch', to: ava.att.id });
ok(maxS.last('chfail') && maxS.last('chfail').why === 'cool', 'Sam cannot pester Ava again right away');
clock += 61000;
await maxS.do({ t: 'ch', to: ava.att.id });
ok(maxS.room().inv && maxS.room().inv.n === 'Ava', 'a minute later he can');
// too fast
await maxS.do({ t: 'ch', to: kid.att.id });
ok(maxS.last('chfail').why === 'fast', 'one challenge every few seconds');
// no answer
const before = ava.msgs.length;
clock += 31000;
await maxS.do({ t: 'chk' });
ok(maxS.last('chno') && maxS.last('chno').why === 'time', 'no answer in 30 seconds: Sam is told');
ok(ava.msgs.slice(before).some(m => m.t === 'chend'), "Ava's popup is closed");
ok(maxS.room().inv === null, 'room open again');
// an answer after the time is up
await ava.do({ t: 'cha', r: maxS.room().id, ok: true });
ok(ava.last('chgone'), 'a late yes is told the challenge is over');
// cancel
clock += 5000;
await maxS.do({ t: 'ch', to: kid.att.id });
ok(kid.last('chin') && kid.last('chin').n === 'Sam', 'a player with no name can be challenged');
await maxS.do({ t: 'chx' });
ok(kid.last('chend') && kid.last('chend').why === 'x', 'cancel closes their popup');
// challenger leaves: popup closes
clock += 5000;
await maxS.do({ t: 'ch', to: kid.att.id });
const kidBefore = kid.msgs.length;
await leave(maxS);
ok(kid.msgs.slice(kidBefore).some(m => m.t === 'chend'), 'the challenger leaving closes the popup');
// yes, but never arrives
const sam2 = sock(); await sam2.do({ t: 'hi', did: 'dSam2', pg: 'golf', n: 'Sam' });
await sam2.do({ t: 'join', g: 'golf', ch: kid.att.id });
await kid.do({ t: 'cha', r: kid.last('chin').r, ok: true });
clock += 46000;
await sam2.do({ t: 'chk' });
ok(sam2.last('chno') && sam2.last('chno').why === 'late', "said yes but didn't come: Sam is told");
// someone playing with friends can't be challenged
await sam2.do({ t: 'ch', to: liamG.att.id });
clock += 5000;
await sam2.do({ t: 'ch', to: liamG.att.id });
ok(sam2.last('chfail').why === 'busy', 'a player in the middle of a friends game is busy');
// a challenge waiting while the friend switches page is sent again
clock += 5000;
await sam2.do({ t: 'ch', to: kid.att.id });
await leave(kid);
const kid2 = sock(); await kid2.do({ t: 'hi', did: 'dKid', pg: 'turbo-kart' });
ok(kid2.last('chin') && kid2.last('chin').n === 'Sam', 'the popup follows them to the next page');
// set a name from the list
await kid2.do({ t: 'me', n: 'jo' });
ok(kid2.last('mename').ok && kid2.last('mename').n === 'Jo', 'a player can add their name from the list');
await kid2.do({ t: 'me', n: 'butt' });
ok(!kid2.last('mename').ok, 'rude names are refused there too');
// switched off
await hub.admin({ a: 'off' });
ok(kid2.last('chend'), 'switching off ends challenges');
await hub.admin({ a: 'on' });
// blocked name disappears from the list
await hub.admin({ a: 'block', name: 'Jo' });
ok(kid2.att.n === '', 'a blocked name is taken off the list');
ok(stored && stored.cool, 'state is saved');
console.log(fails ? fails + ' FAILED' : 'ALL OK');
process.exit(fails ? 1 : 0);
