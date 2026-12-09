import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const mockups = new URL('../public/mockups/', import.meta.url);
const src = f => readFileSync(new URL(f, mockups), 'utf8');

/* Pagina pubblica in jsdom con i suoi script, nell'ordine della pagina. */
function open(file, query = '') {
  const dom = new JSDOM(src(file), { runScripts: 'outside-only', url: 'https://example.test/mockups/' + file + query });
  const w = dom.window;
  w.scrollTo = () => {};
  for (const s of w.document.querySelectorAll('script[src]')) w.eval(src(s.getAttribute('src')));
  return { w, d: w.document, close: () => w.close() };
}

test('V-04 funziona per tutti i servizi del catalogo, con «Acquista» verso V-02 e il consulente verso V-05', () => {
  const ids = open('vetrina-V04-servizio.html').w.DTP.services.map(s => s.id);
  assert.ok(ids.length > 0);
  for (const id of ids) {
    const p = open('vetrina-V04-servizio.html', '?servizio=' + id);
    try {
      const s = p.w.DTP.byId(id), $ = sel => p.d.querySelector(sel);
      assert.equal($('#titolo-servizio').textContent, s.name, id);
      assert.equal(p.d.title, s.name + ' – Digital Trust Platform');
      assert.match($('#h-price').textContent, /valore d’esempio/, id + ': prezzo e quantità come valori d’esempio');
      assert.match($('#h-price').textContent, new RegExp('A consumo da ' + p.w.DTP.eur(s.tiers[0].price).replace('.', '\\.')), id);
      /* Offerta e prezzi: scaglioni del prezzo a consumo e fee e canone a 1, 4 e 9 volte la quantità minima. */
      const tiers = [...p.d.querySelectorAll('[data-testid="tabella-scaglioni"] tbody tr')];
      assert.equal(tiers.length, 3, id);
      assert.equal(tiers[0].lastChild.textContent, p.w.DTP.eur(s.tiers[0].price), id);
      const fc = [...p.d.querySelectorAll('[data-testid="tabella-fee-canone"] tbody tr')].map(r => [...r.children].map(c => c.textContent));
      assert.deepEqual(fc.map(r => r[0]), [1, 4, 9].map(k => p.w.DTP.num(s.step * k)), id);
      assert.deepEqual(fc.map(r => r[1]), [1, 2, 3].map(k => p.w.DTP.eur(s.fee * k)), id + ': la fee cresce con la radice quadrata');
      assert.deepEqual(fc.map(r => r[2]), [1, 2, 3].map(k => p.w.DTP.eur(s.canone * k)), id);
      assert.match($('#price-card').textContent, /Valori d’esempio, IVA esclusa/, id);
      assert.equal($('[data-testid="unita-misura"]').textContent, s.measure, id);
      assert.deepEqual([...p.d.querySelectorAll('#crumb li')].map(li => li.textContent), ['Digital Trust Platform', 'Pacchetti preconfigurati e capability', 'Capability', s.name]);
      assert.equal($('#h-fam').textContent, 'Capability', 'nessuna famiglia');
      assert.match($('#rel-box').textContent, /Pacchetti che la includono/, id);
      assert.doesNotMatch(p.d.body.textContent, /funnel|componente variabile|overage/i, id);
      for (const k of ['h-buy', 't-buy', 'b-buy']) assert.equal($('#' + k).getAttribute('href'), 'vetrina-V02-contratto.html?servizio=' + id, k);
      for (const k of ['h-ask', 'b-ask']) assert.equal($('#' + k).getAttribute('href'), 'vetrina-V05-consulente.html?servizio=' + id, k);
      assert.equal($('#buy-box a.btn-p').getAttribute('href'), 'vetrina-V02-contratto.html?servizio=' + id);
      assert.equal(p.d.querySelectorAll('#tiles .pv-tile').length, 4);
      assert.equal(p.d.querySelectorAll('#videos .pv-video').length, 2);
      assert.match($('#videos').textContent, /\[VIDEO DA FORNIRE A CURA DI POSTEL\]/);
      assert.ok(p.d.querySelectorAll('#faq-list details').length >= 7);
      assert.match($('#doc-box').textContent, /\[CONTENUTO DA FORNIRE A CURA DI POSTEL\]/);
      for (const sec of ['tabs', 'caratteristiche', 'offerta', 'video', 'faq', 'documentazione']) assert.equal($('#' + sec).hidden, false, sec);
    } finally { p.close(); }
  }
});

