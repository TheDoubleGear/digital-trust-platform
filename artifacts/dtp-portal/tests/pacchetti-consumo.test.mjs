import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { JSDOM } from 'jsdom';
import { jsPDF } from 'jspdf';

/* Pagamento a consumo e pacchetti preconfigurati (issue #74): catalogo, contributi a fee e canone con la radice quadrata,
   prezzo a consumo per scaglioni, riconoscimento dei pacchetti, configurazione di V-02 (pulsanti dei pacchetti, elenco
   unico di capability, finestra «i»), codici di configurazione vecchi, codice sconto, prima fattura e PDF del contratto. */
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
  if (opts.session) for (const [k, v] of Object.entries(opts.session)) w.sessionStorage.setItem(k, v);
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
  const check = (id, on) => { const cb = $(`[data-sel="${id}"]`); cb.checked = on; cb.dispatchEvent(new w.Event('change', { bubbles: true })); };
  const inc = id => $(`[data-inc="${id}"]`).click();
  const qtyOf = id => $(`[data-cap="${id}"] output`).textContent;
  const total = () => $('#side [data-testid="totale-ordine"]').textContent;
  const draft = () => JSON.parse(w.sessionStorage.getItem('dtp-demo-v02-bozza'));
  return { w, $, D, dom, check, inc, qtyOf, total, draft, downloads, close: () => w.close() };
}
const eur = n => n.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' }) + '\u00A0€';

test('catalogo: sei capability acquistabili più la Capability Wallet, quattro pacchetti acquistabili e due Prossimamente', () => {
  const t = v02();
  try {
    const D = t.D;
    assert.deepEqual(JSON.parse(JSON.stringify(D.capabilities.map(c => [c.id, c.measure, c.step, c.fee, c.canone, c.soon]))), [
      ['ident', 'identificazione', 500, 300, 150, false],
      ['doc', 'documento generato', 1000, 200, 100, false],
      ['firma', 'firma apposta', 1000, 300, 150, false],
      ['sigmar', 'documento sigillato e marcato', 1000, 100, 50, false],
      ['cons', 'documento conservato', 5000, 200, 100, false],
      ['not', 'comunicazione inviata', 5000, 250, 120, false],
      ['wallet', '[DA DEFINIRE]', null, null, null, true],
    ]);
    assert.deepEqual(JSON.parse(JSON.stringify(D.byId('cons').tiers)), [{ from: 1, to: 50000, price: 0.03 }, { from: 50001, to: 500000, price: 0.02 }, { from: 500001, to: null, price: 0.01 }]);
    assert.equal(D.byId('not').desc, 'Comunicazioni certificate e multicanale (SERCQ e multidelivery), con evidenze di recapito.');
    assert.match(D.byId('wallet').desc, /RP-as-a-Service, Issuer-as-a-Service, EUDI Business Wallet/);
    assert.equal(D.buyable(D.byId('wallet')), false, 'la Capability Wallet non si acquista');
    assert.deepEqual(JSON.parse(JSON.stringify(D.pacchetti.map(p => [p.id, p.caps, p.soon]))), [
      ['onboarding', ['ident', 'doc', 'firma', 'cons'], false],
      ['firma', ['ident', 'doc', 'firma', 'sigmar', 'cons'], false],
      ['comunicazioni', ['ident', 'doc', 'not', 'cons'], false],
      ['fatturazione', ['ident', 'cons'], false],
      ['gruppo', ['ident', 'doc', 'firma'], true],
      ['wallet', ['wallet'], true],
    ]);
    assert.equal(D.scontoPacchetto, 10);
    for (const s of D.services) for (const tr of s.tiers) assert.match(D.unit2(tr.price), /^\d+,\d\d$/, 'prezzi per unità a due decimali');
    /* Valori attesi delle card (fee e canone alle quantità minime, con lo sconto pacchetto). */
    const exp = { firma: [1100, 990, 550, 495], onboarding: [1000, 900, 500, 450], comunicazioni: [950, 855, 470, 423], fatturazione: [500, 450, 250, 225] };
    for (const [id, v] of Object.entries(exp)) {
      const p = D.pacchettoPrice(id);
      assert.deepEqual([p.feeListino, p.fee, p.canoneListino, p.canone], v, id);
    }
    assert.equal(D.pacchettoPrice('gruppo'), null);
    assert.equal(D.pacchettoPrice('wallet'), null);
  } finally { t.close(); }
});

