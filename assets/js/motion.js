// Motion layer for the project page. It only decorates what the other scripts
// render: no demo, comparison or playback logic lives here.

const MOTION_OK =
  !window.matchMedia("(prefers-reduced-motion: reduce)").matches &&
  typeof Element.prototype.animate === "function";
const EASE_OUT = "cubic-bezier(.22, 1, .36, 1)";
const EASE_SPRING = "cubic-bezier(.34, 1.56, .64, 1)";

/* ---------------- Header: reading progress and sliding nav underline ---------------- */
function initHeader() {
  const header = document.querySelector(".site-header");
  const nav = document.querySelector(".site-nav");
  if (!header || !nav) return;

  const onScroll = () => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const progress = max > 0 ? Math.min(1, window.scrollY / max) : 0;
    header.style.setProperty("--scroll-progress", progress.toFixed(4));
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  // site.js marks the link of the section in view with aria-current. The bar below
  // follows that mark; for links inside the Results menu it rests under "Results".
  const indicator = document.createElement("span");
  indicator.className = "nav-indicator";
  indicator.setAttribute("aria-hidden", "true");
  nav.prepend(indicator);
  nav.classList.add("has-indicator");
  const summary = nav.querySelector(".nav-dropdown summary");
  let target = null;

  const place = (slide) => {
    nav.classList.toggle("has-current", Boolean(target));
    if (!target) return;
    const box = target.getBoundingClientRect();
    const origin = nav.getBoundingClientRect();
    // Rects may be reported in zoomed pixels on large screens (--page-zoom); the
    // indicator is positioned in page pixels, so convert by the measured ratio.
    const scale = (nav.offsetWidth ? origin.width / nav.offsetWidth : 1) || 1;
    if (!slide) indicator.style.transition = "none";
    indicator.style.setProperty("--ind-x", `${(box.left - origin.left) / scale}px`);
    indicator.style.setProperty("--ind-y", `${(box.bottom - origin.top) / scale + 2}px`);
    indicator.style.setProperty("--ind-w", `${box.width / scale}px`);
    if (!slide) {
      void indicator.offsetWidth; // commit the jump before transitions come back
      indicator.style.transition = "";
    }
  };
  const update = () => {
    const current = nav.querySelector('a[aria-current="location"]');
    const next = !current ? null : current.closest(".dropdown-menu") ? summary : current;
    summary?.classList.toggle("is-current", Boolean(next) && next === summary);
    const hadTarget = Boolean(target);
    target = next;
    place(hadTarget); // first appearance fades in place instead of sliding from the edge
  };
  new MutationObserver(update).observe(nav, {
    subtree: true, attributes: true, attributeFilter: ["aria-current"],
  });
  window.addEventListener("resize", () => place(false));
  document.fonts?.ready.then(() => place(false));
  update();
}

/* ---------------- Hero ---------------- */
function initHero() {
  if (!MOTION_OK) return;
  const hero = document.getElementById("top");
  if (!hero) return;

  // Pause the backdrop while the hero is off screen
  new IntersectionObserver((entries) => {
    for (const entry of entries) hero.classList.toggle("is-offscreen", !entry.isIntersecting);
  }).observe(hero);

  // The aura leans a little towards the pointer
  const aura = hero.querySelector(".hero-aura");
  if (aura && window.matchMedia("(pointer: fine)").matches) {
    let pending = null;
    hero.addEventListener("pointermove", (event) => {
      const queued = pending !== null;
      pending = event;
      if (queued) return;
      requestAnimationFrame(() => {
        const box = hero.getBoundingClientRect();
        aura.style.setProperty("--px", ((pending.clientX - box.left) / box.width - 0.5).toFixed(3));
        aura.style.setProperty("--py", ((pending.clientY - box.top) / box.height - 0.5).toFixed(3));
        pending = null;
      });
    }, { passive: true });
  }

  // Title blocks answer a hover like a nudged rigid body: a short hop and rock, no squash
  const hop = [
    { transform: "translateY(0) rotate(0deg)" },
    { transform: "translateY(-7px) rotate(-2.4deg)", offset: 0.3 },
    { transform: "translateY(0) rotate(0deg)", offset: 0.62 },
    { transform: "translateY(-2px) rotate(0.8deg)", offset: 0.8 },
    { transform: "translateY(0) rotate(0deg)" },
  ];
  hero.querySelectorAll(".brand-block").forEach((block) => {
    block.addEventListener("pointerenter", () => {
      if (block.getAnimations().length) return; // still dropping in, or already hopping
      block.animate(hop, { duration: 520, easing: "ease-out" });
    });
  });
}

