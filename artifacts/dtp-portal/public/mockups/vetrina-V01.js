/* V01 – vetrina in sola lettura, in due sezioni: Pacchetti preconfigurati (prima) e Capability. Ricerca su entrambe,
   nessun carrello. Ogni card apre la scheda V-04 (?pacchetto=<id> o ?servizio=<id>); prima gli elementi acquistabili,
   poi i Prossimamente. Prezzi, scaglioni, fee, canone e sconto pacchetto sono valori d'esempio. */
(function () {
  var D = window.DTP, e = D.esc;
  var q = '';
  var VE = D.ESEMPIO;
  function match(text) { return !q || text.toLowerCase().indexOf(q) >= 0; }
  function soonFirst(list) { return list.filter(function (x) { return !x.soon; }).concat(list.filter(function (x) { return x.soon; })); }
  function capName(id) { return D.byId(id).name; }
  /* Card Prossimamente come prima: prezzo [DA DEFINIRE], nessun acquisto. */
  function soonFoot(label, href) {
    return '<p class="scard-price"><strong>Prezzo [DA DEFINIRE]</strong></p><p class="scard-note">Non ancora acquistabile</p>' +
      '<button type="button" class="btn btn-l more" disabled aria-disabled="true">Prossimamente</button>' +
      '<a class="sr" href="' + href + '">Apri la scheda di ' + e(label) + '</a>';
  }
  /* Card del pacchetto: capability incluse, canone e fee alle quantità minime con prezzo pieno barrato e sconto pacchetto. */
  function packCard(p) {
    var href = 'vetrina-V04-servizio.html?pacchetto=' + encodeURIComponent(p.id), x = D.pacchettoPrice(p.id);
    var caps = '<ul class="caps" aria-label="Capability incluse">' + p.caps.map(function (c) { return '<li>' + e(capName(c)) + '</li>'; }).join('') + '</ul>';
    var foot = p.soon ? soonFoot(p.name, href) :
      '<dl class="pr"><dt>Canone mensile</dt><dd><span class="pr-old">' + D.eur(x.canoneListino) + '</span>' + D.eur(x.canone) + '</dd>' +
      '<dt>Fee di attivazione</dt><dd><span class="pr-old">' + D.eur(x.feeListino) + '</span>' + D.eur(x.fee) + '</dd></dl>' +
      '<p class="scard-note">Alle quantità stimate minime, con sconto pacchetto ' + D.scontoPacchetto + '% (' + VE + '). L’utilizzo si paga a consumo. IVA esclusa</p>' +
      '<a class="btn btn-l more scard-link" href="' + href + '" aria-label="Scopri il pacchetto ' + e(p.name) + '">Scopri il pacchetto</a>';
    return '<article class="card scard scard-img reveal' + (p.soon ? ' is-soon' : '') + '" data-pacchetto="' + e(p.id) + '"><div class="scard-pic"><img src="' + e(p.img) + '" alt="" width="240" height="140" loading="lazy">' +
      (p.soon ? '<span class="soon">Prossimamente</span>' : '<span class="fbadge">' + e(D.SCONTO_PACCHETTO) + '</span>') + '</div>' +
      '<div class="scard-body"><span class="eyebrow">Pacchetto preconfigurato</span><h3>' + e(p.name) + '</h3><p class="scard-desc">' + e(p.desc) + '</p>' + caps +
      '<div class="scard-foot">' + foot + '</div></div></article>';
  }
  /* Card della capability: prezzo a consumo del primo scaglione, canone e fee alla quantità minima, pacchetti che la includono. */
  function capCard(s) {
    var href = 'vetrina-V04-servizio.html?servizio=' + encodeURIComponent(s.id), ps = D.pacchettiOf(s.id);
    var incl = ps.length ? '<p class="incl">Inclusa nei pacchetti: <b>' + ps.map(function (p) { return e(p.name); }).join(', ') + '</b></p>' : '';
    var foot = s.soon ? soonFoot(s.name, href) :
      '<p class="cons">A consumo da ' + D.eur(s.tiers[0].price) + ' per ' + e(s.measure) + '</p>' +
      '<dl class="pr"><dt>Canone mensile</dt><dd>' + D.eur(s.canone) + '</dd><dt>Fee di attivazione</dt><dd>' + D.eur(s.fee) + '</dd></dl>' +
      '<p class="scard-note">Prezzo a consumo del primo scaglione; canone e fee alla quantità stimata minima (' + D.num(s.step) + '). IVA esclusa</p>' +
      '<a class="btn btn-l more scard-link" href="' + href + '" aria-label="Scopri la capability ' + e(s.name) + '">Scopri la capability</a>';
    return '<article class="card scard scard-img reveal' + (s.soon ? ' is-soon' : '') + '" data-capability="' + e(s.id) + '"><div class="scard-pic"><img src="' + e(s.img) + '" alt="" width="240" height="140" loading="lazy">' +
      (s.soon ? '<span class="soon">Prossimamente</span>' : '') + '</div>' +
      '<div class="scard-body"><span class="eyebrow">Capability</span><h3>' + e(s.name) + '</h3><p class="scard-desc">' + e(s.desc) + '</p>' + incl +
      '<div class="scard-foot">' + foot + '</div></div></article>';
  }
  function render() {
    var pl = soonFirst(D.pacchetti).filter(function (p) { return match(p.name + ' ' + p.desc + ' ' + p.caps.map(capName).join(' ')); });
    var cl = soonFirst(D.capabilities).filter(function (s) { return match(s.name + ' ' + s.desc + ' ' + s.purpose); });
    var n = pl.length + cl.length;
    document.getElementById('count').textContent = n + (n === 1 ? ' risultato' : ' risultati') + ' · ' + pl.length + (pl.length === 1 ? ' pacchetto' : ' pacchetti') + ', ' + cl.length + ' capability';
    var h = '';
    if (pl.length) h += '<section class="dz-sec" aria-labelledby="t-p" id="sez-pacchetti"><h2 id="t-p">Pacchetti preconfigurati</h2><p>Combinazioni di capability pronte per un processo completo. Fee di attivazione e canone mensile hanno lo sconto pacchetto; l’utilizzo si paga a consumo.</p><div class="sgrid">' + pl.map(packCard).join('') + '</div></section>';
    if (cl.length) h += '<section class="dz-sec" aria-labelledby="t-c" id="sez-capability"><h2 id="t-c">Capability</h2><p>Le singole capability, con il prezzo a consumo per scaglioni, il canone e la fee alla quantità stimata minima.</p><div class="sgrid">' + cl.map(capCard).join('') + '</div></section>';
    if (!n) h = '<div class="empty"><strong>Nessun pacchetto o capability corrisponde alla ricerca</strong><span class="muted" style="font-size:14px">Prova un altro termine o mostra di nuovo tutto il catalogo.</span><button type="button" class="btn btn-o" id="reset">Mostra tutto il catalogo</button></div>';
    document.getElementById('results').innerHTML = h;
    var r = document.getElementById('reset');
    if (r) r.onclick = function () { q = ''; document.getElementById('q').value = ''; render(); };
  }
  document.getElementById('q').addEventListener('input', function (ev) { q = ev.target.value.trim().toLowerCase(); render(); });
  render();
})();