test('contributi a fee e canone con la radice quadrata: a 4 volte la quantità minima raddoppiano, a 9 volte triplicano', () => {
  const t = v02();
  try {
    const D = t.D;
    assert.deepEqual({ ...D.contrib('sigmar', 1000) }, { fee: 100, canone: 50 });
    assert.deepEqual({ ...D.contrib('sigmar', 4000) }, { fee: 200, canone: 100 });
    assert.deepEqual({ ...D.contrib('sigmar', 9000) }, { fee: 300, canone: 150 });
    assert.deepEqual({ ...D.contrib('ident', 2000) }, { fee: 600, canone: 300 });
    /* Arrotondamento al centesimo: 1.500 identificazioni = √3 volte la minima. */
    assert.deepEqual({ ...D.contrib('ident', 1500) }, { fee: 519.62, canone: 259.81 });
    assert.equal(D.contrib('wallet', 10), null);
    assert.equal(D.contrib('sdi', 2000), null);
  } finally { t.close(); }
});

test('importo a consumo per scaglioni: ogni unità al prezzo dello scaglione in cui ricade', () => {
  const t = v02();
  try {
    const D = t.D;
    assert.equal(D.consumo('firma', 21120), 5780, '10.000 × 0,30 € + 11.120 × 0,25 €');
    assert.equal(D.consumo('firma', 10000), 3000);
    assert.equal(D.consumo('firma', 10001), 3000.25);
    assert.equal(D.consumo('firma', 150000), 10000 * 0.30 + 90000 * 0.25 + 50000 * 0.20);
    assert.equal(D.consumo('cons', 600000), 50000 * 0.03 + 450000 * 0.02 + 100000 * 0.01);
    assert.equal(D.consumo('not', 0), 0);
    assert.equal(D.consumo('wallet', 100), 0);
  } finally { t.close(); }
});

test('pacchetti attivi riconosciuti: un pacchetto contenuto in un altro attivo non è attivo, più pacchetti possono esserlo insieme', () => {
  const t = v02();
  try {
    const D = t.D, ids = q => JSON.parse(JSON.stringify(D.recognize(q).map(p => p.id)));
    const firma = { ident: 500, doc: 1000, firma: 1000, sigmar: 1000, cons: 5000 };
    assert.deepEqual(ids(firma), ['firma'], 'Firma e contrattualizzazione (5) prevale su Onboarding digitale (4) e Fatturazione elettronica (2)');
    assert.deepEqual(ids({ ident: 500, doc: 1000, firma: 1000, cons: 5000 }), ['onboarding']);
    assert.deepEqual(ids({ ident: 500, cons: 5000 }), ['fatturazione']);
    /* Issue #75: Onboarding e Comunicazioni non si contengono a vicenda, quindi sono attivi entrambi; lo sconto vale una volta per capability. */
    assert.deepEqual(ids({ ident: 500, doc: 1000, firma: 1000, not: 5000, cons: 5000 }), ['onboarding', 'comunicazioni']);
    assert.deepEqual(ids({ ident: 500, doc: 1000, firma: 1000, not: 50000, cons: 5000 }), ['onboarding', 'comunicazioni']);
    /* Un pacchetto scelto dall'utente resta attivo anche se contenuto in un altro attivo. */
    assert.deepEqual(JSON.parse(JSON.stringify(D.recognize({ ident: 500, doc: 1000, firma: 1000, cons: 5000 }, ['onboarding', 'fatturazione']).map(p => p.id))), ['onboarding', 'fatturazione']);
    const both = D.quote({ ident: 500, doc: 1000, firma: 1000, cons: 5000 }, ['onboarding', 'fatturazione']);
    assert.deepEqual([both.fee, both.canone, both.primo], [900, 450, 1350], 'sconto pacchetto una sola volta per capability');
    assert.deepEqual(ids({ ident: 500, doc: 1000 }), []);
    const q = D.quote({ ...firma, not: 5000 });
    assert.deepEqual(JSON.parse(JSON.stringify(q.lines.map(l => [l.id, l.pacchetto]))), [['ident', 'firma'], ['doc', 'firma'], ['firma', 'firma'], ['sigmar', 'firma'], ['cons', 'firma'], ['not', 'comunicazioni']]);
  } finally { t.close(); }
});