test('V-04 con un identificativo assente o sconosciuto mostra «Servizio non trovato» e il ritorno alla vetrina', () => {
  for (const q of ['', '?servizio=', '?servizio=sconosciuto', '?servizio=__proto__', '?servizio=cert', '?servizio=app', '?servizio=fp', '?servizio=fun', '?servizio=pro', '?servizio=ver', '?servizio=con', '?servizio=pix', '?servizio=fat', '?servizio=sdi', '?servizio=evid', '?servizio=sigillo', '?servizio=marca', '?servizio=eudi', '?funnel=', '?funnel=sconosciuto', '?funnel=__proto__', '?funnel=doc', '?pacchetto=', '?pacchetto=sigmar', '?pacchetto=__proto__']) {
    const p = open('vetrina-V04-servizio.html', q);
    try {
      const $ = sel => p.d.querySelector(sel);
      assert.equal($('#titolo-servizio').textContent, 'Servizio non trovato', q);
      assert.equal($('#h-buy').textContent, 'Torna alla vetrina');
      assert.equal($('#h-buy').getAttribute('href'), 'vetrina-V01-catalogo.html');
      for (const sec of ['tabs', 'caratteristiche', 'offerta', 'video', 'faq', 'documentazione']) assert.equal($('#' + sec).hidden, true, sec);
    } finally { p.close(); }
  }
});

