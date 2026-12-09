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
  /* raw: spazi comuni compressi, ma lo spazio non separabile resta, per verificare il formato valuta. */
  return { w, text: body.textContent.replace(/\s+/g, ' '), spaced: parts.join(' ').replace(/\s+/g, ' '), raw: parts.join(' ').replace(/[ \t\n\r]+/g, ' ') };
}
function each(fn) {
  for (const f of pages) for (const role of ROLES[f.split('-')[0]]) {
    let r;
    try { r = render(f, role); } catch (e) { continue; } /* pagine non aperte da quel ruolo */
    fn(f, role, r);
  }
}

/* Formato valuta della issue #71: separatore delle migliaia, due decimali e simbolo dopo l'importo; nella console
   le abbreviazioni k€ e M€, sempre con due decimali. Issue #75: tra importo e simbolo solo lo spazio non separabile
   (U+00A0), così «€» non va mai a capo da solo. */
const NB = '\u00A0';
const AMOUNT = /\d[\d.,]*[ \u00A0]?€/g;
function checkAmounts(text, where) {
  text = text.replace(/\\u00A0/g, NB);
  assert.doesNotMatch(text, /(?<!\d,\d{2}[ \u00A0][kM]?)€ ?\d/, where + ': importo con il simbolo davanti');
  for (const m of text.match(AMOUNT) || []) assert.match(m, /(^|[^\d.,])\d{1,3}(\.\d{3})*,\d{2}\u00A0€$/, where + ': ' + JSON.stringify(m));
  for (const m of text.match(/\d[\d.,]*[ \u00A0]?[kM]€/g) || []) assert.match(m, /\d,\d{2}\u00A0[kM]€$/, where + ': ' + JSON.stringify(m));
}

test('DTP.eur e DTP.eurK: formato valuta con due decimali e simbolo dopo', () => {
  const w = new JSDOM('', { runScripts: 'outside-only' }).window;
  w.eval(src('dtp-catalogo.js'));
  const D = w.DTP;
  const eq = (a, b, m) => assert.equal(a, b.replace(/ (?=[kM]?€)/g, NB), m);
  eq(D.eur(930), '930,00 €');
  assert.doesNotMatch(D.eur(930) + D.eurK(38000), / /, 'nessuno spazio comune prima del simbolo');
  eq(D.eur(0), '0,00 €');
  eq(D.eur(0.5), '0,50 €');
  eq(D.eur(0.3), '0,30 €');
  eq(D.eur(1234.56), '1.234,56 €');
  eq(D.eur(1000), '1.000,00 €');
  eq(D.eur(3392), '3.392,00 €');
  eq(D.eur(1234567.891), '1.234.567,89 €');
  eq(D.eur(-93), '−93,00 €');
  eq(D.eur(-0.5), '−0,50 €');
  assert.equal(D.eur2, D.eur, 'eur2 è un alias di eur');
  eq(D.eurK(38000), '38,00 k€');
  eq(D.eurK(357000), '357,00 k€');
  eq(D.eurK(1430000), '1,43 M€');
  eq(D.eurK(3420000), '3,42 M€');
  eq(D.eurK(999999), '1,00 M€', 'da 1.000 k€ in su si passa a M€');
  eq(D.eurK(-38000), '−38,00 k€');
});

test('file delle pagine: nessun importo con il simbolo davanti o senza due decimali', () => {
  const files = readdirSync(mockups).filter(f => /\.(html|js)$/.test(f));
  assert.ok(files.length > 30);
  for (const f of files) checkAmounts(src(f), f);
});