test('V-02: pacchetti come pulsanti, elenco unico di capability con spunta, «i» e quantità stimata', () => {
  const t = v02();
  try {
    const { $, w } = t;
    const btns = [...w.document.querySelectorAll('#cat .pk')];
    assert.deepEqual(btns.map(b => b.textContent), ['Onboarding digitale −10%', 'Firma e contrattualizzazione −10%', 'Comunicazioni certificate −10%', 'Fatturazione elettronica −10%', 'Attivazione servizi di Gruppo Prossimamente', 'Identità e credenziali tramite Wallet Prossimamente']);
    assert.deepEqual(btns.map(b => b.disabled), [false, false, false, false, true, true], 'i pacchetti Prossimamente sono disattivati');
    assert.ok(btns.slice(0, 4).every(b => b.getAttribute('aria-pressed') === 'false'));
    const rows = [...w.document.querySelectorAll('#cat .crow')];
    assert.deepEqual(rows.map(r => r.dataset.cap), ['ident', 'doc', 'firma', 'sigmar', 'cons', 'not', 'wallet']);
    for (const r of rows.slice(0, 6)) {
      assert.equal(r.querySelector('[data-sel]').checked, false);
      assert.ok(r.querySelector('.ibtn'), 'pulsante «i»');
      assert.ok([...r.querySelectorAll('.stp button')].every(b => b.disabled), 'quantità attiva solo con la spunta');
      assert.equal(r.querySelector('.contr').textContent, '—');
    }
    const wal = rows[6];
    assert.equal(wal.querySelector('input').disabled, true, 'la Capability Wallet non è selezionabile');
    assert.match(wal.textContent, /Prossimamente/);
    assert.equal(wal.querySelector('.ibtn'), null);
    assert.equal(w.document.querySelectorAll('.fgroup, [data-testid="suggerimento-funnel"], [data-testid="conferma-rimozione"], #cat .scard').length, 0, 'niente gruppi funnel, suggerimenti, conferme o card grandi');
    t.check('not', true);
    assert.equal(t.qtyOf('not'), '5.000', 'la spunta propone la quantità minima');
    assert.equal($('[data-dec="not"]').disabled, true, 'mai sotto il minimo');
    t.inc('not'); t.inc('not');
    assert.equal(t.qtyOf('not'), '15.000', '«+» al passo della capability');
    $('[data-dec="not"]').click();
    assert.equal(t.qtyOf('not'), '10.000');
    assert.match($('[data-cap="not"] .contr').textContent, /169,71 € al mese.*fee 353,55 €/);
    t.check('not', false);
    assert.equal(t.qtyOf('not'), '—', 'togliere la spunta azzera la riga');
    assert.equal(t.draft().qty.not, undefined);
  } finally { t.close(); }
});

