const Guard = (() => {
    // ------------------------------------------------------------------
    // Lexique par catégorie
    // ------------------------------------------------------------------
    const LEXICON = Object.freeze({
        insult: Object.freeze([
            "abruti", "batard", "bitch", "chienne", "connard", "connasse", "couille", "crevard",
            "ducon", "encule", "enculer", "enfoire", "fdp", "garce", "ntm", "nique", "niquer",
            "petasse", "putain", "pute", "salaud", "salope", "tocard", "trouduc",
        ]),
        mild: Object.freeze(["bordel", "bouffon", "foutre", "gueule", "merde"]),
        sexual: Object.freeze(["porn"]),
        suggestive: Object.freeze(["escort", "nude", "sexy"]),
        drugs: Object.freeze(["cocaine", "darknet", "fentanyl", "mdma"]),
        medical: Object.freeze(["heroin", "heroine", "steroid", "steroide", "tramadol", "valium", "xanax"]),
        spam: Object.freeze(["binance", "cialis", "forex", "kamagra", "levitra", "viagra"]),
        junk: Object.freeze(["blabla"]),
    });

    // Liste à plat, conservée pour compatibilité avec l'ancienne API
    const BANNED_WORDS = Object.freeze(Object.values(LEXICON).flat());

    // ------------------------------------------------------------------
    // Politique par type de champ
    // block = refuser, flag = accepter mais signaler, allow = ignorer
    // ------------------------------------------------------------------
    const POLICIES = Object.freeze({
        name: {
            insult: "block", mild: "block", sexual: "block", suggestive: "block", drugs: "block",
            medical: "block", spam: "block", junk: "block", gibberish: "block", pattern: "block",
        },
        subject: {
            insult: "block", mild: "flag", sexual: "block", suggestive: "flag", drugs: "block",
            medical: "flag", spam: "block", junk: "block", gibberish: "block", pattern: "block",
        },
        message: {
            insult: "flag", mild: "allow", sexual: "block", suggestive: "allow", drugs: "flag",
            medical: "allow", spam: "block", junk: "allow", gibberish: "allow", pattern: "block",
        },
    });
    const DEFAULT_KIND = "subject";

    // Motifs de code : regex dédiées, sans contrainte de frontière de mot
    const BANNED_PATTERNS = Object.freeze([
        /javascript\s*:/, /vbscript\s*:/, /data\s*:\s*text\/html/, /<\s*script/, /<\s*iframe/,
        /\bon(?:error|load)\s*=/, /\beval\s*\(/, /union\s+select/, /drop\s+table/,
        /document\s*\.\s*cookie/, /\[(?:url|link)\s*=/,
    ]);

    // ------------------------------------------------------------------
    // Normalisation
    // ------------------------------------------------------------------
    function normalizeText(str) {
        return String(str ?? "")
            .normalize("NFKD")
            .replace(/[\u0300-\u036f\u200B-\u200D\u2060\u00AD\uFEFF]/g, "")
            .replace(/œ/g, "oe")
            .replace(/æ/g, "ae")
            .toLowerCase();
    }

    // "p0rn" -> "porn", "puuute" -> "pute" (appliqué aussi au lexique)
    const LEET = {0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t"};
    const toSkeleton = (t) => t.replace(/[013457]/g, (c) => LEET[c]).replace(/(.)\1+/g, "$1");

    const WORD_CATEGORY = new Map();
    for (const [category, words] of Object.entries(LEXICON)) {
        for (const w of words) WORD_CATEGORY.set(toSkeleton(normalizeText(w)), category);
    }

    // Gère aussi le pluriel : "putes", "connards", "steroides"
    function lookup(token) {
        const sk = toSkeleton(token);
        for (const candidate of [sk, sk.replace(/s$/, ""), sk.replace(/es$/, "")]) {
            const category = WORD_CATEGORY.get(candidate);
            if (category) return category;
        }
        return null;
    }

    // ------------------------------------------------------------------
    // Détection générique du charabia
    // ------------------------------------------------------------------
    const KEYBOARD_ROWS = ["azertyuiop", "qsdfghjklm", "wxcvbn", "qwertyuiop", "asdfghjkl", "zxcvbnm"]
        .flatMap((r) => [r, [...r].reverse().join("")]);

    function isGibberish(token) {
        if (token.length < 4) return false;
        if (/^(\p{L})\1+$/u.test(token)) return true; // aaaa, zzzzz...
        // Début de rangée (azer, qsdf, asdf, poiu...) ou 5+ touches consécutives
        return KEYBOARD_ROWS.some(
            (row) => row.startsWith(token) || (token.length >= 5 && row.includes(token))
        );
    }

    // ------------------------------------------------------------------
    // Analyse
    // ------------------------------------------------------------------
    function scan(fields) {
        const findings = [];
        for (const entry of fields ?? []) {
            const text = normalizeText(entry?.value).trim();
            if (!text) continue;

            const policy = POLICIES[entry.kind] ?? POLICIES[DEFAULT_KIND];
            const add = (category, word) => {
                const action = policy[category];
                if (action && action !== "allow") findings.push({...entry, category, word, action});
            };

            const pattern = BANNED_PATTERNS.find((p) => p.test(text));
            if (pattern) add("pattern", pattern.source);

            for (const token of text.split(/[^\p{L}\p{N}]+/u)) {
                if (!token) continue;
                const category = lookup(token);
                if (category) add(category, token);
                else if (isGibberish(token)) add("gibberish", token);
            }
        }
        return findings;
    }

    // Compatible avec l'ancien usage : première correspondance bloquante, ou null
    function findBannedWord(fields) {
        return scan(fields).find((f) => f.action === "block") ?? null;
    }

    // ------------------------------------------------------------------
    // Toasts
    // ------------------------------------------------------------------
    const TOAST_ICONS = {
        success: '<path d="M5.5 12.5l4.5 4.5L18.5 7.5"/>',
        error: '<path d="M10.3 4.2L2.7 17.4A2 2 0 0 0 4.4 20.4h15.2a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0z"/><path d="M12 9.6v4.2"/><path d="M12 17.1v.1"/>',
        warning: '<path d="M12 5.5v8"/><path d="M12 18.2v.3"/>',
        info: '<path d="M9.3 9.4a2.8 2.8 0 1 1 4.4 2.3c-1 .7-1.7 1.2-1.7 2.4"/><path d="M12 18.2v.3"/>',
    };
    const TOAST_TITLES = {error: "Erreur", success: "Succès", warning: "Attention", info: "Information"};
    const TOAST_MAX = 3;

    function getToastContainer() {
        let container = document.getElementById("ToastContainer");
        if (!container && document.body) {
            container = document.createElement("div");
            container.id = "ToastContainer";
            document.body.appendChild(container);
        }
        return container;
    }

    // Signatures acceptées :
    //   showToast(message, title?, options?)
    //   showToast(message, options)   avec options = {type, title, duration, link, closeLabel}
    function showToast(message, titleOrOptions, maybeOptions) {
        let title, options;
        if (titleOrOptions && typeof titleOrOptions === "object") {
            options = titleOrOptions;
            title = options.title;
        } else {
            options = maybeOptions || {};
            title = titleOrOptions ?? options.title;
        }

        const container = getToastContainer();
        if (!container) return null;

        const type = TOAST_ICONS[options.type] ? options.type : "error";
        title = title ?? TOAST_TITLES[type];
        const duration = options.duration || (type === "success" ? 6000 : 8000);
        const key = `${type}|${title}|${message}`;

        const duplicate = [...container.children].find(
            (t) => t.dataset.key === key && !t.classList.contains("ToastOut")
        );
        if (duplicate) return duplicate;
        while (container.children.length >= TOAST_MAX) container.firstElementChild.remove();

        const toast = document.createElement("div");
        toast.className = `Toast Toast${type[0].toUpperCase()}${type.slice(1)}`;
        toast.dataset.key = key;
        toast.setAttribute("role", type === "error" || type === "warning" ? "alert" : "status");
        toast.style.setProperty("--ToastDuration", `${duration}ms`);
        toast.innerHTML = `
            <div class="ToastBlobs" aria-hidden="true"><span></span><span></span><span></span></div>
            <div class="ToastBadge" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${TOAST_ICONS[type]}</svg>
            </div>
            <div class="ToastBody">
                <p class="ToastTitle"></p>
                <p class="ToastMessage"></p>
            </div>
            <button type="button" class="ToastClose">&times;</button>
            <div class="ToastProgress" aria-hidden="true"></div>
        `;

        toast.querySelector(".ToastTitle").textContent = title;
        toast.querySelector(".ToastClose").setAttribute("aria-label", options.closeLabel || "Fermer la notification");
        const messageEl = toast.querySelector(".ToastMessage");
        messageEl.textContent = message;

        // Lien : uniquement http(s), pour écarter javascript: et consorts
        if (options.link) {
            try {
                const url = new URL(options.link.href, location.href);
                if (url.protocol === "http:" || url.protocol === "https:") {
                    const a = document.createElement("a");
                    a.className = "ToastLink";
                    a.href = url.href;
                    a.textContent = options.link.text;
                    messageEl.append(" ", a);
                }
            } catch {}
        }

        container.appendChild(toast);

        let removed = false;
        const remove = () => {
            if (removed) return;
            removed = true;
            toast.classList.add("ToastOut");
            // animationend remonte depuis les enfants : ne réagir qu'au toast lui-même
            toast.addEventListener("animationend", (e) => {
                if (e.target === toast) toast.remove();
            });
            setTimeout(() => toast.remove(), 600);
        };

        toast.querySelector(".ToastClose").addEventListener("click", remove);

        const bar = toast.querySelector(".ToastProgress");
        if (getComputedStyle(bar).animationName === "none") {
            setTimeout(remove, duration);
        } else {
            bar.addEventListener("animationend", remove, {once: true});
        }
        return toast;
    }

    // ------------------------------------------------------------------
    // Rate limiter
    // ------------------------------------------------------------------
    function createRateLimiter(key, max, windowMs) {
        let memory = []; // repli si localStorage est indisponible

        function read() {
            let list = null;
            try {
                list = JSON.parse(localStorage.getItem(key));
            } catch {}
            if (!Array.isArray(list)) list = memory;
            const now = Date.now();
            // Ignore les valeurs invalides et les timestamps dans le futur
            return list.filter((t) => Number.isFinite(t) && t <= now && now - t < windowMs);
        }

        function write(list) {
            memory = list;
            try {
                localStorage.setItem(key, JSON.stringify(list));
            } catch {}
        }

        function check() {
            const recent = read();
            if (recent.length < max) return {limited: false, retryAfterMs: 0};
            const oldest = Math.min(...recent);
            return {limited: true, retryAfterMs: Math.max(0, windowMs - (Date.now() - oldest))};
        }

        return {
            check,

            // Ancienne API : null si autorisé, sinon minutes d'attente restantes
            isLimited() {
                const {limited, retryAfterMs} = check();
                return limited ? Math.max(1, Math.ceil(retryAfterMs / 60000)) : null;
            },

            record() {
                write([...read(), Date.now()]);
            },
        };
    }

    return {
        BANNED_WORDS,
        LEXICON,
        POLICIES,
        normalizeText,
        scan,
        findBannedWord,
        showToast,
        createRateLimiter,
    };
})();