test('pagine renderizzate: importi in formato valuta; O4 con i costi interni ogni 1.000 unità', () => {
  each((f, role, r) => checkAmounts(r.raw, f + ' ' + role));
  const o4 = render('postel-O4-marginalita.html', 'cdg').text;
  assert.match(o4, /Prezzo medio realizzato ogni 1\.000 unità ?Prezzo medio a consumo ogni 1\.000 unità ?Costo ogni 1\.000 unità ?Margine ogni 1\.000 unità/);
  assert.match(o4, /Conservazione ?14,33 M ?20,00 € ?22,00 € ?16,50 € ?3,50 €/);
  assert.match(o4, /Ricavi per componente .*Fee di attivazione ?57,50 k€ .*Canone mensile ?3,01 M€ .*Consumo ?357,00 k€/);
  assert.match(o4, /la Conservazione costa 16,50 € ogni 1\.000 documenti/);
  assert.match(o4, /Costo medio ogni 1\.000 transazioni ?145,00 €/);
  assert.doesNotMatch(o4, /\d,\d{3} ?€/, 'nessun costo unitario a tre decimali');
  const o1 = render('postel-O1-executive.html', 'com').text;
  assert.match(o1, /ARR contratti ?3,96 M€/);
  assert.match(o1, /Ricavi a consumo ?357,00 k€/);
  assert.match(o1, /Fee di attivazione ?Canone mensile ?Consumo/);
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
  assert.match(m2, /Unità: documento generato · a consumo per scaglioni \(valori d’esempio\): 0,20 €, 0,15 €, 0,10 €/);
  const h = render('cliente-H-catalogo.html', 'lr').spaced;
  assert.match(h, /3 di 4 capability in soglia/);
  assert.match(h, /1 capability oltre la stima/);
  assert.match(render('cliente-M5-contratto.html', 'lr').spaced, /Offerta configurata 4 capability/);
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
  const nums = ['FT-2026-11012', 'FT-2026-10007', 'FT-2026-03181'];
  for (const n of nums) assert.ok(m4.includes(n), 'M4 ' + n);
  /* Ogni numero di fattura del cliente di esempio nelle altre pagine del portale è uno di quelli di M4. */
  for (const f of pages.filter(x => x.startsWith('cliente-'))) {
    for (const n of src(f).match(/FT-20\d\d-\d+/g) || []) assert.ok(nums.includes(n), f + ' ' + n);
  }
  /* La fattura aperta di M4 (canone e consumi di ottobre) è quella dello stato dei pagamenti. */
  assert.equal(render('cliente-M4-fatture.html', 'lr').w.DTP.esempio.fatturaMese().num, 'FT-2026-11012');
  assert.match(src('dtp-pagamenti.js'), /num: 'FT-2026-11012'/);
  for (const [f, role] of [['cliente-M5-contratto.html', 'lr'], ['postel-O5-scheda-cliente.html', 'com']]) assert.match(render(f, role).text, /DTP-2026-0418/, f);
});

/* Issue #75: pagamento a consumo nel portale cliente e nella console. Nessun overage, nessuna quantità inclusa,
   nessuna componente variabile, nessun esaurimento: quantità stimata, consumo a scaglioni e soglie informative.
   Il funnel di processo di M3 (onboarding) resta. */
