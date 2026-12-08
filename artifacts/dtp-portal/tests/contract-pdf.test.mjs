import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { JSDOM } from 'jsdom';
import { jsPDF } from 'jspdf';

const mockups = new URL('../public/mockups/', import.meta.url);
const output = new URL('../../../generated-artifacts/contract-tests/', import.meta.url);
mkdirSync(output, { recursive: true });
const data = {
  ragione: 'Società Caffè & Qualità S.r.l.', piva: '12345678901', sdi: 'ABC1234',
  sede: 'Via Roma 1, 00100 Roma', pec: 'demo@pec.example.it', nome: 'Niccolò',
  cognome: 'D’Angelo', cf: 'RSSMRA80A01H501U', tel: '+393331234567', email: 'demo@example.it',
};
// Account simulato del sistema di accesso di Postel (V-06), come lo salva «Accedi»: senza password.
const ACCOUNT = {
  origine: 'accesso', email: 'mario.rossi@example.com', nome: 'Mario', cognome: 'Rossi', cf: 'RSSMRA80A01H501U', tel: '+39 347 812 4590',
  azienda: { ragione: 'Azienda Demo S.r.l.', piva: '12345678901' },
};
// opts.role simula la sessione demo (es. 'com' per la modalità assistita), opts.query la query string,
// opts.storage riprende il localStorage di un'altra scheda (i codici), opts.session il sessionStorage
// (bozza e account); opts.account: false per partire senza account MyPoste Business.
function setup(opts = {}) {
  const dom = new JSDOM(readFileSync(new URL('vetrina-V02-contratto.html', mockups), 'utf8'), {
    runScripts: 'outside-only', url: 'https://example.test/mockups/vetrina-V02-contratto.html' + (opts.query || ''),
  });
  const w = dom.window;
  if (opts.storage) for (const [k, v] of Object.entries(opts.storage)) w.localStorage.setItem(k, v);
  if (opts.account !== false && !opts.role) w.sessionStorage.setItem('dtp-demo-account', JSON.stringify(opts.account || ACCOUNT));
  if (opts.session) for (const [k, v] of Object.entries(opts.session)) w.sessionStorage.setItem(k, v);
  if (opts.role) w.DTPAuth = { getRole: () => opts.role };
  w.scrollTo = () => {};
  w.jspdf = { jsPDF };
  const downloads = [];
  w.URL.createObjectURL = blob => { downloads.push({ blob }); return 'blob:demo'; };
  w.URL.revokeObjectURL = () => {};
  w.HTMLAnchorElement.prototype.click = function () { downloads.at(-1).filename = this.download; };
  for (const file of ['dtp-catalogo.js', 'dtp-contract-pdf.js', 'vetrina-V02.js']) {
    w.eval(readFileSync(new URL(file, mockups), 'utf8'));
    /* Dipendenze di prova: nel catalogo reale nessun servizio ne ha (dipendenze [DA DEFINIRE]). */
    if (file === 'dtp-catalogo.js') for (const [id, d] of Object.entries(opts.deps || {})) w.DTP.byId(id).deps = d;
  }
  const $ = selector => w.document.querySelector(selector);
  // Passo 1: un clic su "+" per ogni indice, poi «Acquista»; con l'account MyPoste Business si prosegue ai dati (passo 3).
  function configure(indexes, { toData = true } = {}) {
    for (const i of indexes) $(`[data-act="inc"][data-i="${i}"]`).click();
    $('#confirm').click();
    if (toData && $('#acc-continue')) $('#acc-continue').click();
  }
  // Passo 3: dati validi, iscrizione al Registro delle imprese e invio del modulo (verifiche simulate superate).
  function form(registro = 'si') {
    for (const [key, value] of Object.entries(data)) $('#' + key).value = value;
    $('#registro-' + registro).click();
    submitData();
  }
  function submitData() { $('#f1').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); }
  function attach(name, type) {
    const file = new w.File(['%PDF-demo'], name, { type });
    Object.defineProperty($('#file'), 'files', { value: [file], configurable: true });
    $('#file').dispatchEvent(new w.Event('change'));
  }
  // Passo 4: contratto scaricato, file firmato, conferme e invio.
  function sendContract() {
    $('#dl').click();
    attach('firmato.pdf', 'application/pdf');
    for (const i of [0, 1, 2]) $(`[data-ack="${i}"]`).click();
    $('#submit').click();
  }
  const draft = () => JSON.parse(w.sessionStorage.getItem('dtp-demo-v02-bozza'));
  const sessionDump = () => Object.fromEntries(Object.keys(w.sessionStorage).map(k => [k, w.sessionStorage.getItem(k)]));
  return { w, $, dom, downloads, form, configure, submitData, attach, sendContract, draft, sessionDump };
}
// Pagine simulate dei sistemi di Postel (V-06, V-07), con il sessionStorage della scheda di V-02.
function external(file, session = {}, hash = '') {
  const dom = new JSDOM(readFileSync(new URL(file, mockups), 'utf8'), { runScripts: 'outside-only', url: 'https://example.test/mockups/' + file + hash });
  const w = dom.window;
  for (const [k, v] of Object.entries(session)) w.sessionStorage.setItem(k, v);
  for (const s of w.document.querySelectorAll('script[src]')) w.eval(readFileSync(new URL(s.getAttribute('src'), mockups), 'utf8'));
  const nav = [];
  w.DTPPostelExt.navigate = url => nav.push(url);
  const $ = sel => w.document.querySelector(sel);
  const submit = sel => $(sel).dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  const sessionDump = () => Object.fromEntries(Object.keys(w.sessionStorage).map(k => [k, w.sessionStorage.getItem(k)]));
  return { w, $, dom, nav, submit, sessionDump };
}
async function extract(blob, name) {
  assert.equal(blob.type, 'application/pdf');
  const bytes = Buffer.from(await blob.arrayBuffer());
  assert.equal(bytes.subarray(0, 5).toString(), '%PDF-');
  const file = new URL(name + '.pdf', output);
  writeFileSync(file, bytes);
  return execFileSync('pdftotext', ['-layout', file.pathname, '-'], { encoding: 'utf8' });
}

test('price calculation returns variable component, activation fee, periodic fee and total', () => {
  const { w, dom } = setup();
  try {
    const D = w.DTP;
    assert.equal(D.bundles, undefined);
    assert.equal(D.ENT_DISC, undefined);
    const BUY = ['ident', 'doc', 'firma', 'sigillo', 'marca', 'cons', 'not', 'evid', 'acq', 'valid', 'sdi', 'notif'];
    assert.deepEqual(JSON.parse(JSON.stringify(D.services.map(s => s.id))), BUY, 'le dodici capability acquistabili');
    assert.deepEqual(JSON.parse(JSON.stringify(D.capabilities.map(s => s.id))), BUY.concat(['gruppo', 'rp', 'issuer', 'eudi']), 'più le quattro Prossimamente');
    for (const s of D.capabilities) assert.ok(existsSync(new URL(s.img, mockups)), s.img);
    for (const f of D.funnels) assert.ok(existsSync(new URL(f.img, mockups)), f.img);
    assert.equal(D.byId('pix'), null, 'l’assistenza (PIX) non è un servizio venduto');
    assert.equal(D.byId('fat'), null, 'la capability «fat» non esiste più');
    assert.equal(D.families, undefined, 'nessuna famiglia nel catalogo');
    assert.equal(D.unit2(0.2), '0,20');
    assert.equal(D.unit2(0.05), '0,05');
    assert.equal(D.unit2(0.02), '0,02');
    assert.equal(D.unit3, undefined, 'nessun prezzo unitario a tre decimali');
    assert.ok(D.services.every(s => s.deps.length === 0), 'dipendenze [DA DEFINIRE]: nessuna per ora');
    for (const old of ['cert', 'app', 'fp', 'fun', 'pro', 'ver', 'con']) assert.equal(D.byId(old), null, old);
    assert.deepEqual(readdirSync(new URL('img/servizi/', mockups)).sort(), JSON.parse(JSON.stringify(D.capabilities.map(s => s.id + '.svg'))).sort(), 'una immagine per capability, fat.svg eliminata');
    assert.deepEqual(readdirSync(new URL('img/funnel/', mockups)).sort(), JSON.parse(JSON.stringify(D.funnels.map(f => f.id + '.svg'))).sort());
    const p = D.price({ firma: 1000, not: 20000 });
    assert.equal(p.variabile, 1000 * 0.3 + 20000 * 0.05);
    assert.equal(p.fee, D.feeAttivazione);
    assert.equal(p.canone, D.canonePeriodico);
    assert.equal(p.totale, p.variabile + p.fee + p.canone);
    assert.equal(p.lines.map(l => l.id).join(), 'firma,not');
    assert.equal(D.price({ firma: 1000 }, { fee: false }).fee, 0);
    for (const s of D.services) {
      for (const key of ['name', 'desc', 'purpose', 'terms', 'doc']) assert.ok(s[key], s.id + ' ' + key);
      assert.ok(Array.isArray(s.deps));
      assert.ok(s.unit > 0 && s.step > 0);
    }
    D.byId('doc').deps = ['cons']; /* dipendenza di prova */
    assert.equal(D.missingDeps({ doc: 1000 }).map(m => m.id).join(), 'doc');
    assert.equal(D.missingDeps({ doc: 1000, cons: 5000 }).length, 0);
    D.byId('doc').deps = [];
  } finally { dom.window.close(); }
});

