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
      assert.match($('#price-card').textContent, /IVA esclusa · valore d’esempio/, id);
      assert.match($('#price-card').textContent, /Quantità minima acquistabile[\d.]+ unità · valore d’esempio/, id);
      assert.equal($('[data-testid="unita-misura"]').textContent, s.measure, id);
      assert.deepEqual([...p.d.querySelectorAll('#crumb li')].map(li => li.textContent), ['Digital Trust Platform', 'Funnel e capability', 'Capability', s.name]);
      assert.equal($('#h-fam').textContent, 'Capability', 'nessuna famiglia');
      assert.match($('#rel-box').textContent, /Funnel che la includono/, id);
      for (const k of ['h-buy', 't-buy', 'b-buy']) assert.equal($('#' + k).getAttribute('href'), 'vetrina-V02-contratto.html?servizio=' + id, k);
      for (const k of ['h-ask', 'b-ask']) assert.equal($('#' + k).getAttribute('href'), 'vetrina-V05-consulente.html?servizio=' + id, k);
      assert.equal($('#buy-box a.btn-p').getAttribute('href'), 'vetrina-V02-contratto.html?servizio=' + id);
      assert.equal(p.d.querySelectorAll('#tiles .pv-tile').length, 4);
      assert.match($('#price-card').textContent, /Fee di attivazione\[DA DEFINIRE\]/);
      assert.equal(p.d.querySelectorAll('#videos .pv-video').length, 2);
      assert.match($('#videos').textContent, /\[VIDEO DA FORNIRE A CURA DI POSTEL\]/);
      assert.ok(p.d.querySelectorAll('#faq-list details').length >= 7);
      assert.match($('#doc-box').textContent, /\[CONTENUTO DA FORNIRE A CURA DI POSTEL\]/);
      for (const sec of ['tabs', 'caratteristiche', 'offerta', 'video', 'faq', 'documentazione']) assert.equal($('#' + sec).hidden, false, sec);
    } finally { p.close(); }
  }
});

