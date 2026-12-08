/* Max's Card Vault: friends' binder covers, used on the Card Vault page (top row) and the Friends' Binders shelf.
   BinderCovers.html(friends, removed, opts) -> HTML of binder covers.
     friends: from friends/index.json; removed: {slug: number of cards they took out}
     opts: { href: function(f){...}, add: 'add/' (link for the "Add your binder" cover), small: true }
*/
(function () {
  'use strict';
  var COLORS = [['#ef3e36', '#b91c1c'], ['#3b82f6', '#1d4ed8'], ['#22c55e', '#15803d'], ['#a855f7', '#7e22ce'], ['#f59e0b', '#c2410c'],
    ['#ec4899', '#be185d'], ['#14b8a6', '#0f766e'], ['#6366f1', '#4338ca'], ['#84cc16', '#4d7c0f'], ['#0ea5e9', '#0369a1']];
  var EMB = ['★', '⚡', '🔥', '💧', '🌿', '🌙', '✨', '💎', '🌟', '🎯'];
  var CSS = '' +
    '.bcs{font-size:0}' +
    '.bc{display:inline-block;vertical-align:top;width:150px;margin:0 14px 18px 0;text-decoration:none;color:#16213e;text-align:center;font-size:16px;-webkit-tap-highlight-color:transparent}' +
    '.bc .cov{position:relative;display:block;height:190px;border:4px solid #16213e;border-radius:8px 18px 18px 8px;background:linear-gradient(135deg,var(--b1),var(--b2));box-shadow:0 7px 0 #16213e;overflow:hidden;-webkit-transition:-webkit-transform .12s;transition:transform .12s}' +
    '.bc:hover .cov{-webkit-transform:translateY(-4px) rotate(-1.5deg);transform:translateY(-4px) rotate(-1.5deg)}' +
    '.bc:active .cov{-webkit-transform:translateY(3px);transform:translateY(3px)}' +
    '.bc .sp{position:absolute;left:0;top:0;bottom:0;width:28px;background:rgba(0,0,0,.24);border-right:3px solid rgba(22,33,62,.55)}' +
    '.bc .rg{position:absolute;left:6px;width:15px;height:15px;border-radius:50%;background:radial-gradient(circle at 40% 35%,#fff,#cbd5e1 55%,#64748b);border:2px solid #16213e}' +
    '.bc .gl{position:absolute;right:-30px;top:-20px;width:90px;height:240px;background:rgba(255,255,255,.14);-webkit-transform:rotate(18deg);transform:rotate(18deg)}' +
    '.bc .em{position:absolute;left:44px;top:26px;width:72px;height:72px;line-height:64px;border-radius:50%;background:#ffcb05;border:4px solid #16213e;font-size:34px;color:#16213e;box-shadow:0 4px 0 rgba(22,33,62,.45)}' +
    '.bc .pl{position:absolute;left:38px;right:8px;bottom:14px;background:#fff;border:3px solid #16213e;border-radius:10px;padding:5px 3px;font:800 14px/1.15 Nunito,system-ui,sans-serif}' +
    '.bc .pl b{display:block;font:22px/1 "Lilita One",system-ui,sans-serif}' +
    '.bc .nm{display:block;margin-top:13px;font:18px/1.15 "Lilita One",system-ui,sans-serif;letter-spacing:.3px;word-wrap:break-word}' +
    '.bc .cov img.ph{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover;display:block}' +
    '.bc.photo .sp{background:rgba(0,0,0,.35)}.bc.photo .gl{background:rgba(255,255,255,.08)}' +
    '.bc.add .cov{background:repeating-linear-gradient(135deg,#fffbe6 0 14px,#fff3c4 14px 28px);border-style:dashed}' +
    '.bc.add .em{background:#fff;font-size:30px}' +
    '.bc.add .pl{background:#22c55e;color:#fff}' +
    '.bcs.small .bc{width:120px;margin-right:12px}.bcs.small .bc .cov{height:152px}' +
    '.bcs.small .bc .em{left:36px;top:18px;width:56px;height:56px;line-height:48px;font-size:26px}' +
    '.bcs.small .bc .sp{width:22px}.bcs.small .bc .rg{left:4px;width:12px;height:12px}' +
    '.bcs.small .bc .pl{left:30px;bottom:10px;font-size:12px}.bcs.small .bc .pl b{font-size:18px}.bcs.small .bc .nm{font-size:15px;margin-top:11px}';

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function pick(slug, n) { var h = 2166136261, i; for (i = 0; i < slug.length; i++) { h ^= slug.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h % n; }
  // each friend keeps the same binder color, and two friends don't share one while there are colors left
  function colorMap(all) {
    var list = all.map(function (f) { return f.slug || ''; }).sort(), used = {}, out = {}, i, k, t;
    for (i = 0; i < list.length; i++) {
      k = pick(list[i], COLORS.length);
      for (t = 0; t < COLORS.length && used[k]; t++) k = (k + 1) % COLORS.length;
      used[k] = 1; out[list[i]] = k;
      if (Object.keys(used).length >= COLORS.length) used = {};
    }
    return out;
  }
  var styled = false;
  function style() { if (styled) return; styled = true; var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); }
  function rings() { return '<span class="sp"></span><span class="rg" style="top:22%"></span><span class="rg" style="top:47%"></span><span class="rg" style="top:72%"></span><span class="gl"></span>'; }

  // "Simon's" when Simon is the only Simon, otherwise "Simon B.'s"
  function owner(f, all) {
    var first = String(f.name || '').split(' ')[0], same = 0, i;
    for (i = 0; i < all.length; i++) if (String(all[i].name || '').split(' ')[0] === first) same++;
    var n = same > 1 ? f.name : first;
    return n + '’s';
  }
  function cover(f, all, removed, opts, cmap) {
    var ci = cmap[f.slug || ''] || 0, c = COLORS[ci], em = EMB[(ci * 3 + pick(f.slug || '', 7)) % EMB.length];
    var plate;
    if (f.status === 'ready') {
      var n = Math.max(0, (f.cards || 0) - ((removed && removed[f.slug]) || 0));
      plate = '<b>' + n + '</b>card' + (n === 1 ? '' : 's');
    } else if (f.status === 'working') plate = '🤖 Adding<br>cards…';
    else plate = '⏳ Coming<br>soon';
    var href = f.href || (opts && opts.href ? opts.href(f) : '?b=' + f.slug);
    var pre = (opts && opts.base) || '';
    return '<a class="bc' + (f.cover ? ' photo' : '') + '" href="' + esc(href) + '" style="--b1:' + c[0] + ';--b2:' + c[1] + '"><span class="cov">' +
      (f.cover ? '<img class="ph" src="' + esc(pre + f.cover) + '" alt="" loading="lazy" onerror="this.parentNode.parentNode.className=\'bc\';this.remove()">' : '') + rings() +
      (f.cover ? '' : '<span class="em">' + em + '</span>') + '<span class="pl">' + plate + '</span></span>' +
      '<span class="nm">' + esc(owner(f, all)) + ' Pokémon Collection!</span></a>';
  }
  function addCover(href) {
    return '<a class="bc add" href="' + esc(href) + '"><span class="cov">' + rings() + '<span class="em">📸</span><span class="pl"><b>+</b>Add yours</span></span>' +
      '<span class="nm">Add your binder!</span></a>';
  }
  window.BinderCovers = {
    html: function (friends, removed, opts) {
      style();
      opts = opts || {};
      var list = (friends || []).slice(), h = '', i, cmap = colorMap(friends || []);
      if (opts.sort === 'az') list.sort(function (a, b) { return String(a.name).localeCompare(String(b.name)); });
      else list.sort(function (a, b) { return String(b.updated || '').localeCompare(String(a.updated || '')); });
      list.sort(function (a, b) { return (b.pin ? 1 : 0) - (a.pin ? 1 : 0); }); // Max's binder first
      if (opts.max && list.length > opts.max) list = list.slice(0, opts.max);
      for (i = 0; i < list.length; i++) h += cover(list[i], friends, removed, opts, cmap);
      if (opts.add) h += addCover(opts.add);
      return '<div class="bcs' + (opts.small ? ' small' : '') + '">' + h + '</div>';
    },
    owner: owner
  };
})();
