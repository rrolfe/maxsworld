/* Max's World: no getting stuck zoomed in.
   - Stops an accidental two-finger pinch (or trackpad pinch) from zooming a game in.
   - If a game does end up zoomed in anyway, pinching works again so you can zoom back out,
     and a "Zoom back out" button shows up in the corner of the screen.
   Loaded by every game page. Plain script, no dependencies. */
(function () {
  if (window.__mwZoomFix) return;
  window.__mwZoomFix = 1;
  var vv = window.visualViewport, root = document.documentElement;
  function zoomed() { return !!vv && vv.scale > 1.02; }

  // Safari's pinch gestures. This runs before any game's own listeners:
  // at normal size it blocks the zoom; when already zoomed in it lets the pinch through
  // (and keeps older game code that blocks every pinch from stopping the zoom-out).
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (t) {
    window.addEventListener(t, function (e) {
      if (zoomed()) e.stopImmediatePropagation(); else e.preventDefault();
    }, { capture: true, passive: false });
  });
  // Two fingers on the screen: same idea for browsers without gesture events.
  window.addEventListener('touchstart', function (e) {
    if (e.touches && e.touches.length > 1 && zoomed()) e.stopImmediatePropagation();
  }, { capture: true, passive: true });
  window.addEventListener('touchmove', function (e) {
    if (!e.touches || e.touches.length < 2) return;
    if (zoomed()) e.stopImmediatePropagation(); else e.preventDefault();
  }, { capture: true, passive: false });
  // Trackpad pinch / ctrl + scroll on a computer.
  window.addEventListener('wheel', function (e) {
    if (e.ctrlKey && !zoomed()) e.preventDefault();
  }, { capture: true, passive: false });

  // When zoomed in: allow pinching and panning everywhere, and show a button.
  var css = document.createElement('style');
  css.textContent = 'html.mw-zoomed,html.mw-zoomed *{touch-action:manipulation!important}' +
    '#mw-unzoom{position:fixed;left:0;top:0;z-index:2147483647;transform-origin:0 0;display:none;' +
    'font:800 17px system-ui,-apple-system,sans-serif;color:#fff;background:#7c5cff;border:3px solid #fff;' +
    'border-radius:99px;padding:11px 18px;box-shadow:0 4px 0 rgba(0,0,0,.3);cursor:pointer;white-space:nowrap}';
  (document.head || root).appendChild(css);

  var meta = document.querySelector('meta[name=viewport]');
  var orig = meta ? meta.getAttribute('content') : '';
  var btn = null, tries = 0;
  function unzoom() {
    tries++;
    // Changing the viewport settings makes phones and iPads go back to normal size.
    if (meta) {
      meta.setAttribute('content', 'width=device-width,initial-scale=1,minimum-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover');
      setTimeout(function () { meta.setAttribute('content', orig); }, 400);
    }
    setTimeout(function () {
      if (zoomed() && btn) btn.textContent = tries > 1 ? '🤏 Pinch with 2 fingers to zoom out' : '🔍 Tap again to zoom out';
    }, 700);
  }
  function place() {
    var z = zoomed();
    root.classList.toggle('mw-zoomed', z);
    if (!z) { if (btn) { btn.style.display = 'none'; btn.textContent = '🔍 Zoom back out'; } tries = 0; return; }
    if (!btn) {
      btn = document.createElement('button');
      btn.id = 'mw-unzoom'; btn.type = 'button'; btn.textContent = '🔍 Zoom back out';
      btn.addEventListener('click', function (e) { e.stopPropagation(); unzoom(); });
      btn.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
      document.body.appendChild(btn);
    }
    var s = 1 / vv.scale;
    btn.style.display = 'block';
    // top middle of what you can see, at normal size
    var x = vv.offsetLeft + (vv.width - btn.offsetWidth * s) / 2, y = vv.offsetTop + 14 * s;
    btn.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + s + ')';
  }
  if (vv) { vv.addEventListener('resize', place); vv.addEventListener('scroll', place); }
  window.MWZoom = { zoomed: zoomed, unzoom: unzoom, place: place };
})();
