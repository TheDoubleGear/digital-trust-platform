import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const mockups = new URL('../public/mockups/', import.meta.url);
const src = f => readFileSync(new URL(f, mockups), 'utf8');
const FOUR = ['Document Composition', 'Firma elettronica avanzata (FEA)', 'Business Communication', 'Conservazione'];
const OLD_NAMES = /Document Composition \(contratti e atti\)|Firma FEQ \/ FEA|Notifiche e Business Communication|Conservazione a norma|Notifiche e BC/;

function openPage(file, role, query = '') {
  const dom = new JSDOM(src(file), { runScripts: 'outside-only', url: 'https://example.test/mockups/' + file + query });
  const w = dom.window;
  w.scrollTo = () => {};
  if (role) w.sessionStorage.setItem('dtp-demo-role', role);
  w.localStorage.setItem('dtp-demo-lr-tour', 'done');
  for (const s of w.document.querySelectorAll('script[src]')) w.eval(src(s.getAttribute('src')));
  if (w.DTPAuth) w.DTPAuth._navigate = () => {};
  for (const s of w.document.querySelectorAll('body > script:not([src])')) w.eval(s.textContent);
  const app = w.document.getElementById('app') || w.document.body;
  return { w, app, text: () => app.textContent.replace(/\s+/g, ' ') };
}

