import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { JSDOM } from 'jsdom';

const mockups = new URL('../public/mockups/', import.meta.url);
const src = f => readFileSync(new URL(f, mockups), 'utf8');
const KEY = 'dtp-demo-deleghe';
const U = 'cliente-U-utenze.html', M1 = 'cliente-M1-panoramica.html', N = 'cliente-N-notifiche.html';

function memoryStorage() {
  const m = new Map();
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: k => { m.delete(k); } };
}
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
  w.HTMLElement.prototype.focus = function () {};
  w.sessionStorage.setItem('dtp-demo-role', role);
  if (stored) w.localStorage.setItem(KEY, stored);
  for (const s of w.document.querySelectorAll('head > script[src]')) w.eval(src(s.getAttribute('src')));
  w.DTPAuth._navigate = () => {};
  for (const s of w.document.querySelectorAll('body > script:not([src])')) w.eval(s.textContent);
  const d = w.document, app = d.getElementById('app');
  const flat = el => el.textContent.replace(/\s+/g, ' ');
  const text = () => flat(app);
  const buttons = (label, scope = app) => [...scope.querySelectorAll('button')].filter(b => b.textContent.trim() === label);
  const click = (label, scope) => { const b = buttons(label, scope)[0]; assert.ok(b, 'pulsante «' + label + '»'); b.click(); };
  const group = k => app.querySelector('[data-testid="group-' + k + '"]');
  const rowEls = k => [...group(k).querySelectorAll('[data-testid="row-delegato"]')];
  const rows = k => rowEls(k).map(flat);
  const row = (k, name) => rowEls(k).find(r => r.querySelector('strong').textContent === name);
  const revoked = k => [...group(k).querySelectorAll('[data-testid="row-revocato"]')].map(flat);
  const dialog = () => d.querySelector('[role="dialog"]');
  const fill = o => { for (const [k, v] of Object.entries(o)) d.getElementById(k === 'eff' ? 'rev-eff' : 'sost-' + k).value = v; };
  return { w, d, app, text, buttons, click, group, rows, row, revoked, dialog, fill, flat, stored: () => w.localStorage.getItem(KEY) };
}
const sara = { nome: 'Sara', cognome: 'Neri', email: 's.neri@aurora.example', cf: 'NRESRA90A41F205Z' };
const { D: DATE } = core();
const today = DATE.full(Date.now());
const isoIn = days => DATE.iso(Date.now() + days * 86400000);
const fullIn = days => DATE.full(Date.now() + days * 86400000);
const recipients = m => Object.fromEntries([...m.app.querySelectorAll('ul[aria-label^="Destinatari: "]')].map(ul => [ul.getAttribute('aria-label').slice(13), [...ul.querySelectorAll('li')].map(li => li.querySelector('strong').textContent + ' · ' + li.querySelector('strong + span').textContent)]));

test('U-02: «Revoca» chiede la data di efficacia (default oggi, nessuna data passata) e mostra gli impatti', () => {
  const u = openPage(U, 'lr');
  u.click('Revoca', u.row('amm', 'Giulia Marchetti'));
  const dlg = u.dialog();
  assert.ok(dlg, 'finestra aperta');
  const t = u.flat(dlg);
  assert.match(t, /Revoca un delegato Giulia Marchetti · Delegato amministrativo/);
  const eff = u.d.getElementById('rev-eff');
  assert.equal(eff.type, 'date');
  assert.equal(eff.value, DATE.iso(Date.now()), 'default oggi');
  assert.equal(eff.getAttribute('min'), DATE.iso(Date.now()), 'nessuna data passata nel selettore');
  const imp = u.flat(u.app.querySelector('[data-testid="impatti"]'));
  assert.match(imp, /Funzioni del delegato: Acquisti, modifiche dell’offerta e aggiornamenti delle stime; Gestione soglie e stime, destinatari delle notifiche; Consumi, fatture e pagamenti/);
  assert.match(imp, /Avvisi in M1-07: tutte le soglie, ordini, fatture\. Passano al legale rappresentante\./);
  assert.match(imp, /Richieste in corso avviate dal delegato: RM-014 .*In approvazione del LR.*RM-013 .*: passano in carico al legale rappresentante\./);
  assert.match(t, /La piattaforma genera l’atto di revoca, firmato da te, con la data di efficacia indicata\./);
  assert.match(t, /La firma è simulata e verificata in automatico/);
  /* Data passata o mancante: nessuna revoca. */
  u.fill({ eff: isoIn(-1) });
  u.click('Firma l’atto e conferma la revoca');
  assert.match(u.d.getElementById('rev-eff-err').textContent, /non può essere precedente a oggi/);
  assert.equal(u.d.getElementById('rev-eff').getAttribute('aria-invalid'), 'true');
  u.fill({ eff: '' });
  u.click('Firma l’atto e conferma la revoca');
  assert.match(u.d.getElementById('rev-eff-err').textContent, /Inserisci la data di efficacia/);
  assert.equal(u.rows('amm').length, 2);
  assert.equal(u.stored(), null, 'nulla salvato');
  u.click('Annulla', u.dialog());
  assert.equal(u.dialog(), null);
  /* Delegato senza richieste in corso. */
  u.click('Revoca', u.row('op', 'Davide Sala'));
  assert.match(u.flat(u.app.querySelector('[data-testid="impatti"]')), /Avvisi in M1-07: solo avvisi sui consumi.*Richieste in corso avviate dal delegato: nessuna\./);
  const { D } = core();
  assert.equal(D.revoke('lr', 'ds', { eff: isoIn(-3) }).ok, false, 'anche il modulo rifiuta le date passate');
});

