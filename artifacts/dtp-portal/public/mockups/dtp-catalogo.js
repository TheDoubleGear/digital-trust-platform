/* Catalogo DTP condiviso. Offerta componibile: il cliente sceglie servizi e quantità, la piattaforma calcola il prezzo.
   Prezzi unitari e passi di quantità sono valori d'esempio; fee di attivazione e canone mensile del tenant sono valori segnaposto da definire. */
(function () {
  var DOC = '[DOCUMENTAZIONE DA FORNIRE]';
  var TERMS = 'Conteggio per unità utilizzata nel periodo contrattuale. Oltre la quantità configurata si applica l\'overage al prezzo unitario di listino.';
  /* I sei servizi DTP in perimetro. Prezzi unitari e passi di quantità sono valori d'esempio; l'unità di misura
     dell'Assistenza è da definire. Dipendenze tra servizi: [DA DEFINIRE], per ora nessuna (il meccanismo resta attivo). */
  var ESEMPIO = 'valore d’esempio';
  // [id, famiglia, nome, descrizione, finalità, dipendenze, prezzo unitario di listino, passo di quantità, unità di misura]
  var S = [
    ['doc', 'Contratti e documenti', 'Document Composition (contratti e atti)', 'Composizione automatica di contratti e atti a partire da modelli e dati.', 'Generare contratti e atti personalizzati a partire da modelli e dati del cliente.', [], 0.20, 1000, 'documento generato'],
    ['firma', 'Firma elettronica', 'Firma FEQ / FEA', 'Firma elettronica qualificata o avanzata dei documenti, con verifica del firmatario.', 'Far firmare documenti con firma elettronica qualificata o avanzata.', [], 0.30, 1000, 'firma apposta'],
    ['fat', 'Fatturazione', 'Fatturazione elettronica', 'Emissione e invio delle fatture elettroniche al Sistema di Interscambio.', 'Emettere e trasmettere le fatture elettroniche al Sistema di Interscambio.', [], 0.10, 2000, 'fattura'],
    ['not', 'Comunicazioni', 'Notifiche e Business Communication', 'Invio di notifiche e comunicazioni ai clienti su e-mail, SMS e altri canali.', 'Comunicare con i clienti lungo il processo, con notifiche tracciate.', [], 0.05, 5000, 'comunicazione inviata'],
    ['cons', 'Contratti e documenti', 'Conservazione a norma', 'Conservazione digitale a norma di contratti, atti e fatture.', 'Conservare i documenti con valore legale per la durata prevista.', [], 0.02, 5000, 'documento conservato'],
    ['pix', 'Assistenza', 'Assistenza (PIX)', 'Servizio di assistenza dedicato sui processi digitali del cliente.', 'Avere un supporto specialistico sull’uso dei servizi della piattaforma.', [], 1.00, 100, '[DA DEFINIRE]']
  ];
  var services = S.map(function (s) {
    return { id: s[0], family: s[1], name: s[2], desc: s[3], purpose: s[4], deps: s[5], terms: TERMS, unit: s[6], step: s[7], measure: s[8], doc: DOC, img: 'img/servizi/' + s[0] + '.svg' };
  });
  var index = {};
  services.forEach(function (s) { index[s.id] = s; });

  // Valori segnaposto evidenti: gli importi sono da definire a cura di Postel. Il canone è mensile e riferito al tenant.
  var feeAttivazione = 1000;
  var canonePeriodico = 1000;
  var periodicita = 'mensile';
  var SEGNAPOSTO = 'valore segnaposto [DA DEFINIRE]';

  /* Modalità assistita del commerciale: sconto percentuale sul prezzo complessivo entro una soglia massima.
     SOGLIA_SCONTO = [DA DEFINIRE]: il valore 10 è solo dimostrativo. Oltre la soglia il sistema blocca, senza deroghe. */
  var sogliaSconto = 10;
  var SOGLIA_SCONTO_STATO = 'SOGLIA_SCONTO = [DA DEFINIRE]';

  function byId(id) { return index[id] || null; }
  function lines(config) {
    return services.filter(function (s) { return config && config[s.id] > 0; }).map(function (s) {
      var q = config[s.id];
      return { id: s.id, name: s.name, family: s.family, qty: q, unit: s.unit, amount: round(q * s.unit) };
    });
  }
  /* Prezzo di una configurazione {idServizio: quantità}: componente variabile, fee di attivazione, canone mensile del tenant e totale.
     opts.fee = false esclude la fee (es. modifica di un'offerta già attiva). */
  function price(config, opts) {
    var l = lines(config), any = l.length > 0, withFee = !opts || opts.fee !== false;
    var variabile = round(l.reduce(function (a, x) { return a + x.amount; }, 0));
    var fee = any && withFee ? feeAttivazione : 0;
    var canone = any ? canonePeriodico : 0;
    return { lines: l, variabile: variabile, fee: fee, canone: canone, totale: round(variabile + fee + canone) };
  }
  /* Sconto percentuale applicato a un prezzo calcolato con price(): per ogni riga e per ogni componente
     restituisce listino, sconto e prezzo scontato. La componente variabile somma gli sconti delle righe. */
  function applySconto(p, pct) {
    var k = pct > 0 ? pct / 100 : 0;
    function part(n) { var d = round(n * k); return { listino: n, sconto: d, netto: round(n - d) }; }
    var l = p.lines.map(function (x) { return Object.assign({}, x, part(x.amount)); });
    var dv = round(l.reduce(function (a, x) { return a + x.sconto; }, 0));
    var variabile = { listino: p.variabile, sconto: dv, netto: round(p.variabile - dv) };
    var fee = part(p.fee), canone = part(p.canone);
    var ds = round(variabile.sconto + fee.sconto + canone.sconto);
    return { pct: k ? pct : 0, lines: l, variabile: variabile, fee: fee, canone: canone, totale: { listino: p.totale, sconto: ds, netto: round(p.totale - ds) } };
  }
  /* Controllo dello sconto inserito come testo ("8", "7,5"): { ok, value, error }. */
  function checkSconto(raw) {
    var t = String(raw == null ? '' : raw).trim().replace(',', '.');
    if (!t) return { ok: true, value: 0, error: '' };
    if (!/^\d{1,3}(\.\d{1,2})?$/.test(t)) return { ok: false, value: 0, error: 'Inserisci una percentuale con al massimo due decimali, per esempio 5 oppure 7,5.' };
    var v = Number(t);
    if (v > sogliaSconto) return { ok: false, value: 0, error: 'Sconto non consentito: la soglia massima è ' + grp(sogliaSconto) + '%. Il sistema non permette di superarla e non sono previste deroghe.' };
    return { ok: true, value: v, error: '' };
  }
  /* Prezzo «a partire da» di un servizio: componente variabile della quantità minima (un passo × prezzo unitario). */
  function prezzoMinimo(id) {
    var s = byId(id);
    return s ? { qty: s.step, amount: round(s.step * s.unit) } : null;
  }
  // Dipendenze non soddisfatte: [{ id, name, missing: [nomi] }]
  function missingDeps(config) {
    return lines(config).map(function (x) {
      var miss = byId(x.id).deps.filter(function (d) { return !(config[d] > 0); }).map(function (d) { return byId(d).name; });
      return { id: x.id, name: x.name, missing: miss };
    }).filter(function (x) { return x.missing.length; });
  }
  /* Cliente di esempio della demo (Assicurazioni Aurora S.p.A.): unica fonte degli importi mostrati nelle pagine.
     consumi[id] = [usato ad oggi, consumo previsto a fine periodo, stato]. */
  var esempio = {
    cliente: 'Assicurazioni Aurora S.p.A.',
    /* Stati dimostrabili: Firma FEQ / FEA esaurita (overage attivo), Document Composition critica,
       Notifiche in attenzione, gli altri regolari. */
    config: { doc: 10000, firma: 20000, fat: 6000, not: 50000, cons: 25000, pix: 500 },
    consumi: {
      firma: [21120, 34400, 'out'], doc: [9220, 15010, 'crit'], not: [39700, 64614, 'warn'],
      fat: [2380, 3869, 'ok'], cons: [11400, 18570, 'ok'], pix: [160, 260, 'ok']
    },
    upgradeInCorso: { id: 'firma', qty: 5000, ordine: 'ORD-2026-1187' }
  };
  // Valore annuo del contratto in corso (rinnovo: senza fee di attivazione) e primo contratto (con fee).
  esempio.contratto = function () { return price(esempio.config, { fee: false }); };
  esempio.primoContratto = function () { return price(esempio.config); };
  // Rata trimestrale della componente variabile.
  esempio.trimestre = function () { return round(esempio.contratto().variabile / 4); };
  // Overage per servizio: unità oltre la quantità configurata, ad oggi e a fine periodo, al prezzo unitario di listino.
  esempio.overage = function () {
    return services.map(function (s) {
      var c = esempio.consumi[s.id], q = esempio.config[s.id] || 0;
      var ora = Math.max(0, c[0] - q), fine = Math.max(0, c[1] - q);
      return { id: s.id, name: s.name, unit: s.unit, ora: ora, oraEur: round(ora * s.unit), fine: fine, fineEur: round(fine * s.unit) };
    });
  };
  esempio.overageTotale = function () { return round(esempio.overage().reduce(function (a, o) { return a + o.fineEur; }, 0)); };
  esempio.overageOra = function () { return round(esempio.overage().reduce(function (a, o) { return a + o.oraEur; }, 0)); };
  esempio.prezzoUpgrade = function (id, qty) { return round(qty * byId(id).unit); };
  esempio.upgradeInCorsoPrezzo = function () { return esempio.prezzoUpgrade(esempio.upgradeInCorso.id, esempio.upgradeInCorso.qty); };

  function round(n) { return Math.round(n * 100) / 100; }
  function grp(n, opt) { return n.toLocaleString('it-IT', Object.assign({ useGrouping: 'always' }, opt || {})); }
  function eur(n) { return '€ ' + grp(n, { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }); }
  function num(n) { return grp(n); }
  function unit3(n) { return grp(n, { minimumFractionDigits: 3, maximumFractionDigits: 3 }); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  window.DTP = {
    services: services, byId: byId,
    families: ['Contratti e documenti', 'Firma elettronica', 'Fatturazione', 'Comunicazioni', 'Assistenza'], ESEMPIO: ESEMPIO,
    feeAttivazione: feeAttivazione, canonePeriodico: canonePeriodico, periodicita: periodicita, SEGNAPOSTO: SEGNAPOSTO,
    lines: lines, price: price, prezzoMinimo: prezzoMinimo, missingDeps: missingDeps, esempio: esempio,
    sogliaSconto: sogliaSconto, SOGLIA_SCONTO_STATO: SOGLIA_SCONTO_STATO, applySconto: applySconto, checkSconto: checkSconto,
    eur: eur, num: num, unit3: unit3, esc: esc
  };
})();
