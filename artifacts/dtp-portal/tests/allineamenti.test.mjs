import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { JSDOM } from 'jsdom';

/* Allineamenti della issue #65: cinque servizi, prezzi unitari a due decimali, account MyPoste Business,
   codici senza «BOZZA», nessun testo visibile sulla controfirma di Postel. */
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
  return { w, text: body.textContent.replace(/\s+/g, ' ') };
}
function each(fn) {
  for (const f of pages) for (const role of ROLES[f.split('-')[0]]) {
    let r;
    try { r = render(f, role); } catch (e) { continue; } /* pagine non aperte da quel ruolo */
    fn(f, role, r);
  }
}

test('pagine renderizzate: prezzi unitari a due decimali, tranne i costi interni di O4', () => {
  each((f, role, r) => {
    if (f === 'postel-O4-marginalita.html') return;
    assert.doesNotMatch(r.text, /\b0,\d{3} ?€|€ ?0,\d{3}\b/, f + ' ' + role);
  });
  const o4 = render('postel-O4-marginalita.html', 'cdg').text;
  assert.match(o4, /€ 0,018/, 'O4 mantiene i costi unitari interni a tre decimali');
});

test('pagine renderizzate: cinque servizi venduti, nessun «account Postel», nessuna «BOZZA», nessuna controfirma', () => {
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
