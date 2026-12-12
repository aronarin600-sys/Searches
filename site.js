/**
 * ==============================================================================
 * Eshow Trades — shared site behaviour (all pages)
 * Mobile navigation, light/dark theme, header state, scroll progress,
 * active navigation link and scroll-reveal animations.
 * ==============================================================================
 */

// Mobile Nav Toggle
const mobileMenuBtn = document.getElementById("mobileMenuBtn");
const navLinks = document.getElementById("navLinks");
mobileMenuBtn.addEventListener("click", () => {
    const open = navLinks.classList.toggle("active");
    mobileMenuBtn.setAttribute("aria-expanded", String(open));
    mobileMenuBtn.textContent = open ? "✕" : "☰";
});
// Escape closes the mobile menu and returns focus to the menu button
document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && navLinks.classList.contains("active")) { closeMobileNav(); mobileMenuBtn.focus(); }
});
function closeMobileNav() {
    navLinks.classList.remove("active");
    mobileMenuBtn.setAttribute("aria-expanded", "false");
    mobileMenuBtn.textContent = "☰";
}
document.addEventListener("click", (e) => {
    if (navLinks.classList.contains("active") && !navLinks.contains(e.target) && !mobileMenuBtn.contains(e.target)) {
        closeMobileNav();
    }
});

// Reads a CSS color token so canvas charts follow the active theme
function cssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

// ==========================================
// THEME TOGGLE, HEADER STATE, SCROLL PROGRESS, ACTIVE NAV
// ==========================================
function initSiteChrome() {
    const root = document.documentElement;
    const toggle = document.getElementById("themeToggle");
    const setTheme = (t, persist) => {
        root.setAttribute("data-theme", t);
        if (persist) { try { localStorage.setItem("SPACFX_THEME", t); } catch (e) {} }
        document.dispatchEvent(new CustomEvent("spacfx:themechange", { detail: t }));
    };
    toggle.addEventListener("click", () => {
        setTheme(root.getAttribute("data-theme") === "light" ? "dark" : "light", true);
    });
    // Follow the system setting until the visitor picks a theme
    if (window.matchMedia) {
        const mq = window.matchMedia("(prefers-color-scheme: light)");
        const onSystemChange = (e) => {
            let saved = null;
            try { if (localStorage.getItem("SPACFX_ADMIN") === "1") saved = localStorage.getItem("SPACFX_THEME"); } catch (err) {}
            if (!saved) setTheme(e.matches ? "light" : "dark", false);
        };
        if (mq.addEventListener) mq.addEventListener("change", onSystemChange);
    }

    // Header shadow + scroll progress (rAF-throttled)
    const header = document.getElementById("siteHeader");
    const bar = document.getElementById("scrollProgress");
    let ticking = false;
    const onScroll = () => {
        const y = window.scrollY;
        header.classList.toggle("scrolled", y > 8);
        const max = document.documentElement.scrollHeight - window.innerHeight;
        const p = max > 0 ? Math.min(1, y / max) : 0;
        bar.style.transform = `scaleX(${p})`;
        document.documentElement.style.setProperty("--scroll-p", p.toFixed(4)); // drifting light on phones
        ticking = false;
    };
    window.addEventListener("scroll", () => {
        if (!ticking) { ticking = true; requestAnimationFrame(onScroll); }
    }, { passive: true });
    onScroll();

    // Highlight the current page's nav link. On the home page, follow the section in view.
    const page = document.body.getAttribute("data-page");
    const links = Array.from(document.querySelectorAll(".nav-links a[data-nav]"));
    const mark = (key) => links.forEach(a => {
        const on = a.getAttribute("data-nav") === key;
        a.classList.toggle("active", on);
        if (on && page !== "home") a.setAttribute("aria-current", "page");
    });
    if (page !== "home") {
        mark(page);
    } else if ("IntersectionObserver" in window) {
        const sectionToNav = { home: "home", about: "about", performance: "performance", mentorship: "mentorship", stats: "reviews", reviews: "reviews", contact: "contact", connect: "contact" };
        const spy = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) mark(sectionToNav[entry.target.id] || "");
            });
        }, { rootMargin: "-45% 0px -50% 0px" });
        document.querySelectorAll("main section[id]").forEach(s => spy.observe(s));
    }

    // Soft spotlight that follows the pointer on About cards (desktop pointers only)
    if (window.matchMedia && window.matchMedia("(hover: hover)").matches) {
        document.querySelectorAll(".card").forEach(card => {
            card.addEventListener("pointermove", (e) => {
                const r = card.getBoundingClientRect();
                card.style.setProperty("--mx", `${e.clientX - r.left}px`);
                card.style.setProperty("--my", `${e.clientY - r.top}px`);
            });
        });
    }
}

