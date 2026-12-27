/* The menu grows with the scroll: the item nearest the reading position is
   largest and its neighbours shrink away.
   Homepage: each <section> names its page in data-page; a screen with no page
   (the first) sits just above the list.
   Other pages: the page you are on starts largest, and the size glides to the
   next page in the list as you reach the bottom, so the menu keeps moving.
   Phones: the menu is a strip pinned to the top, sizes are smaller, and the
   strip slides so the largest word sits in the middle. */
(function () {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  var menu = document.getElementById("menu");
  var items = [].slice.call(document.querySelectorAll("#menu a"));
  var at = function (href) {
    var n = -1;
    items.forEach(function (a, i) { if (a.getAttribute("href") === href) n = i; });
    return n;
  };
  var screens = [].slice.call(document.querySelectorAll("body.home section")).map(function (s) {
    return at(s.getAttribute("data-page"));
  });
  var here = at(location.pathname.replace(/\.html$/, ""));
  // Where the reading position sits: between menu item a and menu item b,
  // a fraction f of the way. The size profiles of a and b are blended rather
  // than sliding through the items in between, so the homepage screens need
  // not follow the menu order.
  function position() {
    if (screens.length) {
      var last = screens.length - 1;
      var first = document.querySelector("section"); // below the strip on phones
      var t = Math.max(0, Math.min(last, (scrollY - first.offsetTop) / first.offsetHeight));
      var i = Math.floor(t), j = Math.min(i + 1, last);
      return [screens[i], screens[j], t - i];
    }
    var room = document.documentElement.scrollHeight - innerHeight;
    return [here, Math.min(here + 1, items.length - 1), room > 0 ? Math.min(1, scrollY / room) : 0];
  }
  function update() {
    var p = position(), a = p[0], b = p[1], f = p[2], phone = innerWidth <= 720;
    var near = function (k, at) { return Math.max(0, 1 - Math.abs(k - at) / (phone ? 1.6 : 2.2)); };
    items.forEach(function (el, k) {
      var size = 14 + (phone ? 16 : 26) * ((1 - f) * near(k, a) + f * near(k, b));
      // Desktop: scale a 40px word (style.css, #menu.grow), so no re-layout.
      // Phones: the strip's word widths must change, so the size is real.
      el.style.fontSize = phone ? size + "px" : "";
      el.style.transform = phone ? "" : "scale(" + size / 40 + ")";
    });
    if (!phone) return;
    // Where the strip sits for item k: its word centred, clamped to the ends.
    // Items near the end all clamp to the far edge, so take the furthest of
    // any earlier item too: the strip then never slides back while you scroll down.
    var room = menu.scrollWidth - menu.clientWidth;
    var spot = function (k) {
      var x = 0;
      for (var j = 0; j <= k; j++) {
        x = Math.max(x, Math.min(room, items[j].offsetLeft + items[j].offsetWidth / 2 - menu.clientWidth / 2));
      }
      return x;
    };
    menu.scrollLeft = (1 - f) * spot(a) + f * spot(b);
  }
  if (!screens.length && here < 0) return;
  // Browsers already fire scroll once per frame; deferring to
  // requestAnimationFrame would only make the menu trail the page by a frame.
  menu.classList.add("grow");
  addEventListener("scroll", update, { passive: true });
  addEventListener("resize", update);
  update();
})();
