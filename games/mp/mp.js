/* Max's Arcade: play with friends.
   Shared by the arcade page and the games that have a friends mode. It talks to the game server
   (games/mp/config.js), shows the name card, the waiting room, the countdown, the reactions and the
   results, and tells the game when to start. The games only send their own progress.

   In a game:
     MP.setup({ g:'golf', title:'Hole-in-One Golf', vLabel:function(v){...}, onStart:function(room){...},
                onState:function(id,data){...}, onQuit:function(){...} });
     MP.play(v)           open the friends card (v = course, or null for any)
     MP.state(data)       send my progress (small object, a few times a second at most)
     MP.finish(sc, lbl)   I'm done: score (lower wins) and how to show it ("12 hits", "1:05.3")
     MP.quit()            leave the game
     MP.others()          [{id, n, m, d (their last state), fin, sc, lbl, left}]
     MP.chips(list)       small score strip: [{n, txt, me}]

   On any other page: MP.here('turbo-kart') shows the player in "who's here" and lets challenges pop up.
   Challenges: anyone waiting in a friends game (or using MP.lobby() on the arcade page) can challenge
   someone who is online. The friend gets a popup; "Play!" takes them to the game and into that room.
*/
(function () {
  'use strict';
  var CFG = window.MP_CFG || {};
  var REACT = ['👍', 'GG!', 'Rematch?', 'Nice one!', '😂', '🔥'];
  var MP = window.MP = { ready: false, id: null, isMax: false, n: '', off: false, pres: null, room: null, inGame: false };
  // the games folder, worked out from where this file was loaded (works from the home page and every game)
  var BASE = (function () {
    var sc = document.currentScript || (function () { var a = document.getElementsByTagName('script'); return a[a.length - 1]; })();
    var src = (sc && sc.src) || '';
    return src.replace(/mp\/mp\.js(\?.*)?$/, '');
  })();
  var GAMES = {
    golf: { t: 'Hole-in-One Golf', dir: 'hole-in-one-golf', e: '⛳', v: function (v) { return v === 'pro' ? 'Pro Course 🔥' : 'Course 1'; } },
    sjb: { t: 'Super Jacob Brothers', dir: 'super-jacob-brothers', e: '🏃', v: function (v) { return v ? 'World ' + v + ' race' : 'Race'; } },
    spin: { t: 'Spin Blades', dir: 'spin-blades', e: '🌀', v: function (v) { return ({ sky: 'Sky Arena', lava: 'Lava Arena', ice: 'Ice Arena' })[v] || 'Battle'; } },
    capy: { t: 'Capybara Hot Spring Race', dir: 'capybara-race', e: '♨️', v: function (v) { return ({ meadow: 'Meadow Run', forest: 'Forest Creek', snow: 'Snowy Hot Spring' })[v] || 'Race'; } },
    wrestle: { t: 'Pixel Wrestling', dir: 'pixel-wrestling', e: '🤼', v: function () { return '1 vs 1 match'; } },
    soccer: { t: 'Pixel Soccer', dir: 'pixel-soccer', e: '⚽', v: function () { return 'Friends match'; } },
    derby: { t: 'Pixel Kickball', dir: 'pixel-kickball', e: '💥', v: function (v) { return 'Home Run Derby · ' + (['Mar Vista Elementary', 'Sunny Park', 'Big League Stadium', 'Moon Base Field'][+v] || ''); } },
    football: { t: 'Pixel Football', dir: 'pixel-football', e: '🏈', v: function () { return 'Friends game'; } },
    galaxy: { t: 'Galaxy Strike', dir: 'galaxy-strike', e: '🚀', v: function (v) { return 'Mission ' + ((+v || 0) + 1); } },
    skystrike: { t: 'Sky Strike', dir: 'sky-strike', e: '✈️', v: function (v) { return 'Mission ' + ((+v || 0) + 1); } },
    skyhero: { t: 'Sky Hero', dir: 'sky-hero', e: '🛩️', v: function (v) { return 'Level ' + ((+v || 0) + 1); } },
    skyclassic: { t: 'Sky Hero Classic', dir: 'sky-hero-classic', e: '🛩️', v: function (v) { return 'Level ' + ((+v || 0) + 1); } },
    plane: { t: 'Paper Plane', dir: 'paper-plane', e: '✈️', v: function () { return '3 throws each'; } },
    pizza: { t: 'Pizza Rocket', dir: 'pizza-rocket', e: '🍕', v: function (v) { return (['Moon Base', 'Mars Diner', 'Ringo Rings'])[+v] || 'Moon Base'; } },
    castle: { t: 'Castle Defense', dir: 'castle-defense', e: '🏰', v: function (v) { return (['Green Meadow', 'Snowy Pass', 'Lava Valley'])[+v] || 'Green Meadow'; } },
    bull: { t: 'Bullseye Quest', dir: 'bullseye-quest', e: '🎯', v: function () { return '10 shots each'; } },
    pong: { t: 'Ping Pong Houses', dir: 'ping-pong-houses', e: '🏓', v: function (v) { return (['Maple Street', 'Sunny Beach', 'Big City', 'Snowy Mountain', 'The Moon'])[+v] || '1 vs 1'; } },
    snow: { t: 'Snowball Fort Fight', dir: 'snowball-fight', e: '❄️', v: function () { return '90-second battle'; } },
    squirt: { t: 'Squirt Gun Showdown', dir: 'squirt-gun-showdown', e: '💦', v: function () { return '90-second battle'; } },
    elf: { t: 'North Pole Helper', dir: 'north-pole-helper', e: '🎁', v: function () { return 'Present Race'; } },
    santa: { t: 'Sneaky Santa', dir: 'sneaky-santa', e: '🎅', v: function (v) { return (['Max’s House', 'Mia & Leo’s House', 'The Puppy House'])[+v] || 'House race'; } },
    hatch: { t: 'Dragon Egg Hatchery', dir: 'dragon-hatchery', e: '🐉', v: function (v) { return (['Fire egg', 'Water egg', 'Leaf egg', 'Cloud egg', 'Crystal egg', 'Star egg'])[+v] || 'Fire egg'; } }
  };
  var PAGES = {
    arcade: 'in the arcade', home: 'on Max’s World', golf: 'in Hole-in-One Golf', sjb: 'in Super Jacob Brothers', spin: 'in Spin Blades', 'spin-blades': 'playing Spin Blades', capy: 'in the Capybara Race', 'capybara-race': 'playing Capybara Race', wrestle: 'in Pixel Wrestling', soccer: 'in Pixel Soccer', derby: 'in Pixel Kickball', football: 'in Pixel Football', galaxy: 'in Galaxy Strike', skystrike: 'in Sky Strike', skyhero: 'in Sky Hero', skyclassic: 'in Sky Hero Classic', plane: 'in Paper Plane', pizza: 'in Pizza Rocket', 'pizza-rocket': 'playing Pizza Rocket', castle: 'in Castle Defense', 'castle-defense': 'playing Castle Defense', hatch: 'in the Dragon Hatchery', 'dragon-hatchery': 'playing Dragon Egg Hatchery',
    'turbo-kart': 'playing Turbo Kart Worlds', 'galaxy-strike': 'playing Galaxy Strike', 'paper-plane': 'playing Paper Plane', bull: 'in Bullseye Quest', 'bullseye-quest': 'playing Bullseye Quest',
    'pixel-kickball': 'playing Pixel Kickball', 'pixel-wrestling': 'playing Pixel Wrestling',
    'sky-hero': 'playing Sky Hero', 'sky-hero-classic': 'playing Sky Hero Classic', 'sky-strike': 'playing Sky Strike',
    'sneaky-santa': 'playing Sneaky Santa', santa: 'in Sneaky Santa', pong: 'in Ping Pong Houses', snow: 'in Snowball Fort Fight', squirt: 'in Squirt Gun Showdown', elf: 'in North Pole Helper', 'pixel-football': 'playing Pixel Football', 'pixel-soccer': 'playing Pixel Soccer'
  };
  function qp(k) { var m = location.search.match(new RegExp('[?&]' + k + '=([^&]*)')); return m ? decodeURIComponent(m[1]).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 20) : ''; }
  var qRoom = qp('room'), qCh = qp('ch'), qV = qp('v');

  function ls(k, v) {
    try {
      if (v === undefined) return localStorage.getItem(k);
      if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v);
    } catch (e) { /* private mode */ }
    return null;
  }
  function serverUrl() {
    var q = location.search.match(/[?&]mpserver=([^&]+)/);
    if (q) ls('mw.mpServer', decodeURIComponent(q[1]));
    return ls('mw.mpServer') || CFG.server || '';
  }
  function did() {
    var d = ls('mw.did');
    if (!d) { d = 'd' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36); ls('mw.did', d); }
    return d;
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(id) { return document.getElementById(id); }

  /* ---------------- connection ---------------- */
  var ws = null, retry = 0, pingT = null, offset = 0, page = '', listeners = {}, pending = [];
  // lastRx: when the server last answered. A connection can die without telling the page (an iPad going to
  // sleep, Wi-Fi switching), so the page pings every 10 seconds and starts over if nothing comes back.
  // resumeInfo: the game this device was in when its connection dropped; it asks to come back to it.
  var lastRx = 0, resumeInfo = null, RESUME_MS = 30000;
  function saveResume() {
    try {
      if (MP.room && MP.room.st !== 'wait' && game) sessionStorage.setItem('mw.resume', JSON.stringify({ rid: MP.room.id, pid: MP.id, g: game.g, t: Date.now() }));
      else sessionStorage.removeItem('mw.resume');
    } catch (e) { /* private mode */ }
  }
  function clearResume() { resumeInfo = null; try { sessionStorage.removeItem('mw.resume'); } catch (e) { /* private mode */ } }
  function on(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); }
  function emit(ev, a, b) { var l = listeners[ev] || [], i; for (i = 0; i < l.length; i++) { try { l[i](a, b); } catch (e) { if (window.console) console.error(e); } } }
  MP.on = on;
  MP.time = function () { return Date.now() + offset; };

  function send(o) {
    if (ws && ws.readyState === 1 && MP.ready) { ws.send(JSON.stringify(o)); return true; }
    // while getting back into a game, keep the things that matter for when the connection is back
    if (o.t === 'join' || (resumeInfo && (o.t === 'fin' || o.t === 'again'))) pending.push(o);
    return false;
  }
  function connect() {
    var url = serverUrl();
    if (!url || !window.WebSocket || ws) return;
    try { ws = new WebSocket(url.replace(/^http/, 'ws').replace(/\/+$/, '') + '/ws'); } catch (e) { ws = null; return; }
    var me = ws;
    ws.onopen = function () {
      retry = 0; lastRx = Date.now();
      var hi = { t: 'hi', did: did(), pg: page, tok: ls('mw.maxtok') || '', n: ls('mw.name') || '' };
      if (resumeInfo) { hi.rid = resumeInfo.rid; hi.pid = resumeInfo.pid; }
      me.send(JSON.stringify(hi));
      clearInterval(pingT);
      pingT = setInterval(function () {
        if (ws !== me) return;
        if (Date.now() - lastRx > 25000) { kill(me); return; }
        if (me.readyState === 1) me.send('ping');
      }, 10000);
    };
    ws.onmessage = function (e) {
      lastRx = Date.now();
      if (e.data === 'pong') return;
      var m; try { m = JSON.parse(e.data); } catch (x) { return; }
      handle(m);
    };
    ws.onclose = function (ev) { dropped(me, ev); };
  }
  // a connection that went quiet: close it and start over
  function kill(me) {
    try { me.onclose = null; me.onmessage = null; me.close(); } catch (e) { /* already gone */ }
    dropped(me, null);
  }
  function dropped(me, ev) {
    if (ws !== me) return;
    clearInterval(pingT); ws = null; MP.ready = false;
    var had = MP.room;
    if (ev && ev.code === 4000) { // this device opened the arcade somewhere else
      MP.room = null; clearResume(); emit('pres', null); if (had) lost(); return;
    }
    if (had && game) {
      // in a game: keep playing and get back in
      if (!resumeInfo) { resumeInfo = { rid: had.id, pid: MP.id, since: Date.now() }; bubble('📡 Reconnecting…', 3000); }
      if (Date.now() - resumeInfo.since > RESUME_MS) { clearResume(); MP.room = null; emit('pres', null); lost(); setTimeout(connect, 3000); return; }
      setTimeout(connect, Math.min(4000, 600 * Math.pow(2, retry++)));
      return;
    }
    MP.room = null; emit('pres', null);
    if (had) lost();
    setTimeout(connect, Math.min(20000, 1500 * Math.pow(2, retry++)));
  }
  // back from sleep, another app or a Wi-Fi change: make sure the connection still works
  function wake() {
    if (!serverUrl() || !window.WebSocket) return;
    if (!ws) { retry = 0; connect(); return; }
    if (Date.now() - lastRx > 12000) {
      var me = ws;
      try { if (me.readyState === 1) me.send('ping'); } catch (e) { /* dead */ }
      setTimeout(function () { if (ws === me && Date.now() - lastRx > 12000) { retry = 0; kill(me); } }, 3500);
    }
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) wake(); });
  window.addEventListener('pageshow', wake);
  window.addEventListener('online', wake);
  window.addEventListener('focus', wake);
  MP.wake = wake;

  function handle(m) {
    if (typeof m.now === 'number') offset = m.now - Date.now();
    if (m.t === 'hi') {
      MP.ready = true; MP.id = m.id; MP.isMax = !!m.m; MP.off = !!m.off; MP.n = m.n || '';
      var was = resumeInfo, p = pending, i;
      resumeInfo = null; pending = [];
      MP.resumed = !!(was && m.resumed);
      if (was && !m.resumed) {
        // too late to get back in: the game moved on
        for (i = p.length - 1; i >= 0; i--) if (p[i].t === 'fin' || p[i].t === 'again') p.splice(i, 1);
        var had = MP.room; MP.room = null; clearResume();
        if (had && had.st === 'wait' && game) join(); else if (had) lost();
      } else if (MP.resumed && MP.room) bubble('✅ Back in the game!', 2500);
      emit('ready');
      for (i = 0; i < p.length; i++) send(p[i]);
    } else if (m.t === 'pres') {
      MP.pres = m; MP.off = !!m.off; emit('pres', m); friendsRefresh();
    } else if (m.t === 'chin') {
      chPopup(m);
    } else if (m.t === 'chend') {
      if (chCur && chCur.r === m.r) { chClose(); if (m.why === 'x') bubble((m.n || 'Your friend') + ' cancelled the challenge', 4000); }
    } else if (m.t === 'chgo') {
      var gi = GAMES[m.g];
      if (gi) { chClose(); clearResume(); location.href = BASE + gi.dir + '/?mp=1&room=' + encodeURIComponent(m.r); }
    } else if (m.t === 'chgone') {
      if (chCur) { chClose(); bubble('That challenge is over', 4000); }
      else bubble('That challenge ended. Finding you another game!', 4000);
    } else if (m.t === 'chno') {
      var who = m.n || 'Your friend';
      bubble(m.why === 'no' ? who + ' can’t play right now' : m.why === 'late' ? who + ' didn’t make it' : who + ' didn’t answer', 4500);
    } else if (m.t === 'chfail') {
      var w2 = m.n || 'That player';
      bubble(m.why === 'busy' ? w2 + ' is playing with friends right now' : m.why === 'busy2' ? w2 + ' already has a challenge waiting' :
        m.why === 'cool' ? w2 + ' said not right now. Try again in a minute!' : m.why === 'fast' ? 'Wait a few seconds, then try again' :
        m.why === 'off' ? 'Playing with friends is turned off right now' : w2 + ' isn’t here anymore', 4500);
    } else if (m.t === 'mename') {
      if (m.ok) { MP.n = m.n; ls('mw.name', m.n); }
      if (lobbyOpen) lobby(m.ok ? '' : m.why);
    } else if (m.t === 'room') {
      var prev = MP.room; MP.room = m.room; saveResume(); roomChanged(prev, m.room); awayWatch(MP.room);
    } else if (m.t === 'st') {
      var o = others[m.id] || (others[m.id] = {});
      o.d = m.d; o.at = Date.now();
      if (game && game.onState) game.onState(m.id, m.d);
    } else if (m.t === 're') {
      bubble(m.n + ': ' + REACT[m.i]);
    } else if (m.t === 'name') {
      showName(m.why);
    } else if (m.t === 'left') {
      MP.room = null;
    } else if (m.t === 'closed' || m.t === 'kicked') {
      var was = MP.inGame; MP.room = null; endGame();
      card('<div class="mp-big">😴</div><h2>' + (m.t === 'closed' ? 'Friends mode is taking a break' : 'Please pick a different name') + '</h2><p>' +
        (m.t === 'closed' ? 'Playing with friends is turned off right now. Try again later!' : 'That name isn’t allowed here.') + '</p>' +
        '<button class="mp-btn" id="mpOk">OK</button>');
      bind('mpOk', function () { solo(); if (m.t === 'kicked') { ls('mw.name', null); } if (was && game && game.onQuit) game.onQuit(); });
    } else if (m.t === 'full') {
      card('<h2>The arcade is full!</h2><p>Lots of players right now. Try again in a little while.</p><button class="mp-btn" id="mpOk">OK</button>');
      bind('mpOk', hide);
    }
  }

  /* ---------------- shared screens ---------------- */
  var css = '' +
    '#mpo{position:fixed;left:0;top:0;right:0;bottom:0;background:rgba(10,14,40,.62);z-index:9990;display:none;-webkit-align-items:center;align-items:center;-webkit-justify-content:center;justify-content:center;font-family:"Fredoka","Trebuchet MS",system-ui,sans-serif;-webkit-tap-highlight-color:transparent}' +
    '#mpo.on{display:-webkit-flex;display:flex}' +
    '#mpo .mp-card{background:#fff;color:#1b2140;border-radius:22px;border:4px solid #1b2140;box-shadow:0 8px 0 #1b2140;width:92%;max-width:400px;max-height:88%;overflow:auto;padding:18px 18px 14px;text-align:center;-webkit-overflow-scrolling:touch}' +
    '#mpo h2{margin:4px 0 8px;font-size:24px;line-height:1.15}' +
    '#mpo p{margin:6px 0;font-size:16px;line-height:1.35}' +
    '#mpo .mp-big{font-size:46px;line-height:1.1}' +
    '#mpo .mp-cd{font-size:84px;font-weight:700;line-height:1;margin:6px 0;color:#2f6bff}' +
    '#mpo input{font:inherit;font-size:22px;width:85%;padding:10px 12px;border:3px solid #1b2140;border-radius:14px;text-align:center;margin:8px 0 2px;-webkit-appearance:none;outline:none}' +
    '#mpo .mp-err{color:#d62839;font-size:15px;min-height:20px}' +
    '#mpo .mp-btn{display:block;width:100%;box-sizing:border-box;font:inherit;font-size:20px;font-weight:600;padding:12px 10px;margin:9px 0 0;border:3px solid #1b2140;border-radius:16px;background:#19b394;color:#fff;cursor:pointer;box-shadow:0 4px 0 #1b2140}' +
    '#mpo .mp-btn.blue{background:#2f6bff}#mpo .mp-pick{display:grid;grid-template-columns:1fr 1fr;gap:0 8px}#mpo .mp-pick .mp-btn{font-size:16px;padding:10px 6px}#mpo .mp-btn.coral{background:#ff6b5b}#mpo .mp-btn.grape{background:#7c5cff}#mpo .mp-btn.orange{background:#ff8a1f}#mpo .mp-btn.ghost{background:#fff;color:#1b2140}' +
    '#mpo .mp-btn:disabled{opacity:.5}' +
    '#mpo .mp-pl{list-style:none;margin:10px 0;padding:0;text-align:left}' +
    '#mpo .mp-pl li{display:-webkit-flex;display:flex;-webkit-align-items:center;align-items:center;font-size:18px;padding:8px 10px;margin:5px 0;border-radius:12px;background:#eef3ff}' +
    '#mpo .mp-pl li b{-webkit-flex:1;flex:1;margin:0 8px}' +
    '#mpo .mp-pl li.me{background:#dff7ee}#mpo .mp-pl li.gone{opacity:.5}' +
    '#mpo .mp-pl small{font-size:15px;color:#4a5280}' +
    '#mpo .mp-badge{display:inline-block;background:#ffc83d;color:#1b2140;border-radius:8px;padding:1px 6px;font-size:13px;margin-left:4px}' +
    '#mpo .mp-react{display:-webkit-flex;display:flex;-webkit-flex-wrap:wrap;flex-wrap:wrap;-webkit-justify-content:center;justify-content:center;margin:10px 0 2px}' +
    '#mpo .mp-react button{font:inherit;font-size:17px;margin:3px;padding:7px 10px;border:2px solid #1b2140;border-radius:12px;background:#fff7d6;cursor:pointer}' +
    '#mpo .mp-dots:after{content:"…";-webkit-animation:mpd 1.2s infinite;animation:mpd 1.2s infinite}' +
    '@-webkit-keyframes mpd{0%{opacity:.2}50%{opacity:1}100%{opacity:.2}}@keyframes mpd{0%{opacity:.2}50%{opacity:1}100%{opacity:.2}}' +
    '#mpb{position:fixed;left:50%;top:14px;-webkit-transform:translateX(-50%);transform:translateX(-50%);z-index:9995;pointer-events:none;text-align:center;font-family:"Fredoka","Trebuchet MS",system-ui,sans-serif}' +
    '#mpb div{background:#fff;color:#1b2140;border:3px solid #1b2140;border-radius:14px;padding:6px 12px;margin:4px auto;font-size:18px;font-weight:600;box-shadow:0 3px 0 #1b2140;white-space:nowrap}' +
    '#mps{position:fixed;left:50%;-webkit-transform:translateX(-50%);transform:translateX(-50%);z-index:9980;pointer-events:none;display:none;font-family:"Fredoka","Trebuchet MS",system-ui,sans-serif;white-space:nowrap}' +
    '#mps span{display:inline-block;background:rgba(20,24,52,.78);color:#fff;border-radius:10px;padding:3px 8px;margin:0 3px;font-size:14px;font-weight:600}' +
    '#mps span.me{background:rgba(25,179,148,.9)}' +
    '#mpv{position:fixed;z-index:9992;display:none;background:#1b2140;border:3px solid #1b2140;border-radius:14px;overflow:hidden;box-shadow:0 5px 0 rgba(0,0,0,.35);font-family:"Fredoka","Trebuchet MS",system-ui,sans-serif;-webkit-user-select:none;user-select:none}' +
    '#mpv .hd{display:-webkit-flex;display:flex;-webkit-align-items:center;align-items:center;color:#fff;font-size:14px;font-weight:600;padding:4px 6px 4px 9px;background:#2f3a78}' +
    '#mpv .hd b{-webkit-flex:1;flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer}' +
    '#mpv .hd button,#mpv .ft button{font:inherit;font-size:14px;border:0;border-radius:8px;background:rgba(255,255,255,.18);color:#fff;margin-left:4px;padding:3px 8px;cursor:pointer}' +
    '#mpv canvas{display:block;background:#000}' +
    '#mpv .msg{position:absolute;left:0;right:0;text-align:center;color:#fff;font-size:15px;font-weight:600;text-shadow:0 2px 3px #000;pointer-events:none}' +
    '#mpv .ft{display:-webkit-flex;display:flex;-webkit-flex-wrap:wrap;flex-wrap:wrap;-webkit-justify-content:center;justify-content:center;padding:4px;background:#2f3a78}' +
    '#mpv .ft button{margin:2px;font-size:16px;padding:4px 8px}' +
    '#mpv.mini canvas,#mpv.mini .ft,#mpv.mini .msg{display:none}' +
    '#mpo .mp-fr{margin:12px 0 4px;text-align:left}' +
    '#mpo .mp-fr h3{margin:0 0 4px;font-size:16px;text-align:center}' +
    '#mpo .mp-fr li{background:#fff4e0}' +
    '#mpo .mp-fr li b{margin:0 6px}' +
    '#mpo .mp-fr li span.w{display:block;font-size:13px;color:#4a5280;font-weight:400}' +
    '#mpo .mp-ch{font:inherit;font-size:15px;font-weight:600;padding:7px 9px;border:2px solid #1b2140;border-radius:12px;background:#ff6b5b;color:#fff;cursor:pointer;white-space:nowrap}' +
    '#mpo .mp-none{font-size:15px;color:#4a5280;text-align:center}' +
    '#mpo .mp-row{display:-webkit-flex;display:flex;gap:6px;-webkit-align-items:center;align-items:center;-webkit-justify-content:center;justify-content:center}' +
    '#mpo .mp-row input{width:60%;margin:4px 0;font-size:19px}' +
    '#mpo .mp-row .mp-btn{width:auto;margin:4px 0;padding:9px 14px;font-size:17px}' +
    '#mpc{position:fixed;left:50%;top:10px;-webkit-transform:translateX(-50%);transform:translateX(-50%);z-index:9996;width:94%;max-width:360px;box-sizing:border-box;background:#fff;color:#1b2140;border:4px solid #1b2140;border-radius:18px;box-shadow:0 6px 0 #1b2140;padding:10px 12px 12px;text-align:center;font-family:"Fredoka","Trebuchet MS",system-ui,sans-serif;-webkit-animation:mpcIn .35s ease-out;animation:mpcIn .35s ease-out;-webkit-tap-highlight-color:transparent;-webkit-user-select:none;user-select:none}' +
    '@-webkit-keyframes mpcIn{from{-webkit-transform:translate(-50%,-140%)}to{-webkit-transform:translate(-50%,0)}}@keyframes mpcIn{from{transform:translate(-50%,-140%)}to{transform:translate(-50%,0)}}' +
    '#mpc .t{font-size:20px;font-weight:700;line-height:1.2}' +
    '#mpc .g{font-size:16px;margin:4px 0 6px}' +
    '#mpc .bar{height:6px;background:#e3e8ff;border-radius:3px;overflow:hidden;margin:4px 0 8px}' +
    '#mpc .bar i{display:block;height:100%;background:#ff6b5b;width:100%}' +
    '#mpc .row{display:-webkit-flex;display:flex}' +
    '#mpc button{-webkit-flex:1;flex:1;font:inherit;font-size:18px;font-weight:600;padding:10px 6px;margin:0 4px;border:3px solid #1b2140;border-radius:14px;cursor:pointer;box-shadow:0 3px 0 #1b2140}' +
    '#mpc .yes{background:#19b394;color:#fff}#mpc .no{background:#fff;color:#1b2140}#mpc button:disabled{opacity:.6}';

  var root = null, bub = null, strip = null;
  function build() {
    if (root) return;
    var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    root = document.createElement('div'); root.id = 'mpo'; document.body.appendChild(root);
    bub = document.createElement('div'); bub.id = 'mpb'; document.body.appendChild(bub);
    strip = document.createElement('div'); strip.id = 'mps'; document.body.appendChild(strip);
  }

  /* ---------------- friend cam: watch a friend's game in a small window ---------------- */
  var cam = null, camOpts = null, camIdx = 0, camT = null, camMini = false, camReact = false;
  MP.view = function (opts) { camOpts = opts; };
  function camBuild() {
    if (cam) return;
    build();
    cam = document.createElement('div'); cam.id = 'mpv';
    cam.innerHTML = '<div class="hd"><b id="mpvN">Friend</b><button id="mpvS" title="Next friend">⇄</button><button id="mpvM" title="Hide">–</button></div>' +
      '<div style="position:relative"><canvas id="mpvC"></canvas><div class="msg" id="mpvT"></div></div><div class="ft" id="mpvF"></div>';
    document.body.appendChild(cam);
    $('mpvS').onclick = function () { camIdx++; camDraw(true); };
    var toggle = function () { camMini = !camMini; ls('mw.cam', camMini ? 'mini' : 'open'); $('mpvM').textContent = camMini ? '+' : '–'; camPlace(); camDraw(true); };
    $('mpvM').onclick = toggle;
    $('mpvN').onclick = function () { if (camMini) toggle(); };
    camFoot();
  }
  function camFoot() {
    var f = $('mpvF'), h = '', i;
    if (!camReact) h = '<button id="mpvR">😀' + (cam && cam.offsetWidth < 200 ? '' : ' Send a reaction') + '</button>';
    else { for (i = 0; i < REACT.length; i++) h += '<button data-cr="' + i + '">' + REACT[i] + '</button>'; }
    f.innerHTML = h;
    var b = $('mpvR'); if (b) b.onclick = function () { camReact = true; camFoot(); camPlace(); };
    var bs = f.querySelectorAll('[data-cr]');
    for (i = 0; i < bs.length; i++) bs[i].onclick = function () {
      var k = parseInt(this.getAttribute('data-cr'), 10);
      if (send({ t: 're', i: k })) bubble('You: ' + REACT[k]);
      camReact = false; camFoot(); camPlace();
    };
  }
  function camList() { return MP.others().filter(function (o) { return !o.left; }); }
  function camPlace() {
    if (!cam || !camOpts) return;
    var p = camOpts.place(camMini), w = Math.max(90, Math.round(p.width)), h = Math.round(w * camOpts.h / camOpts.w);
    cam.style.top = Math.round(p.top) + 'px';
    if (camMini) { cam.style.width = 'auto'; cam.style.left = '0px'; var mw = Math.min(170, cam.offsetWidth); cam.style.width = mw + 'px'; cam.style.left = Math.round(p.left + w - mw) + 'px'; }
    else { cam.style.left = Math.round(p.left) + 'px'; cam.style.width = w + 'px'; }
    cam.className = camMini ? 'mini' : '';
    var c = $('mpvC'), dpr = Math.min(2, window.devicePixelRatio || 1);
    if (c.width !== Math.round(w * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    c.style.width = w + 'px'; c.style.height = h + 'px';
    $('mpvT').style.top = Math.round(h / 2 - 10) + 'px';
    if (!camReact) { var rb = $('mpvR'); if (rb) rb.textContent = '😀' + (w < 200 ? '' : ' Send a reaction'); }
  }
  function camDraw(force) {
    if (!cam) return;
    var list = camList();
    if (!list.length || (camOpts.hide && camOpts.hide())) { cam.style.display = 'none'; return; }
    cam.style.display = 'block';
    var o = list[camIdx % list.length];
    var lbl = (cam.offsetWidth < 130 && !camMini ? '' : '👀 ') + o.n + (o.m ? ' ⭐' : '');
    if ($('mpvN').textContent !== lbl) { $('mpvN').textContent = lbl; if (camMini) camPlace(); }
    $('mpvS').style.display = list.length > 1 ? '' : 'none';
    if (camMini && !force) return;
    var c = $('mpvC'), g = c.getContext('2d'), t = $('mpvT'), msg = '';
    try { if (o.d) msg = camOpts.draw(g, o, c.width, c.height) || ''; } catch (e) { if (window.console) console.error(e); }
    if (!o.d) { g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#1b2140'; g.fillRect(0, 0, c.width, c.height); msg = 'Getting ready…'; }
    if (o.fin) msg = '🏁 Finished! ' + o.lbl;
    t.textContent = msg;
  }
  function camSmall() { return Math.min(window.innerWidth, window.innerHeight) < 500; }
  function camStart() {
    if (!camOpts) return;
    camBuild(); camReact = false;
    // phones: the friend cam starts as a small tab ("👀 Max +"); tap it to watch. The choice is remembered.
    var pref = ls('mw.cam');
    camMini = pref ? pref === 'mini' : camSmall();
    $('mpvM').textContent = camMini ? '+' : '–';
    camFoot(); camPlace();
    clearInterval(camT); camT = setInterval(function () { if (MP.inGame) camDraw(); }, 66);
    camDraw(true);
  }
  function camStop() { clearInterval(camT); camT = null; if (cam) cam.style.display = 'none'; }
  window.addEventListener('resize', function () { if (cam && MP.inGame) setTimeout(camPlace, 120); });
  function card(html) { build(); root.innerHTML = '<div class="mp-card">' + html + '</div>'; root.className = 'on'; }
  function hide() { lobbyOpen = false; if (root) { root.className = ''; root.innerHTML = ''; } }
  // every button also checks the connection is still alive (a tap on a dead connection gets it back fast)
  function bind(id, fn) { var e = $(id); if (e) e.onclick = function (ev) { wake(); return fn.call(this, ev); }; }
  function bubble(text, ms) {
    build();
    var d = document.createElement('div'); d.textContent = text; bub.appendChild(d);
    setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, ms || 2600);
    while (bub.childNodes.length > 3) bub.removeChild(bub.firstChild);
  }
  MP.toast = bubble;
  MP.chips = function (list) {
    build();
    if (!list || !list.length) { strip.style.display = 'none'; return; }
    var h = '', i;
    for (i = 0; i < list.length; i++) h += '<span' + (list[i].me ? ' class="me"' : '') + '>' + esc(list[i].n) + ': ' + esc(list[i].txt) + '</span>';
    strip.innerHTML = h; strip.style.display = 'block';
  };
  MP.stripAt = function (top) { build(); strip.style.top = top; };

  function reactRow() {
    var h = '<div class="mp-react">', i;
    for (i = 0; i < REACT.length; i++) h += '<button data-r="' + i + '">' + REACT[i] + '</button>';
    return h + '</div>';
  }
  function bindReacts() {
    var bs = root.querySelectorAll('[data-r]'), i;
    for (i = 0; i < bs.length; i++) {
      bs[i].onclick = function () {
        var k = parseInt(this.getAttribute('data-r'), 10);
        if (send({ t: 're', i: k })) bubble('You: ' + REACT[k]);
      };
    }
  }
  function myName() { return MP.isMax ? 'Max' : (ls('mw.name') || ''); }
  function playerList(room, showScore) {
    var h = '<ul class="mp-pl">', i, p, list = room.pl.slice();
    if (showScore) {
      list.sort(function (a, b) {
        if (a.fin !== b.fin) return a.fin ? -1 : 1;
        if (a.fin && b.fin) return a.sc - b.sc;
        return (a.left ? 1 : 0) - (b.left ? 1 : 0);
      });
    }
    var medals = ['🥇', '🥈', '🥉', '4️⃣'];
    for (i = 0; i < list.length; i++) {
      p = list[i];
      var right = '';
      if (showScore) right = p.fin ? p.lbl : (p.left ? 'left' : p.away ? '📡 reconnecting…' : 'still playing<span class="mp-dots"></span>');
      else if (p.again) right = '🔁 wants a rematch';
      if (p.away && !p.left && p.id !== MP.id && (!showScore || p.fin)) right = (right ? right + ' · ' : '') + '📡 reconnecting…';
      h += '<li class="' + (p.id === MP.id ? 'me' : '') + (p.left ? ' gone' : '') + '"><span>' + (showScore && p.fin ? medals[i] || '🏅' : (p.m ? '⭐' : '🙂')) + '</span><b>' + esc(p.n) +
        (p.m ? '<span class="mp-badge">MAX</span>' : '') + (p.id === MP.id ? ' (you)' : '') + '</b><small>' + right + '</small></li>';
    }
    return h + '</ul>';
  }

  /* ---------------- the friends flow ---------------- */
  var game = null, others = {}, startT = null, cdT = null, lastV = null, finished = false;
  MP.setup = function (opts) {
    game = opts; page = opts.g || 'arcade';
    try {
      var r = JSON.parse(sessionStorage.getItem('mw.resume') || 'null');
      if (r && r.g === opts.g && Date.now() - r.t < 60000) resumeInfo = { rid: r.rid, pid: r.pid, since: Date.now() };
    } catch (e) { /* private mode */ }
    connect();
  };
  MP.watch = function (pg, fn) { page = pg; on('pres', fn); connect(); };
  MP.here = function (pg) { page = pg; connect(); };
  MP.enabled = function () { return !!serverUrl() && !!window.WebSocket; };

  function vLabel(v) { return game && game.vLabel ? game.vLabel(v) : ''; }

  // Playing alone must always be one tap away: every friends window has this button, and using it also takes
  // "?mp=1" out of the address, so the friends window doesn't pop up again when the game reloads.
  function soloBtn() { return '<button class="mp-btn ghost" id="mpX">' + (game ? '🎮 Play by myself' : 'Cancel') + '</button>'; }
  function cleanUrl() {
    if (!/[?&](mp|room|ch)=/.test(location.search)) return;
    var q = location.search.slice(1).split('&').filter(function (p) { return p && !/^(mp|room|ch|v)=/.test(p); }).join('&');
    try { history.replaceState(null, '', location.pathname + (q ? '?' + q : '') + location.hash); } catch (e) { /* old browser */ }
  }
  function solo() { hide(); cleanUrl(); }
  function noArcade() {
    card('<div class="mp-big">📡</div><h2>Can’t reach the arcade</h2><p>Playing with friends isn’t working right now. Try again in a little while!</p><button class="mp-btn" id="mpOk">🎮 Play by myself</button>');
    bind('mpOk', function () { pending = []; solo(); });
  }
  // is one of the friends windows open? (games pause themselves while it is)
  MP.open = function () { return !!root && root.className === 'on'; };

  MP.play = function (v) {
    lastV = v === undefined ? null : v;
    if (lastV == null && qV) lastV = qV;
    if (!MP.enabled()) return;
    if (!MP.ready) {
      card('<h2>👥 Play with friends</h2><p>Connecting to the arcade<span class="mp-dots"></span></p>' + soloBtn());
      bind('mpX', function () { pending = []; solo(); });
      if (!ws) { retry = 0; connect(); }
      on('ready', function once() { if (MP.resumed) return; if (root && root.className === 'on' && !MP.room && $('mpX') && !$('mpN')) askName(); });
      setTimeout(function () {
        if (!MP.ready && root && root.className === 'on' && !$('mpN')) {
          noArcade();
        }
      }, 8000);
      return;
    }
    askName();
  };
  function askName(why) {
    if (MP.off) { handle({ t: 'closed' }); return; }
    if (MP.isMax) { join(); return; }
    var n = myName();
    if (n && !why) { join(); return; }
    showName(why || '');
  }
  function showName(why, then) {
    card('<div class="mp-big">👥</div><h2>Play with friends</h2><p>What’s your name?</p>' +
      '<input id="mpN" maxlength="13" autocomplete="off" autocorrect="off" autocapitalize="words" spellcheck="false" placeholder="Like: Liam B." value="' + esc(myName()) + '">' +
      '<div class="mp-err" id="mpE">' + esc(why || '') + '</div>' +
      '<p style="font-size:14px;color:#4a5280">Your first name, and a last initial if you want.</p>' +
      '<button class="mp-btn" id="mpGo">Let’s play!</button>' + soloBtn());
    var inp = $('mpN');
    function go() {
      var v = (inp.value || '').replace(/\s+/g, ' ').replace(/^\s|\s$/g, '');
      if (!/^[A-Za-z]{2,10}( [A-Za-z]\.?)?$/.test(v)) { $('mpE').textContent = 'Letters only: your first name, and a last initial if you want. Like: Liam B.'; return; }
      ls('mw.name', v); (then || join)();
    }
    bind('mpGo', go); bind('mpX', solo);
    inp.onkeydown = function (e) { if (e.keyCode === 13) go(); };
    setTimeout(function () { try { inp.focus(); } catch (e) { /* iOS */ } }, 60);
  }
  function join() {
    others = {}; finished = false;
    var o = { t: 'join', g: game.g, v: lastV, n: myName() };
    if (qRoom) { o.room = qRoom; qRoom = ''; } else if (qCh) { o.ch = qCh; qCh = ''; }
    card('<h2>👥 ' + esc(game ? game.title : '') + '</h2><p>' + (o.room ? 'Joining your friend' : o.ch ? 'Sending your challenge' : 'Finding a game') + '<span class="mp-dots" id="mpJ"></span></p>' + soloBtn());
    bind('mpX', MP.quit);
    setTimeout(function () { if (!MP.room && $('mpJ')) noArcade(); }, 9000);
    send(o);
    try { if (o.room || o.ch) history.replaceState(null, '', location.pathname + '?mp=1'); } catch (e) { /* old browser */ }
  }

  function roomChanged(prev, r) {
    if (!r) return;
    var i, p, mine = null;
    for (i = 0; i < r.pl.length; i++) if (r.pl[i].id === MP.id) mine = r.pl[i];
    if (!mine) return;
    // someone left: say so
    if (prev && prev.id === r.id) {
      for (i = 0; i < r.pl.length; i++) {
        p = r.pl[i];
        var was = null, j;
        for (j = 0; j < prev.pl.length; j++) if (prev.pl[j].id === p.id) was = prev.pl[j];
        if (p.left && was && !was.left && p.id !== MP.id) bubble(p.n + ' left the game');
        if (!was && p.id !== MP.id) bubble(p.n + ' joined!');
      }
      if (prev.pl.length > r.pl.length && r.st === 'wait') bubble('Your friend left');
    }
    for (i = 0; i < r.pl.length; i++) if (r.pl[i].left) delete others[r.pl[i].id];
    if (r.st === 'wait') { stopTimers(); endGame(); waiting(r); return; }
    if (r.st === 'go') {
      var newRound = !prev || prev.id !== r.id || prev.st !== 'go' || prev.round !== r.round;
      if (MP.time() < r.at) { if (newRound) { finished = false; others = {}; } countdown(r); return; }
      if (newRound && !MP.inGame) { finished = false; startGame(r); return; }
      if (finished) waitFinish(r);
      return;
    }
    if (r.st === 'done') { results(r); }
  }

  var invT = null, invChecked = false;
  function waiting(r) {
    var v = vLabel(r.v), inv = r.inv;
    clearInterval(invT); invT = null;
    if (inv) {
      var who = esc(inv.n || 'your friend');
      card('<div class="mp-big">⚔️</div><h2>' + esc(game.title) + '</h2>' + (v ? '<p><b>' + esc(v) + '</b></p>' : '') +
        (inv.acc ? '<p>✅ <b>' + who + '</b> said yes!</p><p>On the way<span class="mp-dots"></span></p>'
          : '<p>You challenged <b>' + who + '</b>!</p><p>Waiting for an answer<span class="mp-dots"></span> <b id="mpCt"></b></p>') +
        playerList(r, false) +
        '<button class="mp-btn coral" id="mpCx">Cancel challenge</button><button class="mp-btn ghost" id="mpX">Leave</button>');
      bind('mpCx', function () { send({ t: 'chx' }); });
      bind('mpX', MP.quit);
      invChecked = false;
      var tick = function () {
        var left = Math.ceil((inv.until - MP.time()) / 1000), e = $('mpCt');
        if (e) e.textContent = left > 0 ? left : '';
        if (left < -1 && !invChecked) { invChecked = true; send({ t: 'chk' }); }
      };
      tick(); invT = setInterval(tick, 500);
      return;
    }
    card('<h2>👥 ' + esc(game.title) + '</h2>' + (v ? '<p><b>' + esc(v) + '</b></p>' : '') +
      '<p>Waiting for a friend to join<span class="mp-dots"></span></p>' + playerList(r, false) +
      '<div class="mp-fr" id="mpF">' + friendsHtml(r, false) + '</div>' +
      reactRow() + soloBtn());
    bindReacts(); bindFriends();
    bind('mpX', MP.quit);
  }

  /* ---------------- who's here and challenges ---------------- */
  function whereLabel(w) {
    if (w.s === 'p') return 'playing with friends';
    if (w.s === 'w') return 'waiting for friends';
    if (w.s === 'd') return 'just finished a game';
    return PAGES[w.pg] || 'on Max’s World';
  }
  // the people online I could challenge (not me, not the people already in my game)
  function friendsHtml(r, lobbyMode) {
    var who = (MP.pres && MP.pres.who) || [], mine = {}, i, list = [], h = '';
    if (r) for (i = 0; i < r.pl.length; i++) mine[r.pl[i].id] = 1;
    for (i = 0; i < who.length; i++) if (who[i].i !== MP.id && !mine[who[i].i]) list.push(who[i]);
    list.sort(function (a, b) { return (a.s === 'p') - (b.s === 'p') || (b.n ? 1 : 0) - (a.n ? 1 : 0); });
    if (!list.length) {
      return lobbyMode ? '<p class="mp-none">Nobody else is here right now. When a friend opens Max’s World, they’ll show up here.</p>'
        : '<p class="mp-none" style="font-size:14px">Friends can join from Max’s Arcade: tap <b>👥 Join</b> on ' + esc(game ? game.title : 'the game') + '. Or challenge someone when they’re online.</p>';
    }
    h += '<h3>' + (lobbyMode ? 'Online now' : 'Challenge someone who’s online:') + '</h3><ul class="mp-pl">';
    for (i = 0; i < list.length && i < 8; i++) {
      var w = list[i];
      h += '<li><span>' + (w.m ? '⭐' : '🙂') + '</span><b>' + esc(w.n || 'Someone') + (w.m ? '<span class="mp-badge">MAX</span>' : '') +
        '<span class="w">' + esc(whereLabel(w)) + '</span></b>' +
        (w.s === 'p' ? '' : '<button class="mp-ch" data-ch="' + esc(w.i) + '" data-cn="' + esc(w.n) + '">⚔️ Challenge</button>') + '</li>';
    }
    if (list.length > 8) h += '<li><b>and ' + (list.length - 8) + ' more</b></li>';
    return h + '</ul>';
  }
  function bindFriends() {
    var bs = root ? root.querySelectorAll('[data-ch]') : [], i;
    for (i = 0; i < bs.length; i++) bs[i].onclick = function () {
      var id = this.getAttribute('data-ch'), n = this.getAttribute('data-cn');
      if (lobbyOpen) { pickGame(id, n); return; }
      this.disabled = true; this.textContent = 'Sending…';
      send({ t: 'ch', to: id });
    };
  }
  function friendsRefresh() {
    var f = $('mpF');
    if (!f) return;
    if (lobbyOpen) { f.innerHTML = friendsHtml(null, true); bindFriends(); return; }
    if (MP.room && MP.room.st === 'wait' && !MP.room.inv) { f.innerHTML = friendsHtml(MP.room, false); bindFriends(); }
  }

  // the arcade's "who's here" list
  var lobbyOpen = false;
  function lobby(why) {
    lobbyOpen = true;
    var me = MP.isMax ? 'Max' : MP.n, meHtml;
    if (me && !why) meHtml = '<p>You: <b>' + esc(me) + '</b>' + (MP.isMax ? ' ⭐' : ' <a href="#" id="mpLc" style="font-size:14px">change</a>') + '</p>';
    else meHtml = '<p style="font-size:15px">Add your name so friends know it’s you:</p><div class="mp-row"><input id="mpLn" maxlength="13" autocomplete="off" autocorrect="off" autocapitalize="words" spellcheck="false" placeholder="Like: Liam B." value="' + esc(ls('mw.name') || '') + '"><button class="mp-btn" id="mpLs">Save</button></div><div class="mp-err" id="mpLe">' + esc(why || '') + '</div>';
    card('<div class="mp-big">👀</div><h2>Who’s here</h2>' + meHtml + '<div class="mp-fr" id="mpF">' + friendsHtml(null, true) + '</div>' +
      '<button class="mp-btn ghost" id="mpX">Close</button>');
    bindFriends();
    bind('mpX', function () { lobbyOpen = false; hide(); });
    bind('mpLc', function (e) { if (e) e.preventDefault(); MP.n = ''; lobby(); });
    var inp = $('mpLn');
    var save = function () {
      var v = (inp.value || '').replace(/\s+/g, ' ').replace(/^\s|\s$/g, '');
      if (!/^[A-Za-z]{2,10}( [A-Za-z]\.?)?$/.test(v)) { $('mpLe').textContent = 'Letters only: your first name, and a last initial if you want.'; return; }
      send({ t: 'me', n: v });
    };
    bind('mpLs', save);
    if (inp) inp.onkeydown = function (e) { if (e.keyCode === 13) save(); };
  }
  MP.lobby = function () { if (MP.ready) lobby(); };
  function pickGame(id, n) {
    var nm = esc(n || 'them');
    card('<div class="mp-big">⚔️</div><h2>Challenge ' + nm + '</h2><p>Pick a game:</p><div class="mp-pick">' +
      '<button class="mp-btn orange" data-pg="pong" data-v="">🏓 Ping pong match</button>' +
      '<button class="mp-btn blue" data-pg="snow" data-v="">❄️ Snowball battle</button>' +
      '<button class="mp-btn" data-pg="squirt" data-v="">💦 Squirt gun battle</button>' +
      '<button class="mp-btn grape" data-pg="elf" data-v="">🎁 North Pole present race</button>' +
      '<button class="mp-btn coral" data-pg="santa" data-v="">🎅 Sneaky Santa race</button>' +
      '<button class="mp-btn" data-pg="golf" data-v="c1">⛳ Golf · Course 1</button>' +
      '<button class="mp-btn coral" data-pg="golf" data-v="pro">⛳ Golf · Pro Course 🔥</button>' +
      '<button class="mp-btn blue" data-pg="sjb" data-v="">🏃 Super Jacob race</button>' +
      '<button class="mp-btn grape" data-pg="spin" data-v="">🌀 Spin Blades battle</button>' +
      '<button class="mp-btn orange" data-pg="capy" data-v="">♨️ Capybara race</button>' +
      '<button class="mp-btn coral" data-pg="wrestle" data-v="">🤼 Wrestling match</button>' +
      '<button class="mp-btn" data-pg="soccer" data-v="">⚽ Soccer match</button>' +
      '<button class="mp-btn orange" data-pg="derby" data-v="">💥 Kickball home run derby</button>' +
      '<button class="mp-btn blue" data-pg="football" data-v="">🏈 Football game</button>' +
      '<button class="mp-btn grape" data-pg="galaxy" data-v="">🚀 Galaxy Strike battle</button>' +
      '<button class="mp-btn" data-pg="skystrike" data-v="">✈️ Sky Strike battle</button>' +
      '<button class="mp-btn coral" data-pg="skyhero" data-v="">🛩️ Sky Hero battle</button>' +
      '<button class="mp-btn orange" data-pg="skyclassic" data-v="">🛩️ Sky Hero Classic battle</button>' +
      '<button class="mp-btn blue" data-pg="plane" data-v="">✈️ Paper Plane contest</button>' +
      '<button class="mp-btn orange" data-pg="pizza" data-v="">🍕 Pizza Rocket race</button>' +
      '<button class="mp-btn" data-pg="castle" data-v="">🏰 Castle Defense battle</button>' +
      '<button class="mp-btn grape" data-pg="hatch" data-v="">🐉 Dragon egg hatch race</button>' +
      '<button class="mp-btn coral" data-pg="bull" data-v="">🎯 Bullseye Quest contest</button>' +
      '</div><button class="mp-btn ghost" id="mpB">◀ Back</button>');
    bind('mpB', function () { lobby(); });
    var bs = root.querySelectorAll('[data-pg]'), i;
    for (i = 0; i < bs.length; i++) bs[i].onclick = function () {
      var g = this.getAttribute('data-pg'), v = this.getAttribute('data-v');
      var go = function () { lobbyOpen = false; location.href = BASE + GAMES[g].dir + '/?mp=1&ch=' + encodeURIComponent(id) + (v ? '&v=' + v : ''); };
      if (MP.isMax || myName()) go(); else { lobbyOpen = false; showName('', go); }
    };
  }

  // the popup on the friend's screen
  var chCur = null, chT = null, chEl = null, chWait = null;
  function chime() {
    try {
      var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      var ac = MP._ac || (MP._ac = new AC()), t = ac.currentTime;
      [660, 880, 1175].forEach(function (f, k) {
        var o = ac.createOscillator(), g = ac.createGain();
        o.type = 'triangle'; o.frequency.value = f; o.connect(g); g.connect(ac.destination);
        g.gain.setValueAtTime(0.0001, t + k * 0.12); g.gain.exponentialRampToValueAtTime(0.18, t + k * 0.12 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + k * 0.12 + 0.25);
        o.start(t + k * 0.12); o.stop(t + k * 0.12 + 0.3);
      });
    } catch (e) { /* no sound */ }
  }
  // a button that works even on game pages that block normal taps
  function tap(el, fn) {
    if (!el) return;
    el.addEventListener('touchend', function (e) { e.preventDefault(); e.stopPropagation(); fn(); });
    el.addEventListener('click', function (e) { e.stopPropagation(); fn(); });
  }
  function chPopup(m) {
    var gi = GAMES[m.g];
    if (!gi || MP.inGame) return;
    build(); chClose();
    chCur = m;
    var off = m.now ? m.now - Date.now() : offset, until = m.until;
    chEl = document.createElement('div'); chEl.id = 'mpc';
    chEl.innerHTML = '<div class="t">⚔️ ' + esc(m.n || 'A friend') + (m.m ? ' ⭐' : '') + ' challenged you!</div>' +
      '<div class="g">' + gi.e + ' ' + esc(gi.t) + ' · ' + esc(gi.v(m.v)) + '</div><div class="bar"><i id="mpcB"></i></div>' +
      '<div class="row"><button class="yes" id="mpcY">▶ Play!</button><button class="no" id="mpcN">No thanks</button></div>';
    document.body.appendChild(chEl);
    ['touchstart', 'touchmove', 'touchend', 'mousedown', 'mouseup', 'pointerdown', 'pointerup'].forEach(function (ev) {
      chEl.addEventListener(ev, function (e) { e.stopPropagation(); });
    });
    var total = Math.max(1000, until - (Date.now() + off));
    tap($('mpcY'), function () {
      if (!chCur) return;
      $('mpcY').disabled = true; $('mpcN').disabled = true; $('mpcY').textContent = 'Let’s go!';
      send({ t: 'cha', r: m.r, ok: true });
      clearTimeout(chWait);
      chWait = setTimeout(function () { if (chCur === m) { chClose(); bubble('Couldn’t reach the game. Try again!', 4000); } }, 8000);
    });
    tap($('mpcN'), function () { if (!chCur) return; send({ t: 'cha', r: m.r, ok: false }); chClose(); });
    chT = setInterval(function () {
      var left = until - (Date.now() + off), b = $('mpcB');
      if (b) b.style.width = Math.max(0, Math.min(100, 100 * left / total)) + '%';
      if (left <= 0 && !($('mpcY') && $('mpcY').disabled)) chClose();
    }, 200);
    chime();
  }
  function chClose() {
    clearInterval(chT); clearTimeout(chWait); chT = null; chCur = null;
    if (chEl && chEl.parentNode) chEl.parentNode.removeChild(chEl);
    chEl = null;
  }
  function stopTimers() { clearTimeout(startT); clearInterval(cdT); clearInterval(invT); startT = null; cdT = null; invT = null; }
  function countdown(r) {
    stopTimers();
    var v = vLabel(r.v);
    card('<h2>Get ready!</h2>' + (v ? '<p><b>' + esc(v) + '</b></p>' : '') + '<div class="mp-cd" id="mpCd">5</div>' + playerList(r, false) + reactRow() +
      '<button class="mp-btn ghost" id="mpX">Leave</button>');
    bindReacts(); bind('mpX', MP.quit);
    function tick() {
      var left = Math.ceil((r.at - MP.time()) / 1000), e = $('mpCd');
      if (e) e.textContent = left > 0 ? left : 'GO!';
    }
    tick(); cdT = setInterval(tick, 200);
    startT = setTimeout(function () { stopTimers(); if (MP.room && MP.room.id === r.id && MP.room.st === 'go') startGame(MP.room); }, Math.max(0, r.at - MP.time()));
  }
  function startGame(r) {
    hide(); MP.inGame = true; finished = false;
    if (game.onStart) game.onStart(r);
    setTimeout(camStart, 50);
  }
  function endGame() {
    if (MP.inGame) { MP.inGame = false; MP.chips(null); }
    camStop();
  }

  MP.state = function (d) { if (MP.inGame && !finished) send({ t: 'st', d: d }); };
  MP.others = function () {
    var r = MP.room, out = [], i, p;
    if (!r) return out;
    for (i = 0; i < r.pl.length; i++) {
      p = r.pl[i];
      if (p.id === MP.id) continue;
      out.push({ id: p.id, n: p.n, m: p.m, fin: p.fin, sc: p.sc, lbl: p.lbl, left: p.left, d: others[p.id] ? others[p.id].d : null });
    }
    return out;
  };
  MP.me = function () { return { id: MP.id, n: myName() }; };

  MP.finish = function (sc, lbl) {
    if (!MP.room || finished) return;
    finished = true;
    send({ t: 'fin', sc: sc, lbl: lbl });
    awayWatch(MP.room);
    // show "waiting" straight away; the server's update fills in the rest
    var r = JSON.parse(JSON.stringify(MP.room)), i;
    for (i = 0; i < r.pl.length; i++) if (r.pl[i].id === MP.id) { r.pl[i].fin = true; r.pl[i].sc = sc; r.pl[i].lbl = lbl; }
    waitFinish(r);
  };
  function waitFinish(r) {
    var still = 0, i;
    for (i = 0; i < r.pl.length; i++) if (!r.pl[i].fin && !r.pl[i].left) still++;
    if (!still) return;
    card('<div class="mp-big">🏁</div><h2>You finished!</h2><p>Waiting for ' + (still === 1 ? 'your friend' : 'your friends') + '<span class="mp-dots"></span></p>' + playerList(r, true) + reactRow() +
      '<button class="mp-btn ghost" id="mpX">Leave</button>');
    bindReacts(); bind('mpX', MP.quit);
  }
  function results(r) {
    stopTimers(); endGame();
    var me = null, i, best = null, active = 0;
    for (i = 0; i < r.pl.length; i++) {
      if (r.pl[i].id === MP.id) me = r.pl[i];
      if (r.pl[i].fin && (!best || r.pl[i].sc < best.sc)) best = r.pl[i];
      if (!r.pl[i].left) active++;
    }
    var won = best && me && best.id === me.id, tie = 0;
    for (i = 0; i < r.pl.length; i++) if (best && r.pl[i].fin && r.pl[i].sc === best.sc) tie++;
    var title = tie > 1 ? 'It’s a tie!' : won ? 'You win! 🎉' : (best ? esc(best.n) + ' wins!' : 'Game over');
    var canAgain = active >= 2, waitingAgain = me && me.again;
    card('<div class="mp-big">' + (won && tie < 2 ? '🏆' : tie > 1 ? '🤝' : '👏') + '</div><h2>' + title + '</h2>' + playerList(r, true) + reactRow() +
      (canAgain ? '<button class="mp-btn blue" id="mpR"' + (waitingAgain ? ' disabled' : '') + '>' + (waitingAgain ? 'Waiting for a rematch<span class="mp-dots"></span>' : '🔁 Rematch') + '</button>'
        : '<p>Everyone else left.</p><button class="mp-btn blue" id="mpN2">👥 Find a new game</button>') +
      soloBtn());
    bindReacts();
    bind('mpR', function () {
      if (!send({ t: 'again' }) && !resumeInfo) { bubble('📡 Reconnecting… tap Rematch again in a moment', 3500); wake(); return; }
      this.disabled = true; this.innerHTML = 'Waiting for a rematch<span class="mp-dots"></span>';
    });
    bind('mpN2', function () { send({ t: 'leave' }); MP.room = null; clearResume(); join(); });
    bind('mpX', MP.quit);
    if (game && game.onResults) game.onResults(r);
  }

  MP.quit = function () {
    stopTimers();
    var had = MP.room || MP.inGame;
    send({ t: 'leave' }); pending = [];
    MP.room = null; clearResume(); awayWatch(null); endGame(); solo();
    if (had && game && game.onQuit) game.onQuit();
  };
  // Waiting on a friend (they're reconnecting, or I'm done and on the results or "waiting" screen): nudge the
  // server now and then, so it notices a friend whose iPad went quiet, and a friend who never comes back
  // stops holding up the game.
  var awayT = null;
  function awayWatch(r) {
    var any = false, i;
    if (r && (r.st === 'done' || (r.st === 'go' && finished))) any = true;
    if (r) for (i = 0; i < r.pl.length; i++) if (r.pl[i].away && !r.pl[i].left && r.pl[i].id !== MP.id) any = true;
    if (any && !awayT) awayT = setInterval(function () { send({ t: 'chk' }); }, 10000);
    if (!any && awayT) { clearInterval(awayT); awayT = null; }
  }
  function lost() {
    stopTimers(); clearResume(); awayWatch(null);
    var was = MP.inGame; endGame();
    card('<div class="mp-big">📡</div><h2>Connection lost</h2><p>The friends game stopped. Check the internet and try again!</p><button class="mp-btn" id="mpOk">OK</button>');
    bind('mpOk', function () { solo(); if (game && game.onQuit) game.onQuit(); });
    if (!was && !game) hide();
  }

  // ?mp=1 in the address: open the friends card when the page loads (the arcade's Join button)
  MP.autoJoin = function () { return /[?&]mp=1/.test(location.search); };
})();