// ==========================================
// SUBTLE SCROLL ANIMATIONS (INTERSECTION OBSERVER)
// ==========================================
function initScrollAnimations() {
    const elements = document.querySelectorAll(".fade-up:not(.is-visible)");
    if (!elements.length) return;

    // Accessibility: if user requested reduced motion or observer not supported
    if (!("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        elements.forEach(el => el.classList.add("is-visible"));
        return;
    }

    const observer = new IntersectionObserver((entries, obs) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                const el = entry.target;
                el.classList.add("is-visible");
                obs.unobserve(el);
                // Drop stagger delays once revealed so hover effects respond instantly
                setTimeout(() => {
                    el.classList.remove("stagger-1", "stagger-2", "stagger-3", "stagger-4");
                }, 1200);
            }
        });
    }, {
        root: null,
        threshold: 0.08,
        rootMargin: "0px 0px -20px 0px"
    });

    elements.forEach(el => observer.observe(el));

    // Keyboard users: anything that receives focus is shown immediately,
    // so focus never lands on invisible (not-yet-animated) content.
    document.addEventListener("focusin", (e) => {
        const el = e.target.closest && e.target.closest(".fade-up:not(.is-visible)");
        if (el) { el.classList.add("is-visible"); observer.unobserve(el); }
    });
}

// ==========================================
// 3D MOTION: background, card tilt, button pop
// ==========================================
const REDUCED_MOTION = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

// Fixed canvas of slowly rotating wireframe shapes (cubes, diamonds, pyramids)
// floating at different depths. Near shapes move faster when you scroll (parallax),
// scrolling also spins them a little, and they lean toward the pointer.
function initBackground3D() {
    if (REDUCED_MOTION) return;
    const canvas = document.createElement("canvas");
    canvas.className = "bg3d";
    canvas.setAttribute("aria-hidden", "true");
    document.body.prepend(canvas);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const MODELS = {
        cube: {
            v: [[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]],
            e: [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]]
        },
        diamond: {
            v: [[0,-1.4,0],[1,0,0],[0,0,1],[-1,0,0],[0,0,-1],[0,1.4,0]],
            e: [[0,1],[0,2],[0,3],[0,4],[5,1],[5,2],[5,3],[5,4],[1,2],[2,3],[3,4],[4,1]]
        },
        pyramid: {
            v: [[0,-1.3,0],[-1,0.8,-1],[1,0.8,-1],[1,0.8,1],[-1,0.8,1]],
            e: [[0,1],[0,2],[0,3],[0,4],[1,2],[2,3],[3,4],[4,1]]
        }
    };
    const kinds = Object.keys(MODELS);

    let W = 0, H = 0, dpr = 1, shapes = [], dots = [];
    const rand = (a, b) => a + Math.random() * (b - a);

    const build = () => {
        const small = W < 700;
        const n = small ? 8 : 16;
        shapes = Array.from({ length: n }, (_, i) => ({
            kind: kinds[i % kinds.length],
            x: rand(0.03, 0.97),            // horizontal position (fraction of width)
            y: rand(0, 1.6),                // vertical position in a 1.6-screen tall band
            z: rand(1, 3.2),                // depth: 1 = near, 3.2 = far
            size: rand(small ? 14 : 22, small ? 26 : 46),
            ax: rand(0, 6.28), ay: rand(0, 6.28),
            sx: rand(-0.004, 0.004), sy: rand(0.002, 0.007),
            accent: Math.random() < 0.25
        }));
        dots = Array.from({ length: small ? 28 : 60 }, () => ({
            x: rand(0, 1), y: rand(0, 1.6), z: rand(1, 4), r: rand(0.6, 1.6)
        }));
    };

    const resize = () => {
        dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        W = window.innerWidth; H = window.innerHeight;
        canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        build();
    };

    let colors = {};
    const readColors = () => {
        const light = document.documentElement.getAttribute("data-theme") === "light";
        // phones in the dark theme: quiet silver shapes instead of gold (no gold haze)
        const phoneDark = !light && window.matchMedia && window.matchMedia("(max-width: 768px)").matches;
        colors = {
            gold: phoneDark ? "#9aa3b5" : (cssVar("--gold-primary") || "#d4af37"),
            accent: phoneDark ? "#7d8aa8" : (cssVar("--accent") || "#8b5cf6"),
            // phones get slightly stronger shapes so the motion is visible on small screens
            alpha: phoneDark ? 0.3 : (light ? 0.32 : 0.42) * (W < 700 ? 0.8 : 1)
        };
    };

    let pointerX = 0, pointerY = 0, targetPX = 0, targetPY = 0;
    let lastScroll = window.scrollY, spin = 0, running = true, raf = 0;

    window.addEventListener("pointermove", (e) => {
        targetPX = e.clientX / W - 0.5;
        targetPY = e.clientY / H - 0.5;
    }, { passive: true });

    const frame = () => {
        raf = 0;
        if (!running) return;
        const scroll = window.scrollY;
        const delta = scroll - lastScroll;
        lastScroll = scroll;
        spin = spin * 0.92 + Math.min(Math.abs(delta), 80) * 0.0009;   // scroll makes shapes spin faster
        pointerX += (targetPX - pointerX) * 0.05;
        pointerY += (targetPY - pointerY) * 0.05;

        ctx.clearRect(0, 0, W, H);
        const band = H * 1.6;
        const wrap = (v) => ((v % band) + band) % band - H * 0.3;

        // Star-like dust
        ctx.fillStyle = colors.gold;
        dots.forEach(d => {
            const px = d.x * W - pointerX * 30 / d.z;
            const py = wrap(d.y * H - scroll * 0.35 / d.z) - pointerY * 30 / d.z;
            ctx.globalAlpha = colors.alpha * 0.9 / d.z;
            ctx.beginPath(); ctx.arc(px, py, d.r, 0, 6.283); ctx.fill();
        });

        // Wireframe solids
        ctx.lineWidth = 1.2;
        ctx.lineJoin = "round";
        shapes.forEach(s => {
            s.ax += s.sx + spin * 0.6;
            s.ay += s.sy + spin;
            const m = MODELS[s.kind];
            const cx = s.x * W - pointerX * 60 / s.z;
            const cy = wrap(s.y * H - scroll * 0.55 / s.z) - pointerY * 60 / s.z;
            const size = s.size / (s.z * 0.55);
            const cX = Math.cos(s.ax), sX = Math.sin(s.ax), cY = Math.cos(s.ay), sY = Math.sin(s.ay);
            const pts = m.v.map(([x, y, z]) => {
                // rotate around Y, then X, then perspective-project
                const x1 = x * cY + z * sY, z1 = -x * sY + z * cY;
                const y1 = y * cX - z1 * sX, z2 = y * sX + z1 * cX;
                const p = 4 / (4 + z2);
                return [cx + x1 * size * p, cy + y1 * size * p];
            });
            ctx.strokeStyle = s.accent ? colors.accent : colors.gold;
            ctx.globalAlpha = colors.alpha / s.z;
            ctx.beginPath();
            m.e.forEach(([a, b]) => { ctx.moveTo(pts[a][0], pts[a][1]); ctx.lineTo(pts[b][0], pts[b][1]); });
            ctx.stroke();
        });
        ctx.globalAlpha = 1;
        raf = requestAnimationFrame(frame);
    };

    const start = () => { if (!raf && running) raf = requestAnimationFrame(frame); };
    document.addEventListener("visibilitychange", () => {
        running = !document.hidden;
        if (running) { lastScroll = window.scrollY; start(); }
    });
    document.addEventListener("spacfx:themechange", readColors);
    let resizeTimer;
    window.addEventListener("resize", () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(resize, 150); });

    readColors();
    resize();
    start();
    requestAnimationFrame(() => canvas.classList.add("is-ready"));
}

