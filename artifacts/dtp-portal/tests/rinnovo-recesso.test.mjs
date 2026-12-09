import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

/* Issue #55: rinnovo con due opzioni e recesso guidato in M5, con esiti in N e O2. */
const mockups = new URL('../public/mockups/', import.meta.url);
const src = f => readFileSync(new URL(f, mockups), 'utf8');
const KEY = 'dtp-demo-modifiche';
const M5 = 'cliente-M5-contratto.html';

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
  /* Testo con uno spazio tra i nodi, così etichette e valori adiacenti restano separati. */
  const words = el => { const out = []; const it = w.document.createTreeWalker(el, 4); while (it.nextNode()) out.push(it.currentNode.nodeValue); return out.join(' ').replace(/\s+/g, ' ').trim(); };
  const norm = t => t.replace(/\s+/g, ' ');
  const text = () => words(app);
  const buttons = label => [...app.querySelectorAll('button')].filter(b => b.textContent.trim() === label);
  /* Con una finestra aperta si usano i suoi pulsanti. */
  const click = label => { const dlg = app.querySelector('[role=dialog]'); const b = (dlg ? [...dlg.querySelectorAll('button')].filter(x => x.textContent.trim() === label) : [])[0] || buttons(label)[0]; assert.ok(b, 'pulsante «' + label + '»'); b.click(); };
  const pick = value => { const i = app.querySelector('input[type=radio][value="' + value + '"]'); assert.ok(i, 'opzione ' + value); i.checked = true; i.dispatchEvent(new w.Event('change')); };
  const box = id => { const el = app.querySelector('[data-testid="' + id + '"]'); return el ? words(el) : null; };
  return { w, app, text, buttons, click, pick, box, stored: () => w.localStorage.getItem(KEY) };
}

test('«Rinnova» apre la finestra con le due opzioni; senza scelta non si procede', () => {
  for (const role of ['lr', 'amm']) {
    const p = openPage(M5, role);
    p.click('Rinnova');
    const d = p.box('dlg-rinnovo');
    assert.ok(d, role);
    assert.match(d, /Rinnova alle stesse condizioni/);
    assert.match(d, /Cambia offerta/);
    assert.equal(p.app.querySelector('[data-testid="dlg-rinnovo"]').getAttribute('role'), 'dialog');
    p.click(role === 'lr' ? 'Firma e conferma il rinnovo' : 'Invia per approvazione');
    assert.match(p.text(), /Scegli se rinnovare alle stesse condizioni o cambiare offerta/);
    assert.equal(p.w.DTPModifiche.latest('rinnovo'), null);
    p.click('Annulla');
    assert.equal(p.box('dlg-rinnovo'), null);
  }
});

test('rinnovo alle stesse condizioni (LR): riepilogo, poteri verificati, firma e «Rinnovo confermato»', () => {
  const p = openPage(M5, 'lr');
  p.click('Procedi e firma');
  p.pick('stesse');
  const d = p.box('dlg-rinnovo');
  assert.match(d, /Capability e quantità del nuovo periodo/);
  assert.match(d, /Firma elettronica avanzata \(FEA\) ?come nel periodo in corso 20.000 670,82 €/);
  assert.match(d, /Nuovo periodo dal 1 mar 2027 al 29 feb 2028/);
  assert.match(d, /Durata ?12 mesi ?valore d’esempio/);
  assert.match(d, /Canone mensile del tenant ?1.590,13 € ?invariato · valore d’esempio/);
  assert.match(d, /Fee di attivazione ?non dovuta ?per il rinnovo/);
  assert.match(d, /Consumi ?a consumo ?ai prezzi degli scaglioni/);
  assert.doesNotMatch(d, /componente variabile|overage/i);
  assert.match(p.box('poteri-rinnovo'), /Poteri di rappresentanza verificati · esito simulato/);
  assert.match(p.box('accettazione-rinnovo'), /Nuova accettazione richiesta.*firma simulata.*verifica in automatico/);
  p.click('Firma e conferma il rinnovo');
  const e = p.box('esito-rinnovo');
  assert.match(e, /Rinnovo confermato · RM-015/);
  assert.match(e, /i consumi e gli scaglioni ripartono da zero e durata, fatturazione, quantità stimate e soglie sono aggiornate/);
  assert.match(e, /comunicata al commerciale/);
  assert.doesNotMatch(e, /controfirma/);
  const r = p.w.DTPModifiche.latest('rinnovo');
  assert.equal(r.state, 'done');
  assert.equal(r.signed.by, 'lr');
  assert.ok(r.powers && r.verified);
  assert.equal(r.data.opzione, 'stesse');
  p.click('Chiudi');
  assert.match(p.text(), /Decisione sul rinnovo Confermato nuovo periodo dal 1 mar 2027 al 29 feb 2028/);
  assert.match(p.text(), /RM-015 .*Rinnovo confermato/);
  assert.match(p.text(), /Atto di rinnovo RM-015/);
  assert.equal(p.buttons('Rinnovo confermato').length >= 1, true);
  /* Console: la decisione compare tra le pratiche con origine «Portale cliente». */
  const o2 = openPage('postel-O2-portafoglio.html', 'com', p.stored()).text();
  assert.match(o2, /RM-015 · Rinnovo del contratto alle stesse condizioni .*Portale cliente.*Rinnovo confermato · decisione comunicata al commerciale/);
  assert.match(openPage('cliente-N-notifiche.html', 'amm', p.stored()).text(), /Rinnovo confermato: RM-015/);
});

