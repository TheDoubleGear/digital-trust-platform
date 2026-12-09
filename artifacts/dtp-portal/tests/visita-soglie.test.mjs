import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { JSDOM } from 'jsdom';

const mockups = new URL('../public/mockups/', import.meta.url);
const src = f => readFileSync(new URL(f, mockups), 'utf8');
const H = 'cliente-H-catalogo.html', M1 = 'cliente-M1-panoramica.html', KEY = 'dtp-demo-lr-tour';

/* Pagina reale in jsdom con sessione demo; local riprende il localStorage di un'apertura precedente. */
function openPage(file, role, local = {}) {
  const dom = new JSDOM(src(file), { runScripts: 'outside-only', url: 'https://example.test/mockups/' + file });
  const w = dom.window;
  w.scrollTo = () => {};
  w.sessionStorage.setItem('dtp-demo-role', role);
  for (const [k, v] of Object.entries(local)) w.localStorage.setItem(k, v);
  for (const s of w.document.querySelectorAll('head > script[src]')) w.eval(src(s.getAttribute('src')));
  w.DTPAuth._navigate = () => {};
  for (const s of w.document.querySelectorAll('body > script:not([src])')) w.eval(s.textContent);
  const $ = sel => w.document.querySelector(sel);
  const key = k => w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
  return { w, $, key, tour: () => $('[data-testid="tour"]'), local: () => Object.fromEntries(Object.keys(w.localStorage).map(k => [k, w.localStorage.getItem(k)])) };
}

test('visita guidata: parte una sola volta alla prima apertura di H del legale rappresentante, cinque passi come nel design', () => {
  const p = openPage(H, 'lr');
  assert.ok(p.tour(), 'parte alla prima apertura');
  assert.equal(p.tour().getAttribute('role'), 'dialog');
  assert.equal(p.tour().getAttribute('aria-modal'), 'true');
  const titles = [];
  for (let i = 0; i < 5; i++) {
    titles.push(p.tour().querySelector('h2').textContent);
    assert.equal(p.tour().querySelector('.tour-dots').getAttribute('aria-label'), 'Passo ' + (i + 1) + ' di 5');
    assert.equal(p.w.document.querySelectorAll('.tour-spot').length, 1, 'un solo elemento evidenziato');
    const btns = [...p.tour().querySelectorAll('button')].map(b => b.textContent);
    if (i === 0) assert.deepEqual(btns, ['Salta la visita', 'Avanti']);
    else if (i < 4) assert.deepEqual(btns, ['Indietro', 'Salta la visita', 'Avanti']);
    else assert.deepEqual(btns, ['Indietro', 'Fine']);
    assert.equal(p.w.document.activeElement, p.tour().querySelector('.tour-btn.p'), 'focus sul comando principale');
    if (i === 1) { p.$('[data-tour="back"]').click(); assert.match(p.tour().querySelector('h2').textContent, /Benvenuto/); p.$('[data-tour="next"]').click(); }
    if (i < 4) p.$('[data-tour="next"]').click();
  }
  assert.deepEqual(titles, ['Benvenuto nell’area clienti', 'Le decisioni che spettano a te', 'Avvisi sulle capability', 'Catalogo e modifiche dell’offerta', 'Menu']);
  assert.match(p.tour().querySelector('p').textContent, /La visita si può rivedere dalla homepage, con «Rivedi la visita guidata»\./);
  assert.ok(p.$('nav[aria-label="Pagine del portale"]').classList.contains('tour-spot'), 'ultimo passo sul menu');
  p.$('[data-tour="end"]').click();
  assert.equal(p.tour(), null);
  assert.equal(p.$('.tour-scrim'), null);
  assert.equal(p.w.document.querySelectorAll('.tour-spot').length, 0);
  assert.equal(p.local()[KEY], 'done', 'stato salvato al termine');
  assert.equal(openPage(H, 'lr', p.local()).tour(), null, 'non riparte');
});

test('visita guidata: «Salta la visita», Esc e Tab trattenuto nel riquadro; riguarda solo il legale rappresentante', () => {
  const a = openPage(H, 'lr');
  a.$('[data-tour="skip"]').click();
  assert.equal(a.tour(), null);
  assert.equal(a.local()[KEY], 'done', 'stato salvato al salto');

  const b = openPage(H, 'lr');
  const btns = [...b.tour().querySelectorAll('button')];
  btns.at(-1).focus();
  b.key('Tab');
  assert.equal(b.w.document.activeElement, btns[0], 'Tab dall’ultimo comando torna al primo');
  b.w.document.dispatchEvent(new b.w.KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }));
  assert.equal(b.w.document.activeElement, btns.at(-1));
  b.key('Escape');
  assert.equal(b.tour(), null, 'Esc chiude');
  assert.equal(b.local()[KEY], 'done');

  for (const role of ['amm', 'op']) {
    const p = openPage(H, role);
    assert.equal(p.tour(), null, role);
    assert.equal(p.$('#tour-review'), null, role);
  }
});