// Cards lean toward the pointer in 3D (mouse/trackpad only, not touch)
function initCardTilt(root) {
    if (REDUCED_MOTION || !(window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches)) return;
    const sel = ".card, .metric-card, .review-card, .mentorship-card-feature, .contact-info-card";
    (root || document).querySelectorAll(sel).forEach(el => {
        if (el.dataset.tilt) return;
        el.dataset.tilt = "1";
        el.classList.add("tilt-3d");
        el.addEventListener("pointermove", (e) => {
            if (el.classList.contains("fade-up") && !el.classList.contains("is-visible")) return;
            const r = el.getBoundingClientRect();
            const px = (e.clientX - r.left) / r.width - 0.5;
            const py = (e.clientY - r.top) / r.height - 0.5;
            const max = r.width > 600 ? 3 : 8;   // big panels tilt less
            el.style.setProperty("--ry", `${(px * max * 2).toFixed(2)}deg`);
            el.style.setProperty("--rx", `${(-py * max * 2).toFixed(2)}deg`);
            el.classList.add("is-tilting");
        });
        el.addEventListener("pointerleave", () => {
            el.classList.remove("is-tilting");
            el.style.removeProperty("--rx");
            el.style.removeProperty("--ry");
        });
    });
}

// Buttons press in, pop back out, and send a ripple from the touch point
function initButtonPop() {
    if (REDUCED_MOTION) return;
    document.addEventListener("pointerdown", (e) => {
        const btn = e.target.closest && e.target.closest(".btn");
        if (!btn || btn.disabled) return;
        const r = btn.getBoundingClientRect();
        const ripple = document.createElement("span");
        ripple.className = "btn-ripple";
        ripple.style.left = `${e.clientX - r.left}px`;
        ripple.style.top = `${e.clientY - r.top}px`;
        btn.appendChild(ripple);
        ripple.addEventListener("animationend", () => ripple.remove());
    });
    document.addEventListener("pointerup", (e) => {
        const btn = e.target.closest && e.target.closest(".btn");
        if (!btn || btn.disabled) return;
        btn.classList.remove("btn-pop");
        void btn.offsetWidth;            // restart the animation
        btn.classList.add("btn-pop");
        btn.addEventListener("animationend", () => btn.classList.remove("btn-pop"), { once: true });
    });
}

