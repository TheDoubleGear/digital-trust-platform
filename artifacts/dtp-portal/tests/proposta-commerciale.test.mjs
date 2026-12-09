import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

/* Issue #56: atto di modifica dell'offerta predisposto dal commerciale in O5, firmato dal cliente nel portale. */
const mockups = new URL('../public/mockups/', import.meta.url);
const src = f => readFileSync(new URL(f, mockups), 'utf8');
const KEY = 'dtp-demo-modifiche';
const O5 = 'postel-O5-scheda-cliente.html', O2 = 'postel-O2-portafoglio.html', M5 = 'cliente-M5-contratto.html';

function openPage(file, role, stored) {
  const dom = new JSDOM(src(file), { runScripts: 'outside-only', url: 'https://example.test/mockups/' + file });
  const w = dom.window;
  w.scrollTo = () => {};
  w.sessionStorage.setItem('dtp-demo-role', role);
  if (stored) w.localStorage.setItem(KEY, stored);
  for (const s of w.document.querySelectorAll('head > script[src]')) w.eval(src(s.getAttribute('src')));
  w.DTPAuth._navigate = () => {};
  for (const s of w.document.querySelectorAll('body > script:not([src])')) w.eval(s.textContent);
  const app = w.document.getElementById('app');
  const words = el => { const out = []; const it = w.document.createTreeWalker(el, 4); while (it.nextNode()) out.push(it.currentNode.nodeValue); return out.join(' ').replace(/\s+/g, ' ').trim(); };
  const text = () => words(app);
  const buttons = (label, within = app) => [...within.querySelectorAll('button')].filter(b => b.textContent.trim() === label);
  const click = (label, within) => { const b = buttons(label, within)[0]; assert.ok(b, 'pulsante «' + label + '»'); b.click(); };
  const row = id => app.querySelector('[id="richiesta-' + id + '"]');
  const box = id => { const el = app.querySelector('[data-testid="' + id + '"]'); return el ? words(el) : null; };
  return { w, app, text, buttons, click, row, box, stored: () => w.localStorage.getItem(KEY) };
}
/* Il commerciale prepara in O5 l'aggiornamento della stima di Firma elettronica avanzata (FEA) da 20.000 a 25.000 con lo sconto indicato e lo invia al cliente. */
function prepare(sconto = '') {
  const o5 = openPage(O5, 'com');
  o5.click('Prepara atto di modifica');
  for (let i = 0; i < 5; i++) o5.app.querySelector('[aria-label="Aggiungi 1.000 unità a Firma elettronica avanzata (FEA)"]').click();
  if (sconto) {
    const input = o5.app.querySelector('#atto-sconto');
    input.value = sconto;
    input.dispatchEvent(new o5.w.Event('input'));
    input.dispatchEvent(new o5.w.Event('change'));
  }
  o5.click('Invia al cliente', o5.app.querySelector('#atto-modifica'));
  assert.equal(o5.w.DTPModifiche.get('RM-015').state, 'proposed');
  return o5;
}

test('O5: «Prepara atto di modifica» solo per il commerciale', () => {
  assert.equal(openPage(O5, 'com').buttons('Prepara atto di modifica').length, 1);
  for (const role of ['ops', 'cdg']) assert.equal(openPage(O5, role).buttons('Prepara atto di modifica').length, 0, role);
});

