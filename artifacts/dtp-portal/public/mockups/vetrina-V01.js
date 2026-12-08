/* V01 – vetrina in sola lettura, in due sezioni: Funnel (prima) e Capability. Ricerca su entrambe, nessun carrello.
   Ogni card apre la scheda V-04 (?funnel=<id> o ?servizio=<id>); prima gli elementi acquistabili, poi i Prossimamente. */
(function () {
  var D = window.DTP, e = D.esc;
  var q = '';
  var VE = D.ESEMPIO;
  function match(text) { return !q || text.toLowerCase().indexOf(q) >= 0; }
  function soonFirst(list) { return list.filter(function (x) { return !x.soon; }).concat(list.filter(function (x) { return x.soon; })); }
  function capName(id) { return D.byId(id).name; }
  function soonFoot(note, label, href) {
    return '<p class="scard-price"><strong>Prezzo [DA DEFINIRE]</strong></p><p class="scard-note">' + note + '</p>' +
      '<button type="button" class="btn btn-l more" disabled aria-disabled="true">Prossimamente</button>' +
      '<a class="sr" href="' + href + '">Apri la scheda di ' + e(label) + '</a>';
  }
  /* Card del funnel: immagine con lo sconto, capability incluse (piene) e opzionali (tratteggiate), prezzo barrato e scontato. */
  function funnelCard(f) {
    var href = 'vetrina-V04-servizio.html?funnel=' + encodeURIComponent(f.id), p = D.funnelPrice(f.id);
    var caps = '<ul class="caps" aria-label="Capability del funnel">' + f.incl.map(function (c) { return '<li>' + e(capName(c)) + '</li>'; }).join('') +
      f.opt.map(function (c) { return '<li class="opt">' + e(capName(c)) + ' · opzionale</li>'; }).join('') + '</ul>';
    var foot = f.soon ? soonFoot('Funnel evolutivo, non ancora acquistabile', f.name, href) :
      '<p class="scard-price"><span class="pr-old">' + D.eur2(p.listino) + '</span><strong>' + D.eur2(p.netto) + '</strong></p>' +
      '<p class="scard-note">Capability incluse e opzionali alla quantità minima, con sconto funnel ' + D.scontoFunnel + '% (' + VE + '). IVA esclusa, più fee di attivazione e canone</p>' +
      '<a class="btn btn-l more scard-link" href="' + href + '" aria-label="Scopri il funnel ' + e(f.name) + '">Scopri il funnel</a>';
    return '<article class="card scard scard-img reveal' + (f.soon ? ' is-soon' : '') + '" data-funnel="' + e(f.id) + '"><div class="scard-pic"><img src="' + e(f.img) + '" alt="" width="240" height="140" loading="lazy">' +
      (f.soon ? '<span class="soon">Prossimamente</span>' : '<span class="fbadge">' + e(D.SCONTO_FUNNEL) + '</span>') + '</div>' +
      '<div class="scard-body"><span class="eyebrow">Funnel</span><h3>' + e(f.name) + '</h3><p class="scard-desc">' + e(f.desc) + '</p>' + caps +
      '<div class="scard-foot">' + foot + '</div></div></article>';
  }
  /* Card della capability: immagine, nome, descrizione, funnel acquistabili che la includono e prezzo «a partire da». */
  function capCard(s) {
    var href = 'vetrina-V04-servizio.html?servizio=' + encodeURIComponent(s.id);
    var inF = D.funnelsOf(s.id), fs = s.soon ? D.funnels.filter(function (f) { return f.incl.indexOf(s.id) >= 0 || f.opt.indexOf(s.id) >= 0; }).map(function (f) { return { funnel: f, opt: f.opt.indexOf(s.id) >= 0 }; }) : inF;
    var incl = fs.length ? '<p class="incl">Inclusa nei funnel: <b>' + fs.map(function (x) { return e(x.funnel.name) + (x.opt ? ' (opzionale)' : ''); }).join(', ') + '</b></p>' : '';
    var m = D.prezzoMinimo(s.id);
    var foot = s.soon ? soonFoot('Non ancora acquistabile', s.name, href) :
      '<p class="scard-price"><span>A partire da</span> <strong>' + D.eur2(m.amount) + '</strong> · ' + D.num(m.qty) + ' unità</p>' +
      '<p class="scard-note">Prezzo della quantità minima. IVA esclusa, più fee di attivazione e canone</p>' +
      '<a class="btn btn-l more scard-link" href="' + href + '" aria-label="Scopri la capability ' + e(s.name) + '">Scopri la capability</a>';
    return '<article class="card scard scard-img reveal' + (s.soon ? ' is-soon' : '') + '" data-capability="' + e(s.id) + '"><div class="scard-pic"><img src="' + e(s.img) + '" alt="" width="240" height="140" loading="lazy">' +
      (s.soon ? '<span class="soon">Prossimamente</span>' : '') + '</div>' +
      '<div class="scard-body"><span class="eyebrow">Capability</span><h3>' + e(s.name) + '</h3><p class="scard-desc">' + e(s.desc) + '</p>' + incl +
      '<div class="scard-foot">' + foot + '</div></div></article>';
  }
  function render() {
    var fl = soonFirst(D.funnels).filter(function (f) { return match(f.name + ' ' + f.desc + ' ' + f.incl.concat(f.opt).map(capName).join(' ')); });
    var cl = soonFirst(D.capabilities.filter(function (s) { return s.single || s.soon; })).filter(function (s) { return match(s.name + ' ' + s.desc + ' ' + s.purpose); });
    var n = fl.length + cl.length;
    document.getElementById('count').textContent = n + (n === 1 ? ' risultato' : ' risultati') + ' · ' + fl.length + ' funnel, ' + cl.length + ' capability';
    var h = '';
    if (fl.length) h += '<section class="dz-sec" aria-labelledby="t-f" id="sez-funnel"><h2 id="t-f">Funnel</h2><p>Percorsi completi che uniscono più capability per arrivare a un risultato. Scegliendo un funnel acquisti tutte le capability incluse con lo sconto funnel; quelle opzionali puoi toglierle nel carrello.</p><div class="sgrid">' + fl.map(funnelCard).join('') + '</div></section>';
    if (cl.length) h += '<section class="dz-sec" aria-labelledby="t-c" id="sez-capability"><h2 id="t-c">Capability</h2><p>Le singole capability, da acquistare una per una o da aggiungere ai funnel scelti.</p><div class="sgrid">' + cl.map(capCard).join('') + '</div></section>';
    if (!n) h = '<div class="empty"><strong>Nessun funnel o capability corrisponde alla ricerca</strong><span class="muted" style="font-size:14px">Prova un altro termine o mostra di nuovo tutto il catalogo.</span><button type="button" class="btn btn-o" id="reset">Mostra tutto il catalogo</button></div>';
    document.getElementById('results').innerHTML = h;
    var r = document.getElementById('reset');
    if (r) r.onclick = function () { q = ''; document.getElementById('q').value = ''; render(); };
  }
  document.getElementById('q').addEventListener('input', function (ev) { q = ev.target.value.trim().toLowerCase(); render(); });
  render();
})();