// ==========================================
// ADMIN-ONLY LINKS
// Links marked data-admin-only stay hidden for everyone. They appear only when
// the database confirms the signed-in user is on the admin allowlist (is_admin()).
// ==========================================
function initAdminOnlyLinks() {
    const links = document.querySelectorAll("[data-admin-only]");
    if (!links.length) return;
    const systemTheme = () => (window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");
    const applyTheme = (t) => {
        if (document.documentElement.getAttribute("data-theme") === t) return;
        document.documentElement.setAttribute("data-theme", t);
        document.dispatchEvent(new CustomEvent("spacfx:themechange", { detail: t }));
    };
    const show = (on) => {
        links.forEach((a) => { a.hidden = !on; });
        // The theme button is admin-only: remember the admin, and give everyone else their device theme
        try {
            if (on) {
                const first = localStorage.getItem("SPACFX_ADMIN") !== "1";
                localStorage.setItem("SPACFX_ADMIN", "1");
                const saved = localStorage.getItem("SPACFX_THEME");
                if (first && (saved === "light" || saved === "dark")) applyTheme(saved);
            } else {
                localStorage.removeItem("SPACFX_ADMIN");
                applyTheme(systemTheme());
            }
        } catch (e) { if (!on) applyTheme(systemTheme()); }
    };
    const client = window.SPACFX && window.SPACFX.getClient ? window.SPACFX.getClient() : null;
    if (!client) return;
    let seq = 0;
    const check = async () => {
        const mine = ++seq;
        try {
            const { data: { session } } = await client.auth.getSession();
            if (!session) { if (mine === seq) show(false); return; }
            const { data, error } = await client.rpc("is_admin");
            if (mine === seq) show(!error && data === true);
        } catch (e) {
            if (mine === seq) show(false);
        }
    };
    check();
    try { client.auth.onAuthStateChange(() => setTimeout(check, 0)); } catch (e) { /* optional */ }
}

// ==========================================
// PERFORMANCE TRACKER ON / OFF
// The admin decides (Admin Portal → "Performance Tracker on Website", site_settings.show_performance).
// OFF or unknown: everything marked data-perf stays hidden and the performance page sends visitors Home.
// ON: data-perf items appear and data-perf-off items (the neutral wording) are hidden.
// ==========================================
function initPerformanceSwitch() {
    const onPerfPage = document.documentElement.classList.contains("perf-gate");
    const apply = (on) => {
        document.querySelectorAll("[data-perf]").forEach((el) => { el.hidden = !on; });
        document.querySelectorAll("[data-perf-off]").forEach((el) => { el.hidden = on; });
        if (onPerfPage) {
            if (on) document.documentElement.classList.remove("perf-gate");
            else location.replace("index.html");
        }
    };
    const client = window.SPACFX && window.SPACFX.getClient ? window.SPACFX.getClient() : null;
    if (!client) { apply(false); return; }
    client.from("site_settings").select("show_performance").eq("id", 1).maybeSingle()
        .then(({ data, error }) => apply(!error && !!(data && data.show_performance)))
        .catch(() => apply(false));
}

// PHONES ONLY: section headings rise in word by word as they scroll into view.
// Afterwards the heading is restored exactly as written. Computers are unaffected.
function initMobileWordReveal() {
    if (REDUCED_MOTION || !("IntersectionObserver" in window)) return;
    if (!(window.matchMedia && window.matchMedia("(max-width: 768px)").matches)) return;
    const heads = document.querySelectorAll(".hero h1, .section-header h2, #mentorship .mx-title");
    const io = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            const el = entry.target;
            io.unobserve(el);
            requestAnimationFrame(() => el.classList.add("mw-in"));
            const n = Number(el.dataset.words || 0);
            setTimeout(() => {
                el.innerHTML = el.dataset.original;
                el.classList.remove("mw-split", "mw-in");
                el.removeAttribute("aria-label");
            }, 1100 + Math.min(n, 12) * 90);
        });
    }, { threshold: 0.25 });

    heads.forEach((el) => {
        el.dataset.original = el.innerHTML;
        el.setAttribute("aria-label", el.textContent.replace(/\s+/g, " ").trim());
        let i = 0;
        const walk = (node) => {
            Array.from(node.childNodes).forEach((child) => {
                if (child.nodeType === 3) {
                    const frag = document.createDocumentFragment();
                    child.textContent.split(/(\s+)/).forEach((part) => {
                        if (!part) return;
                        if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(" ")); return; }
                        const w = document.createElement("span");
                        w.className = "mw";
                        w.setAttribute("aria-hidden", "true");
                        w.style.setProperty("--wi", String(Math.min(i++, 12)));
                        w.textContent = part;
                        frag.appendChild(w);
                    });
                    child.replaceWith(frag);
                } else if (child.nodeType === 1) {
                    walk(child);
                }
            });
        };
        walk(el);
        el.dataset.words = String(i);
        el.classList.add("mw-split");
        io.observe(el);
    });
}

// ==========================================
// COOKIE CONSENT (text from legal-pack.md)
// - Accept all / Reject all / Settings: same size and visual weight.
// - Nothing optional is ticked in Settings.
// - Optional scripts stay switched off until the visitor accepts them. To add one
//   later, write it as:
//     <script type="text/plain" data-consent="analytics" data-src="https://..."></script>
//   (or data-consent="embeds" for videos / social posts). It loads only after consent.
// - The choice is saved in the essential "cookie_consent" cookie (and localStorage
//   as a backup), so the banner does not reappear on every page.
// ==========================================
const CONSENT_NAME = "cookie_consent";
const CONSENT_VERSION = 1;

function readConsent() {
    try {
        const m = document.cookie.match(/(?:^|;\s*)cookie_consent=([^;]+)/);
        const raw = m ? decodeURIComponent(m[1]) : localStorage.getItem(CONSENT_NAME);
        if (!raw) return null;
        const c = JSON.parse(raw);
        return c && c.v === CONSENT_VERSION ? c : null;
    } catch (e) { return null; }
}

