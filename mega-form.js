/* MegaForm Lennouille : formulaire de demande de projet en 4 étapes (page /mega-form).
   Le balisage est dans mega-form.html, le style dans style.css (main.MegaForm). */
(() => {
  'use strict';

  /* ========== Configuration ========== */
  const CONFIG = {
    // Même endpoint Formspree que la page Contact. Tant qu'il contient « XXXX »,
    // le formulaire ouvre le client e-mail du visiteur avec la demande pré-remplie.
    endpoint: 'https://formspree.io/f/moeqlegb',
    email: 'contact@lennouille.fr',
    replyDelay: '48\u00A0h ouvrées',   // À CONFIRMER : délai de réponse annoncé aux visiteurs
    maxSends: 3,                       // messages maximum…
    windowMs: 15 * 60 * 1000,          // …par tranche de 15 minutes
    minFillMs: 4000,                   // en dessous, on suspecte un robot
    minMessage: 15,
    slowSendMs: 8000,                  // au-delà, on indique que l'envoi se poursuit
    undoMs: 10000,                     // durée de l'option « Annuler » après effacement du brouillon
    storageKeys: { draft: 'lennouille_megaform_draft', sends: 'lennouille_megaform_sends' }
  };

  // Mots bannis (minuscules, sans accents).
  const BANNED_WORDS = ['viagra', 'casino', 'bitcoin', 'crypto-monnaie', 'porno', 'xxx', 'seo gratuit', 'pret rapide'];

  // Mêmes prestations et mêmes tarifs de départ que la page Services (_data/offers.yml).
  const SERVICES = [
    { id: 'vitrine',   label: 'Sites Web & Landing Pages',          desc: 'Un site clair, rapide et fait pour convertir.', from: 1000 },
    { id: 'identite',  label: 'Identité Visuelle & Design System',  desc: 'Logo, couleurs, typographies et composants.', from: 750 },
    { id: 'audit',     label: 'Audit UX & Refonte Complète',        desc: 'Repérer ce qui bloque tes visiteurs et le corriger.', from: 500 },
    { id: 'ecommerce', label: 'E-commerce & Conversion',            desc: 'Une boutique en ligne simple à gérer.', from: 1500 },
    { id: 'produit',   label: 'Product Design & App Métier',        desc: 'Concevoir un outil que tes équipes adoptent.', from: 750 },
    { id: 'autre',     label: 'Autre besoin',                       desc: 'Dis-m’en plus dans la description.', from: 0 }
  ];

  /* ========== Raccourcis ========== */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const form = $('#form');
  if (!form) return;
  const steps = $$('.MfStep');
  const railItems = $$('#steps li');
  const LAST = railItems.length;
  const loadedAt = Date.now();
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const euro = n => new Intl.NumberFormat('fr-FR').format(n).replace(/\s/g, '\u00A0') + '\u00A0€';
  const plural = (n, one, many) => (n > 1 ? many : one);
  const content = $('#mfContent');

  let current = 1;
  let maxReached = 1;

  /* ========== Suivi Google Tag Manager (via dataLayer) ========== */
  // Aucune donnée personnelle n'est envoyée : uniquement des étapes, des identifiants de prestation et des fourchettes.
  // Aucun GTM n'est chargé sur le site : ces événements restent inertes tant qu'un conteneur n'est pas ajouté.
  const STEP_NAMES = { 1: 'identite', 2: 'besoin', 3: 'details', 4: 'envoi' };
  const TIME_NOTES = {
    1: 'Environ 2 minutes',
    2: 'Plus qu’environ 1 minute',
    3: 'Plus que quelques questions',
    4: 'Dernière étape'
  };
  const track = (event, extra = {}) => {
    (window.dataLayer = window.dataLayer || []).push({ event, form_id: 'mega_form_contact', ...extra });
  };
  let started = false, submitted = false, abandonSent = false;
  const reportAbandon = () => {
    if (!started || submitted || abandonSent) return;
    abandonSent = true;
    track('megaform_abandon', { step: current, step_name: STEP_NAMES[current] });
  };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') reportAbandon(); });
  addEventListener('pagehide', reportAbandon);

  /* ========== Cartes prestations ========== */
  const servicesBox = $('#services');
  SERVICES.forEach(s => {
    const label = document.createElement('label');
    label.className = 'MfSvc CursorHover';
    label.innerHTML = '<input type="checkbox" name="services"><span class="Card"><strong></strong><span></span><em></em></span>';
    const input = $('input', label);
    input.value = s.id;
    input.id = 'svc-' + s.id;
    label.htmlFor = input.id;
    $('strong', label).textContent = s.label;
    $('.Card > span', label).textContent = s.desc;
    $('em', label).textContent = s.from ? 'dès ' + euro(s.from) : 'sur devis';
    servicesBox.appendChild(label);
  });

  const selectedServices = () => $$('input[name="services"]:checked', form).map(i => i.value);
  const chosenServices = () => { const sel = selectedServices(); return SERVICES.filter(s => sel.includes(s.id)); };
  const selectedTotal = () => chosenServices().reduce((t, s) => t + s.from, 0);

  function updateConditionals() {
    const sel = selectedServices();
    $$('.MfCond').forEach(box => {
      box.hidden = !box.dataset.for.split(',').some(id => sel.includes(id));
    });
  }

  /* ========== Estimation et budget ========== */
  const BUDGETS = [
    { v: 'Moins de 500 €',   min: 0,    max: 500 },
    { v: '500 à 1 000 €',    min: 500,  max: 1000 },
    { v: '1 000 à 2 500 €',  min: 1000, max: 2500 },
    { v: '2 500 à 5 000 €',  min: 2500, max: 5000 },
    { v: 'Plus de 5 000 €',  min: 5000, max: Infinity }
  ];
  let budgetTouched = false;

  function updateEstimate() {
    const chosen = chosenServices();
    const total = selectedTotal();
    const amount = $('#estimate'), note = $('#estimateNote');
    if (!chosen.length) {
      amount.textContent = 'À définir';
      note.textContent = 'Choisis une prestation pour voir une fourchette de départ.';
    } else if (!total) {
      amount.textContent = 'Sur devis';
      note.textContent = 'Ton besoin est chiffré après notre échange.';
    } else {
      amount.textContent = 'dès ' + euro(total);
      note.textContent = 'Montant indicatif, cumulé sur tes choix. Le devis final dépend de ton projet.';
    }
    const list = $('#breakdown');
    list.replaceChildren();
    const row = (label, price, cls) => {
      const li = document.createElement('li'); if (cls) li.className = cls;
      const a = document.createElement('span'); a.textContent = label;
      const b = document.createElement('strong'); b.textContent = price;
      li.append(a, b); list.appendChild(li);
    };
    chosen.forEach(s => row(s.label, s.from ? 'dès ' + euro(s.from) : 'sur devis'));
    if (chosen.length > 1 && total) row('Total de départ', 'dès ' + euro(total), 'Total');
    $('#breakdownBox').hidden = !chosen.length;
  }

  function updateBudget() {
    const select = $('#budget'), hint = $('#budgetHint');
    const total = selectedTotal();
    const suggested = total ? BUDGETS.find(b => total >= b.min && total < b.max) : null;
    $$('option', select).forEach(o => {
      if (o.dataset.label === undefined) o.dataset.label = o.textContent;
      o.textContent = o.dataset.label + (suggested && o.value === suggested.v ? ' (suggéré)' : '');
    });
    // Tant que le visiteur n'a pas choisi lui-même, le budget suit ses prestations
    if (!budgetTouched) select.value = suggested ? suggested.v : '';
    const chosen = BUDGETS.find(b => b.v === select.value);
    let msg = '', warn = false;
    if (chosen && total && chosen.max <= total) {
      warn = true;
      msg = `Les prestations choisies démarrent à ${euro(total)}, au-dessus de ce budget. Tu peux continuer\u00A0: nous pouvons adapter le périmètre (version allégée, livraison par étapes).`;
    } else if (!budgetTouched && suggested) {
      msg = `Budget présélectionné d’après tes prestations (à partir de ${euro(total)}). Tu peux le modifier.`;
    }
    hint.textContent = msg;
    hint.hidden = !msg;
    hint.classList.toggle('Warn', warn);
    if ($('[data-field="budget"]').classList.contains('Invalid')) check('budget');
  }

  /* ========== Pré-remplissage par URL (?service=audit) ========== */
  const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const ALIASES = {
    vitrine: 'vitrine', site: 'vitrine', landing: 'vitrine',
    identite: 'identite', logo: 'identite', branding: 'identite',
    audit: 'audit', refonte: 'audit',
    ecommerce: 'ecommerce', 'e-commerce': 'ecommerce', boutique: 'ecommerce',
    produit: 'produit', product: 'produit', app: 'produit',
    autre: 'autre'
  };
  function applyUrlParams() {
    const params = new URLSearchParams(location.search);
    const ids = [...new Set(params.getAll('service').flatMap(v => v.split(',')).map(v => ALIASES[norm(v.trim())]).filter(Boolean))];
    if (!ids.length) return [];
    $$('input[name="services"]', form).forEach(i => { i.checked = ids.includes(i.value); });
    return ids;
  }

  /* ========== Validation ========== */
  const hasBanned = v => {
    const t = norm(v);
    return BANNED_WORDS.some(w => new RegExp('(^|[^a-z0-9])' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^a-z0-9]|$)').test(t));
  };
  const BANNED_MSG = 'Un terme de ce texte est bloqué par le filtre anti-spam. Reformule ta phrase.';
  const text = v => (v || '').trim();
  const val = name => { const el = form.elements[name]; return el ? el.value : ''; };

  const rules = {
    firstName: v => text(v).length >= 1 || 'Indique ton prénom.',
    lastName:  v => text(v).length >= 1 || 'Indique ton nom.',
    company:   () => true,
    email:     v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(text(v)) || 'Saisis une adresse e-mail dans le bon format, par exemple prenom@societe.fr.',
    phone: v => {
      const digits = text(v).replace(/[\s.\-()]/g, '');
      if (!digits) return val('contactPref') === 'Par téléphone' ? 'Indique ton numéro pour que je puisse t’appeler.' : true;
      return /^\+?\d{8,15}$/.test(digits) || 'Saisis un numéro de téléphone dans le bon format, par exemple 06 12 34 56 78.';
    },
    services: () => selectedServices().length > 0 || 'Sélectionne au moins une prestation.',
    siteUrl: v => {
      const msg = 'Saisis une adresse de site dans le bon format, par exemple www.exemple.fr.';
      if (!text(v)) return true;
      try { const u = new URL(/^https?:\/\//i.test(text(v)) ? text(v) : 'https://' + text(v)); return u.hostname.includes('.') || msg; }
      catch { return msg; }
    },
    budget:  v => !!v || 'Choisis une fourchette de budget, ou «\u00A0Je ne sais pas encore\u00A0».',
    timing:  v => !!v || 'Choisis tes délais.',
    message: v => {
      const missing = CONFIG.minMessage - text(v).length;
      return missing <= 0 || `Décris ton projet en quelques phrases (encore ${missing} ${plural(missing, 'caractère', 'caractères')} au minimum).`;
    },
    refs:    () => true,
    consent: () => $('#consent').checked || 'Accepte la politique de confidentialité pour envoyer ta demande.'
  };
  const textFields = ['firstName', 'lastName', 'company', 'message', 'refs', 'siteUrl'];
  const stepFields = {
    1: ['firstName', 'lastName', 'company', 'email', 'phone'],
    2: ['services', 'siteUrl'],
    3: ['budget', 'timing', 'message', 'refs'],
    4: ['consent']
  };
  const fieldTarget = name => $(`[data-field="${name}"]`)?.querySelector('input, select, textarea');

  function setError(name, msg) {
    const wrap = $(`[data-field="${name}"]`);
    if (!wrap) return;
    $(`#${name}-err`).textContent = msg || '';
    wrap.classList.toggle('Invalid', !!msg);
    fieldTarget(name)?.setAttribute('aria-invalid', msg ? 'true' : 'false');
  }

  function check(name) {
    const cond = $(`[data-field="${name}"]`)?.closest('.MfCond');
    if (cond && cond.hidden) { setError(name, ''); return true; }
    const value = name === 'consent' || name === 'services' ? '' : val(name);
    let res = rules[name](value);
    if (res === true && textFields.includes(name) && hasBanned(value)) res = BANNED_MSG;
    setError(name, res === true ? '' : res);
    return res === true;
  }

  const hideSummary = () => { $('#errSummary').hidden = true; $('#errList').replaceChildren(); };
  function showSummary(errs) {
    const list = $('#errList');
    list.replaceChildren();
    errs.forEach(({ msg, el }) => {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = '#' + (el?.id || '');
      a.textContent = msg;
      a.addEventListener('click', e => { e.preventDefault(); el?.focus(); });
      li.appendChild(a); list.appendChild(li);
    });
    const box = $('#errSummary');
    box.hidden = false;
    box.focus();
  }

  function validateStep(n) {
    const errs = [];
    stepFields[n].forEach(name => {
      if (!check(name)) errs.push({ name, msg: $(`#${name}-err`).textContent, el: fieldTarget(name) });
    });
    hideSummary();
    if (errs.length > 1) showSummary(errs);
    else if (errs.length === 1) errs[0].el?.focus();
    return !errs.length;
  }

  /* ========== Navigation ========== */
  function show(n, focus = true) {
    current = n;
    maxReached = Math.max(maxReached, n);
    hideSummary();
    steps.forEach(s => { s.hidden = Number(s.dataset.step) !== n; });
    $('#steps').style.setProperty('--pn', (n - 1) / (LAST - 1));
    railItems.forEach(li => {
      const i = Number(li.dataset.step);
      li.classList.toggle('Done', i < n);
      if (i === n) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
      const btn = $('button', li);
      btn.disabled = i > maxReached || i === n;
      $('.Dot', li).textContent = i < n ? '✓' : String(i);
    });
    $('#timeNote span').textContent = TIME_NOTES[n];
    if (n === LAST) buildRecap();
    if (focus) {
      track('megaform_step_view', { step: n, step_name: STEP_NAMES[n] });
      $(`#h-${n}`).focus({ preventScroll: true });
      content.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    }
  }

  $$('[data-next]').forEach(b => b.addEventListener('click', () => {
    if (validateStep(current)) {
      track('megaform_step_complete', { step: current, step_name: STEP_NAMES[current] });
      show(current + 1);
    }
  }));
  $$('[data-prev]').forEach(b => b.addEventListener('click', () => show(current - 1)));
  railItems.forEach(li => $('button', li).addEventListener('click', () => {
    const target = Number(li.dataset.step);
    if (target < current) show(target);
    else if (target <= maxReached) {
      for (let s = current; s < target; s++) if (!validateStep(s)) return;
      show(target);
    }
  }));

  /* ========== Récapitulatif ========== */
  function buildRecap() {
    const sel = chosenServices().map(s => s.label);
    const radio = n => $(`input[name="${n}"]:checked`, form)?.value || '';
    const condVisible = id => !$(`.MfCond[data-for*="${id}"]`).hidden;
    const blocks = [
      { title: 'Toi', step: 1, rows: [
        ['Nom', `${text(val('firstName'))} ${text(val('lastName'))}`],
        ['Société', text(val('company'))],
        ['Adresse e-mail', text(val('email'))],
        ['Téléphone', text(val('phone'))],
        ['Réponse souhaitée', radio('contactPref')]
      ]},
      { title: 'Ton besoin', step: 2, rows: [
        ['Prestations', sel.join('\n')],
        ['Site actuel', condVisible('vitrine') || condVisible('audit') ? text(val('siteUrl')) : ''],
        ['Logo', condVisible('identite') ? radio('logo') : ''],
        ['Solution e-commerce', condVisible('ecommerce') ? val('shop') : ''],
        ['Outil destiné à', condVisible('produit') ? radio('tool') : '']
      ]},
      { title: 'Budget et délais', step: 3, rows: [
        ['Budget', val('budget')],
        ['Délais', val('timing')]
      ]},
      { title: 'Description', step: 3, rows: [
        ['Message', text(val('message'))],
        ['Site qui t’inspire', text(val('refs'))],
        ['Origine', val('source')]
      ]}
    ];
    const box = $('#recap');
    box.replaceChildren();
    blocks.forEach(b => {
      const section = document.createElement('section');
      const head = document.createElement('header');
      const h = document.createElement('h3'); h.textContent = b.title;
      const edit = document.createElement('button');
      edit.type = 'button'; edit.className = 'MfLinkBtn CursorHover'; edit.textContent = 'Modifier';
      edit.setAttribute('aria-label', 'Modifier la section ' + b.title);
      edit.addEventListener('click', () => show(b.step));
      head.append(h, edit);
      const dl = document.createElement('dl');
      b.rows.filter(r => r[1]).forEach(([k, v]) => {
        const dt = document.createElement('dt'); dt.textContent = k;
        const dd = document.createElement('dd'); dd.textContent = v;
        dl.append(dt, dd);
      });
      section.append(head, dl);
      box.appendChild(section);
    });
  }

  /* ========== Brouillon automatique, avec annulation de l'effacement ========== */
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* stockage indisponible */ } },
    del(k) { try { localStorage.removeItem(k); } catch { /* idem */ } }
  };
  const DRAFT_KEY = CONFIG.storageKeys.draft;

  function serialize() {
    const data = {};
    $$('input, select, textarea', form).forEach(el => {
      if (!el.name || el.name === 'website_hp' || el.name === 'consent') return;
      if (el.type === 'checkbox' || el.type === 'radio') { if (el.checked) (data[el.name] ||= []).push(el.value); }
      else data[el.name] = [el.value];
    });
    return data;
  }
  let saveTimer;
  const saveDraft = () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => store.set(DRAFT_KEY, JSON.stringify(serialize())), 400); };

  function applyData(data) {
    let any = false;
    $$('input, select, textarea', form).forEach(el => {
      if (!el.name || !(el.name in data)) return;
      if (el.type === 'checkbox' || el.type === 'radio') el.checked = data[el.name].includes(el.value);
      else el.value = data[el.name][0] || '';
      if (data[el.name][0]) any = true;
    });
    if (val('refs') || val('source')) $('#moreDetails').open = true;
    return any;
  }

  const bar = $('#draftBar'), barText = $('#draftText'), barBtn = $('#draftAction');
  let barMode = 'restored', snapshot = null, undoTimer;
  function showBar(mode) {
    barMode = mode;
    clearTimeout(undoTimer);
    barText.textContent = mode === 'restored' ? 'Brouillon restauré.' : 'Brouillon effacé.';
    barBtn.textContent = mode === 'restored' ? 'Effacer le brouillon' : 'Annuler';
    bar.hidden = false;
    if (mode === 'cleared') undoTimer = setTimeout(() => { bar.hidden = true; snapshot = null; }, CONFIG.undoMs);
  }
  barBtn.addEventListener('click', () => {
    if (barMode === 'restored') {
      snapshot = serialize();
      store.del(DRAFT_KEY);
      form.reset();
      budgetTouched = false;
      maxReached = 1;
      $$('.MfField').forEach(f => f.classList.remove('Invalid'));
      $$('.MfErr').forEach(e => { e.textContent = ''; });
      refresh();
      show(1, false);
      showBar('cleared');
    } else {
      applyData(snapshot || {});
      budgetTouched = !!val('budget');
      store.set(DRAFT_KEY, JSON.stringify(snapshot || {}));
      refresh();
      showBar('restored');
    }
  });

  /* ========== Limite d'envoi (3 messages / 15 min) ========== */
  function recentSends() {
    let list = [];
    try { list = JSON.parse(store.get(CONFIG.storageKeys.sends) || '[]'); } catch { list = []; }
    return list.filter(t => typeof t === 'number' && Date.now() - t < CONFIG.windowMs);
  }
  function rateLimitMessage() {
    const list = recentSends();
    if (list.length < CONFIG.maxSends) return '';
    const wait = Math.max(Math.ceil((Math.min(...list) + CONFIG.windowMs - Date.now()) / 60000), 1);
    return `Limite de ${CONFIG.maxSends} messages par tranche de 15\u00A0minutes atteinte. Réessaie dans ${wait}\u00A0min, ou écris à ${CONFIG.email}.`;
  }

  /* ========== Envoi ========== */
  function payload() {
    const radio = n => $(`input[name="${n}"]:checked`, form)?.value || '';
    const name = `${text(val('firstName'))} ${text(val('lastName'))}`;
    return {
      _subject: `Nouvelle demande de projet : ${name}`,
      _replyto: text(val('email')),
      Nom: name,
      Société: text(val('company')),
      Email: text(val('email')),
      Téléphone: text(val('phone')),
      'Réponse souhaitée': radio('contactPref'),
      Prestations: chosenServices().map(s => s.label).join(', '),
      'Site actuel': text(val('siteUrl')),
      Logo: radio('logo'),
      'Solution e-commerce': val('shop'),
      'Outil destiné à': radio('tool'),
      Budget: val('budget'),
      Délais: val('timing'),
      Référence: text(val('refs')),
      Origine: val('source'),
      Message: text(val('message')),
      'Estimation de départ': $('#estimate').textContent
    };
  }

  function finish(viaMail, silent = false) {
    submitted = true;
    if (!silent) track('megaform_submit', { services: selectedServices().join(','), budget: val('budget'), timing: val('timing'), channel: viaMail ? 'mailto' : 'formspree' });
    const sends = recentSends(); sends.push(Date.now());
    store.set(CONFIG.storageKeys.sends, JSON.stringify(sends));
    store.del(DRAFT_KEY);
    const byPhone = $('input[name="contactPref"]:checked', form)?.value === 'Par téléphone';
    if (viaMail) {
      $('#doneTitle').textContent = 'Ton e-mail est prêt';
      $('#doneText').textContent = 'Envoie-le depuis ta messagerie pour finaliser ta demande.';
    } else {
      $('#doneTitle').textContent = 'Demande envoyée';
      $('#doneText').textContent = byPhone
        ? `Je t’appelle sous ${CONFIG.replyDelay}.`
        : `Tu reçois ma réponse par e-mail sous ${CONFIG.replyDelay}.`;
    }
    form.hidden = true;
    $('#timeNote').hidden = true;
    $('.MfNotice').hidden = true;
    bar.hidden = true;
    $$('#steps li').forEach(li => { li.classList.add('Done'); $('.Dot', li).textContent = '✓'; $('button', li).disabled = true; });
    $('#steps').style.setProperty('--pn', 1);
    $('#done').hidden = false;
    $('#doneTitle').focus({ preventScroll: true });
    content.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
  }

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const formErr = $('#formErr');
    formErr.textContent = '';

    for (let n = 1; n <= LAST; n++) {
      if (!validateStep(n)) { show(n, false); validateStep(n); return; }
    }
    const limit = rateLimitMessage();
    if (limit) { formErr.textContent = limit; return; }

    // Anti-spam silencieux : champ piège rempli ou formulaire rempli trop vite
    if (form.elements.website_hp.value || Date.now() - loadedAt < CONFIG.minFillMs) { finish(false, true); return; }

    const btn = $('#send');
    btn.disabled = true;
    btn.textContent = 'Envoi de ta demande…';
    form.setAttribute('aria-busy', 'true');
    const slowTimer = setTimeout(() => { btn.textContent = 'Envoi toujours en cours…'; }, CONFIG.slowSendMs);
    const data = payload();

    try {
      if (CONFIG.endpoint.includes('XXXX')) {
        const body = Object.entries(data).filter(([k, v]) => v && !k.startsWith('_')).map(([k, v]) => `${k}\u00A0: ${v}`).join('\n');
        location.href = `mailto:${CONFIG.email}?subject=${encodeURIComponent(data._subject)}&body=${encodeURIComponent(body)}`;
        finish(true);
        return;
      }
      const res = await fetch(CONFIG.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify(data)
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      finish(false);
    } catch {
      track('megaform_submit_error', { step: current });
      formErr.textContent = `Nous n’avons pas pu envoyer ta demande. Vérifie ta connexion, puis réessaie. Si le problème continue, écris à ${CONFIG.email}.`;
      btn.disabled = false;
      btn.textContent = 'Envoyer ma demande';
    } finally {
      clearTimeout(slowTimer);
      form.removeAttribute('aria-busy');
    }
  });

  /* ========== Événements de saisie ========== */
  function refresh() {
    updateConditionals();
    updateEstimate();
    updateBudget();
    const n = val('message').length;
    $('#message-count').textContent = `${new Intl.NumberFormat('fr-FR').format(n).replace(/\s/g, '\u00A0')} ${plural(n, 'caractère', 'caractères')} sur 2\u00A0000`;
  }

  form.addEventListener('input', e => {
    const name = e.target.name;
    if (!started) { started = true; track('megaform_start'); }
    if (name === 'budget') budgetTouched = true;
    refresh();
    saveDraft();
    // efface l'erreur dès que la saisie devient valide
    if (name && rules[name] && $(`[data-field="${name}"]`)?.classList.contains('Invalid')) check(name);
    if (name === 'services') setError('services', selectedServices().length ? '' : 'Sélectionne au moins une prestation.');
    if (name === 'contactPref') check('phone');
  });
  form.addEventListener('focusout', e => {
    const name = e.target.name;
    // pas d'erreur prématurée : on ne vérifie un champ que s'il contient déjà une saisie
    if (name && rules[name] && name !== 'consent' && name !== 'services' && e.target.value) check(name);
  });

  /* ========== Initialisation ========== */
  $$('[data-reply]').forEach(el => { el.textContent = CONFIG.replyDelay; });
  const saved = store.get(DRAFT_KEY);
  if (saved) {
    try { if (applyData(JSON.parse(saved))) showBar('restored'); } catch { /* brouillon illisible : ignoré */ }
  }
  budgetTouched = !!val('budget');
  const prefilled = applyUrlParams();
  if (prefilled.length) {
    const names = SERVICES.filter(s => prefilled.includes(s.id)).map(s => s.label);
    const note = $('#prefillNote');
    note.textContent = `${names.length > 1 ? 'Prestations présélectionnées' : 'Prestation présélectionnée'}\u00A0: ${names.join(', ')} (modifiable à l’étape 2).`;
    note.hidden = false;
  }
  refresh();
  show(1, false);
  track('megaform_step_view', { step: 1, step_name: STEP_NAMES[1], prefilled_services: prefilled.join(',') });
  $('#rdvLink').addEventListener('click', () => track('megaform_rdv_click'));
})();