test('O5: composizione dall’offerta attiva, prezzo ricalcolato, sconto entro la soglia e invio al cliente', () => {
  const o5 = openPage(O5, 'com');
  o5.click('Prepara atto di modifica');
  const panel = () => o5.app.querySelector('#atto-modifica');
  assert.match(o5.text(), /Prepara atto di modifica .*offerta attiva/);
  assert.ok(o5.app.querySelector('[aria-label="Togli 1.000 unità a Firma elettronica avanzata (FEA)"]').disabled, 'si parte dall’offerta attiva');
  o5.click('Invia al cliente', panel());
  assert.match(o5.text(), /Aumenta almeno una quantità stimata/);
  for (let i = 0; i < 5; i++) o5.app.querySelector('[aria-label="Aggiungi 1.000 unità a Firma elettronica avanzata (FEA)"]').click();
  assert.match(o5.text(), /Firma elettronica avanzata \(FEA\) 20.000 − 25.000 \+ \+5.000 · \+79,18 € \/ mese/);
  assert.match(o5.text(), /Variazione del canone a listino 79,18 € \/ mese .*Canone mensile 1.590,13 € → 1.669,31 € fee di attivazione non dovuta/);
  assert.match(o5.text(), /Scadenza della proposta \[DA DEFINIRE\]/);
  /* Sconto oltre la soglia: il sistema blocca. */
  const input = o5.app.querySelector('#atto-sconto');
  input.value = '15'; input.dispatchEvent(new o5.w.Event('input')); input.dispatchEvent(new o5.w.Event('change'));
  assert.match(o5.text(), /Sconto non consentito: la soglia massima è 10%/);
  o5.click('Invia al cliente', panel());
  assert.equal(o5.w.DTPModifiche.list().filter(r => r.origin === 'commerciale').length, 0);
  assert.equal(o5.w.DTPModifiche.propose({ role: 'com', what: 'x', data: { sconto: 15 } }), null);
  const i2 = o5.app.querySelector('#atto-sconto');
  i2.value = '10'; i2.dispatchEvent(new o5.w.Event('input')); i2.dispatchEvent(new o5.w.Event('change'));
  assert.match(o5.text(), /Sconto del commerciale 10% \(− 7,92 €\) .*Variazione del canone proposta 71,26 € \/ mese/);
  o5.click('Invia al cliente', panel());
  assert.match(o5.box('esito-atto'), /Atto di modifica RM-015 inviato al cliente .*Atto validato/);
  const r = o5.w.DTPModifiche.get('RM-015');
  assert.equal(r.state, 'proposed');
  assert.equal(r.origin, 'commerciale');
  assert.equal(r.amount, 71.26);
  assert.equal(r.data.sconto, 10);
  /* Il commerciale non firma e non attiva la modifica. */
  const M = o5.w.DTPModifiche;
  assert.equal(M.acceptProposal('RM-015', 'com'), null);
  assert.equal(M.approve('RM-015', 'com'), null);
  assert.equal(M.sign('RM-015', 'com'), null);
  assert.equal(M.create({ role: 'com', what: 'x' }), null);
  /* O2: origine «Commerciale», in attesa di firma del cliente, atto validato. */
  const o2 = openPage(O2, 'com', o5.stored()).text();
  assert.match(o2, /RM-015 · Atto di modifica dell’offerta · Aggiornamento della stima di Firma elettronica avanzata \(FEA\): da 20.000 a 25.000 .*Atto validato .*sconto 10% .*Commerciale In attesa di firma del cliente/);
  /* Operations non vede importi né sconto. */
  const ops = openPage(O2, 'ops', o5.stored()).text();
  assert.match(ops, /RM-015 · Atto di modifica/);
  assert.doesNotMatch(ops, /sconto 10%/);
});

test('cliente: la proposta compare in H «Da decidere», in M5 e in N; il LR approva e firma direttamente', () => {
  const stored = prepare('10').stored();
  const h = openPage('cliente-H-catalogo.html', 'lr', stored).text();
  assert.match(h, /Modifica dell’offerta proposta dal commerciale Aggiornamento della stima di Firma elettronica avanzata \(FEA\): da 20.000 a 25.000 RM-015 · Firma elettronica avanzata \(FEA\): quantità stimata da 20.000 a 25.000 · canone ricalcolato, fee non dovuta · da Marco Rinaldi .*variazione del canone mensile 71,26 € IVA esclusa · scadenza della proposta \[DA DEFINIRE\]/);
  for (const role of ['lr', 'amm']) {
    assert.match(openPage('cliente-N-notifiche.html', role, stored).text(), /Nuova proposta di modifica dal commerciale/, role);
    assert.match(openPage(M5, role, stored).box('proposta-commerciale'), /Modifica dell’offerta proposta dal commerciale · RM-015/, role);
  }
  const lr = openPage(M5, 'lr', stored);
  const t = lr.text();
  assert.match(t, /RM-015 Modifica dell’offerta proposta dal commerciale · Aggiornamento della stima di Firma elettronica avanzata \(FEA\): da 20.000 a 25.000 .*variazione del canone mensile 71,26 € \(sconto 10% del commerciale\) · scadenza della proposta \[DA DEFINIRE\]/);
  assert.match(t, /Marco Rinaldi \(commerciale Postel\) Proposta dal commerciale/);
  lr.click('Approva e firma', lr.row('RM-015'));
  const r = lr.w.DTPModifiche.get('RM-015');
  assert.equal(r.state, 'done');
  assert.equal(r.signed.by, 'lr');
  assert.equal(r.approval.by, 'lr');
  assert.match(lr.text(), /RM-015 .*Firmata e attiva .*Firma verificata in automatico .*modifica attiva/);
  assert.match(openPage(O2, 'com', lr.stored()).text(), /RM-015 · Atto di modifica .*Firma verificata · modifica attiva/);
});