test('portale e console: niente overage, quantità inclusa, componente variabile né esaurimento', () => {
  const FORBIDDEN = /overage|componente variabile|quantità inclus|esaurit/i;
  each((f, role, r) => {
    if (!/^(cliente|tecnico|postel)-/.test(f)) return;
    assert.doesNotMatch(r.text, FORBIDDEN, f + ' ' + role);
  });
  for (const f of pages.filter(x => /^(cliente|tecnico|postel)-/.test(x)).concat(['dtp-modifiche.js', 'dtp-deleghe.js', 'dtp-tour.js', 'dtp-pagamenti.js'])) {
    assert.doesNotMatch(src(f).replace(/\/\*[\s\S]*?\*\//g, ''), FORBIDDEN, f);
  }
  /* M3 conserva il funnel del processo di onboarding. */
  assert.match(render('cliente-M3-qualita.html', 'lr').text, /[Ff]unnel/);
});

test('importo a consumo del cliente di esempio: FEA oltre la stima, 5.780,00 € con lo scaglione', () => {
  const w = new JSDOM('', { runScripts: 'outside-only' }).window;
  w.eval(src('dtp-catalogo.js'));
  const E = w.DTP.esempio, c = E.consumo('firma');
  assert.equal(c.usato, 21120);
  assert.equal(c.stima, 20000);
  assert.equal(c.stato, 'out');
  assert.equal(c.statoLabel, 'Oltre la stima');
  assert.equal(c.maturato, 5780);
  assert.equal(c.scaglioneLabel, 'Scaglione 2 · 0,25\u00A0€ per firma');
  const m1 = render('cliente-M1-panoramica.html', 'lr').text;
  assert.match(m1, /Firma elettronica avanzata \(FEA\) .*Oltre la stima/);
  assert.match(m1, /5\.780,00 € .*Scaglione 2 · 0,25 € per firma/);
  /* Chi non vede i dati economici non vede importi. */
  const op = render('cliente-M1-panoramica.html', 'op').text;
  assert.doesNotMatch(op, /5\.780,00|Scaglione 2/);
});

test('stati rispetto alla quantità stimata: soglie del 70% e del 90%, oltre la stima al 100%', () => {
  const w = new JSDOM('', { runScripts: 'outside-only' }).window;
  w.eval(src('dtp-catalogo.js'));
  const D = w.DTP;
  assert.deepEqual([D.SOGLIE.warn, D.SOGLIE.crit], [70, 90]);
  const st = (u, s, t) => D.statoSoglia(u, s, t);
  assert.equal(st(6999, 10000), 'ok');
  assert.equal(st(7000, 10000), 'warn');
  assert.equal(st(9000, 10000), 'crit');
  assert.equal(st(10000, 10000), 'out');
  assert.equal(st(5000, 10000, { warn: 40, crit: 50 }), 'crit');
  const E = D.esempio, by = id => E.consumo(id).stato;
  assert.deepEqual(['firma', 'doc', 'not', 'cons'].map(by), ['out', 'crit', 'warn', 'ok']);
  assert.equal(E.consumo('doc').anticipato, true, 'Document Composition supererà la stima prima del rinnovo');
  assert.equal(E.consumo('cons').anticipato, false);
  assert.equal(D.STATI.out, 'Oltre la stima');
});

test('M4: fatture per fee di attivazione, canone mensile e consumi, con il dettaglio per scaglione', () => {
  const m4 = render('cliente-M4-fatture.html', 'lr');
  assert.match(m4.text, /Fee di attivazione/);
  assert.match(m4.text, /Canone mensile e consumi/);
  const d = m4.w.document.querySelector('[data-testid="dettaglio-consumi"]');
  assert.ok(d, 'dettaglio dei consumi');
  assert.match(d.textContent.replace(/\s+/g, ' '), /Firma elettronica avanzata \(FEA\)/);
  const f = m4.w.DTP.esempio.fatturaMese();
  assert.equal(Math.round((f.canone + f.consumi) * 100) / 100, f.totale, 'fattura del periodo = canone + consumi del mese');
});

test('console: «Ricavi a consumo» in O1 e segmento «Oltre la stima» in O2', () => {
  assert.match(render('postel-O1-executive.html', 'com').text, /Ricavi a consumo/);
  const o2 = render('postel-O2-portafoglio.html', 'com').text;
  assert.match(o2, /Oltre la stima/);
  assert.match(o2, /Superamento previsto/);
  assert.match(render('postel-O5-scheda-cliente.html', 'com').text, /Importo a consumo maturato 5\.780,00 € · Scaglione 2 · 0,25 € per firma/);
});

/* Issue #78: le viste per capability della console usano le sei capability del catalogo; «Invio SdI» resta solo come API
   nel D0. In O3 l'incidente SDI riguarda il «Sistema di Interscambio (esterno)», in O4 il fornitore Canale SDI è un
   «Passaggio interno · invio SdI». */
test('console: viste per capability con le sei capability del catalogo, senza «Invio SdI»', () => {
  const SIX = ['Identificazione digitale', 'Document Composition', 'Firma elettronica avanzata (FEA)', 'Sigillo e marca temporale', 'Conservazione', 'Business Communication'];
  const rows = (w, sel) => [...w.document.querySelectorAll(sel)].map(x => x.textContent.trim());
  const o1 = render('postel-O1-executive.html', 'com');
  assert.doesNotMatch(o1.text, /Invio SdI/, 'O1');
  const arr = rows(o1.w, 'section[aria-labelledby="titolo-servizi"] ul li > div > strong');
  assert.deepEqual([...arr].sort(), [...SIX].sort(), 'O1: clienti e ARR per capability');
  assert.deepEqual(rows(o1.w, '[aria-label="Ritmo medio di consumo per settore e capability"] [role="columnheader"]').slice(1), SIX, 'O1: matrice di saturazione');
  for (const r of o1.w.document.querySelectorAll('[aria-label="Ritmo medio di consumo per settore e capability"] [role="row"]')) {
    if (r.querySelector('[role="rowheader"]')) assert.equal(r.querySelectorAll('[role="cell"]').length, 6);
  }
  const shares = rows(o1.w, 'section[aria-labelledby="titolo-servizi"] ul li > span').map(t => parseFloat(t.replace(',', '.')));
  assert.ok(Math.abs(shares.reduce((a, b) => a + b, 0) - 100) < 0.5, 'O1: le quote dell’ARR sommano a 100%');

  const o3 = render('postel-O3-operations.html', 'ops');
  assert.deepEqual([...rows(o3.w, '[aria-label="Livelli di servizio per capability"] [role="rowheader"]')].sort(), [...SIX].sort(), 'O3: livelli di servizio');
  assert.doesNotMatch(o3.text, /Invio SdI/, 'O3');
  assert.match(o3.text, /Sistema di Interscambio \(esterno\) ?Ritardo nella ricezione degli esiti SDI \(esterno\)/);

  const o4 = render('postel-O4-marginalita.html', 'cdg');
  assert.deepEqual([...rows(o4.w, '[aria-label="Prezzo e costo unitario per capability, ogni 1.000 unità"] [role="rowheader"]')].sort(), [...SIX].sort(), 'O4: costi unitari');
  assert.doesNotMatch(o4.text, /Invio SdI/, 'O4');
  assert.equal(o4.text.match(/invio SdI/gi).length, 1, 'O4: l’invio SdI compare solo come passaggio interno del fornitore Canale SDI');
  assert.match(o4.text, /Canale SDI S\.r\.l\. ?Canale SDI ?Passaggio interno · invio SdI/);
  assert.match(render('postel-O4-marginalita.html', 'com').text, /Identificazione digitale/);

  /* D0 e M3 non cambiano: l'API di invio al Sistema di Interscambio e gli esiti SDI restano. */
  assert.match(src('tecnico-D0-developer-portal.html'), /'Invio SdI', '\/fatture'/);
  assert.match(render('cliente-M3-qualita.html', 'lr').text, /SDI|SdI/);
});
