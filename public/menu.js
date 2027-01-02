/* The menu has one large word.
   Most pages: it is the page you are on, and style.css does all the work. This
   script only slides the phone strip so that word is in the middle.
   Homepage: the large word follows the scroll. Each <section> names its page in
   data-page; between two screens one word shrinks as the next one grows. */
(function () {
  var menu = document.getElementById("menu");
  var items = [].slice.call(menu.querySelectorAll("a"));
  var sections = [].slice.call(document.querySelectorAll("body.home section"));
  var phone = matchMedia("(max-width: 720px)");
  // Strip position that puts a word in the middle (the browser clamps the ends).
  var centre = function (a) {
    return Math.max(0, Math.min(menu.scrollWidth - menu.clientWidth,
      a.offsetLeft + a.offsetWidth / 2 - menu.clientWidth / 2));
  };

  if (!sections.length) {
    var here = menu.querySelector("[aria-current]");
    if (here) menu.scrollLeft = centre(here);
    return;
  }
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  // The menu link for each screen; the first screen has none.
  var words = sections.map(function (s) {
    return items.filter(function (a) { return a.getAttribute("href") === s.getAttribute("data-page"); })[0];
  });
  var spots = []; // phones: where the strip rests for each screen

  // amount: 0 is small, 1 is large. Desktop scales the word, so scrolling never
  // re-lays out text; on phones its neighbours must make room, so the size is real.
  function grow(a, amount) {
    a.style.fontSize = phone.matches ? 14 + 16 * amount + "px" : "";
    a.firstElementChild.style.transform = phone.matches ? "" : "scale(" + (14 + 22 * amount) / 36 + ")";
  }
  function update() {
    var last = sections.length - 1;
    var t = Math.max(0, Math.min(last, (scrollY - sections[0].offsetTop) / sections[0].offsetHeight));
    var i = Math.floor(t), j = Math.min(i + 1, last), f = t - i;
    f = f * f * (3 - 2 * f); // rest on each screen, change between them
    items.forEach(function (a) {
      grow(a, (a === words[i] ? 1 - f : 0) + (a === words[j] ? f : 0));
    });
    if (phone.matches) menu.scrollLeft = (1 - f) * spots[i] + f * spots[j];
  }
  // Measure each resting position once, so the strip glides straight between them.
  function measure() {
    spots = words.map(function (word) {
      items.forEach(function (a) { grow(a, a === word ? 1 : 0); });
      return word && phone.matches ? centre(word) : 0;
    });
    // Near the end every spot is the far edge, which moves with the word's
    // width; never let one sit left of the one before.
    spots.forEach(function (x, k) { if (k) spots[k] = Math.max(x, spots[k - 1]); });
    update();
  }
  menu.classList.add("grow");
  addEventListener("scroll", update, { passive: true });
  addEventListener("resize", measure);
  measure();
})();
