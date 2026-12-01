/*
  transition.js — transition "coups de pinceau" entre pages (site statique multi-pages).

  À charger dans le <head>, SANS defer :
    <script src="/transition.js"></script>

  Principe (une page = un vrai chargement HTML) :
    page A : clic sur un lien interne → les traits recouvrent l'écran → navigation
    page B : au chargement, l'écran est déjà couvert → les traits se retirent

  Budget de durée (hors temps réseau) : 600 ms (couvrir) + ≤ 600 ms (attente
  d'arrivée) + 700 ms (révéler) = 1,9 s maximum.
*/
(function () {
  "use strict";

  var IN_MS = 600;            // couvrir l'écran
  var OUT_MS = 700;           // révéler la page
  var ARRIVAL_MIN_MS = 200;   // pause minimale écran couvert à l'arrivée
  var ARRIVAL_MAX_MS = 600;   // attente maximale du chargement de la page
  var SW_MIN = 200;
  var SW_MAX = 700;

  var LOGO_SRC = "/assets/face.svg"; // visage affiché au centre quand l'écran est couvert
  var LOGO_SIZE = "clamp(80px, 14vw, 160px)";

  // Dégradé identique à celui du logo (Logo.svg), recalé sur le viewBox 2453×2535
  var GRADIENT_ID = "trace-grad";
  var GRADIENT = { x1: -294, y1: 913, x2: 2747, y2: 1622 };
  var GRADIENT_STOPS = [
    { offset: "0", color: "#002599" },
    { offset: "0.55", color: "#0A4AB5" },
    { offset: "1", color: "#207EDE" }
  ];
  var BG_FALLBACK = "#0A4AB5"; // masque la page à l'arrivée avant que l'overlay existe

  var FLAG = "trace-transition";
  var FLAG_TTL_MS = 8000;
  var NS = "http://www.w3.org/2000/svg";

  var PATHS = [
    "M227.549 1818.76C227.549 1818.76 406.016 2207.75 569.049 2130.26C843.431 1999.85 -264.104 1002.3 227.549 876.262C552.918 792.849 773.647 2456.11 1342.05 2130.26C1885.43 1818.76 14.9644 455.772 760.548 137.262C1342.05 -111.152 1663.5 2266.35 2209.55 1972.76C2755.6 1679.18 1536.63 384.467 1826.55 137.262C2013.5 -22.1463 2209.55 381.262 2209.55 381.262",
    "M1661.28 2255.51C1661.28 2255.51 2311.09 1960.37 2111.78 1817.01C1944.47 1696.67 718.456 2870.17 499.781 2255.51C308.969 1719.17 2457.51 1613.83 2111.78 963.512C1766.05 313.198 427.949 2195.17 132.281 1455.51C-155.219 736.292 2014.78 891.514 1708.78 252.012C1437.81 -314.29 369.471 909.169 132.281 566.512C18.1772 401.672 244.781 193.012 244.781 193.012"
  ];

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  // ── Drapeau de navigation (avec expiration) ──
  function readFlag() {
    try {
      var t = parseInt(sessionStorage.getItem(FLAG), 10);
      return !isNaN(t) && Date.now() - t < FLAG_TTL_MS;
    } catch (e) { return false; }
  }
  function setFlag(v) {
    try { v ? sessionStorage.setItem(FLAG, String(Date.now())) : sessionStorage.removeItem(FLAG); } catch (e) {}
  }

  var arriving = readFlag();
  setFlag(false);

  var hideStyle = null;
  if (arriving) {
    hideStyle = document.createElement("style");
    hideStyle.textContent = "html{background:" + BG_FALLBACK + "!important}body{visibility:hidden!important}";
    document.head.appendChild(hideStyle);
  }

  var overlay, logo, paths = [], lengths = [], busy = false, raf = 0;

  // ── Normalisation des URLs : /contact, /contact/, /contact.html, /contact/index.html ──
  function normPath(p) {
    p = p.replace(/\/index\.html$/i, "/").replace(/\.html$/i, "");
    if (p.length > 1) p = p.replace(/\/+$/, "");
    return p || "/";
  }
  function samePage(url) {
    return normPath(url.pathname) === normPath(location.pathname) && url.search === location.search;
  }

  // ── Overlay ──
  function buildOverlay() {
    overlay = document.createElement("div");
    overlay.setAttribute("aria-hidden", "true");
    overlay.style.cssText =
      "position:fixed;inset:0;z-index:2147483000;pointer-events:none;overflow:hidden";

    var wrap = document.createElement("div");
    wrap.style.cssText =
      "position:absolute;top:50%;left:50%;width:100%;height:100%;transform:translate(-50%,-50%) scale(1.5)";

    var svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 2453 2535");
    svg.setAttribute("fill", "none");
    svg.setAttribute("preserveAspectRatio", "none");
    svg.style.cssText = "width:100%;height:100%;display:block";

    var defs = document.createElementNS(NS, "defs");
    var grad = document.createElementNS(NS, "linearGradient");
    grad.setAttribute("id", GRADIENT_ID);
    grad.setAttribute("gradientUnits", "userSpaceOnUse");
    grad.setAttribute("x1", GRADIENT.x1);
    grad.setAttribute("y1", GRADIENT.y1);
    grad.setAttribute("x2", GRADIENT.x2);
    grad.setAttribute("y2", GRADIENT.y2);
    GRADIENT_STOPS.forEach(function (s) {
      var stop = document.createElementNS(NS, "stop");
      stop.setAttribute("offset", s.offset);
      stop.setAttribute("stop-color", s.color);
      grad.appendChild(stop);
    });
    defs.appendChild(grad);
    svg.appendChild(defs);

    PATHS.forEach(function (d) {
      var p = document.createElementNS(NS, "path");
      p.setAttribute("d", d);
      p.setAttribute("stroke", "url(#" + GRADIENT_ID + ")");
      p.setAttribute("stroke-linecap", "round");
      svg.appendChild(p);
      paths.push(p);
    });

    wrap.appendChild(svg);
    overlay.appendChild(wrap);

    // Logo centré, au-dessus des traits
    logo = document.createElement("img");
    logo.src = LOGO_SRC;
    logo.alt = "";
    logo.decoding = "async";
    logo.style.cssText =
      "position:absolute;top:50%;left:50%;width:" + LOGO_SIZE + ";height:auto;" +
      "transform:translate(-50%,-50%);opacity:0;pointer-events:none;user-select:none";
    overlay.appendChild(logo);

    document.body.appendChild(overlay);

    paths.forEach(function (p) { lengths.push(p.getTotalLength()); });
    reset();
  }

  function setLogo(o) { if (logo) logo.style.opacity = String(Math.max(0, Math.min(1, o))); }

  function reset() {
    paths.forEach(function (p, i) {
      p.style.strokeDasharray = String(lengths[i]);
      p.style.strokeDashoffset = String(lengths[i]);
      p.setAttribute("stroke-width", String(SW_MIN));
    });
    setLogo(0);
  }

  function cover() {
    paths.forEach(function (p) {
      p.style.strokeDashoffset = "0";
      p.setAttribute("stroke-width", String(SW_MAX));
    });
    setLogo(1);
  }

  function ease(t) { return t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t); }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  function sweep(dir) {
    var duration = dir === "in" ? IN_MS : OUT_MS;
    return new Promise(function (res) {
      var t0 = performance.now();
      function tick(now) {
        var t = Math.min((now - t0) / duration, 1);
        var e = ease(t);
        paths.forEach(function (p, i) {
          var len = lengths[i];
          if (dir === "in") {
            p.style.strokeDashoffset = String(len * (1 - e));
            p.setAttribute("stroke-width", String(SW_MIN + (SW_MAX - SW_MIN) * e));
          } else {
            p.style.strokeDashoffset = String(-len * e);
            p.setAttribute("stroke-width", String(SW_MAX - (SW_MAX - SW_MIN) * e));
          }
        });
        // Logo : apparaît sur la seconde moitié du balayage d'entrée,
        // disparaît sur le début du balayage de sortie
        if (dir === "in") setLogo((e - 0.5) / 0.5);
        else setLogo(1 - e / 0.4);

        if (t < 1) raf = requestAnimationFrame(tick);
        else { if (dir === "out") reset(); res(); }
      }
      raf = requestAnimationFrame(tick);
    });
  }

  // ── Verrouillage des interactions pendant la transition ──
  function lock() {
    busy = true;
    if (overlay) { overlay.style.pointerEvents = "all"; overlay.style.cursor = "progress"; }
  }
  function unlock() {
    busy = false;
    if (overlay) { overlay.style.pointerEvents = "none"; overlay.style.cursor = ""; }
  }
  function stop(e) { e.preventDefault(); e.stopPropagation(); }

  function onKeydown(e) {
    if (!busy) return;
    // On laisse passer Tab, F5, raccourcis navigateur… on bloque l'activation des éléments
    if (e.key === "Enter" || e.key === " " || e.key === "Spacebar") stop(e);
  }
  function onSubmit(e) { if (busy) stop(e); }

  function onClick(e) {
    if (busy) { stop(e); return; } // bloque liens ET boutons

    var a = e.target && e.target.closest ? e.target.closest("a[href]") : null;
    if (!a) return;
    if (e.defaultPrevented || e.button !== 0) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (a.target && a.target !== "_self") return;
    if (a.hasAttribute("download")) return;

    var href = a.getAttribute("href");
    if (!href || /^(mailto:|tel:|javascript:)/i.test(href)) return;
    var url = new URL(a.href, location.href);
    if (url.origin !== location.origin) return;
    if (samePage(url)) return; // même page (variantes d'URL comprises) ou simple ancre

    e.preventDefault();
    lock();

    sweep("in").then(function () {
      setFlag(true);
      location.href = url.href;
      // Filet de sécurité : si la navigation n'a pas eu lieu, on libère l'écran
      setTimeout(function () {
        if (document.hidden) return;
        setFlag(false);
        sweep("out").then(unlock);
      }, 6000);
    });
  }

  function init() {
    buildOverlay();
    document.addEventListener("click", onClick, true);
    document.addEventListener("keydown", onKeydown, true);
    document.addEventListener("submit", onSubmit, true);

    if (arriving) {
      lock();
      cover();
      if (hideStyle) hideStyle.remove(); // l'overlay couvre déjà tout

      var t0 = performance.now();
      var loaded = document.readyState === "complete"
        ? Promise.resolve()
        : new Promise(function (r) { window.addEventListener("load", r, { once: true }); });

      Promise.race([loaded, wait(ARRIVAL_MAX_MS)])
        .then(function () {
          var elapsed = performance.now() - t0;
          return wait(Math.max(0, ARRIVAL_MIN_MS - elapsed));
        })
        .then(function () { return sweep("out"); })
        .then(unlock);
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();

  // Retour arrière via le cache navigateur (bfcache) : on remet tout à zéro
  window.addEventListener("pageshow", function (e) {
    if (e.persisted) {
      cancelAnimationFrame(raf);
      setFlag(false);
      if (paths.length) reset();
      unlock();
    }
  });
})();
