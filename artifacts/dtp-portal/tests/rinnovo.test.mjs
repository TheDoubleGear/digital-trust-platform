import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const mockups = new URL('../public/mockups/', import.meta.url);
const src = f => readFileSync(new URL(f, mockups), 'utf8');

/* Pagina reale in jsdom con sessione demo; la navigazione è intercettata. */
function openPage(file, role) {
  const dom = new JSDOM(src(file), { runScripts: 'outside-only', url: 'https://example.test/mockups/' + file });
  const w = dom.window;
  w.scrollTo = () => {};
  w.sessionStorage.setItem('dtp-demo-role', role);
  for (const s of w.document.querySelectorAll('head > script[src]')) w.eval(src(s.getAttribute('src')));
  const nav = [];
  w.DTPAuth._navigate = url => { nav.push(url); };
  for (const s of w.document.querySelectorAll('body > script:not([src])')) w.eval(s.textContent);
  const app = w.document.getElementById('app');
  const text = () => app.textContent.replace(/\s+/g, ' ');
  const click = label => { const b = [...app.querySelectorAll('button')].find(x => x.textContent.trim() === label); assert.ok(b, 'pulsante «' + label + '»'); b.click(); };
  return { w, nav, app, text, click };
}
const M5 = 'cliente-M5-contratto.html';

test('nessun riferimento a rinnovo automatico o tacito e niente «modalità di rinnovo [DA DEFINIRE]»', () => {
  for (const f of readdirSync(mockups).filter(f => /\.(html|js)$/.test(f))) {
    const s = src(f);
    /* La domanda frequente di V-04 «Il contratto si rinnova automaticamente?» è ammessa: la risposta è «No». */
    assert.doesNotMatch(s, /rinnovo (automatico|tacito)|tacito rinnovo|si rinnova automaticamente(?!\?)|rinnovo tra \d+ giorni/i, f);
    assert.doesNotMatch(s, /modalità di rinnovo/i, f);
    assert.doesNotMatch(s, /Disdetti/, f);
  }
});

test('M5-05 visibile a LR e DA, assente per DO e DT', () => {
  for (const role of ['lr', 'amm']) {
    const t = openPage(M5, role).text();
    assert.match(t, /Scadenza e conservazione dei dati/, role);
    assert.match(t, /Rinnovo non tacito: rinnova entro la scadenza/, role);
    assert.match(t, /Giorni alla scadenza 124 giorni/, role);
    assert.match(t, /Finestre di preavviso/, role);
  }
  const op = openPage(M5, 'op');
  assert.doesNotMatch(op.text(), /Scadenza e conservazione dei dati/);
  const tec = openPage(M5, 'tec');
  assert.doesNotMatch(tec.text(), /Scadenza e conservazione dei dati/);
});

test('stato dimostrativo «Contratto scaduto»: servizio disabilitato, giorni residui e data di cancellazione', () => {
  const lr = openPage(M5, 'lr');
  lr.click('Contratto scaduto');
  const t = lr.text();
  assert.match(t, /servizio disabilitato per mancato rinnovo/);
  assert.match(t, /Conservazione dei dati 90 giorni valore d’esempio · giorni residui prima della cancellazione/);
  assert.match(t, /Data di cancellazione 29 mag 2027 28 feb 2027 più 90 giorni di conservazione \(valore d’esempio\)/);
  assert.ok([...lr.app.querySelectorAll('button')].some(b => b.textContent.trim() === 'Rinnova'));
  lr.click('Contratto in corso');
  assert.doesNotMatch(lr.text(), /servizio disabilitato per mancato rinnovo/);
  assert.equal(lr.app.querySelector('[data-testid="notice-scadenza"]'), null);
});

