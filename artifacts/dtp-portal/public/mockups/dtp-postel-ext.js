/* Sistemi esterni di Postel simulati nel prototipo: accesso e registrazione (V-06), pagamento (V-07).
   Comunicano con il percorso di attivazione V-02 solo attraverso sessionStorage di questa scheda:
   - "dtp-demo-account"   -> account simulato (dati anagrafici e dell'azienda), MAI la password;
   - "dtp-demo-v02-bozza" -> bozza di V-02: V-07 legge la prima fattura e registra l'esito del pagamento.
   Nessun account viene creato, nessun pagamento viene addebitato. */
(function () {
  'use strict';
  var ACCOUNT_KEY = 'dtp-demo-account', DRAFT_KEY = 'dtp-demo-v02-bozza', BACK = 'vetrina-V02-contratto.html';
  var $ = function (id) { return document.getElementById(id); };
  function store() { try { var s = window.sessionStorage; if (s && typeof s.getItem === 'function') return s; } catch (x) {} return null; }
  function readJSON(key) { var s = store(); if (!s) return null; try { return JSON.parse(s.getItem(key) || 'null'); } catch (x) { return null; } }
  function writeJSON(key, v) { var s = store(); if (!s) return false; try { s.setItem(key, JSON.stringify(v)); return true; } catch (x) { return false; } }
  /* Sostituibile nei test. */
  window.DTPPostelExt = { navigate: function (url) { window.location.assign(url); } };
  function back() { window.DTPPostelExt.navigate(BACK); }
  function setErr(id, msg) {
    var el = $(id); if (!el) return;
    el.setAttribute('aria-invalid', msg ? 'true' : 'false');
    var er = $(id + '-e'); if (er) er.textContent = msg || '';
    var d = (el.getAttribute('aria-describedby') || '').split(' ').filter(function (x) { return x && x !== id + '-e'; });
    if (msg) d.push(id + '-e');
    if (d.length) el.setAttribute('aria-describedby', d.join(' ')); else el.removeAttribute('aria-describedby');
  }
  function val(id) { return ($(id).value || '').trim(); }
  var EM = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  var CF = /^[A-Z]{6}[0-9LMNPQRSTUV]{2}[ABCDEHLMPRST][0-9LMNPQRSTUV]{2}[A-Z][0-9LMNPQRSTUV]{3}[A-Z]$/;
  function firstInvalid(form) { var f = form.querySelector('[aria-invalid="true"]'); if (f) f.focus(); }

  /* ---------- V-06 · accesso e registrazione ---------- */
  function initAccesso() {
    var ta = $('tab-a'), tr = $('tab-r'), pa = $('pan-a'), pr = $('pan-r'), t = $('pa-t');
    function show(reg) {
      ta.setAttribute('aria-selected', !reg); tr.setAttribute('aria-selected', reg);
      pa.hidden = reg; pr.hidden = !reg;
      t.textContent = reg ? 'Crea il tuo account Postel' : 'Accedi al tuo account Postel';
    }
    ta.onclick = function () { show(false); };
    tr.onclick = function () { show(true); };
    if (window.location.hash === '#registrati') show(true);
    /* Accedi: si usa l'account di esempio; la password è solo controllata come presente e poi tolta dal campo. */
    pa.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var email = val('a-email'), pw = $('a-pw').value;
      setErr('a-email', EM.test(email) ? '' : 'Inserisci un indirizzo e-mail valido.');
      setErr('a-pw', pw ? '' : 'Inserisci la password.');
      if (!EM.test(email) || !pw) { firstInvalid(pa); return; }
      $('a-pw').value = '';
      writeJSON(ACCOUNT_KEY, {
        origine: 'accesso', email: email.toLowerCase(), nome: 'Mario', cognome: 'Rossi', cf: 'RSSMRA80A01H501U', tel: '+390000000000',
        azienda: { ragione: 'Azienda Demo S.r.l.', piva: '12345678901' }
      });
      back();
    });
    /* Registrati: controlli formali di tutti i campi; la password è controllata e poi cancellata, mai salvata. */
    var R = ['r-ragione', 'r-piva', 'r-sdi', 'r-sede', 'r-pec', 'r-nome', 'r-cognome', 'r-cf', 'r-tel', 'r-email', 'r-pw', 'r-pw2', 'r-privacy'];
    function checkReg() {
      var er = {}, piva = val('r-piva').replace(/^IT/i, '').replace(/\s/g, ''), tel = val('r-tel'), digits = tel.replace(/[\s+]/g, ''), pw = $('r-pw').value;
      if (val('r-ragione').length < 2) er['r-ragione'] = 'Inserisci la ragione sociale.';
      if (!/^\d{11}$/.test(piva)) er['r-piva'] = 'La partita IVA deve contenere 11 cifre.';
      if (!/^[A-Z0-9]{7}$/i.test(val('r-sdi'))) er['r-sdi'] = 'Il codice SdI deve avere 7 caratteri alfanumerici.';
      if (val('r-sede').length < 5) er['r-sede'] = 'Inserisci indirizzo, CAP e comune della sede legale.';
      if (!EM.test(val('r-pec'))) er['r-pec'] = 'Inserisci un indirizzo PEC valido.';
      if (val('r-nome').length < 2) er['r-nome'] = 'Inserisci il nome.';
      if (val('r-cognome').length < 2) er['r-cognome'] = 'Inserisci il cognome.';
      if (!CF.test(val('r-cf').toUpperCase())) er['r-cf'] = 'Il codice fiscale non ha un formato valido.';
      if (!/^\+?[\d\s]+$/.test(tel) || digits.length < 9 || digits.length > 15) er['r-tel'] = 'Inserisci un numero di cellulare valido.';
      if (!EM.test(val('r-email'))) er['r-email'] = 'Inserisci un indirizzo e-mail valido.';
      if (!pw) er['r-pw'] = 'Scegli una password.';
      else if (pw.length < 10 || !/[A-Z]/.test(pw) || !/[a-z]/.test(pw) || !/\d/.test(pw)) er['r-pw'] = 'Almeno 10 caratteri, con maiuscola, minuscola e numero.';
      if (!er['r-pw'] && $('r-pw2').value !== pw) er['r-pw2'] = 'Le due password non coincidono.';
      if (!$('r-privacy').checked) er['r-privacy'] = 'Conferma di aver letto l’informativa.';
      return { er: er, piva: piva };
    }
    pr.addEventListener('focusout', function (ev) {
      var id = ev.target.id; if (R.indexOf(id) < 0 || id === 'r-privacy') return;
      if (id === 'r-pw' && !$('r-pw2').value) { setErr('r-pw', checkReg().er['r-pw']); return; }
      setErr(id, checkReg().er[id]);
    });
    pr.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var r = checkReg(), keys = Object.keys(r.er), box = $('r-errsum');
      R.forEach(function (id) { setErr(id, r.er[id]); });
      if (keys.length) {
        box.textContent = keys.length === 1 ? 'Controlla il campo evidenziato.' : 'Controlla i ' + keys.length + ' campi evidenziati.';
        box.hidden = false; firstInvalid(pr); return;
      }
      box.hidden = true;
      $('r-pw').value = ''; $('r-pw2').value = '';
      writeJSON(ACCOUNT_KEY, {
        origine: 'registrazione', email: val('r-email').toLowerCase(), nome: val('r-nome'), cognome: val('r-cognome'), cf: val('r-cf').toUpperCase(), tel: val('r-tel'),
        azienda: { ragione: val('r-ragione'), piva: r.piva, sdi: val('r-sdi').toUpperCase(), sede: val('r-sede'), pec: val('r-pec') }
      });
      back();
    });
  }

  /* ---------- V-07 · pagamento della prima fattura ---------- */
  function initPagamento() {
    var d = readJSON(DRAFT_KEY), f = d && d.submitted && d.invoice;
    if (!f) { $('px-missing').hidden = false; $('px-form-wrap').hidden = true; return; }
    var eur = window.DTP ? window.DTP.eur : function (n) { return n.toFixed(2).replace('.', ',') + ' €'; };
    $('px-amount').textContent = eur(f.totale);
    $('px-invoice').textContent = f.num;
    $('px-causale').textContent = 'DTP ' + f.ref;
    $('p-submit').textContent = 'Paga ' + eur(f.totale);
    if (!$('p-holder').value) $('p-holder').value = f.titolare || '';
    function done() {
      $('px-form-wrap').hidden = true; $('esito').hidden = false;
      $('po-text').textContent = 'Abbiamo registrato il pagamento di ' + eur(f.totale) + '. Riceverai l’e-mail di conferma con il contratto e l’attivazione dell’area clienti.';
      $('po-t').focus();
    }
    if (d.paidAt) { done(); return; }
    $('px-form').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var card = val('p-card').replace(/\s/g, ''), exp = val('p-exp'), cvc = val('p-cvc'), m = /^(0[1-9]|1[0-2])\/(\d{2})$/.exec(exp);
      setErr('p-holder', val('p-holder').length >= 3 ? '' : 'Inserisci il titolare della carta.');
      setErr('p-card', /^\d{16}$/.test(card) ? '' : 'Il numero della carta deve avere 16 cifre.');
      setErr('p-exp', m ? '' : 'Inserisci la scadenza nel formato MM/AA.');
      setErr('p-cvc', /^\d{3,4}$/.test(cvc) ? '' : 'Il codice di sicurezza ha 3 o 4 cifre.');
      if ($('px-form').querySelector('[aria-invalid="true"]')) { firstInvalid($('px-form')); return; }
      /* Nessun dato della carta viene conservato: si registra solo l'esito nella bozza di V-02. */
      ['p-card', 'p-exp', 'p-cvc'].forEach(function (id) { $(id).value = ''; });
      d.paidAt = new Date().toISOString(); d.pay = 'ora';
      writeJSON(DRAFT_KEY, d);
      done();
    });
  }

  var page = document.body.getAttribute('data-px');
  if (page === 'accesso') initAccesso();
  if (page === 'pagamento') initPagamento();
})();