test('nessun riferimento ai nove servizi precedenti nelle pagine, nei moduli e nel PDF', () => {
  const OLD = /Nuovi Certificati FEA|Apposizioni FEA|Full Prospect|Identificazioni Proprietarie|Verifiche Contatti|Doc Composition Contratti|Fatture Elettroniche|Identità e verifica|funnel completato|\[['"](cert|app|fp|fun|pro|ver|con)['"]|byId\(['"](cert|app|fp|fun|pro|ver|con)['"]\)/;
  const files = readdirSync(mockups).filter(f => /\.(html|js)$/.test(f));
  assert.ok(files.includes('dtp-contract-pdf.js'));
  for (const f of files) assert.doesNotMatch(src(f), OLD, f);
});

test('gli stati rispetto alla stima restano dimostrabili: uno oltre la stima, uno critico, uno in attenzione, uno regolare', () => {
  const p = openPage('cliente-M1-panoramica.html', 'lr');
  const E = p.w.DTP.esempio;
  const states = E.capability().map(c => c.stato).sort();
  /* Invio SdI non è più una capability (issue #74); con la issue #75 il portale e la console passano al pagamento a consumo. */
  assert.deepEqual(JSON.parse(JSON.stringify(states)), ['crit', 'ok', 'out', 'warn']);
  assert.deepEqual(Object.keys(E.config).sort(), ['cons', 'doc', 'firma', 'not'], 'configurazione senza Invio SdI e senza pacchetti');
  const t = p.text();
  for (const name of FOUR) assert.ok(t.includes(name), name);
  assert.match(t, /Firma elettronica avanzata \(FEA\).*Oltre la stima/);
  assert.match(t, /Document Composition.*Critico/);
  assert.match(t, /Business Communication.*Attenzione/);
  assert.match(t, /Capability in soglia ?3 di 4 ?1 oltre la stima · 1 critico · 1 in attenzione/);
  const o5 = openPage('postel-O5-scheda-cliente.html', 'com').text();
  for (const name of FOUR) assert.ok(o5.includes(name), 'O5: ' + name);
  assert.ok(!o5.includes('Invio SdI'), 'O5: Invio SdI non è nell’offerta del cliente di esempio');
});

test('catalogo di H e interessi di V-05: capability acquistabili e pacchetti preconfigurati, senza famiglie né assistenza', () => {
  const h = openPage('cliente-H-catalogo.html', 'lr');
  const D = h.w.DTP;
  const hNames = [...h.app.querySelectorAll('#catalogo h3[data-capability]')].map(x => x.textContent.trim());
  assert.deepEqual(hNames, JSON.parse(JSON.stringify(D.services.map(s => s.name))), 'catalogo di H: le capability acquistabili');
  for (const name of FOUR) assert.ok(hNames.includes(name), name);
  assert.ok(!hNames.includes('Invio SdI'), 'Invio SdI non è più una capability');
  assert.doesNotMatch(h.text(), /Famiglia di servizi|Contratti e documenti/);
  const v5 = openPage('vetrina-V05-consulente.html');
  assert.deepEqual([...v5.w.document.querySelectorAll('input[name="fun"]')].map(i => i.value), ['onboarding', 'firma', 'comunicazioni', 'fatturazione', 'gruppo', 'wallet']);
  assert.deepEqual([...v5.w.document.querySelectorAll('input[name="svc"]')].map(i => i.value), ['ident', 'doc', 'firma', 'sigmar', 'cons', 'not', 'wallet']);
  assert.deepEqual([...v5.w.document.querySelectorAll('#svc h3')].map(h => h.textContent), ['Pacchetti preconfigurati', 'Capability']);
  const v5pre = openPage('vetrina-V05-consulente.html', null, '?servizio=not');
  assert.equal(v5pre.w.document.querySelector('input[name="svc"][value="not"]').checked, true);
  for (const q of ['?pacchetto=firma', '?funnel=firma']) {
    const v5f = openPage('vetrina-V05-consulente.html', null, q);
    assert.equal(v5f.w.document.querySelector('input[name="fun"][value="firma"]').checked, true, q);
    assert.equal(v5f.w.document.getElementById('side-buy').getAttribute('href'), 'vetrina-V02-contratto.html?pacchetto=firma', q);
  }
  assert.equal(openPage('vetrina-V05-consulente.html', null, '?servizio=pix').w.document.querySelector('input[name="svc"][value="pix"]'), null, 'l’assistenza non è un servizio venduto');
});

test('portale cliente e console: nuovi nomi delle capability, nessun vecchio nome, nessuna fat.svg', () => {
  /* dtp-modifiche.js contiene i vecchi nomi solo nella tabella di conversione dei dati salvati (vedi il test sotto). */
  const files = readdirSync(mockups).filter(f => /^(cliente|postel|tecnico)-.*\.html$/.test(f)).concat(['dtp-catalogo.js', 'dtp-contract-pdf.js']);
  for (const f of files) assert.doesNotMatch(src(f), OLD_NAMES, f);
  assert.ok(!readdirSync(new URL('img/servizi/', mockups)).includes('fat.svg'));
  /* «Fatturazione elettronica» resta solo come nome del funnel, non come capability. */
  for (const f of files.filter(x => x !== 'dtp-catalogo.js')) assert.doesNotMatch(src(f), /Fatturazione elettronica/, f);
  const o4 = openPage('postel-O4-marginalita.html', 'cdg').text();
  for (const name of ['Identificazione digitale', 'Sigillo e marca temporale', 'Conservazione', 'Firma elettronica avanzata (FEA)']) assert.ok(o4.includes(name), 'O4: ' + name);
});

test('modifiche già salvate con «fat» e con i vecchi nomi si leggono come «sdi» e con i nomi delle capability', () => {
  const dom = new JSDOM('<!doctype html><body></body>', { runScripts: 'outside-only', url: 'https://example.test/mockups/cliente-M5-contratto.html' });
  const w = dom.window;
  w.localStorage.setItem('dtp-demo-modifiche', JSON.stringify([{ id: 'RM-099', kind: 'modifica', state: 'done', role: 'lr', what: 'Upgrade Fatturazione elettronica: +2.000 unità', detail: 'Firma FEQ / FEA invariata', data: { config: { fat: 6000, doc: 10000 }, add: { fat: 2000 } } }]));
  w.eval(src('dtp-modifiche.js'));
  const r = w.DTPModifiche.list().find(x => x.id === 'RM-099');
  assert.deepEqual({ ...r.data.config }, { doc: 10000, sdi: 6000 });
  assert.deepEqual({ ...r.data.add }, { sdi: 2000 });
  assert.equal(r.what, 'Upgrade Invio SdI: +2.000 unità');
  assert.equal(r.detail, 'Firma elettronica avanzata (FEA) invariata');
  w.close();
});
