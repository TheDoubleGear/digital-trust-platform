import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { JSDOM } from 'jsdom';

/* Allineamenti trasversali: formato valuta (issue #71), niente famiglie e «capability» per le voci dell'offerta,
   account MyPoste Business, codici senza «BOZZA», nessun testo visibile sulla controfirma di Postel. */
const mockups = new URL('../public/mockups/', import.meta.url);
const src = f => readFileSync(new URL(f, mockups), 'utf8');
const pages = readdirSync(mockups).filter(f => /^(vetrina|cliente|tecnico|postel)-.*\.html$/.test(f));
const ROLES = { cliente: ['lr', 'amm', 'op'], tecnico: ['tec'], postel: ['com', 'ops', 'cdg'], vetrina: [null] };

function render(file, role) {
  const dom = new JSDOM(src(file), { runScripts: 'outside-only', url: 'https://example.test/mockups/' + file });
  const w = dom.window;
  w.scrollTo = () => {};
  w.HTMLElement.prototype.focus = function () {};
  if (role) w.sessionStorage.setItem('dtp-demo-role', role);
  w.localStorage.setItem('dtp-demo-lr-tour', 'done');
  for (const s of w.document.querySelectorAll('script[src]')) { const f = s.getAttribute('src'); if (!/^https?:/.test(f)) w.eval(src(f)); }
  if (w.DTPAuth) w.DTPAuth._navigate = () => {};
  for (const s of w.document.querySelectorAll('script:not([src])')) w.eval(s.textContent);
  const body = w.document.body.cloneNode(true);
  body.querySelectorAll('script').forEach(x => x.remove());
  /* spaced: nodi di testo separati da uno spazio, perché celle adiacenti non si fondano in un solo numero. */
  const parts = [], tw = w.document.createTreeWalker(body, 4);
  while (tw.nextNode()) parts.push(tw.currentNode.nodeValue);
  return { w, text: body.textContent.replace(/\s+/g, ' '), spaced: parts.join(' ').replace(/\s+/g, ' ') };
}
function each(fn) {
  for (const f of pages) for (const role of ROLES[f.split('-')[0]]) {
    let r;
    try { r = render(f, role); } catch (e) { continue; } /* pagine non aperte da quel ruolo */
    fn(f, role, r);
  }
}

/* Formato valuta della issue #71: separatore delle migliaia, due decimali e simbolo dopo l'importo; nella console
   le abbreviazioni k€ e M€, sempre con due decimali. */
const AMOUNT = /\d[\d.,]* ?€/g;
function checkAmounts(text, where) {
  assert.doesNotMatch(text, /(?<!\d,\d{2} [kM]?)€ ?\d/, where + ': importo con il simbolo davanti');
  for (const m of text.match(AMOUNT) || []) assert.match(m, /(^|[^\d.,])\d{1,3}(\.\d{3})*,\d{2} €$/, where + ': ' + m);
  for (const m of text.match(/\d[\d.,]* ?[kM]€/g) || []) assert.match(m, /\d,\d{2} [kM]€$/, where + ': ' + m);
}

test('DTP.eur e DTP.eurK: formato valuta con due decimali e simbolo dopo', () => {
  const w = new JSDOM('', { runScripts: 'outside-only' }).window;
  w.eval(src('dtp-catalogo.js'));
  const D = w.DTP;
  assert.equal(D.eur(930), '930,00 €');
  assert.equal(D.eur(0), '0,00 €');
  assert.equal(D.eur(0.5), '0,50 €');
  assert.equal(D.eur(0.3), '0,30 €');
  assert.equal(D.eur(1234.56), '1.234,56 €');
  assert.equal(D.eur(1000), '1.000,00 €');
  assert.equal(D.eur(3392), '3.392,00 €');
  assert.equal(D.eur(1234567.891), '1.234.567,89 €');
  assert.equal(D.eur(-93), '−93,00 €');
  assert.equal(D.eur(-0.5), '−0,50 €');
  assert.equal(D.eur2, D.eur, 'eur2 è un alias di eur');
  assert.equal(D.eurK(38000), '38,00 k€');
  assert.equal(D.eurK(357000), '357,00 k€');
  assert.equal(D.eurK(1430000), '1,43 M€');
  assert.equal(D.eurK(3420000), '3,42 M€');
  assert.equal(D.eurK(999999), '1,00 M€', 'da 1.000 k€ in su si passa a M€');
  assert.equal(D.eurK(-38000), '−38,00 k€');
});

test('file delle pagine: nessun importo con il simbolo davanti o senza due decimali', () => {
  const files = readdirSync(mockups).filter(f => /\.(html|js)$/.test(f));
  assert.ok(files.length > 30);
  for (const f of files) checkAmounts(src(f), f);
});

test('pagine renderizzate: importi in formato valuta; O4 con i costi interni ogni 1.000 unità', () => {
  each((f, role, r) => checkAmounts(r.spaced, f + ' ' + role));
  const o4 = render('postel-O4-marginalita.html', 'cdg').text;
  assert.match(o4, /Prezzo medio ogni 1\.000 unità ?Costo ogni 1\.000 unità ?Margine ogni 1\.000 unità/);
  assert.match(o4, /Conservazione ?14,33 M ?20,00 € ?16,50 € ?3,50 €/);
  assert.match(o4, /la Conservazione costa 16,50 € ogni 1\.000 documenti/);
  assert.match(o4, /Costo medio ogni 1\.000 transazioni ?145,00 €/);
  assert.doesNotMatch(o4, /\d,\d{3} ?€/, 'nessun costo unitario a tre decimali');
  const o1 = render('postel-O1-executive.html', 'com').text;
  assert.match(o1, /ARR contratti ?3,96 M€/);
  assert.match(o1, /di cui overage ?357,00 k€/);
  assert.match(o1, /Firma elettronica avanzata \(FEA\) ?132 clienti · 1,37 M€/);
});