test('V-02: il pulsante del pacchetto non cambia le quantità già scelte, si attiva e premuto di nuovo toglie la selezione', () => {
  const t = v02();
  try {
    const { $ } = t;
    t.check('ident', true); t.inc('ident'); t.inc('ident');
    assert.equal(t.qtyOf('ident'), '1.500');
    t.inc('ident');
    assert.equal(t.qtyOf('ident'), '2.000');
    $('[data-pk="firma"]').click();
    assert.equal($('[data-pk="firma"]').getAttribute('aria-pressed'), 'true');
    assert.match($('[data-pk="firma"]').textContent, /^✓ Firma e contrattualizzazione/);
    assert.equal($('[data-pk="onboarding"]').getAttribute('aria-pressed'), 'false', 'Onboarding è contenuto in Firma e contrattualizzazione: non è attivo');
    assert.doesNotMatch($('[data-pk="onboarding"]').textContent, /✓/);
    assert.equal(t.qtyOf('ident'), '2.000', 'Identificazione digitale resta a 2.000');
    for (const [id, q] of [['doc', '1.000'], ['firma', '1.000'], ['sigmar', '1.000'], ['cons', '5.000']]) assert.equal(t.qtyOf(id), q, id);
    for (const id of ['ident', 'doc', 'firma', 'sigmar', 'cons']) assert.equal($(`[data-cap="${id}"] .inpk`).textContent, 'Nel pacchetto Firma e contrattualizzazione', id);
    assert.equal($('[data-cap="not"] .inpk'), null);
    /* Caso del riferimento grafico. */
    assert.match($('[data-cap="ident"] .contr').textContent, /300,00 € al mese.*fee 600,00 €/);
    const side = $('#side-body').textContent.replace(/[ \t\n\r]+/g, ' ');
    assert.match(side, /Identificazione digitale ?2\.000 identificazione/);
    assert.match(side, /Pacchetto Firma e contrattualizzazione attivo/);
    assert.match(side, /Fee di attivazione \(una tantum\) ?1\.400,00 € ?Sconto pacchetto 10% ?−140,00 € ?Fee di attivazione ?1\.260,00 €/);
    assert.match(side, /Canone mensile del tenant ?700,00 € ?Sconto pacchetto 10% ?−70,00 € ?Canone mensile ?630,00 €/);
    assert.match(side, /Utilizzo ?a consumo/);
    assert.match(side, /La quantità stimata non è un limite/);
    assert.match(side, /Primo pagamento: fee e primo canone, IVA esclusa ?1\.890,00 €/);
    assert.equal(t.total(), '1.890,00 €');
    /* Più Business Communication a 20.000. */
    t.check('not', true); t.inc('not'); t.inc('not'); t.inc('not');
    assert.equal(t.qtyOf('not'), '20.000');
    /* Si attiva anche Comunicazioni certificate: sconto una sola volta per capability. */
    assert.equal($('[data-pk="comunicazioni"]').getAttribute('aria-pressed'), 'true');
    assert.equal(t.$('#side [data-testid="fee-netta"]').textContent, '1.710,00 €');
    assert.equal(t.$('#side [data-testid="canone-netto"]').textContent, '846,00 €');
    assert.equal(t.total(), '2.556,00 €');
    assert.equal($('[data-cap="ident"] .inpk').textContent, 'Nel pacchetto Firma e contrattualizzazione, Comunicazioni certificate');
    /* Premuto di nuovo, il pacchetto toglie la spunta solo alle capability che non sono in un altro pacchetto attivo. */
    $('[data-pk="firma"]').click();
    for (const id of ['firma', 'sigmar']) assert.equal($(`[data-sel="${id}"]`).checked, false, id);
    for (const id of ['ident', 'doc', 'cons', 'not']) assert.equal($(`[data-sel="${id}"]`).checked, true, id + ' resta: è in Comunicazioni certificate');
    assert.equal($('[data-pk="firma"]').getAttribute('aria-pressed'), 'false');
    assert.equal($('[data-pk="comunicazioni"]').getAttribute('aria-pressed'), 'true');
  } finally { t.close(); }
});

