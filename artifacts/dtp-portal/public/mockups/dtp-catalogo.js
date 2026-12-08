/* Catalogo DTP condiviso. Offerta componibile in due livelli: capability (i singoli servizi acquistabili) e funnel
   (percorsi completi che raggruppano più capability, con lo sconto funnel). La piattaforma calcola il prezzo.
   Prezzi unitari, quantità minime e percentuale dello sconto funnel sono valori d'esempio; fee di attivazione e
   canone mensile del tenant sono valori segnaposto da definire. */
(function () {
  var DOC = '[DOCUMENTAZIONE DA FORNIRE]';
  var TERMS = 'Conteggio per unità utilizzata nel periodo contrattuale. Oltre la quantità configurata si applica l\'overage al prezzo unitario di listino.';
  var TBD = '[DA DEFINIRE]';
  /* Capability. L'assistenza (PIX) è un servizio della piattaforma per tutti i clienti e non si vende.
     Dipendenze tra capability: [DA DEFINIRE], per ora nessuna (il meccanismo resta attivo).
     soon: «Prossimamente», in vetrina e in V-04 ma non acquistabile (prezzo e unità [DA DEFINIRE]).
     single: acquistabile anche singolarmente. evid, acq, valid e notif potrebbero diventare passaggi interni dei funnel:
     in attesa di conferma da Postel restano vendibili da sole; per toglierle dalla vendita singola basta single: false. */
  var ESEMPIO = 'valore d’esempio';
  // [id, nome, descrizione, finalità, prezzo unitario di listino, quantità minima (passo), unità di misura, opzioni]
  var S = [
    ['ident', 'Identificazione digitale', 'Identificazione e verifica dell’utente con SPID, CIE, Video Selfie o Wallet.', 'Riconoscere con certezza clienti e firmatari prima di un contratto o di un servizio.', 0.50, 500, 'identificazione completata'],
    ['doc', 'Document Composition', 'Composizione automatica di documenti, contratti e comunicazioni a partire da modelli e dati.', 'Generare documenti, contratti e comunicazioni personalizzati a partire da modelli e dati del cliente.', 0.20, 1000, 'documento generato'],
    ['firma', 'Firma elettronica avanzata (FEA)', 'Firma elettronica avanzata dei documenti, con verifica del firmatario.', 'Far firmare documenti e contratti con firma elettronica avanzata.', 0.30, 1000, 'firma apposta'],
    ['sigillo', 'Sigillo elettronico', 'Sigillo elettronico dell’azienda sui documenti emessi.', 'Garantire origine e integrità dei documenti emessi dall’azienda.', 0.05, 1000, 'sigillo apposto'],
    ['marca', 'Marca temporale', 'Marca temporale che attesta data e ora certe di un documento.', 'Dare data e ora certe a documenti e contratti.', 0.03, 1000, 'marca apposta'],
    ['cons', 'Conservazione', 'Conservazione digitale a norma di documenti, contratti e fatture.', 'Conservare i documenti con valore legale per la durata prevista.', 0.02, 5000, 'documento conservato'],
    ['not', 'Business Communication', 'Comunicazioni certificate e multicanale (SERCQ e multidelivery).', 'Comunicare con i clienti con comunicazioni certificate e tracciate su più canali.', 0.05, 5000, 'comunicazione inviata'],
    ['evid', 'Evidenze di recapito', 'Evidenze di consegna e recapito delle comunicazioni inviate.', 'Dimostrare consegna e recapito delle comunicazioni inviate.', 0.02, 5000, 'evidenza generata'],
    ['acq', 'Acquisizione o composizione dati', 'Acquisizione dei dati della fattura dai sistemi del cliente o loro composizione nella piattaforma.', 'Portare nella piattaforma i dati delle fatture, dai sistemi del cliente o componendoli.', 0.05, 2000, 'fattura acquisita o composta'],
    ['valid', 'Validazione', 'Validazione formale dei dati della fattura prima dell’invio.', 'Evitare scarti controllando i dati della fattura prima dell’invio.', 0.05, 2000, 'fattura validata'],
    ['sdi', 'Invio SdI', 'Invio della fattura al Sistema di Interscambio e ricezione delle relative ricevute.', 'Trasmettere le fatture elettroniche al Sistema di Interscambio e ricevere le ricevute.', 0.10, 2000, 'fattura'],
    ['notif', 'Notifiche', 'Notifiche di stato e avvisi ai destinatari.', 'Informare i destinatari sullo stato dei documenti e delle pratiche.', 0.02, 5000, 'notifica inviata'],
    ['gruppo', 'Integrazione servizi di Gruppo', 'Inoltro della richiesta ai servizi del Gruppo e monitoraggio dell’attivazione.', 'Attivare i servizi del Gruppo seguendo la richiesta fino all’attivazione.', null, null, TBD, { soon: true }],
    ['rp', 'RP-as-a-Service', 'Verifica, per conto del cliente, delle credenziali presentate tramite Wallet.', 'Accettare le credenziali presentate dagli utenti tramite Wallet.', null, null, TBD, { soon: true }],
    ['issuer', 'Issuer-as-a-Service', 'Rilascio, per conto del cliente, di credenziali verificabili.', 'Rilasciare credenziali verificabili ai propri utenti.', null, null, TBD, { soon: true }],
    ['eudi', 'EUDI Business Wallet', 'Wallet aziendale per conservare e presentare le credenziali dell’azienda.', 'Conservare e presentare le credenziali dell’azienda.', null, null, TBD, { soon: true }]
  ];
  var capabilities = S.map(function (s) {
    var o = s[7] || {};
    return { id: s[0], name: s[1], desc: s[2], purpose: s[3], deps: [], terms: o.soon ? TBD : TERMS, unit: s[4], step: s[5], measure: s[6], doc: DOC,
      img: 'img/servizi/' + s[0] + '.svg', soon: !!o.soon, single: !o.soon && o.single !== false };
  });
  var index = {};
  capabilities.forEach(function (s) { index[s.id] = s; });
  /* Capability acquistabili singolarmente: sono le righe della configurazione e del portale. */
  var services = capabilities.filter(function (s) { return s.single; });

  /* Funnel: capability incluse e opzionali. Prezzo = somma delle capability (incluse e opzionali) alla quantità minima,
     con lo sconto funnel. Non è un pacchetto a prezzo fisso: il prezzo resta calcolato dalla piattaforma. */
  var F = [
    ['onboarding', 'Onboarding digitale', 'Acquisizione e verifica di un nuovo utente, con eventuale sottoscrizione iniziale.', ['ident', 'cons'], ['doc', 'firma']],
    ['firma', 'Firma e contrattualizzazione', 'Predisposizione e sottoscrizione di contratti o documenti.', ['ident', 'doc', 'firma', 'cons'], ['sigillo', 'marca']],
    ['comunicazioni', 'Comunicazioni certificate', 'Creazione, invio e tracciamento di comunicazioni.', ['ident', 'doc', 'not', 'evid'], ['cons']],
    ['fatturazione', 'Fatturazione elettronica', 'Emissione, trasmissione e gestione della fattura fino alla conservazione.', ['ident', 'acq', 'valid', 'sdi', 'notif'], ['firma', 'cons'], { optNote: { firma: 'ove prevista' } }],
    ['gruppo', 'Attivazione servizi di Gruppo', 'Raccolta di dati e documenti, inoltro della richiesta e monitoraggio dell’attivazione.', ['ident', 'doc', 'firma', 'gruppo'], [], { soon: true }],
    ['wallet', 'Identità e credenziali tramite Wallet', 'Identificazione tramite Wallet o rilascio di credenziali verificabili.', ['rp', 'issuer', 'eudi'], [], { soon: true }]
  ];
  var funnels = F.map(function (f) {
    var o = f[5] || {};
    return { id: f[0], name: f[1], desc: f[2], incl: f[3], opt: f[4], optNote: o.optNote || {}, img: 'img/funnel/' + f[0] + '.svg', soon: !!o.soon };
  });
  var findex = {};
  funnels.forEach(function (f) { findex[f.id] = f; });
  /* Sconto funnel: percentuale sulla componente variabile delle righe del funnel. 10% = valore d'esempio. */
  var scontoFunnel = 10;
  var SCONTO_FUNNEL = 'Sconto funnel ' + scontoFunnel + '%';

  // Valori segnaposto evidenti: gli importi sono da definire a cura di Postel. Il canone è mensile e riferito al tenant.
  var feeAttivazione = 1000;
  var canonePeriodico = 1000;
  var periodicita = 'mensile';
  var SEGNAPOSTO = 'valore segnaposto [DA DEFINIRE]';

  /* Modalità assistita del commerciale: sconto percentuale sul prezzo complessivo entro una soglia massima.
     SOGLIA_SCONTO = [DA DEFINIRE]: il valore 10 è solo dimostrativo. Oltre la soglia il sistema blocca, senza deroghe. */
  var sogliaSconto = 10;
  var SOGLIA_SCONTO_STATO = 'SOGLIA_SCONTO = [DA DEFINIRE]';

  function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function byId(id) { return own(index, id) ? index[id] : null; }
  function funnelById(id) { return own(findex, id) ? findex[id] : null; }
  function buyable(s) { return !!s && !s.soon && s.unit != null; }
  /* La capability «fat» (Fatturazione elettronica) non esiste più: configurazioni e codici salvati la leggono come «sdi». */
  function normalizeQty(q) {
    var out = {};
    Object.keys(q || {}).forEach(function (k) {
      var id = k === 'fat' ? 'sdi' : k, v = Number(q[k]);
      if (buyable(byId(id)) && v > 0) out[id] = (out[id] || 0) + v;
    });
    return out;
  }
  function lineOf(s, q) { return { id: s.id, name: s.name, qty: q, unit: s.unit, amount: round(q * s.unit) }; }
  function lines(config) {
    return capabilities.filter(function (s) { return config && buyable(s) && own(config, s.id) && config[s.id] > 0; }).map(function (s) { return lineOf(s, config[s.id]); });
  }
  /* Prezzo di una configurazione {idCapability: quantità}: componente variabile, fee di attivazione, canone mensile del tenant e totale.
     opts.fee = false esclude la fee (es. modifica di un'offerta già attiva). */
  function price(config, opts) {
    var l = lines(config), any = l.length > 0, withFee = !opts || opts.fee !== false;
    var variabile = round(l.reduce(function (a, x) { return a + x.amount; }, 0));
    var fee = any && withFee ? feeAttivazione : 0;
    var canone = any ? canonePeriodico : 0;
    return { lines: l, variabile: variabile, fee: fee, canone: canone, totale: round(variabile + fee + canone) };
  }
  function lineSconto(amount) { return round(amount * scontoFunnel / 100); }
  /* Funnel alla quantità minima: righe (incluse e opzionali), prezzo di listino, sconto funnel e prezzo del funnel. */
  function funnelPrice(id) {
    var f = funnelById(id);
    if (!f || f.soon) return null;
    var l = f.incl.concat(f.opt).map(function (c) { var s = byId(c); return Object.assign(lineOf(s, s.step), { opt: f.opt.indexOf(c) >= 0 }); });
    var listino = round(l.reduce(function (a, x) { return a + x.amount; }, 0));
    var sconto = round(l.reduce(function (a, x) { return a + lineSconto(x.amount); }, 0));
    return { lines: l, listino: listino, sconto: sconto, netto: round(listino - sconto) };
  }
  /* Funnel acquistabili che includono la capability: [{ funnel, opt }]. */
  function funnelsOf(capId) {
    return funnels.filter(function (f) { return !f.soon && (f.incl.indexOf(capId) >= 0 || f.opt.indexOf(capId) >= 0); })
      .map(function (f) { return { funnel: f, opt: f.incl.indexOf(capId) < 0 }; });
  }
  /* Funnel nuovo nel carrello: capability incluse e opzionali alla quantità minima. */
  function newGroup(id) {
    var f = funnelById(id); if (!f || f.soon) return null;
    var q = {};
    f.incl.concat(f.opt).forEach(function (c) { q[c] = byId(c).step; });
    return { id: id, qty: q };
  }
  /* Carrello: { funnels: [{ id, qty: {cap: quantità} }], qty: {cap: quantità} } con le capability singole.
     Normalizza: niente funnel Prossimamente o ripetuti, capability incluse sempre presenti, «fat» letta come «sdi». */
  function normalizeCart(c) {
    c = c || {};
    var seen = {}, groups = [];
    (Array.isArray(c.funnels) ? c.funnels : []).forEach(function (g) {
      var f = g && funnelById(g.id);
      if (!f || f.soon || seen[f.id]) return;
      var q = normalizeQty(g.qty), out = {};
      f.incl.concat(f.opt).forEach(function (cap) {
        var s = byId(cap), v = q[cap] || 0;
        if (f.incl.indexOf(cap) >= 0) v = Math.max(v, s.step);
        if (v > 0) out[cap] = v;
      });
      seen[f.id] = true; groups.push({ id: f.id, qty: out });
    });
    return { funnels: groups, qty: normalizeQty(c.qty) };
  }
  function cartKey(c) {
    var n = normalizeCart(c), sort = function (q) { var o = {}; Object.keys(q).sort().forEach(function (k) { o[k] = q[k]; }); return o; };
    return JSON.stringify({ f: n.funnels.map(function (g) { return { id: g.id, q: sort(g.qty) }; }).sort(function (a, b) { return a.id < b.id ? -1 : 1; }), q: sort(n.qty) });
  }
  function sameCart(a, b) { return cartKey(a) === cartKey(b); }
  /* Riconoscimento automatico: le capability singole che contengono tutte le incluse di un funnel acquistabile ricevono
     lo sconto funnel (sulle incluse e sulle opzionali presenti). Ogni riga conta per un solo funnel; a parità di righe
     vale il funnel con lo sconto più alto. */
  function recognize(qty, skip) {
    var free = {}, out = [];
    Object.keys(qty).forEach(function (k) { if (qty[k] > 0) free[k] = true; });
    for (;;) {
      var best = null;
      funnels.forEach(function (f) {
        if (f.soon || (skip && skip[f.id]) || out.some(function (r) { return r.id === f.id; })) return;
        if (!f.incl.every(function (c) { return free[c]; })) return;
        var rows = f.incl.concat(f.opt.filter(function (c) { return free[c]; }));
        var sc = round(rows.reduce(function (a, c) { return a + lineSconto(round(qty[c] * byId(c).unit)); }, 0));
        if (!best || sc > best.sconto) best = { id: f.id, rows: rows, sconto: sc };
      });
      if (!best) return out;
      best.rows.forEach(function (c) { delete free[c]; });
      out.push(best);
    }
  }
  /* Suggerimento: alle capability singole (non già usate da un funnel riconosciuto) manca una sola capability inclusa.
     Al più uno: quello con lo sconto più alto (calcolato con la capability mancante alla quantità minima). */
  function suggest(qty, used, skip) {
    var best = null;
    funnels.forEach(function (f) {
      if (f.soon || (skip && skip[f.id])) return;
      var free = function (c) { return qty[c] > 0 && !used[c]; };
      var miss = f.incl.filter(function (c) { return !free(c); });
      if (miss.length !== 1) return;
      var rows = f.incl.concat(f.opt.filter(free));
      var sc = round(rows.reduce(function (a, c) { var s = byId(c), q = c === miss[0] ? s.step : qty[c]; return a + lineSconto(round(q * s.unit)); }, 0));
      if (!best || sc > best.sconto) best = { id: f.id, missing: miss[0], have: f.incl.filter(free), sconto: sc };
    });
    return best;
  }
  /* Prezzo del carrello con funnel: gruppi funnel con il loro sconto, capability singole (con lo sconto dei funnel
     riconosciuti), componente variabile di listino, sconti funnel, fee di attivazione, canone e totale.
     Lo sconto funnel si applica alla sola componente variabile e prima del codice sconto del commerciale. */
  function priceCart(cart, opts) {
    var c = normalizeCart(cart), withFee = !opts || opts.fee !== false, all = [], sconti = [];
    var groups = c.funnels.map(function (g) {
      var f = funnelById(g.id);
      var l = f.incl.concat(f.opt).filter(function (cap) { return g.qty[cap] > 0; }).map(function (cap) {
        var x = Object.assign(lineOf(byId(cap), g.qty[cap]), { funnel: f.id, opt: f.opt.indexOf(cap) >= 0 });
        x.scontoFunnel = lineSconto(x.amount); x.net = round(x.amount - x.scontoFunnel); all.push(x); return x;
      });
      var sc = round(l.reduce(function (a, x) { return a + x.scontoFunnel; }, 0));
      sconti.push({ id: f.id, name: f.name, sconto: sc, auto: false });
      return { id: f.id, name: f.name, lines: l, listino: round(l.reduce(function (a, x) { return a + x.amount; }, 0)), sconto: sc,
        missingOpt: f.opt.filter(function (cap) { return !(g.qty[cap] > 0); }) };
    });
    var inCart = {}; c.funnels.forEach(function (g) { inCart[g.id] = true; });
    var rec = recognize(c.qty, inCart), used = {};
    rec.forEach(function (r) { r.rows.forEach(function (cap) { used[cap] = r.id; }); });
    var singles = lines(c.qty).map(function (x) {
      x.funnel = used[x.id] || null;
      x.scontoFunnel = x.funnel ? lineSconto(x.amount) : 0; x.net = round(x.amount - x.scontoFunnel); all.push(x); return x;
    });
    rec.forEach(function (r) {
      sconti.push({ id: r.id, name: funnelById(r.id).name, sconto: round(singles.filter(function (x) { return x.funnel === r.id; }).reduce(function (a, x) { return a + x.scontoFunnel; }, 0)), auto: true });
    });
    var listino = round(all.reduce(function (a, x) { return a + x.amount; }, 0));
    var scontoFunnelTot = round(sconti.reduce(function (a, x) { return a + x.sconto; }, 0));
    var variabile = round(listino - scontoFunnelTot), any = all.length > 0;
    var fee = any && withFee ? feeAttivazione : 0, canone = any ? canonePeriodico : 0;
    return { cart: c, groups: groups, singles: singles, lines: all, recognized: rec, suggestion: suggest(c.qty, used, inCart),
      variabileListino: listino, scontiFunnel: sconti.filter(function (x) { return x.sconto > 0; }), scontoFunnel: scontoFunnelTot,
      variabile: variabile, fee: fee, canone: canone, totale: round(variabile + fee + canone) };
  }
  /* Sconto percentuale applicato a un prezzo calcolato con price() o priceCart(): per ogni riga e per ogni componente
     restituisce listino, sconto e prezzo scontato. Con lo sconto funnel la base è l'importo già ridotto (x.net).
     La componente variabile somma gli sconti delle righe. */
  function applySconto(p, pct) {
    var k = pct > 0 ? pct / 100 : 0;
    function part(n) { var d = round(n * k); return { listino: n, sconto: d, netto: round(n - d) }; }
    var l = p.lines.map(function (x) { return Object.assign({}, x, part(x.net != null ? x.net : x.amount)); });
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
  /* Prezzo «a partire da» di una capability: componente variabile della quantità minima (un passo × prezzo unitario). */
  function prezzoMinimo(id) {
    var s = byId(id);
    return buyable(s) ? { qty: s.step, amount: round(s.step * s.unit) } : null;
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
    /* Stati dimostrabili: Firma elettronica avanzata (FEA) esaurita (overage attivo), Document Composition critica,
       Business Communication in attenzione, le altre regolari. Configurazione di sole capability, senza funnel. */
    config: { doc: 10000, firma: 20000, sdi: 6000, not: 50000, cons: 25000 },
    consumi: {
      firma: [21120, 34400, 'out'], doc: [9220, 15010, 'crit'], not: [39700, 64614, 'warn'],
      sdi: [2380, 3869, 'ok'], cons: [11400, 18570, 'ok']
    },
    upgradeInCorso: { id: 'firma', qty: 5000, ordine: 'ORD-2026-1187' }
  };
  // Valore annuo del contratto in corso (rinnovo: senza fee di attivazione) e primo contratto (con fee).
  esempio.contratto = function () { return price(esempio.config, { fee: false }); };
  esempio.primoContratto = function () { return price(esempio.config); };
  // Rata trimestrale della componente variabile.
  esempio.trimestre = function () { return round(esempio.contratto().variabile / 4); };
  // Overage per capability configurata: unità oltre la quantità configurata, ad oggi e a fine periodo, al prezzo unitario di listino.
  esempio.overage = function () {
    return services.filter(function (s) { return esempio.consumi[s.id]; }).map(function (s) {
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
  /* Formato valuta unico del sito: separatore delle migliaia, due decimali e simbolo dopo l'importo («1.234,56 €»);
     i negativi hanno il segno meno tipografico («−93,00 €»). */
  function dec2(n) { return grp(Math.abs(n), { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function eur(n) { return (n < 0 ? '−' : '') + dec2(n) + ' €'; }
  var eur2 = eur; /* alias storico */
  /* Importi abbreviati degli indicatori e dei grafici della console: n in euro, due decimali, «38,00 k€» e «3,42 M€»
     (da un milione di euro in su si passa a M€). */
  function eurK(n) { var a = Math.abs(n), s = n < 0 ? '−' : ''; return a >= 999995 ? s + dec2(a / 1e6) + ' M€' : s + dec2(a / 1e3) + ' k€'; }
  function num(n) { return grp(n); }
  /* Prezzo unitario come numero con due decimali (es. «0,20»), senza simbolo: per gli importi usare eur. */
  function unit2(n) { return dec2(n); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  window.DTP = {
    services: services, capabilities: capabilities, byId: byId, buyable: buyable, normalizeQty: normalizeQty,
    funnels: funnels, funnelById: funnelById, funnelPrice: funnelPrice, funnelsOf: funnelsOf, newGroup: newGroup,
    scontoFunnel: scontoFunnel, SCONTO_FUNNEL: SCONTO_FUNNEL, normalizeCart: normalizeCart, sameCart: sameCart, priceCart: priceCart,
    ESEMPIO: ESEMPIO,
    feeAttivazione: feeAttivazione, canonePeriodico: canonePeriodico, periodicita: periodicita, SEGNAPOSTO: SEGNAPOSTO,
    lines: lines, price: price, prezzoMinimo: prezzoMinimo, missingDeps: missingDeps, esempio: esempio,
    sogliaSconto: sogliaSconto, SOGLIA_SCONTO_STATO: SOGLIA_SCONTO_STATO, applySconto: applySconto, checkSconto: checkSconto,
    eur: eur, eur2: eur2, eurK: eurK, num: num, unit2: unit2, esc: esc
  };
})();