test('direct PDF download lists only configured services, the three components, the total and no password', async () => {
  const { w, $, dom, downloads, form, configure } = setup();
  try {
    const D = w.DTP, chosen = D.services.slice(0, 5);
    configure(chosen.flatMap(service => [D.services.indexOf(service), D.services.indexOf(service)]));
    form();
    assert.equal($('#pw'), null, 'nessuna password nel percorso');
    assert.match($('#dl').textContent, /PDF/);
    $('#dl').click();
    assert.match(downloads[0].filename, /^contratto-DTP-\d{6}\.pdf$/);
    assert.equal($('#file').disabled, false);
    const text = await extract(downloads[0].blob, 'full-cart');
    for (const value of Object.values(data)) assert.ok(text.includes(value), value);
    const config = Object.fromEntries(chosen.map(s => [s.id, s.step * 2]));
    for (const service of chosen) {
      assert.ok(text.includes(service.name), service.name);
      assert.ok(text.includes(D.num(service.step * 2) + ' unità'), service.name);
    }
    for (const service of D.services.slice(5)) assert.ok(!text.includes(service.name), service.name);
    const p = D.price(config);
    assert.ok(text.includes('Componente variabile'));
    assert.ok(text.includes(D.eur(p.variabile)));
    assert.ok(text.includes('Fee di attivazione: ' + D.eur(p.fee)));
    assert.ok(text.includes('Canone mensile del tenant: ' + D.eur(p.canone)));
    assert.ok(text.includes('Totale, IVA esclusa: ' + D.eur(p.totale)));
    assert.ok(text.includes('DA DEFINIRE'));
    const flat = text.replace(/\s+/g, ' ');
    /* Formato valuta unico (issue #71): due decimali e simbolo dopo l'importo, anche nel PDF. */
    assert.doesNotMatch(flat, /(?<!\d,\d{2} )€ ?\d/, 'nessun importo con il simbolo davanti');
    const amounts = flat.match(/\d[\d.,]* ?€/g) || [];
    assert.ok(amounts.length >= 5, 'importi nel PDF');
    for (const m of amounts) assert.match(m, /\d,\d{2} €$/, m);
    assert.ok(flat.includes('prezzo unitario di listino ' + D.eur(chosen[0].unit)), 'prezzo unitario come importo');
    assert.ok(flat.includes("Rinnovo non tacito: alla scadenza, in assenza di rinnovo, l'accesso ai servizi è disabilitato e i dati sono conservati per [DA DEFINIRE] giorni, al termine dei quali sono cancellati."));
    assert.ok(!/modalità di rinnovo/i.test(flat));
    assert.ok(flat.includes("12 mesi dall'attivazione dell'area clienti."));
    assert.ok(!/controfirm/i.test(flat), 'nessuna controfirma di Postel nel contratto');
    assert.ok(flat.includes('verifica in automatico la firma'));
    assert.ok(flat.includes('Tipo di firma ammesso: Firma elettronica qualificata (FEQ) del legale rappresentante.'), 'firma FEQ');
    assert.ok(!flat.includes('Tipologie di firma ammesse'), 'nessun segnaposto sul tipo di firma');
    assert.ok(/prima e-mail.*prima fattura.*seconda e-mail.*allega il contratto/.test(flat));
    assert.ok(!/bundle|enterprise|ricaric/i.test(text));
    assert.ok(text.includes('TESTO DA FORNIRE E APPROVARE A CURA DI POSTEL'));
    assert.ok(!text.toLowerCase().includes('password'));
    const pages = text.split('\f').filter(p => p.trim());
    assert.ok(pages.length >= 2);
    pages.forEach((p, i) => {
      assert.ok(p.includes('DIGITAL TRUST PLATFORM · PROTOTIPO DIMOSTRATIVO'));
      assert.ok(!/BOZZA|bozza/.test(p), 'nessuna «bozza» nel PDF');
      assert.ok(p.includes(`Pagina ${i + 1} di ${pages.length}`));
    });
    $('#dl').click();
    assert.equal(downloads[1].filename, downloads[0].filename);
  } finally { dom.window.close(); }
});

test('service, quantity and company changes invalidate download, attachment and acknowledgements', () => {
  for (const change of ['service', 'quantity', 'data']) {
    const { w, $, dom, form, configure, submitData, attach } = setup();
    try {
      configure([0]); form(); $('#dl').click();
      attach('signed.pdf', 'application/pdf');
      for (const i of [0, 1, 2]) $(`[data-ack="${i}"]`).click();
      assert.equal($('#submit').disabled, false, change);
      if (change === 'data') {
        $('[data-go="3"]').click();
        $('#ragione').value = 'Changed Company';
        $('#ragione').dispatchEvent(new w.Event('input', { bubbles: true }));
        submitData();
      } else {
        $('[data-step="1"]').click();
        $(change === 'quantity' ? '[data-act="inc"][data-i="0"]' : '[data-act="inc"][data-i="2"]').click();
        assert.equal($('[data-step="2"]').disabled, true, 'la configurazione va confermata di nuovo');
        $('#confirm').click();
        $('#acc-continue').click();
        submitData();
      }
      assert.equal($('#s3').hidden, false, change);
      assert.equal($('#file').disabled, true, change);
      assert.equal($('#rmfile'), null, change);
      for (const i of [0, 1, 2]) assert.equal($(`[data-ack="${i}"]`).checked, false, change);
      assert.match($('#dl').textContent, /Scarica il contratto \(PDF\)/);
    } finally { dom.window.close(); }
  }
});

test('generation failure stays gated and reports a retryable error', () => {
  const { w, $, dom, form, configure, downloads } = setup();
  try {
    configure([2]); form();
    w.jspdf = null;
    $('#dl').click();
    assert.equal(downloads.length, 0);
    assert.equal($('#file').disabled, true);
    assert.match($('#contract [role="alert"]').textContent, /Impossibile/);
    w.jspdf = { jsPDF };
    $('#dl').click();
    assert.equal(downloads.length, 1);
    assert.equal($('#contract [role="alert"]'), null);
  } finally { dom.window.close(); }
});

