import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { JSDOM } from 'jsdom';

const mockups = new URL('../public/mockups/', import.meta.url);
const src = f => readFileSync(new URL(f, mockups), 'utf8');
const KEY = 'dtp-demo-deleghe';
const U = 'cliente-U-utenze.html', M1 = 'cliente-M1-panoramica.html';

function memoryStorage() {
  const m = new Map();
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: k => { m.delete(k); }, dump: () => Object.fromEntries(m) };
}
/* Moduli puri: dtp-auth.js (per «Ripristina dati demo») e dtp-deleghe.js, stesso localStorage. */
function core() {
  const ctx = { sessionStorage: memoryStorage(), localStorage: memoryStorage(), Date };
  ctx.globalThis = ctx;
  vm.runInNewContext(src('dtp-auth.js'), ctx);
  vm.runInNewContext(src('dtp-deleghe.js'), ctx);
  return { A: ctx.DTPAuth, D: ctx.DTPDeleghe, local: ctx.localStorage };
}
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
  const text = () => app.textContent.replace(/\s+/g, ' ');
  const buttons = (label, scope = app) => [...scope.querySelectorAll('button')].filter(b => b.textContent.trim() === label);
  const click = (label, scope) => { const b = buttons(label, scope)[0]; assert.ok(b, 'pulsante «' + label + '»'); b.click(); };
  const group = k => app.querySelector('[data-testid="group-' + k + '"]');
  const rows = k => [...group(k).querySelectorAll('[data-testid="row-delegato"]')].map(r => r.textContent.replace(/\s+/g, ' '));
  const fill = o => { for (const [k, v] of Object.entries(o)) w.document.getElementById('nomina-' + k).value = v; };
  return { w, app, text, buttons, click, group, rows, fill, stored: () => w.localStorage.getItem(KEY) };
}
const sara = { nome: 'Sara', cognome: 'Neri', email: 's.neri@aurora.example', cf: 'NRESRA90A41F205Z' };

test('U-02: un solo legale rappresentante e più delegati per tipo, come nel design', () => {
  const u = openPage(U, 'lr');
  const lr = u.app.querySelectorAll('[data-testid="card-legale-rappresentante"]');
  assert.equal(lr.length, 1);
  assert.match(lr[0].textContent, /Legale rappresentante · unico/);
  assert.match(lr[0].textContent, /Paolo Ferretti/);
  assert.equal(u.rows('amm').length, 2);
  assert.equal(u.rows('op').length, 2);
  assert.equal(u.rows('tec').length, 1);
  assert.match(u.rows('amm')[1], /Laura Bianchi.*Invito in attesa.*Reinvia l’invito.*Annulla l’invito/);
  assert.match(u.rows('op')[1], /Stefano Galli.*s\.galli@aurora\.example.*Attivo.*Modifica poteri.*Sostituisci.*Revoca/);
  assert.match(u.group('amm').textContent.replace(/\s+/g, ' '), /Delegati amministrativi 2/);
  const t = u.text();
  assert.match(t, /Utenze del portale 6 legale rappresentante e 5 delegati/);
  assert.match(t, /Delegati per tipo 2 · 2 · 1 amministrativi · operativi · tecnici/);
  assert.match(t, /Inviti in attesa 1 delegato amministrativo da attivare/);
  assert.match(t, /Ultima variazione 28 nov 2026 nomina di un delegato amministrativo/);
  assert.equal([...u.w.document.querySelectorAll('input[name="delega"]')].length, 0, 'finestra chiusa');
  u.click('Nomina delegato');
  assert.deepEqual([...u.w.document.querySelectorAll('input[name="delega"]')].map(i => i.value), ['amm', 'op', 'tec'], 'nessun tipo «legale rappresentante»');
});

