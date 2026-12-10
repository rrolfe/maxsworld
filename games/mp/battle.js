/* Score battle: friends play the same level at the same time on their own devices.
   The strip at the top shows everyone's score as they go. When everyone is done (level finished or
   shot down), the best score wins. Used by the flying games.

   Battle.hook({g, title, levels, pick, start(n), score(), label, after, demo()})
     g       game id on the friends server
     levels  the game's level list (for the names)
     start   starts level n for real (not a demo)
     score   the current score
   The game's own levelDone() and gameOver() are wrapped so the result goes to the friends card. */
(function () {
  'use strict';
  if (!window.MP || !MP.enabled()) { window.Battle = { hook: function () { return { active: function () { return false; } }; } }; return; }
  var NET = null;
  function done(sc, lbl) {
    if (!NET || NET.done) return;
    NET.done = true;
    MP.state({ s: sc | 0, t: '🏁' });
    setTimeout(function () { if (MP.room) MP.finish(Math.max(0, 1e8 - (sc | 0)), lbl); }, 1200); // best score = lowest number
  }
  window.Battle = {
    hook: function (o) {
      var name = function (n) { var L = o.levels && o.levels[n]; return (L && L.name) ? L.name : 'Level ' + (n + 1); };
      MP.setup({
        g: o.g, title: o.title,
        vLabel: function (v) { var n = +v || 0; return (o.word || 'Level') + ' ' + (n + 1) + ': ' + name(n); },
        onStart: function (room) { NET = { done: false, sent: '' }; o.start(+room.v || 0); },
        onQuit: function () { NET = null; MP.chips(null); if (o.quit) o.quit(); }
      });
      if (o.top) MP.stripAt(o.top);
      // wrap the game's own end screens
      var ld = window.levelDone, go = window.gameOver;
      if (typeof ld === 'function') window.levelDone = function () { var r = ld.apply(this, arguments); if (NET) done(o.score(), '✔ ' + (o.score() | 0).toLocaleString()); return r; };
      if (typeof go === 'function') window.gameOver = function () { var r = go.apply(this, arguments); if (NET) done(o.score(), '💥 ' + (o.score() | 0).toLocaleString()); return r; };
      setInterval(function () {
        if (!NET) return;
        var sc = o.score() | 0, k = String(sc);
        if (!NET.done && k !== NET.sent) { NET.sent = k; MP.state({ s: sc }); }
        var list = [{ n: 'You', txt: (NET.done ? '🏁 ' : '') + sc.toLocaleString(), me: true }], f = MP.others(), i;
        for (i = 0; i < f.length; i++) {
          if (f[i].left) continue;
          var d = f[i].d || {};
          list.push({ n: f[i].n, txt: f[i].fin ? '🏁 ' + f[i].lbl : ((d.s | 0).toLocaleString()) });
        }
        MP.chips(list);
      }, 400);
      // a button next to the game's Play button
      var after = document.getElementById(o.after || 'b-play');
      if (after) {
        var b = document.createElement('button');
        b.className = o.btnClass || 'mid'; b.id = 'b-friend';
        b.style.cssText = 'background:#2563eb;border-color:#93c5fd;color:#fff';
        b.textContent = '👥 VS A FRIEND';
        b.onclick = function () { if (window.audio) try { audio(); } catch (e) { } MP.play(null); };
        after.parentNode.insertBefore(b, after.nextSibling);
        after.parentNode.insertBefore(document.createElement('br'), b);
      }
      if (MP.autoJoin()) MP.play(null);
      return { active: function () { return !!NET; } };
    }
  };
})();