test('rinnovo con «Cambia offerta»: composizione con prezzo ricalcolato, senza riduzioni', () => {
  const p = openPage(M5, 'lr');
  p.click('Rinnova');
  p.pick('cambia');
  assert.match(p.box('dlg-rinnovo'), /Nuova composizione dell’offerta/);
  const less = p.app.querySelector('[aria-label="Togli 1.000 unità a Firma elettronica avanzata (FEA)"]');
  assert.ok(less.disabled, 'non si scende sotto la quantità in corso');
  p.click('Firma e conferma il rinnovo');
  assert.match(p.text(), /Aumenta almeno una quantità stimata/);
  p.app.querySelector('[aria-label="Aggiungi 1.000 unità a Firma elettronica avanzata (FEA)"]').click();
  p.app.querySelector('[aria-label="Aggiungi 1.000 unità a Firma elettronica avanzata (FEA)"]').click();
  const d = p.box('dlg-rinnovo');
  assert.match(d, /Firma elettronica avanzata \(FEA\) ?da 20.000 a 22.000 unità − ?22.000 ?\+ 703,56 €/);
  assert.match(d, /Canone mensile del tenant ?1.622,87 € ?periodo in corso 1.590,13 €/);
  assert.match(d, /Riduzione di capability o quantità: \[DA DEFINIRE\]/);
  p.click('Firma e conferma il rinnovo');
  const r = p.w.DTPModifiche.latest('rinnovo');
  assert.equal(r.what, 'Rinnovo del contratto con cambio dell’offerta');
  assert.equal(r.data.config.firma, 22000);
  assert.equal(r.amount, 1622.87, 'canone mensile del nuovo periodo');
  assert.match(r.detail, /Firma elettronica avanzata \(FEA\) da 20.000 a 22.000 \(quantità stimate\)/);
});