test('V-02: «Seleziona tutto» e Acquista da V-04 con il pacchetto (anche ?funnel= come alias)', () => {
  let t = v02();
  try {
    t.$('#select-all').click();
    assert.equal(t.$('#side [data-testid="fee-netta"]').textContent, '1.215,00 €');
    assert.equal(t.$('#side [data-testid="canone-netto"]').textContent, '603,00 €');
    assert.equal(t.total(), '1.818,00 €');
    assert.equal(t.$('#confirm').textContent, 'Acquista · 1.818,00 €');
    assert.deepEqual([...t.w.document.querySelectorAll('#cat .pk[aria-pressed="true"]')].map(b => b.dataset.pk), ['firma', 'comunicazioni']);
  } finally { t.close(); }
  /* Onboarding e Fatturazione scelti dall'utente: attivi entrambi, sconto una sola volta per capability. */
  t = v02();
  try {
    t.$('[data-pk="onboarding"]').click();
    t.$('[data-pk="fatturazione"]').click();
    assert.equal(t.$('[data-pk="onboarding"]').getAttribute('aria-pressed'), 'true');
    assert.equal(t.$('[data-pk="fatturazione"]').getAttribute('aria-pressed'), 'true');
    assert.equal(t.$('#side [data-testid="fee-netta"]').textContent, '900,00 €');
    assert.equal(t.$('#side [data-testid="canone-netto"]').textContent, '450,00 €');
    assert.equal(t.total(), '1.350,00 €');
  } finally { t.close(); }
  for (const q of ['?pacchetto=comunicazioni', '?funnel=comunicazioni']) {
    t = v02({ query: q });
    try {
      assert.deepEqual({ ...t.draft().qty }, { ident: 500, doc: 1000, not: 5000, cons: 5000 }, q);
      assert.equal(t.$('[data-pk="comunicazioni"]').getAttribute('aria-pressed'), 'true');
      assert.equal(t.total(), eur(855 + 423));
    } finally { t.close(); }
  }
  t = v02({ query: '?pacchetto=wallet' });
  try { assert.deepEqual({ ...t.draft().qty }, {}, 'un pacchetto Prossimamente non si acquista'); } finally { t.close(); }
});

test('V-02: la finestra «i» mostra il prezzo a consumo per scaglioni, si chiude con «Chiudi» ed Esc e il focus torna al pulsante', () => {
  const t = v02();
  try {
    const { $, w } = t;
    const btn = () => $('[data-info="not"]');
    btn().click();
    const dlg = $('[data-testid="finestra-consumo"]');
    assert.ok(dlg, 'funziona anche per una capability non selezionata');
    assert.equal(dlg.getAttribute('role'), 'dialog');
    assert.equal(dlg.getAttribute('aria-modal'), 'true');
    assert.equal(w.document.getElementById(dlg.getAttribute('aria-labelledby')).textContent, 'Prezzo a consumo · Business Communication');
    assert.equal(btn().getAttribute('aria-expanded'), 'true');
    assert.deepEqual([...dlg.querySelectorAll('tbody tr')].map(r => [...r.children].map(c => c.textContent).join(' | ')), ['1 | fino a 50.000 | 0,06 €', '2 | da 50.001 a 500.000 | 0,05 €', '3 | oltre 500.000 | 0,04 €']);
    assert.match(dlg.textContent, /la quantità stimata non è un limite/);
    assert.equal(w.document.activeElement.id, 'pop-close');
    $('#pop-close').click();
    assert.equal($('[data-testid="finestra-consumo"]'), null);
    assert.equal(w.document.activeElement, btn(), 'il focus torna al pulsante');
    assert.equal(btn().getAttribute('aria-expanded'), 'false');
    $('[data-info="sigmar"]').click();
    w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    assert.equal($('[data-testid="finestra-consumo"]'), null, 'Esc chiude la finestra');
    assert.equal(w.document.activeElement, $('[data-info="sigmar"]'));
  } finally { t.close(); }
});

