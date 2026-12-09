/* Pagamenti del cliente di esempio (Assicurazioni Aurora S.p.A.), condivisi tra H-02, M4 e le pagine Postel.
   - Nessun addebito automatico: ogni fattura si paga con «Paga ora» (sistema di pagamento di Postel, simulato in V-07)
     o con bonifico (IBAN e causale). L'approvazione della fattura è una presa visione e non blocca il pagamento.
   - Tre stati dimostrativi: In regola, In scadenza, Scaduto. A fattura scaduta la DTP invia solleciti a 7, 15 e 30 giorni
     e ne informa commerciale e controllo di gestione; a 45 giorni il tenant è sospeso fino al pagamento.
     Tutti i giorni sono valori d'esempio.
   Stato dimostrativo dei pagamenti in sessionStorage "dtp-demo-stato-pagamenti" (stesso valore in H e M4);
   pagamento di una fattura con «Paga ora» in sessionStorage "dtp-demo-pagamento-fattura" (letto e completato da V-07).
   Nessun dato di pagamento viene conservato. */
(function (root) {
  'use strict';

  var STATE_KEY = 'dtp-demo-stato-pagamenti';
  var PAY_KEY = 'dtp-demo-pagamento-fattura';
  var PAY_PAGE = 'vetrina-V07-pagamento-postel.html';
  var VE = ' (valore d’esempio)';
  /* Fattura aperta del cliente di esempio: canone e consumi di ottobre (DTP.esempio.fatturaMese), scadenza 30 novembre 2026. */
  var INVOICE = { num: 'FT-2026-11012', due: '30 novembre 2026', dueShort: '30 nov 2026' };
  var STATES = [
    { key: 'regola', label: 'In regola' },
    { key: 'scadenza', label: 'In scadenza' },
    /* Fattura scaduta da 32 giorni (valore d'esempio): i tre solleciti sono stati inviati, la sospensione è a 45 giorni. */
    { key: 'scaduto', label: 'Scaduto', days: 32, date: '1 gen 2027' }
  ];
  /* Solleciti a 7, 15 e 30 giorni dalla scadenza (valori d'esempio), con la data di invio. */
  var REMINDERS = [{ days: 7, date: '7 dic 2026' }, { days: 15, date: '15 dic 2026' }, { days: 30, date: '30 dic 2026' }];
  var SUSPEND_DAYS = 45;
  /* Stati salvati da versioni precedenti del prototipo (solleciti e sospensione) diventano «Scaduto». */
  var LEGACY = { s1: 'scaduto', s2: 'scaduto', s3: 'scaduto', sospeso: 'scaduto' };
  var SUSPEND_DATE = '14 gennaio 2027';
  var DEFAULT = 'scadenza';

  function store() { try { var s = root.sessionStorage; if (s && typeof s.getItem === 'function') return s; } catch (e) {} return null; }
  function readJSON(key) { var s = store(); if (!s) return null; try { return JSON.parse(s.getItem(key) || 'null'); } catch (e) { return null; } }
  var memory = null;
  function byKey(k) { for (var i = 0; i < STATES.length; i++) if (STATES[i].key === k) return STATES[i]; return null; }
  function getState() {
    if (memory) return memory;
    var s = store(), v = null;
    if (s) { try { v = s.getItem(STATE_KEY); } catch (e) {} }
    if (LEGACY[v]) v = LEGACY[v];
    return byKey(v) ? v : DEFAULT;
  }
  function setState(k) {
    if (!byKey(k)) return;
    memory = k;
    var s = store(); if (s) { try { s.setItem(STATE_KEY, k); } catch (e) {} }
  }

  /* Fattura pagata con «Paga ora» (esito registrato da V-07). Pagata, la fattura non genera avvisi. */
  function paidRecord(num) { var r = readJSON(PAY_KEY); return r && r.num === num && r.paidAt ? r : null; }
  function isPaid(num) { return !!paidRecord(num || INVOICE.num); }
  function effectiveState() { return isPaid(INVOICE.num) ? 'regola' : getState(); }

  /* Avviso per lo stato: classe del design (info-n, warn-n, crit-n, off-n), icona, titolo e testo.
     opts.amount: importo già formattato (solo per i ruoli che vedono gli importi); opts.money: mostra le azioni di pagamento. */
  function notice(state, opts) {
    opts = opts || {};
    var amount = opts.amount ? 'Importo ' + opts.amount + '. ' : '';
    var n = INVOICE.num, s = byKey(state);
    if (!s || state === 'regola') return null;
    var base = { pay: !!opts.money, iban: !!opts.money, state: state, label: s.label };
    if (state === 'scadenza') return Object.assign(base, { cls: 'info-n', ic: 'i',
      title: 'Fattura ' + n + ' in scadenza il ' + INVOICE.due,
      text: amount + 'Puoi pagarla con «Paga ora» o con bonifico.' });
    return Object.assign(base, { cls: 'crit-n', ic: '!',
      title: 'Fattura ' + n + ' scaduta da ' + s.days + ' giorni' + VE,
      text: amount + remindersText() + ' A ' + SUSPEND_DAYS + ' giorni dalla scadenza' + VE + ', il ' + SUSPEND_DATE + ', il tenant è sospeso fino al pagamento. Abbiamo informato anche il tuo referente commerciale.' });
  }
  /* «Solleciti inviati a 7, 15 e 30 giorni dalla scadenza (valori d'esempio): 7 dic, 15 dic e 30 dic 2026.» */
  function remindersText() {
    var d = REMINDERS.map(function (r) { return r.date.replace(' 2026', ''); });
    return 'Solleciti inviati a ' + REMINDERS.map(function (r) { return r.days; }).join(', ').replace(/, (\d+)$/, ' e $1') + ' giorni dalla scadenza (valori d’esempio): ' +
      d.slice(0, -1).join(', ') + ' e ' + d[d.length - 1] + ' 2026.';
  }
  /* Stato della fattura aperta nell'elenco, secondo lo stato dimostrativo. */
  function invoiceState(state) {
    var s = byKey(state);
    if (!s || state === 'regola' || state === 'scadenza') return null;
    return { label: 'Scaduta da ' + s.days + ' giorni', bg: '#FDECEA', fg: '#B42318' };
  }
  /* Coordinate per il bonifico di una fattura. */
  function iban(num, amount) { return { beneficiario: 'Postel', iban: '[IBAN POSTEL]', causale: 'DTP ' + num, importo: amount }; }
  /* «Paga ora»: prepara la richiesta per il sistema di pagamento simulato (V-07) e restituisce l'indirizzo. */
  function startPayment(o) {
    var s = store();
    if (s) { try { s.setItem(PAY_KEY, JSON.stringify({ num: o.num, totale: o.totale, causale: 'DTP ' + o.num, titolare: o.titolare || '', ritorno: o.ritorno || 'cliente-M4-fatture.html' })); } catch (e) {} }
    return PAY_PAGE + '?fattura=' + encodeURIComponent(o.num);
  }

  root.DTPPagamenti = {
    STATE_KEY: STATE_KEY, PAY_KEY: PAY_KEY, INVOICE: INVOICE, STATES: STATES, DEFAULT: DEFAULT, SUSPEND_DATE: SUSPEND_DATE,
    SUSPEND_DAYS: SUSPEND_DAYS, REMINDERS: REMINDERS, remindersText: remindersText,
    getState: getState, setState: setState, effectiveState: effectiveState, isPaid: isPaid, paidRecord: paidRecord,
    notice: notice, invoiceState: invoiceState, iban: iban, startPayment: startPayment
  };
})(typeof window !== 'undefined' ? window : globalThis);
