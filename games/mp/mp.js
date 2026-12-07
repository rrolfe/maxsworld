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
*/
(function () {
  'use strict';
  var CFG = window.MP_CFG || {};
  var REACT = ['👍', 'GG!', 'Rematch?', 'Nice one!', '😂', '🔥'];
  var MP = window.MP = { ready: false, id: null, isMax: false, off: false, pres: null, room: null, inGame: false };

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
  function on(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); }
  function emit(ev, a, b) { var l = listeners[ev] || [], i; for (i = 0; i < l.length; i++) { try { l[i](a, b); } catch (e) { if (window.console) console.error(e); } } }
  MP.on = on;
  MP.time = function () { return Date.now() + offset; };

  function send(o) {
    if (ws && ws.readyState === 1 && MP.ready) { ws.send(JSON.stringify(o)); return true; }
    if (o.t === 'join') pending.push(o);
    return false;
  }
  function connect() {
    var url = serverUrl();
    if (!url || !window.WebSocket || ws) return;
    try { ws = new WebSocket(url.replace(/^http/, 'ws').replace(/\/+$/, '') + '/ws'); } catch (e) { ws = null; return; }
    var me = ws;
    ws.onopen = function () {
      retry = 0;
      me.send(JSON.stringify({ t: 'hi', did: did(), pg: page, tok: ls('mw.maxtok') || '' }));
      clearInterval(pingT);
      pingT = setInterval(function () { if (me.readyState === 1) me.send('ping'); }, 25000);
    };
    ws.onmessage = function (e) {
      if (e.data === 'pong') return;
      var m; try { m = JSON.parse(e.data); } catch (x) { return; }
      handle(m);
    };
    ws.onclose = function (ev) {
      if (ws !== me) return;
      clearInterval(pingT); ws = null; MP.ready = false;
      var had = MP.room; MP.room = null;
      emit('pres', null);
      if (had) lost();
      if (ev && ev.code === 4000) return; // this device opened the arcade somewhere else
      setTimeout(connect, Math.min(20000, 1500 * Math.pow(2, retry++)));
    };
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden && !ws) { retry = 0; connect(); } });

  function handle(m) {
    if (typeof m.now === 'number') offset = m.now - Date.now();
    if (m.t === 'hi') {
      MP.ready = true; MP.id = m.id; MP.isMax = !!m.m; MP.off = !!m.off;
      emit('ready');
      var p = pending; pending = []; for (var i = 0; i < p.length; i++) send(p[i]);
    } else if (m.t === 'pres') {
      MP.pres = m; MP.off = !!m.off; emit('pres', m);
    } else if (m.t === 'room') {
      var prev = MP.room; MP.room = m.room; roomChanged(prev, m.room);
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
      bind('mpOk', function () { hide(); if (m.t === 'kicked') { ls('mw.name', null); } if (was && game && game.onQuit) game.onQuit(); });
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
    '#mpo .mp-btn.blue{background:#2f6bff}#mpo .mp-btn.coral{background:#ff6b5b}#mpo .mp-btn.ghost{background:#fff;color:#1b2140}' +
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
    '#mpv .hd b{-webkit-flex:1;flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '#mpv .hd button,#mpv .ft button{font:inherit;font-size:14px;border:0;border-radius:8px;background:rgba(255,255,255,.18);color:#fff;margin-left:4px;padding:3px 8px;cursor:pointer}' +
    '#mpv canvas{display:block;background:#000}' +
    '#mpv .msg{position:absolute;left:0;right:0;text-align:center;color:#fff;font-size:15px;font-weight:600;text-shadow:0 2px 3px #000;pointer-events:none}' +
    '#mpv .ft{display:-webkit-flex;display:flex;-webkit-flex-wrap:wrap;flex-wrap:wrap;-webkit-justify-content:center;justify-content:center;padding:4px;background:#2f3a78}' +
    '#mpv .ft button{margin:2px;font-size:16px;padding:4px 8px}' +
    '#mpv.mini canvas,#mpv.mini .ft,#mpv.mini .msg{display:none}';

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
    $('mpvM').onclick = function () { camMini = !camMini; this.textContent = camMini ? '+' : '–'; camPlace(); };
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
    var p = camOpts.place(), w = Math.max(90, Math.round(p.width)), h = Math.round(w * camOpts.h / camOpts.w);
    cam.style.left = Math.round(p.left) + 'px'; cam.style.top = Math.round(p.top) + 'px'; cam.style.width = w + 'px';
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
    if (!list.length) { cam.style.display = 'none'; return; }
    cam.style.display = 'block';
    var o = list[camIdx % list.length];
    $('mpvN').textContent = '👀 ' + o.n + (o.m ? ' ⭐' : '');
    $('mpvS').style.display = list.length > 1 ? '' : 'none';
    if (camMini && !force) return;
    var c = $('mpvC'), g = c.getContext('2d'), t = $('mpvT'), msg = '';
    try { if (o.d) msg = camOpts.draw(g, o, c.width, c.height) || ''; } catch (e) { if (window.console) console.error(e); }
    if (!o.d) { g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#1b2140'; g.fillRect(0, 0, c.width, c.height); msg = 'Getting ready…'; }
    if (o.fin) msg = '🏁 Finished! ' + o.lbl;
    t.textContent = msg;
  }
  function camStart() {
    if (!camOpts) return;
    camBuild(); camReact = false; camFoot(); camPlace();
    clearInterval(camT); camT = setInterval(function () { if (MP.inGame) camDraw(); }, 66);
    camDraw(true);
  }
  function camStop() { clearInterval(camT); camT = null; if (cam) cam.style.display = 'none'; }
  window.addEventListener('resize', function () { if (cam && MP.inGame) setTimeout(camPlace, 120); });
  function card(html) { build(); root.innerHTML = '<div class="mp-card">' + html + '</div>'; root.className = 'on'; }
  function hide() { if (root) { root.className = ''; root.innerHTML = ''; } }
  function bind(id, fn) { var e = $(id); if (e) e.onclick = fn; }
  function bubble(text) {
    build();
    var d = document.createElement('div'); d.textContent = text; bub.appendChild(d);
    setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 2600);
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
      if (showScore) right = p.fin ? p.lbl : (p.left ? 'left' : 'still playing<span class="mp-dots"></span>');
      else if (p.again) right = '🔁 wants a rematch';
      h += '<li class="' + (p.id === MP.id ? 'me' : '') + (p.left ? ' gone' : '') + '"><span>' + (showScore && p.fin ? medals[i] || '🏅' : (p.m ? '⭐' : '🙂')) + '</span><b>' + esc(p.n) +
        (p.m ? '<span class="mp-badge">MAX</span>' : '') + (p.id === MP.id ? ' (you)' : '') + '</b><small>' + right + '</small></li>';
    }
    return h + '</ul>';
  }

  /* ---------------- the friends flow ---------------- */
  var game = null, others = {}, startT = null, cdT = null, lastV = null, finished = false;
  MP.setup = function (opts) {
    game = opts; page = opts.g || 'arcade';
    connect();
  };
  MP.watch = function (pg, fn) { page = pg; on('pres', fn); connect(); };
  MP.enabled = function () { return !!serverUrl() && !!window.WebSocket; };

  function vLabel(v) { return game && game.vLabel ? game.vLabel(v) : ''; }

  MP.play = function (v) {
    lastV = v === undefined ? null : v;
    if (!MP.enabled()) return;
    if (!MP.ready) {
      card('<h2>👥 Play with friends</h2><p>Connecting to the arcade<span class="mp-dots"></span></p><button class="mp-btn ghost" id="mpX">Cancel</button>');
      bind('mpX', function () { pending = []; hide(); });
      if (!ws) { retry = 0; connect(); }
      on('ready', function once() { if (root && root.className === 'on' && !MP.room && $('mpX') && !$('mpN')) askName(); });
      setTimeout(function () {
        if (!MP.ready && root && root.className === 'on' && !$('mpN')) {
          card('<div class="mp-big">📡</div><h2>Can’t reach the arcade</h2><p>Playing with friends isn’t working right now. Try again in a little while!</p><button class="mp-btn" id="mpOk">OK</button>');
          bind('mpOk', hide);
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
  function showName(why) {
    card('<div class="mp-big">👥</div><h2>Play with friends</h2><p>What’s your name?</p>' +
      '<input id="mpN" maxlength="13" autocomplete="off" autocorrect="off" autocapitalize="words" spellcheck="false" placeholder="Like: Liam B." value="' + esc(myName()) + '">' +
      '<div class="mp-err" id="mpE">' + esc(why || '') + '</div>' +
      '<p style="font-size:14px;color:#4a5280">Your first name, and a last initial if you want.</p>' +
      '<button class="mp-btn" id="mpGo">Let’s play!</button><button class="mp-btn ghost" id="mpX">Cancel</button>');
    var inp = $('mpN');
    function go() {
      var v = (inp.value || '').replace(/\s+/g, ' ').replace(/^\s|\s$/g, '');
      if (!/^[A-Za-z]{2,10}( [A-Za-z]\.?)?$/.test(v)) { $('mpE').textContent = 'Letters only: your first name, and a last initial if you want. Like: Liam B.'; return; }
      ls('mw.name', v); join();
    }
    bind('mpGo', go); bind('mpX', hide);
    inp.onkeydown = function (e) { if (e.keyCode === 13) go(); };
    setTimeout(function () { try { inp.focus(); } catch (e) { /* iOS */ } }, 60);
  }
  function join() {
    others = {}; finished = false;
    card('<h2>👥 ' + esc(game ? game.title : '') + '</h2><p>Finding a game<span class="mp-dots"></span></p>');
    send({ t: 'join', g: game.g, v: lastV, n: myName() });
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

  function waiting(r) {
    var v = vLabel(r.v);
    card('<h2>👥 ' + esc(game.title) + '</h2>' + (v ? '<p><b>' + esc(v) + '</b></p>' : '') +
      '<p>Waiting for a friend to join<span class="mp-dots"></span></p>' + playerList(r, false) +
      '<p style="font-size:14px;color:#4a5280">Friends can join from Max’s Arcade: tap <b>👥 Join</b> on ' + esc(game.title) + '.</p>' +
      reactRow() + '<button class="mp-btn ghost" id="mpX">Cancel</button>');
    bindReacts();
    bind('mpX', MP.quit);
  }
  function stopTimers() { clearTimeout(startT); clearInterval(cdT); startT = null; cdT = null; }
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
      '<button class="mp-btn ghost" id="mpX">Leave</button>');
    bindReacts();
    bind('mpR', function () { send({ t: 'again' }); this.disabled = true; this.innerHTML = 'Waiting for a rematch<span class="mp-dots"></span>'; });
    bind('mpN2', function () { send({ t: 'leave' }); MP.room = null; join(); });
    bind('mpX', MP.quit);
    if (game && game.onResults) game.onResults(r);
  }

  MP.quit = function () {
    stopTimers();
    var had = MP.room || MP.inGame;
    send({ t: 'leave' }); pending = [];
    MP.room = null; endGame(); hide();
    if (had && game && game.onQuit) game.onQuit();
  };
  function lost() {
    stopTimers();
    var was = MP.inGame; endGame();
    card('<div class="mp-big">📡</div><h2>Connection lost</h2><p>The friends game stopped. Check the internet and try again!</p><button class="mp-btn" id="mpOk">OK</button>');
    bind('mpOk', function () { hide(); if (game && game.onQuit) game.onQuit(); });
    if (!was && !game) hide();
  }

  // ?mp=1 in the address: open the friends card when the page loads (the arcade's Join button)
  MP.autoJoin = function () { return /[?&]mp=1/.test(location.search); };
})();
