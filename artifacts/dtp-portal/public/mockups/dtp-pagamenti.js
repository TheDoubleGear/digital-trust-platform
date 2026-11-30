/* Pagamenti del cliente di esempio (Assicurazioni Aurora S.p.A.), condivisi tra H-02, M4 e le pagine Postel.
   - Nessun addebito automatico: ogni fattura si paga con «Paga ora» (sistema di pagamento di Postel, simulato in V-07)
     o con bonifico (IBAN e causale). L'approvazione della fattura è una presa visione e non blocca il pagamento.
   - A fattura scaduta la DTP invia solleciti a 7, 15 e 30 giorni e ne informa commerciale e controllo di gestione;
     a 45 giorni il tenant è sospeso fino al pagamento. Tutti i giorni sono valori d'esempio.
   Stato dimostrativo dei pagamenti in sessionStorage "dtp-demo-stato-pagamenti" (stesso valore in H e M4);
   pagamento di una fattura con «Paga ora» in sessionStorage "dtp-demo-pagamento-fattura" (letto e completato da V-07).
   Nessun dato di pagamento viene conservato. */
(function (root) {
  'use strict';

  var STATE_KEY = 'dtp-demo-stato-pagamenti';
  var PAY_KEY = 'dtp-demo-pagamento-fattura';
  var PAY_PAGE = 'vetrina-V07-pagamento-postel.html';
  var VE = ' (valore d’esempio)';
  /* Fattura aperta del cliente di esempio: overage di ottobre, scadenza 30 novembre 2026. */
  var INVOICE = { num: 'FT-2026-11012', due: '30 novembre 2026', dueShort: '30 nov 2026' };
  var STATES = [
    { key: 'regola', label: 'In regola' },
    { key: 'scadenza', label: 'In scadenza' },
    { key: 's1', label: '1° sollecito', days: 7, date: '7 dic 2026' },
    { key: 's2', label: '2° sollecito', days: 15, date: '15 dic 2026' },
    { key: 's3', label: '3° sollecito', days: 30, date: '30 dic 2026' },
    { key: 'sospeso', label: 'Sospeso', days: 45, date: '14 gen 2027' }
  ];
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
      text: amount + 'Puoi pagarla con «Paga ora» o con bonifico. L’approvazione è una presa visione e non blocca il pagamento.' });
    if (state === 's1' || state === 's2') return Object.assign(base, { cls: 'warn-n', ic: '!',
      title: (state === 's1' ? 'Primo' : 'Secondo') + ' sollecito · fattura ' + n + ' scaduta da ' + s.days + ' giorni' + VE,
      text: amount + 'Ti chiediamo di pagarla appena possibile. Abbiamo informato anche il tuo referente commerciale.' });
    if (state === 's3') return Object.assign(base, { cls: 'crit-n', ic: '!',
      title: 'Ultimo sollecito · servizi sospesi dal ' + SUSPEND_DATE + ' se la fattura non viene pagata',
      text: amount + 'Fattura ' + n + ' scaduta da 30 giorni' + VE + '. Senza pagamento, 45 giorni dopo la scadenza' + VE + ' i servizi vengono sospesi.' });
    return Object.assign(base, { cls: 'off-n', ic: '■', iban: false,
      title: 'Servizi sospesi per mancato pagamento',
      text: 'Fattura ' + n + ' non pagata 45 giorni dopo la scadenza' + VE + ': le chiamate ai servizi sono bloccate fino al pagamento. I dati restano conservati e l’accesso al portale resta disponibile. Accesso durante la sospensione: [DA DEFINIRE].' });
  }
  /* Stato della fattura aperta nell'elenco, secondo lo stato dimostrativo. */
  function invoiceState(state) {
    var s = byKey(state);
    if (state === 'regola' || state === 'scadenza') return null;
    if (state === 'sospeso') return { label: 'Scaduta · tenant sospeso', bg: '#5B6573', fg: '#FFFFFF' };
    return { label: 'Scaduta · ' + s.label, bg: state === 's3' ? '#FDECEA' : state === 's2' ? '#FDE7D3' : '#FFF4DC', fg: state === 's3' ? '#B42318' : state === 's2' ? '#8A3B00' : '#855800' };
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
    getState: getState, setState: setState, effectiveState: effectiveState, isPaid: isPaid, paidRecord: paidRecord,
    notice: notice, invoiceState: invoiceState, iban: iban, startPayment: startPayment
  };
})(typeof window !== 'undefined' ? window : globalThis);
