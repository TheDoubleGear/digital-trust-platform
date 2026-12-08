/* V04 – scheda della capability (?servizio=<id>) o del funnel (?funnel=<id>), con i contenuti del catalogo condiviso (dtp-catalogo.js).
   «Acquista» apre V-02 con la capability alla quantità minima o con il funnel nel carrello (capability incluse e opzionali
   alla quantità minima); «Contatta un consulente» apre V-05 con l'elemento già indicato. Gli elementi Prossimamente
   hanno la scheda, senza «Acquista». */
(function () {
  var D = window.DTP, e = D.esc;
  var $ = function (id) { return document.getElementById(id); };

  var id = '', fid = '', qs;
  try { qs = new URLSearchParams(window.location.search); id = (qs.get('servizio') || '').trim(); fid = (qs.get('funnel') || '').trim(); } catch (x) {}
  var isF = !!(qs && qs.has && qs.has('funnel'));
  var cap = !isF ? D.byId(id) : null;
  var s = isF ? D.funnelById(fid) : (cap && (cap.single || cap.soon) ? cap : null);

  if (!s) {
    document.title = 'Servizio non trovato – Digital Trust Platform';
    $('titolo-servizio').textContent = 'Servizio non trovato';
    $('h-desc').textContent = 'Il funnel o la capability richiesti non sono nel catalogo. Torna alla vetrina per consultare tutta l’offerta.';
    $('h-fam').textContent = 'Funnel e capability';
    $('h-buy').textContent = 'Torna alla vetrina'; $('h-buy').href = 'vetrina-V01-catalogo.html';
    ['tabs', 'caratteristiche', 'offerta', 'video', 'faq', 'documentazione'].forEach(function (k) { $(k).hidden = true; });
    return;
  }

  var VE = D.ESEMPIO || 'valore d’esempio';
  var kind = isF ? 'funnel' : 'capability';
  var param = (isF ? 'funnel=' : 'servizio=') + encodeURIComponent(s.id);
  var buyUrl = 'vetrina-V02-contratto.html?' + param;
  var askUrl = 'vetrina-V05-consulente.html?' + param;
  function names(list) { return list.map(function (x) { return x.name; }).join(', '); }
  function capLink(c) { return '<a href="vetrina-V04-servizio.html?servizio=' + encodeURIComponent(c.id) + '">' + e(c.name) + '</a>'; }

  /* Presentazione */
  document.title = s.name + ' – Digital Trust Platform';
  $('crumb').insertAdjacentHTML('beforeend', '<li><span>' + (isF ? 'Funnel' : 'Capability') + '</span></li><li><span aria-current="page">' + e(s.name) + '</span></li>');
  $('h-fam').textContent = isF ? 'Funnel' : 'Capability';
  $('titolo-servizio').textContent = s.name;
  $('h-desc').textContent = s.desc;
  if (isF) { var img = document.querySelector('.pv-hero-img img'); if (img) img.src = s.img; }
  var fp = isF ? D.funnelPrice(s.id) : null;
  var per = !isF && s.measure && s.measure !== '[DA DEFINIRE]' ? s.measure : 'unità';
  if (s.soon) {
    $('h-fam').insertAdjacentHTML('afterend', ' <span class="soon inl" data-testid="pastiglia-prossimamente">Prossimamente</span>');
    $('h-price').innerHTML = '<b>Prezzo [DA DEFINIRE]</b><span>' + (isF ? 'Funnel evolutivo, non ancora acquistabile' : 'Non ancora acquistabile') + '</span>';
    ['h-buy', 't-buy', 'b-buy'].forEach(function (k) { $(k).remove(); });
    $('h-ask').href = askUrl; $('b-ask').href = askUrl;
  } else {
    $('h-price').innerHTML = isF
      ? '<b><span class="pr-old">' + D.eur2(fp.listino) + '</span>' + D.eur2(fp.netto) + '</b><span>capability incluse e opzionali alla quantità minima · sconto funnel ' + D.scontoFunnel + '% · ' + VE + '</span>'
      : '<b>' + D.unit2(s.unit) + ' €</b><span>per ' + e(per) + ' · quantità minima ' + D.num(s.step) + ' unità · ' + VE + '</span>';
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
  var deps = isF ? [] : s.deps.map(D.byId);
  if (isF) {
    var incl = s.incl.map(D.byId), opt = s.opt.map(D.byId);
    $('car-lead').textContent = 'Il risultato del funnel ' + s.name + ' e le capability che lo compongono.';
    $('tiles').innerHTML =
      tile('perche', 'Risultato per il cliente', e(s.desc)) +
      tile('cosa', 'Capability incluse', '<span data-testid="capability-incluse">' + incl.map(capLink).join(', ') + '</span>') +
      tile('dip', 'Capability opzionali', opt.length ? '<span data-testid="capability-opzionali">' + opt.map(function (c) { return capLink(c) + (s.optNote[c.id] ? ' (' + e(s.optNote[c.id]) + ')' : ''); }).join(', ') + '</span>: nel carrello puoi toglierle o aggiungerle.' : 'Nessuna.') +
      tile('cond', 'Sconto funnel', s.soon ? 'Funnel evolutivo, non ancora acquistabile: prezzo e condizioni [DA DEFINIRE].' : 'Acquistando il funnel ottieni lo sconto funnel del ' + D.scontoFunnel + '% (' + VE + ') sulla componente variabile delle sue capability. Togliendo una capability inclusa lo sconto non si applica più.');
  } else {
    $('car-lead').textContent = 'Cosa fa ' + s.name + ', a cosa serve e a quali condizioni si utilizza.';
    $('tiles').innerHTML =
      tile('cosa', 'Cosa fa', e(s.desc)) +
      tile('perche', 'A cosa serve', e(s.purpose)) +
      tile('dip', 'Dipendenze', deps.length ? 'Richiede ' + e(names(deps)) + ': all\'acquisto viene aggiunto automaticamente al carrello.' : 'Nessuna: si può acquistare da sola.') +
      tile('cond', 'Condizioni di utilizzo', e(s.terms));
  }

  /* Offerta e prezzi */
  if (isF && !s.soon) {
    $('price-card').innerHTML = '<table class="ftable" data-testid="tabella-funnel"><caption class="sr">Offerta e prezzi del funnel ' + e(s.name) + '</caption><thead><tr><th>Capability</th><th>Nel funnel</th><th class="n">Quantità minima</th><th class="n">Prezzo unitario</th><th class="n">Importo</th></tr></thead><tbody>' +
      fp.lines.map(function (l) { return '<tr><td>' + e(l.name) + '</td><td>' + (l.opt ? 'Opzionale' : 'Inclusa') + '</td><td class="n">' + D.num(l.qty) + '</td><td class="n">' + D.unit2(l.unit) + ' €</td><td class="n">' + D.eur2(l.amount) + '</td></tr>'; }).join('') +
      '<tr><td colspan="4"><strong>Prezzo di listino</strong></td><td class="n"><strong>' + D.eur2(fp.listino) + '</strong></td></tr>' +
      '<tr><td colspan="4">Sconto funnel ' + D.scontoFunnel + '% (' + VE + ')</td><td class="n disc">−' + D.eur2(fp.sconto) + '</td></tr>' +
      '<tr><td colspan="4"><strong>Prezzo del funnel</strong>, IVA esclusa, più fee di attivazione e canone</td><td class="n"><strong>' + D.eur2(fp.netto) + '</strong></td></tr></tbody></table>' +
      '<ul class="pv-facts" style="margin-top:14px"><li><span>Fee di attivazione</span><strong>[DA DEFINIRE]</strong></li><li><span>Canone mensile del tenant</span><strong>[DA DEFINIRE]</strong></li>' +
      '<li><span>Sconto funnel</span><strong>solo sulla componente variabile, prima di un eventuale codice sconto</strong></li><li><span>Durata</span><strong>12 mesi dall\'attivazione, rinnovo non tacito</strong></li></ul>';
  } else if (s.soon) {
    $('price-card').innerHTML = '<span class="eyebrow">Prezzo</span><div class="pv-amount"><b>[DA DEFINIRE]</b><span>' + (isF ? 'Funnel evolutivo' : 'Capability') + ' non ancora acquistabile</span></div>' +
      '<ul class="pv-facts">' + (isF ? '<li><span>Capability</span><strong>' + e(names(s.incl.map(D.byId))) + '</strong></li>' : '<li><span>Unità di misura</span><strong data-testid="unita-misura">[DA DEFINIRE]</strong></li>') +
      '<li><span>Prezzo e quantità</span><strong>[DA DEFINIRE]</strong></li></ul>';
  } else {
    var minPrice = D.price((function () { var c = {}; c[s.id] = s.step; return c; })());
    $('price-card').innerHTML =
      '<span class="eyebrow">Prezzo unitario di listino</span>' +
      '<div class="pv-amount"><b>' + D.unit2(s.unit) + ' €</b><span>per ' + e(per) + ', IVA esclusa · ' + VE + '</span></div>' +
      '<ul class="pv-facts">' +
      '<li><span>Unità di misura</span><strong data-testid="unita-misura">' + e(s.measure || 'unità') + '</strong></li>' +
      '<li><span>Quantità minima acquistabile</span><strong>' + D.num(s.step) + ' unità · ' + VE + '</strong></li>' +
      '<li><span>Quantità acquistabili</span><strong>multipli di ' + D.num(s.step) + ' unità · ' + VE + '</strong></li>' +
      '<li><span>Componente variabile alla quantità minima</span><strong class="nw">' + D.eur2(minPrice.variabile) + '</strong></li>' +
      '<li><span>Fee di attivazione</span><strong>[DA DEFINIRE]</strong></li>' +
      '<li><span>Canone mensile del tenant</span><strong>[DA DEFINIRE]</strong></li>' +
      '<li><span>Oltre la quantità configurata</span><strong>overage al prezzo unitario di listino</strong></li>' +
      '<li><span>Durata</span><strong>12 mesi dall\'attivazione, rinnovo non tacito</strong></li>' +
      '</ul>';
  }
  if (s.soon) {
    $('buy-box').innerHTML = '<h3 id="t-buy-box">' + e(s.name) + ' · Prossimamente</h3><p>' + (isF ? 'Il funnel' : 'La capability') + ' non è ancora acquistabile. Un consulente Postel può darti informazioni sulla disponibilità.</p>' +
      '<a class="btn btn-o" href="' + askUrl + '">Contatta un consulente</a>';
  } else if (isF) {
    $('buy-box').innerHTML = '<h3 id="t-buy-box">Acquista ' + e(s.name) + '</h3>' +
      '<p>Si apre la configurazione con il funnel nel carrello: <strong>' + fp.lines.length + ' capability</strong>, incluse e opzionali, alla quantità minima e con lo sconto funnel.</p>' +
      '<ul><li>Puoi aumentare le quantità e togliere le capability opzionali.</li><li>Se togli una capability inclusa lo sconto funnel non si applica più.</li><li>Il contratto è firmato dal legale rappresentante dell\'azienda.</li></ul>' +
      '<a class="btn btn-p btn-lg" href="' + buyUrl + '">Acquista</a>' +
      '<a class="btn btn-o" href="' + askUrl + '">Contatta un consulente</a>';
  } else {
    var depLine = deps.length ? ' e ' + deps.map(function (d) { return D.num(d.step) + ' unità di ' + e(d.name); }).join(', ') + ', necessari' + (deps.length === 1 ? 'o' : '') + ' per questa capability' : '';
    $('buy-box').innerHTML =
      '<h3 id="t-buy-box">Acquista ' + e(s.name) + '</h3>' +
      '<p>Si apre la configurazione con <strong>' + D.num(s.step) + ' unità di ' + e(s.name) + '</strong>' + depLine + ' già nel carrello.</p>' +
      '<ul><li>Prima di proseguire puoi cambiare le quantità o aggiungere altre capability e funnel.</li><li>Puoi generare un codice e completare l\'acquisto in un secondo momento.</li><li>Il contratto è firmato dal legale rappresentante dell\'azienda.</li></ul>' +
      '<a class="btn btn-p btn-lg" href="' + buyUrl + '">Acquista</a>' +
      '<a class="btn btn-o" href="' + askUrl + '">Contatta un consulente</a>';
  }

  /* Video */
  var play = '<span aria-hidden="true"><svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg></span>';
  $('videos').innerHTML = [['Presentazione ' + (isF ? 'del funnel' : 'della capability'), 'Cosa offre ' + s.name + ' e in quali processi si usa.'], ['Come si usa', 'I passi principali per usare ' + (isF ? 'il funnel' : 'la capability') + ' nei tuoi processi.']].map(function (v) {
    return '<article class="card pv-video"><div class="frame">' + play + '<small>[VIDEO DA FORNIRE A CURA DI POSTEL]</small></div><div class="meta"><h3>' + e(v[0]) + '</h3><p>' + e(v[1]) + ' Video non disponibile nel prototipo.</p></div></article>';
  }).join('');

  /* Domande frequenti: risposte dalle regole del percorso di acquisto. */
  var faq = s.soon ? [
    [s.name + ' si può acquistare?', 'Non ancora: ' + (isF ? 'il funnel è' : 'la capability è') + ' indicat' + (isF ? 'o' : 'a') + ' come «Prossimamente». Prezzo, unità di misura e disponibilità sono [DA DEFINIRE].'],
    ['Come posso avere informazioni?', 'Con «Contatta un consulente» un consulente Postel ti ricontatta.'],
    ['Domande specifiche', '[CONTENUTO DA FORNIRE A CURA DI POSTEL]']
  ] : isF ? [
    ['Come si acquista ' + s.name + '?', 'Con «Acquista» si apre la configurazione con il funnel nel carrello: capability incluse e opzionali alla quantità minima. Puoi aumentare le quantità e togliere le opzionali, poi inserisci i dati dell\'azienda e del legale rappresentante, scarichi il contratto, lo firmi e lo carichi. Dopo la verifica della firma e il pagamento della prima fattura ricevi via e-mail il contratto e l’accesso all’area clienti.'],
    ['Come funziona lo sconto funnel?', 'Lo sconto funnel del ' + D.scontoFunnel + '% (' + VE + ') si calcola sulla componente variabile delle capability del funnel. Si applica anche quando le capability scelte una per una compongono il funnel. Fee di attivazione e canone mensile del tenant non ricevono lo sconto funnel.'],
    ['Posso togliere una capability del funnel?', 'Le capability opzionali si tolgono e si aggiungono liberamente. Se togli una capability inclusa il funnel non è più completo: le altre restano nel carrello come capability singole e lo sconto funnel non si applica.'],
    ['Lo sconto funnel si somma al codice sconto del commerciale?', 'Sì: il codice sconto si applica sull’importo già ridotto dallo sconto funnel, entro la soglia del sistema.'],
    ['Posso completare l\'acquisto in un secondo momento?', 'Sì. Dal riepilogo dell\'ordine puoi generare un codice di configurazione: inserendolo più tardi ritrovi funnel, capability e quantità e riprendi il percorso.'],
    ['Il contratto si rinnova automaticamente?', 'No, il rinnovo non è tacito. Prima della scadenza ricevi gli avvisi; senza rinnovo l\'accesso ai servizi è disabilitato e i dati sono conservati per [DA DEFINIRE] giorni, poi cancellati.'],
    ['Chi può firmare il contratto?', 'Il contratto del primo acquisto è firmato dal legale rappresentante dell\'azienda con firma digitale.'],
    ['Domande specifiche sul funnel', '[CONTENUTO DA FORNIRE A CURA DI POSTEL]']
  ] : [
    ['Come si acquista ' + s.name + '?', 'Con «Acquista» si apre la configurazione con la capability già nel carrello alla quantità minima. Puoi cambiare le quantità, poi inserisci i dati dell\'azienda e del legale rappresentante, scarichi il contratto, lo firmi e lo carichi. Dopo la verifica della firma e il pagamento della prima fattura ricevi via e-mail il contratto e l’accesso all’area clienti.'],
    ['Qual è la quantità minima acquistabile?', 'La quantità minima è di ' + D.num(s.step) + ' unità; si possono acquistare quantità maggiori a multipli di ' + D.num(s.step) + ' unità.'],
    ['Cosa succede se supero la quantità acquistata?', s.terms],
    ['La capability richiede altre capability?', deps.length ? 'Sì: richiede ' + names(deps) + ', che viene aggiunta automaticamente al carrello con la quantità minima. Puoi modificarne la quantità ma non toglierla finché ' + s.name + ' resta nel carrello.' : 'No, si può acquistare da sola.'],
    ['Posso completare l\'acquisto in un secondo momento?', 'Sì. Dal riepilogo dell\'ordine puoi generare un codice di configurazione: inserendolo più tardi ritrovi funnel, capability e quantità e riprendi il percorso.'],
    ['Il contratto si rinnova automaticamente?', 'No, il rinnovo non è tacito. Prima della scadenza ricevi gli avvisi; senza rinnovo l\'accesso ai servizi è disabilitato e i dati sono conservati per [DA DEFINIRE] giorni, poi cancellati.'],
    ['Chi può firmare il contratto?', 'Il contratto del primo acquisto è firmato dal legale rappresentante dell\'azienda con firma digitale.'],
    ['Domande specifiche sulla capability', '[CONTENUTO DA FORNIRE A CURA DI POSTEL]']
  ];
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
      var fu = !!x.incl, href = 'vetrina-V04-servizio.html?' + (fu ? 'funnel=' : 'servizio=') + encodeURIComponent(x.id);
      var sub = x.soon ? 'Prossimamente' : fu ? D.eur2(D.funnelPrice(x.id).netto) + ' con sconto funnel · ' + VE : D.unit2(x.unit) + ' € per unità · minimo ' + D.num(x.step) + ' unità';
      return '<a href="' + href + '"><em>' + e(typeof tag === 'function' ? tag(x) : tag) + '</em><b>' + e(x.name) + '</b><small>' + sub + '</small></a>';
    }).join('') + '</div></div>';
  }
  var rel;
  if (isF) rel = relGroup('Capability del funnel', s.incl.concat(s.opt).map(D.byId), function (c) { return s.opt.indexOf(c.id) >= 0 ? 'Opzionale' : 'Inclusa'; });
  else {
    var inFunnels = D.funnels.filter(function (f) { return f.incl.indexOf(s.id) >= 0 || f.opt.indexOf(s.id) >= 0; });
    var requiredBy = D.services.filter(function (x) { return x.deps.indexOf(s.id) >= 0; });
    rel = relGroup('Funnel che la includono', inFunnels, function (f) { return f.opt.indexOf(s.id) >= 0 ? 'Funnel · opzionale' : 'Funnel'; }) +
      relGroup('Capability richieste', deps, 'Richiesta') + relGroup('Capability che la richiedono', requiredBy, 'La richiede');
  }
  $('rel-box').innerHTML = rel || '<p class="muted">Nessun funnel o capability correlati.</p>';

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
