/* V04 – scheda della capability (?servizio=<id>) o del pacchetto preconfigurato (?pacchetto=<id>; ?funnel=<id> resta come
   alias), con i contenuti del catalogo condiviso (dtp-catalogo.js). «Acquista» apre V-02 con la capability, o con tutte le
   capability del pacchetto, selezionate alla quantità minima; «Contatta un consulente» apre V-05 con l'elemento già indicato.
   Gli elementi Prossimamente hanno la scheda, senza «Acquista». Prezzi, scaglioni, fee, canone e sconto pacchetto sono
   valori d'esempio. */
(function () {
  var D = window.DTP, e = D.esc;
  var $ = function (id) { return document.getElementById(id); };

  var id = '', pid = '', qs, isP = false;
  try {
    qs = new URLSearchParams(window.location.search); id = (qs.get('servizio') || '').trim();
    isP = qs.has('pacchetto') || qs.has('funnel');
    pid = (qs.get('pacchetto') || qs.get('funnel') || '').trim();
  } catch (x) {}
  var s = isP ? D.pacchettoById(pid) : D.byId(id);

  if (!s) {
    document.title = 'Servizio non trovato – Digital Trust Platform';
    $('titolo-servizio').textContent = 'Servizio non trovato';
    $('h-desc').textContent = 'Il pacchetto o la capability richiesti non sono nel catalogo. Torna alla vetrina per consultare tutta l’offerta.';
    $('h-fam').textContent = 'Pacchetti preconfigurati e capability';
    $('h-buy').textContent = 'Torna alla vetrina'; $('h-buy').href = 'vetrina-V01-catalogo.html';
    ['tabs', 'caratteristiche', 'offerta', 'video', 'faq', 'documentazione'].forEach(function (k) { $(k).hidden = true; });
    return;
  }

  var VE = D.ESEMPIO || 'valore d’esempio';
  var param = (isP ? 'pacchetto=' : 'servizio=') + encodeURIComponent(s.id);
  var buyUrl = 'vetrina-V02-contratto.html?' + param;
  var askUrl = 'vetrina-V05-consulente.html?' + param;
  function names(list) { return list.map(function (x) { return x.name; }).join(', '); }
  function capLink(c) { return '<a href="vetrina-V04-servizio.html?servizio=' + encodeURIComponent(c.id) + '">' + e(c.name) + '</a>'; }
  var caps = isP ? s.caps.map(D.byId) : [];
  var pp = isP ? D.pacchettoPrice(s.id) : null;

  /* Presentazione */
  document.title = s.name + ' – Digital Trust Platform';
  $('crumb').insertAdjacentHTML('beforeend', '<li><span>' + (isP ? 'Pacchetto preconfigurato' : 'Capability') + '</span></li><li><span aria-current="page">' + e(s.name) + '</span></li>');
  $('h-fam').textContent = isP ? 'Pacchetto preconfigurato' : 'Capability';
  $('titolo-servizio').textContent = s.name;
  $('h-desc').textContent = s.desc;
  if (isP) { var img = document.querySelector('.pv-hero-img img'); if (img) img.src = s.img; }
  if (s.soon) {
    $('h-fam').insertAdjacentHTML('afterend', ' <span class="soon inl" data-testid="pastiglia-prossimamente">Prossimamente</span>');
    $('h-price').innerHTML = '<b>Prezzo [DA DEFINIRE]</b><span>' + (isP ? 'Pacchetto' : 'Capability') + ' non ancora acquistabile</span>';
    ['h-buy', 't-buy', 'b-buy'].forEach(function (k) { $(k).remove(); });
    $('h-ask').href = askUrl; $('b-ask').href = askUrl;
  } else {
    $('h-price').innerHTML = isP
      ? '<b>' + D.eur(pp.canone) + ' al mese · fee ' + D.eur(pp.fee) + '</b><span>alle quantità stimate minime, con sconto pacchetto ' + D.scontoPacchetto + '% · utilizzo a consumo · ' + VE + '</span>'
      : '<b>A consumo da ' + D.eur(s.tiers[0].price) + '</b><span>per ' + e(s.measure) + ' · canone ' + D.eur(s.canone) + ' al mese e fee ' + D.eur(s.fee) + ' alla quantità stimata minima di ' + D.num(s.step) + ' · ' + VE + '</span>';
    ['h-buy', 't-buy', 'b-buy'].forEach(function (k) { $(k).href = buyUrl; $(k).setAttribute('aria-label', 'Acquista ' + s.name); });
    ['h-ask', 'b-ask'].forEach(function (k) { $(k).href = askUrl; });
  }
  var utilAsk = document.querySelector('.pv-util-r > a'); if (utilAsk) utilAsk.href = askUrl;

  /* Caratteristiche */
  var IC = {
    cosa: '<path d="M5 4h10l4 4v12H5z"/><path d="M15 4v4h4M8 12h8M8 16h6"/>',
    perche: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1"/>',
    dip: '<path d="M8 7h8M8 17h8"/><rect x="3" y="4" width="5" height="6" rx="1.5"/><rect x="16" y="4" width="5" height="6" rx="1.5"/><rect x="16" y="14" width="5" height="6" rx="1.5"/><path d="M5.5 10v7H16"/>',
    cond: '<path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z"/><path d="M9 12l2 2 4-4"/>'
  };
  function tile(ic, title, text) {
    return '<article class="card pv-tile"><span class="ic"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + IC[ic] + '</svg></span><h3>' + title + '</h3><p>' + text + '</p></article>';
  }
  var deps = isP ? [] : s.deps.map(D.byId);
  if (isP) {
    $('car-lead').textContent = 'Il risultato del pacchetto ' + s.name + ' e le capability che lo compongono.';
    $('tiles').innerHTML =
      tile('perche', 'Risultato per il cliente', e(s.desc)) +
      tile('cosa', 'Capability incluse', '<span data-testid="capability-incluse">' + caps.map(capLink).join(', ') + '</span>') +
      tile('dip', 'Pagamento a consumo', 'Ogni capability si paga a consumo, ai prezzi dei suoi scaglioni: il prezzo per unità scende al crescere del consumo. La quantità stimata non è un limite.') +
      tile('cond', 'Sconto pacchetto', s.soon ? 'Pacchetto non ancora acquistabile: prezzo e condizioni [DA DEFINIRE].' : 'Selezionando tutte le capability del pacchetto ottieni lo sconto pacchetto del ' + D.scontoPacchetto + '% (' + VE + ') su fee di attivazione e canone mensile. Lo sconto non si applica al consumo.');
  } else {
    $('car-lead').textContent = 'Cosa fa ' + s.name + ', a cosa serve e a quali condizioni si utilizza.';
    $('tiles').innerHTML =
      tile('cosa', 'Cosa fa', e(s.desc)) +
      tile('perche', 'A cosa serve', e(s.purpose)) +
      tile('dip', 'Dipendenze', deps.length ? 'Richiede ' + e(names(deps)) + ': all\'acquisto viene selezionata automaticamente.' : 'Nessuna: si può acquistare da sola.') +
      tile('cond', 'Condizioni di utilizzo', e(s.terms));
  }

  /* Offerta e prezzi */
  function tiersTable(c, caption) {
    return '<table class="ftable" data-testid="tabella-scaglioni"><caption class="sr">' + e(caption) + '</caption><thead><tr><th>Scaglione</th><th>Consumo (' + e(c.measure) + ')</th><th class="n">Prezzo per unità</th></tr></thead><tbody>' +
      c.tiers.map(function (t, i) {
        var range = t.to == null ? 'oltre ' + D.num(t.from - 1) : t.from === 1 ? 'fino a ' + D.num(t.to) : 'da ' + D.num(t.from) + ' a ' + D.num(t.to);
        return '<tr><td>' + (i + 1) + '</td><td>' + range + '</td><td class="n">' + D.eur(t.price) + '</td></tr>';
      }).join('') + '</tbody></table>';
  }
  var FACTS = '<li><span>Durata</span><strong>12 mesi dall\'attivazione, rinnovo non tacito</strong></li>';
  if (s.soon) {
    $('price-card').innerHTML = '<span class="eyebrow">Prezzo</span><div class="pv-amount"><b>[DA DEFINIRE]</b><span>' + (isP ? 'Pacchetto' : 'Capability') + ' non ancora acquistabile</span></div>' +
      '<ul class="pv-facts">' + (isP ? '<li><span>Capability</span><strong>' + e(names(caps)) + '</strong></li>' : '<li><span>Unità di misura</span><strong data-testid="unita-misura">[DA DEFINIRE]</strong></li>') +
      '<li><span>Prezzi a consumo, fee e canone</span><strong>[DA DEFINIRE]</strong></li></ul>';
  } else if (isP) {
    $('price-card').innerHTML = '<h3 style="margin:0">Fee e canone alle quantità stimate minime</h3>' +
      '<table class="ftable" data-testid="tabella-pacchetto"><caption class="sr">Contributi delle capability del pacchetto ' + e(s.name) + ' a fee e canone</caption><thead><tr><th>Capability</th><th class="n">Quantità stimata</th><th class="n">Fee di attivazione</th><th class="n">Canone mensile</th></tr></thead><tbody>' +
      pp.lines.map(function (l) { return '<tr><td>' + capLink(D.byId(l.id)) + '</td><td class="n">' + D.num(l.qty) + '</td><td class="n">' + D.eur(l.fee) + '</td><td class="n">' + D.eur(l.canone) + '</td></tr>'; }).join('') +
      '<tr><td colspan="2"><strong>Totale</strong></td><td class="n"><strong>' + D.eur(pp.feeListino) + '</strong></td><td class="n"><strong>' + D.eur(pp.canoneListino) + '</strong></td></tr>' +
      '<tr><td colspan="2">Sconto pacchetto ' + D.scontoPacchetto + '% (' + VE + ')</td><td class="n disc">−' + D.eur(pp.scontoFee) + '</td><td class="n disc">−' + D.eur(pp.scontoCanone) + '</td></tr>' +
      '<tr><td colspan="2"><strong>Con lo sconto pacchetto</strong>, IVA esclusa</td><td class="n"><strong>' + D.eur(pp.fee) + '</strong></td><td class="n"><strong>' + D.eur(pp.canone) + '</strong></td></tr></tbody></table>' +
      '<ul class="pv-facts" style="margin-top:14px"><li><span>Utilizzo</span><strong>a consumo, ai prezzi degli scaglioni di ciascuna capability</strong></li>' +
      '<li><span>Sconto pacchetto</span><strong>su fee e canone, non sul consumo; prima di un eventuale codice sconto</strong></li>' +
      '<li><span>Quantità più alte</span><strong>fee e canone crescono in misura meno che proporzionale · ' + VE + '</strong></li>' + FACTS + '</ul>';
  } else {
    var mult = [1, 4, 9].map(function (k) { var q = s.step * k, c = D.contrib(s.id, q); return '<tr><td>' + D.num(q) + '</td><td class="n">' + D.eur(c.fee) + '</td><td class="n">' + D.eur(c.canone) + '</td></tr>'; }).join('');
    $('price-card').innerHTML =
      '<h3 style="margin:0">Prezzo a consumo · ' + e(s.name) + '</h3>' + tiersTable(s, 'Prezzo a consumo per scaglioni di ' + s.name) +
      '<h3 style="margin:22px 0 0">Fee e canone per quantità stimata annua</h3>' +
      '<table class="ftable" data-testid="tabella-fee-canone"><caption class="sr">Fee di attivazione e canone mensile per quantità stimata</caption><thead><tr><th>Quantità stimata</th><th class="n">Fee di attivazione</th><th class="n">Canone mensile</th></tr></thead><tbody>' + mult + '</tbody></table>' +
      '<p class="muted" style="font-size:12px;margin:8px 0 0">Quantità minima e passo: ' + D.num(s.step) + '. Valori d’esempio, IVA esclusa.</p>' +
      '<ul class="pv-facts" style="margin-top:14px"><li><span>Unità di misura</span><strong data-testid="unita-misura">' + e(s.measure) + '</strong></li>' +
      '<li><span>Quantità stimata</span><strong>non è un limite: si pagano le unità consumate</strong></li>' + FACTS + '</ul>';
  }
  if (s.soon) {
    $('buy-box').innerHTML = '<h3 id="t-buy-box">' + e(s.name) + ' · Prossimamente</h3><p>' + (isP ? 'Il pacchetto' : 'La capability') + ' non è ancora acquistabile. Un consulente Postel può darti informazioni sulla disponibilità.</p>' +
      '<a class="btn btn-o" href="' + askUrl + '">Contatta un consulente</a>';
  } else if (isP) {
    $('buy-box').innerHTML = '<h3 id="t-buy-box">Acquista ' + e(s.name) + '</h3>' +
      '<p>Si apre la configurazione con <strong>' + caps.length + ' capability</strong> selezionate alla quantità stimata minima e lo sconto pacchetto.</p>' +
      '<ul><li>Puoi aumentare le quantità stimate e aggiungere altre capability.</li><li>Se togli una capability del pacchetto lo sconto pacchetto non si applica più.</li><li>Il contratto è firmato dal legale rappresentante dell\'azienda.</li></ul>' +
      '<a class="btn btn-p btn-lg" href="' + buyUrl + '">Acquista</a>' +
      '<a class="btn btn-o" href="' + askUrl + '">Contatta un consulente</a>';
  } else {
    $('buy-box').innerHTML =
      '<h3 id="t-buy-box">Acquista ' + e(s.name) + '</h3>' +
      '<p>Si apre la configurazione con <strong>' + e(s.name) + '</strong> selezionata alla quantità stimata minima di ' + D.num(s.step) + '.</p>' +
      '<ul><li>Prima di proseguire puoi cambiare la quantità stimata o aggiungere altre capability e pacchetti.</li><li>Puoi generare un codice e completare l\'acquisto in un secondo momento.</li><li>Il contratto è firmato dal legale rappresentante dell\'azienda.</li></ul>' +
      '<a class="btn btn-p btn-lg" href="' + buyUrl + '">Acquista</a>' +
      '<a class="btn btn-o" href="' + askUrl + '">Contatta un consulente</a>';
  }

  /* Video */
  var play = '<span aria-hidden="true"><svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg></span>';
  $('videos').innerHTML = [['Presentazione ' + (isP ? 'del pacchetto' : 'della capability'), 'Cosa offre ' + s.name + ' e in quali processi si usa.'], ['Come si usa', 'I passi principali per usare ' + (isP ? 'il pacchetto' : 'la capability') + ' nei tuoi processi.']].map(function (v) {
    return '<article class="card pv-video"><div class="frame">' + play + '<small>[VIDEO DA FORNIRE A CURA DI POSTEL]</small></div><div class="meta"><h3>' + e(v[0]) + '</h3><p>' + e(v[1]) + ' Video non disponibile nel prototipo.</p></div></article>';
  }).join('');

  /* Domande frequenti: risposte dalle regole del percorso di acquisto. */
  var AFTER = 'Poi inserisci i dati dell\'azienda e del legale rappresentante, scarichi il contratto, lo firmi e lo carichi. Dopo la verifica della firma e il pagamento della prima fattura (fee di attivazione e primo canone) ricevi via e-mail il contratto e l’accesso all’area clienti.';
  var COMMON = [
    ['Come si paga l\'utilizzo?', 'A consumo: ogni unità è fatturata al prezzo dello scaglione in cui ricade e il prezzo per unità scende al crescere del consumo. La quantità stimata serve a calcolare fee e canone e non costituisce un limite. Valori d’esempio.'],
    ['Posso completare l\'acquisto in un secondo momento?', 'Sì. Dal riepilogo dell\'ordine puoi generare un codice di configurazione: inserendolo più tardi ritrovi capability e quantità stimate e riprendi il percorso.'],
    ['Il contratto si rinnova automaticamente?', 'No, il rinnovo non è tacito. Prima della scadenza ricevi gli avvisi; senza rinnovo l\'accesso ai servizi è disabilitato e i dati sono conservati per [DA DEFINIRE] giorni, poi cancellati.'],
    ['Chi può firmare il contratto?', 'Il contratto del primo acquisto è firmato dal legale rappresentante dell\'azienda con firma digitale.']
  ];
  var faq = s.soon ? [
    [s.name + ' si può acquistare?', 'Non ancora: ' + (isP ? 'il pacchetto è indicato' : 'la capability è indicata') + ' come «Prossimamente». Prezzi, unità di misura e disponibilità sono [DA DEFINIRE].'],
    ['Come posso avere informazioni?', 'Con «Contatta un consulente» un consulente Postel ti ricontatta.'],
    ['Domande specifiche', '[CONTENUTO DA FORNIRE A CURA DI POSTEL]']
  ] : isP ? [
    ['Come si acquista ' + s.name + '?', 'Con «Acquista» si apre la configurazione con tutte le capability del pacchetto selezionate alla quantità stimata minima. Puoi aumentare le quantità e aggiungere altre capability. ' + AFTER],
    ['Come funziona lo sconto pacchetto?', 'Lo sconto pacchetto del ' + D.scontoPacchetto + '% (' + VE + ') si calcola su fee di attivazione e canone mensile delle capability del pacchetto. Si applica anche quando selezioni le capability una per una. Non si applica al consumo.'],
    ['Posso togliere una capability del pacchetto?', 'Sì: le altre capability restano selezionate, ma il pacchetto non è più completo e lo sconto pacchetto non si applica.'],
    ['Lo sconto pacchetto si somma al codice sconto del commerciale?', 'Sì: il codice sconto si applica su fee e canone già ridotti dallo sconto pacchetto, entro la soglia del sistema.']
  ].concat(COMMON, [['Domande specifiche sul pacchetto', '[CONTENUTO DA FORNIRE A CURA DI POSTEL]']]) : [
    ['Come si acquista ' + s.name + '?', 'Con «Acquista» si apre la configurazione con la capability selezionata alla quantità stimata minima. Puoi cambiare la quantità stimata. ' + AFTER],
    ['Qual è la quantità stimata minima?', 'La quantità stimata minima è di ' + D.num(s.step) + ' unità; si possono indicare quantità maggiori a multipli di ' + D.num(s.step) + '. Fee e canone crescono in misura meno che proporzionale alla quantità stimata.'],
    ['La capability richiede altre capability?', deps.length ? 'Sì: richiede ' + names(deps) + ', che viene selezionata automaticamente alla quantità minima.' : 'No, si può acquistare da sola.']
  ].concat(COMMON, [['Domande specifiche sulla capability', '[CONTENUTO DA FORNIRE A CURA DI POSTEL]']]);
  $('faq-list').innerHTML = faq.map(function (q, i) {
    return '<details' + (i === 0 ? ' open' : '') + '><summary>' + e(q[0]) + '</summary><div><p>' + e(q[1]) + '</p></div></details>';
  }).join('');

  /* Documentazione e servizi correlati */
  $('doc-box').innerHTML =
    '<h3 style="font-size:18px">Documentazione</h3>' +
    '<div class="file"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#0047BB" stroke-width="1.8" aria-hidden="true"><path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/></svg><span class="n">Scheda tecnica di ' + e(s.name) + '<small>' + e(s.doc || '[DOCUMENTAZIONE DA FORNIRE]') + '</small></span><a class="btn btn-o" aria-disabled="true" role="link" tabindex="0" id="doc-dl">Scarica</a></div>' +
    '<p class="muted" style="margin:0;font-size:13px">Approfondimenti: [CONTENUTO DA FORNIRE A CURA DI POSTEL]</p>';
  $('doc-dl').addEventListener('click', function (ev) { ev.preventDefault(); });
  function relGroup(title, list, tag) {
    if (!list.length) return '';
    return '<div class="pv-group"><h3>' + title + '</h3><div class="pv-rel">' + list.map(function (x) {
      var pk = !!x.caps, href = 'vetrina-V04-servizio.html?' + (pk ? 'pacchetto=' : 'servizio=') + encodeURIComponent(x.id);
      var sub = x.soon ? 'Prossimamente' : pk ? D.eur(D.pacchettoPrice(x.id).canone) + ' al mese con sconto pacchetto · ' + VE : 'a consumo da ' + D.eur(x.tiers[0].price) + ' per ' + x.measure;
      return '<a href="' + href + '"><em>' + e(tag) + '</em><b>' + e(x.name) + '</b><small>' + e(sub) + '</small></a>';
    }).join('') + '</div></div>';
  }
  var rel;
  if (isP) rel = relGroup('Capability del pacchetto', caps, 'Inclusa');
  else {
    var inPacks = D.pacchetti.filter(function (p) { return p.caps.indexOf(s.id) >= 0; });
    var requiredBy = D.services.filter(function (x) { return x.deps.indexOf(s.id) >= 0; });
    rel = relGroup('Pacchetti che la includono', inPacks, 'Pacchetto') +
      relGroup('Capability richieste', deps, 'Richiesta') + relGroup('Capability che la richiedono', requiredBy, 'La richiede');
  }
  $('rel-box').innerHTML = rel || '<p class="muted">Nessun pacchetto o capability correlati.</p>';

  /* Sezione corrente nella navigazione interna */
  var links = [].slice.call(document.querySelectorAll('#tabs nav a'));
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (en) {
      en.forEach(function (x) {
        if (!x.isIntersecting) return;
        links.forEach(function (a) { a.setAttribute('aria-current', String(a.getAttribute('href') === '#' + x.target.id)); });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    links.forEach(function (a) { var t = document.querySelector(a.getAttribute('href')); if (t) io.observe(t); });
  }
})();