test('M5-05: avviso «Il contratto scade tra 30 giorni» con «Vai al rinnovo»; 90 giorni di conservazione e consumi azzerati al rinnovo', () => {
  for (const role of ['lr', 'amm']) {
    const p = openPage(M5, role);
    assert.match(p.text(), /dati restano conservati per 90 giorni \(valore d'esempio\).*Al rinnovo i consumi del periodo si azzerano e la decisione è comunicata al commerciale/, role);
    assert.doesNotMatch(p.text(), /conservati per \[DA DEFINIRE\]/);
    p.click('In scadenza tra 30 giorni');
    const n = p.app.querySelector('[data-testid="notice-scadenza"]');
    assert.ok(n.classList.contains('notice') && n.classList.contains('warn-n'), role);
    assert.match(n.textContent, /Il contratto scade tra 30 giorni/);
    assert.match(n.textContent, /non è automatico/);
    assert.equal(n.querySelector('a').textContent, 'Vai al rinnovo');
    assert.equal(n.querySelector('a').getAttribute('href'), '#rinnovo');
    assert.ok(p.app.querySelector('#rinnovo'), 'il collegamento porta al pulsante «Rinnova»');
    assert.match(p.text(), /Giorni alla scadenza 30 giorni/);
  }
});

test('O2-06 e O5: conservazione di 90 giorni (valore d’esempio) e avviso di scadenza', () => {
  for (const role of ['com', 'ops', 'cdg']) {
    const o2 = openPage('postel-O2-portafoglio.html', role).text();
    assert.match(o2, /conservati per 90 giorni \(valore d'esempio\)/, role);
    assert.match(o2, /giorni residui alla cancellazione: 70 \(conservazione di 90 giorni, valore d’esempio\)/, role);
    assert.match(o2, /avviso «Il contratto scade tra 30 giorni» inviato al cliente/, role);
    assert.match(o2, /consumi del periodo si azzerano e il commerciale riceve la decisione del cliente/, role);
    assert.match(openPage('postel-O5-scheda-cliente.html', role).text(), /dati conservati per 90 giorni \(valore d’esempio\)/, role);
  }
});

test('«Rinnova» in M5-05 apre la finestra di rinnovo: il DA invia per approvazione, il LR firma direttamente', () => {
  const amm = openPage(M5, 'amm');
  amm.click('Rinnova');
  amm.app.querySelector('input[value="stesse"]').dispatchEvent(new amm.w.Event('change'));
  [...amm.app.querySelectorAll('[role=dialog] button')].find(b => b.textContent.trim() === 'Invia per approvazione').click();
  assert.equal(amm.w.DTPModifiche.latest('rinnovo').state, 'approval');
  amm.click('Chiudi');
  assert.match(amm.text(), /Richiesta di rinnovo creata/);
  const lr = openPage(M5, 'lr');
  lr.click('Rinnova');
  lr.app.querySelector('input[value="stesse"]').dispatchEvent(new lr.w.Event('change'));
  lr.click('Firma e conferma il rinnovo');
  assert.equal(lr.w.DTPModifiche.latest('rinnovo').state, 'done');
});

test('testate, notifiche e console usano scadenza e conservazione', () => {
  assert.match(openPage(M5, 'lr').text(), /Scadenza 28 feb 2027 tra 124 giorni/);
  assert.match(openPage('cliente-H-catalogo.html', 'lr').text(), /scadenza tra 124 giorni/);
  assert.match(openPage('cliente-M1-panoramica.html', 'lr').text(), /Scadenza tra 124 giorni/);
  assert.match(openPage('cliente-M2-dettaglio.html', 'lr').text(), /scadenza tra 124 giorni/);
  const np = openPage('cliente-N-notifiche.html', 'lr');
  assert.match(np.text(), /Scadenza del contratto \(preavviso\)/);
  np.click('Preferenze di canale');
  const n = np.text();
  for (const e of ['Scadenza del contratto (preavviso)', 'Servizio disabilitato per mancato rinnovo', 'Cancellazione dei dati imminente']) assert.ok(n.includes(e), e);
  for (const role of ['com', 'ops']) {
    const o2 = openPage('postel-O2-portafoglio.html', role).text();
    assert.match(o2, /In scadenza/, role);
    assert.doesNotMatch(o2, /disdett/i, role);
    if (role === 'com') assert.match(o2, /Il cliente ha comunicato che non rinnoverà: call di recupero/);
    assert.match(o2, /Scaduto, in conservazione .*giorni residui alla cancellazione/, role);
    const o5 = openPage('postel-O5-scheda-cliente.html', role).text();
    assert.match(o5, /Stato del rinnovo e della conservazione dei dati/, role);
    assert.match(o5, /Scadenza ?124 gg/, role);
  }
});