test('rinnovo dal DA: invio per approvazione, il LR approva e firma; il DA non firma', () => {
  const amm = openPage(M5, 'amm');
  amm.click('Rinnova');
  amm.pick('stesse');
  assert.equal(amm.box('poteri-rinnovo'), null);
  amm.click('Invia per approvazione');
  assert.match(amm.box('esito-rinnovo'), /Richiesta di rinnovo RM-015 inviata per approvazione/);
  amm.click('Chiudi');
  assert.match(amm.text(), /Richiesta di rinnovo creata/);
  let stored = amm.stored();
  assert.match(openPage('cliente-H-catalogo.html', 'lr', stored).text(), /Rinnovo da approvare Rinnovo del contratto alle stesse condizioni/);
  assert.match(openPage('cliente-N-notifiche.html', 'lr', stored).text(), /Rinnovo del contratto da approvare/);

  const lr = openPage(M5, 'lr', stored);
  const row = () => [...lr.app.querySelectorAll('[id^="richiesta-"]')].find(r => r.textContent.includes('RM-015'));
  [...row().querySelectorAll('button')].find(b => b.textContent.trim() === 'Approva').click();
  assert.equal(lr.w.DTPModifiche.get('RM-015').state, 'sign');
  stored = lr.stored();
  const amm2 = openPage(M5, 'amm', stored);
  assert.equal(amm2.buttons('Firma l\'atto di modifica').filter(b => b.closest('[id="richiesta-RM-015"]')).length, 0, 'il DA non firma il rinnovo');
  assert.equal(amm2.w.DTPModifiche.sign('RM-015', 'amm'), null);
  assert.match(amm2.text(), /RM-015 .*In attesa della firma di Paolo Ferretti/);
  [...row().querySelectorAll('button')].find(b => b.textContent.trim() === 'Firma il rinnovo').click();
  const r = lr.w.DTPModifiche.get('RM-015');
  assert.equal(r.state, 'done');
  assert.equal(r.signed.by, 'lr');
  assert.match(lr.text(), /RM-015 .*Rinnovo confermato.*Poteri di rappresentanza verificati · Firma verificata in automatico .*rinnovo confermato/);
});

test('recesso (LR): preavviso, data di efficacia, obblighi residui, effetti e comunicazione firmata', () => {
  const p = openPage(M5, 'lr');
  assert.match(p.text(), /Recesso dal contratto .*Preavviso: \[DA DEFINIRE\]/);
  p.click('Avvia il recesso');
  const d = p.box('dlg-recesso');
  assert.match(d, /Preavviso \[DA DEFINIRE\]/);
  assert.match(d, /Data di efficacia proposta 31 gen 2027 valore d’esempio · rispetta il preavviso/);
  assert.match(d, /Fattura FT-2026-11012 scadenza 30 nov 2026 Da pagare ?2.840,69 €/);
  assert.match(d, /Conguaglio finale in fattura dopo la data di efficacia · importo d’esempio Da emettere 480,00 €/);
  assert.match(d, /Disattivazione dei servizi dal 31 gen 2027/);
  assert.match(d, /Disattivazione delle utenze e del tenant/);
  assert.match(d, /Conservazione dei dati per 90 giorni \(valore d’esempio\), fino al 1 mag 2027, poi cancellazione/);
  assert.match(p.box('poteri-recesso'), /Poteri di rappresentanza verificati/);
  p.click('Firma la comunicazione di recesso');
  const e = p.box('esito-recesso');
  assert.match(e, /Recesso registrato · efficace dal 31 gen 2027/);
  assert.match(e, /firmata e verificata in automatico\./);
  assert.doesNotMatch(e, /controfirma/);
  assert.ok(p.buttons('Scarica la comunicazione di recesso').length);
  const r = p.w.DTPModifiche.latest('recesso');
  assert.equal(r.state, 'done');
  assert.equal(r.signed.by, 'lr');
  assert.ok(r.powers);
  p.click('Chiudi');
  /* M5: stato «Recesso registrato» con la comunicazione scaricabile; rinnovo e nuovo recesso non più disponibili. */
  assert.match(p.box('notice-recesso'), /Recesso registrato · efficace dal 31 gen 2027.*Scarica la comunicazione di recesso/);
  assert.equal(p.app.querySelector('#rinnovo'), null);
  assert.equal(p.buttons('Avvia il recesso').length, 0);
  assert.match(p.text(), /Comunicazione di recesso RM-015 ?Firmata da Paolo Ferretti/);
  p.click('Scarica la comunicazione di recesso');
  /* N e O2. */
  const stored = p.stored();
  for (const role of ['lr', 'amm']) assert.match(openPage('cliente-N-notifiche.html', role, stored).text(), /Recesso registrato · efficace dal 31 gen 2027/, role);
  for (const role of ['com', 'ops', 'cdg']) {
    const o2 = openPage('postel-O2-portafoglio.html', role, stored).text();
    assert.match(o2, /RM-015 · Recesso dal contratto efficace dal 31 gen 2027 .*Portale cliente.*Recesso · conguaglio da emettere/, role);
  }
});

