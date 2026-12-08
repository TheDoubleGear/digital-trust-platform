/* V02 – attivazione in cinque passi: Servizi → Accesso → Dati → Contratto → Pagamento.
   Il carrello contiene funnel (gruppi di capability con lo sconto funnel) e capability singole: S.funnels e S.qty.
   Accesso e pagamento passano dai sistemi di Postel, esterni e simulati (V-06 e V-07): la bozza del percorso
   (carrello, codici, dati, stato dei passi, riferimento della richiesta) resta in sessionStorage di questa scheda,
   così sopravvive all'uscita verso quelle pagine. Nessuna password viene mai conservata.
   Codici di configurazione e codici sconto dimostrativi sono salvati in localStorage di questo browser. */
(function () {
  var D = window.DTP, e = D.esc, $ = function (id) { return document.getElementById(id); };
  var FIELDS = ['ragione', 'piva', 'sdi', 'sede', 'pec', 'nome', 'cognome', 'cf', 'tel', 'email'];
  /* Modalità assistita (O2-09): riconosciuta dalla sessione demo del commerciale. Il commerciale interviene
     solo nella configurazione: servizi, quantità e sconto entro soglia, poi genera il codice di configurazione
     e il codice sconto. Accesso, dati, contratto firmato, invio e pagamento restano al legale rappresentante. */
  var AUTH = window.DTPAuth;
  var ASSIST = !!(AUTH && typeof AUTH.getRole === 'function' && AUTH.getRole() === 'com');
  var COMMERCIALE = 'Marco Rinaldi';
  var CLIENTE = '';
  try { CLIENTE = (new URLSearchParams(window.location.search).get('cliente') || '').trim().slice(0, 120); } catch (x) {}
  var MAX = 10 * 1024 * 1024;
  var CODE_KEY = 'dtp-demo-config-codes';
  var CODE_RE = /^DTP-[A-Z0-9]{4}-[A-Z0-9]{4}$/;
  var COUPON_KEY = 'dtp-demo-discount-codes';
  var COUPON_RE = /^SC-[A-Z0-9]{4}-[A-Z0-9]{4}$/;
  var DRAFT_KEY = 'dtp-demo-v02-bozza';
  var ACCOUNT_KEY = 'dtp-demo-account';
  var ACCESS_PAGE = 'vetrina-V06-accesso-postel.html';
  var PAY_PAGE = 'vetrina-V07-pagamento-postel.html';
  var IVA = 22;
  var INVOICE = 'FT-0001';
  var STEPS = 5;
  var HEAD = { 1: 't1', 2: 'ta', 3: 't2', 4: 't3', 5: 'tp' };
  /* Dati fittizi di esempio per completare i campi mancanti con «Compila con dati di esempio». */
  var DEMO = {
    ragione: 'Azienda Demo S.r.l.', piva: '12345678901', sdi: '0000000',
    sede: 'Via Esempio 10, 00100 Roma', pec: 'azienda@pec.example',
    nome: 'Mario', cognome: 'Rossi', cf: 'RSSMRA80A01H501U',
    tel: '+39 347 812 4590', email: 'mario.rossi@example.com'
  };
  function fresh() {
    return {
      step: 1, qty: {}, funnels: [], pendingRemove: null, configured: false, autoAdded: [], code: null, codeErr: '', restored: '',
      coupon: null, couponErr: '', couponCode: null, scontoLost: 0,
      data: null, dirty: false, registro: '', prefillFor: '', prefilled: [], verifPre: null,
      contract: null, downloaded: false, downloadErr: '', file: null, fileErr: '', acks: [false, false, false], invalidNote: false,
      submitted: false, ref: null, pay: null, payChoice: 'ora', paid: false, dialogSeen: false, decaduta: false,
      sconto: 0, scontoErr: ''
    };
  }
  var S = fresh();

  /* ---------- bozza in sessionStorage (mai la password; il file firmato resta solo come nome e dimensione) ---------- */
  function session() { try { var s = window.sessionStorage; if (s && typeof s.getItem === 'function') return s; } catch (x) {} return null; }
  function readJSON(store, key) { if (!store) return null; try { return JSON.parse(store.getItem(key) || 'null'); } catch (x) { return null; } }
  function account() {
    var a = readJSON(session(), ACCOUNT_KEY);
    return a && typeof a === 'object' && a.email ? a : null;
  }
  function formValues() { var v = {}; FIELDS.forEach(function (f) { v[f] = $(f).value; }); return v; }
  function saveDraft() {
    if (ASSIST) return;
    var st = session(); if (!st) return;
    var d = {};
    Object.keys(S).forEach(function (k) { if (k !== 'file' && k !== 'contract') d[k] = S[k]; });
    d.file = S.file ? { name: S.file.name, size: S.file.size } : null;
    d.contract = S.contract ? { id: S.contract.id, date: +S.contract.date } : null;
    d.form = formValues();
    d.invoice = S.submitted ? invoice() : null;
    try { st.setItem(DRAFT_KEY, JSON.stringify(d)); } catch (x) {}
  }
  function loadDraft() {
    if (ASSIST) return false;
    var d = readJSON(session(), DRAFT_KEY);
    if (!d || typeof d !== 'object' || !d.qty) return false;
    var base = fresh();
    Object.keys(base).forEach(function (k) { if (d[k] !== undefined) S[k] = d[k]; });
    if (S.contract) S.contract = { id: S.contract.id, date: new Date(S.contract.date) };
    if (d.form) FIELDS.forEach(function (f) { if (typeof d.form[f] === 'string') $(f).value = d.form[f]; });
    if (S.registro) { var r = $('registro-' + S.registro); if (r) r.checked = true; }
    /* Esito del pagamento registrato dal sistema di pagamento simulato (V-07) nella bozza. */
    if (d.paidAt && S.submitted) { S.paid = true; S.pay = 'ora'; }
    var n = D.normalizeCart({ funnels: S.funnels, qty: S.qty }); S.funnels = n.funnels; S.qty = n.qty;
    return true;
  }

  /* ---------- carrello: funnel, capability singole e dipendenze ---------- */
  function cart() { return { funnels: S.funnels, qty: S.qty }; }
  function quote() { return D.priceCart(cart()); }
  function items() {
    return quote().lines.map(function (l) {
      return { key: l.id, name: l.name, funnel: l.funnel, detail: D.num(l.qty) + ' unità × ' + D.unit2(l.unit) + ' €', price: l.amount };
    });
  }
  function scontato() { return D.applySconto(quote(), S.sconto); }
  function total() { return scontato().totale.netto; }
  function group(id) { return S.funnels.filter(function (g) { return g.id === id; })[0] || null; }
  function addFunnel(id) { if (group(id)) return false; var g = D.newGroup(id); if (!g) return false; S.funnels.push(g); return true; }
  function requiredBy(id) {
    return D.services.filter(function (s) { return S.qty[s.id] > 0 && s.deps.indexOf(id) >= 0; }).map(function (s) { return s.name; });
  }
  function addWithDeps(id) {
    var s = D.byId(id);
    S.qty[id] = (S.qty[id] || 0) + s.step;
    s.deps.forEach(function (d) {
      if (S.qty[d] > 0) return;
      S.autoAdded.push({ dep: d, by: id });
      addWithDeps(d);
    });
  }
  /* Configurazione per cui è stato rilasciato un codice sconto: funnel (con le opzionali scelte), capability singole e quantità. */
  function couponCart(rec) { return { funnels: rec.funnels || [], qty: rec.qty || {} }; }
  function invalidate() {
    if (S.contract || S.downloaded || S.file) S.invalidNote = true;
    S.contract = null; S.downloaded = false; S.downloadErr = ''; S.file = null; S.fileErr = ''; S.acks = [false, false, false];
  }
  /* Il codice sconto vale solo per la configurazione per cui è stato rilasciato: se cambia, lo sconto decade. */
  function cartEdited() {
    if (!ASSIST && S.coupon && !D.sameCart(cart(), couponCart(S.coupon))) { S.scontoLost = S.coupon.pct; S.coupon = null; S.sconto = 0; }
    cartChanged();
  }
  function cartChanged() {
    S.dirty = true; S.configured = false; S.restored = ''; S.verifPre = null; S.pendingRemove = null;
    if (S.code) S.code.stale = true;
    S.autoAdded = S.autoAdded.filter(function (a) { return S.qty[a.by] > 0 && S.qty[a.dep] > 0; });
    invalidate(); render();
  }

  /* ---------- codici dimostrativi, solo in questo browser ---------- */
  function readStore(key) { var raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : {}; }
  function newCode(prefix) {
    var A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', p = function () { var x = ''; for (var i = 0; i < 4; i++) x += A[Math.floor(Math.random() * A.length)]; return x; };
    return prefix + '-' + p() + '-' + p();
  }
  function generateCode(ev) {
    var from = ev && ev.currentTarget && ev.currentTarget.id === 'gen-code' ? 'gen-code' : 'side-gen';
    S.codeErr = ''; S.couponCode = null;
    if (!items().length) { S.code = null; S.codeErr = 'Aggiungi almeno un funnel o una capability prima di generare il codice.'; render(); return; }
    if (S.scontoErr) { S.code = null; S.codeErr = 'Correggi lo sconto prima di generare il codice: ' + S.scontoErr; render(); return; }
    try {
      var qty = JSON.parse(JSON.stringify(S.qty)), funnels = JSON.parse(JSON.stringify(S.funnels)), at = new Date().toISOString();
      /* Il codice di configurazione contiene solo funnel (con le opzionali scelte), capability singole e quantità:
         nessuno sconto, nessun nome, nessun dato. */
      var all = readStore(CODE_KEY), code = newCode('DTP');
      while (all[code]) code = newCode('DTP');
      all[code] = { qty: qty, funnels: funnels, at: at };
      localStorage.setItem(CODE_KEY, JSON.stringify(all));
      S.code = { value: code, stale: false };
      /* In modalità assistita, con uno sconto, il commerciale genera anche il codice sconto: registra la percentuale
         e la configurazione per cui è stato rilasciato. Validità del codice sconto: [DA DEFINIRE]. */
      if (ASSIST && S.sconto > 0) {
        var cs = readStore(COUPON_KEY), sc = newCode('SC');
        while (cs[sc]) sc = newCode('SC');
        cs[sc] = { pct: S.sconto, qty: qty, funnels: funnels, commerciale: COMMERCIALE, at: at };
        localStorage.setItem(COUPON_KEY, JSON.stringify(cs));
        S.couponCode = sc;
      }
    } catch (err) {
      S.code = null;
      S.codeErr = 'Non è possibile salvare il codice: il browser non consente di salvare i dati di questo sito. Consenti i dati del sito oppure esci dalla navigazione privata, poi riprova.';
    }
    render();
    var out = $('code-copy') || $(from); if (out) out.focus();
  }
  function restoreCode() {
    var v = $('code-in').value.trim().toUpperCase(), err = '', saved = null;
    if (!v) err = 'Inserisci il codice di configurazione.';
    else if (!CODE_RE.test(v)) err = 'Il codice ha il formato DTP-XXXX-XXXX.';
    else {
      try { saved = readStore(CODE_KEY)[v]; } catch (x) { err = 'Non è possibile leggere i codici salvati: il browser non consente di accedere ai dati di questo sito.'; }
      if (!err && !saved) err = 'Codice non trovato in questo browser. Controlla di averlo scritto correttamente.';
    }
    $('code-in').setAttribute('aria-invalid', err ? 'true' : 'false');
    $('code-in-e').textContent = err;
    if (err) { $('code-in').focus(); return; }
    /* I codici generati prima della nuova offerta possono contenere «fat»: si leggono come «sdi» (Invio SdI). */
    var n = D.normalizeCart({ funnels: saved.funnels, qty: saved.qty });
    S.qty = n.qty; S.funnels = n.funnels; S.autoAdded = [];
    cartEdited();
    S.restored = v; S.code = null;
    $('code-in').value = '';
    render();
    $('t1').focus();
  }
  function applyCoupon() {
    var inp = $('coupon-in'), v = inp.value.trim().toUpperCase(), err = '', rec = null;
    if (!v) err = 'Inserisci il codice sconto.';
    else if (!COUPON_RE.test(v)) err = 'Il codice sconto ha il formato SC-XXXX-XXXX.';
    else {
      try { rec = readStore(COUPON_KEY)[v]; } catch (x) { err = 'Non è possibile leggere i codici salvati: il browser non consente di accedere ai dati di questo sito.'; }
      if (!err && !rec) err = 'Codice sconto non trovato in questo browser. Controlla di averlo scritto correttamente.';
      else if (!err && !items().length) err = 'Il carrello è vuoto: ripristina prima la configurazione con il codice ricevuto dal commerciale.';
      else if (!err && !D.sameCart(cart(), couponCart(rec))) err = 'Il codice sconto è stato rilasciato per un’altra configurazione di funnel, capability e quantità. Ripristina la configurazione con il codice ricevuto dal commerciale, poi applica lo sconto.';
    }
    if (!err) {
      var sc = D.checkSconto(String(rec.pct));
      if (!sc.ok || !(sc.value > 0)) err = 'Il codice sconto non è valido.';
      else { S.coupon = { code: v, pct: sc.value, qty: rec.qty, funnels: rec.funnels || [], commerciale: String(rec.commerciale || '') }; S.sconto = sc.value; S.scontoLost = 0; S.couponErr = ''; invalidate(); }
    }
    S.couponErr = err;
    render();
    var f = err ? $('coupon-in') : $('coupon-rm'); if (f) f.focus();
  }
  function removeCoupon() { S.coupon = null; S.sconto = 0; S.couponErr = ''; invalidate(); render(); var f = $('coupon-in'); if (f) f.focus(); }
  function renderCoupon() {
    var box = $('coupon-box');
    if (ASSIST) { box.hidden = true; return; }
    box.hidden = false;
    if (S.coupon) {
      box.innerHTML = '<span><strong>Codice sconto</strong></span><div class="coupon-ok" role="status"><span>' + e(S.coupon.code) + ' · sconto ' + D.num(S.coupon.pct) + '% applicato</span><button type="button" id="coupon-rm">Rimuovi</button></div>' +
        '<span class="hint">Rilasciato dal commerciale per questa configurazione: se cambi funnel, capability o quantità, lo sconto decade. Si applica dopo lo sconto funnel. Validità del codice sconto: [DA DEFINIRE].</span>';
      $('coupon-rm').onclick = function () { if (!S.submitted) removeCoupon(); };
      return;
    }
    var keep = $('coupon-in') ? $('coupon-in').value : '';
    box.innerHTML = '<label for="coupon-in"><strong>Hai un codice sconto?</strong></label><div class="coderow"><input id="coupon-in" autocomplete="off" spellcheck="false" placeholder="Es. SC-AB12-CD34" aria-describedby="coupon-in-h coupon-in-e" aria-invalid="' + (S.couponErr ? 'true' : 'false') + '"><button type="button" class="btn btn-o" id="coupon-apply">Applica</button></div>' +
      '<span class="hint" id="coupon-in-h">Il codice sconto ti è stato consegnato dal commerciale Postel.</span><span class="err" id="coupon-in-e" role="alert">' + e(S.couponErr) + '</span>';
    $('coupon-in').value = keep;
    $('coupon-apply').onclick = function () { if (!S.submitted) applyCoupon(); };
    $('coupon-in').onkeydown = function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); applyCoupon(); } };
    $('coupon-in').oninput = function () { if (S.couponErr) { S.couponErr = ''; $('coupon-in').setAttribute('aria-invalid', 'false'); $('coupon-in-e').textContent = ''; } };
  }
  $('gen-code').addEventListener('click', function (ev) { if (!S.submitted) generateCode(ev); });
  $('side-gen').addEventListener('click', function (ev) { if (!S.submitted) generateCode(ev); });
  $('code-apply').addEventListener('click', function () { if (!S.submitted) restoreCode(); });
  $('code-in').addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); restoreCode(); } });
  $('code-in').addEventListener('input', function () { $('code-in').setAttribute('aria-invalid', 'false'); $('code-in-e').textContent = ''; });

  /* ---------- validazione dei dati, anche all'uscita da ogni campo ---------- */
  var EM = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  var CF = /^[A-Z]{6}[0-9LMNPQRSTUV]{2}[ABCDEHLMPRST][0-9LMNPQRSTUV]{2}[A-Z][0-9LMNPQRSTUV]{3}[A-Z]$/;
  function val(id) { return $(id).value.trim(); }
  function check() {
    var er = {}, v = {};
    FIELDS.forEach(function (f) { v[f] = val(f); });
    if (v.ragione.length < 2) er.ragione = 'Inserisci la ragione sociale.';
    var piva = v.piva.replace(/^IT/i, '').replace(/\s/g, '');
    if (!/^\d{11}$/.test(piva)) er.piva = 'La partita IVA deve contenere 11 cifre.';
    if (!/^[A-Z0-9]{7}$/i.test(v.sdi)) er.sdi = 'Il codice SdI deve avere 7 caratteri alfanumerici.';
    if (v.sede.length < 5) er.sede = 'Inserisci indirizzo, CAP e comune della sede legale.';
    if (!EM.test(v.pec)) er.pec = 'Inserisci un indirizzo PEC valido.';
    if (!S.registro) er.registro = 'Indica se l’azienda è iscritta al Registro delle imprese.';
    if (v.nome.length < 2) er.nome = 'Inserisci il nome.';
    if (v.cognome.length < 2) er.cognome = 'Inserisci il cognome.';
    if (!CF.test(v.cf.toUpperCase())) er.cf = 'Il codice fiscale non ha un formato valido.';
    var digits = v.tel.replace(/[\s+]/g, '');
    if (!/^\+?[\d\s]+$/.test(v.tel) || digits.length < 9 || digits.length > 15) er.tel = 'Inserisci un numero di cellulare valido.';
    if (!EM.test(v.email)) er.email = 'Inserisci un indirizzo e-mail valido.';
    v.piva = piva; v.cf = v.cf.toUpperCase(); v.sdi = v.sdi.toUpperCase();
    return { er: er, v: v };
  }
  var LABELS = { ragione: 'Ragione sociale', piva: 'Partita IVA', sdi: 'Codice SdI', sede: 'Sede legale', pec: 'PEC', registro: 'Registro delle imprese', nome: 'Nome', cognome: 'Cognome', cf: 'Codice fiscale', tel: 'Cellulare', email: 'E-mail' };
  function fieldError(f, msg) {
    var bad = !!msg;
    if (f === 'registro') { $('registro').setAttribute('aria-invalid', bad); $('registro-e').textContent = msg || ''; return; }
    $(f).setAttribute('aria-invalid', bad); $(f + '-e').textContent = msg || '';
    var d = ($(f).getAttribute('aria-describedby') || '').split(' ').filter(function (x) { return x && x !== f + '-e'; });
    if (bad) d.push(f + '-e'); if (d.length) $(f).setAttribute('aria-describedby', d.join(' ')); else $(f).removeAttribute('aria-describedby');
  }
  function showErrors(er) {
    FIELDS.concat(['registro']).forEach(function (f) { fieldError(f, er[f]); });
    var keys = Object.keys(er), box = $('errsum');
    if (!keys.length) { box.hidden = true; return; }
    box.innerHTML = '<strong>Controlla ' + (keys.length === 1 ? 'il campo evidenziato' : 'i ' + keys.length + ' campi evidenziati') + '</strong><ul>' + keys.map(function (k) { return '<li><a href="#' + (k === 'registro' ? 'registro-si' : k) + '">' + LABELS[k] + ': ' + e(er[k]) + '</a></li>'; }).join('') + '</ul>';
    box.hidden = false; box.focus();
  }
  $('errsum').addEventListener('click', function (ev) { var a = ev.target.closest('a'); if (!a) return; ev.preventDefault(); $(a.getAttribute('href').slice(1)).focus(); });
  $('f1').addEventListener('focusout', function (ev) {
    var id = ev.target.id;
    if (!LABELS[id] || S.submitted) return;
    fieldError(id, check().er[id]);
  });

  /* Verifiche simulate prima del contratto: formato e intestazione del codice fiscale, partita IVA esistente e attiva
     e, per chi non è iscritto al Registro delle imprese, corrispondenza tra codice fiscale del titolare e partita IVA.
     Esito negativo dimostrativo: la partita IVA 00000000000 non risulta attiva. */
  function runVerifPre(v) {
    var list = [
      { t: 'Codice fiscale nel formato corretto', s: 'Controllo formale immediato', ok: true },
      { t: 'Codice fiscale esistente e intestato al legale rappresentante', s: 'Anagrafe tributaria', ok: true },
      { t: 'Partita IVA esistente e attiva', s: 'Anagrafe tributaria', ok: v.piva !== '00000000000' }
    ];
    if (S.registro === 'no') list.push({ t: 'Corrispondenza tra codice fiscale del titolare e partita IVA', s: 'Solo per professionisti e ditte non iscritti al Registro delle imprese', ok: true });
    var failed = list.filter(function (x) { return !x.ok; });
    return { list: list, ok: !failed.length, error: failed.length ? 'La partita IVA non risulta attiva' : '' };
  }
  function verifHtml(list) {
    return '<ul class="verif">' + list.map(function (x) {
      return '<li class="' + (x.ok ? 'ok' : 'ko') + '"><span class="ic" aria-hidden="true">' + (x.ok ? '✓' : '✕') + '</span><div class="t"><strong>' + e(x.t) + '</strong><small>' + e(x.s) + '</small></div><span class="st">' + (x.ok ? 'Superata' : 'Non superata') + '</span></li>';
    }).join('') + '</ul>';
  }
  function renderVerifPre() {
    var r = S.verifPre, box = $('verif-pre');
    if (!r) { box.innerHTML = ''; return; }
    box.innerHTML = '<h2 style="font-size:17px;margin:0 0 10px">Verifiche prima del contratto</h2>' + verifHtml(r.list) +
      (r.ok ? '' : '<div class="ferr" role="alert" style="margin-top:12px"><strong>' + e(r.error) + '</strong>. Correggi i dati per generare il contratto.</div>');
  }
  $('f1').addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (S.submitted || !canGo(3)) return;
    var r = check();
    showErrors(r.er);
    if (Object.keys(r.er).length) return;
    S.verifPre = runVerifPre(r.v);
    if (!S.verifPre.ok) { render(); var a = $('verif-pre').querySelector('[role="alert"]'); if (a) a.scrollIntoView && a.scrollIntoView({ block: 'nearest' }); return; }
    var changed = !S.data || FIELDS.some(function (f) { return S.data[f] !== r.v[f]; }) || S.data.registro !== S.registro;
    if (changed && S.data) invalidate();
    S.data = r.v; S.data.registro = S.registro;
    if (!S.contract) S.contract = { id: 'DTP-' + String(Math.floor(100000 + Math.random() * 900000)), date: new Date() };
    go(4);
  });
  function dataEdited() {
    S.dirty = true; S.verifPre = null;
    if (S.data) { S.data = null; invalidate(); }
    render();
  }
  $('f1').addEventListener('input', function (ev) {
    var id = ev.target.id;
    if (ev.target.name === 'registro') return;
    if (ev.target.getAttribute('aria-invalid') === 'true') fieldError(id, '');
    if (S.data || S.verifPre) dataEdited(); else { S.dirty = true; saveDraft(); }
  });
  $('f1').addEventListener('change', function (ev) {
    if (ev.target.name !== 'registro') return;
    S.registro = ev.target.value; fieldError('registro', '');
    dataEdited();
  });
  /* «Compila con dati di esempio»: completa i campi ancora vuoti, senza toccare quelli già compilati. */
  $('demo-fill').addEventListener('click', function () {
    if (S.submitted || ASSIST) return;
    FIELDS.forEach(function (f) { if (!$(f).value.trim()) $(f).value = DEMO[f]; fieldError(f, ''); });
    if (!S.registro) { S.registro = 'si'; $('registro-si').checked = true; }
    fieldError('registro', '');
    $('errsum').hidden = true; $('demo-prefill').hidden = false;
    dataEdited();
    $('data-submit').focus();
  });

  /* Dati riportati dall'account MyPoste Business: i campi arrivano dall'account e restano modificabili. */
  var FROM_ACCOUNT = { ragione: ['azienda', 'ragione'], piva: ['azienda', 'piva'], sdi: ['azienda', 'sdi'], sede: ['azienda', 'sede'], pec: ['azienda', 'pec'], nome: ['nome'], cognome: ['cognome'], cf: ['cf'], tel: ['tel'], email: ['email'] };
  function prefillFromAccount(a) {
    var got = [];
    FIELDS.forEach(function (f) {
      var p = FROM_ACCOUNT[f], v = p.length === 2 ? (a[p[0]] || {})[p[1]] : a[p[0]];
      if (typeof v === 'string' && v) { $(f).value = v; got.push(f); fieldError(f, ''); }
    });
    S.prefillFor = a.email; S.prefilled = got;
    if (S.data) { S.data = null; invalidate(); }
    S.verifPre = null;
  }
  function clearAccountData() {
    S.prefilled.forEach(function (f) { $(f).value = ''; fieldError(f, ''); });
    S.prefilled = []; S.prefillFor = '';
    if (S.data) { S.data = null; invalidate(); }
    S.verifPre = null;
  }
  function renderPrefill() {
    FIELDS.forEach(function (f) {
      var lab = document.querySelector('label[for="' + f + '"]'), tag = lab && lab.querySelector('.prefill');
      var on = S.prefilled.indexOf(f) >= 0;
      if (on && !tag) { tag = document.createElement('span'); tag.className = 'prefill'; tag.textContent = 'Dal tuo account'; lab.appendChild(document.createTextNode(' ')); lab.appendChild(tag); }
      if (!on && tag) { if (tag.previousSibling && tag.previousSibling.nodeType === 3) tag.previousSibling.remove(); tag.remove(); }
    });
    var a = account(), info = $('acc-info');
    info.hidden = !(a && S.prefilled.length);
    if (!info.hidden) info.innerHTML = 'Dati riportati dall’account <strong>' + e(a.email) + '</strong>. I campi segnati <span class="prefill">Dal tuo account</span> si possono modificare; completa quelli mancanti.';
  }

  /* ---------- navigazione ---------- */
  function canGo(n) {
    if (n === 1) return !S.submitted;
    if (ASSIST) return false;
    if (S.submitted) return n === 4 || n === 5;
    var cart = S.configured && items().length > 0;
    if (n === 2) return cart;
    if (n === 3) return cart && !!account();
    if (n === 4) return cart && !!account() && !!S.data;
    return false;
  }
  function go(n) {
    if (!canGo(n)) return;
    S.step = n; render();
    var h = $(HEAD[n]); if (h) { h.focus({ preventScroll: true }); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  }
  document.addEventListener('click', function (ev) { var b = ev.target.closest('[data-go]'); if (b) go(+b.dataset.go); });

  function renderStepper() {
    var L = ASSIST ? [['Servizi', 'Configurazione, sconto e codici'], ['Accesso', 'A cura del legale rappresentante'], ['Dati', 'A cura del legale rappresentante'], ['Contratto', 'A cura del legale rappresentante'], ['Pagamento', 'A cura del legale rappresentante']]
      : [['Servizi', 'Configurazione e carrello'], ['Accesso', 'Account MyPoste Business'], ['Dati', 'Azienda e rappresentante'], ['Contratto', 'Firma e caricamento'], ['Pagamento', 'Riepilogo e pagamento']];
    var acc = !!account();
    $('stepper').innerHTML = L.map(function (l, i) {
      var n = i + 1, cur = S.step === n;
      var done = n === 1 ? (S.submitted || S.configured && items().length > 0) : n === 2 ? (S.submitted || S.configured && acc) : n === 3 ? (S.submitted || !!S.data) : n === 4 ? S.submitted : S.paid;
      var why = '';
      if (!canGo(n)) why = ASSIST && n > 1 ? ' (riservato al legale rappresentante)' : S.submitted ? ' (richiesta già inviata)' : n === 2 ? ' (conferma prima la configurazione)' : n === 3 ? ' (accedi prima con il tuo account MyPoste Business)' : n === 4 ? ' (completa prima configurazione, accesso e dati)' : ' (invia prima il contratto firmato)';
      return '<li><button type="button" class="' + (done ? 'done' : '') + '" data-step="' + n + '"' + (cur ? ' aria-current="step"' : '') + (canGo(n) ? '' : ' disabled') + ' aria-label="Passo ' + n + ': ' + l[0] + (done ? ', completato' : '') + why + '"><span class="dot" aria-hidden="true">' + (done && !cur ? '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M20 6 9 17l-5-5"/></svg>' : n) + '</span><span class="l"><b>' + l[0] + '</b><span>' + l[1] + '</span></span></button></li>';
    }).join('');
  }
  $('stepper').addEventListener('click', function (ev) { var b = ev.target.closest('[data-step]'); if (b && !b.disabled) go(+b.dataset.step); });

  /* ---------- passo 1: configurazione in due sezioni, Funnel e Capability ---------- */
  var VE = D.ESEMPIO;
  function funnelCard(f, inCart) {
    var p = D.funnelPrice(f.id);
    var caps = '<ul class="caps" aria-label="Capability del funnel">' + f.incl.map(function (c) { return '<li>' + e(D.byId(c).name) + '</li>'; }).join('') +
      f.opt.map(function (c) { return '<li class="opt">' + e(D.byId(c).name) + ' · opzionale</li>'; }).join('') + '</ul>';
    var foot = f.soon
      ? '<p class="scard-price"><strong>Prezzo [DA DEFINIRE]</strong></p><p class="scard-note">Funnel evolutivo, non ancora acquistabile</p><button type="button" class="btn btn-l more" disabled>Prossimamente</button>'
      : '<p class="scard-price"><span class="pr-old">' + D.eur2(p.listino) + '</span><strong>' + D.eur2(p.netto) + '</strong></p><p class="scard-note">Alla quantità minima, con sconto funnel ' + D.scontoFunnel + '% (' + VE + ')</p>' +
        (inCart ? '<button type="button" class="btn btn-o more" disabled aria-label="' + e(f.name) + ' è già nel carrello">Nel carrello</button>'
          : '<button type="button" class="btn btn-p more" data-fadd="' + e(f.id) + '" aria-label="Aggiungi il funnel ' + e(f.name) + '">Aggiungi il funnel</button>');
    return '<article class="card scard scard-img' + (f.soon ? ' is-soon' : '') + '"><div class="scard-pic"><img src="' + e(f.img) + '" alt="" width="240" height="140" loading="lazy">' +
      (f.soon ? '<span class="soon">Prossimamente</span>' : '<span class="fbadge">' + e(D.SCONTO_FUNNEL) + '</span>') + '</div>' +
      '<div class="scard-body"><span class="eyebrow">Funnel</span><h3>' + e(f.name) + '</h3><p class="scard-desc">' + e(f.desc) + '</p>' + caps + '<div class="scard-foot">' + foot + '</div></div></article>';
  }
  /* Quantità delle capability di un funnel nel carrello: si aumentano, non scendono sotto la minima.
     «−» alla quantità minima toglie un'opzionale; per un'inclusa chiede conferma (lo sconto funnel non si applica più). */
  function groupTable(g) {
    var f = D.funnelById(g.id);
    var rows = f.incl.concat(f.opt).filter(function (c) { return g.qty[c] > 0; }).map(function (c) {
      var sv = D.byId(c), q = g.qty[c], opt = f.opt.indexOf(c) >= 0;
      return '<tr><td><strong>' + e(sv.name) + '</strong>' + (opt ? '<span class="tag-opt">Opzionale</span>' : '') + '<small>' + D.unit2(sv.unit) + ' € per unità · minimo ' + D.num(sv.step) + '</small></td>' +
        '<td><span class="qty"><button type="button" data-gact="dec" data-f="' + e(f.id) + '" data-c="' + e(c) + '" aria-label="' + (q > sv.step ? 'Riduci ' : opt ? 'Togli ' : 'Togli dal funnel ') + e(sv.name) + ' · ' + e(f.name) + '">−</button><output aria-live="polite">' + D.num(q) + '</output><button type="button" data-gact="inc" data-f="' + e(f.id) + '" data-c="' + e(c) + '" aria-label="Aumenta ' + e(sv.name) + ' · ' + e(f.name) + '">+</button></span></td>' +
        '<td class="r"><strong>' + D.eur2(Math.round(q * sv.unit * 100) / 100) + '</strong></td></tr>';
    }).join('');
    return '<h3 style="font-size:15px;margin:14px 0 8px">' + e(f.name) + ' · quantità</h3><div class="tscroll"><table class="tbl stack" data-group="' + e(f.id) + '"><thead><tr><th>Capability del funnel</th><th>Quantità</th><th class="r">Importo</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
  }
  function renderCat() {
    var h = '';
    if (S.restored) {
      h += '<div class="okbox" role="status" style="margin-bottom:14px"><span>Configurazione ripristinata dal codice <strong>' + e(S.restored) + '</strong>' +
        (ASSIST ? '. Puoi modificarla e generare un nuovo codice.' : '. Controllala e conferma per proseguire. Se il commerciale ti ha consegnato un codice sconto, inseriscilo nel riepilogo.') + '</span></div>';
    }
    if (S.scontoLost && !ASSIST) h += '<div class="info" role="status" style="margin-bottom:14px">Hai cambiato la configurazione per cui il commerciale ha rilasciato il codice sconto: lo sconto del ' + D.num(S.scontoLost) + '% vale solo per quella configurazione e non si applica più. Per recuperarlo ripristina la configurazione con il codice ricevuto e applica di nuovo il codice sconto.</div>';
    var fl = D.funnels.filter(function (f) { return !f.soon; }).concat(D.funnels.filter(function (f) { return f.soon; }));
    h += '<section class="dz-sec" aria-labelledby="t-cf"><h2 id="t-cf" style="font-size:17px">Funnel</h2><p style="font-size:14px">Scegliendo un funnel aggiungi al carrello tutte le sue capability, incluse e opzionali, con lo sconto funnel del ' + D.scontoFunnel + '% (' + VE + '). Le opzionali puoi toglierle nel carrello.</p>' +
      '<div class="sgrid">' + fl.map(function (f) { return funnelCard(f, !!group(f.id)); }).join('') + '</div>' + S.funnels.map(groupTable).join('') + '</section>';
    h += '<section class="dz-sec" aria-labelledby="t-cc" style="margin-top:22px"><h2 id="t-cc" style="font-size:17px">Capability</h2><p style="font-size:14px">Le singole capability, con la quantità che ti serve. Se le capability scelte compongono un funnel, lo sconto funnel si applica in automatico.</p>' +
      '<div class="tscroll"><table class="tbl stack"><thead><tr><th>Capability</th><th>Quantità</th><th class="r">Componente variabile</th></tr></thead><tbody>';
    D.services.forEach(function (s, i) {
      var q = S.qty[s.id] || 0, req = requiredBy(s.id);
      var locked = q > 0 && q <= s.step && req.length > 0;
      var dep = s.deps.length ? ' · richiede ' + s.deps.map(function (d) { return D.byId(d).name; }).join(', ') : '';
      h += '<tr class="' + (q ? '' : 'off') + '"><td><strong>' + e(s.name) + '</strong><small>' + D.unit2(s.unit) + ' € per unità · multipli di ' + D.num(s.step) + e(dep) + '</small>' +
        (req.length && q ? '<span class="dep" id="lock-' + s.id + '">Necessario per ' + e(req.join(', ')) + ': non si può togliere finché ' + (req.length === 1 ? 'è' : 'sono') + ' nel carrello.</span>' : '') + '</td>' +
        '<td><span class="qty"><button type="button" data-act="dec" data-i="' + i + '" aria-label="Riduci ' + e(s.name) + '"' + (locked ? ' aria-describedby="lock-' + s.id + '"' : '') + (q && !locked ? '' : ' disabled') + '>−</button><output aria-live="polite">' + (q ? D.num(q) : 'Non incluso') + '</output><button type="button" data-act="inc" data-i="' + i + '" aria-label="Aumenta ' + e(s.name) + '">+</button></span></td>' +
        '<td class="r"><strong>' + (q ? D.eur2(Math.round(q * s.unit * 100) / 100) : '—') + '</strong></td></tr>';
    });
    D.capabilities.filter(function (s) { return s.soon; }).forEach(function (s) {
      h += '<tr class="off"><td><strong>' + e(s.name) + '</strong> <span class="soon inl">Prossimamente</span><small>Non ancora acquistabile · prezzo [DA DEFINIRE]</small></td><td>—</td><td class="r">—</td></tr>';
    });
    h += '</tbody></table></div></section>';
    var notes = S.autoAdded.map(function (a) { return '<div class="info" role="status">Aggiunto ' + e(D.byId(a.dep).name) + ': è necessario per ' + e(D.byId(a.by).name) + '. Puoi modificarne la quantità, ma non toglierlo finché ' + e(D.byId(a.by).name) + ' è nel carrello.</div>'; });
    if (notes.length) h += '<div class="notes">' + notes.join('') + '</div>';
    $('cat').innerHTML = h;
    var n = items().length;
    var why = !n ? 'Aggiungi almeno un funnel o una capability al carrello' : S.scontoErr ? 'Correggi lo sconto' : '';
    $('confirm').disabled = $('side-buy').disabled = !n || !!S.scontoErr;
    $('confirm').textContent = n ? 'Acquista · ' + D.eur2(total()) : 'Acquista';
    $('confirm').title = $('side-buy').title = why;
  }
  /* Codici generati: nel passo 1, nel riepilogo «Il tuo ordine» sotto i pulsanti. */
  function copyBtn(id, value, label) {
    var b = $(id); if (!b) return;
    b.onclick = function () {
      var fail = function () { b.textContent = 'Copia non riuscita: selezionalo e copialo'; };
      try { navigator.clipboard.writeText(value).then(function () { b.textContent = label; }, fail); } catch (x) { fail(); }
    };
  }
  function renderCode() {
    var c = '';
    if (S.codeErr) c = '<div class="ferr" role="alert">' + e(S.codeErr) + '</div>';
    else if (S.code) {
      c = '<div class="code" role="status"><span>Codice di configurazione</span><output id="code-value">' + e(S.code.value) + '</output><button type="button" class="btn btn-o" id="code-copy">Copia il codice</button>';
      if (S.couponCode) c += '<span style="margin-top:6px">Codice sconto · ' + D.num(S.sconto) + '%</span><output id="coupon-value">' + e(S.couponCode) + '</output><button type="button" class="btn btn-o" id="coupon-copy">Copia il codice sconto</button>';
      c += '<p>' + (S.code.stale ? '<strong style="color:#855800">La configurazione è cambiata dopo la generazione: ' + (S.couponCode ? 'i codici conservano' : 'il codice conserva') + ' quella precedente. Generane ' + (S.couponCode ? 'di nuovi' : 'uno nuovo') + ' per salvare quella attuale.</strong> ' : '') +
        (ASSIST ? (S.couponCode ? 'Consegna i due codici al legale rappresentante: con il codice di configurazione ritrova funnel, capability e quantità, poi inserisce il codice sconto nel campo dedicato. Lo sconto vale solo per questa configurazione e decade se la modifica. ' : 'Consegna il codice al legale rappresentante: inserendolo in questa pagina ritrova funnel, capability e quantità. Nessuno sconto è stato applicato, quindi non c’è un codice sconto. ') + 'Accesso, dati, contratto firmato, invio e pagamento restano a lui. I codici non contengono dati dell’azienda. ' : '') +
        'Il codice di configurazione registra solo funnel, capability e quantità presenti al momento della generazione. Validità del codice: [DA DEFINIRE]. Nel prototipo i codici sono salvati solo in questo browser.</p></div>';
    }
    $('code-out').innerHTML = S.step === 1 && !S.submitted ? c : '';
    if (S.code) { copyBtn('code-copy', S.code.value, 'Codice copiato'); if (S.couponCode) copyBtn('coupon-copy', S.couponCode, 'Codice sconto copiato'); }
  }
  /* Capability inclusa tolta da un funnel: dopo la conferma il gruppo si scioglie, le capability rimaste diventano
     capability singole e lo sconto di quel funnel non si applica più. */
  function dissolve(fid, cap) {
    var g = group(fid); if (!g) return;
    Object.keys(g.qty).forEach(function (c) { if (c !== cap) S.qty[c] = (S.qty[c] || 0) + g.qty[c]; });
    S.funnels = S.funnels.filter(function (x) { return x !== g; });
  }
  /* Azioni sul gruppo funnel. Restituisce true se il carrello è cambiato; per un'inclusa alla minima apre la conferma. */
  function groupAct(act, fid, cap) {
    var g = group(fid), f = D.funnelById(fid); if (!g || !f) return false;
    if (act === 'remove-funnel') { S.funnels = S.funnels.filter(function (x) { return x !== g; }); return true; }
    var sv = D.byId(cap); if (!sv || (f.incl.indexOf(cap) < 0 && f.opt.indexOf(cap) < 0)) return false;
    if (act === 'inc') { g.qty[cap] = (g.qty[cap] || 0) + sv.step; return true; }
    if (act === 'add') { if (f.opt.indexOf(cap) < 0 || g.qty[cap]) return false; g.qty[cap] = sv.step; return true; }
    if (act === 'dec' && g.qty[cap] > sv.step) { g.qty[cap] -= sv.step; return true; }
    if (f.opt.indexOf(cap) >= 0) { delete g.qty[cap]; return true; }
    S.pendingRemove = { f: fid, c: cap }; render();
    var y = $('rm-yes'); if (y) y.focus();
    return false;
  }
  $('cat').addEventListener('click', function (ev) {
    if (S.submitted) return;
    var fa = ev.target.closest('[data-fadd]');
    if (fa) {
      if (!fa.disabled && addFunnel(fa.dataset.fadd)) {
        cartEdited();
        var t = $('cat').querySelector('[data-group="' + fa.dataset.fadd + '"] button'); if (t) t.focus();
      }
      return;
    }
    var gb = ev.target.closest('[data-gact]');
    if (gb) {
      if (!gb.disabled && groupAct(gb.dataset.gact, gb.dataset.f, gb.dataset.c)) {
        cartEdited();
        var nb = $('cat').querySelector('[data-gact="' + gb.dataset.gact + '"][data-f="' + gb.dataset.f + '"][data-c="' + gb.dataset.c + '"]'); if (nb) nb.focus();
      }
      return;
    }
    var b = ev.target.closest('[data-act]'); if (!b || b.disabled) return;
    var a = b.dataset.act, i = +b.dataset.i, s = D.services[i];
    if (a === 'inc') addWithDeps(s.id);
    else {
      var q = (S.qty[s.id] || 0) - s.step;
      if (q <= 0 && requiredBy(s.id).length) return;
      if (q > 0) S.qty[s.id] = q; else delete S.qty[s.id];
    }
    cartEdited(); refocus(a, i);
  });
  /* «Seleziona tutto»: ogni capability acquistabile come capability singola, almeno alla quantità minima (un passo);
     le quantità più alte restano. Non aggiunge funnel e non tocca i Prossimamente: lo sconto funnel scatta dal
     riconoscimento automatico. È una modifica della configurazione: lo sconto di un codice sconto decade. */
  function selectAll() {
    if (S.submitted) return;
    var changed = false;
    D.services.forEach(function (s) { if (!(S.qty[s.id] >= s.step)) { S.qty[s.id] = s.step; changed = true; } });
    if (changed) cartEdited();
  }
  $('select-all').addEventListener('click', selectAll);
  function refocus(a, i) {
    var el = $('cat').querySelector('[data-act="' + a + '"][data-i="' + i + '"]');
    if (el && !el.disabled) el.focus(); else { var alt = $('cat').querySelector('[data-act="inc"][data-i="' + i + '"]'); if (alt) alt.focus(); }
  }
  function buy() {
    if (!items().length || S.submitted || S.scontoErr || ASSIST) return;
    S.configured = true;
    go(2);
  }
  $('confirm').addEventListener('click', buy);
  $('side-buy').addEventListener('click', buy);

  /* ---------- riepilogo laterale «Il tuo ordine»: gruppi funnel, capability singole, suggerimento e totali ---------- */
  var X_ICON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>';
  function lineLi(l, rm, tag, extra) {
    return '<li><div class="c"><strong>' + e(l.name) + (tag || '') + '</strong><small>' + D.num(l.qty) + ' unità × ' + D.unit2(l.unit) + ' €</small><span style="font-weight:600">' + D.eur2(l.amount) + '</span>' + (extra || '') + '</div>' + (rm || '') + '</li>';
  }
  function andList(list) { var last = list[list.length - 1] || ''; return list.length > 1 ? list.slice(0, -1).join(', ') + (/^[Ee]/.test(last) ? ' ed ' : ' e ') + last : list.join(''); }
  function renderSide() {
    var p = quote(), h = '';
    if (!p.lines.length) h += '<div class="cempty">Il carrello è vuoto.<br>Scegli funnel, capability e quantità, oppure ripristina una configurazione con il codice.</div>';
    var pr = S.pendingRemove;
    if (pr && group(pr.f)) {
      var cn = D.byId(pr.c).name, fn = D.funnelById(pr.f).name;
      h += '<div class="notice" role="alertdialog" aria-labelledby="rm-t" aria-describedby="rm-d" style="border-left-color:#B26A00" data-testid="conferma-rimozione"><span class="ic" style="background:#B26A00;color:#fff" aria-hidden="true">!</span><div class="b"><strong id="rm-t">Togliere ' + e(cn) + '?</strong><span id="rm-d">' + e(cn) + ' è inclusa nel funnel ' + e(fn) + '. Se la togli, il funnel non è più completo: le altre capability restano nel carrello come capability singole e lo sconto funnel non si applica.</span>' +
        '<div style="display:flex;gap:8px;margin-top:6px;flex-wrap:wrap"><button type="button" class="btn btn-p" id="rm-yes">Togli e rinuncia allo sconto</button><button type="button" class="btn btn-o" id="rm-no">Annulla</button></div></div></div>';
    }
    p.groups.forEach(function (g) {
      h += '<div class="fgroup" data-fgroup="' + e(g.id) + '"><div class="fgroup-h"><div><strong>' + e(g.name) + '</strong><small>Funnel · ' + g.lines.length + ' capability</small></div><span class="fdisc">−' + D.scontoFunnel + '%</span></div><ul class="citems">' +
        g.lines.map(function (l) {
          return l.opt ? lineLi(l, '<button type="button" class="rm" data-gopt="' + e(l.id) + '" data-f="' + e(g.id) + '" aria-label="Rimuovi ' + e(l.name) + '">×</button>', '<span class="tag-opt">Opzionale</span>') : lineLi(l);
        }).join('') + '</ul><div class="fgroup-f">' +
        g.missingOpt.map(function (c) { return '<button type="button" class="linkbtn" data-gadd="' + e(c) + '" data-f="' + e(g.id) + '">+ Aggiungi ' + e(D.byId(c).name) + ' (opzionale)</button>'; }).join('') +
        '<button type="button" class="linkbtn" data-frm="' + e(g.id) + '">Rimuovi il funnel</button></div></div>';
    });
    if (p.singles.length) {
      h += (p.groups.length ? '<p class="dz-lab" style="margin:4px 0 -4px">Capability singole</p>' : '') + '<ul class="citems" data-testid="capability-singole">' + p.singles.map(function (l) {
        var req = requiredBy(l.id);
        var extra = (l.funnel ? '<small class="tag-fun">Compone il funnel ' + e(D.funnelById(l.funnel).name) + '</small>' : '') + (req.length ? '<small>Necessario per ' + e(req.join(', ')) + '</small>' : '');
        return lineLi(l, req.length ? '' : '<button type="button" class="x" data-rm="' + l.id + '" aria-label="Rimuovi ' + e(l.name) + '">' + X_ICON + '</button>', '', extra);
      }).join('') + '</ul>';
    }
    var sg = p.suggestion;
    if (sg && !S.submitted) {
      var mn = D.byId(sg.missing).name;
      h += '<div class="notice" role="status" style="border-left-color:#0047BB;background:#F2F7FF" data-testid="suggerimento-funnel"><span class="ic" style="background:#0047BB;color:#fff" aria-hidden="true">%</span><div class="b"><strong>Ti manca una capability per lo sconto funnel</strong><span>Aggiungi ' + e(mn) + ': con ' + e(andList(sg.have.map(function (c) { return D.byId(c).name; }))) + ' completi il funnel ' + e(D.funnelById(sg.id).name) + ' e ottieni lo sconto funnel del ' + D.scontoFunnel + '%.</span><button type="button" class="btn btn-o" style="align-self:flex-start;margin-top:4px" data-sugg="' + e(sg.missing) + '">Aggiungi ' + e(mn) + '</button></div></div>';
    }
    var fRows = p.scontiFunnel.map(function (x) { return '<li class="disc" data-testid="riga-sconto-funnel"><span>' + e(D.SCONTO_FUNNEL) + ' · ' + e(x.name) + '</span><strong>−' + D.eur2(x.sconto) + '</strong></li>'; }).join('');
    var fNote = p.scontiFunnel.length ? 'Sconto funnel: ' + VE + '. ' : '';
    if (p.lines.length && S.sconto > 0 && ASSIST) {
      /* Modalità assistita: dettaglio per componente di listino, sconto e prezzo scontato (dopo lo sconto funnel). */
      var x = scontato(), pc = D.num(x.pct) + '%';
      if (fRows) h += '<ul class="kv"><li><span>Componente variabile di listino</span><strong>' + D.eur2(p.variabileListino) + '</strong></li>' + fRows + '</ul>';
      var row = function (label, c) { return '<tr><th scope="row">' + label + '</th><td>' + D.eur2(c.listino) + '</td><td>−' + D.eur2(c.sconto) + '</td><td><strong>' + D.eur2(c.netto) + '</strong></td></tr>'; };
      h += '<table class="sctbl" data-testid="table-sconto"><caption class="sr">Prezzo di listino, sconto del ' + pc + ' e prezzo scontato per componente</caption><thead><tr><th scope="col">Componente</th><th scope="col">Listino</th><th scope="col">Sconto ' + pc + '</th><th scope="col">Scontato</th></tr></thead><tbody>' +
        row(fRows ? 'Componente variabile dopo lo sconto funnel' : 'Componente variabile', x.variabile) + row('Fee di attivazione', x.fee) + row('Canone mensile del tenant', x.canone) +
        '</tbody><tfoot>' + row('Totale', x.totale) + '</tfoot></table>';
      h += '<p class="muted" style="margin:0;font-size:12px">' + fNote + 'Sconto sul prezzo complessivo, entro la soglia massima' + (fRows ? ', applicato dopo lo sconto funnel' : '') + '. Fee di attivazione e canone: valori segnaposto [DA DEFINIRE].</p>';
    } else if (p.lines.length) {
      h += '<ul class="kv"><li><span>Componente variabile</span><strong>' + D.eur2(p.variabileListino) + '</strong></li>' + fRows +
        (S.sconto > 0 ? '<li class="disc" data-testid="riga-codice-sconto"><span>Sconto ' + D.num(S.sconto) + '%</span><strong>−' + D.eur2(scontato().totale.sconto) + '</strong></li>' : '') +
        '<li><span>Fee di attivazione</span><strong>' + D.eur2(p.fee) + '</strong></li><li><span>Canone mensile del tenant</span><strong>' + D.eur2(p.canone) + '</strong></li></ul>';
      h += '<p class="muted" style="margin:0;font-size:12px">' + fNote + 'Fee di attivazione e canone: valori segnaposto [DA DEFINIRE].</p>';
    }
    h += '<div class="tot"><span class="muted" style="font-size:14px">' + (S.sconto > 0 && p.lines.length ? 'Totale scontato' : 'Totale') + ', IVA esclusa</span><strong data-testid="totale-ordine">' + D.eur2(total()) + '</strong></div>';
    h += '<p class="muted" style="margin:0;font-size:12px">Durata 12 mesi dall\'attivazione. Nessun addebito in questa fase: dopo le verifiche scegli come pagare la prima fattura.</p>';
    $('side-body').innerHTML = h;
  }
  $('side').addEventListener('click', function (ev) {
    if (S.submitted) return;
    var t = ev.target, b;
    if (t.closest('#rm-yes')) { var pr = S.pendingRemove; if (pr) { dissolve(pr.f, pr.c); cartEdited(); $('t1').focus(); } return; }
    if (t.closest('#rm-no')) { S.pendingRemove = null; render(); $('t1').focus(); return; }
    if ((b = t.closest('[data-gopt]'))) { if (groupAct('rm', b.dataset.f, b.dataset.gopt)) { cartEdited(); $('t1').focus(); } return; }
    if ((b = t.closest('[data-gadd]'))) { if (groupAct('add', b.dataset.f, b.dataset.gadd)) cartEdited(); return; }
    if ((b = t.closest('[data-frm]'))) { if (groupAct('remove-funnel', b.dataset.frm)) { cartEdited(); $('t1').focus(); } return; }
    if ((b = t.closest('[data-sugg]'))) { addWithDeps(b.dataset.sugg); cartEdited(); return; }
    b = t.closest('[data-rm]'); if (!b) return;
    var k = b.dataset.rm;
    if (requiredBy(k).length) return;
    delete S.qty[k];
    cartEdited();
    var next = $('side').querySelector('[data-rm]'); (next || $('t1')).focus();
  });

  /* ---------- passo 2: accesso con il sistema di Postel (simulato in V-06) ---------- */
  function renderAccess() {
    var a = account(), el = $('sacc'), ext = '<p class="acc-ext"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg><span>Si apre il sistema di accesso di Postel, esterno alla Digital Trust Platform. Nel prototipo è simulato. Non sono richiesti SPID né CIE.</span></p>';
    if (!a) {
      el.innerHTML = '<div><h1 id="ta" tabindex="-1">Accedi o registrati per continuare</h1><p class="lead">Per concludere l\'acquisto serve un account MyPoste Business. Accedi con le tue credenziali oppure registrati: si apre il sistema di accesso di Postel e, al termine, torni qui con i dati dell\'azienda e del legale rappresentante già compilati.</p></div>' +
        '<div class="acc-opts"><div class="acc-opt"><h2>Hai già un account MyPoste Business</h2><p>Accedi con indirizzo e-mail e password. Usiamo i dati del tuo account per compilare il modulo.</p><a class="btn btn-p" href="' + ACCESS_PAGE + '" id="acc-login" data-testid="link-accedi-postel">Accedi</a></div>' +
        '<div class="acc-opt"><h2>Non hai ancora un account</h2><p>Registrati con i dati dell\'azienda e i tuoi: servono una volta sola e li ritroverai nel passo successivo.</p><a class="btn btn-l" href="' + ACCESS_PAGE + '#registrati" id="acc-register" data-testid="link-registrati-postel">Registrati</a></div></div>' + ext +
        '<div class="actions"><button type="button" class="btn btn-o" data-go="1">Indietro ai servizi</button></div>';
      return;
    }
    var ini = ((a.nome || '').charAt(0) + (a.cognome || '').charAt(0)).toUpperCase() || '?';
    el.innerHTML = '<div><h1 id="ta" tabindex="-1">Accesso effettuato</h1><p class="lead">Hai effettuato l\'accesso con il tuo account MyPoste Business. Puoi proseguire con i dati dell\'azienda e del legale rappresentante.</p></div>' +
      '<div class="acc-who" data-testid="box-account"><span class="acc-ava" aria-hidden="true">' + e(ini) + '</span><div class="n"><strong>' + e((a.nome || '') + ' ' + (a.cognome || '')) + '</strong><small>' + e(a.email) + (a.azienda && a.azienda.ragione ? ' · ' + e(a.azienda.ragione) : '') + '</small></div><button type="button" class="btn btn-o" id="acc-out">Esci e usa un altro account</button></div>' +
      '<div class="okbox" role="status"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg><span>Abbiamo riportato nel modulo dei dati le informazioni del tuo account: controllale e completale nel passo successivo. Le credenziali restano quelle del tuo account MyPoste Business e non vengono chieste di nuovo.</span></div>' +
      '<div class="actions"><button type="button" class="btn btn-o" data-go="1">Indietro ai servizi</button><button type="button" class="btn btn-p btn-lg" data-go="3" id="acc-continue">Continua con i dati</button></div>';
    $('acc-out').onclick = function () {
      var st = session(); if (st) { try { st.removeItem(ACCOUNT_KEY); } catch (x) {} }
      clearAccountData(); render(); $('ta').focus();
    };
  }

  /* ---------- passo 4: contratto ---------- */
  function size(b) { return b < 1024 * 1024 ? (b / 1024).toFixed(0) + ' KB' : (b / 1024 / 1024).toFixed(1).replace('.', ',') + ' MB'; }
  function ready() { return S.downloaded && !!S.file && S.acks.every(Boolean); }
  function ackTexts() {
    return [
      'Dichiaro di essere il legale rappresentante di ' + S.data.ragione + ' indicato nel contratto. Il primo acquisto può essere concluso solo dal legale rappresentante.',
      'Confermo che il file caricato è il contratto generato per questa richiesta, firmato da me con la mia firma digitale.',
      'Prendo atto che l\'attivazione non è immediata: dopo le verifiche automatiche della firma e dei dati scelgo come pagare la prima fattura, e l\'area clienti con i servizi si attiva al pagamento.'
    ];
  }
  function verifPost() {
    var list = [
      { t: 'Firma digitale valida', s: 'Certificato di firma valido alla data della firma', ok: true },
      { t: 'Firmatario corrispondente al legale rappresentante indicato', s: 'Confronto con i dati inseriti', ok: true }
    ];
    if (S.data && S.data.registro === 'no') list.push({ t: 'Corrispondenza tra codice fiscale del titolare e partita IVA', s: 'Per chi non è iscritto al Registro delle imprese', ok: true });
    else list.push({ t: 'Poteri di rappresentanza', s: 'Visura camerale dal Registro delle imprese', ok: true });
    return list;
  }
  function renderContract() {
    if (S.submitted) {
      $('s3-head').innerHTML = '<h1 id="t3" tabindex="-1">Verifica del contratto firmato</h1><p class="lead">Abbiamo ricevuto il contratto firmato (richiesta <strong>' + e(S.ref) + '</strong>).</p>';
      $('contract').innerHTML = verifHtml(verifPost()) + '<div class="demo" role="note" style="margin-top:12px"><span>Nel prototipo le verifiche sono simulate: nessun file è stato caricato o controllato.</span></div>';
      $('s3-actions').innerHTML = '<span></span><button type="button" class="btn btn-p btn-lg" data-go="5" id="to-pay">Continua con il pagamento</button>';
      return;
    }
    if (!S.contract) { $('contract').innerHTML = ''; return; }
    var c = S.contract, h = '';
    h += '<div class="okbox" role="status"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg><span>Verifiche prima del contratto superate: codice fiscale e partita IVA.</span></div>';
    if (S.invalidNote) h += '<div class="info" role="status">I dati o la configurazione sono cambiati: abbiamo generato un nuovo contratto. Scaricalo di nuovo e carica la versione firmata aggiornata.</div>';
    h += '<div class="task' + (S.downloaded ? ' ok' : '') + '"><span class="dot" aria-hidden="true">' + (S.downloaded ? '✓' : '1') + '</span><div class="b"><h2>Scarica il contratto</h2><p>Riferimento <strong>' + c.id + '</strong> · ' + items().length + (items().length === 1 ? ' capability configurata' : ' capability configurate') + (S.funnels.length ? ' (' + S.funnels.length + ' funnel)' : '') + ' · ' + D.eur(total()) + ' IVA esclusa' + (quote().scontoFunnel > 0 ? ', con sconto funnel ' + D.scontoFunnel + '% (' + VE + ')' : '') + (S.sconto > 0 ? (quote().scontoFunnel > 0 ? ' e' : ',') + ' con sconto del ' + D.num(S.sconto) + '% sul prezzo complessivo' : '') + '. Formato: <strong>PDF</strong>, scaricabile direttamente. Prototipo dimostrativo senza valore legale; termini da approvare, nessuna firma o attivazione reale.</p><div><button type="button" class="btn ' + (S.downloaded ? 'btn-o' : 'btn-p') + '" id="dl"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 3v12m0 0 5-5m-5 5-5-5M4 21h16"/></svg>' + (S.downloaded ? 'Scarica di nuovo (PDF)' : 'Scarica il contratto (PDF)') + '</button></div>' + (S.downloadErr ? '<p role="alert">' + e(S.downloadErr) + '</p>' : '') + '</div></div>';
    h += '<div class="task' + (S.file ? ' ok' : '') + '"><span class="dot" aria-hidden="true">' + (S.file ? '✓' : '2') + '</span><div class="b"><h2>Firma e carica il contratto firmato</h2><p>Firma il contratto con la firma digitale del legale rappresentante, fuori da questa pagina, poi caricalo come allegato in formato PDF o P7M. Massimo 10 MB.</p>' +
      '<input type="file" id="file" accept=".pdf,.p7m,application/pdf,application/pkcs7-mime" class="sr" aria-describedby="file-h"' + (S.downloaded ? '' : ' disabled') + '>' +
      (!S.downloaded ? '<p id="file-h" class="muted" style="font-size:13px">Scarica prima il contratto per poter caricare il file firmato.</p>' :
        S.file ? '<div class="file"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#B42318" stroke-width="1.6" aria-hidden="true"><path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z M14 3v5h5"/></svg><div class="n">' + e(S.file.name) + '<small>' + (/\.p7m$/i.test(S.file.name) ? 'P7M' : 'PDF') + ' · ' + size(S.file.size) + ' · tenuto solo in memoria, non caricato</small></div><button type="button" class="btn btn-o" id="replace">Sostituisci</button><button type="button" class="btn btn-o" id="rmfile">Rimuovi</button></div><span id="file-h" class="sr">File caricato</span>' :
        '<label for="file" class="drop" id="drop"><strong style="color:#0047BB">Scegli il contratto firmato</strong><br><span class="muted" style="font-size:13px" id="file-h">oppure trascinalo qui · PDF o P7M, massimo 10 MB</span></label>') +
      (S.fileErr ? '<div class="ferr" role="alert">' + e(S.fileErr) + '</div>' : '') + '</div></div>';
    h += '<fieldset class="task"><span class="dot" aria-hidden="true">3</span><div class="b"><legend style="font-size:16px;margin:0">Conferme del legale rappresentante</legend>' +
      ackTexts().map(function (t, i) {
        return '<label class="chk"><input type="checkbox" data-ack="' + i + '"' + (S.acks[i] ? ' checked' : '') + '><span>' + e(t) + '</span></label>';
      }).join('') + '</div></fieldset>';
    var miss = [];
    if (!S.downloaded) miss.push('scarica il contratto'); if (!S.file) miss.push('carica il contratto firmato'); if (!S.acks.every(Boolean)) miss.push('seleziona le conferme');
    h += '<p id="sub-h" class="muted" style="margin:0;font-size:13px" aria-live="polite">' + (miss.length ? 'Per inviare: ' + miss.join(', ') + '.' : 'Tutto pronto per l\'invio.') + '</p>';
    $('contract').innerHTML = h;
    $('submit').disabled = !ready();
    $('submit').setAttribute('aria-describedby', 'sub-h');
    wireContract();
  }
  function setFile(f) {
    S.fileErr = '';
    if (!f) return;
    S.file = null;
    S.acks = [false, false, false];
    var isPdf = /\.pdf$/i.test(f.name) && (!f.type || f.type === 'application/pdf' || f.type === 'application/octet-stream');
    var isP7m = /\.p7m$/i.test(f.name) && (!f.type || /^application\/(x-)?pkcs7-mime$/.test(f.type) || f.type === 'application/octet-stream');
    if (!isPdf && !isP7m) S.fileErr = 'Il file "' + f.name + '" non è un PDF o un P7M. Carica il contratto firmato in uno di questi formati.';
    else if (f.size === 0) S.fileErr = 'Il file selezionato è vuoto.';
    else if (f.size > MAX) S.fileErr = 'Il file pesa ' + size(f.size) + ': il limite è 10 MB.';
    else S.file = { name: f.name, size: f.size, ref: f };
    render(); var t = $('replace') || $('drop'); if (t) t.focus();
  }
  function wireContract() {
    var dl = $('dl');
    if (dl) dl.onclick = function () {
      var url, a;
      try {
        var blob = window.DTPContractPDF({ data: S.data, contract: S.contract, config: S.qty, funnels: S.funnels, sconto: S.sconto });
        url = URL.createObjectURL(blob);
        a = document.createElement('a'); a.href = url; a.download = 'contratto-' + S.contract.id + '.pdf';
        document.body.appendChild(a); a.click();
        S.downloaded = true; S.downloadErr = ''; S.invalidNote = false;
      } catch (err) {
        S.downloadErr = 'Impossibile generare o scaricare il PDF. Ricarica la pagina e riprova.';
      } finally {
        if (a) a.remove();
        if (url) setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
      }
      render(); $('dl').focus();
    };
    var fi = $('file');
    if (fi) fi.onchange = function () { setFile(fi.files[0]); };
    var rp = $('replace'); if (rp) rp.onclick = function () { fi.click(); };
    var rm = $('rmfile'); if (rm) rm.onclick = function () { S.file = null; S.fileErr = ''; render(); var d = $('drop'); if (d) d.focus(); };
    var dr = $('drop');
    if (dr) {
      dr.tabIndex = 0;
      dr.onkeydown = function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); fi.click(); } };
      dr.ondragover = function (ev) { ev.preventDefault(); dr.classList.add('over'); };
      dr.ondragleave = function () { dr.classList.remove('over'); };
      dr.ondrop = function (ev) { ev.preventDefault(); dr.classList.remove('over'); if (ev.dataTransfer.files.length > 1) { S.fileErr = 'Carica un solo file.'; render(); return; } setFile(ev.dataTransfer.files[0]); };
    }
    Array.prototype.forEach.call($('contract').querySelectorAll('[data-ack]'), function (cb) {
      cb.onchange = function () { S.acks[+cb.dataset.ack] = cb.checked; var i = cb.dataset.ack; render(); $('contract').querySelector('[data-ack="' + i + '"]').focus(); };
    });
  }
  $('submit').addEventListener('click', function () {
    if (ASSIST || S.submitted || !ready() || !canGo(4)) return;
    S.submitted = true;
    S.ref = 'RA-' + String(Math.floor(1000000 + Math.random() * 9000000));
    S.file = { name: S.file.name, size: S.file.size };
    lockInputs();
    render();
    $('t3').focus();
  });
  function lockInputs() { Array.prototype.forEach.call(document.querySelectorAll('#f1 input, #code-in, #coupon-in'), function (i) { i.disabled = true; }); }

  /* ---------- passo 5: riepilogo e pagamento ---------- */
  /* Prima fattura: funnel con le loro capability, capability singole, sconti funnel e codice sconto. */
  function invoice() {
    var p = quote(), x = D.applySconto(p, S.sconto), lines = p.lines.length;
    var imp = x.totale.netto, iva = Math.round(imp * IVA) / 100;
    return { num: INVOICE, ref: S.ref, lines: lines, variabile: p.variabileListino, fee: x.fee.listino, canone: x.canone.listino,
      funnels: p.groups.map(function (g) { return { name: g.name, caps: g.lines.map(function (l) { return l.name; }) }; }),
      singole: p.singles.map(function (l) { return l.name; }),
      scontiFunnel: p.scontiFunnel.map(function (s) { return { name: s.name, sconto: s.sconto }; }),
      pct: S.sconto, sconto: x.totale.sconto, imponibile: imp, iva: iva, totale: Math.round((imp + iva) * 100) / 100,
      titolare: S.data ? S.data.nome + ' ' + S.data.cognome : '', email: S.data ? S.data.email : '' };
  }
  function recapHtml(f) {
    return '<div class="recap" data-testid="recap-fattura"><h2>Prima fattura · ' + e(f.num) + '</h2><ul class="kv">' +
      (f.funnels || []).map(function (g) { return '<li data-testid="fattura-funnel"><span>Funnel ' + e(g.name) + ': ' + e(g.caps.join(', ')) + '</span></li>'; }).join('') +
      ((f.singole || []).length ? '<li data-testid="fattura-singole"><span>Capability singole: ' + e(f.singole.join(', ')) + '</span></li>' : '') +
      '<li><span>Componente variabile (' + f.lines + ' capability)</span><strong>' + D.eur(f.variabile) + '</strong></li>' +
      (f.scontiFunnel || []).map(function (s) { return '<li class="disc"><span>' + e(D.SCONTO_FUNNEL) + ' · ' + e(s.name) + '</span><strong>−' + D.eur(s.sconto) + '</strong></li>'; }).join('') +
      (f.pct > 0 ? '<li class="disc"><span>Sconto ' + D.num(f.pct) + '%</span><strong>−' + D.eur(f.sconto) + '</strong></li>' : '') +
      '<li><span>Fee di attivazione</span><strong>' + D.eur(f.fee) + '</strong></li>' +
      '<li><span>Canone mensile del tenant</span><strong>' + D.eur(f.canone) + '</strong></li>' +
      '<li><span>Imponibile</span><strong>' + D.eur(f.imponibile) + '</strong></li><li><span>IVA ' + IVA + '%</span><strong>' + D.eur(f.iva) + '</strong></li></ul>' +
      '<div class="tot"><span class="muted" style="font-size:14px">Totale da pagare</span><strong>' + D.eur(f.totale) + '</strong></div>' +
      '<p class="muted" style="margin:0;font-size:12px">Importi di esempio' + ((f.scontiFunnel || []).length ? '; sconto funnel: ' + VE : '') + '. Composizione della prima fattura: [DA DEFINIRE]. Valori di fee e canone: [DA DEFINIRE]. Riferimento richiesta ' + e(f.ref) + '.</p></div>';
  }
  function causale(f) { return 'DTP ' + f.ref + ' ' + f.num; }
  function tl(list) {
    return '<ol class="tl">' + list.map(function (x, i) { return '<li' + (x[0] ? ' class="ok"' : '') + '><span class="dot" aria-hidden="true">' + (x[0] ? '✓' : i + 1) + '</span><div>' + x[1] + '<small>' + x[2] + '</small></div></li>'; }).join('') + '</ol>';
  }
  function timeline() {
    var f = invoice(), ora = S.pay !== 'dopo';
    return tl([
      [true, 'Richiesta inviata e verifiche superate', 'Contratto ' + e(S.contract.id) + ' e file firmato ' + e(S.file.name) + ': firma digitale, firmatario e ' + (S.data.registro === 'no' ? 'corrispondenza tra codice fiscale e partita IVA' : 'poteri di rappresentanza dalla visura camerale') + ' verificati in automatico.'],
      [true, 'E-mail con l’esito e la prima fattura', 'Inviata a ' + e(f.email) + ' con l’esito delle verifiche e la fattura ' + e(f.num) + '.'],
      [S.paid, S.paid ? 'Pagamento ricevuto' : ora ? 'Pagamento con «Paga ora»' : 'Pagamento con bonifico', ora ? 'Con il sistema di pagamento di Postel. Nessun addebito automatico.' : 'Dal tuo conto, con la causale ' + e(causale(f)) + ', entro 60 giorni (valore d’esempio).'],
      [false, 'E-mail di conferma con contratto e attivazione dell’area clienti', 'Ricevuto il pagamento, ti confermiamo il pagamento, ti inviamo il contratto e abilitiamo il tenant con i servizi. La durata di 12 mesi decorre dall’attivazione.'],
      [false, 'Primo accesso', 'Accedi con le credenziali del tuo account MyPoste Business ed entri direttamente nella homepage dell’area clienti.']
    ]);
  }
  function renderPay() {
    var el = $('spay'), f = invoice();
    if (S.paid) { el.innerHTML = ''; return; }
    if (S.pay === 'dopo') {
      var dec = S.decaduta;
      el.innerHTML = '<div><h1 id="tp" tabindex="-1">Coordinate per il bonifico</h1><p class="lead">Usa esattamente questa causale: ci permette di collegare il pagamento alla tua richiesta. Le stesse informazioni sono nell\'e-mail con la prima fattura.</p></div>' +
        '<div class="selall" role="group" aria-label="Vista dimostrativa della richiesta"><span class="hint" style="margin-right:4px">Vista dimostrativa:</span>' +
        [['attesa', 'Richiesta in attesa del bonifico'], ['decaduta', 'Richiesta decaduta']].map(function (m) {
          var on = m[0] === 'decaduta' ? dec : !dec;
          return '<button type="button" class="chip" data-vista="' + m[0] + '" aria-pressed="' + on + '">' + m[1] + '</button>';
        }).join(' ') + '</div>' +
        (dec ? '<div class="notice off-n" role="status" data-testid="notice-decaduta"><span class="ic" aria-hidden="true">■</span><div class="b"><strong>Richiesta di attivazione decaduta</strong><p>La prima fattura non è stata pagata entro 60 giorni (valore d\'esempio): la richiesta ' + e(f.ref) + ' è decaduta e i dati raccolti sono stati cancellati. Puoi avviare un nuovo acquisto.</p><div class="acts"><button type="button" class="btn btn-p" id="new-purchase" style="min-height:36px;padding:0 16px">Nuovo acquisto</button></div></div></div>' :
          '<dl class="iban" data-testid="iban">' +
          '<div><dt>Beneficiario</dt><dd>Postel</dd><span></span></div>' +
          '<div><dt>IBAN</dt><dd class="mono" id="iban-v">[IBAN POSTEL]</dd><button type="button" data-copy="iban-v">Copia</button></div>' +
          '<div><dt>Causale</dt><dd class="mono" id="causale-v">' + e(causale(f)) + '</dd><button type="button" data-copy="causale-v">Copia</button></div>' +
          '<div><dt>Importo</dt><dd id="importo-v">' + D.eur(f.totale) + '</dd><button type="button" data-copy="importo-v">Copia</button></div></dl>' +
          '<div class="deadline"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 8v5M12 16h.01"/></svg><span>Paga entro <strong>60 giorni</strong> (valore d\'esempio): dopo questo termine la richiesta decade e i dati raccolti vengono cancellati.</span></div>' +
          timeline()) +
        '<div class="actions">' + (dec ? '<span></span>' : '<button type="button" class="btn btn-o" id="pay-change">Cambia modalità di pagamento</button>') + '<a class="btn btn-o" href="vetrina-V01-catalogo.html">Torna alla vetrina</a></div>';
      Array.prototype.forEach.call(el.querySelectorAll('[data-vista]'), function (b) { b.onclick = function () { S.decaduta = b.dataset.vista === 'decaduta'; render(); }; });
      Array.prototype.forEach.call(el.querySelectorAll('[data-copy]'), function (b) {
        b.onclick = function () {
          var v = $(b.dataset.copy).textContent, fail = function () { b.textContent = 'Non riuscita'; };
          try { navigator.clipboard.writeText(v).then(function () { b.textContent = 'Copiato'; }, fail); } catch (x) { fail(); }
        };
      });
      var ch = $('pay-change'); if (ch) ch.onclick = function () { S.pay = null; render(); $('tp').focus(); };
      var np = $('new-purchase'); if (np) np.onclick = newPurchase;
      return;
    }
    var ora = S.payChoice !== 'dopo';
    el.innerHTML = '<div><span class="badge" style="background:var(--ok-l);color:var(--ok-d)">Verifiche superate</span><h1 id="tp" tabindex="-1" style="margin-top:10px">Riepilogo e pagamento</h1><p class="lead">Firma e dati sono stati verificati. Ti abbiamo inviato via e-mail l\'esito e la prima fattura. Scegli come pagarla: l\'area clienti si attiva quando il pagamento è confermato.</p></div>' +
      '<div class="pay-grid">' + recapHtml(f) + '<div style="display:flex;flex-direction:column;gap:14px">' +
      '<fieldset class="choices"><legend>Come vuoi pagare?</legend>' +
      '<label class="choice"><span class="tag">Attivazione più rapida</span><input type="radio" name="pay" value="ora"' + (ora ? ' checked' : '') + '><span class="b"><b>Paga ora</b><span>Paghi subito con il sistema di pagamento di Postel. L\'area clienti si attiva appena il pagamento è confermato.</span></span></label>' +
      '<label class="choice"><input type="radio" name="pay" value="dopo"' + (ora ? '' : ' checked') + '><span class="b"><b>Paga dopo, con bonifico</b><span>Ricevi IBAN e causale. L\'area clienti si attiva quando il bonifico risulta incassato.</span></span></label></fieldset>' +
      (ora ? '<a class="btn btn-p btn-lg" href="' + PAY_PAGE + '" id="pay-now" data-testid="link-paga-ora">Vai al pagamento · ' + D.eur(f.totale) + '</a><p class="acc-ext"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg><span>Si apre il sistema di pagamento di Postel, esterno alla Digital Trust Platform. Nel prototipo è simulato.</span></p>'
        : '<button type="button" class="btn btn-p btn-lg" id="pay-later">Paga con bonifico · ' + D.eur(f.totale) + '</button>') +
      '</div></div>';
    Array.prototype.forEach.call(el.querySelectorAll('input[name="pay"]'), function (r) { r.onchange = function () { S.payChoice = r.value; render(); el.querySelector('input[name="pay"]:checked').focus(); }; });
    var pl = $('pay-later'); if (pl) pl.onclick = function () { S.pay = 'dopo'; S.decaduta = false; render(); $('tp').focus(); };
    var pn = $('pay-now'); if (pn) pn.onclick = function () { S.pay = 'ora'; saveDraft(); };
  }
  function newPurchase() {
    var st = session(); if (st) { try { st.removeItem(DRAFT_KEY); } catch (x) {} }
    window.location.assign('vetrina-V02-contratto.html');
  }

  /* ---------- stato finale (pagamento ricevuto) e dialogo ---------- */
  function renderDone() {
    var el = $('done');
    if (!S.paid) { el.hidden = true; return; }
    el.hidden = false;
    el.innerHTML = '<div><span class="badge" style="background:var(--ok-l);color:var(--ok-d)">Pagamento ricevuto</span><h1 id="t4" tabindex="-1" style="margin-top:10px">Pagamento ricevuto, attivazione in corso</h1><p class="lead">Riceverai l\'e-mail di conferma con il contratto e l\'attivazione dell\'area clienti: da quel momento accedi con le credenziali del tuo account MyPoste Business. Riferimento <strong>' + e(S.ref) + '</strong> · ' + e(S.data.ragione) + '</p></div>' + timeline() +
      '<div class="demo" role="note"><span>Nel prototipo nessun file è stato caricato, nessuna e-mail è stata inviata, nessuna verifica è stata eseguita e nessun pagamento è stato addebitato.</span></div>' +
      '<div class="actions" style="justify-content:flex-start"><button type="button" class="btn btn-o" id="reopen">Rivedi la conferma</button><a class="btn btn-o" href="vetrina-V01-catalogo.html">Torna alla vetrina</a></div>';
    $('reopen').onclick = openDialog;
  }
  function openDialog() {
    var root = $('dlg-root');
    root.innerHTML = '<div class="scrim" id="scrim"><div class="dlg" role="dialog" aria-modal="true" aria-labelledby="dlg-t" aria-describedby="dlg-d"><div style="display:flex;justify-content:space-between;gap:12px;align-items:flex-start"><div><span class="badge" style="background:var(--ok-l);color:var(--ok-d)">Pagamento ricevuto</span><h2 id="dlg-t" style="margin-top:10px">Grazie, abbiamo ricevuto il pagamento</h2></div><button type="button" class="x" id="dlg-x" aria-label="Chiudi"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg></button></div>' +
      '<p id="dlg-d" style="margin:0;font-size:14px;color:#3A424C">Il pagamento della prima fattura per la richiesta ' + e(S.ref) + ' è stato registrato. Riceverai l\'e-mail di conferma con il contratto e l\'attivazione dell\'area clienti; poi accedi con le credenziali del tuo account MyPoste Business ed entri direttamente nella homepage.</p>' + timeline() +
      '<div class="demo" role="note"><span><strong>Demo:</strong> nessun caricamento, invio di e-mail, verifica o pagamento è stato eseguito.</span></div><button type="button" class="btn btn-p" id="dlg-ok">Ho capito</button></div></div>';
    var dlg = root.querySelector('.dlg');
    function close() { root.innerHTML = ''; document.removeEventListener('keydown', key); var t = $('t4'); if (t) t.focus(); }
    function key(ev) {
      if (ev.key === 'Escape') { ev.preventDefault(); close(); }
      if (ev.key === 'Tab') {
        var f = dlg.querySelectorAll('button'), first = f[0], last = f[f.length - 1];
        if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus(); }
        else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus(); }
      }
    }
    document.addEventListener('keydown', key);
    $('dlg-x').onclick = close; $('dlg-ok').onclick = close;
    $('scrim').onclick = function (ev) { if (ev.target.id === 'scrim') close(); };
    $('dlg-ok').focus();
  }

  /* ---------- modalità assistita: banda e sconto; il percorso del commerciale si ferma alla configurazione ---------- */
  function setScontoMsg() {
    $('sconto').setAttribute('aria-invalid', S.scontoErr ? 'true' : 'false');
    $('sconto-e').textContent = S.scontoErr;
    $('sconto-h').textContent = 'Soglia massima ' + D.num(D.sogliaSconto) + '%: valore dimostrativo, ' + D.SOGLIA_SCONTO_STATO + '. Lo sconto si applica a componente variabile (dopo l’eventuale sconto funnel), fee di attivazione e canone mensile del tenant; oltre la soglia il sistema blocca.';
    $('sconto').setAttribute('aria-describedby', 'sconto-h' + (S.scontoErr ? ' sconto-e' : ''));
  }
  if (ASSIST) {
    var band = $('assist-band');
    band.innerHTML = '<strong>Modalità assistita · commerciale ' + e(COMMERCIALE) + '</strong>' +
      '<span>' + (CLIENTE ? 'Per <b>' + e(CLIENTE) + '</b>' + (/\.$/.test(CLIENTE) ? ' ' : '. ') : '') + 'In modalità assistita prepari la configurazione e lo sconto; accesso, dati, contratto e pagamento li completa il legale rappresentante. Scegli funnel, capability e quantità, applichi uno sconto entro la soglia e generi due codici da consegnargli: il codice di configurazione, con solo funnel, capability e quantità, e il codice sconto, valido solo per quella configurazione. Non inserisci dati, non carichi il contratto firmato e non invii la richiesta.</span>' +
      '<span><a href="postel-O2-portafoglio.html">Torna a Portafoglio e contratti</a></span>';
    band.hidden = false;
    $('discount-box').hidden = false;
    /* Nessun dato in modalità assistita: il modulo dei dati resta vuoto e non raggiungibile. */
    FIELDS.forEach(function (f) { $(f).value = ''; $(f).disabled = true; });
    ['registro-si', 'registro-no'].forEach(function (id) { $(id).disabled = true; });
    $('demo-prefill').hidden = true; $('demo-fill-box').hidden = true;
    $('confirm').hidden = true;
    $('side-buy').hidden = true;
    $('gen-code').className = 'btn btn-p btn-lg';
    $('gen-code').textContent = 'Genera codice di configurazione';
    $('side-gen').className = 'btn btn-p btn-lg';
    setScontoMsg();
    $('sconto').addEventListener('input', function () {
      var r = D.checkSconto($('sconto').value);
      S.sconto = r.value; S.scontoErr = r.error;
      setScontoMsg();
      cartChanged();
    });
  }

  /* ---------- render ---------- */
  function render() {
    if (!canGo(S.step)) {
      S.step = S.submitted ? 4 : [4, 3, 2].filter(canGo)[0] || 1;
    }
    var a = account();
    /* Al rientro dal sistema di accesso: i dati dell'account vanno nel modulo, una volta per account. */
    if (a && !ASSIST && S.prefillFor !== a.email && !S.submitted) prefillFromAccount(a);
    renderStepper();
    var main = !S.paid;
    $('s1').hidden = !main || S.step !== 1;
    $('sacc').hidden = !main || S.step !== 2;
    $('s2').hidden = !main || S.step !== 3;
    $('s3').hidden = !main || S.step !== 4;
    $('spay').hidden = !main || S.step !== 5;
    var showCart = S.step === 1 && main;
    $('side').hidden = !showCart;
    $('activation-layout').classList.toggle('layout-single', !showCart);
    if (S.step === 1 && main) { renderCat(); renderSide(); renderCoupon(); }
    renderCode();
    if (S.step === 2 && main) renderAccess();
    if (S.step === 3 && main) { renderPrefill(); renderVerifPre(); }
    if (S.step === 4 && main) renderContract();
    if (S.step === 5 && main) renderPay();
    renderDone();
    saveDraft();
  }
  /* Da «Acquista» nella scheda V-04: ?servizio=<id> apre la configurazione con quella capability nel carrello alla quantità
     minima (le capability richieste entrano come sempre, con il messaggio esplicativo); ?funnel=<id> con il funnel nel carrello,
     capability incluse e opzionali alla quantità minima. Un identificativo sconosciuto o Prossimamente è ignorato.
     Convive con la modalità assistita (?cliente=); un codice di configurazione inserito poi sostituisce il carrello.
     Una bozza già presente in questa scheda (rientro da accesso o pagamento) ha la precedenza. */
  var resumed = loadDraft();
  if (!resumed) {
    var PRESEL = '';
    try { PRESEL = (new URLSearchParams(window.location.search).get('servizio') || '').trim(); } catch (x) {}
    if (PRESEL && D.services.indexOf(D.byId(PRESEL)) >= 0) addWithDeps(PRESEL);
    var PREF = '';
    try { PREF = (new URLSearchParams(window.location.search).get('funnel') || '').trim(); } catch (x) {}
    if (PREF) addFunnel(PREF);
  }
  if (S.submitted) lockInputs();
  render();
  if (S.paid && !S.dialogSeen) { S.dialogSeen = true; saveDraft(); openDialog(); }
})();