function saveConsent(analytics, embeds) {
    const c = { v: CONSENT_VERSION, analytics: !!analytics, embeds: !!embeds, date: new Date().toISOString().slice(0, 10) };
    const raw = JSON.stringify(c);
    try { document.cookie = `${CONSENT_NAME}=${encodeURIComponent(raw)}; max-age=${60 * 60 * 24 * 180}; path=/; SameSite=Lax`; } catch (e) {}
    try { localStorage.setItem(CONSENT_NAME, raw); } catch (e) {}
    return c;
}

// Load scripts that were waiting for consent
function applyConsent(c) {
    if (!c) return;
    document.querySelectorAll('script[type="text/plain"][data-consent]').forEach((s) => {
        const cat = s.getAttribute("data-consent");
        if (!(cat === "analytics" ? c.analytics : cat === "embeds" ? c.embeds : false)) return;
        if (s.dataset.loaded) return;
        s.dataset.loaded = "1";
        const real = document.createElement("script");
        if (s.dataset.src) real.src = s.dataset.src; else real.textContent = s.textContent;
        if (s.hasAttribute("async")) real.async = true;
        document.head.appendChild(real);
    });
    window.SPACFX_CONSENT = c;
    document.dispatchEvent(new CustomEvent("spacfx:consent", { detail: c }));
}

function initCookieConsent() {
    let banner = null;
    const prevFocus = { el: null };

    const build = () => {
        banner = document.createElement("section");
        banner.className = "cc-banner";
        banner.id = "cookieBanner";
        banner.setAttribute("role", "region");
        banner.setAttribute("aria-label", "Cookie consent");
        banner.innerHTML = `
            <h2 class="cc-title" id="ccTitle" tabindex="-1">Cookies</h2>
            <p class="cc-text" id="ccText">We use essential cookies to run this site. With your permission, we'd also like to use analytics cookies to see how visitors use it. You can change your choice anytime. <a href="cookie-policy.html">Cookie Policy</a></p>
            <div class="cc-settings" id="ccSettings" hidden>
                <fieldset>
                    <legend class="cc-legend">Choose which cookies to allow</legend>
                    <div class="cc-opt cc-opt-fixed">
                        <span class="cc-opt-name">Essential</span>
                        <span class="cc-opt-desc">Keeps the site working and remembers your cookie choice. Always on.</span>
                    </div>
                    <label class="cc-opt">
                        <input type="checkbox" id="ccAnalytics">
                        <span><span class="cc-opt-name">Analytics</span>
                        <span class="cc-opt-desc">Shows us which pages are visited, anonymously.</span></span>
                    </label>
                    <label class="cc-opt">
                        <input type="checkbox" id="ccEmbeds">
                        <span><span class="cc-opt-name">Embedded content</span>
                        <span class="cc-opt-desc">Lets videos or social posts load.</span></span>
                    </label>
                </fieldset>
            </div>
            <div class="cc-actions">
                <button type="button" class="cc-btn" data-cc="accept">Accept all</button>
                <button type="button" class="cc-btn" data-cc="reject">Reject all</button>
                <button type="button" class="cc-btn" data-cc="settings" aria-expanded="false" aria-controls="ccSettings">Settings</button>
            </div>`;
        banner.setAttribute("aria-describedby", "ccText");
        // First in the page order, so keyboard and screen-reader users reach it first
        document.body.insertBefore(banner, document.body.firstChild);

        banner.addEventListener("click", (e) => {
            const b = e.target.closest("[data-cc]");
            if (!b) return;
            const act = b.getAttribute("data-cc");
            if (act === "accept") finish(saveConsent(true, true));
            else if (act === "reject") finish(saveConsent(false, false));
            else if (act === "settings") toggleSettings(b);
            else if (act === "save") finish(saveConsent($cc("#ccAnalytics").checked, $cc("#ccEmbeds").checked));
        });
    };
    const $cc = (sel) => banner.querySelector(sel);

    const toggleSettings = (btn) => {
        const panel = $cc("#ccSettings");
        const open = panel.hidden;
        panel.hidden = !open;
        btn.setAttribute("aria-expanded", String(open));
        // In settings mode the third button saves the chosen options
        if (open) {
            const save = document.createElement("button");
            save.type = "button";
            save.className = "cc-btn";
            save.setAttribute("data-cc", "save");
            save.textContent = "Save choices";
            btn.replaceWith(save);
            $cc("#ccAnalytics").focus();
        }
    };

    const show = (focusIt) => {
        if (!banner) build();
        const c = readConsent();
        // Reflect a saved choice; nothing optional is pre-ticked for new visitors
        $cc("#ccAnalytics").checked = !!(c && c.analytics);
        $cc("#ccEmbeds").checked = !!(c && c.embeds);
        banner.hidden = false;
        document.body.classList.add("cc-open");
        if (focusIt) { prevFocus.el = document.activeElement; $cc("#ccTitle").focus(); }
    };

    const finish = (c) => {
        applyConsent(c);
        if (banner) { banner.remove(); banner = null; }
        document.body.classList.remove("cc-open");
        if (prevFocus.el && document.contains(prevFocus.el)) prevFocus.el.focus();
        prevFocus.el = null;
    };

    // "Cookie settings" links reopen the banner
    document.addEventListener("click", (e) => {
        const t = e.target.closest("[data-cookie-settings]");
        if (!t) return;
        e.preventDefault();
        if (banner) { banner.remove(); banner = null; }
        show(true);
    });

    const saved = readConsent();
    if (saved) applyConsent(saved); else show(false);
}

