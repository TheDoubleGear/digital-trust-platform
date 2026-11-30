import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const mockups = new URL('../public/mockups/', import.meta.url);
const src = f => readFileSync(new URL(f, mockups), 'utf8');
const M4 = 'cliente-M4-fatture.html', H = 'cliente-H-catalogo.html', O2 = 'postel-O2-portafoglio.html', O5 = 'postel-O5-scheda-cliente.html', N = 'cliente-N-notifiche.html';
const V07 = 'vetrina-V07-pagamento-postel.html';

/* Pagina reale in jsdom con sessione demo e sessionStorage della scheda (stato dei pagamenti, pagamento della fattura). */
function openPage(file, role, session = {}, hash = '') {
  const dom = new JSDOM(src(file.split('?')[0]), { runScripts: 'outside-only', url: 'https://example.test/mockups/' + file + hash });
  const w = dom.window;
  w.scrollTo = () => {};
  if (role) w.sessionStorage.setItem('dtp-demo-role', role);
  for (const [k, v] of Object.entries(session)) w.sessionStorage.setItem(k, v);
  for (const s of w.document.querySelectorAll('script[src]')) w.eval(src(s.getAttribute('src')));
  if (w.DTPAuth) w.DTPAuth._navigate = () => {};
  if (w.DTPPostelExt) w.DTPPostelExt.navigate = () => {};
  for (const s of w.document.querySelectorAll('body > script:not([src])')) w.eval(s.textContent);
  const app = w.document.getElementById('app') || w.document.body;
  const text = () => app.textContent.replace(/\s+/g, ' ');
  const $ = sel => w.document.querySelector(sel);
  const stato = key => { const b = app.querySelector(`[data-stato="${key}"]`); assert.ok(b, 'stato ' + key); b.click(); };
  const sessionDump = () => Object.fromEntries(Object.keys(w.sessionStorage).map(k => [k, w.sessionStorage.getItem(k)]));
  return { w, app, text, $, stato, sessionDump };
}

test('nessuna occorrenza di «canone periodico»: ovunque «canone mensile del tenant»', () => {
  for (const f of readdirSync(mockups).filter(f => /\.(html|js)$/.test(f))) assert.doesNotMatch(src(f), /canone periodico/i, f);
  const p = openPage(M4, 'lr');
  assert.match(p.text(), /Canone mensile del tenant · contratto 2026\/27/);
});