test('configuration comes before data: access, data and contract stay locked until the cart is confirmed', () => {
  const { $, dom, form, configure } = setup();
  try {
    assert.equal($('#s1').hidden, false);
    assert.equal($('#s2').hidden, true);
    assert.equal($('[data-step="2"]').disabled, true);
    assert.equal($('#confirm').disabled, true, 'carrello vuoto');
    form();
    assert.equal($('#s2').hidden, true, 'i dati non si inviano prima della configurazione');
    assert.equal($('#dl'), null);
    configure([2], { toData: false });
    assert.equal($('#sacc').hidden, false, 'dopo «Acquista» viene il passo Accesso');
    assert.equal($('#s2').hidden, true);
    assert.equal($('#side').hidden, true);
    $('#acc-continue').click();
    assert.equal($('#s2').hidden, false);
  } finally { dom.window.close(); }
});
test('a service with dependencies adds the required one with the minimum quantity and keeps it until removed (dati di prova)', () => {
  const { w, $, dom } = setup({ deps: { doc: ['cons'] } });
  try {
    const D = w.DTP, docI = D.services.findIndex(s => s.id === 'doc'), consI = D.services.findIndex(s => s.id === 'cons');
    const consStep = D.byId('cons').step;
    $(`[data-act="inc"][data-i="${docI}"]`).click();
    const out = i => $(`[data-act="inc"][data-i="${i}"]`).parentElement.querySelector('output').textContent;
    assert.equal(out(consI), D.num(consStep));
    assert.match($('#cat').textContent, /Aggiunto Conservazione: è necessario per Document Composition/);
    assert.equal($(`[data-act="dec"][data-i="${consI}"]`).disabled, true, 'il servizio richiesto non scende sotto il minimo');
    assert.equal($('[data-rm="cons"]'), null, 'il servizio richiesto non si toglie dal carrello');
    assert.match($('#side').textContent, /Necessario per Document Composition/);
    $(`[data-act="inc"][data-i="${consI}"]`).click();
    assert.equal(out(consI), D.num(consStep * 2), 'la quantità aggiunta resta modificabile');
    $(`[data-act="dec"][data-i="${consI}"]`).click();
    assert.equal($(`[data-act="dec"][data-i="${consI}"]`).disabled, true);
    $('[data-rm="doc"]').click();
    assert.equal($(`[data-act="dec"][data-i="${consI}"]`).disabled, false, 'senza Document Composition il servizio si può togliere');
    assert.ok($('[data-rm="cons"]'));
    assert.doesNotMatch($('#cat').textContent, /Aggiunto Conservazione/);
  } finally { dom.window.close(); }
});