// ==========================================
// STUDENT NUMBERS: published manually from the Admin Portal.
// The section stays hidden until the admin publishes numbers (site_settings).
// Each number counts up from 0 once, when it scrolls into view.
// ==========================================
// ==========================================
// PHONES ONLY: the long home page reads as separate "chapters".
// Each section is a sheet that rises into
// place, and a small pill shows which part you are in (e.g. "03 / 07 · Mentorship").
// Desktop is never touched (checked once at load).
// ==========================================
function initMobileChapters() {
    if (!(window.matchMedia && window.matchMedia("(max-width: 768px)").matches)) return;
    const NAMES = { home: "Home", about: "About", performance: "Performance", mentorship: "Mentorship",
        stats: "In Numbers", reviews: "Reviews", contact: "Contact" };
    const all = Array.from(document.querySelectorAll("main > section"));
    if (all.length < 3) return; // only long pages
    document.body.classList.add("m-chapters");

    // sheets after the first rise into place when they come into view
    all.forEach((sec, i) => {
        if (i > 0 && !REDUCED_MOTION) sec.classList.add("m-wait");
    });

    // floating chapter pill
    const pill = document.createElement("div");
    pill.className = "m-chapter-pill";
    pill.setAttribute("aria-hidden", "true");
    pill.innerHTML = '<span class="m-cp-num"></span><span class="m-cp-dot"></span><span class="m-cp-name"></span>';
    document.body.appendChild(pill);
    let hideTimer = 0;
    let current = null;
    const showPill = (sec) => {
        const visible = all.filter((s) => !s.hidden);
        const idx = visible.indexOf(sec);
        if (idx < 0) return;
        const pad = (n) => String(n).padStart(2, "0");
        pill.querySelector(".m-cp-num").textContent = pad(idx + 1) + " / " + pad(visible.length);
        pill.querySelector(".m-cp-name").textContent = NAMES[sec.id] || (sec.querySelector("h2") || {}).textContent || "";
        const banner = document.getElementById("cookieBanner");
        pill.classList.toggle("m-cp-raise", !!(banner && !banner.hidden && banner.offsetParent));
        pill.classList.add("is-on");
        clearTimeout(hideTimer);
        hideTimer = setTimeout(() => pill.classList.remove("is-on"), 1800);
    };

    if (!("IntersectionObserver" in window)) {
        all.forEach((s) => s.classList.remove("m-wait"));
        return;
    }
    // sheet rises in when it first comes into view
    const enter = new IntersectionObserver((entries) => {
        entries.forEach((e) => {
            if (!e.isIntersecting) return;
            e.target.classList.add("m-in");
            e.target.classList.remove("m-wait");
            enter.unobserve(e.target);
        });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0 });
    all.forEach((s, i) => { if (i > 0) enter.observe(s); });

    // which section sits in the middle of the screen
    let firstCall = true;
    const middle = new IntersectionObserver((entries) => {
        entries.forEach((e) => {
            if (!e.isIntersecting || e.target === current) return;
            current = e.target;
            if (firstCall || current === all[0]) return; // no pill on page load or on the hero
            showPill(current);
        });
        firstCall = false;
    }, { rootMargin: "-48% 0px -48% 0px", threshold: 0 });
    all.forEach((s) => middle.observe(s));
}