test('pagine renderizzate: assistenza non venduta, nessun «account Postel», nessuna «BOZZA», nessuna controfirma', () => {
  each((f, role, r) => {
    const where = f + ' ' + role;
    assert.doesNotMatch(r.text, /Assistenza \(PIX\)/, where);
    assert.doesNotMatch(r.text, /account Postel/i, where);
    assert.doesNotMatch(r.text, /BOZZA|bozza-contratto/, where);
    assert.doesNotMatch(r.text, /controfirm/i, where);
    assert.doesNotMatch(r.text, /\+390000000000/, where);
  });
  /* PIX resta come sistema di ticketing della console. */
  assert.match(render('postel-O3-operations.html', 'ops').text, /Apri in PIX/);
  assert.match(render('postel-O5-scheda-cliente.html', 'ops').text, /Ticket PIX/);
});

test('nessuna famiglia di servizi visibile; «capability» per le voci dell’offerta', () => {
  const FAM = /Famiglia|Contratti e documenti|\bFatturazione\b(?! elettronica)|\bComunicazioni\b(?! certificate)/;
  for (const [f, role] of [['cliente-M1-panoramica.html', 'lr'], ['cliente-M2-dettaglio.html', 'lr'], ['cliente-M3-qualita.html', 'lr'],
    ['cliente-A-assistenza.html', 'lr'], ['postel-O1-executive.html', 'com'], ['postel-O3-operations.html', 'ops'], ['postel-O4-marginalita.html', 'cdg']]) {
    assert.doesNotMatch(render(f, role).spaced, FAM, f);
  }
  const m2 = render('cliente-M2-dettaglio.html', 'lr').spaced;
  assert.match(m2, /Unità: documento generato · overage 0,20 € \/ unità/);
  const h = render('cliente-H-catalogo.html', 'lr').spaced;
  assert.match(h, /3 di 5 capability in soglia/);
  assert.match(h, /1 capability esaurita/);
  assert.match(render('cliente-M5-contratto.html', 'lr').spaced, /Offerta configurata 5 capability/);
  const m1 = render('cliente-M1-panoramica.html', 'lr').spaced;
  assert.match(m1, /Soglia unica per tutte le capability/);
  assert.match(m1, /Applica a tutte le capability/);
  const o1 = render('postel-O1-executive.html', 'com').spaced;
  assert.match(o1, /Clienti e ARR per capability/);
  assert.match(o1, /Saturazione capability × settore/);
  assert.match(o1, /un cliente configura più capability/);
  assert.match(o1, /Capability Tutte/);
  assert.match(render('postel-O3-operations.html', 'ops').spaced, /Capability Tutte/);
});

test('banner di V-01: nuovo testo senza l’assistenza e immagine con «Firma FEA»', () => {
  const r = render('vetrina-V01-catalogo.html', null);
  const sub = r.w.document.querySelector('.sub').textContent;
  assert.equal(sub, 'Identificazione digitale, composizione dei documenti, firma elettronica, sigillo e marca temporale, comunicazioni certificate e conservazione in un\'unica piattaforma. L\'offerta è componibile: scegli pacchetti preconfigurati, capability e quantità stimate, la piattaforma calcola fee di attivazione e canone mensile e l\'utilizzo si paga a consumo.');
  assert.doesNotMatch(sub, /funnel/i);
  assert.doesNotMatch(sub, /assistenza/i);
  assert.match(r.w.document.querySelector('h1').textContent, /Documenti, firma e comunicazioni digitali per la tua azienda/);
  assert.match(src('img/dtp-hero.svg'), /Firma FEA/);
});

test('V-06 e il passo «Accesso» di V-02 parlano di account MyPoste Business', () => {
  assert.match(src('vetrina-V06-accesso-postel.html'), /Accedi al tuo account MyPoste Business/);
  assert.match(src('dtp-postel-ext.js'), /Crea il tuo account MyPoste Business/);
  assert.match(src('vetrina-V02.js'), /\['Accesso', 'Account MyPoste Business'\]/);
  assert.match(src('dtp-postel-ext.js'), /tel: '\+39 347 812 4590'/);
});

test('il cliente di esempio usa lo stesso codice di contratto e gli stessi numeri di fattura', () => {
  const all = pages.concat(['dtp-pagamenti.js', 'dtp-modifiche.js']).map(src).join('\n');
  assert.doesNotMatch(all, /CTR-20\d\d-/, 'codici di contratto con il prefisso DTP-');
  const m4 = render('cliente-M4-fatture.html', 'lr').text;
  const nums = ['FT-2026-11012', 'FT-2026-09044', 'FT-2026-06071', 'FT-2026-03182', 'FT-2026-03181'];
  for (const n of nums) assert.ok(m4.includes(n), 'M4 ' + n);
  /* Ogni numero di fattura del cliente di esempio nelle altre pagine del portale è uno di quelli di M4. */
  for (const f of pages.filter(x => x.startsWith('cliente-'))) {
    for (const n of src(f).match(/FT-20\d\d-\d+/g) || []) assert.ok(nums.includes(n), f + ' ' + n);
  }
  assert.match(src('cliente-M1-panoramica.html'), /\[PGI\.num, '2 nov 2026', 'Overage ottobre/, 'M1: l’overage di ottobre è la fattura aperta di M4');
  for (const [f, role] of [['cliente-M5-contratto.html', 'lr'], ['postel-O5-scheda-cliente.html', 'com']]) assert.match(render(f, role).text, /DTP-2026-0418/, f);
});