test('codici di configurazione: solo capability e quantità; i codici vecchi si convertono (gruppi funnel, sigillo e marca, capability uscite)', () => {
  const old = { 'DTP-OLD1-OLD1': { funnels: [{ id: 'firma', qty: { ident: 500, doc: 1000, firma: 2000, cons: 5000, sigillo: 1000, marca: 3000 } }], qty: { ident: 500, not: 5000, evid: 5000, sdi: 2000, fat: 4000 }, at: '2026-11-30T10:00:00Z' } };
  const t = v02({ storage: { 'dtp-demo-config-codes': JSON.stringify(old) } });
  try {
    const { $, D } = t;
    assert.deepEqual({ ...D.normalizeConfig(old['DTP-OLD1-OLD1']) }, { ident: 1000, doc: 1000, firma: 2000, cons: 5000, not: 5000, sigmar: 3000 });
    $('#code-in').value = 'DTP-OLD1-OLD1';
    $('#code-apply').click();
    assert.deepEqual({ ...t.draft().qty }, { ident: 1000, doc: 1000, firma: 2000, cons: 5000, not: 5000, sigmar: 3000 }, 'sigillo e marca diventano sigmar con la quantità maggiore; i gruppi funnel si espandono');
    assert.equal($('[data-pk="firma"]').getAttribute('aria-pressed'), 'true', 'il pacchetto si riconosce al ripristino');
    $('#gen-code').click();
    const code = $('#code-value').textContent;
    const saved = JSON.parse(t.w.localStorage.getItem('dtp-demo-config-codes'))[code];
    assert.deepEqual(Object.keys(saved).sort(), ['at', 'qty']);
    assert.deepEqual(saved.qty, { ident: 1000, doc: 1000, firma: 2000, cons: 5000, not: 5000, sigmar: 3000 });
    /* Una bozza di V-02 salvata con il vecchio carrello si converte allo stesso modo. */
    const draft = JSON.stringify({ step: 1, qty: { marca: 1000 }, funnels: [{ id: 'fatturazione', qty: { ident: 500, acq: 2000, valid: 2000, sdi: 2000, notif: 5000 } }] });
    const u = v02({ session: { 'dtp-demo-v02-bozza': draft } });
    try { assert.deepEqual({ ...u.draft().qty }, { ident: 500, sigmar: 1000 }); } finally { u.close(); }
  } finally { t.close(); }
});

test('codice sconto del commerciale: su fee e canone dopo lo sconto pacchetto; decade se cambiano capability o quantità', () => {
  const qty = { ident: 2000, doc: 1000, firma: 1000, sigmar: 1000, cons: 5000 };
  const s = v02({ role: 'com', query: '?cliente=Ottica%20Riviera%20S.r.l.' });
  let storage, code, coupon;
  try {
    for (const id of Object.keys(qty)) s.check(id, true);
    s.inc('ident'); s.inc('ident'); s.inc('ident');
    s.$('#sconto').value = '10';
    s.$('#sconto').dispatchEvent(new s.w.Event('input', { bubbles: true }));
    const tbl = s.$('[data-testid="table-sconto"]').textContent;
    for (const v of ['1.260,00 €', '−126,00 €', '1.134,00 €', '630,00 €', '−63,00 €', '567,00 €', '1.890,00 €', '−189,00 €', '1.701,00 €']) assert.ok(tbl.includes(v), v);
    s.$('#gen-code').click();
    code = s.$('#code-value').textContent; coupon = s.$('#coupon-value').textContent;
    storage = { 'dtp-demo-config-codes': s.w.localStorage.getItem('dtp-demo-config-codes'), 'dtp-demo-discount-codes': s.w.localStorage.getItem('dtp-demo-discount-codes') };
    assert.deepEqual(JSON.parse(storage['dtp-demo-discount-codes'])[coupon].qty, qty);
  } finally { s.close(); }
  const u = v02({ storage });
  try {
    u.$('#code-in').value = code; u.$('#code-apply').click();
    u.$('#coupon-in').value = coupon; u.$('#coupon-apply').click();
    assert.ok(u.$('.coupon-ok'));
    assert.match(u.$('.coupon-ok').parentElement.textContent, /se cambi capability o quantità, lo sconto decade.*dopo lo sconto pacchetto/);
    assert.equal(u.total(), '1.701,00 €');
    u.inc('cons');
    assert.equal(u.$('.coupon-ok'), null, 'cambiare una quantità fa decadere lo sconto');
    assert.match(u.$('#cat').textContent, /lo sconto del 10% vale solo per quella configurazione/);
    assert.equal(u.total(), eur(u.D.quote(u.draft().qty).primo));
  } finally { u.close(); }
});