test('V-01: sezioni Pacchetti preconfigurati e Capability, prima gli acquistabili poi i Prossimamente; ogni card apre la propria scheda', () => {
  const p = open('vetrina-V01-catalogo.html');
  try {
    const D = p.w.DTP;
    assert.deepEqual([...p.d.querySelectorAll('#results h2')].map(h => h.textContent), ['Pacchetti preconfigurati', 'Capability']);
    const pc = [...p.d.querySelectorAll('#sez-pacchetti .scard')], cc = [...p.d.querySelectorAll('#sez-capability .scard')];
    assert.deepEqual(pc.map(c => c.dataset.pacchetto), ['onboarding', 'firma', 'comunicazioni', 'fatturazione', 'gruppo', 'wallet']);
    assert.equal(pc.filter(c => c.classList.contains('is-soon')).length, 2, 'quattro pacchetti acquistabili e due Prossimamente');
    assert.deepEqual(cc.map(c => c.dataset.capability), ['ident', 'doc', 'firma', 'sigmar', 'cons', 'not', 'wallet']);
    assert.equal(cc.filter(c => c.classList.contains('is-soon')).length, 1, 'sei capability acquistabili e la Capability Wallet Prossimamente');
    assert.equal(p.d.getElementById('count').textContent, '13 risultati · 6 pacchetti, 7 capability');
    for (const card of pc.concat(cc).filter(c => !c.classList.contains('is-soon'))) {
      const k = card.dataset.pacchetto, id = k || card.dataset.capability, x = k ? D.pacchettoById(id) : D.byId(id);
      const links = card.querySelectorAll('a');
      assert.equal(links.length, 1, 'un solo collegamento per card');
      const a = links[0];
      assert.ok(a.classList.contains('scard-link'));
      assert.equal(a.getAttribute('href'), 'vetrina-V04-servizio.html?' + (k ? 'pacchetto=' : 'servizio=') + id);
      assert.equal(a.textContent, k ? 'Scopri il pacchetto' : 'Scopri la capability');
      assert.equal(a.getAttribute('aria-label'), a.textContent + ' ' + x.name, 'il nome accessibile contiene il testo visibile');
    }
    for (const card of pc.concat(cc).filter(c => c.classList.contains('is-soon'))) {
      assert.equal(card.querySelector('.soon').textContent, 'Prossimamente');
      assert.match(card.querySelector('.scard-price').textContent, /Prezzo \[DA DEFINIRE\]/);
      assert.match(card.querySelector('.scard-note').textContent, /non ancora acquistabile/i);
      const btn = card.querySelector('button');
      assert.ok(btn.disabled && btn.textContent === 'Prossimamente', 'pulsante disattivato «Prossimamente»');
      assert.equal(card.querySelectorAll('.scard-link').length, 0);
    }
    assert.equal(p.d.querySelector('dialog'), null);
    assert.equal(p.d.querySelector('#f-fam'), null, 'nessun filtro per famiglia');
    assert.doesNotMatch(src('vetrina-V01-catalogo.html') + src('vetrina-V01.js'), /Approfondisci|famiglia|funnel/i);
    assert.match(src('dtp-vetrina.css'), /\.scard-link::after\{content:"";position:absolute;inset:0/);
    assert.equal(p.d.querySelectorAll('.citems, .clist, #side').length, 0, 'V-01 resta senza carrello');
  } finally { p.close(); }
});

test('V-01: card del pacchetto con canone e fee scontati e prezzo pieno barrato, card della capability a consumo', () => {
  const p = open('vetrina-V01-catalogo.html');
  try {
    const D = p.w.DTP, $ = s => p.d.querySelector(s);
    const dl = card => [...card.querySelectorAll('dl.pr dd')].map(dd => dd.textContent);
    const firma = $('[data-pacchetto="firma"]');
    assert.equal(firma.querySelector('img').getAttribute('src'), 'img/pacchetti/firma.svg');
    assert.equal(firma.querySelector('.fbadge').textContent, 'Sconto pacchetto 10%');
    assert.equal(firma.querySelector('.eyebrow').textContent, 'Pacchetto preconfigurato');
    assert.deepEqual([...firma.querySelectorAll('.caps li')].map(li => li.textContent), ['Identificazione digitale', 'Document Composition', 'Firma elettronica avanzata (FEA)', 'Sigillo e marca temporale', 'Conservazione']);
    assert.equal(firma.querySelectorAll('.caps li.opt').length, 0, 'nessuna capability opzionale');
    assert.deepEqual([...firma.querySelectorAll('dl.pr dt')].map(d => d.textContent), ['Canone mensile', 'Fee di attivazione']);
    assert.deepEqual(dl(firma), ['550,00 €495,00 €', '1.100,00 €990,00 €']);
    assert.equal(firma.querySelector('.scard-note').textContent, 'Alle quantità stimate minime, con sconto pacchetto 10% (valore d’esempio). L’utilizzo si paga a consumo. IVA esclusa');
    for (const [id, can, fee] of [['onboarding', '500,00 €450,00 €', '1.000,00 €900,00 €'], ['comunicazioni', '470,00 €423,00 €', '950,00 €855,00 €'], ['fatturazione', '250,00 €225,00 €', '500,00 €450,00 €']]) {
      assert.deepEqual(dl($(`[data-pacchetto="${id}"]`)), [can, fee], id);
    }
    const sm = $('[data-capability="sigmar"]');
    assert.equal(sm.querySelector('.eyebrow').textContent, 'Capability');
    assert.equal(sm.querySelector('.cons').textContent, 'A consumo da 0,05 € per documento sigillato e marcato');
    assert.deepEqual(dl(sm), ['50,00 €', '100,00 €']);
    assert.equal(sm.querySelector('.incl').textContent, 'Inclusa nei pacchetti: Firma e contrattualizzazione');
    assert.equal(sm.querySelector('.scard-note').textContent, 'Prezzo a consumo del primo scaglione; canone e fee alla quantità stimata minima (1.000). IVA esclusa');
    assert.equal($('[data-capability="ident"] .incl').textContent, 'Inclusa nei pacchetti: Onboarding digitale, Firma e contrattualizzazione, Comunicazioni certificate, Fatturazione elettronica');
    assert.equal($('[data-capability="not"] .cons').textContent, 'A consumo da 0,06 € per comunicazione inviata');
    assert.match($('[data-capability="not"] .scard-desc').textContent, /con evidenze di recapito/);
    for (const s of D.services) {
      const card = $(`[data-capability="${s.id}"]`);
      assert.equal(card.querySelector('img').getAttribute('src'), 'img/servizi/' + s.id + '.svg');
      assert.equal(card.querySelector('img').getAttribute('alt'), '');
      const svg = src('img/servizi/' + s.id + '.svg');
      assert.doesNotMatch(svg, /<image|<script/i, s.id + ': nessuna risorsa esterna');
      assert.equal(card.querySelector('h3').textContent, s.name);
      assert.equal(card.querySelector('.scard-desc').textContent, s.desc);
      assert.deepEqual(dl(card), [D.eur(s.canone), D.eur(s.fee)], s.id);
      assert.doesNotMatch(card.textContent, /Finalità|Dipendenze|Condizioni di utilizzo|Listino|funnel/, s.id);
    }
    assert.match($('[data-capability="wallet"] .incl').textContent, /Identità e credenziali tramite Wallet/);
    assert.equal($('[data-capability="wallet"] img').getAttribute('src'), 'img/servizi/wallet.svg');
    p.d.getElementById('q').value = 'marca temporale';
    p.d.getElementById('q').dispatchEvent(new p.w.Event('input'));
    assert.deepEqual([...p.d.querySelectorAll('#results .scard')].map(c => c.dataset.capability || c.dataset.pacchetto), ['firma', 'sigmar'], 'la ricerca filtra entrambe le sezioni');
    p.d.getElementById('q').value = 'firma';
    p.d.getElementById('q').dispatchEvent(new p.w.Event('input'));
    assert.ok(p.d.querySelectorAll('#sez-pacchetti .scard').length > 0 && p.d.querySelectorAll('#sez-capability .scard').length > 0);
    assert.match(p.d.getElementById('count').textContent, /pacchett[oi], \d+ capability/);
  } finally { p.close(); }
});

test('V-04 con ?pacchetto= (e ?funnel= come alias): contributi a fee e canone, sconto pacchetto, «Acquista» verso V-02 con il pacchetto', () => {
  for (const q of ['?pacchetto=firma', '?funnel=firma']) {
    const p = open('vetrina-V04-servizio.html', q);
    try {
      const $ = s => p.d.querySelector(s);
      assert.equal($('#titolo-servizio').textContent, 'Firma e contrattualizzazione', q);
      assert.equal($('#h-fam').textContent, 'Pacchetto preconfigurato');
      assert.equal($('.pv-hero-img img').getAttribute('src'), 'img/pacchetti/firma.svg');
      assert.match($('#h-price').textContent, /495,00 € al mese · fee 990,00 €/);
      const t = $('[data-testid="tabella-pacchetto"]').textContent.replace(/[ \t\n\r]+/g, ' ');
      assert.match(t, /Identificazione digitale ?500 ?300,00 € ?150,00 €/);
      assert.match(t, /Sigillo e marca temporale ?1\.000 ?100,00 € ?50,00 €/);
      assert.match(t, /Totale ?1\.100,00 € ?550,00 €/);
      assert.match(t, /Sconto pacchetto 10% \(valore d’esempio\) ?−110,00 € ?−55,00 €/);
      assert.match(t, /Con lo sconto pacchetto.* ?990,00 € ?495,00 €/);
      assert.deepEqual([...p.d.querySelectorAll('[data-testid="tabella-pacchetto"] a')].map(a => a.getAttribute('href')), ['ident', 'doc', 'firma', 'sigmar', 'cons'].map(id => 'vetrina-V04-servizio.html?servizio=' + id));
      for (const k of ['h-buy', 't-buy', 'b-buy']) assert.equal($('#' + k).getAttribute('href'), 'vetrina-V02-contratto.html?pacchetto=firma', k);
      assert.equal($('#h-ask').getAttribute('href'), 'vetrina-V05-consulente.html?pacchetto=firma');
      assert.deepEqual([...p.d.querySelectorAll('[data-testid="capability-incluse"] a')].map(a => a.getAttribute('href')), ['ident', 'doc', 'firma', 'sigmar', 'cons'].map(id => 'vetrina-V04-servizio.html?servizio=' + id));
      assert.doesNotMatch(p.d.body.textContent, /funnel|opzional|componente variabile/i);
    } finally { p.close(); }
  }
  const w = open('vetrina-V04-servizio.html', '?pacchetto=wallet');
  try {
    const $ = s => w.d.querySelector(s);
    assert.equal($('[data-testid="pastiglia-prossimamente"]').textContent, 'Prossimamente');
    for (const k of ['h-buy', 't-buy', 'b-buy']) assert.equal($('#' + k), null, 'nessun «Acquista»');
    assert.equal(w.d.querySelectorAll('a[href*="vetrina-V02"]').length, 0);
    assert.match($('#h-price').textContent, /Prezzo \[DA DEFINIRE\]/);
  } finally { w.close(); }
  const g = open('vetrina-V04-servizio.html', '?servizio=wallet');
  try {
    assert.equal(g.d.querySelector('[data-testid="pastiglia-prossimamente"]').textContent, 'Prossimamente');
    assert.equal(g.d.querySelectorAll('a[href*="vetrina-V02"]').length, 0, 'capability Prossimamente senza «Acquista»');
  } finally { g.close(); }
  /* Scheda di Sigillo e marca temporale: valori del riferimento grafico. */
  const s = open('vetrina-V04-servizio.html', '?servizio=sigmar');
  try {
    const rows = sel => [...s.d.querySelectorAll(sel + ' tbody tr')].map(r => [...r.children].map(c => c.textContent).join(' | '));
    assert.deepEqual(rows('[data-testid="tabella-scaglioni"]'), ['1 | fino a 10.000 | 0,05 €', '2 | da 10.001 a 100.000 | 0,04 €', '3 | oltre 100.000 | 0,03 €']);
    assert.deepEqual(rows('[data-testid="tabella-fee-canone"]'), ['1.000 | 100,00 € | 50,00 €', '4.000 | 200,00 € | 100,00 €', '9.000 | 300,00 € | 150,00 €']);
  } finally { s.close(); }
});

test('V-04 carica il menu condiviso e non gestisce il pulsante da sé', () => {
  assert.match(src('vetrina-V04-servizio.html'), /<script src="dtp-vetrina\.js"><\/script>/);
  assert.doesNotMatch(src('vetrina-V04.js'), /pv-toggle/);
  const p = open('vetrina-V04-servizio.html', '?servizio=firma');
  try {
    const tg = p.d.querySelector('.pv-toggle');
    tg.click();
    assert.equal(tg.getAttribute('aria-expanded'), 'true', 'un clic apre il menu una sola volta');
    assert.ok(p.d.getElementById('pv-menu').classList.contains('open'));
    assert.equal(p.d.querySelector('[data-testid="link-login"]').getAttribute('href'), 'https://example.test/accesso');
  } finally { p.close(); }
});