test('U-02: i pulsanti di nomina seguono le deleghe gerarchiche', () => {
  const expect = { lr: ['amm', 'op', 'tec'], amm: ['op', 'tec'], op: ['tec'] };
  const label = { amm: 'Nomina delegato amministrativo', op: 'Nomina delegato operativo', tec: 'Nomina delegato tecnico' };
  for (const role of ['lr', 'amm', 'op']) {
    const u = openPage(U, role);
    for (const k of ['amm', 'op', 'tec']) {
      assert.equal(u.buttons(label[k], u.group(k)).length, expect[role].includes(k) ? 1 : 0, role + ' / ' + k);
    }
    /* Invito in attesa del delegato amministrativo: lo gestisce solo chi può nominare quel tipo. */
    assert.equal(u.buttons('Annulla l’invito').length, role === 'lr' ? 1 : 0, role + ' annulla');
    /* Dal gruppo il tipo è già scelto. */
    const k = expect[role][expect[role].length - 1];
    u.click(label[k], u.group(k));
    assert.equal(u.w.document.querySelector('input[name="delega"]:checked').value, k, role);
  }
});

test('U-02: nomina con controlli formali, invito in attesa nel gruppo e registro; poi «Annulla l’invito»', () => {
  const u = openPage(U, 'lr');
  u.click('Nomina delegato operativo', u.group('op'));
  u.fill({ nome: 'Sara', cognome: '', email: 'non-valida', cf: 'ABC' });
  u.click('Firma l’atto e invia l’invito');
  const d = u.w.document;
  assert.equal(d.getElementById('nomina-cognome').getAttribute('aria-invalid'), 'true');
  assert.match(d.getElementById('nomina-email-err').textContent, /e-mail valido/);
  assert.match(d.getElementById('nomina-cf-err').textContent, /16 caratteri/);
  assert.equal(d.getElementById('nomina-nome').value, 'Sara', 'i dati inseriti restano dopo gli errori');
  assert.equal(u.rows('op').length, 2, 'nessuna nomina con errori');
  u.fill({ ...sara, email: 'd.sala@aurora.example' });
  u.click('Firma l’atto e invia l’invito');
  assert.match(d.getElementById('nomina-email-err').textContent, /già associato/);
  u.fill(sara);
  u.click('Firma l’atto e invia l’invito');
  assert.equal(d.querySelector('[role="dialog"]'), null, 'la finestra si chiude');
  assert.equal(u.rows('op').length, 3, 'più delegati dello stesso tipo');
  assert.match(u.rows('op')[2], /Sara Neri.*s\.neri@aurora\.example.*in attesa di accettazione.*Invito in attesa/);
  assert.match(u.text(), /Paolo Ferretti ha nominato Sara Neri delegato operativo e firmato l’atto di delega/);
  assert.match(u.text(), /Inviti in attesa 2 delegati da attivare/);
  assert.ok(JSON.parse(u.stored()).list.some(x => x.email === 's.neri@aurora.example'), 'salvata con i dati demo');
  const again = openPage(U, 'lr', u.stored());
  assert.equal(again.rows('op').length, 3, 'la nomina sopravvive al cambio di pagina');
  again.click('Reinvia l’invito', again.group('op'));
  assert.match(again.text(), /Paolo Ferretti ha reinviato l’invito a Sara Neri \(delegato operativo\)/);
  again.click('Annulla l’invito', again.group('op'));
  assert.equal(again.rows('op').length, 2);
  assert.match(again.text(), /Paolo Ferretti ha annullato l’invito a Sara Neri \(delegato operativo\)/);
});