/* ---------------- Scroll reveal ---------------- */
// Count a number label up from zero, keeping its decimals and whatever follows it
function countUp(label, duration = 1300) {
  const node = [...label.childNodes].find((n) => n.nodeType === Node.TEXT_NODE && /\d/.test(n.nodeValue));
  const match = node && /^(\D*?)(\d+(?:\.\d+)?)(.*)$/s.exec(node.nodeValue);
  if (!match) return;
  const [, before, digits, after] = match;
  const target = Number(digits);
  const decimals = (digits.split(".")[1] || "").length;
  label.style.minWidth = `${label.offsetWidth}px`; // hold the width while digits change
  const started = performance.now();
  const tick = (now) => {
    const progress = Math.min(1, (now - started) / duration);
    const eased = 1 - Math.pow(1 - progress, 3);
    node.nodeValue = `${before}${(target * eased).toFixed(decimals)}${after}`;
    if (progress < 1) requestAnimationFrame(tick);
    else node.nodeValue = `${before}${digits}${after}`;
  };
  requestAnimationFrame(tick);
}

function initReveal() {
  if (!MOTION_OK || !("IntersectionObserver" in window)) return;

  const selector = [
    ".interactive-teaser .wide-container",
    ".section-eyebrow", ".section-title", ".section-intro", ".task-intro", ".abstract-copy",
    ".contribution-grid > li", ".task-equation", ".task-figure", ".method-figure",
    ".result-highlights > div", ".table-scroll", ".benchmark-link",
    ".comparison-block > h3", ".comparison-description", ".comparison-cases", ".comparison-edit",
    ".comparison-grid", ".comparison-playback",
    ".citation-heading", "#citation-code", "#citation-pending",
  ].join(","); // the footer is left out: at the page end it can never clear the trigger line below
  const bigBlocks = ".task-equation, .task-figure, .method-figure, .table-scroll, .comparison-grid";
  // demo-layout.js sizes the demo from its measured height, so its wrapper must never be scaled
  const noScale = ".interactive-teaser .wide-container";

  // Follow-ups once particular blocks have appeared
  document.querySelectorAll(".result-highlights > div").forEach((card) => {
    card.addEventListener("revealed", () => {
      const label = card.querySelector("strong");
      if (label) countUp(label);
    });
  });
  const oursRow = document.querySelector(".results-table .ours");
  oursRow?.closest(".table-scroll")?.addEventListener("revealed", () => {
    const base = getComputedStyle(oursRow).backgroundColor;
    oursRow.animate(
      [{ backgroundColor: base }, { backgroundColor: "#cfdfec", offset: 0.3 }, { backgroundColor: base }],
      { duration: 1600, delay: 500, easing: "ease-out" }
    );
  });

  const observer = new IntersectionObserver(
    (entries) => {
      // Blocks that arrive together (a heading group, a row of cards) are staggered in reading order
      const entering = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) =>
          a.boundingClientRect.top - b.boundingClientRect.top ||
          a.boundingClientRect.left - b.boundingClientRect.left);
      entering.forEach((entry, index) => {
        const element = entry.target;
        observer.unobserve(element);
        const direction = entry.boundingClientRect.top < 0 ? -1 : 1; // entering from above when scrolling back up
        const isPop = element.matches(".section-eyebrow, .contribution-grid > li"); // pills and sticker cards pop in
        const isBig = element.matches(bigBlocks);
        const start = isPop
          ? "scale(.7)"
          : element.matches(noScale) ? `translateY(${30 * direction}px)`
          : isBig ? `translateY(${30 * direction}px) scale(.98)`
          : `translateY(${18 * direction}px)`;
        element.animate([{ opacity: 0, transform: start }, { opacity: 1, transform: "none" }], {
          duration: isBig ? 800 : 650,
          delay: Math.min(index, 6) * 80,
          easing: isPop ? EASE_SPRING : EASE_OUT,
          fill: "backwards", // holds the hidden frame through the stagger delay
        });
        element.classList.remove("reveal");
        element.dispatchEvent(new CustomEvent("revealed"));
      });
    },
    { rootMargin: "0px 0px -8% 0px" }
  );

  const viewportHeight = window.innerHeight;
  for (const element of document.querySelectorAll(selector)) {
    const box = element.getBoundingClientRect();
    if (!box.width && !box.height) continue; // not rendered (hidden placeholder)
    if (box.top < viewportHeight) continue; // already on screen or above it: leave as is
    if (element.parentElement.closest(".reveal")) continue; // animate the outer block only
    element.classList.add("reveal");
    observer.observe(element);
  }
}

/* ---------------- Content swaps ---------------- */
function initSwaps() {
  if (!MOTION_OK) return;

  // comparisons.mjs rewrites the instruction when another case is chosen; fade the new text in
  document.querySelectorAll(".comparison-instruction").forEach((instruction) => {
    new MutationObserver(() => {
      instruction.animate(
        [{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }],
        { duration: 380, easing: EASE_OUT }
      );
    }).observe(instruction, { childList: true });
  });

  document.getElementById("copy-citation")?.addEventListener("click", (event) => {
    event.currentTarget.animate(
      [{ transform: "scale(1)" }, { transform: "scale(1.12)", offset: 0.4 }, { transform: "scale(1)" }],
      { duration: 360, easing: "ease-out" }
    );
  });
}

initHeader();
initHero();
initReveal();
initSwaps();
