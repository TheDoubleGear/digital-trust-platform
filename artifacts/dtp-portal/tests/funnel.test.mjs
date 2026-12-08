import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { JSDOM } from 'jsdom';
import { jsPDF } from 'jspdf';

/* Funnel e capability (issue #68): catalogo dei funnel e prezzi scontati, carrello di V-02 con gruppi funnel,
   rimozione con conferma, riconoscimento automatico, suggerimento, codici di configurazione con funnel e «fat»,
   sconto funnel prima del codice sconto, prima fattura e PDF del contratto. */
const mockups = new URL('../public/mockups/', import.meta.url);
const output = new URL('../../../generated-artifacts/contract-tests/', import.meta.url);
mkdirSync(output, { recursive: true });
const src = f => readFileSync(new URL(f, mockups), 'utf8');
const ACCOUNT = { origine: 'accesso', email: 'mario.rossi@example.com', nome: 'Mario', cognome: 'Rossi', cf: 'RSSMRA80A01H501U', tel: '+39 347 812 4590', azienda: { ragione: 'Azienda Demo S.r.l.', piva: '12345678901' } };
const DATA = { ragione: 'Azienda Demo S.r.l.', piva: '12345678901', sdi: 'ABC1234', sede: 'Via Roma 1, 00100 Roma', pec: 'demo@pec.example.it', nome: 'Mario', cognome: 'Rossi', cf: 'RSSMRA80A01H501U', tel: '+393331234567', email: 'demo@example.it' };

function v02(opts = {}) {
  const dom = new JSDOM(src('vetrina-V02-contratto.html'), { runScripts: 'outside-only', url: 'https://example.test/mockups/vetrina-V02-contratto.html' + (opts.query || '') });
  const w = dom.window;
  if (opts.storage) for (const [k, v] of Object.entries(opts.storage)) w.localStorage.setItem(k, v);
  if (!opts.role) w.sessionStorage.setItem('dtp-demo-account', JSON.stringify(ACCOUNT));
  if (opts.role) w.DTPAuth = { getRole: () => opts.role };
  w.scrollTo = () => {};
  w.jspdf = { jsPDF };
  const downloads = [];
  w.URL.createObjectURL = blob => { downloads.push({ blob }); return 'blob:demo'; };
  w.URL.revokeObjectURL = () => {};
  w.HTMLAnchorElement.prototype.click = function () {};
  for (const f of ['dtp-catalogo.js', 'dtp-contract-pdf.js', 'vetrina-V02.js']) w.eval(src(f));
  const $ = s => w.document.querySelector(s);
  const D = w.DTP;
  const inc = id => $(`[data-act="inc"][data-i="${D.services.findIndex(s => s.id === id)}"]`).click();
  /* Testo del riepilogo con uno spazio tra gli elementi. */
  const side = () => { const out = [], it = w.document.createTreeWalker($('#side-body'), 4); while (it.nextNode()) { const v = it.currentNode.data.trim(); if (v) out.push(v); } return out.join(' ').replace(/\s+/g, ' '); };
  const draft = () => JSON.parse(w.sessionStorage.getItem('dtp-demo-v02-bozza'));
  return { w, $, D, dom, inc, side, draft, downloads, close: () => w.close() };
}
/* Caso del riferimento grafico (stato A): funnel Firma senza Sigillo, più Identificazione digitale,
   Business Communication ed Evidenze di recapito come capability singole. */
function statoA(t) {
  t.$('[data-gopt="sigillo"][data-f="firma"]').click();
  for (const id of ['ident', 'not', 'evid']) t.inc(id);
}

