import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const mockups = new URL('../public/mockups/', import.meta.url);
const src = f => readFileSync(new URL(f, mockups), 'utf8');
const FIVE = ['Document Composition (contratti e atti)', 'Firma FEQ / FEA', 'Fatturazione elettronica', 'Notifiche e Business Communication', 'Conservazione a norma'];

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

test('gli stati di consumo restano dimostrabili: uno esaurito, uno critico, uno in attenzione, gli altri regolari', () => {
  const p = openPage('cliente-M1-panoramica.html', 'lr');
  const E = p.w.DTP.esempio;
  const states = Object.values(E.consumi).map(c => c[2]).sort();
  assert.deepEqual(JSON.parse(JSON.stringify(states)), ['crit', 'ok', 'ok', 'out', 'warn']);
  assert.deepEqual(Object.keys(E.config).sort(), ['cons', 'doc', 'fat', 'firma', 'not']);
  const t = p.text();
  for (const name of FIVE) assert.ok(t.includes(name), name);
  assert.match(t, /Firma FEQ \/ FEA.*Esaurito/);
  assert.match(t, /Document Composition \(contratti e atti\).*Critico/);
  assert.match(t, /Notifiche e Business Communication.*Attenzione/);
  assert.match(t, /Servizi in soglia ?3 di 5 ?1 esaurito · 1 critico · 1 in attenzione/);
  const o5 = openPage('postel-O5-scheda-cliente.html', 'com').text();
  for (const name of FIVE) assert.ok(o5.includes(name), 'O5: ' + name);
});

test('catalogo di H, configurazione di V-02 e interessi di V-05 mostrano solo i cinque servizi', () => {
  const h = openPage('cliente-H-catalogo.html', 'lr');
  const hNames = [...h.app.querySelectorAll('#catalogo h3')].map(x => x.textContent.trim());
  assert.deepEqual(hNames.slice().sort(), FIVE.slice().sort(), 'catalogo di H');
  const v5 = openPage('vetrina-V05-consulente.html');
  assert.deepEqual([...v5.w.document.querySelectorAll('input[name="svc"]')].map(i => i.value), ['doc', 'cons', 'firma', 'fat', 'not'], 'servizi di interesse per famiglia');
  const v5pre = openPage('vetrina-V05-consulente.html', null, '?servizio=not');
  assert.equal(v5pre.w.document.querySelector('input[name="svc"][value="not"]').checked, true);
  assert.equal(openPage('vetrina-V05-consulente.html', null, '?servizio=pix').w.document.querySelector('input[name="svc"][value="pix"]'), null, 'l’assistenza non è un servizio venduto');
});
