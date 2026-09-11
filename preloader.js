(function () {
  var el = document.getElementById("preloader");
  if (!el) return;

  function remove() {
    if (el.parentNode) el.parentNode.removeChild(el);
  }

  // Only ever the entrance animation once per browsing session — after
  // that (or on any later visit to home/about/projects in the same
  // session), just cut it out immediately instead of covering the page
  // again. sessionStorage (not localStorage) so it resets on a fresh
  // session/tab, not forever on this device.
  var STORAGE_KEY = "preloaderShown";
  try {
    if (sessionStorage.getItem(STORAGE_KEY)) {
      remove();
      return;
    }
    sessionStorage.setItem(STORAGE_KEY, "1");
  } catch (err) {
    // Storage blocked (private mode, etc.) — fall through and just show
    // the animation every time rather than breaking the page over it.
  }

  var mark = el.querySelector(".preloader__mark");
  var sides = el.querySelectorAll(".preloader__side");

  // GSAP failed to load — just cut it out rather than leaving the page
  // permanently covered by an opaque, un-animated block.
  if (typeof gsap === "undefined") {
    remove();
    return;
  }

  var tl = gsap.timeline({ onComplete: remove });

  // The (B) mark rises in first...
  tl.to(mark, { opacity: 1, y: 0, duration: 0.6, ease: "back.out(1.7)" }, 0);
  // ...then the side labels fade in while it holds...
  tl.to(sides, { opacity: 1, duration: 0.5, ease: "power2.out", stagger: 0.1 }, 0.45);
  // ...then the whole thing fades out, handing off to the page underneath.
  tl.to(el, { opacity: 0, duration: 0.6, ease: "power2.inOut" }, "+=0.4");
})();
