/* Max's Card Vault: "what happened to my photos?"
   The "Add your binder" page keeps small thumbnails of what was sent, on this device only (IndexedDB),
   so the binder page can show a kid which photos the Card Robot couldn't use, and why.
   The robot writes friends/<slug>/robot.json (no pictures, only photo numbers and kid-friendly reasons):
   {"uploads":[{"upload":"<id>","state":"working"|"done","done":3,"total":9,"added":8,
                "skipped":[{"photo":3,"why":"…","tip":"…"}],"at":"ISO"}]}

   RobotStatus.save(up, slug, thumbs)       add page, after sending
   RobotStatus.mount(el, slug, addHref)     binder page; returns true when it shows something
*/
(function () {
  'use strict';
  var DB = 'cardVault', STORE = 'sent', KEEP_MS = 21 * 864e5;
  function db() {
    return new Promise(function (res, rej) {
      if (!window.indexedDB) return rej(new Error('no idb'));
      var r = indexedDB.open(DB, 1);
      r.onupgradeneeded = function () { r.result.createObjectStore(STORE); };
      r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); };
    });
  }
  function put(key, val) { return db().then(function (d) { return new Promise(function (res) { var t = d.transaction(STORE, 'readwrite'); t.objectStore(STORE).put(val, key); t.oncomplete = res; t.onerror = res; }); }); }
  function all() {
    return db().then(function (d) {
      return new Promise(function (res) {
        var out = {}, t = d.transaction(STORE, 'readwrite'), s = t.objectStore(STORE), c = s.openCursor();
        c.onsuccess = function () { var cur = c.result; if (!cur) return; if (Date.now() - (cur.value.at || 0) > KEEP_MS) cur.delete(); else out[cur.key] = cur.value; cur.continue(); };
        t.oncomplete = function () { res(out); }; t.onerror = function () { res(out); };
      });
    }).catch(function () { return {}; });
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function seen(up) { try { return (JSON.parse(localStorage.getItem('vaultSeen') || '{}') || {})[up]; } catch (e) { return false; } }
  function markSeen(up) { try { var s = JSON.parse(localStorage.getItem('vaultSeen') || '{}') || {}; s[up] = 1; localStorage.setItem('vaultSeen', JSON.stringify(s)); } catch (e) { /* private mode */ } }

  var CSS = '.rs h3{font:28px/1.2 "Lilita One",system-ui,sans-serif;margin:0 0 6px}.rs p{margin:6px 0;font:700 16px/1.5 Nunito,system-ui,sans-serif}' +
    '.rs .pbar{height:22px;border:3px solid #16213e;border-radius:99px;background:#eef6ff;overflow:hidden;margin:10px auto;max-width:460px}' +
    '.rs .pbar i{display:block;height:100%;background:repeating-linear-gradient(135deg,#22c55e 0 14px,#16a34a 14px 28px);transition:width .6s}' +
    '.rs .bot{font-size:46px;line-height:1;display:inline-block;animation:rsBob 1.2s ease-in-out infinite}@keyframes rsBob{50%{transform:translateY(-6px) rotate(-6deg)}}' +
    '.rs .party{font-size:54px;line-height:1}' +
    '.rs .skips{display:flex;flex-wrap:wrap;justify-content:center;gap:10px;margin:12px 0 4px}' +
    '.rs .sk{position:relative;width:92px;height:118px;border:3px solid #16213e;border-radius:12px;background:#fde2e2;overflow:hidden;cursor:pointer;padding:0;box-shadow:0 4px 0 #16213e;font:800 14px Nunito,system-ui,sans-serif;color:#16213e}' +
    '.rs .sk img{width:100%;height:100%;object-fit:cover;display:block;opacity:.85}.rs .sk .x{position:absolute;top:4px;right:4px;background:#dc2626;color:#fff;border-radius:99px;width:24px;height:24px;line-height:24px;font-size:14px}' +
    '.rs .sk .n{position:absolute;left:4px;bottom:4px;background:#16213e;color:#fff;border-radius:8px;padding:1px 6px;font-size:12px}' +
    '.rs .btns{display:flex;flex-wrap:wrap;justify-content:center;gap:10px;margin-top:10px}' +
    '.rs .b{display:inline-block;font:20px "Lilita One",system-ui,sans-serif;color:#fff;background:#22c55e;border:3px solid #16213e;border-radius:14px;padding:8px 16px;text-decoration:none;box-shadow:0 4px 0 #16213e;cursor:pointer}.rs .b.blue{background:#3b82f6}.rs .b.gray{background:#fff;color:#16213e}' +
    '.rsov{position:fixed;inset:0;background:#0b1437cc;z-index:70;display:flex;align-items:center;justify-content:center;padding:16px}' +
    '.rsdlg{background:#fff;border:4px solid #16213e;border-radius:22px;max-width:420px;width:100%;padding:16px;text-align:center;box-shadow:0 8px 0 #16213e;max-height:92vh;overflow:auto}' +
    '.rsdlg img{max-width:100%;max-height:46vh;border-radius:12px;border:3px solid #16213e;display:block;margin:0 auto 10px}' +
    '.rsdlg h4{font:26px/1.2 "Lilita One",system-ui,sans-serif;margin:4px 0}.rsdlg .why{font:800 18px/1.45 Nunito,system-ui,sans-serif;margin:6px 0}' +
    '.rsdlg .tip{background:#fff3c4;border:2px solid #f59e0b;border-radius:12px;padding:8px 12px;font:700 16px/1.45 Nunito,system-ui,sans-serif;margin:8px 0}';
  var styled = false;
  function style() { if (styled) return; styled = true; var s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); }

  function showSkip(item, thumb, addHref) {
    style();
    var ov = document.createElement('div'); ov.className = 'rsov';
    ov.innerHTML = '<div class="rsdlg" role="dialog" aria-modal="true">' + (thumb ? '<img src="' + thumb + '" alt="Your photo ' + item.photo + '">' : '') +
      '<h4>Photo ' + esc(item.photo) + ' didn’t work</h4><p class="why">' + esc(item.why || 'The Card Robot couldn’t use this photo.') + '</p>' +
      (item.tip ? '<p class="tip">💡 ' + esc(item.tip) + '</p>' : '') +
      '<div class="rs"><div class="btns"><a class="b" href="' + esc(addHref) + '">📸 Take a new photo</a><button type="button" class="b gray">OK</button></div></div></div>';
    ov.onclick = function (e) { if (e.target === ov || (e.target.tagName === 'BUTTON')) ov.remove(); };
    document.body.appendChild(ov);
  }

  function mount(el, slug, addHref) {
    style();
    var mine = null;
    try { mine = JSON.parse(localStorage.getItem('vaultFriend') || 'null'); } catch (e) { /* private mode */ }
    if (!mine || mine.slug !== slug || !mine.up || Date.now() - (mine.sentAt || 0) > KEEP_MS) return false;
    if (seen(mine.up)) return false;
    var up = mine.up, timer = null, thumbs = null;
    all().then(function (a) { thumbs = (a[up] && a[up].thumbs) || []; draw(null); poll(); });
    function poll() {
      fetch('friends/' + slug + '/robot.json?t=' + Date.now()).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }).then(function (d) {
        var u = d && d.uploads ? d.uploads.filter(function (x) { return x.upload === up; })[0] : null;
        draw(u);
        if (u && window.onRobotDone) window.onRobotDone(); // show the cards added so far
        if (!u || u.state !== 'done') timer = setTimeout(poll, 20000);
      });
    }
    // The bar moves with time, based on how many photos were sent, and never falls behind the robot's own count.
    var STAGES = [[8, '📬 Opening the mailbox…'], [20, '✂️ Cutting out each card…'], [45, '🔍 Figuring out which card it is…'], [60, '🕵️ Checking that it’s real…'], [80, '💰 Looking up what it’s worth…'], [101, '🗂️ Putting it in your binder…']];
    var last = null, ticker = null;
    function estMs() { var n = (thumbs && thumbs.length) || mine.n || 1; return (mine.cover ? 3 : window.robotMinutes ? window.robotMinutes(n) : Math.max(4, 1.5 + 2.2 * n)) * 60000; }
    function tick() {
      var bar = el.querySelector('.rs-bar'); if (!bar) return;
      var t = Date.now() - mine.sentAt, est = estMs();
      var pct = t < est ? 3 + 87 * t / est : 90 + 8 * (1 - Math.exp(-(t - est) / est));
      if (last && last.total) pct = Math.max(pct, Math.min(98, 100 * (last.done || 0) / last.total));
      bar.style.width = pct.toFixed(1) + '%';
      var st = STAGES[0][1]; for (var k = 0; k < STAGES.length; k++) if (pct < STAGES[k][0]) { st = STAGES[k][1]; break; }
      el.querySelector('.rs-stage').textContent = st;
      var left = Math.ceil((est - t) / 60000), ago = Math.floor(t / 60000);
      var late = t > est * 1.6 + 120000; // be honest when it's running late
      if (late) el.querySelector('.rs-stage').textContent = '🐢 This is a tricky one!';
      el.querySelector('.rs-left').textContent = (left >= 1 ? 'About ' + left + ' min left' : late ? 'It’s taking longer than usual. Your photos are safe, and the robot keeps trying by itself' : 'Almost done…') + (ago >= 1 ? ' · sent ' + ago + ' min ago' : '');
    }
    function draw(u) {
      last = u;
      var html;
      if (!u || u.state !== 'done') {
        html = '<div class="bot">🤖</div><h3>' + (mine.cover ? 'The Card Robot is checking your binder cover!' : u ? 'The Card Robot is working on your cards!' : 'Your photos are in the Card Mailbox!') + '</h3>' +
          '<p class="rs-stage" style="font-size:19px">📬 Opening the mailbox…</p>' +
          '<div class="pbar"><i class="rs-bar" style="width:3%"></i></div>' +
          '<p class="rs-left" style="font-size:15px"></p>' +
          (u && u.total ? '<p>' + (u.done || 0) + ' of ' + u.total + ' photos done' + (u.added ? ', ' + u.added + ' cards added so far' : '') + '. New cards show up below as they’re added.</p>' : '') +
          '<p style="font-size:14px;color:#5a6a8a">Why does it take a while? For every card, the robot cuts it out, figures out exactly which card it is, checks that it’s real and looks up today’s price, just like a card expert. You can leave this page open: it updates by itself.</p>' +
          (u ? skips(u) : '');
      } else {
        var n = u.added || 0, sk = (u.skipped || []).length;
        html = u.kind === 'cover' ? (n ? '<div class="party">📒</div><h3>Your binder cover is on the shelf!</h3><p><a href="friends/">See it on the binder shelf</a></p>' : '<div class="party">🤔</div><h3>The Card Robot couldn’t use your cover photo</h3>') + skips(u) +
            '<div class="btns">' + ((u.skipped || []).length ? '<a class="b blue" href="' + esc(addHref) + '#coverPanel">📒 Try another cover photo</a>' : '') + '<button type="button" class="b gray" data-ok="1">Got it!</button></div>' :
          (n ? '<div class="party">🎉</div><h3>Your cards are in!</h3><p>The Card Robot added <b>' + n + ' card' + (n === 1 ? '' : 's') + '</b>. Scroll down to see them!</p>'
                  : '<div class="party">🤔</div><h3>The Card Robot couldn’t add any cards this time</h3>') +
          skips(u) + '<div class="btns">' + (sk ? '<a class="b blue" href="' + esc(addHref) + '">📸 Send new photos</a>' : '') + '<button type="button" class="b gray" data-ok="1">Got it!</button></div>';
      }
      el.innerHTML = '<div class="rs">' + html + '</div>';
      clearInterval(ticker); if (!u || u.state !== 'done') { tick(); ticker = setInterval(tick, 1000); }
      el.classList.remove('hidden');
      var bs = el.querySelectorAll('.sk'), i;
      for (i = 0; i < bs.length; i++) bs[i].onclick = function () { var k = +this.getAttribute('data-k'); showSkip(u.skipped[k], thumbs[(u.skipped[k].photo || 0) - 1], addHref); };
      var ok = el.querySelector('[data-ok]');
      if (ok) ok.onclick = function () { markSeen(up); clearTimeout(timer); clearInterval(ticker); el.classList.add('hidden'); };
    }
    function skips(u) {
      var s = u.skipped || [];
      if (!s.length) return '';
      return '<p>' + (s.length === 1 ? '1 photo didn’t work.' : s.length + ' photos didn’t work.') + ' Tap one to see why:</p><div class="skips">' + s.map(function (x, k) {
        var t = thumbs[(x.photo || 0) - 1];
        return '<button type="button" class="sk" data-k="' + k + '" aria-label="Photo ' + esc(x.photo) + ': why it didn’t work">' + (t ? '<img src="' + t + '" alt="">' : '<span style="display:block;padding-top:40px">Photo ' + esc(x.photo) + '</span>') + '<span class="x">✕</span><span class="n">#' + esc(x.photo) + '</span></button>';
      }).join('') + '</div>';
    }
    return true;
  }

  window.RobotStatus = {
    save: function (up, slug, thumbs) { return put(up, { slug: slug, at: Date.now(), thumbs: thumbs }).catch(function () {}); },
    mount: mount
  };
})();
