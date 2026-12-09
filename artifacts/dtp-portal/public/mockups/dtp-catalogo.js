/* Catalogo DTP condiviso. Offerta componibile con pagamento a consumo: capability (i servizi acquistabili) e pacchetti
   preconfigurati (combinazioni di capability, senza opzionali, con lo sconto pacchetto). La piattaforma calcola il prezzo
   d'acquisto come fee di attivazione e canone mensile del tenant, in base alle capability selezionate e alle quantità
   stimate; l'utilizzo si paga a consumo, con prezzi per unità decrescenti per scaglioni.
   Tutti i valori (prezzi a consumo, scaglioni, quantità minime, fee, canone, legge di crescita e sconto pacchetto) sono
   valori d'esempio, da sostituire quando Postel fornirà quelli definitivi. */
(function () {
  var DOC = '[DOCUMENTAZIONE DA FORNIRE]';
  var TERMS = 'L’utilizzo si paga a consumo: ogni unità è fatturata al prezzo dello scaglione in cui ricade. La quantità stimata serve a dimensionare il servizio e non costituisce un limite.';
  var TBD = '[DA DEFINIRE]';
  var ESEMPIO = 'valore d’esempio';
  /* Capability. L'assistenza (PIX) è un servizio della piattaforma per tutti i clienti e non si vende.
     Dipendenze tra capability: [DA DEFINIRE], per ora nessuna (il meccanismo resta attivo).
     soon: «Prossimamente», in vetrina e in V-04 ma non acquistabile (unità, quantità, fee, canone e scaglioni [DA DEFINIRE]).
     I passaggi interni dei processi (acquisizione e validazione dei dati, invio SdI, notifiche, evidenze di recapito,
     integrazione con i servizi del Gruppo) non sono capability e non compaiono.
     [id, nome, descrizione, finalità, unità, quantità minima e passo, fee alla quantità minima, canone alla quantità minima,
      scaglioni [[fino a, prezzo per unità], …, [null, prezzo oltre l'ultima soglia]], opzioni] */
  var S = [
    ['ident', 'Identificazione digitale', 'Identificazione e verifica dell’utente con SPID, CIE, Video Selfie o Wallet.', 'Riconoscere con certezza clienti e firmatari prima di un contratto o di un servizio.', 'identificazione', 500, 300, 150, [[5000, 0.50], [50000, 0.40], [null, 0.30]]],
    ['doc', 'Document Composition', 'Composizione automatica di documenti, contratti e comunicazioni da modelli e dati.', 'Generare documenti, contratti e comunicazioni personalizzati a partire da modelli e dati del cliente.', 'documento generato', 1000, 200, 100, [[10000, 0.20], [100000, 0.15], [null, 0.10]]],
    ['firma', 'Firma elettronica avanzata (FEA)', 'Firma elettronica avanzata dei documenti, con verifica del firmatario.', 'Far firmare documenti e contratti con firma elettronica avanzata.', 'firma apposta', 1000, 300, 150, [[10000, 0.30], [100000, 0.25], [null, 0.20]]],
    ['sigmar', 'Sigillo e marca temporale', 'Sigillo elettronico dell’azienda e marca temporale sui documenti emessi.', 'Garantire origine, integrità e data certa dei documenti emessi dall’azienda.', 'documento sigillato e marcato', 1000, 100, 50, [[10000, 0.05], [100000, 0.04], [null, 0.03]]],
    ['cons', 'Conservazione', 'Conservazione digitale a norma di documenti, contratti e fatture.', 'Conservare i documenti con valore legale per la durata prevista.', 'documento conservato', 5000, 200, 100, [[50000, 0.03], [500000, 0.02], [null, 0.01]]],
    ['not', 'Business Communication', 'Comunicazioni certificate e multicanale (SERCQ e multidelivery), con evidenze di recapito.', 'Comunicare con i clienti con comunicazioni certificate e tracciate su più canali.', 'comunicazione inviata', 5000, 250, 120, [[50000, 0.06], [500000, 0.05], [null, 0.04]]],
    ['wallet', 'Capability Wallet', 'RP-as-a-Service, Issuer-as-a-Service, EUDI Business Wallet: da definire.', 'Accettare e rilasciare credenziali verificabili tramite Wallet.', TBD, null, null, null, null, { soon: true }]
  ];
  /* Unità in forma breve, per i prezzi dello scaglione («0,25 € per firma»). */
  var PER = { ident: 'identificazione', doc: 'documento', firma: 'firma', sigmar: 'documento', cons: 'documento', not: 'comunicazione' };
  function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  var capabilities = S.map(function (s) {
    var o = s[9] || {}, tiers = null;
    if (s[8]) {
      var from = 1;
      tiers = s[8].map(function (t) { var x = { from: from, to: t[0], price: t[1] }; if (t[0] != null) from = t[0] + 1; return x; });
    }
    return { id: s[0], name: s[1], desc: s[2], purpose: s[3], deps: [], terms: o.soon ? TBD : TERMS, measure: s[4], step: s[5],
      fee: s[6], canone: s[7], tiers: tiers, per: PER[s[0]] || s[4], doc: DOC,
      img: 'img/servizi/' + s[0] + '.svg', soon: !!o.soon, single: !o.soon };
  });
  var index = {};
  capabilities.forEach(function (s) { index[s.id] = s; });
  /* Capability acquistabili: sono le righe della configurazione e del portale. */
  var services = capabilities.filter(function (s) { return s.single; });

  /* Pacchetti preconfigurati: capability incluse, senza opzionali. Non sono bundle a prezzo fisso: fee e canone restano
     calcolati dalla piattaforma sulle quantità stimate, con lo sconto pacchetto. */
  var P = [
    ['onboarding', 'Onboarding digitale', 'Acquisizione e verifica di un nuovo utente, con eventuale sottoscrizione iniziale.', ['ident', 'doc', 'firma', 'cons']],
    ['firma', 'Firma e contrattualizzazione', 'Predisposizione e sottoscrizione di contratti o documenti.', ['ident', 'doc', 'firma', 'sigmar', 'cons']],
    ['comunicazioni', 'Comunicazioni certificate', 'Creazione, invio e tracciamento di comunicazioni.', ['ident', 'doc', 'not', 'cons']],
    ['fatturazione', 'Fatturazione elettronica', 'Emissione, trasmissione e gestione della fattura fino alla conservazione.', ['ident', 'cons']],
    ['gruppo', 'Attivazione servizi di Gruppo', 'Raccolta di dati e documenti, inoltro della richiesta e monitoraggio dell’attivazione.', ['ident', 'doc', 'firma'], { soon: true }],
    ['wallet', 'Identità e credenziali tramite Wallet', 'Identificazione tramite Wallet o rilascio di credenziali verificabili.', ['wallet'], { soon: true }]
  ];
  var pacchetti = P.map(function (p) {
    var o = p[4] || {};
    return { id: p[0], name: p[1], desc: p[2], caps: p[3], img: 'img/pacchetti/' + p[0] + '.svg', soon: !!o.soon };
  });
  var pindex = {};
  pacchetti.forEach(function (p) { pindex[p.id] = p; });
  /* Sconto pacchetto: percentuale di fee e canone di ogni capability che appartiene ad almeno un pacchetto attivo,
     applicata una sola volta per capability. 10% = valore d'esempio. Non si applica al consumo. */
  var scontoPacchetto = 10;
  var SCONTO_PACCHETTO = 'Sconto pacchetto ' + scontoPacchetto + '%';

  /* Modalità assistita del commerciale: sconto percentuale su fee e canone, dopo lo sconto pacchetto, entro una soglia.
     SOGLIA_SCONTO = [DA DEFINIRE]: il valore 10 è solo dimostrativo. Oltre la soglia il sistema blocca, senza deroghe. */
  var sogliaSconto = 10;
  var SOGLIA_SCONTO_STATO = 'SOGLIA_SCONTO = [DA DEFINIRE]';

  function byId(id) { return own(index, id) ? index[id] : null; }
  function pacchettoById(id) { return own(pindex, id) ? pindex[id] : null; }
  function buyable(s) { return !!s && !s.soon && !!s.tiers; }
  /* Quantità stimata valida: almeno la minima, a multipli del passo (arrotondata per eccesso). */
  function fitQty(s, v) { var n = Math.ceil(v / s.step) * s.step; return Math.max(s.step, n); }
  /* Conversione dei dati salvati prima del pagamento a consumo (codici di configurazione, bozza di V-02):
     «sigillo» e «marca» diventano «sigmar» con la quantità maggiore; le capability uscite dal catalogo si ignorano. */
  function normalizeQty(q) {
    var out = {}, sm = 0;
    Object.keys(q || {}).forEach(function (k) {
      var v = Number(q[k]);
      if (!(v > 0)) return;
      if (k === 'sigillo' || k === 'marca' || k === 'sigmar') { sm = Math.max(sm, v); return; }
      if (buyable(byId(k))) out[k] = (out[k] || 0) + v;
    });
    if (sm) out.sigmar = sm;
    Object.keys(out).forEach(function (k) { out[k] = fitQty(byId(k), out[k]); });
    return out;
  }
  /* Configurazione salvata { qty, funnels: [{ id, qty }] } (anche nel vecchio formato con i gruppi funnel): i gruppi si
     espandono nelle loro capability, poi si converte come normalizeQty. Il risultato contiene solo capability e quantità. */
  function normalizeConfig(saved) {
    saved = saved || {};
    var raw = {};
    function addAll(q) {
      Object.keys(q || {}).forEach(function (k) {
        var v = Number(q[k]); if (!(v > 0)) return;
        raw[k] = (k === 'sigillo' || k === 'marca') ? Math.max(raw[k] || 0, v) : (raw[k] || 0) + v;
      });
    }
    (Array.isArray(saved.funnels) ? saved.funnels : []).forEach(function (g) { if (g && g.qty) addAll(g.qty); });
    addAll(saved.qty);
    return normalizeQty(raw);
  }
  function sameQty(a, b) {
    var x = normalizeQty(a), y = normalizeQty(b), kx = Object.keys(x).sort(), ky = Object.keys(y).sort();
    return kx.length === ky.length && kx.every(function (k, i) { return k === ky[i] && x[k] === y[k]; });
  }

  /* Contributi di una capability alla quantità stimata q: fee e canone crescono con la radice quadrata del rapporto con la
     quantità minima (a 4 volte la minima raddoppiano, a 9 volte triplicano). Formula d'esempio, arrotondata al centesimo. */
  function contrib(id, q) {
    var s = byId(id);
    if (!buyable(s) || !(q > 0)) return null;
    var k = Math.sqrt(q / s.step);
    return { fee: round(s.fee * k), canone: round(s.canone * k) };
  }
  /* Importo a consumo di n unità: ogni unità è pagata al prezzo dello scaglione in cui ricade.
     Esempio: 21.120 firme = 10.000 × 0,30 € + 11.120 × 0,25 € = 5.780,00 €. */
  function consumo(id, n) {
    var s = byId(id);
    if (!buyable(s) || !(n > 0)) return 0;
    var tot = 0, done = 0;
    s.tiers.forEach(function (t) {
      if (done >= n) return;
      var top = t.to == null ? n : Math.min(n, t.to), u = top - done;
      if (u > 0) { tot += u * t.price; done = top; }
    });
    return round(tot);
  }
  /* Ripartizione di n unità negli scaglioni: [{ n, from, to, price, unita, importo }] (solo gli scaglioni raggiunti). */
  function perScaglione(id, n) {
    var s = byId(id), out = [], done = 0;
    if (!buyable(s) || !(n > 0)) return out;
    s.tiers.forEach(function (t, i) {
      if (done >= n) return;
      var top = t.to == null ? n : Math.min(n, t.to), u = top - done;
      if (u > 0) { out.push({ n: i + 1, from: t.from, to: t.to, price: t.price, unita: u, importo: round(u * t.price) }); done = top; }
    });
    return out;
  }
  /* Scaglione in cui ricade l'unità n-esima: { n (numero dello scaglione, da 1), from, to, price }. */
  function scaglione(id, n) {
    var s = byId(id);
    if (!buyable(s)) return null;
    var i = 0;
    while (i < s.tiers.length - 1 && s.tiers[i].to != null && n > s.tiers[i].to) i++;
    var t = s.tiers[i];
    return { n: i + 1, from: t.from, to: t.to, price: t.price };
  }
  /* «Scaglione 2 · 0,25 € per firma» */
  function scaglioneLabel(id, n) { var t = scaglione(id, n); return t ? 'Scaglione ' + t.n + ' · ' + eur(t.price) + ' per ' + byId(id).per : ''; }
  /* Pacchetti attivi di una configurazione. sel: pacchetti selezionati dall'utente.
     - Un pacchetto selezionato è attivo finché tutte le sue capability restano selezionate.
     - Un pacchetto composto dalle capability scelte, anche senza clic, è attivo salvo che sia interamente contenuto in un altro
       pacchetto attivo (con Firma e contrattualizzazione attivo, Onboarding digitale e Fatturazione elettronica non lo sono,
       se non li seleziona l'utente). I pacchetti si esaminano dal più grande. */
  function recognize(qty, sel) {
    var has = {};
    Object.keys(qty || {}).forEach(function (k) { if (qty[k] > 0 && buyable(byId(k))) has[k] = true; });
    var full = pacchetti.filter(function (p) { return !p.soon && p.caps.every(function (c) { return has[c]; }); });
    var picked = (sel || []).filter(function (id, i, a) { return a.indexOf(id) === i; });
    var active = full.filter(function (p) { return picked.indexOf(p.id) >= 0; });
    function inside(p, q) { return q !== p && p.caps.every(function (c) { return q.caps.indexOf(c) >= 0; }); }
    full.slice().sort(function (a, b) { return b.caps.length - a.caps.length; }).forEach(function (p) {
      if (active.indexOf(p) >= 0) return;
      if (!active.some(function (q) { return inside(p, q); })) active.push(p);
    });
    return pacchetti.filter(function (p) { return active.indexOf(p) >= 0; });
  }
  function pct(n, p) { return round(n * p / 100); }
  /* Prezzo d'acquisto di una configurazione {idCapability: quantità stimata}, con i pacchetti selezionati sel: righe con i
     contributi e i pacchetti attivi della capability, pacchetti attivi, fee di attivazione e canone mensile (listino, sconto
     pacchetto una sola volta per capability, netto) e primo pagamento (fee + primo canone). */
  function quote(qty, sel) {
    var q = normalizeQty(qty), rec = recognize(q, sel), inP = {};
    rec.forEach(function (p) { p.caps.forEach(function (c) { (inP[c] = inP[c] || []).push(p.id); }); });
    var lines = services.filter(function (s) { return q[s.id] > 0; }).map(function (s) {
      var c = contrib(s.id, q[s.id]), ps = inP[s.id] || [];
      return { id: s.id, name: s.name, qty: q[s.id], measure: s.measure, fee: c.fee, canone: c.canone, pacchetti: ps, pacchetto: ps[0] || null };
    });
    function sum(l, k) { return round(l.reduce(function (a, x) { return a + x[k]; }, 0)); }
    var packs = rec.map(function (p) {
      var l = lines.filter(function (x) { return x.pacchetti.indexOf(p.id) >= 0; });
      return { id: p.id, name: p.name, caps: p.caps.slice(), fee: sum(l, 'fee'), canone: sum(l, 'canone'),
        selected: (sel || []).indexOf(p.id) >= 0 };
    });
    var covered = lines.filter(function (x) { return x.pacchetti.length; });
    var feeListino = sum(lines, 'fee'), canoneListino = sum(lines, 'canone');
    var scontoFee = pct(sum(covered, 'fee'), scontoPacchetto), scontoCanone = pct(sum(covered, 'canone'), scontoPacchetto);
    var fee = round(feeListino - scontoFee), canone = round(canoneListino - scontoCanone);
    return { qty: q, lines: lines, pacchetti: packs, feeListino: feeListino, scontoFee: scontoFee, fee: fee,
      canoneListino: canoneListino, scontoCanone: scontoCanone, canone: canone, primo: round(fee + canone) };
  }
  /* Codice sconto del commerciale su un preventivo di quote(): si applica dopo lo sconto pacchetto, su fee e canone.
     Per ciascuno restituisce importo dopo lo sconto pacchetto, sconto e netto; primo = fee netta + primo canone netto. */
  function scontoCodice(qt, p) {
    var k = p > 0 ? p : 0;
    function part(n) { var d = pct(n, k); return { listino: n, sconto: d, netto: round(n - d) }; }
    var fee = part(qt.fee), canone = part(qt.canone);
    return { pct: k, fee: fee, canone: canone, primo: { listino: qt.primo, sconto: round(fee.sconto + canone.sconto), netto: round(fee.netto + canone.netto) } };
  }
  /* Pacchetto alle quantità minime delle sue capability: contributi, totali, sconto pacchetto e importi scontati. */
  function pacchettoPrice(id) {
    var p = pacchettoById(id);
    if (!p || p.soon) return null;
    var q = {}; p.caps.forEach(function (c) { q[c] = byId(c).step; });
    var x = quote(q, [p.id]);
    return { lines: x.lines, feeListino: x.feeListino, scontoFee: x.scontoFee, fee: x.fee, canoneListino: x.canoneListino, scontoCanone: x.scontoCanone, canone: x.canone };
  }
  /* Pacchetti acquistabili che includono la capability (per la Capability Wallet anche quelli Prossimamente). */
  function pacchettiOf(capId) {
    var s = byId(capId);
    return pacchetti.filter(function (p) { return (!p.soon || (s && s.soon)) && p.caps.indexOf(capId) >= 0; });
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
  // Dipendenze non soddisfatte: [{ id, name, missing: [nomi] }]
  function missingDeps(config) {
    return services.filter(function (s) { return config && config[s.id] > 0; }).map(function (s) {
      var miss = s.deps.filter(function (d) { return !(config[d] > 0); }).map(function (d) { return byId(d).name; });
      return { id: s.id, name: s.name, missing: miss };
    }).filter(function (x) { return x.missing.length; });
  }

  /* Stato di soglia di una capability rispetto alla quantità stimata, con le soglie di M1-07 (attenzione e critica in %):
     ok (Regolare), warn (Attenzione), crit (Critico), out (Oltre la stima, dal 100%). Nessuno stato genera addebiti. */
  var SOGLIE = { warn: 70, crit: 90 };
  var STATI = { ok: 'Regolare', warn: 'Attenzione', crit: 'Critico', out: 'Oltre la stima' };
  var ANTICIPATO = 'Superamento anticipato';
  function statoSoglia(usato, stima, soglie) {
    var t = soglie || SOGLIE, p = stima > 0 ? usato / stima * 100 : 0;
    return p >= 100 ? 'out' : p >= t.crit ? 'crit' : p >= t.warn ? 'warn' : 'ok';
  }

  /* Cliente di esempio della demo (Assicurazioni Aurora S.p.A.): unica fonte di quantità e importi mostrati nelle pagine.
     Configurazione di sole capability, senza pacchetti riconosciuti, con le quantità stimate del periodo contrattuale.
     consumi[id] = [usato ad oggi, consumo previsto a fine periodo, data prevista di superamento della stima o null, ritmo].
     Stati: Firma elettronica avanzata (FEA) oltre la stima, Document Composition critica, Business Communication in
     attenzione, Conservazione regolare. Il consumo si paga per scaglioni; il superamento della stima non ha effetti economici. */
  var esempio = {
    cliente: 'Assicurazioni Aurora S.p.A.',
    config: { doc: 10000, firma: 20000, not: 50000, cons: 25000 },
    consumi: {
      firma: [21120, 34400, '17 ott 2026', 1.60], doc: [9220, 15010, '13 nov 2026', 1.40], not: [39700, 64614, '17 dic 2026', 1.20],
      cons: [11400, 18570, null, 0.69]
    },
    rinnovo: '28 feb 2027',
    /* Unità consumate negli ultimi mesi fatturati (fanno parte dell'usato ad oggi); l'ultimo è la fattura aperta. */
    mesi: [
      { label: 'settembre 2026', breve: 'settembre', num: 'FT-2026-10007', data: '2 ott 2026', scadenza: '31 ott 2026', unita: { firma: 2770, doc: 1326, not: 5210, cons: 1374 } },
      { label: 'ottobre 2026', breve: 'ottobre', num: 'FT-2026-11012', data: '2 nov 2026', scadenza: '30 nov 2026', unita: { firma: 2640, doc: 1268, not: 4960, cons: 1312 } }
    ],
    /* Aggiornamento della stima in corso (modifica dell'offerta): FEA da 20.000 a 25.000 firme, con canone ricalcolato. */
    stimaInCorso: { id: 'firma', da: 20000, a: 25000, ordine: 'ORD-2026-1187' }
  };
  // Fee e canone dell'offerta in corso, calcolati con le funzioni del catalogo.
  esempio.offerta = function () { return quote(esempio.config); };
  // Dettaglio dei consumi di una capability configurata.
  esempio.consumo = function (id, soglie) {
    var s = byId(id), c = esempio.consumi[id], q = esempio.config[id] || 0;
    if (!s || !c) return null;
    var st = statoSoglia(c[0], q, soglie);
    return { id: id, name: s.name, measure: s.measure, per: s.per, stima: q, usato: c[0], previsto: c[1], pct: round(c[0] / q * 100),
      pctPrevisto: round(c[1] / q * 100), stato: st, statoLabel: STATI[st], superamento: c[2], ritmo: c[3],
      anticipato: st !== 'out' && c[1] > q, oltre: Math.max(0, c[0] - q), residuo: Math.max(0, q - c[0]),
      maturato: consumo(id, c[0]), previstoEur: consumo(id, c[1]), scaglione: scaglione(id, c[0]), scaglionePrevisto: scaglione(id, c[1]),
      scaglioneLabel: scaglioneLabel(id, c[0]) };
  };
  // Capability configurate, nell'ordine del catalogo.
  esempio.capability = function (soglie) {
    return services.filter(function (s) { return esempio.consumi[s.id]; }).map(function (s) { return esempio.consumo(s.id, soglie); });
  };
  // Importo a consumo maturato ad oggi e previsto a fine periodo, per l'insieme delle capability.
  esempio.consumoMaturato = function () { return round(esempio.capability().reduce(function (a, x) { return a + x.maturato; }, 0)); };
  esempio.consumoPrevisto = function () { return round(esempio.capability().reduce(function (a, x) { return a + x.previstoEur; }, 0)); };
  /* Fattura del mese: canone mensile del tenant e consumi del mese, ai prezzi degli scaglioni (gli scaglioni si contano
     sull'usato cumulato del periodo contrattuale). Periodicità della fatturazione dei consumi: [DA DEFINIRE], nel prototipo mensile. */
  esempio.fatturaMese = function (i) {
    var M = esempio.mesi, k = i == null ? M.length - 1 : i, m = M[k];
    var righe = services.filter(function (s) { return m.unita[s.id]; }).map(function (s) {
      var dopo = M.slice(k + 1).reduce(function (a, x) { return a + (x.unita[s.id] || 0); }, 0);
      var fine = esempio.consumi[s.id][0] - dopo, inizio = fine - m.unita[s.id];
      return { id: s.id, name: s.name, per: s.per, unita: m.unita[s.id], importo: round(consumo(s.id, fine) - consumo(s.id, inizio)), scaglioneLabel: scaglioneLabel(s.id, fine) };
    });
    var consumi = round(righe.reduce(function (a, r) { return a + r.importo; }, 0)), canone = esempio.offerta().canone;
    return { num: m.num, data: m.data, scadenza: m.scadenza, mese: m.label, breve: m.breve, righe: righe, consumi: consumi, canone: canone, totale: round(consumi + canone) };
  };
  // Canone mensile prima e dopo l'aggiornamento della stima in corso.
  esempio.stimaInCorsoCanone = function () {
    var u = esempio.stimaInCorso, q = Object.assign({}, esempio.config); q[u.id] = u.a;
    var prima = esempio.offerta().canone, dopo = quote(q).canone;
    return { prima: prima, dopo: dopo, diff: round(dopo - prima) };
  };

  function round(n) { return Math.round(n * 100) / 100; }
  function grp(n, opt) { return n.toLocaleString('it-IT', Object.assign({ useGrouping: 'always' }, opt || {})); }
  /* Formato valuta unico del sito: separatore delle migliaia, due decimali e simbolo dopo l'importo («1.234,56 €»);
     i negativi hanno il segno meno tipografico («−93,00 €»). */
  function dec2(n) { return grp(Math.abs(n), { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  /* Tra importo e simbolo c'è uno spazio non separabile, così «€» non va mai a capo da solo. */
  var NB = '\u00A0';
  function eur(n) { return (n < 0 ? '−' : '') + dec2(n) + NB + '€'; }
  var eur2 = eur; /* alias storico */
  /* Importi abbreviati degli indicatori e dei grafici della console: n in euro, due decimali, «38,00 k€» e «3,42 M€»
     (da un milione di euro in su si passa a M€). */
  function eurK(n) { var a = Math.abs(n), s = n < 0 ? '−' : ''; return a >= 999995 ? s + dec2(a / 1e6) + NB + 'M€' : s + dec2(a / 1e3) + NB + 'k€'; }
  function num(n) { return grp(n); }
  /* Prezzo unitario come numero con due decimali (es. «0,20»), senza simbolo: per gli importi usare eur. */
  function unit2(n) { return dec2(n); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  window.DTP = {
    services: services, capabilities: capabilities, byId: byId, buyable: buyable, normalizeQty: normalizeQty, normalizeConfig: normalizeConfig,
    sameQty: sameQty, fitQty: fitQty, contrib: contrib, consumo: consumo, perScaglione: perScaglione, scaglione: scaglione, scaglioneLabel: scaglioneLabel,
    recognize: recognize, quote: quote, scontoCodice: scontoCodice,
    SOGLIE: SOGLIE, STATI: STATI, ANTICIPATO: ANTICIPATO, statoSoglia: statoSoglia,
    pacchetti: pacchetti, pacchettoById: pacchettoById, pacchettoPrice: pacchettoPrice, pacchettiOf: pacchettiOf,
    scontoPacchetto: scontoPacchetto, SCONTO_PACCHETTO: SCONTO_PACCHETTO, ESEMPIO: ESEMPIO,
    missingDeps: missingDeps, esempio: esempio,
    sogliaSconto: sogliaSconto, SOGLIA_SCONTO_STATO: SOGLIA_SCONTO_STATO, checkSconto: checkSconto,
    eur: eur, eur2: eur2, eurK: eurK, num: num, unit2: unit2, esc: esc
  };
})();