// ==========================================
// DARK THEME: a deep-space star field behind the page (phones: full; PC: calmer).
// Stars sit at different depths and drift slowly toward you (3D), twinkle,
// speed up a little while you scroll, and the odd shooting star crosses.
// The light theme never shows it.
// ==========================================
function initMobileStarfield() {
    // phones: full star field. PC: a calmer version (fewer, smaller, dimmer, slower,
    // with a gentle mouse parallax) layered behind the existing background shapes.
    const phone = !!(window.matchMedia && window.matchMedia("(max-width: 768px)").matches);
    const canvas = document.createElement("canvas");
    canvas.className = "starfield" + (phone ? "" : " starfield-pc");
    canvas.setAttribute("aria-hidden", "true");
    document.body.insertBefore(canvas, document.body.firstChild);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const isDark = () => document.documentElement.getAttribute("data-theme") !== "light";
    const DPR = Math.min(window.devicePixelRatio || 1, 2);
    const COUNT = phone ? 230 : 190;
    const DEPTH = 1000;
    const SIZE = phone ? 1 : 0.8;        // PC stars a little smaller
    const GLOW = phone ? 1 : 0.7;        // and dimmer, so they never compete with the content
    const TINTS = ["255,255,255", "214,226,255", "190,205,255", "255,240,214"]; // white, ice, blue, warm
    let W = 0, H = 0, stars = [], shooting = null, nextShoot = phone ? 0 : 5000;
    let speed = phone ? 0.18 : 0.09, boost = 0, lastY = window.scrollY, raf = 0, running = true;
    let mx = 0, my = 0, tmx = 0, tmy = 0; // smoothed mouse position (PC parallax)
    if (!phone) {
        window.addEventListener("pointermove", (e) => {
            tmx = e.clientX / window.innerWidth - 0.5;
            tmy = e.clientY / window.innerHeight - 0.5;
        }, { passive: true });
    }

    const makeStar = (fresh) => ({
        x: (Math.random() - 0.5) * W * 2.2,
        y: (Math.random() - 0.5) * H * 2.2,
        z: fresh ? DEPTH : Math.random() * DEPTH + 1,
        tint: TINTS[Math.random() < 0.7 ? 0 : 1 + Math.floor(Math.random() * 3)],
        tw: Math.random() * Math.PI * 2,          // twinkle phase
        tws: 0.6 + Math.random() * 1.6,           // twinkle speed
        big: Math.random() < 0.08                 // a few brighter stars with a soft halo
    });
    const resize = () => {
        W = window.innerWidth; H = window.innerHeight;
        canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
        canvas.style.width = W + "px"; canvas.style.height = H + "px";
        ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
        stars = Array.from({ length: COUNT }, () => makeStar(false));
    };

    const draw = (t) => {
        ctx.clearRect(0, 0, W, H);
        const cx = W / 2, cy = H * 0.45;
        const sy = window.scrollY;
        const parallax = (sy * 0.04) % H;          // the whole field drifts up gently as you scroll
        mx += (tmx - mx) * 0.04; my += (tmy - my) * 0.04;
        for (let i = 0; i < stars.length; i++) {
            const s = stars[i];
            if (running) {
                s.z -= speed + boost;
                if (s.z < 1) { stars[i] = makeStar(true); continue; }
            }
            const k = 320 / s.z;
            const near = 1 - s.z / DEPTH;              // 0 far … 1 close
            let px = cx + s.x * k - mx * near * 40;    // near stars shift more with the mouse (depth)
            let py = cy + s.y * k - parallax * (1 - s.z / DEPTH) - my * near * 26;
            py = ((py % H) + H) % H;
            if (px < -10 || px > W + 10) continue;
            const r = Math.max(0.35, near * (s.big ? 2.4 : 1.6) * SIZE);
            const twinkle = 0.65 + 0.35 * Math.sin(t / 1000 * s.tws + s.tw);
            const a = Math.min(1, (0.25 + near * 0.95) * twinkle) * GLOW;
            if (s.big && near > 0.35) {
                const g = ctx.createRadialGradient(px, py, 0, px, py, r * 5);
                g.addColorStop(0, "rgba(" + s.tint + "," + (a * 0.45) + ")");
                g.addColorStop(1, "rgba(" + s.tint + ",0)");
                ctx.fillStyle = g;
                ctx.beginPath(); ctx.arc(px, py, r * 5, 0, Math.PI * 2); ctx.fill();
            }
            ctx.fillStyle = "rgba(" + s.tint + "," + a + ")";
            ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
        }
        // shooting star every ~6–12 s
        if (running && !shooting && t > nextShoot) {
            const fromLeft = Math.random() < 0.5;
            shooting = { x: fromLeft ? Math.random() * W * 0.4 : W * (0.6 + Math.random() * 0.4), y: Math.random() * H * 0.45,
                vx: (fromLeft ? 1 : -1) * (5 + Math.random() * 3), vy: 2.2 + Math.random() * 1.5, life: 0 };
            nextShoot = t + (phone ? 6000 + Math.random() * 6000 : 12000 + Math.random() * 12000);
        }
        if (shooting) {
            const s = shooting;
            s.x += s.vx; s.y += s.vy; s.life++;
            const fade = Math.max(0, 1 - s.life / 55);
            const grd = ctx.createLinearGradient(s.x, s.y, s.x - s.vx * 14, s.y - s.vy * 14);
            grd.addColorStop(0, "rgba(255,255,255," + (0.85 * fade) + ")");
            grd.addColorStop(1, "rgba(180,200,255,0)");
            ctx.strokeStyle = grd; ctx.lineWidth = 1.4; ctx.lineCap = "round";
            ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - s.vx * 14, s.y - s.vy * 14); ctx.stroke();
            if (fade <= 0 || s.x < -60 || s.x > W + 60 || s.y > H + 60) shooting = null;
        }
        boost *= 0.92;
    };

    const loop = (t) => {
        raf = 0;
        if (!isDark() || document.hidden) return;   // nothing to draw in the light theme / hidden tab
        draw(t);
        if (running) raf = requestAnimationFrame(loop);
    };
    const start = () => { if (!raf && isDark()) raf = requestAnimationFrame(loop); };

    window.addEventListener("scroll", () => {
        const y = window.scrollY;
        boost = Math.min(4, boost + Math.abs(y - lastY) * 0.03);
        lastY = y;
    }, { passive: true });
    window.addEventListener("resize", () => { resize(); if (REDUCED_MOTION) draw(0); });
    document.addEventListener("visibilitychange", start);
    new MutationObserver(start).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    resize();
    if (REDUCED_MOTION) { running = false; draw(0); return; } // still stars, no movement
    requestAnimationFrame(() => canvas.classList.add("is-ready"));
    start();
}