test('prima fattura e PDF del contratto: quantità stimate, scaglioni, pacchetto, fee, canone e sconti; niente funnel né componente variabile', async () => {
  const t = v02({ query: '?pacchetto=firma' });
  try {
    t.inc('ident'); t.inc('ident'); t.inc('ident');
    t.check('not', true); t.inc('not'); t.inc('not'); t.inc('not');
    assert.equal(t.total(), '2.556,00 €');
    t.$('#confirm').click();
    t.$('#acc-continue').click();
    for (const [k, v] of Object.entries(DATA)) t.$('#' + k).value = v;
    t.$('#registro-si').click();
    t.$('#f1').dispatchEvent(new t.w.Event('submit', { bubbles: true, cancelable: true }));
    assert.match(t.$('#contract').textContent, /6 capability configurate \(pacchetto Firma e contrattualizzazione, Comunicazioni certificate\) · primo pagamento 2\.556,00 € IVA esclusa, con sconto pacchetto 10% \(valore d’esempio\)/);
    t.$('#dl').click();
    const bytes = Buffer.from(await t.downloads[0].blob.arrayBuffer());
    const file = new URL('consumo-contract.pdf', output);
    writeFileSync(file, bytes);
    const text = execFileSync('pdftotext', ['-layout', file.pathname, '-'], { encoding: 'utf8' }).replace(/\s+/g, ' ');
    assert.match(text, /3\. Capability configurate, quantità stimate e prezzi a consumo \(Allegato A\)/);
    assert.match(text, /Identificazione digitale \(pacchetto Firma e contrattualizzazione, Comunicazioni certificate\)/);
    assert.match(text, /Quantità stimata annua: 2\.000 · unità: identificazione/);
    assert.match(text, /Business Communication \(pacchetto Comunicazioni certificate\) Quantità stimata annua: 20\.000 · unità: comunicazione inviata/);
    assert.match(text, /fino a 50\.000: 0,06 € per unità · da 50\.001 a 500\.000: 0,05 € per unità · oltre 500\.000: 0,04 € per unità/);
    assert.match(text, /Pacchetto preconfigurato attivo: Firma e contrattualizzazione .*Pacchetto preconfigurato attivo: Comunicazioni certificate .*Sconto pacchetto 10% .*su fee e canone di ogni capability che appartiene ad almeno un pacchetto attivo, applicato una sola volta per capability/);
    assert.match(text, /Fee di attivazione \(una tantum\): 1\.900,00 € Sconto pacchetto 10% \(valore d’esempio\): -190,00 € Fee di attivazione netta: 1\.710,00 €/);
    assert.match(text, /Canone mensile del tenant: 940,00 € Sconto pacchetto 10% \(valore d’esempio\): -94,00 € Canone mensile netto: 846,00 €/);
    assert.match(text, /Primo pagamento \(fee di attivazione e primo canone mensile\), IVA esclusa: 2\.556,00 €/);
    assert.match(text, /L'utilizzo delle capability è fatturato a consumo, ai prezzi degli scaglioni indicati; la quantità stimata non costituisce un limite/);
    assert.doesNotMatch(text, /componente variabile|funnel/i, 'nessun funnel né componente variabile');
    assert.doesNotMatch(text, /Evidenze di recapito|Invio SdI|Sigillo elettronico|Marca temporale/, 'nessuna capability uscita dal catalogo');
    Object.defineProperty(t.$('#file'), 'files', { value: [new t.w.File(['%PDF-demo'], 'firmato.pdf', { type: 'application/pdf' })], configurable: true });
    t.$('#file').dispatchEvent(new t.w.Event('change'));
    for (const i of [0, 1, 2]) t.$(`[data-ack="${i}"]`).click();
    t.$('#submit').click();
    t.$('#to-pay').click();
    const recap = t.$('[data-testid="recap-fattura"]').textContent;
    assert.match(recap, /Capability e quantità stimate: Identificazione digitale \(2\.000\), Document Composition \(1\.000\)/);
    assert.match(recap, /Pacchetto Firma e contrattualizzazione.*Pacchetto Comunicazioni certificate/);
    assert.match(recap, /Fee di attivazione1\.900,00 €Sconto pacchetto 10% su fee−190,00 €Primo canone mensile del tenant940,00 €Sconto pacchetto 10% su canone−94,00 €Imponibile2\.556,00 €/);
    assert.equal(t.draft().invoice.imponibile, 2556);
    assert.doesNotMatch(recap, /funnel|Componente variabile/i);
  } finally { t.close(); }
});
