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

    // Nombre maximal de caractères analysés par champ (évite de figer l'onglet)
    const MAX_SCAN_LENGTH = 5000;

    // Motifs de code : regex dédiées, sans contrainte de frontière de mot
    const BANNED_PATTERNS = Object.freeze([
        /javascript\s*:/, /vbscript\s*:/, /data\s*:\s*text\/html/, /<\s*script/, /<\s*iframe/,
        /\bon(?:error|load)\s*=/, /\beval\s*\(/, /union\s+select/, /drop\s+table/,
        /document\s*\.\s*cookie/, /\[(?:url|link)\s*=/,
    ]);

    // ------------------------------------------------------------------
    // Normalisation
    // ------------------------------------------------------------------

    // Lettres non décomposées par NFKD + homoglyphes cyrilliques et grecs courants
    const CHAR_MAP = {
        "ß": "ss", "ø": "o", "ł": "l", "đ": "d", "ı": "i", "œ": "oe", "æ": "ae",
        // cyrillique
        "а": "a", "в": "b", "е": "e", "к": "k", "м": "m", "н": "h", "о": "o", "п": "n",
        "р": "p", "с": "c", "т": "t", "у": "y", "х": "x", "і": "i", "ј": "j", "ѕ": "s",
        "ԁ": "d", "ӏ": "l",
        // grec
        "α": "a", "β": "b", "ε": "e", "η": "n", "ι": "i", "κ": "k", "ν": "v", "ο": "o",
        "ρ": "p", "ς": "s", "τ": "t", "υ": "u", "χ": "x", "ω": "w",
    };
    const CHAR_MAP_REGEX = new RegExp(`[${Object.keys(CHAR_MAP).join("")}]`, "g");

    function normalizeText(str) {
        return String(str ?? "")
            .toLowerCase()
            .normalize("NFKD")
            .replace(/[\p{Mn}\p{Cf}]/gu, "") // marques combinantes + caractères de format invisibles
            .replace(CHAR_MAP_REGEX, (c) => CHAR_MAP[c]);
    }

    // Chiffres : "p0rn" -> "porn" ; lettres répétées : "puuute" -> "pute"
    // (appliqué aussi au lexique pour rester cohérent)
    const LEET = {0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t"};
    const toSkeleton = (t) => t.replace(/[013457]/g, (c) => LEET[c]).replace(/(.)\1+/g, "$1");

    // Symboles de substitution : "b@tard", "$alope", "n!que"
    const SYMBOL_MAP = {"@": "a", "$": "s", "!": "i", "|": "l", "€": "e"};
    const SYMBOL_REGEX = /[@$!|€]/g;
    const TOKEN_SPLIT = /[^\p{L}\p{N}]+/u;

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
            const raw = String(entry?.value ?? "").slice(0, MAX_SCAN_LENGTH);
            const text = normalizeText(raw).trim();
            if (!text) continue;

            const policy = POLICIES[entry.kind] ?? POLICIES[DEFAULT_KIND];
            const add = (category, word) => {
                const action = policy[category];
                if (action && action !== "allow") findings.push({...entry, category, word, action});
            };

            const pattern = BANNED_PATTERNS.find((p) => p.test(text));
            if (pattern) add("pattern", pattern.source);

            const seen = new Set();

            // 1. Texte tel quel : lexique + charabia ("pute!" reste détecté)
            for (const token of text.split(TOKEN_SPLIT)) {
                if (!token || seen.has(token)) continue;
                seen.add(token);
                const category = lookup(token);
                if (category) add(category, token);
                else if (isGibberish(token)) add("gibberish", token);
            }

            // 2. Symboles remplacés par des lettres : lexique uniquement
            //    (le charabia serait faussé : "@@@@" deviendrait "aaaa")
            const substituted = text.replace(SYMBOL_REGEX, (c) => SYMBOL_MAP[c]);
            if (substituted !== text) {
                for (const token of substituted.split(TOKEN_SPLIT)) {
                    if (!token || seen.has(token)) continue;
                    seen.add(token);
                    const category = lookup(token);
                    if (category) add(category, token);
                }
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
        if (typeof key !== "string" || !key) {
            throw new TypeError("createRateLimiter: `key` doit être une chaîne non vide");
        }
        if (!Number.isInteger(max) || max < 1) {
            throw new RangeError("createRateLimiter: `max` doit être un entier >= 1");
        }
        if (!Number.isFinite(windowMs) || windowMs <= 0) {
            throw new RangeError("createRateLimiter: `windowMs` doit être un nombre > 0 (en ms)");
        }

        let memory = []; // repli si localStorage est indisponible ou vidé

        function write(list) {
            memory = list.slice(-max); // jamais plus de `max` entrées conservées
            try {
                localStorage.setItem(key, JSON.stringify(memory));
            } catch {}
        }

        function read() {
            const now = Date.now();
            let stored = null;
            try {
                stored = JSON.parse(localStorage.getItem(key));
            } catch {}
            const source = Array.isArray(stored) ? stored : memory;

            // Valeurs invalides écartées ; timestamps futurs ramenés à "maintenant"
            // (écartés, ils permettraient de contourner la limite en changeant l'horloge)
            let dirty = false;
            const list = [];
            for (const t of source) {
                if (!Number.isFinite(t)) {
                    dirty = true;
                } else if (t > now) {
                    dirty = true;
                    list.push(now);
                } else {
                    list.push(t);
                }
            }
            list.sort((a, b) => a - b);

            const recent = list.filter((t) => now - t < windowMs);
            if (dirty) write(recent); // on ne réécrit le stockage que s'il a fallu corriger quelque chose
            return recent;
        }

        function statusFrom(recent) {
            if (recent.length < max) return {limited: false, retryAfterMs: 0};
            const oldest = recent[0];
            return {limited: true, retryAfterMs: Math.max(0, windowMs - (Date.now() - oldest))};
        }

        // Vérifie et enregistre en une seule opération synchrone (protège du double clic)
        function tryConsume() {
            const recent = read();
            const status = statusFrom(recent);
            if (!status.limited) write([...recent, Date.now()]);
            return status;
        }

        return {
            check() {
                return statusFrom(read());
            },

            tryConsume,

            // Idem, mais sérialisé entre onglets via Web Locks quand le navigateur le permet
            async tryConsumeAcrossTabs() {
                if (typeof navigator !== "undefined" && navigator.locks?.request) {
                    return navigator.locks.request(`rate-limiter:${key}`, () => tryConsume());
                }
                return tryConsume();
            },

            // Ancienne API : null si autorisé, sinon minutes d'attente restantes
            isLimited() {
                const {limited, retryAfterMs} = statusFrom(read());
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