// Contact card: mark the trading session(s) open right now (UTC, Mon–Fri)
function initLiveSessions() {
    const items = document.querySelectorAll(".ci-sessions li[data-open]");
    if (!items.length) return;
    const update = () => {
        const now = new Date();
        const day = now.getUTCDay();
        const h = now.getUTCHours() + now.getUTCMinutes() / 60;
        const weekday = day >= 1 && day <= 5;
        items.forEach((li) => {
            const live = weekday && h >= Number(li.dataset.open) && h < Number(li.dataset.close);
            li.classList.toggle("is-live", live);
            if (live) li.setAttribute("aria-label", li.textContent.trim() + " (open now)");
            else li.removeAttribute("aria-label");
        });
    };
    update();
    setInterval(update, 60000);
}

async function initStatCounters() {
    const section = document.getElementById("stats");
    const nums = Array.from(document.querySelectorAll(".stat-num[data-stat]"));
    if (!section || !nums.length) return;

    const client = window.SPACFX && window.SPACFX.getClient ? window.SPACFX.getClient() : null;
    if (!client) return; // stays hidden
    let s = null;
    const read = (cols) => client.from("site_settings").select(cols).eq("id", 1).maybeSingle();
    try {
        const base = "show_stats, stat_students, stat_active, stat_years, stats_updated_at";
        let res = await read(base + ", stat_rating");
        if (res.error) res = await read(base); // rating column not added yet: show the other numbers
        if (res.error) throw res.error;
        s = res.data;
    } catch (e) {
        return; // not set up yet: keep the section hidden
    }
    if (!s || !s.show_stats) return;

    const values = { students: s.stat_students, active: s.stat_active, years: s.stat_years, rating: s.stat_rating };
    let shown = 0;
    nums.forEach((el) => {
        const v = values[el.dataset.stat];
        const card = el.closest(".stat-card");
        if (v === null || v === undefined) { if (card) card.hidden = true; return; }
        el.dataset.target = String(v);
        shown++;
    });
    if (!shown) return;

    const upd = document.getElementById("statsUpdated");
    if (upd && s.stats_updated_at) {
        const d = new Date(s.stats_updated_at + "T00:00:00");
        upd.textContent = " · last updated " + d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    }
    section.hidden = false;

    const show = (el, v) => {
        const dec = Number(el.dataset.decimals) || 0;
        el.textContent = Number(v).toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec }) + (el.dataset.suffix || "");
    };
    const live = nums.filter((el) => !el.closest(".stat-card").hidden);
    if (REDUCED_MOTION || !("IntersectionObserver" in window)) {
        live.forEach((el) => show(el, Number(el.dataset.target) || 0));
        return;
    }
    live.forEach((el) => show(el, 0));
    const run = (el) => {
        const target = Number(el.dataset.target) || 0;
        const dur = 1700;
        const t0 = performance.now();
        const step = (t) => {
            const p = Math.min(1, (t - t0) / dur);
            show(el, target * (1 - Math.pow(1 - p, 3)));
            if (p < 1) requestAnimationFrame(step);
            else { show(el, target); el.classList.add("stat-done"); }
        };
        requestAnimationFrame(step);
    };
    const io = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            io.unobserve(entry.target); // only once
            run(entry.target);
        });
    }, { threshold: 0.5 });
    live.forEach((el) => io.observe(el));
}

// PHONES: move the theme button into the hamburger menu so the top bar only shows
// the logo and the menu button. On larger screens it goes back to its usual place.
function initMobileMenuPlacement() {
    const toggle = document.getElementById("themeToggle");
    const menu = document.getElementById("navLinks");
    const actions = toggle ? toggle.parentElement : null;
    const burger = document.getElementById("mobileMenuBtn");
    if (!toggle || !menu || !actions || !window.matchMedia) return;
    if (!toggle.querySelector(".theme-label")) {
        const label = document.createElement("span");
        label.className = "theme-label";
        label.textContent = "Light / dark theme";
        toggle.appendChild(label);
    }
    const mq = window.matchMedia("(max-width: 768px)");
    const place = () => {
        if (mq.matches) {
            if (toggle.parentElement !== menu) { menu.appendChild(toggle); toggle.classList.add("in-menu"); }
        } else if (toggle.parentElement !== actions) {
            actions.insertBefore(toggle, burger || null);
            toggle.classList.remove("in-menu");
        }
    };
    place();
    if (mq.addEventListener) mq.addEventListener("change", place); else if (mq.addListener) mq.addListener(place);
}

window.addEventListener("DOMContentLoaded", () => {
    initMobileMenuPlacement();
    initStatCounters();
    initLiveSessions();
    initMobileChapters();
    initMobileStarfield();
    initCookieConsent();
    initAdminOnlyLinks();
    initPerformanceSwitch();
    initMobileWordReveal();
    initSiteChrome();
    initScrollAnimations();
    initBackground3D();
    initCardTilt();
    initButtonPop();
    // Reviews and other cards added later also get the tilt
    if ("MutationObserver" in window) {
        let t;
        new MutationObserver(() => { clearTimeout(t); t = setTimeout(() => initCardTilt(), 200); })
            .observe(document.querySelector("main") || document.body, { childList: true, subtree: true });
    }
});