test('V-04 con un identificativo assente o sconosciuto mostra «Servizio non trovato» e il ritorno alla vetrina', () => {
  for (const q of ['', '?servizio=', '?servizio=sconosciuto', '?servizio=__proto__', '?servizio=cert', '?servizio=app', '?servizio=fp', '?servizio=fun', '?servizio=pro', '?servizio=ver', '?servizio=con', '?servizio=pix', '?servizio=fat', '?funnel=', '?funnel=sconosciuto', '?funnel=__proto__', '?funnel=doc']) {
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

test('V-01: sezioni Funnel e Capability, prima gli acquistabili poi i Prossimamente; ogni card apre la propria scheda', () => {
  const p = open('vetrina-V01-catalogo.html');
  try {
    const D = p.w.DTP;
    assert.deepEqual([...p.d.querySelectorAll('#results h2')].map(h => h.textContent), ['Funnel', 'Capability']);
    const fc = [...p.d.querySelectorAll('#sez-funnel .scard')], cc = [...p.d.querySelectorAll('#sez-capability .scard')];
    assert.deepEqual(fc.map(c => c.dataset.funnel), ['onboarding', 'firma', 'comunicazioni', 'fatturazione', 'gruppo', 'wallet']);
    assert.equal(fc.filter(c => c.classList.contains('is-soon')).length, 2, 'quattro funnel acquistabili e due Prossimamente');
    assert.deepEqual(cc.map(c => c.dataset.capability), ['ident', 'doc', 'firma', 'sigillo', 'marca', 'cons', 'not', 'evid', 'acq', 'valid', 'sdi', 'notif', 'gruppo', 'rp', 'issuer', 'eudi']);
    assert.equal(cc.filter(c => c.classList.contains('is-soon')).length, 4, 'dodici capability acquistabili e quattro Prossimamente');
    assert.equal(p.d.getElementById('count').textContent, '22 risultati · 6 funnel, 16 capability');
    for (const card of fc.concat(cc).filter(c => !c.classList.contains('is-soon'))) {
      const f = card.dataset.funnel, id = f || card.dataset.capability, x = f ? D.funnelById(id) : D.byId(id);
      const links = card.querySelectorAll('a');
      assert.equal(links.length, 1, 'un solo collegamento per card');
      const a = links[0];
      assert.ok(a.classList.contains('scard-link'));
      assert.equal(a.getAttribute('href'), 'vetrina-V04-servizio.html?' + (f ? 'funnel=' : 'servizio=') + id);
      assert.equal(a.textContent, f ? 'Scopri il funnel' : 'Scopri la capability');
      assert.equal(a.getAttribute('aria-label'), a.textContent + ' ' + x.name, 'il nome accessibile contiene il testo visibile');
    }
    for (const card of fc.concat(cc).filter(c => c.classList.contains('is-soon'))) {
      assert.equal(card.querySelector('.soon').textContent, 'Prossimamente');
      assert.match(card.querySelector('.scard-price').textContent, /Prezzo \[DA DEFINIRE\]/);
      assert.match(card.querySelector('.scard-note').textContent, /non ancora acquistabile/i);
      const btn = card.querySelector('button');
      assert.ok(btn.disabled && btn.textContent === 'Prossimamente', 'pulsante disattivato «Prossimamente»');
      assert.equal(card.querySelectorAll('.scard-link').length, 0);
    }
    assert.equal(p.d.querySelector('dialog'), null);
    assert.equal(p.d.querySelector('#f-fam'), null, 'nessun filtro per famiglia');
    assert.doesNotMatch(src('vetrina-V01-catalogo.html') + src('vetrina-V01.js'), /Approfondisci|famiglia/i);
    assert.match(src('dtp-vetrina.css'), /\.scard-link::after\{content:"";position:absolute;inset:0/);
    assert.equal(p.d.querySelectorAll('.citems, #side').length, 0, 'V-01 resta senza carrello');
  } finally { p.close(); }
});

test('V-01: card del funnel con sconto e prezzo barrato, card della capability con «Inclusa nei funnel»', () => {
  const p = open('vetrina-V01-catalogo.html');
  try {
    const D = p.w.DTP, $ = s => p.d.querySelector(s);
    assert.deepEqual({ ...D.prezzoMinimo('firma') }, { qty: 1000, amount: 300 });
    const firma = $('[data-funnel="firma"]');
    assert.equal(firma.querySelector('img').getAttribute('src'), 'img/funnel/firma.svg');
    assert.equal(firma.querySelector('.fbadge').textContent, 'Sconto funnel 10%');
    assert.equal(firma.querySelector('.eyebrow').textContent, 'Funnel');
    assert.deepEqual([...firma.querySelectorAll('.caps li')].map(li => li.textContent), ['Identificazione digitale', 'Document Composition', 'Firma elettronica avanzata (FEA)', 'Conservazione', 'Sigillo elettronico · opzionale', 'Marca temporale · opzionale']);
    assert.equal(firma.querySelectorAll('.caps li.opt').length, 2);
    assert.equal(firma.querySelector('.pr-old').textContent, '930,00 €');
    assert.equal(firma.querySelector('.scard-price strong').textContent, '837,00 €');
    assert.match(firma.querySelector('.scard-note').textContent, /sconto funnel 10% \(valore d’esempio\)/);
    for (const [id, old, now] of [['onboarding', '850,00 €', '765,00 €'], ['comunicazioni', '900,00 €', '810,00 €'], ['fatturazione', '1.150,00 €', '1.035,00 €']]) {
      assert.equal($(`[data-funnel="${id}"] .pr-old`).textContent, old, id);
      assert.equal($(`[data-funnel="${id}"] .scard-price strong`).textContent, now, id);
    }
    const ident = $('[data-capability="ident"]');
    assert.equal(ident.querySelector('.eyebrow').textContent, 'Capability');
    assert.equal(ident.querySelector('.incl').textContent, 'Inclusa nei funnel: Onboarding digitale, Firma e contrattualizzazione, Comunicazioni certificate, Fatturazione elettronica');
    assert.equal($('[data-capability="marca"] .incl').textContent, 'Inclusa nei funnel: Firma e contrattualizzazione (opzionale)');
    assert.equal(ident.querySelector('.scard-price').textContent, 'A partire da 250,00 € · 500 unità');
    for (const s of D.services) {
      const card = $(`[data-capability="${s.id}"]`), m = D.prezzoMinimo(s.id);
      assert.equal(card.querySelector('img').getAttribute('src'), 'img/servizi/' + s.id + '.svg');
      assert.equal(card.querySelector('img').getAttribute('alt'), '');
      const svg = src('img/servizi/' + s.id + '.svg');
      assert.doesNotMatch(svg, /<image|<script/i, s.id + ': nessuna risorsa esterna');
      assert.equal(card.querySelector('h3').textContent, s.name);
      assert.equal(card.querySelector('.scard-desc').textContent, s.desc);
      assert.equal(card.querySelector('.scard-price').textContent, 'A partire da ' + D.eur2(m.amount) + ' · ' + D.num(m.qty) + ' unità');
      assert.doesNotMatch(card.textContent, /Finalità|Dipendenze|Condizioni di utilizzo|per unità|Listino/, s.id);
    }
    assert.match($('[data-capability="gruppo"] .incl').textContent, /Attivazione servizi di Gruppo/);
    p.d.getElementById('q').value = 'sistema di interscambio';
    p.d.getElementById('q').dispatchEvent(new p.w.Event('input'));
    assert.deepEqual([...p.d.querySelectorAll('#results .scard')].map(c => c.dataset.capability || c.dataset.funnel), ['sdi'], 'la ricerca filtra entrambe le sezioni');
    p.d.getElementById('q').value = 'firma';
    p.d.getElementById('q').dispatchEvent(new p.w.Event('input'));
    assert.ok(p.d.querySelectorAll('#sez-funnel .scard').length > 0 && p.d.querySelectorAll('#sez-capability .scard').length > 0);
    assert.match(p.d.getElementById('count').textContent, /funnel, \d+ capability/);
  } finally { p.close(); }
});

test('V-04 con ?funnel=: tabella «Offerta e prezzi», capability con collegamento, «Acquista» verso V-02 con il funnel', () => {
  const p = open('vetrina-V04-servizio.html', '?funnel=firma');
  try {
    const $ = s => p.d.querySelector(s);
    assert.equal($('#titolo-servizio').textContent, 'Firma e contrattualizzazione');
    assert.equal($('#h-fam').textContent, 'Funnel');
    assert.equal($('.pv-hero-img img').getAttribute('src'), 'img/funnel/firma.svg');
    assert.match($('#h-price').textContent, /930,00 €837,00 €/);
    const t = $('[data-testid="tabella-funnel"]').textContent.replace(/\s+/g, ' ');
    assert.match(t, /Identificazione digitale ?Inclusa ?500 ?0,50 € ?250,00 €/);
    assert.match(t, /Sigillo elettronico ?Opzionale ?1\.000 ?0,05 € ?50,00 €/);
    assert.match(t, /Prezzo di listino ?930,00 €/);
    assert.match(t, /Sconto funnel 10% \(valore d’esempio\) ?−93,00 €/);
    assert.match(t, /Prezzo del funnel.* ?837,00 €/);
    for (const k of ['h-buy', 't-buy', 'b-buy']) assert.equal($('#' + k).getAttribute('href'), 'vetrina-V02-contratto.html?funnel=firma', k);
    assert.equal($('#h-ask').getAttribute('href'), 'vetrina-V05-consulente.html?funnel=firma');
    assert.deepEqual([...p.d.querySelectorAll('[data-testid="capability-incluse"] a')].map(a => a.getAttribute('href')), ['ident', 'doc', 'firma', 'cons'].map(id => 'vetrina-V04-servizio.html?servizio=' + id));
    assert.equal(p.d.querySelectorAll('[data-testid="capability-opzionali"] a').length, 2);
  } finally { p.close(); }
  const w = open('vetrina-V04-servizio.html', '?funnel=wallet');
  try {
    const $ = s => w.d.querySelector(s);
    assert.equal($('[data-testid="pastiglia-prossimamente"]').textContent, 'Prossimamente');
    for (const k of ['h-buy', 't-buy', 'b-buy']) assert.equal($('#' + k), null, 'nessun «Acquista»');
    assert.equal(w.d.querySelectorAll('a[href*="vetrina-V02"]').length, 0);
    assert.match($('#h-price').textContent, /Prezzo \[DA DEFINIRE\]/);
  } finally { w.close(); }
  const g = open('vetrina-V04-servizio.html', '?servizio=eudi');
  try {
    assert.equal(g.d.querySelector('[data-testid="pastiglia-prossimamente"]').textContent, 'Prossimamente');
    assert.equal(g.d.querySelectorAll('a[href*="vetrina-V02"]').length, 0, 'capability Prossimamente senza «Acquista»');
  } finally { g.close(); }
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