test('cliente: il DA invia per approvazione, il LR approva, il DA firma', () => {
  let stored = prepare().stored();
  const amm = openPage(M5, 'amm', stored);
  assert.equal(amm.buttons('Approva e firma', amm.row('RM-015')).length, 0, 'il DA non firma la proposta prima dell’approvazione');
  amm.click('Invia per approvazione', amm.row('RM-015'));
  assert.equal(amm.w.DTPModifiche.get('RM-015').state, 'approval');
  assert.equal(amm.w.DTPModifiche.sign('RM-015', 'amm'), null);
  stored = amm.stored();
  assert.match(openPage('cliente-N-notifiche.html', 'lr', stored).text(), /Proposta del commerciale da approvare/);
  assert.match(openPage(O2, 'com', stored).text(), /RM-015 .*In attesa di firma del cliente · in approvazione del LR/);
  const lr = openPage(M5, 'lr', stored);
  lr.click('Approva', lr.row('RM-015'));
  stored = lr.stored();
  assert.match(openPage('cliente-N-notifiche.html', 'amm', stored).text(), /Esito dell’approvazione: RM-015 approvata/);
  const amm2 = openPage(M5, 'amm', stored);
  amm2.click('Firma l\'atto di modifica', amm2.row('RM-015'));
  const r = amm2.w.DTPModifiche.get('RM-015');
  assert.equal(r.state, 'done');
  assert.equal(r.signed.by, 'amm');
  assert.match(openPage(O2, 'com', amm2.stored()).text(), /RM-015 .*Firma verificata · modifica attiva/);
  assert.match(openPage('cliente-U-utenze.html', 'lr', amm2.stored()).text(), /Marco Rinaldi ha predisposto l’atto di modifica RM-015/);
});

test('cliente: «Rifiuta la proposta» con motivo facoltativo; in O2 «Rifiutata dal cliente»', () => {
  for (const role of ['lr', 'amm']) {
    const p = openPage(M5, role, prepare().stored());
    p.click('Rifiuta la proposta', p.row('RM-015'));
    assert.match(p.text(), /Motivo del rifiuto della proposta RM-015 \(facoltativo\)/);
    p.click('Conferma il rifiuto');
    const r = p.w.DTPModifiche.get('RM-015');
    assert.equal(r.state, 'rejected', role);
    assert.equal(r.approval.by, role);
    assert.match(p.text(), /RM-015 .*Proposta rifiutata/);
    assert.match(openPage(O2, 'com', p.stored()).text(), /RM-015 .*Rifiutata dal cliente .*esito comunicato al commerciale/, role);
  }
  const p = openPage(M5, 'lr', prepare().stored());
  p.click('Rifiuta la proposta', p.row('RM-015'));
  p.app.querySelector('#motivo-RM-015').value = 'Quantità non necessaria';
  p.click('Conferma il rifiuto');
  assert.match(openPage(O2, 'com', p.stored()).text(), /motivo: Quantità non necessaria/);
});

test('visibilità per ruolo e azzeramento con «Ripristina dati demo»', () => {
  const stored = prepare('5').stored();
  /* Il delegato operativo non vede M5 né importi della proposta in H. */
  assert.doesNotMatch(openPage(M5, 'op', stored).text(), /RM-015/);
  const hop = openPage('cliente-H-catalogo.html', 'op', stored).text();
  assert.doesNotMatch(hop, /€/);
  assert.doesNotMatch(hop, /Modifica dell’offerta proposta dal commerciale/);
  /* Operations: pratica senza importi in O2 e O5. */
  const o5 = openPage(O5, 'ops', stored).text();
  assert.match(o5, /RM-015/);
  assert.doesNotMatch(o5, /RM-015[^€]{0,400}1.425,00 €/);
  const p = openPage(M5, 'lr', stored);
  p.w.DTPAuth.resetDemoData();
  assert.equal(p.w.localStorage.getItem(KEY), null);
  assert.equal(openPage(M5, 'lr').w.DTPModifiche.get('RM-015'), null);
});