test('senza dipendenze nel catalogo reale non compare alcun testo di dipendenza automatica', () => {
  const { w, $, dom } = setup();
  try {
    $('#select-all').click();
    assert.doesNotMatch($('#cat').textContent, /richiede|Aggiunto|Necessario per/);
    assert.deepEqual([...w.document.querySelectorAll('#cat h2')].map(h => h.textContent), ['Funnel', 'Capability'], 'due sezioni, nessuna famiglia');
  } finally { dom.window.close(); }
});
test('configuration code saves the current cart and restores it later', () => {
  const { w, $, dom } = setup();
  try {
    $('#gen-code').click();
    assert.match($('#code-out').textContent, /Aggiungi almeno un funnel o una capability/);
    $('[data-act="inc"][data-i="2"]').click();
    $('[data-act="inc"][data-i="2"]').click();
    $('#gen-code').click();
    const code = $('#code-value').textContent;
    assert.match(code, /^DTP-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    assert.match($('#code-out').textContent, /Validità del codice: \[DA DEFINIRE\]/);
    assert.ok(JSON.parse(w.localStorage.getItem('dtp-demo-config-codes'))[code]);
    $('[data-act="inc"][data-i="4"]').click();
    assert.match($('#code-out').textContent, /La configurazione è cambiata/);
    $('#code-in').value = 'DTP-ZZZZ-ZZZZ';
    $('#code-apply').click();
    assert.match($('#code-in-e').textContent, /non trovato/);
    $('#code-in').value = 'abc';
    $('#code-apply').click();
    assert.match($('#code-in-e').textContent, /formato/);
    $('#code-in').value = code.toLowerCase();
    $('#code-apply').click();
    assert.equal($('#code-in-e').textContent, '');
    assert.match($('#cat').textContent, new RegExp('Configurazione ripristinata dal codice ' + code));
    const svc = w.DTP.services[2];
    assert.equal(w.document.querySelectorAll('[data-rm]').length, 1);
    assert.ok($('#side').textContent.includes(svc.name));
    assert.ok($('#side').textContent.includes(w.DTP.num(svc.step * 2) + ' unità'));
    assert.deepEqual(Object.keys(JSON.parse(w.localStorage.getItem('dtp-demo-config-codes'))[code]).sort(), ['at', 'funnels', 'qty'], 'solo funnel, capability e quantità');
    $('#confirm').click();
    assert.equal($('#sacc').hidden, false, 'si riprende il percorso');
  } finally { dom.window.close(); }
});

test('«Compila con dati di esempio» completa i campi mancanti dopo i dati riportati dall\'account e porta al contratto', () => {
  const { w, $, dom, submitData } = setup();
  try {
    $('[data-act="inc"][data-i="2"]').click();
    $('#gen-code').click();
    $('#code-in').value = $('#code-value').textContent;
    $('#code-apply').click();
    $('#confirm').click();
    $('#acc-continue').click();
    assert.equal($('#s2').hidden, false);
    assert.equal($('#ragione').value, 'Azienda Demo S.r.l.', 'dati dall\'account');
    assert.equal($('#sdi').value, '', 'il codice SdI non arriva dall\'account di esempio');
    assert.ok($('label[for="ragione"] .prefill'));
    assert.equal($('label[for="sdi"] .prefill'), null);
    assert.match($('#acc-info').textContent, /mario\.rossi@example\.com/);
    $('#ragione').value = 'Ragione modificata S.p.A.';
    $('#ragione').dispatchEvent(new w.Event('input', { bubbles: true }));
    $('#demo-fill').click();
    for (const f of ['ragione', 'piva', 'sdi', 'sede', 'pec', 'nome', 'cognome', 'cf', 'tel', 'email']) assert.notEqual($('#' + f).value, '', f);
    assert.equal($('#ragione').value, 'Ragione modificata S.p.A.', 'i campi già compilati restano');
    assert.equal($('#registro-si').checked, true);
    assert.equal($('#demo-prefill').hidden, false);
    submitData();
    assert.equal($('#s3').hidden, false, 'si arriva al contratto');
  } finally { dom.window.close(); }
});
test('in modalità assistita non compare «Compila con dati di esempio»', () => {
  const { $, dom } = setup({ role: 'com' });
  try { assert.equal($('#demo-fill-box').hidden, true); } finally { dom.window.close(); }
});

test('formal checks run when leaving each field and block the contract until data are valid', () => {
  const { w, $, dom, configure, submitData } = setup();
  try {
    configure([2]);
    assert.equal($('#s2').hidden, false);
    const blur = id => $('#' + id).dispatchEvent(new w.FocusEvent('focusout', { bubbles: true }));
    for (const [id, bad, msg] of [['piva', '12AB', /11 cifre/], ['cf', 'RSSMRA80A01H50', /codice fiscale/i], ['sdi', '12', /7 caratteri/], ['pec', 'pec@', /PEC/], ['email', 'mail', /e-mail/], ['tel', '12', /cellulare/]]) {
      $('#' + id).value = bad; blur(id);
      assert.equal($('#' + id).getAttribute('aria-invalid'), 'true', id);
      assert.match($('#' + id + '-e').textContent, msg, id);
    }
    submitData();
    assert.equal($('#s3').hidden, true);
    assert.equal($('#dl'), null, 'nessun contratto con dati non validi');
    $('#piva').value = '12345678901'; blur('piva');
    assert.equal($('#piva').getAttribute('aria-invalid'), 'false');
    assert.equal($('#piva-e').textContent, '');
  } finally { dom.window.close(); }
});

test('signed contract accepts PDF and P7M, requires the legal representative declaration, then shows the automatic checks', () => {
  for (const registro of ['si', 'no']) {
    const { $, dom, form, configure, attach } = setup();
    try {
      configure([2]); form(registro); $('#dl').click();
      attach('contratto.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
      assert.match($('#contract .ferr').textContent, /PDF o un P7M/);
      attach('contratto.pdf.p7m', 'application/pkcs7-mime');
      assert.ok($('#rmfile'));
      assert.doesNotMatch($('#contract').textContent, /Tipologie di firma ammesse/);
      assert.match($('#contract').textContent, /firma digitale del legale rappresentante, fuori da questa pagina, poi caricalo come allegato in formato PDF o P7M/);
      assert.match($('[data-ack="0"]').parentElement.textContent, /legale rappresentante.*primo acquisto può essere concluso solo dal legale rappresentante/);
      const ack3 = $('[data-ack="2"]').parentElement.textContent;
      assert.match(ack3, /scelgo come pagare la prima fattura.*si attiva al pagamento/);
      assert.doesNotMatch(ack3, /fuori dalla piattaforma|credenziali/);
      for (const i of [0, 1]) $(`[data-ack="${i}"]`).click();
      assert.equal($('#submit').disabled, true, 'servono tutte le conferme');
      $('[data-ack="2"]').click();
      assert.equal($('#submit').disabled, false);
      $('#submit').click();
      assert.equal($('#s3').hidden, false, 'verifiche dopo l\'invio nel passo Contratto');
      const items = [...$('#contract').querySelectorAll('.verif li')].map(li => li.querySelector('strong').textContent);
      assert.deepEqual(items, ['Firma digitale valida', 'Firmatario corrispondente al legale rappresentante indicato', registro === 'si' ? 'Poteri di rappresentanza' : 'Corrispondenza tra codice fiscale del titolare e partita IVA']);
      assert.equal($('#contract').querySelectorAll('.verif li.ok').length, 3);
      assert.doesNotMatch($('#s3').textContent, /controfirma/);
      assert.equal($('[data-step="1"]').disabled, true, 'dopo l\'invio non si torna alla configurazione');
      $('#to-pay').click();
      assert.equal($('#spay').hidden, false);
      assert.match($('#side-body').textContent, /Durata 12 mesi dall'attivazione/);
    } finally { dom.window.close(); }
  }
});

test('passo Dati: niente password, domanda sul Registro delle imprese e verifiche prima del contratto con esito negativo dimostrabile', () => {
  const { w, $, dom, configure, form, submitData } = setup();
  try {
    configure([2]);
    assert.equal($('#fs-pw'), null);
    assert.equal(w.document.querySelectorAll('#s2 input[type="password"]').length, 0);
    for (const [k, v] of Object.entries(data)) $('#' + k).value = v;
    submitData();
    assert.match($('#registro-e').textContent, /Registro delle imprese/, 'la domanda è obbligatoria');
    assert.equal($('#s3').hidden, true);
    $('#registro-no').click();
    $('#piva').value = '00000000000';
    submitData();
    const li = [...$('#verif-pre').querySelectorAll('.verif li')];
    assert.deepEqual(li.map(l => [l.querySelector('strong').textContent, l.className]), [
      ['Codice fiscale nel formato corretto', 'ok'],
      ['Codice fiscale esistente e intestato al legale rappresentante', 'ok'],
      ['Partita IVA esistente e attiva', 'ko'],
      ['Corrispondenza tra codice fiscale del titolare e partita IVA', 'ok'],
    ]);
    assert.match($('#verif-pre .ferr').textContent, /La partita IVA non risulta attiva/);
    assert.equal($('#s3').hidden, true, 'si prosegue solo con tutte le verifiche superate');
    $('#piva').value = '12345678901';
    $('#piva').dispatchEvent(new w.Event('input', { bubbles: true }));
    assert.equal($('#verif-pre').textContent, '', 'cambiando i dati le verifiche si ripetono');
    $('#registro-si').click();
    submitData();
    assert.equal($('#s3').hidden, false);
    assert.match($('#contract').textContent, /Verifiche prima del contratto superate/);
  } finally { dom.window.close(); }
});
test('extremely long fields paginate without dropping the final content', async () => {
  const { w, dom } = setup();
  try {
    const blob = w.DTPContractPDF({
      data: { ...data, sede: ('Indirizzo molto lungo '.repeat(1200)) + 'FINE INDIRIZZO' },
      contract: { id: 'DTP-123456', date: new Date('2026-11-16') },
      config: { firma: 4115.2 },
    });
    const text = await extract(blob, 'long-fields');
    assert.ok(text.includes('FINE INDIRIZZO'));
    assert.ok(text.includes('1.234,56'));
    assert.ok(text.includes('Nessuna firma acquisita'));
  } finally { dom.window.close(); }
});

test('discount helpers apply the percentage to every component and block values above the threshold', () => {
  const { w, dom } = setup();
  try {
    const D = w.DTP;
    assert.equal(D.SOGLIA_SCONTO_STATO, 'SOGLIA_SCONTO = [DA DEFINIRE]');
    const p = D.price({ firma: 1000, not: 20000 });
    const s = D.applySconto(p, 10);
    assert.equal(s.variabile.listino, p.variabile);
    assert.equal(s.variabile.sconto, Math.round(p.variabile * 10) / 100);
    assert.equal(s.fee.netto, p.fee * 0.9);
    assert.equal(s.canone.netto, p.canone * 0.9);
    assert.equal(s.totale.netto, s.variabile.netto + s.fee.netto + s.canone.netto);
    assert.equal(D.applySconto(p, 0).totale.netto, p.totale);
    assert.deepEqual([D.checkSconto('7,5').value, D.checkSconto('').value], [7.5, 0]);
    assert.equal(D.checkSconto(String(D.sogliaSconto)).ok, true);
    assert.match(D.checkSconto(String(D.sogliaSconto + 0.5)).error, /soglia massima/);
    assert.equal(D.checkSconto('abc').ok, false);
  } finally { dom.window.close(); }
});

test('without the sales session V-02 has no assisted band and no discount field', () => {
  const { $, dom } = setup({ role: 'lr', query: '?cliente=Prova' });
  try {
    assert.equal($('#assist-band').hidden, true);
    assert.equal($('#discount-box').hidden, true);
    assert.equal($('#fs-lr').hidden, false);
  } finally { dom.window.close(); }
});

test('assisted mode: sales prepares only configuration and discount, never data, and cannot reach data or contract', () => {
  const { w, $, dom } = setup({ role: 'com', query: '?cliente=Ottica%20Riviera%20S.r.l.' });
  try {
    const D = w.DTP;
    assert.equal($('#assist-band').hidden, false);
    assert.match($('#assist-band').textContent, /Modalità assistita · commerciale Marco Rinaldi/);
    assert.match($('#assist-band').textContent, /Ottica Riviera S\.r\.l\./);
    assert.match($('#assist-band').textContent, /prepari la configurazione e lo sconto; accesso, dati, contratto e pagamento li completa il legale rappresentante/);
    assert.match($('#assist-band').textContent, /generi due codici/);
    assert.match($('#sconto-h').textContent, /SOGLIA_SCONTO = \[DA DEFINIRE\]/);
    assert.equal($('#confirm').hidden, true, 'il percorso del commerciale si ferma alla configurazione');
    assert.equal($('#gen-code').textContent, 'Genera codice di configurazione');
    $('[data-act="inc"][data-i="2"]').click();
    assert.equal(w.document.querySelectorAll('#stepper [data-step]').length, 5);
    for (const n of [2, 3, 4, 5]) {
      assert.equal($(`[data-step="${n}"]`).disabled, true, 'passo ' + n + ' non disponibile');
      assert.match($(`[data-step="${n}"]`).getAttribute('aria-label'), /riservato al legale rappresentante/);
    }
    const setSconto = v => { $('#sconto').value = v; $('#sconto').dispatchEvent(new w.Event('input', { bubbles: true })); };
    setSconto(String(D.sogliaSconto + 5));
    assert.equal($('#sconto').getAttribute('aria-invalid'), 'true');
    assert.match($('#sconto-e').textContent, /soglia massima/);
    $('#gen-code').click();
    assert.equal($('#code-value'), null, 'oltre soglia non si genera il codice');
    assert.match($('#code-out').textContent, /Correggi lo sconto/);
    setSconto('8');
    assert.equal($('#sconto-e').textContent, '');
    const x = D.applySconto(D.price({ [D.services[2].id]: D.services[2].step }), 8);
    const side = $('#side').textContent;
    for (const c of [x.variabile, x.fee, x.canone, x.totale]) {
      for (const v of [c.listino, c.sconto, c.netto]) assert.ok(side.includes(D.eur(v)), D.eur(v));
    }
    $('#confirm').click();
    $('[data-step="2"]').click();
    assert.equal($('#s1').hidden, false);
    assert.equal($('#s2').hidden, true, 'il commerciale non vede i dati dell\'azienda');
    for (const f of ['ragione', 'piva', 'sdi', 'sede', 'pec', 'nome', 'cf', 'email']) {
      assert.equal($('#' + f).value, '', f);
      assert.equal($('#' + f).disabled, true, f);
    }
    $('#f1').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
    assert.equal($('#s3').hidden, true, 'il commerciale non arriva al contratto');
    assert.equal($('#dl'), null);
    $('#submit').click();
    assert.equal($('#done').hidden, true, 'il commerciale non invia la richiesta');
    $('#gen-code').click();
    const code = $('#code-value').textContent, coupon = $('#coupon-value').textContent;
    assert.match(code, /^DTP-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    assert.match(coupon, /^SC-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    assert.ok($('#code-copy') && $('#coupon-copy'), '«Copia» per ciascun codice');
    assert.match($('#code-out').textContent, /Consegna i due codici al legale rappresentante/);
    const saved = JSON.parse(w.localStorage.getItem('dtp-demo-config-codes'))[code];
    assert.deepEqual(Object.keys(saved).sort(), ['at', 'funnels', 'qty'], 'il codice di configurazione contiene solo funnel, capability e quantità');
    assert.deepEqual(saved.qty, { [D.services[2].id]: D.services[2].step });
    const sc = JSON.parse(w.localStorage.getItem('dtp-demo-discount-codes'))[coupon];
    assert.equal(sc.pct, 8);
    assert.deepEqual(sc.qty, saved.qty, 'il codice sconto registra la configurazione per cui è rilasciato');
    assert.equal(sc.commerciale, 'Marco Rinaldi');
    setSconto('');
    $('#gen-code').click();
    assert.equal($('#coupon-value'), null, 'senza sconto nessun codice sconto');
  } finally { dom.window.close(); }
});

test('the legal representative restores the sales configuration, applies the discount code and concludes alone', async () => {
  const sales = setup({ role: 'com', query: '?cliente=Ottica%20Riviera%20S.r.l.' });
  let storage, code, coupon;
  try {
    sales.$('[data-act="inc"][data-i="0"]').click();
    sales.$('#sconto').value = '10';
    sales.$('#sconto').dispatchEvent(new sales.w.Event('input', { bubbles: true }));
    sales.$('#gen-code').click();
    code = sales.$('#code-value').textContent;
    coupon = sales.$('#coupon-value').textContent;
    storage = { 'dtp-demo-config-codes': sales.w.localStorage.getItem('dtp-demo-config-codes'), 'dtp-demo-discount-codes': sales.w.localStorage.getItem('dtp-demo-discount-codes') };
  } finally { sales.dom.window.close(); }

  const { w, $, dom, downloads, form, sendContract } = setup({ storage });
  try {
    const D = w.DTP;
    $('#coupon-in').value = coupon;
    $('#coupon-apply').click();
    assert.match($('#coupon-in-e').textContent, /carrello è vuoto/, 'prima la configurazione');
    $('#code-in').value = code;
    $('#code-apply').click();
    assert.match($('#cat').textContent, new RegExp('Configurazione ripristinata dal codice ' + code));
    assert.doesNotMatch($('#cat').textContent, /Ottica Riviera|Marco Rinaldi/);
    const full = D.price({ [D.services[0].id]: D.services[0].step });
    assert.ok($('#side').textContent.includes(D.eur(full.totale)), 'il codice di configurazione non porta lo sconto');
    $('#coupon-in').value = 'xx';
    $('#coupon-apply').click();
    assert.match($('#coupon-in-e').textContent, /SC-XXXX-XXXX/);
    $('#coupon-in').value = 'SC-ZZZZ-ZZZZ';
    $('#coupon-apply').click();
    assert.match($('#coupon-in-e').textContent, /non trovato/);
    $('#coupon-in').value = coupon.toLowerCase();
    $('#coupon-apply').click();
    assert.match($('.coupon-ok').textContent, new RegExp(coupon + ' · sconto 10% applicato'));
    assert.ok($('#coupon-rm'), '«Rimuovi»');
    const x = D.applySconto(full, 10);
    assert.match($('#side [data-testid="riga-codice-sconto"]').textContent, /Sconto 10%/);
    assert.ok($('#side [data-testid="riga-codice-sconto"]').textContent.includes(D.eur(x.totale.sconto)));
    assert.ok($('#side').textContent.includes(D.eur(x.totale.netto)));
    assert.match($('#confirm').textContent, new RegExp(D.eur(x.totale.netto).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    configure();
    function configure() { $('#confirm').click(); $('#acc-continue').click(); }
    assert.equal($('#s2').hidden, false);
    form();
    $('#dl').click();
    const text = await extract(downloads[0].blob, 'assisted-discount');
    assert.ok(text.includes('Sconto sul prezzo complessivo: 10%'));
    assert.ok(text.includes('Totale scontato, IVA esclusa: ' + D.eur(x.totale.netto)));
    downloads.length = 0;
    sendContract();
    $('#to-pay').click();
    assert.equal($('#spay').hidden, false, 'il legale rappresentante invia la richiesta e arriva al pagamento');
    assert.match($('#spay .kv li.disc').textContent, /Sconto 10%/);
  } finally { dom.window.close(); }
});

test('il codice sconto si applica solo alla configurazione per cui è stato rilasciato', () => {
  const coupons = { 'SC-AAAA-BBBB': { pct: 5, qty: { firma: 1000 }, commerciale: 'Marco Rinaldi', at: '2026-11-30T10:00:00Z' } };
  const { w, $, dom } = setup({ storage: { 'dtp-demo-discount-codes': JSON.stringify(coupons) } });
  try {
    const i = w.DTP.services.findIndex(s => s.id === 'firma');
    $(`[data-act="inc"][data-i="${i}"]`).click();
    $(`[data-act="inc"][data-i="${i}"]`).click();
    $('#coupon-in').value = 'SC-AAAA-BBBB';
    $('#coupon-apply').click();
    assert.match($('#coupon-in-e').textContent, /rilasciato per un’altra configurazione/);
    assert.equal($('.coupon-ok'), null);
    $(`[data-act="dec"][data-i="${i}"]`).click();
    $('#coupon-apply').click();
    assert.ok($('.coupon-ok'));
    $('#coupon-rm').click();
    assert.equal($('.coupon-ok'), null, '«Rimuovi» toglie lo sconto');
    assert.equal($('#side [data-testid="riga-codice-sconto"]'), null);
  } finally { dom.window.close(); }
});
test('changing the configuration after applying the discount code drops the discount with an explanation', () => {
  const coupons = { 'SC-AAAA-BBBB': { pct: 5, qty: { firma: 1000 }, commerciale: 'Marco Rinaldi', at: '2026-11-30T10:00:00Z' } };
  const codes = { 'DTP-AAAA-BBBB': { qty: { firma: 1000 }, at: '2026-11-30T10:00:00Z' } };
  const { w, $, dom, draft } = setup({ storage: { 'dtp-demo-config-codes': JSON.stringify(codes), 'dtp-demo-discount-codes': JSON.stringify(coupons) } });
  try {
    $('#code-in').value = 'DTP-AAAA-BBBB';
    $('#code-apply').click();
    $('#coupon-in').value = 'SC-AAAA-BBBB';
    $('#coupon-apply').click();
    assert.ok($('#side [data-testid="riga-codice-sconto"]'));
    $('[data-act="inc"][data-i="0"]').click();
    assert.equal($('#side [data-testid="riga-codice-sconto"]'), null);
    assert.equal($('.coupon-ok'), null);
    assert.match($('#cat').textContent, /lo sconto del 5% vale solo per quella configurazione/);
    assert.ok($('#side').textContent.includes(w.DTP.eur(w.DTP.price(draft().qty).totale)), 'totale senza sconto');
  } finally { dom.window.close(); }
});
test('da V-04, ?servizio=<id> apre la configurazione con il servizio alla quantità minima e i servizi richiesti', () => {
  const qty = $ => Object.fromEntries([...$('#side').querySelectorAll('.citems li')].map(li => [li.querySelector('strong').textContent, li.querySelector('small').textContent]));
  let t = setup({ query: '?servizio=doc', deps: { doc: ['cons'] } });
  try {
    const D = t.w.DTP, doc = D.byId('doc'), cons = D.byId('cons');
    assert.deepEqual(qty(t.$), {
      [doc.name]: D.num(doc.step) + ' unità × ' + D.unit2(doc.unit) + ' €',
      [cons.name]: D.num(cons.step) + ' unità × ' + D.unit2(cons.unit) + ' €',
    });
    assert.match(t.$('#cat').textContent, /Aggiunto Conservazione: è necessario per Document Composition/);
    assert.equal(t.$('[data-rm="cons"]'), null, 'il servizio richiesto non si toglie');
    assert.equal(t.$('#s1').hidden, false, 'si parte dalla configurazione');
  } finally { t.dom.window.close(); }

  for (const q of ['?servizio=sconosciuto', '?servizio=cert', '?servizio=fp', '?servizio=__proto__', '?servizio=', '']) {
    t = setup({ query: q });
    try { assert.equal(t.w.document.querySelectorAll('.citems li').length, 0, q || 'senza parametro'); } finally { t.dom.window.close(); }
  }

  // Un codice di configurazione inserito dopo sostituisce il carrello preselezionato.
  t = setup({ query: '?servizio=not' });
  let code;
  try {
    t.$('[data-rm="not"]').click();
    t.$('[data-act="inc"][data-i="0"]').click();
    t.$('#gen-code').click();
    code = t.$('#code-value').textContent;
    var storage = { 'dtp-demo-config-codes': t.w.localStorage.getItem('dtp-demo-config-codes') };
  } finally { t.dom.window.close(); }
  t = setup({ query: '?servizio=not', storage });
  try {
    assert.deepEqual(Object.keys(qty(t.$)), [t.w.DTP.byId('not').name]);
    t.$('#code-in').value = code;
    t.$('#code-apply').click();
    assert.deepEqual(Object.keys(qty(t.$)), [t.w.DTP.services[0].name]);
  } finally { t.dom.window.close(); }

  // Convive con la modalità assistita del commerciale.
  t = setup({ query: '?cliente=Azienda%20Demo&servizio=not', role: 'com' });
  try {
    assert.equal(t.$('#assist-band').hidden, false);
    assert.deepEqual(Object.keys(qty(t.$)), [t.w.DTP.byId('not').name]);
  } finally { t.dom.window.close(); }
});

test('riepilogo «Il tuo ordine»: nel passo 1 codice, «Acquista» e «Genera codice di configurazione»; codice mostrato una volta', () => {
  const { w, $, dom } = setup();
  try {
    const side = $('#side');
    assert.equal(side.querySelector('h2').textContent, 'Il tuo ordine');
    assert.doesNotMatch(w.document.body.textContent, /Il tuo carrello|Conferma la configurazione/);
    // Il campo del codice è nel riepilogo, sopra l'elenco dei servizi; non più in cima al passo 1.
    assert.ok(side.contains($('#code-restore')));
    assert.equal($('#s1').querySelector('#code-in'), null);
    assert.ok($('#code-restore').compareDocumentPosition($('#side-body')) & w.Node.DOCUMENT_POSITION_FOLLOWING);
    // Azioni sotto il totale, codice sotto i pulsanti.
    assert.ok($('#side-body .tot').compareDocumentPosition($('#side-actions')) & w.Node.DOCUMENT_POSITION_FOLLOWING);
    assert.ok($('#side-actions').compareDocumentPosition($('#code-out')) & w.Node.DOCUMENT_POSITION_FOLLOWING);
    assert.deepEqual([...$('#side-actions').querySelectorAll('button')].map(b => [b.id, b.textContent, b.className]),
      [['side-buy', 'Acquista', 'btn btn-p btn-lg'], ['side-gen', 'Genera codice di configurazione', 'btn btn-l']]);
    // Carrello vuoto: «Acquista» disabilitato in entrambe le posizioni, errore del codice nel riepilogo.
    assert.equal($('#side-buy').disabled, true);
    assert.equal($('#confirm').disabled, true);
    assert.equal($('#confirm').textContent, 'Acquista');
    $('#side-gen').click();
    assert.match($('#code-out').textContent, /Aggiungi almeno un funnel o una capability/);
    // In fondo al passo: «Acquista · € …» accanto a «Genera codice di configurazione».
    $('[data-act="inc"][data-i="2"]').click();
    assert.equal($('#confirm').textContent, 'Acquista · ' + w.DTP.eur(w.DTP.price({ [w.DTP.services[2].id]: w.DTP.services[2].step }).totale));
    assert.equal($('#gen-code').textContent, 'Genera codice di configurazione');
    // Il codice generato da qualunque pulsante compare una sola volta, nel riepilogo.
    for (const btn of ['#side-gen', '#gen-code']) {
      $(btn).click();
      assert.equal(w.document.querySelectorAll('#code-value').length, 1, btn);
      assert.ok(side.contains($('#code-value')), btn);
      assert.equal(w.document.activeElement.id, 'code-copy');
    }
    // Il ripristino dal riepilogo funziona come prima.
    const code = $('#code-value').textContent;
    $('[data-act="inc"][data-i="4"]').click();
    $('#code-in').value = code;
    $('#code-apply').click();
    assert.match($('#cat').textContent, new RegExp('Configurazione ripristinata dal codice ' + code));
    // I due campi del riepilogo: codice di configurazione e, sotto, codice sconto.
    assert.ok($('#code-restore').compareDocumentPosition($('#coupon-box')) & w.Node.DOCUMENT_POSITION_FOLLOWING);
    assert.ok($('#coupon-box').classList.contains('coupon'));
    // «Acquista» nel riepilogo porta all'accesso, come quello in fondo.
    assert.equal($('#side-buy').disabled, false);
    $('#side-buy').click();
    assert.equal($('#sacc').hidden, false);
    assert.equal($('#side').hidden, true, 'dopo il passo 1 il riepilogo non compare');
  } finally { dom.window.close(); }
});

test('modalità assistita: nessun «Acquista», né nel riepilogo né in fondo; «Genera codice» è il pulsante principale', () => {
  const { w, $, dom } = setup({ role: 'com', query: '?cliente=Prova' });
  try {
    assert.equal($('#confirm').hidden, true);
    assert.equal($('#side-buy').hidden, true);
    assert.equal($('#side-gen').className, 'btn btn-p btn-lg');
    assert.equal($('#gen-code').className, 'btn btn-p btn-lg');
    $('[data-act="inc"][data-i="2"]').click();
    $('#side-gen').click();
    assert.equal(w.document.querySelectorAll('#code-value').length, 1);
    assert.match($('#code-out').textContent, /ritrova funnel, capability e quantità/);
    assert.equal($('#coupon-box').hidden, true, 'il commerciale non inserisce codici sconto');
  } finally { dom.window.close(); }
});

test('«Seleziona tutto» porta ogni capability acquistabile almeno alla quantità minima, senza funnel né Prossimamente', () => {
  const { w, $, dom } = setup();
  try {
    const D = w.DTP, i = D.services.findIndex(s => s.id === 'not'), ver = D.services[i];
    for (let k = 0; k < 3; k++) $(`[data-act="inc"][data-i="${i}"]`).click();
    const btn = $('#select-all');
    assert.equal(btn.textContent, 'Seleziona tutto');
    assert.ok(btn.compareDocumentPosition($('#cat')) & w.Node.DOCUMENT_POSITION_FOLLOWING, 'sopra l\'elenco dei servizi');
    btn.click();
    const atteso = Object.fromEntries(D.services.map(s => [s.id, s.id === 'not' ? 3 * ver.step : s.step]));
    const outs = D.services.map((s, j) => $(`[data-act="inc"][data-i="${j}"]`).parentElement.querySelector('output').textContent);
    assert.deepEqual(outs, D.services.map(s => D.num(atteso[s.id])));
    assert.equal($('#side').querySelectorAll('.citems li').length, D.services.length, 'riepilogo aggiornato');
    /* Nessun funnel aggiunto: lo sconto funnel scatta dal riconoscimento automatico delle capability singole. */
    assert.equal($('#side').querySelectorAll('.fgroup').length, 0, 'nessun gruppo funnel');
    assert.ok($('#side [data-testid="riga-sconto-funnel"]'), 'sconto funnel riconosciuto in automatico');
    assert.ok(D.priceCart({ qty: atteso }).scontoFunnel > 0);
    assert.ok($('#side').textContent.includes(D.eur(D.priceCart({ qty: atteso }).totale)));
    assert.equal($('#confirm').textContent, 'Acquista · ' + D.eur(D.priceCart({ qty: atteso }).totale));
    for (const s of D.capabilities.filter(c => c.soon)) assert.ok(!$('#side').textContent.includes(s.name), s.name + ' non entra nel carrello');
    assert.equal(w.document.querySelectorAll('#cat .info').length, 0, 'nessuna dipendenza da segnalare');
    btn.click();
    assert.equal($(`[data-act="inc"][data-i="${i}"]`).parentElement.querySelector('output').textContent, D.num(3 * ver.step), 'un secondo clic non cambia nulla');
  } finally { dom.window.close(); }
});

test('«Seleziona tutto» dopo il codice sconto fa decadere lo sconto; il pulsante c\'è anche in modalità assistita', () => {
  const codes = { 'DTP-AAAA-BBBB': { qty: { firma: 1000 }, at: '2026-11-30T10:00:00Z' } };
  const coupons = { 'SC-AAAA-BBBB': { pct: 5, qty: { firma: 1000 }, commerciale: 'Marco Rinaldi', at: '2026-11-30T10:00:00Z' } };
  let t = setup({ storage: { 'dtp-demo-config-codes': JSON.stringify(codes), 'dtp-demo-discount-codes': JSON.stringify(coupons) } });
  try {
    t.$('#code-in').value = 'DTP-AAAA-BBBB';
    t.$('#code-apply').click();
    t.$('#coupon-in').value = 'SC-AAAA-BBBB';
    t.$('#coupon-apply').click();
    assert.ok(t.$('#side [data-testid="riga-codice-sconto"]'));
    t.$('#select-all').click();
    assert.equal(t.$('#side [data-testid="riga-codice-sconto"]'), null);
    assert.match(t.$('#cat').textContent, /lo sconto del 5% vale solo per quella configurazione/);
  } finally { t.dom.window.close(); }

  t = setup({ role: 'com' });
  try {
    t.$('#sconto').value = '8';
    t.$('#sconto').dispatchEvent(new t.w.Event('input', { bubbles: true }));
    t.$('#select-all').click();
    assert.equal(t.$('#side').querySelectorAll('.citems li').length, t.w.DTP.services.length);
    assert.ok(t.$('[data-testid="table-sconto"]'), 'in modalità assistita lo sconto del commerciale resta');
  } finally { t.dom.window.close(); }
});

test('accesso simulato (V-06): «Accedi» e «Registrati» tornano a V-02 con carrello e codici intatti e i dati precompilati, senza password', () => {
  const coupons = { 'SC-AAAA-BBBB': { pct: 5, qty: { firma: 1000 }, commerciale: 'Marco Rinaldi', at: '2026-11-30T10:00:00Z' } };
  const storage = { 'dtp-demo-discount-codes': JSON.stringify(coupons) };
  const a = setup({ account: false, storage });
  let session;
  try {
    const i = a.w.DTP.services.findIndex(s => s.id === 'firma');
    a.$(`[data-act="inc"][data-i="${i}"]`).click();
    a.$('#coupon-in').value = 'SC-AAAA-BBBB';
    a.$('#coupon-apply').click();
    a.$('#confirm').click();
    assert.equal(a.$('#sacc').hidden, false);
    assert.match(a.$('#sacc').textContent, /Hai già un account MyPoste Business.*Non hai ancora un account/);
    assert.equal(a.$('#acc-login').getAttribute('href'), 'vetrina-V06-accesso-postel.html');
    assert.equal(a.$('#acc-register').getAttribute('href'), 'vetrina-V06-accesso-postel.html#registrati');
    assert.match(a.$('#sacc').textContent, /Non sono richiesti SPID né CIE/);
    assert.equal(a.$('[data-step="3"]').disabled, true, 'senza account non si passa ai dati');
    session = a.sessionDump();
    assert.ok(session['dtp-demo-v02-bozza'], 'la bozza resta in sessionStorage');
  } finally { a.dom.window.close(); }

  // «Accedi»: account di esempio, password solo controllata.
  const v6 = external('vetrina-V06-accesso-postel.html', session);
  try {
    assert.equal(v6.$('.pv-head'), null, 'nessuna testata della vetrina');
    assert.ok(v6.$('.px-head .px-sim'));
    v6.submit('#pan-a');
    assert.match(v6.$('#a-pw-e').textContent, /password/);
    assert.equal(v6.nav.length, 0);
    v6.$('#a-pw').value = 'UnaPasswordQualsiasi9';
    v6.submit('#pan-a');
    assert.deepEqual(v6.nav, ['vetrina-V02-contratto.html']);
    session = v6.sessionDump();
    const acc = JSON.parse(session['dtp-demo-account']);
    assert.equal(acc.nome + ' ' + acc.cognome, 'Mario Rossi');
    assert.equal(acc.azienda.ragione, 'Azienda Demo S.r.l.');
    assert.doesNotMatch(JSON.stringify(session), /UnaPasswordQualsiasi9|"pw|password"/i, 'nessuna password salvata');
  } finally { v6.dom.window.close(); }

  const b = setup({ account: false, storage, session });
  try {
    assert.equal(b.$('#sacc').hidden, false, 'si torna al passo Accesso, stato B');
    assert.match(b.$('[data-testid="box-account"]').textContent, /Mario Rossi.*mario\.rossi@example\.com · Azienda Demo S\.r\.l\./);
    assert.ok(b.$('#acc-out'));
    assert.equal(b.draft().coupon.code, 'SC-AAAA-BBBB', 'codice sconto intatto');
    assert.deepEqual(b.draft().qty, { firma: 1000 }, 'carrello intatto');
    b.$('#acc-continue').click();
    assert.equal(b.$('#ragione').value, 'Azienda Demo S.r.l.');
    assert.equal(b.$('#cf').value, 'RSSMRA80A01H501U');
    // «Esci e usa un altro account»: si torna allo stato A e i dati dell'account escono dal modulo.
    b.$('[data-step="2"]').click();
    b.$('#acc-out').click();
    assert.match(b.$('#sacc').textContent, /Accedi o registrati per continuare/);
    assert.equal(b.w.sessionStorage.getItem('dtp-demo-account'), null);
    assert.equal(b.$('#ragione').value, '');
    session = b.sessionDump();
  } finally { b.dom.window.close(); }

  // «Registrati»: tutti i dati con controlli formali e presa visione dell'informativa.
  const r = external('vetrina-V06-accesso-postel.html', session, '#registrati');
  try {
    assert.equal(r.$('#pan-r').hidden, false);
    assert.equal(r.$('#pa-t').textContent, 'Crea il tuo account MyPoste Business');
    assert.match(r.$('#pan-r').textContent, /\[TESTO DA FORNIRE E APPROVARE A CURA DI POSTEL\]/);
    r.submit('#pan-r');
    assert.equal(r.$('#r-errsum').hidden, false);
    assert.equal(r.$('#r-piva').getAttribute('aria-invalid'), 'true');
    assert.equal(r.nav.length, 0);
    const reg = { ragione: 'Studio Prova S.r.l.', piva: '01234567890', sdi: 'ABC1234', sede: 'Via Prova 1, 20100 Milano', pec: 'studio@pec.example', nome: 'Anna', cognome: 'Verdi', cf: 'VRDNNA85M41F205X', tel: '+393331112222', email: 'anna.verdi@example.com' };
    for (const [k, v] of Object.entries(reg)) r.$('#r-' + k).value = v;
    r.$('#r-pw').value = r.$('#r-pw2').value = 'SegretaRegistrazione1';
    r.submit('#pan-r');
    assert.match(r.$('#r-privacy-e').textContent, /informativa/);
    r.$('#r-privacy').click();
    r.submit('#pan-r');
    assert.deepEqual(r.nav, ['vetrina-V02-contratto.html']);
    session = r.sessionDump();
    assert.doesNotMatch(JSON.stringify(session), /SegretaRegistrazione1/);
    assert.equal(r.$('#r-pw').value, '');
  } finally { r.dom.window.close(); }

  const c = setup({ account: false, storage, session });
  try {
    c.$('#acc-continue').click();
    for (const [k, v] of [['ragione', 'Studio Prova S.r.l.'], ['sdi', 'ABC1234'], ['pec', 'studio@pec.example'], ['nome', 'Anna'], ['email', 'anna.verdi@example.com']]) assert.equal(c.$('#' + k).value, v, k);
    assert.ok(c.$('label[for="sdi"] .prefill'), 'dopo la registrazione anche SdI arriva dall\'account');
  } finally { c.dom.window.close(); }
});

test('pagamento: «Paga ora» passa dal sistema di pagamento simulato (V-07) e torna con «Pagamento ricevuto»', () => {
  const a = setup();
  let session, f;
  try {
    a.configure([2]); a.form(); a.sendContract();
    a.$('#to-pay').click();
    const D = a.w.DTP, x = D.applySconto(D.price(a.draft().qty), 0);
    f = a.draft().invoice;
    assert.equal(f.imponibile, x.totale.netto);
    assert.equal(f.iva, Math.round(x.totale.netto * 22) / 100);
    const recap = a.$('[data-testid="recap-fattura"]').textContent;
    for (const t of ['Prima fattura · FT-0001', 'Componente variabile (1 capability)', 'Fee di attivazione', 'Canone mensile del tenant', 'Imponibile', 'IVA 22%', 'Totale da pagare', D.eur(f.totale), 'Composizione della prima fattura: [DA DEFINIRE]']) assert.ok(recap.includes(t), t);
    assert.match(a.$('#spay').textContent, /Verifiche superate/);
    assert.deepEqual([...a.w.document.querySelectorAll('#spay .choice b')].map(b => b.textContent), ['Paga ora', 'Paga dopo, con bonifico']);
    assert.equal(a.$('#pay-now').getAttribute('href'), 'vetrina-V07-pagamento-postel.html');
    a.$('#pay-now').click();
    session = a.sessionDump();
  } finally { a.dom.window.close(); }

  const p = external('vetrina-V07-pagamento-postel.html', session);
  try {
    assert.equal(p.$('#px-causale').textContent, 'DTP ' + f.ref + ' FT-0001', 'stessa causale di V-02');
    assert.equal(p.$('#px-invoice').textContent, 'FT-0001');
    assert.ok(p.$('#p-submit').textContent.startsWith('Paga '));
    p.$('#p-card').value = '1234';
    p.submit('#px-form');
    assert.match(p.$('#p-card-e').textContent, /16 cifre/);
    assert.equal(p.$('#esito').hidden, true);
    p.$('#p-card').value = '4000 0000 0000 0000';
    p.submit('#px-form');
    assert.equal(p.$('#esito').hidden, false);
    assert.match(p.$('#esito').textContent, /Pagamento riuscito/);
    session = p.sessionDump();
    assert.doesNotMatch(JSON.stringify(session), /4000 0000|4000000000000000/, 'nessun dato della carta salvato');
    assert.ok(JSON.parse(session['dtp-demo-v02-bozza']).paidAt);
  } finally { p.dom.window.close(); }

  const b = setup({ session });
  try {
    assert.equal(b.$('#done').hidden, false);
    const done = b.$('#done').textContent;
    assert.match(done, /Pagamento ricevuto/);
    for (const t of ['Richiesta inviata e verifiche superate', 'E-mail con l’esito e la prima fattura', 'Pagamento ricevuto', 'E-mail di conferma con contratto e attivazione dell’area clienti', 'Primo accesso', 'credenziali del tuo account MyPoste Business', 'direttamente nella homepage']) assert.ok(done.includes(t), t);
    assert.doesNotMatch(done, /fuori dalla piattaforma|password scelta/);
    assert.ok(b.$('[role="dialog"]'), 'dialogo di conferma');
    assert.match(b.$('#dlg-root').textContent, /abbiamo ricevuto il pagamento/);
  } finally { b.dom.window.close(); }

  const none = external('vetrina-V07-pagamento-postel.html', {});
  try { assert.equal(none.$('#px-missing').hidden, false); } finally { none.dom.window.close(); }
});

test('pagamento: «Paga dopo» mostra IBAN, causale, importo e termine di 60 giorni; la richiesta decaduta è dimostrabile', () => {
  const t = setup();
  try {
    t.configure([2]); t.form(); t.sendContract();
    t.$('#to-pay').click();
    t.$('input[name="pay"][value="dopo"]').click();
    t.$('#pay-later').click();
    const f = t.draft().invoice, iban = t.$('[data-testid="iban"]');
    assert.equal(t.$('#iban-v').textContent, '[IBAN POSTEL]');
    assert.equal(t.$('#causale-v').textContent, 'DTP ' + f.ref + ' FT-0001');
    assert.equal(t.$('#importo-v').textContent, t.w.DTP.eur(f.totale));
    assert.match(iban.textContent, /Beneficiario\s*Postel/);
    assert.equal(iban.querySelectorAll('button').length, 3, '«Copia» per IBAN, causale e importo');
    assert.match(t.$('#spay .deadline').textContent, /entro 60 giorni \(valore d'esempio\)/);
    assert.match(t.$('#spay').textContent, /Pagamento con bonifico/);
    t.$('#pay-change').click();
    assert.ok(t.$('input[name="pay"]'), '«Cambia modalità di pagamento» torna alla scelta');
    t.$('#pay-later').click();
    t.$('[data-vista="decaduta"]').click();
    const n = t.$('[data-testid="notice-decaduta"]');
    assert.ok(n.classList.contains('notice') && n.classList.contains('off-n'));
    assert.match(n.textContent, /Richiesta di attivazione decaduta/);
    assert.match(n.textContent, /entro 60 giorni \(valore d'esempio\)/);
    assert.match(n.textContent, new RegExp(f.ref));
    t.$('[data-vista="attesa"]').click();
    assert.ok(t.$('[data-testid="iban"]'));
  } finally { t.dom.window.close(); }
});
