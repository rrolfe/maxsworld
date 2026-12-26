/* Timed battle: friends play the same challenge at the same time on their own devices.
   When the clock runs out, the best score wins. Used by Snowball Fort Fight, Squirt Gun Showdown
   and North Pole Helper.

   Timed.hook({g, title, secs, word, label, btn, start(v, room), stop(), score(), freeze()})
     g       game id on the friends server
     secs    how long a battle lasts
     word    what is counted ("splats")
     label   the line shown while waiting
     btn     the "Play with friends" button; it turns into "Leave battle" during a battle
     start   set up a battle (also called again for a rematch, without stop first)
     freeze  time is up: stop scoring
     stop    put the player's own game back
   The battle ends at the same moment for everyone (server time), even after reconnecting. */
(function () {
  'use strict';
  var Timed = window.Timed = { on: false, left: 0, hook: function () { } };
  if (!window.MP || !MP.enabled()) return;
  Timed.hook = function (o) {
    var end = 0, done = false, sent = -1, key = '', idle = o.btn.innerHTML;
    function word(n) { return n + ' ' + (n === 1 ? o.word.replace(/s$/, '') : o.word); }
    function tick() {
      if (!Timed.on) return;
      var n = o.score(), list, f, i, d;
      Timed.left = Math.max(0, Math.ceil((end - MP.time()) / 1000));
      if (n !== sent) { sent = n; MP.state({ s: n }); try { sessionStorage.setItem('mw.timed', JSON.stringify({ k: key, n: n })); } catch (e) { /* private mode */ } }
      if (!done && Timed.left <= 0) {
        done = true; o.freeze();
        setTimeout(function () { if (Timed.on && done && MP.room) MP.finish(1e6 - o.score(), word(o.score())); }, 900);
      }
      list = [{ n: '⏱', txt: Timed.left + 's' }, { n: 'You', txt: word(n), me: true }]; f = MP.others();
      for (i = 0; i < f.length; i++) {
        if (f[i].left) continue;
        d = f[i].d || {};
        list.push({ n: f[i].n, txt: f[i].fin ? '🏁 ' + f[i].lbl : word(d.s | 0) });
      }
      MP.chips(list);
    }
    MP.setup({
      g: o.g, title: o.title, vLabel: function () { return o.label; },
      onStart: function (room) {
        Timed.on = true; done = false; sent = -1; end = room.at + o.secs * 1000;
        o.btn.innerHTML = 'Leave battle';
        o.start(room.v, room);
        // the page reloaded in the middle of this battle: keep the score
        key = room.id + ':' + (room.round || 1);
        try { var was = JSON.parse(sessionStorage.getItem('mw.timed') || 'null'); if (was && was.k === key && was.n > 0 && o.restore) o.restore(was.n); } catch (e) { /* private mode */ }
        tick();
      },
      onQuit: function () {
        var was = Timed.on;
        Timed.on = false; MP.chips(null); o.btn.innerHTML = idle;
        if (was) o.stop();
      }
    });
    o.btn.hidden = false;
    o.btn.onclick = function () { if (Timed.on) MP.quit(); else MP.play(null); };
    if (o.top) MP.stripAt(o.top);
    setInterval(tick, 300);
    if (MP.autoJoin()) MP.play(null);
  };
})();
