/* The menu grows with the scroll: the item nearest the reading position is
   largest and its neighbours shrink away.
   Homepage: each <section> names its page in data-page; a screen with no page
   (the first) sits just above the list.
   Other pages: the page you are on starts largest, and the size glides to the
   next page in the list as you reach the bottom, so the menu keeps moving. */
(function () {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || innerWidth <= 720) return;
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
  function position() {
    if (screens.length) {
      var last = screens.length - 1;
      var t = Math.max(0, Math.min(last, scrollY / innerHeight));
      var i = Math.floor(t), j = Math.min(i + 1, last);
      return screens[i] + (screens[j] - screens[i]) * (t - i);
    }
    var room = document.documentElement.scrollHeight - innerHeight;
    var next = Math.min(here + 1, items.length - 1);
    return here + (room > 0 ? (next - here) * Math.min(1, scrollY / room) : 0);
  }
  function update() {
    var pos = position();
    items.forEach(function (a, k) {
      a.style.fontSize = 14 + 26 * Math.max(0, 1 - Math.abs(k - pos) / 2.2) + "px";
    });
  }
  if (!screens.length && here < 0) return;
  addEventListener("scroll", update, { passive: true });
  addEventListener("resize", update);
  update();
})();
