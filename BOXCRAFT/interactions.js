/* =====================================================================
   BOX CRAFT — Interactive Effects Engine
   - Rotating Top Announcement Bar
   - Silky Ambient Cyan Cursor Glow Follower
   - Scroll Progress & Active Nav Scroll Spy
   - 3D Tilt Poster Cards + Specular Spotlight
   - Staggered Scroll Reveals & Illuminated Step Rail
   Zero dependencies · Strict CSP friendly ('self')
   ===================================================================== */
(function () {
  "use strict";

  const REDUCED = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const COARSE = window.matchMedia("(pointer: coarse)").matches;

  // ---------- 1. Rotating Top Announcement Bar ----------
  function initAnnouncementBar() {
    const bar = document.querySelector(".announce-bar");
    if (!bar) return;
    const slides = Array.from(bar.querySelectorAll(".announce-slide"));
    const dots = Array.from(bar.querySelectorAll(".announce-dots button"));
    if (slides.length < 2) return;

    let idx = 0;
    let paused = false;

    function show(n) {
      idx = (n + slides.length) % slides.length;
      slides.forEach((s, i) => s.classList.toggle("active", i === idx));
      dots.forEach((d, i) => d.classList.toggle("active", i === idx));
    }

    dots.forEach((d, i) => d.addEventListener("click", () => show(i)));
    bar.addEventListener("pointerenter", () => (paused = true));
    bar.addEventListener("pointerleave", () => (paused = false));

    if (!REDUCED) {
      setInterval(() => {
        if (!paused) show(idx + 1);
      }, 5200);
    }
  }

  // ---------- 2. Cursor glow intentionally disabled (keeps non-AI crisp arcade look) ----------
  function initCursorGlow() {}

  // ---------- 3. Smart Sticky Pill Header (hide on scroll down, show on scroll up — steal-an-egg feel) ----------
  function initScrollChrome() {
    const header = document.querySelector(".site-header");
    const pill = document.querySelector(".nav-pill");
    if (!header || !pill) return;

    const progress = document.createElement("div");
    progress.className = "scroll-progress";
    progress.setAttribute("aria-hidden", "true");
    pill.appendChild(progress);

    let lastY = window.scrollY || 0;
    let ticking = false;
    function update() {
      const y = window.scrollY || 0;
      header.classList.toggle("is-scrolled", y > 24);
      if (y > 140 && y > lastY + 4) {
        header.classList.add("nav-hidden");
      } else if (y < lastY - 4 || y <= 140) {
        header.classList.remove("nav-hidden");
      }
      lastY = y;
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      progress.style.transform = `scaleX(${Math.min(1, Math.max(0, y / max))})`;
      ticking = false;
    }

    window.addEventListener("scroll", () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    }, { passive: true });
    update();
  }

  // ---------- 4. Active Nav Scroll Spy ----------
  function initScrollSpy() {
    const sections = ["packages", "how-it-works", "faq"]
      .map((id) => document.getElementById(id))
      .filter(Boolean);
    if (!sections.length) return;
    const links = Array.from(document.querySelectorAll(".menu a[href*='#']"));
    if (!links.length) return;

    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const id = entry.target.id;
        links.forEach((a) => a.classList.toggle("is-active", a.getAttribute("href").endsWith(`#${id}`)));
      });
    }, { rootMargin: "-30% 0px -55% 0px", threshold: 0 });

    sections.forEach((s) => io.observe(s));
  }

  // ---------- 5. Staggered Scroll Reveals ----------
  function initReveals() {
    const targets = document.querySelectorAll(
      ".step, .showcase-card, .note, .faq details, .legal, .pkg-side, .pkg-main, .other"
    );
    if (!targets.length) return;
    if (REDUCED || !("IntersectionObserver" in window)) {
      targets.forEach((el) => el.classList.add("is-visible"));
      return;
    }

    targets.forEach((el) => {
      el.classList.add("reveal");
      const parent = el.parentElement;
      if (parent && (parent.classList.contains("steps") || parent.classList.contains("faq"))) {
        const idx = Array.from(parent.children).indexOf(el);
        el.style.setProperty("--reveal-delay", `${Math.min(idx * 80, 320)}ms`);
      }
    });

    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.06, rootMargin: "0px 0px -24px 0px" });

    targets.forEach((el) => io.observe(el));
  }

  // ---------- 6. 3D Tilt + Cursor Spotlight on Cards ----------
  function initTiltCards() {
    if (REDUCED || COARSE) return;
    document.querySelectorAll(".pkg, .pkg-side").forEach((card) => {
      const maxDeg = 6;
      card.classList.add("tilt-surface");

      card.addEventListener("pointermove", (e) => {
        const r = card.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width;
        const py = (e.clientY - r.top) / r.height;
        const rx = (0.5 - py) * maxDeg * 2;
        const ry = (px - 0.5) * maxDeg * 2;
        card.style.setProperty("--mx", `${(px * 100).toFixed(1)}%`);
        card.style.setProperty("--my", `${(py * 100).toFixed(1)}%`);
        card.style.transform = `perspective(900px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateY(-8px)`;
        card.classList.add("is-tilting");
      });

      card.addEventListener("pointerleave", () => {
        card.style.transform = "";
        card.classList.remove("is-tilting");
      });
    });
  }

  // ---------- 7. Step Rail Illumination ----------
  function initStepRail() {
    const list = document.querySelector(".steps");
    if (!list) return;
    const steps = Array.from(list.querySelectorAll(".step"));
    steps.forEach((st, idx) => {
      st.addEventListener("pointerenter", () => {
        steps.forEach((s, j) => s.classList.toggle("step-lit", j <= idx));
      });
    });
    list.addEventListener("pointerleave", () => steps.forEach((s) => s.classList.remove("step-lit")));
  }

  // ---------- 8. Smooth Single-Open FAQ ----------
  function initFaq() {
    const items = document.querySelectorAll(".faq details");
    items.forEach((det) => {
      det.addEventListener("toggle", () => {
        if (det.open) {
          items.forEach((o) => { if (o !== det && o.open) o.open = false; });
        }
      });
    });
  }

  // ---------- 9. Scroll-Driven Hero Recede + Showcase Depth (steal-an-egg camera walk-through feel) ----------
  function initScrollParallax() {
    if (REDUCED || COARSE) return;
    const hero = document.querySelector(".hero-store");
    const showcase = document.querySelector(".showcase-card");
    const pkgCards = Array.from(document.querySelectorAll(".packages .pkg"));
    if (!hero && !showcase) return;

    let ticking = false;
    function update() {
      const y = window.scrollY || 0;
      if (hero) {
        const p = Math.min(1, y / 460);
        const shift = p * 26;
        const sc = 1 - p * 0.06;
        const op = 1 - p * 0.78;
        hero.style.transform = `translate3d(0, ${shift.toFixed(1)}px, 0) scale(${sc.toFixed(3)})`;
        hero.style.opacity = op.toFixed(3);
      }
      if (pkgCards.length === 5 && y > 0 && y < 700) {
        const p = Math.min(1, Math.max(0, (y - 60) / 520));
        pkgCards.forEach((card, i) => {
          if (card.classList.contains("is-tilting")) return;
          const spread = (i - 2) * p * 8;
          const lift = Math.abs(i - 2) * p * 6;
          card.style.transform = `translate3d(${spread.toFixed(1)}px, ${lift.toFixed(1)}px, 0)`;
        });
      } else if (y === 0) {
        pkgCards.forEach((card) => {
          if (!card.classList.contains("is-tilting")) card.style.transform = "";
        });
      }
      if (showcase) {
        const rect = showcase.getBoundingClientRect();
        const offset = (rect.top + rect.height / 2 - window.innerHeight / 2) / window.innerHeight;
        const clamped = Math.max(-1, Math.min(1, offset));
        showcase.style.transform = `translate3d(0, ${(clamped * 18).toFixed(1)}px, 0)`;
      }
      ticking = false;
    }

    window.addEventListener("scroll", () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    }, { passive: true });
    update();
  }

  document.addEventListener("DOMContentLoaded", () => {
    initAnnouncementBar();
    initCursorGlow();
    initScrollChrome();
    initScrollSpy();
    initReveals();
    initTiltCards();
    initStepRail();
    initFaq();
    initScrollParallax();
  });
})();