test('catalogo: funnel con capability incluse e opzionali, prezzi scontati del 10% (valore d’esempio)', () => {
  const t = v02();
  try {
    const D = t.D;
    assert.equal(D.scontoFunnel, 10);
    assert.deepEqual(JSON.parse(JSON.stringify(D.funnels.map(f => [f.id, f.soon]))), [['onboarding', false], ['firma', false], ['comunicazioni', false], ['fatturazione', false], ['gruppo', true], ['wallet', true]]);
    const exp = { onboarding: [850, 85, 765], firma: [930, 93, 837], comunicazioni: [900, 90, 810], fatturazione: [1150, 115, 1035] };
    for (const [id, [l, s, n]] of Object.entries(exp)) {
      const p = D.funnelPrice(id);
      assert.deepEqual([p.listino, p.sconto, p.netto], [l, s, n], id);
    }
    assert.equal(D.funnelPrice('gruppo'), null, 'Prossimamente: prezzo [DA DEFINIRE]');
    assert.equal(D.funnelPrice('wallet'), null);
    for (const id of ['gruppo', 'rp', 'issuer', 'eudi']) {
      const c = D.byId(id);
      assert.ok(c.soon && c.unit === null && c.measure === '[DA DEFINIRE]', id);
      assert.ok(!D.services.includes(c), id + ' non si acquista');
    }
    for (const s of D.services) assert.match(D.unit2(s.unit), /^\d+,\d\d$/, 'prezzi unitari a due decimali');
    /* evid, acq, valid e notif: per ora acquistabili anche da sole, si possono togliere dalla vendita singola senza toccare i funnel. */
    for (const id of ['evid', 'acq', 'valid', 'notif']) assert.equal(D.byId(id).single, true, id);
    assert.equal(D.byId('fat'), null);
    assert.deepEqual({ ...D.normalizeQty({ fat: 4000, doc: 1000, xyz: 3 }) }, { sdi: 4000, doc: 1000 }, '«fat» si legge come «sdi»');
  } finally { t.close(); }
});

test('prezzo del carrello: sconto funnel solo sulla componente variabile, poi il codice sconto; fee e canone senza sconto funnel', () => {
  const t = v02();
  try {
    const D = t.D;
    const cart = { funnels: [{ id: 'firma', qty: { ident: 500, doc: 1000, firma: 1000, cons: 5000, marca: 1000 } }], qty: { ident: 500, not: 5000, evid: 5000 } };
    const p = D.priceCart(cart);
    assert.equal(p.variabileListino, 1480);
    assert.deepEqual(JSON.parse(JSON.stringify(p.scontiFunnel)), [{ id: 'firma', name: 'Firma e contrattualizzazione', sconto: 88, auto: false }]);
    assert.equal(p.variabile, 1392);
    assert.equal(p.fee, D.feeAttivazione);
    assert.equal(p.canone, D.canonePeriodico);
    assert.equal(p.totale, 3392, 'caso del riferimento grafico');
    const x = D.applySconto(p, 5);
    assert.equal(x.variabile.listino, 1392, 'il codice sconto parte dall’importo già ridotto dallo sconto funnel');
    assert.equal(x.variabile.sconto, Math.round(1392 * 5) / 100);
    assert.equal(x.totale.netto, Math.round((3392 - 3392 * 0.05) * 100) / 100);
  } finally { t.close(); }
});

test('V-02 da V-04 (?funnel=firma): gruppo funnel nel carrello come nello stato A del riferimento grafico, totale 3.392,00 €', () => {
  const t = v02({ query: '?funnel=firma' });
  try {
    const g = t.$('[data-fgroup="firma"]');
    assert.ok(g, 'gruppo funnel');
    assert.match(g.querySelector('.fgroup-h').textContent, /Firma e contrattualizzazioneFunnel · 6 capability−10%/);
    assert.equal(g.querySelectorAll('.citems li').length, 6, 'capability incluse e opzionali alla quantità minima');
    assert.equal(g.querySelectorAll('[data-gopt]').length, 2, '«×» solo sulle opzionali');
    assert.equal(g.querySelectorAll('.tag-opt').length, 2);
    statoA(t);
    const s = t.side();
    assert.match(s, /Funnel · 5 capability/);
    assert.match(s, /\+ Aggiungi Sigillo elettronico \(opzionale\)/);
    assert.match(s, /Rimuovi il funnel/);
    assert.match(s, /Capability singole Identificazione digitale 500 unità × 0,50 € 250,00 €.*Business Communication 5.000 unità × 0,05 € 250,00 €.*Evidenze di recapito 5.000 unità × 0,02 € 100,00 €/);
    assert.match(s, /Componente variabile 1.480,00 € Sconto funnel 10% · Firma e contrattualizzazione −88,00 € Fee di attivazione 1.000,00 € Canone mensile del tenant 1.000,00 €/);
    assert.match(s, /Sconto funnel: valore d’esempio\./);
    assert.equal(t.$('[data-testid="totale-ordine"]').textContent, '3.392,00 €');
    assert.equal(t.$('#confirm').textContent, 'Acquista · 3.392,00 €');
    /* Suggerimento: alle capability singole manca Document Composition per Comunicazioni certificate. */
    const sg = t.$('[data-testid="suggerimento-funnel"]');
    assert.match(sg.textContent, /Ti manca una capability per lo sconto funnel/);
    assert.match(sg.textContent, /Aggiungi Document Composition: con Identificazione digitale, Business Communication ed Evidenze di recapito completi il funnel Comunicazioni certificate/);
    assert.equal(t.w.document.querySelectorAll('[data-testid="suggerimento-funnel"]').length, 1, 'al più un avviso');
    /* Le quantità del funnel si aumentano, non scendono sotto la minima. */
    t.$('[data-gact="inc"][data-f="firma"][data-c="firma"]').click();
    assert.match(t.side(), /Firma elettronica avanzata \(FEA\) 2.000 unità × 0,30 € 600,00 €/);
    t.$('[data-gact="dec"][data-f="firma"][data-c="firma"]').click();
    assert.match(t.side(), /Firma elettronica avanzata \(FEA\) 1.000 unità/);
    /* Lo stesso funnel non si aggiunge due volte. */
    assert.ok(t.$('[aria-label="Firma e contrattualizzazione è già nel carrello"]').disabled);
    assert.equal(t.$('[data-fadd="firma"]'), null);
    assert.equal(t.$('[data-fadd="wallet"]'), null, 'i funnel Prossimamente non si aggiungono');
  } finally { t.close(); }
});

