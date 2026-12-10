/* Blog : recherche + filtres par catégorie + tri + pagination.
   Tout est déjà rendu par Jekyll (_includes/posts-grid.html) ; ce script masque, trie et surligne.
   Vue par défaut (aucune recherche, tri « récents », filtre compatible) : l'article le plus récent
   est affiché en grande carte « À la une ». Sinon, il redevient une ligne comme les autres. */
(function () {
    var feed = document.getElementById("BlogGrid");
    var pagination = document.getElementById("Pagination");
    if (!feed) return;

    var perPage = Number(feed.dataset.perPage) || 8;
    var list = feed.querySelector(".BlogList");
    var rows = [].slice.call(feed.querySelectorAll(".BlogRow"));
    var feature = feed.querySelector(".BlogFeature");
    var filters = [].slice.call(feed.querySelectorAll(".BlogFilter"));
    var search = feed.querySelector("[data-blog-search]");
    var clear = feed.querySelector("[data-blog-clear]");
    var sortBox = feed.querySelector("[data-blog-sort]");
    var count = feed.querySelector("[data-blog-count]");
    var empty = feed.querySelector(".BlogEmpty");
    var emptyMsg = feed.querySelector("[data-blog-empty]");
    if (!rows.length) return;

    var state = {filter: "all", query: "", sort: "new", page: 1};

    // texte sans accents ni majuscules, pour chercher « theorie » et trouver « Théorie »
    function norm(s) {return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();}
    function esc(s) {return s.replace(/[&<>"]/g, function (c) {return {"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c];});}

    rows.forEach(function (row, i) {
        row._order = i;
        row._title = row.querySelector("h3");
        row._excerpt = row.querySelector(".RowMain p");
        row._titleText = row._title.textContent;
        row._excerptText = row._excerpt.textContent;
        row._cat = row.querySelector(".RowCat").textContent;
        row._hay = norm(row._titleText + " " + row._excerptText + " " + row._cat);
    });

    function terms() {return norm(state.query).split(/\s+/).filter(Boolean);}
    function matchesQuery(row, t) {return t.every(function (w) {return row._hay.indexOf(w) !== -1;});}
    function matchesFilter(row) {return state.filter === "all" || row.dataset.category === state.filter;}

    // surligne les mots cherchés sans casser les accents d'origine
    function highlight(text, t) {
        if (!t.length) return esc(text);
        var n = norm(text);
        var marks = new Array(text.length).fill(false);
        t.forEach(function (w) {
            var from = 0, at;
            while ((at = n.indexOf(w, from)) !== -1) {
                for (var k = at; k < at + w.length; k++) marks[k] = true;
                from = at + w.length;
            }
        });
        var out = "", open = false;
        for (var i = 0; i < text.length; i++) {
            if (marks[i] && !open) {out += "<mark>"; open = true;}
            if (!marks[i] && open) {out += "</mark>"; open = false;}
            out += esc(text[i]);
        }
        return out + (open ? "</mark>" : "");
    }

    function sorted(arr) {
        return arr.slice().sort(function (a, b) {
            if (state.sort === "old") return b._order - a._order;
            if (state.sort === "az") return a._titleText.localeCompare(b._titleText, "fr");
            return a._order - b._order;
        });
    }

    function buildPagination(total) {
        if (!pagination) return;
        pagination.hidden = total <= 1;
        var p = state.page;
        var html = '<button type="button" class="Arrow CursorHover" data-page="' + (p - 1) + '" aria-label="Page précédente"' + (p === 1 ? " disabled" : "") + '><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>';
        for (var i = 1; i <= total; i++) {
            html += '<button type="button" class="CursorHover' + (i === p ? " active" : "") + '" data-page="' + i + '" aria-current="' + (i === p ? "page" : "false") + '">' + i + "</button>";
        }
        html += '<button type="button" class="Arrow CursorHover" data-page="' + (p + 1) + '" aria-label="Page suivante"' + (p === total ? " disabled" : "") + '><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>';
        pagination.innerHTML = html;
    }

    function render(scroll) {
        var t = terms();
        var bySearch = rows.filter(function (r) {return matchesQuery(r, t);});
        var matched = sorted(bySearch.filter(matchesFilter));

        // carte « À la une » seulement dans la vue par défaut
        var featuredRow = rows.filter(function (r) {return r.classList.contains("IsFeatured");})[0];
        var showFeature = !!(feature && featuredRow && !t.length && state.sort === "new" && matched.indexOf(featuredRow) !== -1);
        feed.classList.toggle("Flat", !showFeature);
        var listed = showFeature ? matched.filter(function (r) {return r !== featuredRow;}) : matched;

        var total = Math.max(1, Math.ceil(listed.length / perPage));
        state.page = Math.min(Math.max(1, state.page), total);
        if (feature) feature.hidden = !(showFeature && state.page === 1);

        // ordre + visibilité + surlignage
        sorted(rows).forEach(function (r) {list.appendChild(r);});
        rows.forEach(function (r) {r.hidden = true; r.classList.remove("In");});
        listed.forEach(function (r, i) {
            var visible = Math.floor(i / perPage) + 1 === state.page;
            r.hidden = !visible;
            r._title.innerHTML = highlight(r._titleText, t);
            r._excerpt.innerHTML = highlight(r._excerptText, t);
            if (visible) {
                r.style.setProperty("--i", i % perPage);
                void r.offsetWidth;
                r.classList.add("In");
            }
        });

        // compteurs : la recherche met à jour le nombre d'articles de chaque catégorie
        filters.forEach(function (b) {
            var on = b.dataset.filter === state.filter;
            b.classList.toggle("Active", on);
            b.setAttribute("aria-pressed", String(on));
            var qty = b.querySelector(".Qty");
            var n = b.dataset.filter === "all" ? bySearch.length : bySearch.filter(function (r) {return r.dataset.category === b.dataset.filter;}).length;
            if (qty) qty.textContent = n;
            b.classList.toggle("Empty", n === 0 && !on);
        });

        var n = matched.length;
        if (count) {
            count.textContent = n;
            count.parentNode.lastChild.textContent = n > 1 ? " articles" : " article";
        }
        if (empty) empty.hidden = n > 0;
        if (emptyMsg) emptyMsg.textContent = state.query ? "Aucun article ne correspond à « " + state.query.trim() + " »." : "Aucun article dans cette catégorie pour l'instant.";
        if (clear) clear.hidden = !state.query;

        buildPagination(total);
        if (scroll) feed.scrollIntoView({behavior: "smooth", block: "start"});
    }

    feed.addEventListener("click", function (e) {
        var b = e.target.closest("[data-filter]");
        if (b) {state.filter = b.dataset.filter; state.page = 1; render(false); return;}
        if (e.target.closest("[data-blog-reset]")) {
            state = {filter: "all", query: "", sort: "new", page: 1};
            if (search) search.value = "";
            setSort("new", false);
            render(false);
        }
    });

    var timer;
    if (search) {
        search.addEventListener("input", function () {
            clearTimeout(timer);
            timer = setTimeout(function () {state.query = search.value; state.page = 1; render(false);}, 120);
        });
        search.addEventListener("keydown", function (e) {
            if (e.key === "Escape" && search.value) {e.preventDefault(); search.value = ""; state.query = ""; render(false);}
        });
    }
    if (clear) clear.addEventListener("click", function () {search.value = ""; state.query = ""; state.page = 1; render(false); search.focus();});

    // ----- Menu de tri sur mesure (listbox accessible) -----
    var sortBtn = sortBox && sortBox.querySelector(".SortBtn");
    var sortMenu = sortBox && sortBox.querySelector(".SortMenu");
    var sortValue = sortBox && sortBox.querySelector("[data-sort-value]");
    var options = sortMenu ? [].slice.call(sortMenu.querySelectorAll("[role=option]")) : [];
    var activeIdx = 0;

    function setSort(v, rerender) {
        options.forEach(function (o) {
            var on = o.dataset.value === v;
            o.setAttribute("aria-selected", String(on));
            if (on && sortValue) sortValue.textContent = o.textContent;
        });
        state.sort = v;
        if (rerender) {state.page = 1; render(false);}
    }
    function focusOpt(i) {
        activeIdx = (i + options.length) % options.length;
        options.forEach(function (o, k) {o.classList.toggle("Focus", k === activeIdx);});
        sortMenu.setAttribute("aria-activedescendant", options[activeIdx].id);
    }
    function openMenu() {
        sortMenu.hidden = false;
        sortBtn.setAttribute("aria-expanded", "true");
        sortBox.classList.add("Open");
        focusOpt(Math.max(0, options.findIndex(function (o) {return o.getAttribute("aria-selected") === "true";})));
        sortMenu.focus();
    }
    function closeMenu(refocus) {
        sortMenu.hidden = true;
        sortBtn.setAttribute("aria-expanded", "false");
        sortBox.classList.remove("Open");
        if (refocus) sortBtn.focus();
    }
    if (sortBtn && sortMenu) {
        options.forEach(function (o, i) {o.id = "BlogSortOpt" + i;});
        sortBtn.addEventListener("click", function () {sortMenu.hidden ? openMenu() : closeMenu(true);});
        sortBtn.addEventListener("keydown", function (e) {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {e.preventDefault(); openMenu();}
        });
        sortMenu.addEventListener("click", function (e) {
            var o = e.target.closest("[role=option]");
            if (!o) return;
            setSort(o.dataset.value, true);
            closeMenu(true);
        });
        sortMenu.addEventListener("mousemove", function (e) {
            var o = e.target.closest("[role=option]");
            if (o) focusOpt(options.indexOf(o));
        });
        sortMenu.addEventListener("keydown", function (e) {
            if (e.key === "ArrowDown") {e.preventDefault(); focusOpt(activeIdx + 1);}
            else if (e.key === "ArrowUp") {e.preventDefault(); focusOpt(activeIdx - 1);}
            else if (e.key === "Home") {e.preventDefault(); focusOpt(0);}
            else if (e.key === "End") {e.preventDefault(); focusOpt(options.length - 1);}
            else if (e.key === "Enter" || e.key === " ") {e.preventDefault(); setSort(options[activeIdx].dataset.value, true); closeMenu(true);}
            else if (e.key === "Escape") {e.preventDefault(); closeMenu(true);}
            else if (e.key === "Tab") {closeMenu(false);}
        });
        document.addEventListener("click", function (e) {if (!sortMenu.hidden && !sortBox.contains(e.target)) closeMenu(false);});
    }

    // raccourci « / » pour aller dans la recherche
    document.addEventListener("keydown", function (e) {
        if (e.key !== "/" || !search) return;
        var tag = (document.activeElement && document.activeElement.tagName) || "";
        if (/INPUT|TEXTAREA|SELECT/.test(tag) || document.activeElement.isContentEditable) return;
        e.preventDefault();
        search.focus();
    });

    if (pagination) pagination.addEventListener("click", function (e) {
        var btn = e.target.closest("button[data-page]");
        if (!btn || btn.disabled) return;
        state.page = Number(btn.dataset.page);
        render(true);
    });

    render(false);
})();