test('«Rivedi la visita guidata» nel profilo la riapre; «Ripristina la visita guidata» e «Ripristina dati demo» la fanno ripartire', () => {
  const p = openPage(H, 'lr', { [KEY]: 'done' });
  assert.equal(p.tour(), null);
  const review = p.$('[data-testid="button-rivedi-visita"]');
  assert.equal(review.textContent, 'Rivedi la visita guidata');
  assert.ok(p.$('.dtp-hero').contains(review), 'nel banner blu di H');
  assert.equal(review.previousElementSibling.textContent, 'Buongiorno, Paolo', 'sulla riga del saluto');
  assert.equal(p.$('.dtp-header').querySelector('#tour-review'), null, 'non più nella testata');
  review.click();
  assert.ok(p.tour());
  assert.match(p.tour().querySelector('h2').textContent, /Benvenuto/, 'riparte dal primo passo');
  p.key('Escape');
  assert.equal(p.w.document.activeElement.id, 'tour-review', 'il focus torna al comando');

  const local = new Map([[KEY, 'done'], ['dtp-demo-modifiche', '[]']]);
  const storage = { getItem: k => (local.has(k) ? local.get(k) : null), setItem: (k, v) => local.set(k, String(v)), removeItem: k => local.delete(k) };
  const ctx = { localStorage: storage, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} } };
  ctx.globalThis = ctx;
  vm.runInNewContext(src('dtp-auth.js'), ctx);
  ctx.DTPAuth.resetTour();
  assert.equal(local.has(KEY), false, '«Ripristina la visita guidata»');
  assert.equal(local.has('dtp-demo-modifiche'), true, 'gli altri dati restano');
  local.set(KEY, 'done');
  ctx.DTPAuth.resetDemoData();
  assert.equal(local.has(KEY), false, '«Ripristina dati demo»');
  assert.ok(openPage(H, 'lr').tour(), 'senza stato salvato la visita riparte');
  assert.match(readFileSync(new URL('../src/pages/login.tsx', import.meta.url), 'utf8'), /Ripristina la visita guidata/);
});

test('M1-07: soglie dal 10% al 99%, critica maggiore di attenzione, salvataggio bloccato finché non sono valide', () => {
  const p = openPage(M1, 'lr', { [KEY]: 'done' });
  const set = (id, v) => { const el = p.$('#' + id); el.value = v; el.dispatchEvent(new p.w.Event('input', { bubbles: true })); };
  assert.equal(p.$('#soglia-0-warn').value, '70', 'valori predefiniti di piattaforma');
  assert.equal(p.$('#soglia-0-crit').value, '90');
  assert.match(p.$('#soglie').textContent, /Valori predefiniti di piattaforma: attenzione 70%, critica 90%/);
  set('soglia-0-warn', '5');
  assert.equal(p.$('#soglia-0-warn').getAttribute('aria-invalid'), 'true');
  assert.match(p.$('#soglia-0-e').textContent, /dal 10% al 99%/, 'messaggio sul campo mentre si scrive');
  set('soglia-1-crit', '60');
  assert.match(p.$('#soglia-1-e').textContent, /critica deve essere maggiore di quella di attenzione \(70%\)/);
  set('soglia-2-warn', '100');
  p.$('#soglie-salva').click();
  assert.match(p.$('#soglie-blocco').textContent, /Salvataggio bloccato.*3 capability/);
  assert.equal(p.$('#soglie-ok'), null);
  assert.equal(p.$('#soglia-0-warn').value, '5', 'i valori restano dopo il nuovo render');
  set('soglia-0-warn', '75'); set('soglia-1-crit', '95'); set('soglia-2-warn', '80');
  assert.equal(p.$('#soglia-1-e').textContent, '');
  p.$('#soglie-salva').click();
  assert.equal(p.$('#soglie-blocco'), null);
  assert.match(p.$('#soglie-ok').textContent, /Soglie salvate/);
  // Soglia unica per tutte le capability: stesse regole.
  set('soglia-u-warn', '90'); set('soglia-u-crit', '90');
  assert.match(p.$('#soglia-u-e').textContent, /maggiore di quella di attenzione/);
  [...p.w.document.querySelectorAll('button')].find(b => b.textContent === 'Applica a tutte le capability').click();
  assert.equal(p.$('#soglia-3-warn').value, '70', 'una soglia unica non valida non si applica');
  set('soglia-u-warn', '60'); set('soglia-u-crit', '85');
  [...p.w.document.querySelectorAll('button')].find(b => b.textContent === 'Applica a tutte le capability').click();
  assert.deepEqual([0, 2, 3].map(i => [p.$(`#soglia-${i}-warn`).value, p.$(`#soglia-${i}-crit`).value]), [['60', '85'], ['60', '85'], ['60', '85']]);
  [...p.w.document.querySelectorAll('button')].find(b => b.textContent === 'Ripristina i valori predefiniti').click();
  assert.deepEqual([p.$('#soglia-0-warn').value, p.$('#soglia-0-crit').value], ['70', '90']);
  // Chi non modifica le soglie le consulta soltanto.
  const op = openPage(M1, 'op');
  assert.equal(op.$('#soglie-salva'), null);
  assert.equal(op.$('#soglia-0-warn'), null);
});