test('V-02: «Aggiungi» del suggerimento compone il funnel e lo sconto si applica in automatico sulle capability singole', () => {
  const t = v02({ query: '?funnel=firma' });
  try {
    statoA(t);
    t.$('[data-sugg="doc"]').click();
    assert.equal(t.$('[data-testid="suggerimento-funnel"]'), null);
    const rows = [...t.w.document.querySelectorAll('[data-testid="capability-singole"] li')].map(li => li.textContent);
    assert.equal(rows.filter(r => /Compone il funnel Comunicazioni certificate/.test(r)).length, 4);
    assert.deepEqual([...t.w.document.querySelectorAll('[data-testid="riga-sconto-funnel"]')].map(li => li.textContent), ['Sconto funnel 10% · Firma e contrattualizzazione−88,00 €', 'Sconto funnel 10% · Comunicazioni certificate−80,00 €']);
  } finally { t.close(); }
  /* Ogni riga conta per un solo funnel; a parità di righe vale lo sconto più alto. */
  const u = v02();
  try {
    for (const id of ['ident', 'doc', 'not', 'evid', 'cons']) u.inc(id);
    const r = [...u.w.document.querySelectorAll('[data-testid="riga-sconto-funnel"]')].map(li => li.textContent);
    assert.deepEqual(r, ['Sconto funnel 10% · Comunicazioni certificate−90,00 €'], 'Comunicazioni (90 €) e non Onboarding (55 €)');
    assert.equal(u.$('[data-testid="totale-ordine"]').textContent, '2.810,00 €');
  } finally { u.close(); }
});

test('V-02: togliere una capability inclusa chiede conferma, «Annulla» non cambia nulla, la conferma scioglie il gruppo', () => {
  const t = v02({ query: '?funnel=firma' });
  try {
    statoA(t);
    t.$('[data-gact="dec"][data-f="firma"][data-c="doc"]').click();
    const c = t.$('[data-testid="conferma-rimozione"]');
    assert.match(c.textContent, /Togliere Document Composition\?/);
    assert.match(c.textContent, /Document Composition è inclusa nel funnel Firma e contrattualizzazione\. Se la togli, il funnel non è più completo: le altre capability restano nel carrello come capability singole e lo sconto funnel non si applica\./);
    assert.ok(t.$('#rm-yes') && t.$('#rm-yes').textContent === 'Togli e rinuncia allo sconto');
    t.$('#rm-no').click();
    assert.equal(t.$('[data-testid="conferma-rimozione"]'), null);
    assert.ok(t.$('[data-fgroup="firma"]'), '«Annulla» lascia il funnel');
    t.$('[data-gact="dec"][data-f="firma"][data-c="doc"]').click();
    t.$('#rm-yes').click();
    assert.equal(t.$('[data-fgroup]'), null, 'il gruppo si scioglie');
    assert.doesNotMatch(t.side(), /Sconto funnel 10% · Firma e contrattualizzazione/, 'lo sconto del funnel non si applica più');
    assert.deepEqual({ ...t.draft().qty }, { ident: 1000, firma: 1000, cons: 5000, marca: 1000, not: 5000, evid: 5000 }, 'le capability rimaste diventano capability singole');
    assert.equal(t.draft().funnels.length, 0);
  } finally { t.close(); }
});