test('U-02: tipo senza delegati; chi può nominare un tipo gli attribuisce tutte le sue funzioni', () => {
  const { D } = core();
  assert.ok(D.cancel('lr', 'lb') && D.cancel('lr', 'lb') === false);
  const stored = JSON.stringify({ list: D.list().filter(x => x.key !== 'tec'), events: [] });
  const u = openPage(U, 'op', stored);
  assert.match(u.group('tec').textContent, /Nessun delegato nominato/);
  assert.equal(u.buttons('Nomina delegato tecnico', u.group('tec')).length, 1);
  u.click('Nomina delegato tecnico', u.group('tec'));
  const funcs = [...u.w.document.querySelectorAll('input[name="funzione"]')];
  assert.deepEqual(funcs.map(i => [i.value, i.disabled, i.checked]), [['api', false, true], ['consumi', false, true]], 'il delegato operativo attribuisce anche il developer portal');
  assert.doesNotMatch(u.text(), /non rientra nelle tue funzioni/);
  assert.equal(D.validate('op', { key: 'amm', nome: 'A', cognome: 'B', email: 'a@b.it', cf: 'NRESRA90A41F205Z', funcs: ['acquisti'] }).key !== undefined, true, 'il DO non nomina amministrativi');
  assert.equal(D.validate('op', { key: 'tec', nome: 'A', cognome: 'B', email: 'a@b.it', cf: 'NRESRA90A41F205Z', funcs: ['api'] }).funcs, undefined, 'il DO attribuisce il developer portal');
  const da = D.nominate('amm', { key: 'op', ...sara, funcs: ['journey', 'consumi', 'nomina-tec'] });
  assert.equal(da.ok, true);
  assert.deepEqual(JSON.parse(JSON.stringify(da.delegate.funcs)), ['journey', 'consumi', 'nomina-tec'], 'il DA attribuisce capability e journey a un operativo');
  assert.equal(D.nominate('amm', { key: 'amm', ...sara, funcs: ['acquisti'] }).ok, false, 'il DA non nomina amministrativi');
});

test('«Ripristina dati demo» riporta i delegati a quelli di esempio', () => {
  const { A, D, local } = core();
  assert.equal(D.nominate('lr', { key: 'amm', ...sara, funcs: ['acquisti', 'soglie'] }).ok, true);
  assert.ok(local.getItem(KEY));
  A.resetDemoData();
  assert.equal(local.getItem(KEY), null);
  D._reload();
  assert.deepEqual(JSON.parse(JSON.stringify(D.list().map(x => [x.id, x.key, x.state]))), [['gm', 'amm', 'active'], ['lb', 'amm', 'invited'], ['ds', 'op', 'active'], ['sg', 'op', 'active'], ['ac', 'tec', 'active']]);
  assert.ok(A.DEMO_DATA_KEYS.includes(KEY));
});

test('M1-07: destinatari degli avvisi per persona, raggruppati per tipo, solo consumi per gli operativi', () => {
  const m = openPage(M1, 'lr');
  const groups = [...m.app.querySelectorAll('ul[aria-label^="Destinatari: "]')].map(ul => [ul.getAttribute('aria-label').slice(13), [...ul.querySelectorAll('strong')].map(s => s.textContent)]);
  assert.deepEqual(groups, [['Legale rappresentante', ['Paolo Ferretti']], ['Delegati amministrativi', ['Giulia Marchetti']], ['Delegati operativi', ['Davide Sala', 'Stefano Galli']]]);
  for (const li of m.app.querySelectorAll('ul[aria-label="Destinatari: Delegati operativi"] li')) assert.match(li.textContent, /solo avvisi sui consumi/);
  assert.doesNotMatch(m.text(), /Laura Bianchi/, 'gli inviti in attesa non ricevono avvisi');
});

