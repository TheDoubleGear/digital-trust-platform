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
  assert.match(p.text(), /fee di attivazione, canone mensile del tenant e consumi del mese/);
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

test('M4 e H-02: tre stati dimostrativi (In regola, In scadenza, Scaduto), con i giorni d’esempio', () => {
  const expected = {
    regola: null,
    scadenza: ['info-n', /Fattura FT-2026-11012 in scadenza il 30 novembre 2026/],
    scaduto: ['crit-n', /Fattura FT-2026-11012 scaduta da 32 giorni \(valore d’esempio\).*Solleciti inviati a 7, 15 e 30 giorni dalla scadenza \(valori d’esempio\): 7 dic, 15 dic e 30 dic 2026\. A 45 giorni dalla scadenza \(valore d’esempio\), il 14 gennaio 2027, il tenant è sospeso fino al pagamento\./]
  };
  for (const file of [M4, H]) {
    for (const role of ['lr', 'amm']) {
      const p = openPage(file, role);
      assert.deepEqual([...p.app.querySelectorAll('[data-stato]')].map(b => b.textContent), ['In regola', 'In scadenza', 'Scaduto'], file);
      for (const [key, exp] of Object.entries(expected)) {
        p.stato(key);
        const n = p.app.querySelector('[data-testid="notice-pagamento"]');
        if (!exp) { assert.equal(n, null, file + ' ' + key); continue; }
        assert.ok(n.classList.contains(exp[0]), file + ' ' + key);
        assert.match(n.textContent.replace(/\s+/g, ' '), exp[1], file + ' ' + key);
        assert.ok(n.textContent.includes('Paga ora'), file + ' ' + key);
        assert.doesNotMatch(n.textContent, /presa visione/, file + ' ' + key);
      }
      // Lo stato scelto vale anche nell'altra pagina della stessa scheda.
      p.stato('scaduto');
      const other = openPage(file === M4 ? H : M4, role, p.sessionDump());
      assert.match(other.$('[data-testid="notice-pagamento"]').textContent, /scaduta da 32 giorni/);
    }
  }
  const m4 = openPage(M4, 'lr', { 'dtp-demo-stato-pagamenti': 'scaduto' });
  assert.match(m4.text(), /Scaduta da 32 giorni/);
  assert.match(m4.text(), /Fattura FT-2026-11012 scaduta da 32 giorni \(valore d'esempio\)\. Solleciti inviati a 7, 15 e 30 giorni/);
  // Stati salvati da versioni precedenti (solleciti e sospensione) diventano «Scaduto».
  for (const old of ['s1', 's2', 's3', 'sospeso']) assert.match(openPage(M4, 'lr', { 'dtp-demo-stato-pagamenti': old }).text(), /Scaduta da 32 giorni/, old);
  // Il delegato operativo non vede importi né avvisi di pagamento.
  const op = openPage(H, 'op', { 'dtp-demo-stato-pagamenti': 'scaduto' });
  assert.equal(op.app.querySelector('[data-testid="notice-pagamento"]'), null);
});

test('O2-08: insoluti con lo stato «Scaduto», solleciti inviati e sospensione; importi solo a chi vede i dati economici', () => {
  for (const role of ['com', 'cdg', 'ops']) {
    const p = openPage(O2, role, { 'dtp-demo-stato-pagamenti': 'scaduto' });
    const list = p.$('[data-testid="list-insoluti"]');
    const pills = [...list.querySelectorAll('.sol')].map(x => [x.className.replace('sol ', ''), x.textContent]);
    assert.deepEqual(pills, [['s3', 'Scaduto'], ['s3', 'Scaduto'], ['s3', 'Scaduto'], ['s3', 'Scaduto'], ['sx', 'Scaduto']], role);
    const lt = list.textContent.replace(/\s+/g, ' ');
    assert.match(lt, /Assicurazioni Aurora S\.p\.A\..*Fattura FT-2026-11012 · scaduta da 32 giorni · 3 solleciti inviati · sospensione a 45 giorni/, role);
    assert.match(lt, /Immobiliare Tevere S\.r\.l\..*scaduta da 8 giorni · 1 sollecito inviato/, role);
    assert.match(lt, /Farmacie Riunite Sud S\.r\.l\..*scaduta da 52 giorni · 3 solleciti inviati · tenant sospeso fino al pagamento/, role);
    assert.doesNotMatch(lt, /sollecito ·|°/, role);
    const t = p.text();
    assert.match(t, /Solleciti a 7, 15 e 30 giorni e sospensione del tenant a 45 giorni dalla scadenza: valori d'esempio\. Il commerciale e il controllo di gestione ricevono un avviso a ogni sollecito\./, role);
    if (role === 'ops') { assert.doesNotMatch(list.textContent, /€/); assert.match(t, /Insoluti: 5 clienti(?!,)/); }
    else { assert.match(list.textContent, /€/); assert.match(t, /Insoluti: 5 clienti, [\d.]+,\d{2} €/); }
  }
  const regola = openPage(O2, 'com', { 'dtp-demo-stato-pagamenti': 'scadenza' });
  assert.equal(regola.$('[data-testid="list-insoluti"]').querySelectorAll('li').length, 4, 'non scaduta, il cliente di esempio non è tra gli insoluti');
});

test('O5-05 e N: stato dei pagamenti In regola, In scadenza o Scaduto; eventi di notifica', () => {
  assert.match(openPage(O5, 'com', { 'dtp-demo-stato-pagamenti': 'scaduto' }).text(), /Pagamenti ?Scaduto ?FT-2026-11012 da [\d.,]+ € scaduta da 32 giorni \(valore d’esempio\) · solleciti inviati a 7, 15 e 30 giorni.*sospensione del tenant dal 14 gennaio 2027/);
  assert.match(openPage(O5, 'com', { 'dtp-demo-stato-pagamenti': 'scadenza' }).text(), /Pagamenti ?In scadenza ?FT-2026-11012/);
  const ops = openPage(O5, 'ops', { 'dtp-demo-stato-pagamenti': 'scaduto' }).text();
  assert.match(ops, /Pagamenti ?Scaduto ?FT-2026-11012 scaduta da 32 giorni/);
  assert.doesNotMatch(ops, /FT-2026-11012 da [\d.,]+ €/);
  const n = openPage(N, 'amm', { 'dtp-demo-stato-pagamenti': 'scaduto' });
  assert.match(n.text(), /Fattura scaduta · FT-2026-11012.*Solleciti inviati a 7, 15 e 30 giorni.*informato anche il commerciale e il controllo di gestione/);
  [...n.app.querySelectorAll('button')].find(b => b.textContent.trim() === 'Preferenze di canale').click();
  for (const e of ['Sollecito di pagamento (avviso anche a commerciale e controllo di gestione)', 'Sospensione del tenant per mancato pagamento (avviso anche a commerciale e controllo di gestione)', 'Sollecito di scadenza del contratto (avviso anche al commerciale)']) assert.ok(n.text().includes(e), e);
  assert.doesNotMatch(openPage(N, 'op', { 'dtp-demo-stato-pagamenti': 'scaduto' }).text(), /Fattura scaduta/);
});
