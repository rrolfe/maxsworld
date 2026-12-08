/* Max's Card Vault: the secret-animal password for friends' binders.
   Used by the "Add your binder" page and by a friend's binder page ("Change my binder").
   The animal is checked on the Max's World server (VAULT_CFG.vaultUrl), never in this page.

   AnimalPass.mount(el, { slug, name, mode: 'set'|'check', onTicket: function(t){} })
   AnimalPass.ticket(slug)  a saved ticket for this name on this device (good for 3 hours), or ''
*/
(function () {
  'use strict';
  var CAPY = '<svg viewBox="0 0 64 64" width="1em" height="1em" aria-hidden="true"><ellipse cx="36" cy="41" rx="23" ry="15" fill="#a8743f"/>' +
    '<rect x="17" y="50" width="7" height="9" rx="3" fill="#8b5a2b"/><rect x="44" y="50" width="7" height="9" rx="3" fill="#8b5a2b"/>' +
    '<path d="M6 30c0-9 7-15 16-15s15 6 15 14-6 14-15 14H14c-5 0-8-5-8-13z" fill="#b9814a"/>' +
    '<rect x="3" y="27" width="14" height="13" rx="6" fill="#94612f"/><circle cx="7.5" cy="31.5" r="1.4" fill="#3b2412"/>' +
    '<ellipse cx="25" cy="17" rx="3.2" ry="3.6" fill="#80522a"/><circle cx="19" cy="26" r="2.4" fill="#2a1a0e"/><circle cx="19.8" cy="25.2" r=".8" fill="#fff"/>' +
    '<circle cx="21" cy="11" r="6" fill="#ff9d1c"/><path d="M21 5c2-3 5-3 6-2-2 1-4 2-6 2z" fill="#3fae55"/></svg>';
  var LIST = [
    ['dog', '🐶', 'Dog'], ['cat', '🐱', 'Cat'], ['bunny', '🐰', 'Bunny'], ['fox', '🦊', 'Fox'], ['bear', '🐻', 'Bear'],
    ['panda', '🐼', 'Panda'], ['koala', '🐨', 'Koala'], ['tiger', '🐯', 'Tiger'], ['lion', '🦁', 'Lion'], ['pig', '🐷', 'Pig'],
    ['frog', '🐸', 'Frog'], ['monkey', '🐵', 'Monkey'], ['penguin', '🐧', 'Penguin'], ['owl', '🦉', 'Owl'], ['unicorn', '🦄', 'Unicorn'],
    ['turtle', '🐢', 'Turtle'], ['octopus', '🐙', 'Octopus'], ['shark', '🦈', 'Shark'], ['dino', '🦖', 'Dino'], ['capybara', CAPY, 'Capybara']
  ];
  var CSS = '.ap{text-align:center}.ap h3{font:26px/1.15 "Lilita One",system-ui,sans-serif;margin:0 0 6px}' +
    '.ap .say{font:800 16px/1.45 Nunito,system-ui,sans-serif;margin:4px 0 10px;min-height:1.4em}.ap .say.bad{color:#dc2626}.ap .say.good{color:#15803d}.ap .say.next{color:#16213e;background:#fff3c4;border:2px solid #f59e0b;border-radius:12px;padding:6px 10px}' +
    '.ap .grid5{display:grid;grid-template-columns:repeat(5,1fr);grid-gap:8px;gap:8px;max-width:520px;margin:0 auto}' +
    '.ap .an{display:block;width:100%;background:#fff;border:3px solid #16213e;border-radius:16px;padding:6px 2px 4px;cursor:pointer;box-shadow:0 4px 0 #16213e;font-family:Nunito,system-ui,sans-serif;color:#16213e;-webkit-appearance:none;appearance:none;-webkit-tap-highlight-color:transparent}' +
    '.ap .an .e{display:block;font-size:34px;line-height:1.15;height:40px}.ap .an .e svg{width:38px;height:38px;display:inline-block;vertical-align:top}' +
    '.ap .an .l{display:block;font:800 12px/1.2 Nunito,system-ui,sans-serif}' +
    '.ap .an:active{transform:translateY(3px);box-shadow:0 1px 0 #16213e}.ap .an.on{background:#ffcb05}.ap .an:disabled{opacity:.45;cursor:default}' +
    '.ap .tiny{font:700 13px/1.4 Nunito,system-ui,sans-serif;color:#5a6a8a;margin:12px 0 0}' +
    '.ap .done{font:800 18px/1.4 Nunito,system-ui,sans-serif;background:#dcfce7;border:3px solid #16a34a;border-radius:16px;padding:12px;margin:4px auto;max-width:520px}' +
    '.ap.shake .grid5{-webkit-animation:apShake .4s;animation:apShake .4s}' +
    '@-webkit-keyframes apShake{25%{-webkit-transform:translateX(-8px)}50%{-webkit-transform:translateX(8px)}75%{-webkit-transform:translateX(-5px)}}' +
    '@keyframes apShake{25%{transform:translateX(-8px)}50%{transform:translateX(8px)}75%{transform:translateX(-5px)}}' +
    '@media(max-width:420px){.ap .grid5{grid-gap:5px;gap:5px}.ap .an{border-radius:12px;padding:4px 0 3px}.ap .an .e{font-size:28px;height:34px}.ap .an .e svg{width:32px;height:32px}.ap .an .l{font-size:10.5px}}';

  function base() {
    var q = location.search.match(/[?&]vault=([^&]+)/), v = '';
    try { if (q) localStorage.setItem('mw.vaultUrl', decodeURIComponent(q[1])); v = localStorage.getItem('mw.vaultUrl') || ''; } catch (e) { /* private mode */ }
    return (v || (window.VAULT_CFG && window.VAULT_CFG.vaultUrl) || '').replace(/\/+$/, '');
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function getJSON(path) { return fetch(base() + path).then(function (r) { return r.json(); }); }
  function postJSON(path, body) {
    return fetch(base() + path, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body) }).then(function (r) { return r.json(); });
  }
  function saved() { try { return JSON.parse(localStorage.getItem('vaultKeys') || '{}') || {}; } catch (e) { return {}; } }
  function ticket(slug) {
    var t = saved()[slug], m = t && String(t).match(/\.(\d+)\./);
    return m && Number(m[1]) - 60000 > Date.now() ? t : '';
  }
  function keep(slug, t) { var s = saved(); s[slug] = t; try { localStorage.setItem('vaultKeys', JSON.stringify(s)); } catch (e) { /* private mode */ } }
  function forget(slug) { var s = saved(); delete s[slug]; try { localStorage.setItem('vaultKeys', JSON.stringify(s)); } catch (e) { /* private mode */ } }
  var styled = false;
  function style() { if (styled) return; styled = true; var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); }
  function labelOf(id) { for (var i = 0; i < LIST.length; i++) if (LIST[i][0] === id) return LIST[i]; return null; }

  function mount(el, o) {
    style();
    var first = null, lockT = null, busy = false;
    function grid() {
      var h = '<div class="grid5">', i;
      for (i = 0; i < LIST.length; i++) h += '<button type="button" class="an" data-a="' + LIST[i][0] + '" aria-label="' + LIST[i][2] + '"><span class="e">' + LIST[i][1] + '</span><span class="l">' + LIST[i][2] + '</span></button>';
      return h + '</div>';
    }
    function say(text, cls) { var s = el.querySelector('.say'); if (s) { s.className = 'say' + (cls ? ' ' + cls : ''); s.innerHTML = text; } if (o.onPick) setTimeout(o.onPick, 0); }
    function disable(on) { var bs = el.querySelectorAll('.an'), i; for (i = 0; i < bs.length; i++) bs[i].disabled = on; }
    function mark(id) { var bs = el.querySelectorAll('.an'), i; for (i = 0; i < bs.length; i++) bs[i].className = 'an' + (bs[i].getAttribute('data-a') === id ? ' on' : ''); }
    function shake() { el.firstChild.className = 'ap'; void el.firstChild.offsetWidth; el.firstChild.className = 'ap shake'; }
    function unlocked(t, text) {
      keep(o.slug, t);
      el.innerHTML = '<div class="ap"><div class="done">' + text + '</div></div>';
      if (o.onTicket) o.onTicket(t);
    }
    function locked(sec) {
      clearInterval(lockT); disable(true);
      var until = Date.now() + sec * 1000;
      var draw = function () {
        var left = Math.max(0, Math.round((until - Date.now()) / 1000));
        if (!left) { clearInterval(lockT); disable(false); say('Try again: tap your secret animal.'); return; }
        say('🔒 Too many tries. Try again in <b>' + Math.floor(left / 60) + ':' + ('0' + left % 60).slice(-2) + '</b>', 'bad');
      };
      draw(); lockT = setInterval(draw, 1000);
    }
    function tap(id) {
      if (busy) return;
      var a = labelOf(id);
      if (o.mode === 'set') {
        if (!first) { first = id; mark(id); say('👆 Good pick! Now tap the <b>' + a[2] + '</b> one more time to save it.', 'next'); return; }
        if (first !== id) { first = null; mark(''); shake(); say('Those didn’t match. Pick your animal again.', 'bad'); return; }
        busy = true; disable(true); say('Saving your secret animal…');
        postJSON('/vault/key', { slug: o.slug, name: o.name, a: id, set: true }).then(function (r) {
          busy = false;
          if (r && r.ok) unlocked(r.t, '✅ Your secret animal is the <span style="font-size:1.3em">' + a[1] + '</span> ' + a[2] + '.<br>Remember it! You’ll tap it when you add more cards.');
          else if (r && r.why === 'taken') { o.mode = 'check'; draw(); say('This name already has a secret animal. Tap yours!', 'bad'); }
          else { first = null; mark(''); disable(false); say(esc((r && r.error) || 'Something went wrong. Try again.'), 'bad'); }
        }).catch(function () { busy = false; first = null; mark(''); disable(false); say('Couldn’t reach the Card Vault. Check the Wi-Fi and try again.', 'bad'); });
        return;
      }
      busy = true; mark(id); disable(true); say('Checking…');
      postJSON('/vault/key', { slug: o.slug, a: id }).then(function (r) {
        busy = false; disable(false); mark('');
        if (r && r.ok) { unlocked(r.t, '✅ That’s it! Welcome back' + (o.name ? ', ' + esc(o.name.split(' ')[0]) : '') + '!'); return; }
        shake();
        if (r && r.why === 'locked') locked(r.wait || 600);
        else if (r && r.why === 'wrong') say('❌ Not that one. ' + r.left + ' tr' + (r.left === 1 ? 'y' : 'ies') + ' left.', 'bad');
        else if (r && r.why === 'none') { o.mode = 'set'; draw(); }
        else say(esc((r && r.error) || 'Something went wrong. Try again.'), 'bad');
      }).catch(function () { busy = false; disable(false); mark(''); say('Couldn’t reach the Card Vault. Check the Wi-Fi and try again.', 'bad'); });
    }
    function draw() {
      first = null; clearInterval(lockT);
      var set = o.mode === 'set';
      el.innerHTML = '<div class="ap"><h3>' + (set ? '🔐 Choose an animal as your password' : '🔐 Tap your secret animal') + '</h3>' +
        '<p class="say">' + (set ? 'Pick one you’ll remember. You’ll tap it every time you add cards to your binder. Keep it a secret!' : 'This is how we know it’s really your binder.') + '</p>' +
        grid() +
        '<p class="tiny">' + (set ? 'Only you (and a grown-up) should know it.' : 'Forgot your animal? Ask Max’s dad to reset it. Not your binder? Use a different last initial or a nickname.') + '</p></div>';
      var bs = el.querySelectorAll('.an'), i;
      for (i = 0; i < bs.length; i++) bs[i].onclick = function () { tap(this.getAttribute('data-a')); };
      if (o.lock) locked(o.lock);
    }
    var have = ticket(o.slug);
    if (have) { el.innerHTML = '<div class="ap"><div class="done">✅ Your binder is unlocked on this device.</div></div>'; if (o.onTicket) o.onTicket(have); return; }
    draw();
  }

  window.AnimalPass = {
    list: LIST, base: base, ticket: ticket, forget: forget, mount: mount,
    who: function (slug) { return getJSON('/vault/who?slug=' + encodeURIComponent(slug)); },
    removed: function (slug) { return getJSON('/vault/removed' + (slug ? '?slug=' + encodeURIComponent(slug) : '')); },
    edit: function (slug, t, remove, restore) { return postJSON('/vault/edit', { slug: slug, t: t, remove: remove, restore: restore }); }
  };
})();