test('V-02: «Rimuovi il funnel», opzionali tolte e riaggiunte; «Seleziona tutto» non aggiunge funnel', () => {
  const t = v02({ query: '?funnel=fatturazione' });
  try {
    assert.match(t.side(), /Fatturazione elettronica Funnel · 7 capability/);
    t.$('[data-gopt="cons"][data-f="fatturazione"]').click();
    t.$('[data-gadd="cons"][data-f="fatturazione"]').click();
    assert.match(t.side(), /Funnel · 7 capability/);
    t.$('[data-gact="dec"][data-f="fatturazione"][data-c="firma"]').click();
    assert.equal(t.$('[data-testid="conferma-rimozione"]'), null, 'un’opzionale si toglie senza conferma');
    assert.match(t.side(), /Funnel · 6 capability/);
    t.$('[data-frm="fatturazione"]').click();
    assert.equal(t.$('[data-fgroup]'), null);
    assert.match(t.side(), /Il carrello è vuoto/);
    t.$('#select-all').click();
    assert.equal(t.$('[data-fgroup]'), null, '«Seleziona tutto» non aggiunge funnel');
    assert.equal(t.draft().funnels.length, 0);
    assert.equal(Object.keys(t.draft().qty).length, 12);
  } finally { t.close(); }
});

test('codice di configurazione: contiene funnel con le opzionali scelte, capability singole e quantità; un codice con «fat» si apre come «sdi»', () => {
  const t = v02({ query: '?funnel=firma' });
  let storage, code;
  try {
    statoA(t);
    t.$('#gen-code').click();
    code = t.$('#code-value').textContent;
    const saved = JSON.parse(t.w.localStorage.getItem('dtp-demo-config-codes'))[code];
    assert.deepEqual(Object.keys(saved).sort(), ['at', 'funnels', 'qty'], 'nessuno sconto nel codice');
    assert.deepEqual(saved.funnels, [{ id: 'firma', qty: { ident: 500, doc: 1000, firma: 1000, cons: 5000, marca: 1000 } }]);
    assert.deepEqual(saved.qty, { ident: 500, not: 5000, evid: 5000 });
    storage = { 'dtp-demo-config-codes': t.w.localStorage.getItem('dtp-demo-config-codes') };
  } finally { t.close(); }
  const r = v02({ storage });
  try {
    r.$('#code-in').value = code;
    r.$('#code-apply').click();
    assert.ok(r.$('[data-fgroup="firma"]'));
    assert.equal(r.$('[data-testid="totale-ordine"]').textContent, '3.392,00 €');
  } finally { r.close(); }
  const old = { 'DTP-FATT-0001': { qty: { fat: 4000, doc: 1000 }, at: '2026-10-01T10:00:00Z' } };
  const f = v02({ storage: { 'dtp-demo-config-codes': JSON.stringify(old) } });
  try {
    f.$('#code-in').value = 'DTP-FATT-0001';
    f.$('#code-apply').click();
    assert.deepEqual({ ...f.draft().qty }, { sdi: 4000, doc: 1000 });
    assert.match(f.side(), /Invio SdI 4.000 unità × 0,10 € 400,00 €/);
  } finally { f.close(); }
});

