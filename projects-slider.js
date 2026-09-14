(function () {
  var section = document.querySelector(".projects");
  var viewport = document.getElementById("projectsViewport");
  var track = document.getElementById("projectsTrack");
  var tagLeft = document.getElementById("projectsTagLeft");
  var tagRight = document.getElementById("projectsTagRight");
  if (!section || !viewport || !track) return;

  var slides = Array.prototype.slice.call(track.querySelectorAll(".projects__slide"));
  var count = slides.length;
  if (!count) return;

  // Splits text into per-character spans and animates them in with a
  // stagger that starts at the middle character and ripples outward to
  // both ends — GSAP's "from: center" stagger does exactly that.
  function rollText(el, text) {
    if (!el) return;
    el.innerHTML = text
      .split("")
      .map(function (ch) {
        return '<span class="char">' + (ch === " " ? "&nbsp;" : ch) + "</span>";
      })
      .join("");
    var chars = el.querySelectorAll(".char");
    if (typeof gsap === "undefined") return;
    gsap.fromTo(
      chars,
      { opacity: 0, rotateX: -100, y: "40%" },
      {
        opacity: 1,
        rotateX: 0,
        y: "0%",
        duration: 0.5,
        ease: "power3.out",
        stagger: { each: 0.025, from: "center" }
      }
    );
  }

  function updateTags(index) {
    var active = slides[index];
    rollText(tagLeft, active.dataset.left || "");
    rollText(tagRight, active.dataset.right || "");
  }

  // Desktop: infinite vertical loop + cylinder rotation. Phone/tablet: a
  // simpler straight vertical stack (no 3D) — see layoutMobile() below for
  // why. Both share the same Pointer Events drag/tap handling, so a finger
  // drag on mobile still drives the same inertia/snap logic a mouse drag
  // does on desktop; only how a slide's position gets turned into CSS
  // differs.

  var step = 0; // px distance from one slide's "position" to the next
  var current = 0; // smoothed scroll position (unbounded, wraps visually)
  var target = 0; // raw input accumulation (also unbounded)
  var lastActiveIndex = -1;
  var rafId = null;
  var isDragging = false;
  var dragStartY = 0;
  var dragStartTarget = 0;
  var dragMoved = 0;
  var idleTimeout = null;

  var RADIUS = 620; // px — cylinder radius; bigger = flatter/slower curve
  var ANGLE_PER_STEP = 34; // deg — rotation between two adjacent projects (desktop only)
  var MAX_VISIBLE_ANGLE = 95; // beyond this the card is edge-on/behind and hidden

  function isMobileLayout() {
    return window.innerWidth <= 1024;
  }

  function mod(n, m) {
    return ((n % m) + m) % m;
  }

  function measure() {
    if (isMobileLayout()) {
      // The cylinder version measures a slide's own (transformed) box,
      // which works there because that transform is what's being solved
      // for. The mobile stack instead measures the stage itself — fixed,
      // untransformed — so "one step" always means "one stage-height",
      // regardless of what any individual slide's current CSS looks like.
      var stageEl = document.querySelector(".projects__stage");
      step = stageEl ? stageEl.getBoundingClientRect().height : 0;
    } else {
      step = slides[0].getBoundingClientRect().height;
    }
  }

  function layout() {
    if (isMobileLayout()) {
      layoutMobile();
    } else {
      layoutDesktop();
    }
  }

  // Each slide is a card on the surface of a cylinder: the active one faces
  // the viewer flat (angle 0), and as the scroll position moves it rotates
  // out of frame on the X axis while receding in Z — that curling-away
  // motion is what reads as "cylindrical" rather than a straight scroll.
  function layoutDesktop() {
    var totalHeight = step * count;
    slides.forEach(function (slide, i) {
      var raw = i * step - current;
      var wrapped = mod(raw + totalHeight / 2, totalHeight) - totalHeight / 2;
      var angle = (wrapped / step) * ANGLE_PER_STEP;
      var visible = Math.abs(angle) < MAX_VISIBLE_ANGLE;
      slide.style.transform =
        "translate(-50%, -50%) rotateX(" + -angle + "deg) translateZ(" + RADIUS + "px)";
      slide.style.left = "50%";
      slide.style.top = "50%";
      slide.style.opacity = visible ? String(Math.max(0, 1 - Math.abs(angle) / MAX_VISIBLE_ANGLE)) : "0";
      slide.style.pointerEvents = visible ? "auto" : "none";
      slide.style.zIndex = String(1000 - Math.round(Math.abs(angle)));
    });
  }

  // Straight vertical stack, clipped by .projects__stage's own
  // overflow:hidden: the active slide fills the stage; its neighbors sit
  // almost exactly one stage-height away, so only a thin "peek" strip
  // (whatever's left after subtracting peek from a full stage-height)
  // crosses into the visible box — the bottom edge of the one above, the
  // top edge of the one below. Deliberately not a reuse of the desktop
  // cylinder's rotateX/translateZ math: that math's apparent size depends
  // on fixed-px RADIUS/perspective values interacting with the stage's own
  // size, which made the "just a sliver" amount swing from fine to
  // invisible across different real phone screens. Plain translateY here
  // is a direct, size-independent percentage of the stage, so it looks the
  // same on every device.
  function layoutMobile() {
    var stageEl = document.querySelector(".projects__stage");
    if (!stageEl) return;
    var stageHeight = stageEl.getBoundingClientRect().height;
    var peek = Math.max(24, stageHeight * 0.12);
    var spacing = stageHeight - peek;

    var totalHeight = step * count;
    slides.forEach(function (slide, i) {
      var raw = i * step - current;
      var wrapped = mod(raw + totalHeight / 2, totalHeight) - totalHeight / 2;
      var diff = step ? wrapped / step : 0;
      var within = Math.abs(diff) <= 1.4;
      slide.style.left = "0";
      slide.style.top = "0";
      slide.style.transform = "translateY(" + (diff * spacing) + "px)";
      slide.style.display = within ? "block" : "none";
      slide.style.opacity = "1";
      slide.style.pointerEvents = Math.abs(diff) < 0.5 ? "auto" : "none";
      slide.style.zIndex = String(100 - Math.round(Math.abs(diff) * 10));
    });
  }

  function activeIndex() {
    return mod(Math.round(current / step), count);
  }

  function checkActiveChange() {
    var idx = activeIndex();
    if (idx !== lastActiveIndex) {
      lastActiveIndex = idx;
      updateTags(idx);
    }
  }

  function snapToNearest() {
    target = Math.round(target / step) * step;
  }

  function startLoop() {
    if (rafId === null) rafId = requestAnimationFrame(tick);
  }

  function tick() {
    var velocity = target - current;
    current += velocity * 0.14;

    layout();
    checkActiveChange();

    if (Math.abs(velocity) > 0.05) {
      rafId = requestAnimationFrame(tick);
    } else {
      current = target;
      layout();
      rafId = null;
    }
  }

  // Drag to navigate.
  viewport.addEventListener("pointerdown", function (e) {
    isDragging = true;
    dragMoved = 0;
    dragStartY = e.clientY;
    dragStartTarget = target;
    // Can throw (NotFoundError) in some browsers/situations — uncaught,
    // that aborts the rest of this handler and the drag never properly
    // starts even though isDragging was already set above. Capture is a
    // nice-to-have (keeps the drag tracking if the finger slides off the
    // element); losing it isn't worth losing the whole gesture over.
    try {
      viewport.setPointerCapture(e.pointerId);
    } catch (err) {}
  });

  viewport.addEventListener("pointermove", function (e) {
    if (!isDragging) return;
    var delta = e.clientY - dragStartY;
    dragMoved = Math.max(dragMoved, Math.abs(delta));
    target = dragStartTarget - delta;
    startLoop();
  });

  function endDrag() {
    if (!isDragging) return;
    isDragging = false;
    snapToNearest();
    startLoop();
  }

  // setPointerCapture (above) re-targets the click that follows a pointerup
  // to the viewport itself in some browsers, so the <a>'s own click never
  // fires there — navigation is done here by hand instead. A tap always
  // means "open the project currently facing forward" (the one the tags
  // are already showing), by index rather than elementFromPoint: while a
  // pointer is captured, some browsers hit-test back to the capturing
  // element itself instead of the real thing under the finger, which made
  // elementFromPoint silently resolve to nothing and taps do nothing.
  viewport.addEventListener("pointerup", function (e) {
    // A finger never stays as still as a mouse cursor while tapping — 6px
    // was tuned for mouse precision and made almost every real touch tap
    // register as a drag instead of a click, so taps silently did nothing
    // (read as the page being "stuck") on phones/tablets.
    var clickThreshold = e.pointerType === "touch" ? 14 : 6;
    var wasClick = isDragging && dragMoved <= clickThreshold;
    endDrag();
    if (wasClick) {
      var slideEl = slides[activeIndex()];
      if (slideEl) window.location.href = slideEl.getAttribute("href");
    }
  });
  viewport.addEventListener("pointercancel", endDrag);

  // The native click is only ever a leftover of the above — always
  // suppress it so a slide never navigates twice.
  slides.forEach(function (slide) {
    slide.addEventListener("click", function (e) {
      e.preventDefault();
    });
  });

  // The slider fully owns vertical scroll on this page — wheel input always
  // moves it, it never falls through to the browser's own page scroll.
  // Leaving the section happens through the nav links, not by scrolling.
  window.addEventListener(
    "wheel",
    function (e) {
      e.preventDefault();
      target += e.deltaY;
      startLoop();

      clearTimeout(idleTimeout);
      idleTimeout = setTimeout(function () {
        snapToNearest();
        startLoop();
      }, 150);
    },
    { passive: false }
  );

  window.addEventListener("resize", function () {
    measure();
    layout();
  });

  measure();
  layout();
  lastActiveIndex = activeIndex();
  updateTags(lastActiveIndex);
})();