test('M4: la fattura si paga con «Paga ora» o con bonifico anche senza approvazione, che è una presa visione', () => {
  const p = openPage(M4, 'lr');
  const t = p.text();
  assert.match(t, /L'approvazione della fattura è una presa visione e non blocca il pagamento/);
  assert.doesNotMatch(t, /carta, singolo per fattura|al di fuori della piattaforma|Regole di sollecito: \[DA DEFINIRE\]/);
  assert.match(t, /Solleciti a 7, 15 e 30 giorni dalla scadenza e sospensione del tenant a 45 giorni \(valori d'esempio\)/);
  const pay = p.app.querySelector('[data-testid="link-paga-ora"]');
  assert.ok(pay, '«Paga ora» disponibile prima dell’approvazione');
  assert.equal(pay.getAttribute('href'), V07 + '?fattura=FT-2026-11012');
  assert.ok([...p.app.querySelectorAll('button')].some(b => b.textContent.trim() === 'Approva (presa visione)'));
  [...p.app.querySelectorAll('button')].find(b => b.textContent.trim() === 'Vedi IBAN e causale').click();
  const iban = p.$('[data-testid="iban"]');
  assert.match(iban.textContent, /Beneficiario\s*Postel/);
  assert.match(iban.textContent, /\[IBAN POSTEL\]/);
  assert.match(iban.textContent, /DTP FT-2026-11012/);
  assert.equal(iban.querySelectorAll('button').length, 3);
  // «Paga ora» passa dal sistema di pagamento simulato e torna in M4 con la fattura pagata.
  p.app.querySelector('[data-testid="link-paga-ora"]').dispatchEvent(new p.w.MouseEvent('click', { bubbles: true, cancelable: true }));
  const v7 = openPage(V07 + '?fattura=FT-2026-11012', null, p.sessionDump());
  assert.equal(v7.$('#px-invoice').textContent, 'FT-2026-11012');
  assert.equal(v7.$('#px-causale').textContent, 'DTP FT-2026-11012');
  assert.equal(v7.$('[data-testid="link-torna-dtp"]').getAttribute('href'), M4);
  v7.$('#px-form').dispatchEvent(new v7.w.Event('submit', { bubbles: true, cancelable: true }));
  assert.equal(v7.$('#esito').hidden, false);
  assert.match(v7.$('#po-text').textContent, /per la fattura FT-2026-11012/);
  const back = openPage(M4, 'lr', v7.sessionDump());
  assert.match(back.text(), /Pagata · in riconciliazione/);
  assert.equal(back.app.querySelector('[data-testid="link-paga-ora"]'), null);
  assert.equal(back.app.querySelector('[data-testid="notice-pagamento"]'), null, 'pagata, nessun avviso');
  // Da H, «Vedi IBAN e causale» apre M4 con le coordinate.
  assert.ok(openPage(M4, 'amm', {}, '#iban').$('[data-testid="iban"]'));
});

test('M4 e H-02: il selettore dimostrativo mostra scadenza, tre solleciti e sospensione, con i giorni d’esempio', () => {
  const expected = {
    regola: null,
    scadenza: ['info-n', /Fattura FT-2026-11012 in scadenza il 30 novembre 2026/],
    s1: ['warn-n', /Primo sollecito · fattura FT-2026-11012 scaduta da 7 giorni \(valore d’esempio\)/],
    s2: ['warn-n', /Secondo sollecito · fattura FT-2026-11012 scaduta da 15 giorni \(valore d’esempio\)/],
    s3: ['crit-n', /Ultimo sollecito · servizi sospesi dal 14 gennaio 2027.*45 giorni dopo la scadenza \(valore d’esempio\)/],
    sospeso: ['off-n', /Servizi sospesi per mancato pagamento.*accesso al portale resta disponibile\. Accesso durante la sospensione: \[DA DEFINIRE\]/],
  };
  for (const file of [M4, H]) {
    for (const role of ['lr', 'amm']) {
      const p = openPage(file, role);
      assert.deepEqual([...p.app.querySelectorAll('[data-stato]')].map(b => b.textContent), ['In regola', 'In scadenza', '1° sollecito', '2° sollecito', '3° sollecito', 'Sospeso'], file);
      for (const [key, exp] of Object.entries(expected)) {
        p.stato(key);
        const n = p.app.querySelector('[data-testid="notice-pagamento"]');
        if (!exp) { assert.equal(n, null, file + ' ' + key); continue; }
        assert.ok(n.classList.contains(exp[0]), file + ' ' + key);
        assert.match(n.textContent.replace(/\s+/g, ' '), exp[1], file + ' ' + key);
        assert.ok(n.textContent.includes('Paga ora'), file + ' ' + key);
      }
      // Lo stato scelto vale anche nell'altra pagina della stessa scheda.
      p.stato('s2');
      const other = openPage(file === M4 ? H : M4, role, p.sessionDump());
      assert.match(other.$('[data-testid="notice-pagamento"]').textContent, /Secondo sollecito/);
    }
  }
  const m4 = openPage(M4, 'lr', { 'dtp-demo-stato-pagamenti': 's3' });
  assert.match(m4.text(), /Scaduta · 3° sollecito/);
  assert.match(m4.text(), /3° sollecito inviato per la fattura FT-2026-11012/);
  // Il delegato operativo non vede importi: in H solo l'avviso di sospensione, senza importi né pagamento.
  const op = openPage(H, 'op', { 'dtp-demo-stato-pagamenti': 's1' });
  assert.equal(op.app.querySelector('[data-testid="notice-pagamento"]'), null);
  op.stato('sospeso');
  const n = op.app.querySelector('[data-testid="notice-pagamento"]');
  assert.match(n.textContent, /Servizi sospesi per mancato pagamento/);
  assert.doesNotMatch(n.textContent, /€|Paga ora|IBAN/);
});

test('O2-08: stato dei solleciti con le pastiglie, nota sui giorni d’esempio; importi solo a chi vede i dati economici', () => {
  for (const role of ['com', 'cdg', 'ops']) {
    const p = openPage(O2, role, { 'dtp-demo-stato-pagamenti': 's1' });
    const list = p.$('[data-testid="list-insoluti"]');
    const pills = [...list.querySelectorAll('.sol')].map(x => [x.className.replace('sol ', ''), x.textContent]);
    assert.deepEqual(pills, [['s1', '1° sollecito'], ['s1', '1° sollecito'], ['s2', '2° sollecito'], ['s3', '3° sollecito · sospensione il 14 gennaio'], ['sx', 'Tenant sospeso']], role);
    assert.match(list.textContent.replace(/\s+/g, ' '), /Assicurazioni Aurora S\.p\.A\..*Fattura FT-2026-11012 · scaduta da 7 giorni/, role);
    const t = p.text();
    assert.match(t, /Solleciti a 7, 15 e 30 giorni e sospensione del tenant a 45 giorni dalla scadenza: valori d'esempio\. Il commerciale e il controllo di gestione ricevono un avviso a ogni sollecito\./, role);
    if (role === 'ops') { assert.doesNotMatch(list.textContent, /€/); assert.match(t, /Insoluti: 5 clienti(?!,)/); }
    else { assert.match(list.textContent, /€/); assert.match(t, /Insoluti: 5 clienti, €/); }
  }
  const regola = openPage(O2, 'com', { 'dtp-demo-stato-pagamenti': 'scadenza' });
  assert.equal(regola.$('[data-testid="list-insoluti"]').querySelectorAll('li').length, 4, 'senza sollecito il cliente di esempio non è tra gli insoluti');
});

test('O5-05 e N: stato dei pagamenti con solleciti e sospensione; nuovi eventi di notifica', () => {
  assert.match(openPage(O5, 'com', { 'dtp-demo-stato-pagamenti': 'sospeso' }).text(), /Pagamenti ?Tenant sospeso ?FT-2026-11012 da € [\d.,]+ non pagata a 45 giorni \(valore d’esempio\)/);
  const ops = openPage(O5, 'ops', { 'dtp-demo-stato-pagamenti': 's2' }).text();
  assert.match(ops, /Pagamenti ?2° sollecito ?FT-2026-11012 scaduta da 15 giorni/);
  assert.doesNotMatch(ops, /FT-2026-11012 da €/);
  const n = openPage(N, 'amm', { 'dtp-demo-stato-pagamenti': 's1' });
  assert.match(n.text(), /Sollecito di pagamento · 1° sollecito · FT-2026-11012.*informato anche il commerciale e il controllo di gestione/);
  [...n.app.querySelectorAll('button')].find(b => b.textContent.trim() === 'Preferenze di canale').click();
  for (const e of ['Sollecito di pagamento (avviso anche a commerciale e controllo di gestione)', 'Sospensione del tenant per mancato pagamento (avviso anche a commerciale e controllo di gestione)', 'Sollecito di scadenza del contratto (avviso anche al commerciale)']) assert.ok(n.text().includes(e), e);
  assert.doesNotMatch(openPage(N, 'op', { 'dtp-demo-stato-pagamenti': 's1' }).text(), /Sollecito di pagamento/);
});