test('codice sconto del commerciale: si applica dopo lo sconto funnel e decade se si aggiunge o si toglie un funnel', () => {
  const sales = v02({ role: 'com', query: '?funnel=firma' });
  let storage, code, coupon;
  try {
    assert.match(sales.side(), /Sconto funnel 10% · Firma e contrattualizzazione/);
    sales.$('#sconto').value = '5';
    sales.$('#sconto').dispatchEvent(new sales.w.Event('input', { bubbles: true }));
    assert.match(sales.side(), /Componente variabile dopo lo sconto funnel/);
    sales.$('#gen-code').click();
    code = sales.$('#code-value').textContent; coupon = sales.$('#coupon-value').textContent;
    const sc = JSON.parse(sales.w.localStorage.getItem('dtp-demo-discount-codes'))[coupon];
    assert.equal(sc.funnels[0].id, 'firma', 'il codice sconto registra anche i funnel della configurazione');
    storage = { 'dtp-demo-config-codes': sales.w.localStorage.getItem('dtp-demo-config-codes'), 'dtp-demo-discount-codes': sales.w.localStorage.getItem('dtp-demo-discount-codes') };
  } finally { sales.close(); }
  const t = v02({ storage });
  try {
    t.$('#code-in').value = code; t.$('#code-apply').click();
    t.$('#coupon-in').value = coupon; t.$('#coupon-apply').click();
    assert.ok(t.$('.coupon-ok'));
    const rows = [...t.$('#side .kv').querySelectorAll('li')].map(li => li.firstChild.textContent);
    assert.deepEqual(rows, ['Componente variabile', 'Sconto funnel 10% · Firma e contrattualizzazione', 'Sconto 5%', 'Fee di attivazione', 'Canone mensile del tenant'], 'ordine del riepilogo');
    const p = t.D.priceCart({ funnels: t.draft().funnels, qty: {} });
    assert.equal(t.$('[data-testid="totale-ordine"]').textContent, t.D.eur(t.D.applySconto(p, 5).totale.netto));
    t.$('[data-fadd="onboarding"]').click();
    assert.equal(t.$('.coupon-ok'), null, 'aggiungere un funnel fa decadere lo sconto');
    assert.match(t.$('#cat').textContent, /lo sconto del 5% vale solo per quella configurazione/);
  } finally { t.close(); }
  const u = v02({ storage });
  try {
    u.$('#code-in').value = code; u.$('#code-apply').click();
    u.$('#coupon-in').value = coupon; u.$('#coupon-apply').click();
    u.$('[data-frm="firma"]').click();
    assert.equal(u.$('.coupon-ok'), null, 'togliere un funnel fa decadere lo sconto');
  } finally { u.close(); }
});

test('prima fattura e PDF del contratto: funnel con le capability, capability singole, riga dello sconto funnel', async () => {
  const t = v02({ query: '?funnel=firma' });
  try {
    statoA(t);
    t.$('#confirm').click();
    t.$('#acc-continue').click();
    for (const [k, v] of Object.entries(DATA)) t.$('#' + k).value = v;
    t.$('#registro-si').click();
    t.$('#f1').dispatchEvent(new t.w.Event('submit', { bubbles: true, cancelable: true }));
    assert.match(t.$('#contract').textContent, /8 capability configurate \(1 funnel\).*con sconto funnel 10% \(valore d’esempio\)/);
    t.$('#dl').click();
    const bytes = Buffer.from(await t.downloads[0].blob.arrayBuffer());
    const file = new URL('funnel-contract.pdf', output);
    writeFileSync(file, bytes);
    const text = execFileSync('pdftotext', ['-layout', file.pathname, '-'], { encoding: 'utf8' }).replace(/\s+/g, ' ');
    assert.match(text, /3\. Funnel, capability configurate e quantità \(Allegato A\)/);
    assert.match(text, /Funnel Firma e contrattualizzazione · 5 capability · sconto funnel 10% \(valore d’esempio\)/);
    assert.match(text, /Marca temporale \(opzionale\)/);
    assert.match(text, /Capability singole/);
    assert.match(text, /Business Communication/);
    assert.match(text, /Componente variabile \(quantità × prezzo unitario\): 1\.480,00 €/);
    assert.match(text, /Sconto funnel 10% · Firma e contrattualizzazione \(valore d’esempio\): -88,00 €/);
    assert.match(text, /Totale, IVA esclusa: 3\.392,00 €/);
    assert.doesNotMatch(text, /Sigillo elettronico/, 'solo gli elementi configurati');
    t.$('#file').dispatchEvent(new t.w.Event('change'));
    Object.defineProperty(t.$('#file'), 'files', { value: [new t.w.File(['%PDF-demo'], 'firmato.pdf', { type: 'application/pdf' })], configurable: true });
    t.$('#file').dispatchEvent(new t.w.Event('change'));
    for (const i of [0, 1, 2]) t.$(`[data-ack="${i}"]`).click();
    t.$('#submit').click();
    t.$('#to-pay').click();
    const recap = t.$('[data-testid="recap-fattura"]').textContent;
    assert.match(recap, /Funnel Firma e contrattualizzazione: Identificazione digitale, Document Composition, Firma elettronica avanzata \(FEA\), Conservazione, Marca temporale/);
    assert.match(recap, /Capability singole: Identificazione digitale, Business Communication, Evidenze di recapito/);
    assert.match(recap, /Componente variabile \(8 capability\)1\.480,00 €/);
    assert.match(recap, /Sconto funnel 10% · Firma e contrattualizzazione−88,00 €/);
    assert.match(recap, /sconto funnel: valore d’esempio/);
    assert.equal(t.draft().invoice.imponibile, 3392);
  } finally { t.close(); }
});