test('U-02: revoca con data di oggi: disattivazione immediata, avvisi al legale rappresentante, N e registro', () => {
  const u = openPage(U, 'lr');
  u.click('Revoca', u.row('op', 'Davide Sala'));
  u.click('Firma l’atto e conferma la revoca');
  assert.equal(u.dialog(), null);
  assert.deepEqual(u.rows('op').map(r => r.includes('Stefano Galli')), [true], 'esce dai delegati attivi');
  assert.match(u.revoked('op')[0], new RegExp('Davide Sala · Revoca · efficace dal ' + today + ' ?Atto firmato da Paolo Ferretti il ' + today));
  assert.match(u.text(), /Utenze del portale 5 legale rappresentante e 4 delegati/);
  assert.match(u.text(), new RegExp('Paolo Ferretti ha revocato la delega operativa di Davide Sala, con efficacia dal ' + today + ', e firmato l’atto di revoca'));
  assert.match(u.text(), /Piattaforma ha verificato in automatico la firma dell’atto di revoca di Davide Sala: esito positivo/);
  assert.match(u.text(), /Ultima variazione .* revoca di un delegato operativo/);
  const m = recipients(openPage(M1, 'lr', u.stored()));
  assert.deepEqual(m['Delegati operativi'].map(x => x.split(' · ')[0]), ['Stefano Galli']);
  assert.match(m['Legale rappresentante'][0], /al posto di Davide Sala \(delega revocata\): solo avvisi sui consumi/);
  const n = openPage(N, 'lr', u.stored()).text();
  assert.match(n, /Delega revocata: Davide Sala/);
  assert.doesNotMatch(n, /Revoca programmata/);
  assert.doesNotMatch(openPage(N, 'amm', u.stored()).text(), /Delega revocata/, 'notifica per il legale rappresentante');
});

