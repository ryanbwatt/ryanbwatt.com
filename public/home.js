/* The homepage menu grows with the scroll: the item for the screen you are on
   is largest and its neighbours shrink away. Each <section> names its page in
   data-page; a screen with no page (the first) sits just above the list. */
(function () {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || innerWidth <= 720) return;
  var items = [].slice.call(document.querySelectorAll("#menu a"));
  var screens = [].slice.call(document.querySelectorAll("section")).map(function (s) {
    var page = s.getAttribute("data-page"), at = -1;
    items.forEach(function (a, i) { if (a.getAttribute("href") === page) at = i; });
    return at;
  });
  function update() {
    var last = screens.length - 1;
    var t = Math.max(0, Math.min(last, scrollY / innerHeight));
    var i = Math.floor(t), j = Math.min(i + 1, last);
    var pos = screens[i] + (screens[j] - screens[i]) * (t - i);
    items.forEach(function (a, k) {
      a.style.fontSize = 14 + 26 * Math.max(0, 1 - Math.abs(k - pos) / 2.2) + "px";
    });
  }
  addEventListener("scroll", update, { passive: true });
  addEventListener("resize", update);
  update();
})();