test('U-02: quando nomina il legale rappresentante firma lui l’atto; per le nomine dei delegati il firmatario resta [DA DEFINIRE]', () => {
  const u = openPage(U, 'lr');
  u.click('Nomina delegato tecnico', u.group('tec'));
  assert.equal(u.buttons('Firma l’atto e invia l’invito').length, 1);
  assert.equal(u.buttons('Nomina e invia l’invito').length, 0);
  const note = u.app.querySelector('[data-testid="nota-firmatario"]').textContent;
  assert.match(note, /L’atto di delega è generato dalla piattaforma e firmato da te\. La delega si attiva quando il delegato accetta l’atto\./);
  assert.doesNotMatch(note, /DA DEFINIRE/);
  u.fill(sara);
  u.click('Firma l’atto e invia l’invito');
  const row = u.rows('tec')[1];
  assert.match(row, /Sara Neri.*Atto firmato da Paolo Ferretti il \d+ \w+ \d{4} · in attesa di accettazione.*Invito in attesa/);
  assert.match(u.text(), /Paolo Ferretti ha nominato Sara Neri delegato tecnico e firmato l’atto di delega/);
  assert.match(u.text(), /Piattaforma ha verificato in automatico la firma dell’atto di delega di Sara Neri: esito positivo/);
  const rec = JSON.parse(u.stored()).list.find(x => x.email === 's.neri@aurora.example');
  assert.equal(rec.signed.by, 'Paolo Ferretti');
  assert.match(u.rows('amm')[1], /Laura Bianchi.*Atto firmato da Paolo Ferretti il 28 nov 2026 · in attesa di accettazione/);

  for (const role of ['amm', 'op']) {
    const p = openPage(U, role);
    p.click('Nomina delegato tecnico', p.group('tec'));
    assert.equal(p.buttons('Nomina e invia l’invito').length, 1, role);
    assert.equal(p.buttons('Firma l’atto e invia l’invito').length, 0, role);
    assert.match(p.app.querySelector('[data-testid="nota-firmatario"]').textContent, /Firmatario dell’atto: \[DA DEFINIRE\]/, role);
    p.fill(sara);
    p.click('Nomina e invia l’invito');
    assert.match(p.rows('tec')[1], /Sara Neri.*atto generato il \d+ \w+ · firmatario \[DA DEFINIRE\] · in attesa di accettazione/, role);
    assert.match(p.text(), /ha nominato Sara Neri delegato tecnico e inviato l’invito/, role);
    assert.ok(!JSON.parse(p.stored()).list.find(x => x.email === 's.neri@aurora.example').signed, role);
  }
});

test('U-02: all’accettazione dell’atto la delega diventa attiva e il legale rappresentante riceve «Delega attivata» in N', () => {
  const u = openPage(U, 'lr');
  u.click('Simula l’accettazione', u.group('amm'));
  assert.match(u.rows('amm')[1], /Laura Bianchi.*atto firmato da Paolo Ferretti il 28 nov, accettato il .*Attivo/);
  assert.match(u.text(), /Laura Bianchi ha accettato l’atto di delega: la delega amministrativa è attiva/);
  assert.match(u.text(), /Inviti in attesa 0 nessun delegato da attivare/);
  const n = openPage('cliente-N-notifiche.html', 'lr', u.stored());
  assert.match(n.text(), /Delega attivata: Laura Bianchi Laura Bianchi ha accettato l’atto di delega: la delega amministrativa è attiva\./);
  assert.doesNotMatch(openPage('cliente-N-notifiche.html', 'amm', u.stored()).text(), /Delega attivata/, 'la notifica è per il legale rappresentante');
  assert.equal(u.buttons('Simula l’accettazione').length, 0);
});

test('U-02: la modifica dei poteri fatta dal legale rappresentante è firmata da lui', () => {
  const u = openPage(U, 'lr');
  u.click('Modifica poteri', u.group('tec'));
  assert.match(u.text(), /L'atto di modifica è generato dalla piattaforma e firmato da te \(Paolo Ferretti, legale rappresentante\)/);
  assert.doesNotMatch(u.app.querySelector('.u-edit').textContent, /DA DEFINIRE/);
  u.click('Genera l\'atto e firma');
  assert.match(u.rows('tec')[0], /atto di modifica dei poteri firmato da Paolo Ferretti/);
  assert.doesNotMatch(u.rows('tec')[0], /chi firma l’atto: \[DA DEFINIRE\]/);
});