test('U-02: revoca con data futura: stato programmato, poi «Simula la data di efficacia»', () => {
  const u = openPage(U, 'lr');
  u.click('Revoca', u.row('amm', 'Giulia Marchetti'));
  u.fill({ eff: isoIn(10) });
  u.click('Firma l’atto e conferma la revoca');
  const r = u.row('amm', 'Giulia Marchetti');
  assert.ok(r, 'resta attiva');
  const rt = u.flat(r);
  assert.match(rt, /Attivo/);
  assert.match(rt, new RegExp('Revoca programmata al ' + fullIn(10)));
  assert.match(rt, new RegExp('Atto firmato da Paolo Ferretti il ' + today));
  assert.equal(u.buttons('Revoca', r).length + u.buttons('Sostituisci', r).length, 0, 'nessuna seconda revoca');
  const sim = r.querySelector('[data-testid="button-simula-efficacia"]');
  assert.equal(sim.textContent, 'Simula la data di efficacia');
  assert.match(sim.getAttribute('title'), /Azione dimostrativa/);
  assert.equal(u.revoked('amm').length, 0);
  assert.deepEqual(recipients(openPage(M1, 'lr', u.stored()))['Delegati amministrativi'].map(x => x.split(' · ')[0]), ['Giulia Marchetti'], 'fino alla data riceve gli avvisi');
  assert.match(openPage(N, 'lr', u.stored()).text(), new RegExp('Revoca programmata: Giulia Marchetti dal ' + fullIn(10)));
  u.click('Simula la data di efficacia', r);
  assert.equal(u.row('amm', 'Giulia Marchetti'), undefined);
  assert.match(u.revoked('amm')[0], new RegExp('Giulia Marchetti · Revoca · efficace dal ' + fullIn(10) + ' ?Atto firmato da Paolo Ferretti il ' + today));
  const m = recipients(openPage(M1, 'lr', u.stored()));
  assert.equal(m['Delegati amministrativi'], undefined, 'nessun amministrativo attivo');
  assert.match(m['Legale rappresentante'][0], /al posto di Giulia Marchetti \(delega revocata\): tutte le soglie, ordini, fatture/);
  assert.match(openPage(N, 'lr', u.stored()).text(), /Delega revocata: Giulia Marchetti/);
});

test('U-02: sostituzione con data di oggi: un atto, invito al subentrante, avvisi al legale rappresentante fino all’accettazione', () => {
  const u = openPage(U, 'lr');
  u.click('Sostituisci', u.row('op', 'Stefano Galli'));
  const t = u.flat(u.dialog());
  assert.match(t, /Sostituisci un delegato Stefano Galli · Delegato operativo Tipo di delega ?Operativo · preimpostato/);
  assert.equal(u.d.getElementById('rev-eff').value, DATE.iso(Date.now()));
  assert.match(t, /La piattaforma genera un unico atto di sostituzione, firmato da te, con il delegato uscente, il nuovo delegato e la data di efficacia indicata\./);
  assert.match(t, /Avvisi in M1-07: solo avvisi sui consumi.*Passano al nuovo delegato dopo l’accettazione; fino ad allora al legale rappresentante\./);
  /* Stessi controlli della nomina. */
  u.fill({ nome: 'Sara', cognome: '', email: 'd.sala@aurora.example', cf: 'ABC', eff: isoIn(-1) });
  u.click('Firma l’atto e invia l’invito');
  assert.match(u.d.getElementById('sost-cognome-err').textContent, /cognome/);
  assert.match(u.d.getElementById('sost-email-err').textContent, /già associato/);
  assert.match(u.d.getElementById('sost-cf-err').textContent, /16 caratteri/);
  assert.match(u.d.getElementById('rev-eff-err').textContent, /precedente a oggi/);
  assert.equal(u.d.getElementById('sost-nome').value, 'Sara', 'i dati restano');
  u.fill({ ...sara, eff: DATE.iso(Date.now()) });
  u.click('Firma l’atto e invia l’invito');
  assert.equal(u.dialog(), null);
  assert.equal(u.row('op', 'Stefano Galli'), undefined);
  assert.match(u.flat(u.row('op', 'Sara Neri')), new RegExp('Atto firmato da Paolo Ferretti il ' + today + ' · in attesa di accettazione.*Subentra a Stefano Galli.*Invito in attesa'));
  assert.match(u.revoked('op')[0], new RegExp('Stefano Galli · Sostituito da Sara Neri · efficace dal ' + today + ' ?Atto firmato da Paolo Ferretti il ' + today));
  assert.match(u.text(), new RegExp('Paolo Ferretti ha sostituito Stefano Galli \\(delegato operativo\\) con Sara Neri, con efficacia dal ' + today + ', e firmato l’atto di sostituzione'));
  let m = recipients(openPage(M1, 'lr', u.stored()));
  assert.deepEqual(m['Delegati operativi'].map(x => x.split(' · ')[0]), ['Davide Sala']);
  assert.match(m['Legale rappresentante'][0], /al posto di Stefano Galli \(delega sostituita, fino all’accettazione di Sara Neri\)/);
  assert.match(openPage(N, 'lr', u.stored()).text(), /Delega sostituita: Stefano Galli → Sara Neri/);
  u.click('Simula l’accettazione', u.row('op', 'Sara Neri'));
  m = recipients(openPage(M1, 'lr', u.stored()));
  assert.deepEqual(m['Delegati operativi'].map(x => x.split(' · ')[0]), ['Davide Sala', 'Sara Neri'], 'all’accettazione gli avvisi passano al nuovo delegato');
  assert.doesNotMatch(m['Legale rappresentante'][0], /al posto di/);
});