test('selettore dimostrativo del recesso: contratto in corso, recesso registrato, cessato', () => {
  const p = openPage(M5, 'lr');
  assert.equal(p.box('notice-recesso'), null);
  assert.ok(p.app.querySelector('#rinnovo'));
  p.click('Recesso registrato');
  assert.match(p.box('notice-recesso'), /Recesso registrato · efficace dal 31 gen 2027/);
  assert.match(p.text(), /Data di efficacia 31 gen 2027 .*Data di cancellazione 1 mag 2027/);
  assert.match(p.text(), /Cosa puoi fare sul contratto/);
  p.click('Cessato');
  const n = p.app.querySelector('[data-testid="notice-recesso"]');
  assert.ok(n.classList.contains('off-n'));
  assert.match(p.box('notice-recesso'), /Contratto cessato dal 31 gen 2027 · servizi disattivati.*restano consultabili solo fatture e documenti/);
  assert.equal(n.querySelector('a').getAttribute('href'), 'cliente-M4-fatture.html');
  assert.doesNotMatch(p.text(), /Cosa puoi fare sul contratto|Scadenza e conservazione dei dati|Richieste di modifica/);
  assert.match(p.text(), /Documenti contrattuali/);
  assert.match(p.text(), /Servizi Disattivati dal 31 gen 2027, per recesso/);
  p.click('Contratto in corso');
  assert.equal(p.box('notice-recesso'), null);
  assert.match(p.text(), /Cosa puoi fare sul contratto/);
});

test('recesso dal DA: invio per approvazione; lo firma solo il LR', () => {
  const amm = openPage(M5, 'amm');
  amm.click('Contratto in corso');
  const btn = amm.app.querySelector('#azione-exit');
  assert.equal(btn.textContent.trim(), 'Invia per approvazione');
  btn.click();
  assert.equal(amm.box('poteri-recesso'), null);
  assert.equal(amm.buttons('Firma la comunicazione di recesso').length, 0);
  amm.click('Invia per approvazione');
  assert.match(amm.box('esito-recesso'), /Richiesta di recesso RM-015 inviata per approvazione/);
  amm.click('Chiudi');
  assert.match(amm.box('recesso-in-corso'), /Richiesta di recesso RM-015 · In approvazione del LR/);
  const M = amm.w.DTPModifiche;
  M.approve('RM-015');
  assert.equal(M.sign('RM-015', 'amm'), null);
  assert.equal(M.sign('RM-015', 'lr').state, 'done');
  assert.equal(M.stateOf(M.get('RM-015')).postel, 'Recesso · conguaglio da emettere');
  /* Il delegato operativo e il delegato tecnico non vedono il contratto né importi. */
  for (const role of ['op', 'tec']) {
    const t = openPage(M5, role).text();
    assert.doesNotMatch(t, /Recesso dal contratto|€/, role);
  }
  /* Operations non vede importi nelle pratiche di rinnovo e recesso. */
  const o2 = openPage('postel-O2-portafoglio.html', 'ops', amm.stored()).text();
  assert.match(o2, /RM-015 · Recesso dal contratto/);
  assert.doesNotMatch(o2, /RM-015[^€]{0,300}€/);
});

test('«Ripristina dati demo» azzera rinnovo e recesso', () => {
  const p = openPage(M5, 'lr');
  p.click('Rinnova'); p.pick('stesse'); p.click('Firma e conferma il rinnovo'); p.click('Chiudi');
  p.click('Avvia il recesso'); p.click('Firma la comunicazione di recesso'); p.click('Chiudi');
  assert.ok(p.stored());
  assert.ok(p.w.DTPAuth.DEMO_DATA_KEYS.includes(KEY));
  p.w.DTPAuth.resetDemoData();
  assert.equal(p.w.localStorage.getItem(KEY), null);
  const q = openPage(M5, 'lr');
  assert.equal(q.w.DTPModifiche.latest('rinnovo'), null);
  assert.equal(q.w.DTPModifiche.latest('recesso'), null);
  assert.equal(q.box('notice-recesso'), null);
});
