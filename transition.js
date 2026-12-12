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

  // Nouveau logo (assets/logo.svg) : emblème centré quand l'écran est couvert.
  // Les coordonnées sont celles du logo (viewBox 500×500, centré sur 250,250).
  var LOGO_SIZE = "clamp(150px, 24vw, 300px)";
  var MARK_SMALL = "M319.671 167.337C306.584 208.215 337.081 250 380.002 250L428.5 99.9998H341.229L319.671 167.337Z";
  var MARK_MAIN = "M182.409 325L255.812 100H169.014C169.014 100 144.368 174.464 144.1 175.268C120.525 245.982 182.409 325 182.409 325ZM182.409 325C182.409 325 234.917 400 291.71 400H347.434L371.545 325H182.409ZM182.409 325H95.6106L71.5 400H158.298L182.409 325Z";
  var RING_R = 205;
  var RING_LEN = 2 * Math.PI * RING_R;
  var PARTICLES = 18;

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

  var overlay, paths = [], lengths = [], hlPaths = [], busy = false, raf = 0;
  var emblem = null;            // références SVG de l'emblème animé
  var presence = 0;             // 0 = absent … 1 = pleinement affiché
  var leaving = false;          // vrai pendant le balayage de sortie
  var loopRaf = 0;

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

    // Reflets : trait clair plus fin, légèrement décalé et qui suit avec un temps de retard
    PATHS.forEach(function (d) {
      var h = document.createElementNS(NS, "path");
      h.setAttribute("d", d);
      h.setAttribute("stroke", "#ffffff");
      h.setAttribute("stroke-opacity", "0.14");
      h.setAttribute("stroke-linecap", "round");
      h.setAttribute("transform", "translate(70 45)");
      svg.appendChild(h);
      hlPaths.push(h);
    });

    wrap.appendChild(svg);
    overlay.appendChild(wrap);

    buildEmblem();

    document.body.appendChild(overlay);

    paths.forEach(function (p) { lengths.push(p.getTotalLength()); });
    reset();
  }

  // ── Emblème : halo, anneau + loader, particules, logo et éclat ──
  function svgEl(name, attrs, parent) {
    var n = document.createElementNS(NS, name);
    for (var k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }

  function buildEmblem() {
    var box = document.createElement("div");
    box.style.cssText =
      "position:absolute;top:50%;left:50%;width:" + LOGO_SIZE + ";aspect-ratio:1/1;" +
      "transform:translate(-50%,-50%);opacity:0;pointer-events:none;user-select:none";

    // Halo lumineux derrière le logo
    var glow = document.createElement("div");
    glow.style.cssText =
      "position:absolute;inset:-45%;border-radius:50%;opacity:0;will-change:transform,opacity;" +
      "background:radial-gradient(circle,rgba(142,192,243,.55) 0%,rgba(79,160,238,.22) 38%,rgba(79,160,238,0) 68%)";
    box.appendChild(glow);

    var svg = svgEl("svg", { viewBox: "0 0 500 500", fill: "none" });
    svg.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;overflow:visible";
    box.appendChild(svg);

    // Dégradés (mêmes couleurs que le logo) + zone de découpe pour l'éclat
    var defs = svgEl("defs", {}, svg);
    var gMain = svgEl("linearGradient", { id: "tl-main", gradientUnits: "userSpaceOnUse", x1: 71.5, y1: 100, x2: 371.5, y2: 400 }, defs);
    svgEl("stop", { "stop-color": "#ffffff" }, gMain);
    svgEl("stop", { offset: "1", "stop-color": "#CFE3FB" }, gMain);
    var gSmall = svgEl("linearGradient", { id: "tl-small", gradientUnits: "userSpaceOnUse", x1: 316.6, y1: 100, x2: 316.6, y2: 250 }, defs);
    svgEl("stop", { "stop-color": "#ffffff", "stop-opacity": "0.95" }, gSmall);
    svgEl("stop", { offset: "1", "stop-color": "#8EC0F3", "stop-opacity": "0.75" }, gSmall);
    var gShine = svgEl("linearGradient", { id: "tl-shine", x1: 0, y1: 0, x2: 1, y2: 0 }, defs);
    svgEl("stop", { "stop-color": "#7ab8f5", "stop-opacity": "0" }, gShine);
    svgEl("stop", { offset: "0.5", "stop-color": "#4FA0EE", "stop-opacity": "0.85" }, gShine);
    svgEl("stop", { offset: "1", "stop-color": "#7ab8f5", "stop-opacity": "0" }, gShine);
    var clip = svgEl("clipPath", { id: "tl-clip" }, defs);
    svgEl("path", { d: MARK_MAIN }, clip);
    svgEl("path", { d: MARK_SMALL }, clip);

    // Anneau : tracé qui se dessine, anneau pointillé, deux arcs « loader », satellites
    var ringG = svgEl("g", {}, svg);
    var ringBase = svgEl("circle", {
      cx: 250, cy: 250, r: RING_R, stroke: "#ffffff", "stroke-opacity": "0.28", "stroke-width": 2,
      "stroke-linecap": "round", transform: "rotate(-90 250 250)"
    }, ringG);
    ringBase.style.strokeDasharray = String(RING_LEN);
    var ringDots = svgEl("circle", {
      cx: 250, cy: 250, r: 176, stroke: "#ffffff", "stroke-opacity": "0.22", "stroke-width": 2.5,
      "stroke-linecap": "round", "stroke-dasharray": "0.1 14"
    }, ringG);
    var arcA = svgEl("circle", {
      cx: 250, cy: 250, r: RING_R, stroke: "#ffffff", "stroke-width": 4, "stroke-linecap": "round"
    }, ringG);
    arcA.style.strokeDasharray = "150 " + RING_LEN;
    var arcB = svgEl("circle", {
      cx: 250, cy: 250, r: RING_R, stroke: "#8EC0F3", "stroke-width": 3, "stroke-linecap": "round"
    }, ringG);
    arcB.style.strokeDasharray = "55 " + RING_LEN;
    var orbit = svgEl("g", {}, ringG);
    var sats = [];
    [0, 120, 240].forEach(function (deg, i) {
      var rad = deg * Math.PI / 180;
      sats.push(svgEl("circle", {
        cx: 250 + RING_R * Math.cos(rad), cy: 250 + RING_R * Math.sin(rad),
        r: i === 0 ? 7 : 4.5, fill: i === 0 ? "#ffffff" : "#8EC0F3"
      }, orbit));
    });

    // Particules : petites bulles et losanges qui scintillent autour du logo
    var partG = svgEl("g", {}, svg);
    var parts = [];
    for (var i = 0; i < PARTICLES; i++) {
      var diamond = i % 3 === 2;
      var size = 1.8 + ((i * 37) % 30) / 10;
      var node = diamond
        ? svgEl("rect", { x: -size * 1.4, y: -size * 1.4, width: size * 2.8, height: size * 2.8, fill: "#ffffff" }, partG)
        : svgEl("circle", { r: size, fill: i % 2 ? "#ffffff" : "#8EC0F3" }, partG);
      parts.push({
        node: node, diamond: diamond,
        a: i * 2.39996,                       // angle d'or → répartition régulière
        r: 150 + ((i * 53) % 110),            // distance au centre (unités du logo)
        w: (i % 2 ? 1 : -1) * (0.00004 + (i % 5) * 0.000012), // vitesse orbitale
        ph: i * 1.7, sp: 0.0014 + (i % 4) * 0.0004            // phase / vitesse du scintillement
      });
    }

    // Logo : deux pièces, la petite arrive avec un temps de retard
    var markG = svgEl("g", {}, svg);
    svgEl("path", { d: MARK_MAIN, fill: "url(#tl-main)" }, markG);
    var smallG = svgEl("g", {}, markG);
    svgEl("path", { d: MARK_SMALL, fill: "url(#tl-small)" }, smallG);
    // Éclat qui balaie le logo
    var shineG = svgEl("g", { "clip-path": "url(#tl-clip)" }, markG);
    var shine = svgEl("rect", { x: 0, y: 40, width: 90, height: 380, fill: "url(#tl-shine)" }, shineG);

    overlay.appendChild(box);
    emblem = {
      box: box, glow: glow, ringBase: ringBase, ringDots: ringDots, arcA: arcA, arcB: arcB,
      orbit: orbit, sats: sats, parts: parts, markG: markG, smallG: smallG, shine: shine
    };
  }

  function clamp01(v) { return Math.max(0, Math.min(1, v)); }
  function easeOutBack(t) { var c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); }
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }

  // Dessine un instant de l'emblème (appelé à chaque image tant qu'il est visible)
  function drawEmblem(t) {
    if (!emblem) return;
    var p = clamp01(presence);
    var e = emblem;

    e.box.style.opacity = String(clamp01(p * 1.3));

    // Halo qui respire
    var pulse = Math.sin(t / 420);
    e.glow.style.opacity = String(p * (0.8 + 0.2 * pulse));
    e.glow.style.transform = "scale(" + (0.85 + 0.15 * p + 0.05 * pulse) + ")";

    // Anneau qui se dessine, puis arcs qui tournent (aspect « chargement »)
    e.ringBase.style.strokeDashoffset = String(RING_LEN * (1 - clamp01(p * 1.15)));
    e.ringDots.setAttribute("transform", "rotate(" + (-(t * 0.012) % 360) + " 250 250)");
    e.ringDots.setAttribute("stroke-opacity", String(0.22 * p));
    var arcOp = clamp01((p - 0.45) / 0.55);
    e.arcA.setAttribute("stroke-opacity", String(arcOp * 0.95));
    e.arcA.setAttribute("transform", "rotate(" + ((t * 0.26) % 360) + " 250 250)");
    e.arcB.setAttribute("stroke-opacity", String(arcOp * 0.9));
    e.arcB.setAttribute("transform", "rotate(" + (180 - (t * 0.16) % 360) + " 250 250)");
    e.orbit.setAttribute("transform", "rotate(" + ((t * 0.035) % 360) + " 250 250)");
    e.sats.forEach(function (s) { s.setAttribute("fill-opacity", String(clamp01((p - 0.3) / 0.7))); });

    // Particules : orbite lente + scintillement
    e.parts.forEach(function (q) {
      var ang = q.a + t * q.w;
      var rr = q.r + Math.sin(t * 0.0009 + q.ph) * 8;
      var x = 250 + rr * Math.cos(ang);
      var y = 250 + rr * Math.sin(ang) - 6 * Math.sin(t * 0.0011 + q.ph);
      var tw = 0.25 + 0.75 * Math.abs(Math.sin(t * q.sp + q.ph));
      var tr = "translate(" + x.toFixed(1) + " " + y.toFixed(1) + ")" +
               (q.diamond ? " rotate(" + (45 + t * 0.05) + ")" : "");
      q.node.setAttribute("transform", tr);
      q.node.setAttribute("fill-opacity", String((p * tw * 0.9).toFixed(3)));
    });

    // Logo : apparition avec rebond, respiration, légère flottaison
    var pop = easeOutBack(clamp01(p));
    var breathe = 1 + 0.018 * Math.sin(t / 330);
    var outBoost = leaving ? 1 + 0.25 * (1 - p) : 1;
    var s = (0.76 + 0.24 * pop) * breathe * outBoost;
    var bob = Math.sin(t / 700) * 3;
    e.markG.setAttribute("transform",
      "translate(250 " + (250 + bob).toFixed(2) + ") scale(" + s.toFixed(4) + ") translate(-250 -250)");

    // La petite pièce arrive depuis le coin haut-droit, puis se balance un peu
    var q2 = easeOutCubic(clamp01((p - 0.2) / 0.8));
    var wig = Math.sin(t / 430) * 1.6 * q2;
    e.smallG.setAttribute("transform",
      "translate(" + ((1 - q2) * 46).toFixed(2) + " " + ((1 - q2) * -64).toFixed(2) + ") " +
      "rotate(" + (((1 - q2) * 18) + wig).toFixed(2) + " 375 175)");
    e.smallG.setAttribute("opacity", String(q2));

    // Éclat : un passage toutes les 2,6 s
    var cyc = (t % 2600) / 2600;
    e.shine.setAttribute("transform",
      "translate(" + (-140 + cyc * 700).toFixed(1) + " 0) skewX(-18)");
    e.shine.setAttribute("opacity", String(Math.pow(p, 4)));
  }

  function loopTick(now) {
    drawEmblem(now);
    if (presence > 0.001) loopRaf = requestAnimationFrame(loopTick);
    else loopRaf = 0;
  }

  function setLogo(o) {
    presence = clamp01(o);
    if (!loopRaf) loopRaf = requestAnimationFrame(loopTick);
  }

  function reset() {
    paths.forEach(function (p, i) {
      p.style.strokeDasharray = String(lengths[i]);
      p.style.strokeDashoffset = String(lengths[i]);
      p.setAttribute("stroke-width", String(SW_MIN));
    });
    hlPaths.forEach(function (h, i) {
      h.style.strokeDasharray = String(lengths[i]);
      h.style.strokeDashoffset = String(lengths[i]);
      h.setAttribute("stroke-width", "60");
    });
    leaving = false;
    setLogo(0);
  }

  function cover() {
    paths.forEach(function (p) {
      p.style.strokeDashoffset = "0";
      p.setAttribute("stroke-width", String(SW_MAX));
    });
    hlPaths.forEach(function (h) {
      h.style.strokeDashoffset = "0";
      h.setAttribute("stroke-width", "150");
    });
    setLogo(1);
  }

  function ease(t) { return t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t); }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  function sweep(dir) {
    var duration = dir === "in" ? IN_MS : OUT_MS;
    leaving = dir === "out";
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
        // Reflets : même trajet que les traits, avec un léger retard
        var eh = ease(Math.max(0, Math.min((t - (dir === "in" ? 0.15 : 0.1)) / (dir === "in" ? 0.85 : 0.9), 1)));
        hlPaths.forEach(function (h, i) {
          var len = lengths[i];
          if (dir === "in") {
            h.style.strokeDashoffset = String(len * (1 - eh));
            h.setAttribute("stroke-width", String(60 + 90 * eh));
          } else {
            h.style.strokeDashoffset = String(-len * eh);
            h.setAttribute("stroke-width", String(150 - 90 * eh));
          }
        });
        // Logo : apparaît sur la seconde moitié du balayage d'entrée,
        // disparaît sur le début du balayage de sortie
        if (dir === "in") setLogo((e - 0.4) / 0.6);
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