test('U-02: sostituzione con data futura: «Sostituzione programmata», accettazione prima della data, poi efficacia', () => {
  const u = openPage(U, 'lr');
  u.click('Sostituisci', u.row('amm', 'Giulia Marchetti'));
  u.fill({ ...sara, eff: isoIn(5) });
  u.click('Firma l’atto e invia l’invito');
  const out = u.flat(u.row('amm', 'Giulia Marchetti'));
  assert.match(out, new RegExp('Attivo ?Sostituzione programmata al ' + fullIn(5) + ' · subentra Sara Neri'));
  assert.match(out, new RegExp('Atto firmato da Paolo Ferretti il ' + today));
  assert.match(u.flat(u.row('amm', 'Sara Neri')), new RegExp('Subentra a Giulia Marchetti dal ' + fullIn(5) + '.*Invito in attesa'));
  assert.match(openPage(N, 'lr', u.stored()).text(), new RegExp('Sostituzione programmata: Giulia Marchetti dal ' + fullIn(5)));
  u.click('Simula l’accettazione', u.row('amm', 'Sara Neri'));
  assert.deepEqual(recipients(openPage(M1, 'lr', u.stored()))['Delegati amministrativi'].map(x => x.split(' · ')[0]), ['Giulia Marchetti', 'Sara Neri']);
  u.click('Simula la data di efficacia', u.row('amm', 'Giulia Marchetti'));
  assert.equal(u.row('amm', 'Giulia Marchetti'), undefined);
  assert.match(u.revoked('amm')[0], /Giulia Marchetti · Sostituito da Sara Neri/);
  const m = recipients(openPage(M1, 'lr', u.stored()));
  assert.deepEqual(m['Delegati amministrativi'].map(x => x.split(' · ')[0]), ['Sara Neri'], 'avvisi direttamente al nuovo delegato, che ha già accettato');
  assert.doesNotMatch(m['Legale rappresentante'][0], /al posto di/);
  assert.match(openPage(N, 'lr', u.stored()).text(), /Delega sostituita: Giulia Marchetti → Sara Neri/);
});

test('U-02: revoca e sostituzione solo per il legale rappresentante', () => {
  for (const role of ['amm', 'op']) {
    const u = openPage(U, role);
    for (const l of ['Revoca', 'Sostituisci', 'Simula la data di efficacia']) assert.equal(u.buttons(l).length, 0, role + ' ' + l);
  }
  const { D } = core();
  assert.equal(D.revoke('amm', 'ds', { eff: isoIn(0) }).ok, false);
  assert.equal(D.replace('op', 'ac', { ...sara, eff: isoIn(0), funcs: ['api'] }).ok, false);
  assert.equal(D.revoke('lr', 'lb', { eff: isoIn(0) }).ok, false, 'un invito in attesa si annulla, non si revoca');
  assert.equal(D.revoke('lr', 'ds', { eff: isoIn(3) }).ok, true);
  assert.equal(D.simulateEffective('amm', 'ds'), false);
});

test('alla data di efficacia la piattaforma applica le revoche programmate; «Ripristina dati demo» le azzera', () => {
  const { A, D, local } = core();
  const past = new Date(2020, 0, 1, 10, 0).getTime();
  assert.equal(D.revoke('lr', 'ds', { eff: '2020-01-10' }, past).ok, true);
  const s = JSON.parse(local.getItem(KEY));
  assert.equal(s.list.find(x => x.id === 'ds').planned.kind, 'revoca');
  D._reload();
  assert.equal(D.list().find(x => x.id === 'ds').state, 'revoked', 'data superata: revoca applicata alla lettura');
  assert.ok(D.notices().some(x => x.title === 'Delega revocata: Davide Sala'));
  A.resetDemoData();
  assert.equal(local.getItem(KEY), null);
  D._reload();
  assert.equal(D.revoked().length, 0);
  assert.equal(D.notices().length, 0);
});
