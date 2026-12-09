import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import vm from 'node:vm';
import { JSDOM } from 'jsdom';
/* Copia senza prototipi del contesto vm, per i confronti profondi. */
const plain = v => JSON.parse(JSON.stringify(v));

const mockups = new URL('../public/mockups/', import.meta.url);
const authSrc = readFileSync(new URL('dtp-auth.js', mockups), 'utf8');
const pageFiles = readdirSync(mockups).filter(f => f.endsWith('.html') && f !== 'index.html');
const html = Object.fromEntries(pageFiles.map(f => [f, readFileSync(new URL(f, mockups), 'utf8')]));

const H = 'cliente-H-catalogo.html', U = 'cliente-U-utenze.html';
const D0 = 'tecnico-D0-developer-portal.html', M1 = 'cliente-M1-panoramica.html';
const O1 = 'postel-O1-executive.html', O3 = 'postel-O3-operations.html', O4 = 'postel-O4-marginalita.html', O5 = 'postel-O5-scheda-cliente.html';
const ROLES = ['lr', 'amm', 'op', 'tec', 'com', 'ops', 'cdg'];

function memoryStorage() {
  const m = new Map();
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: k => { m.delete(k); }, dump: () => Object.fromEntries(m) };
}
/* Logica pura, senza DOM: stessi sorgenti delle pagine. */
function core(storages) {
  const ctx = storages || { sessionStorage: memoryStorage(), localStorage: memoryStorage() };
  ctx.globalThis = ctx;
  vm.runInNewContext(authSrc, ctx);
  return { A: ctx.DTPAuth, get session() { return ctx.sessionStorage; }, get local() { return ctx.localStorage; } };
}
/* Pagina reale in jsdom: modulo di sessione + script in linea, con la navigazione intercettata. */
function openPage(file, { role = null, legacy = false } = {}) {
  const dom = new JSDOM(html[file], { runScripts: 'outside-only', url: 'https://example.test/mockups/' + file });
  const w = dom.window;
  w.scrollTo = () => {};
  if (role) w.sessionStorage.setItem('dtp-demo-role', role);
  if (legacy) { w.sessionStorage.setItem('dtp-persona-cliente', 'lr'); w.sessionStorage.setItem('dtp-persona-postel', 'com'); }
  w.eval(authSrc);
  // Moduli condivisi caricati in testata dopo dtp-auth.js (es. il catalogo usato da H).
  for (const s of w.document.querySelectorAll('head > script[src]')) {
    const src = s.getAttribute('src');
    if (src !== 'dtp-auth.js') w.eval(readFileSync(new URL(src, mockups), 'utf8'));
  }
  const nav = [];
  w.DTPAuth._navigate = (url, replace) => { nav.push({ url, replace }); };
  for (const s of w.document.querySelectorAll('body > script:not([src])')) w.eval(s.textContent);
  const app = w.document.getElementById('app');
  return { w, nav, app, rendered: !!app && app.childElementCount > 0, text: app ? app.textContent : '' };
}
test('le sette credenziali demo portano ciascuna alla propria destinazione', () => {
  const expected = [
    ['LR', 'LR1', 'lr', H], ['DA', 'DA1', 'amm', H], ['DO', 'DO1', 'op', H], ['DT', 'DT1', 'tec', D0],
    ['C', 'C1', 'com', O1], ['O', 'O1', 'ops', O3], ['CDG', 'CDG1', 'cdg', O4],
  ];
  const { A } = core();
  assert.equal(A.ACCOUNTS.length, 7);
  for (const [user, password, role, dest] of expected) {
    const account = A.authenticate(user, password);
    assert.deepEqual({ ...account }, { user, role });
    assert.equal(A.destinationAfterLogin(role), dest, user);
    assert.ok(A.decide(dest, role).allow, 'la destinazione di ' + user + ' deve essere apribile');
  }
  assert.equal(A.authenticate(' lr ', 'LR1').role, 'lr', 'utente senza distinzione di maiuscole');
  for (const [u, p] of [['LR', 'lr1'], ['LR', 'DA1'], ['LR', ''], ['', ''], ['ADMIN', 'ADMIN1'], ['CDG', 'CDG'], ['O', 'O1 ']]) {
    assert.equal(A.authenticate(u, p), null, u + '/' + p);
  }
});

test('la sessione salva solo il ruolo, mai la password, e il logout ripulisce anche le vecchie chiavi', () => {
  const { A, session, local } = core();
  session.setItem('dtp-persona-cliente', 'amm');
  session.setItem('dtp-persona-postel', 'cdg');
  const account = A.authenticate('CDG', 'CDG1');
  assert.ok(A.login(account.role));
  assert.deepEqual(session.dump(), { 'dtp-demo-role': 'cdg' });
  assert.deepEqual(local.dump(), {});
  assert.equal(JSON.stringify([session.dump(), local.dump()]).includes('CDG1'), false);
  assert.equal(A.getRole(), 'cdg');
  assert.equal(A.login('root'), false);
  session.setItem('dtp-persona-postel', 'com');
  A.clearSession();
  assert.deepEqual(session.dump(), {});
  assert.equal(A.getRole(), null);
  session.setItem('dtp-demo-role', 'superuser');
  assert.equal(A.getRole(), null, 'un valore sconosciuto non è una sessione');
});

test('nessun primo setup: il LR al primo login entra in H e il collegamento diretto è rispettato', () => {
  const { A, local } = core();
  A.login('lr');
  assert.equal(A.homeFor('lr'), H);
  assert.equal(A.destinationAfterLogin('lr'), H, 'primo accesso: homepage H');
  assert.equal(A.destinationAfterLogin('lr', M1), M1, 'il collegamento diretto è rispettato');
  assert.equal(A.destinationAfterLogin('lr', D0), D0, 'anche verso il developer portal');
  assert.equal(A.destinationAfterLogin('lr', O1), H, 'next non ammesso: si torna in H');
  for (const f of [H, M1, U, 'cliente-N-notifiche.html', 'cliente-M5-contratto.html']) assert.ok(A.decide(f, 'lr').allow, f);
  assert.deepEqual(local.dump(), {}, 'il login non scrive nulla in localStorage');
  for (const f of ['cliente-PS01-delegati.html', 'cliente-PS02-soglie.html']) {
    assert.equal(A.PAGES[f], undefined, f + ' non esiste più');
    assert.equal(pageFiles.includes(f), false, f);
  }
  assert.equal('getSetup' in A || 'completeSetup' in A || 'markDelegates' in A || 'resetSetup' in A, false, 'nessuna funzione del primo setup');
});

test('il legale rappresentante accede alle aree di tutti gli altri ruoli del cliente, developer portal compreso', () => {
  const { A } = core();
  assert.deepEqual([...A.PAGES[D0].roles].sort(), ['lr', 'tec']);
  assert.ok(A.decide(D0, 'lr').allow, 'D0 aperto al LR');
  for (const f of pageFiles.filter(x => x.startsWith('cliente-') || x.startsWith('tecnico-'))) {
    assert.ok(A.decide(f, 'lr').allow, 'nessuna pagina del cliente esclude il LR: ' + f);
  }
  const d0 = openPage(D0, { role: 'lr' });
  assert.ok(d0.rendered);
  assert.ok(d0.text.includes('Paolo Ferretti') && d0.text.includes('Legale rappresentante'), 'D0 mostra l\'identità del LR');
  assert.ok(openPage(D0, { role: 'tec' }).text.includes('Andrea Colombo'));
  for (const f of pageFiles.filter(x => x.startsWith('cliente-'))) {
    assert.ok(openPage(f, { role: 'lr' }).app.querySelector('a[href="' + D0 + '"]'), f + ': il LR vede il collegamento al developer portal');
    for (const role of ['amm', 'op']) {
      assert.equal(openPage(f, { role }).app.querySelector('nav a[href="' + D0 + '"]'), null, f + ': ' + role + ' non vede il developer portal nel menu');
    }
  }
});

test('la tabella dei permessi coincide con le persone dichiarate in DC.mount', () => {
  const { A } = core();
  assert.deepEqual(Object.keys(A.PAGES).sort(), [...pageFiles].sort());
  for (const f of pageFiles) {
    const m = html[f].match(/DC\.mount\(Component, (\{.*\})\);/);
    if (!m) { assert.equal(A.PAGES[f].open, true, f + ' senza runtime deve essere pubblica'); continue; }
    const meta = JSON.parse(m[1]);
    if (meta.persona) assert.deepEqual([...A.PAGES[f].roles].sort(), [...meta.persona.options].sort(), f);
    else assert.deepEqual([...A.PAGES[f].roles].sort(), f === D0 ? ['lr', 'tec'] : [A.PAGES[f].roles[0]], f + ' senza persone');
  }
  assert.deepEqual(Object.keys(A.PAGES).filter(f => A.PAGES[f].open).sort(), ['vetrina-V01-catalogo.html', 'vetrina-V02-contratto.html', 'vetrina-V03-subentro.html', 'vetrina-V04-servizio.html', 'vetrina-V05-consulente.html', 'vetrina-V06-accesso-postel.html', 'vetrina-V07-pagamento-postel.html']);
});

test('guardia delle rotte: anonimi al login, ruoli non ammessi alla propria area, mai un cambio di ruolo', () => {
  const { A } = core();
  for (const f of pageFiles) {
    const page = A.PAGES[f];
    const anon = A.decide(f, null);
    if (page.open) { assert.ok(anon.allow, f); continue; }
    assert.deepEqual({ ...anon }, { allow: false, reason: 'anon', redirect: 'login' }, f);
    for (const role of ROLES) {
      const d = A.decide(f, role);
      const expected = page.roles.includes(role);
      assert.equal(d.allow, expected, f + ' / ' + role);
      if (!d.allow) {
        assert.equal(d.redirect, A.homeFor(role), f + ' / ' + role);
        assert.ok(A.decide(d.redirect, role).allow, 'nessun ciclo di reindirizzamenti: ' + f + ' / ' + role);
      }
    }
  }
  for (const staff of ['com', 'ops', 'cdg']) {
    for (const f of pageFiles.filter(x => x.startsWith('cliente-') || x.startsWith('tecnico-'))) {
      assert.equal(A.decide(f, staff).allow, false, 'lo staff Postel non entra nel portale cliente: ' + f);
    }
  }
  assert.equal(A.destinationAfterLogin('ops', O1), O3, 'next non ammesso: si torna alla propria area');
  assert.equal(A.destinationAfterLogin('com', O5), O5);
  assert.equal(A.destinationAfterLogin('com', 'https://evil.example/'), O1, 'next sconosciuto ignorato');
});

test('pagine reali: ogni ruolo vede la propria vista oppure viene reindirizzato senza che nulla sia disegnato', () => {
  const who = { lr: 'Paolo Ferretti', com: 'Marco Rinaldi', ops: 'Chiara Ferri', cdg: 'Elena Moretti', tec: 'Andrea Colombo' };
  const { A } = core();
  for (const f of pageFiles.filter(x => !A.PAGES[x].open)) {
    const anon = openPage(f);
    assert.equal(anon.rendered, false, f + ' anonimo');
    assert.deepEqual(anon.nav, [{ url: 'https://example.test/accesso?next=' + encodeURIComponent(f), replace: true }], f);
    for (const role of ROLES) {
      const p = openPage(f, { role, legacy: true });
      const d = A.decide(f, role);
      assert.equal(p.rendered, d.allow, f + ' / ' + role);
      assert.equal(p.w.sessionStorage.getItem('dtp-demo-role'), role, 'il ruolo non cambia: ' + f + ' / ' + role);
      if (!d.allow) {
        assert.deepEqual(p.nav, [{ url: 'https://example.test/mockups/' + d.redirect, replace: true }], f + ' / ' + role);
        continue;
      }
      assert.equal(p.nav.length, 0);
      assert.equal(p.app.querySelector('.dtp-projectbar'), null, f + ' barra separata rimossa');
      const home = p.app.querySelector('[data-testid="link-home"]');
      const logout = p.app.querySelector('[data-dtp-logout]');
      assert.equal(home.textContent, 'Workspace');
      assert.equal(home.getAttribute('href'), '../workspace');
      assert.equal(p.app.querySelectorAll('[data-dtp-logout]').length, 1);
      if (f.startsWith('postel-')) {
        const actions = p.app.querySelector('.dtp-sidebar-actions');
        assert.equal(actions.parentElement, p.app.querySelector('.dtp-sidenav'));
        assert.equal(actions.firstElementChild, home);
        assert.equal(actions.lastElementChild, logout);
      } else {
        /* Workspace sta nel gruppo dell'utente, a destra: Workspace, identità, Esci. */
        const header = p.app.querySelector('.dtp-header > div');
        const account = header.lastElementChild;
        assert.ok(account.classList.contains('dtp-client-account'), f);
        assert.equal(account.firstElementChild, home);
        assert.equal(account.lastElementChild, logout);
      }
      assert.ok(p.app.querySelector('[data-dtp-logout]'), f + ' ha Esci');
      assert.equal(p.app.querySelector('a.dtp-home').getAttribute('href'), '../workspace', f);
      assert.equal(p.app.querySelectorAll('.dtp-projectbar .dtp-chip').length, 0, f + ' senza selettore di persona');
      assert.doesNotMatch(p.text, /Anteprima per persona|strumento di progetto|anteprima di progetto/i, f);
      assert.doesNotMatch(p.text, /undefined/, f + ' / ' + role);
      if (who[role] && (f !== D0 || role === 'lr')) assert.ok(p.text.includes(who[role]), f + ' mostra ' + who[role] + ' per ' + role);
      for (const a of p.app.querySelectorAll('a[href$=".html"]')) {
        const target = a.getAttribute('href').split(/[?#]/)[0];
        if (!A.PAGES[target]) continue;
        assert.equal(a.hasAttribute('data-dtp-locked'), !A.decide(target, role).allow, f + ' / ' + role + ' -> ' + target);
      }
    }
  }
});

test('pagine reali: regole di business per ruolo restano quelle originali', () => {
  assert.ok(openPage(H, { role: 'lr' }).text.includes('Da decidere'));
  assert.equal(openPage(H, { role: 'amm' }).text.includes('Da decidere'), false);
  const op = openPage(H, { role: 'op' });
  assert.ok(op.text.includes('Le tue segnalazioni'));
  assert.equal(op.text.includes('Riepilogo della modifica'), false);
  assert.ok(openPage(H, { role: 'amm' }).text.includes('Riepilogo della modifica'));
  assert.ok(openPage('cliente-M4-fatture.html', { role: 'op' }).text.includes('non sono visibili per il delegato operativo'));
  const tec = openPage(M1, { role: 'tec' });
  assert.ok(tec.app.querySelector('a[href="' + D0 + '"]'), 'il delegato tecnico torna al developer portal');
  const o3com = openPage(O3, { role: 'com' });
  assert.ok(o3com.text.includes('Marco Rinaldi'));
  assert.ok(o3com.app.querySelector('a[href="' + O4 + '"]'));
  const o3ops = openPage(O3, { role: 'ops' });
  assert.equal(o3ops.app.querySelector('a[href="' + O4 + '"]'), null, 'Operations non ha il menu dei margini');
  assert.equal(o3ops.app.querySelector('a[href="' + O1 + '"]'), null);
});

test('O5 non apre più il portale cliente con un ruolo Postel', () => {
  for (const role of ['com', 'ops', 'cdg']) {
    const p = openPage(O5, { role });
    assert.ok(p.rendered);
    assert.equal(p.app.querySelectorAll('a[href^="cliente-"]').length, 0, role);
  }
  assert.equal(openPage(M1, { role: 'com' }).rendered, false);
});

test('logout: sessione e vecchie chiavi cancellate, ritorno al login, il tasto Indietro non riapre la pagina', () => {
  const p = openPage(H, { role: 'amm', legacy: true });
  assert.ok(p.rendered);
  p.app.querySelector('[data-dtp-logout]').dispatchEvent(new p.w.MouseEvent('click', { bubbles: true, cancelable: true }));
  assert.deepEqual(p.nav, [{ url: 'https://example.test/accesso', replace: true }]);
  assert.equal(p.w.sessionStorage.getItem('dtp-demo-role'), null);
  assert.equal(p.w.sessionStorage.getItem('dtp-persona-cliente'), null);
  assert.equal(p.w.sessionStorage.getItem('dtp-persona-postel'), null);

  const back = openPage(O1, { role: 'com' });
  back.w.sessionStorage.removeItem('dtp-demo-role');
  back.w.dispatchEvent(new back.w.Event('pageshow'));
  assert.equal(back.app.childElementCount, 0, 'il contenuto ripristinato viene rimosso');
  assert.equal(back.nav[0].url, 'https://example.test/accesso?next=' + encodeURIComponent(O1));
});

test('vetrina pubblica: aperta a tutti, con Accedi oppure ruolo e uscita', () => {
  for (const f of ['vetrina-V01-catalogo.html', 'vetrina-V02-contratto.html', 'vetrina-V03-subentro.html', 'vetrina-V04-servizio.html', 'vetrina-V05-consulente.html']) {
    const anon = openPage(f);
    assert.equal(anon.nav.length, 0, f);
    const bar = anon.w.document.querySelector('[data-dtp-publicbar]');
    assert.equal(bar.querySelector('[data-testid="link-login"]').href, 'https://example.test/accesso');
    assert.equal(bar.querySelector('[data-dtp-logout]'), null);

    const ops = openPage(f, { role: 'ops' });
    const b = ops.w.document.querySelector('[data-dtp-publicbar]');
    assert.equal(ops.nav.length, 0);
    assert.equal(b.querySelector('[data-testid="text-current-role"]').textContent, 'Operations');
    assert.equal(b.querySelector('[data-testid="link-my-area"]').href, 'https://example.test/mockups/' + O3);
    assert.equal(b.querySelector('[data-testid="link-home"]').href, 'https://example.test/workspace');
    assert.ok(b.querySelector('[data-dtp-logout]'));
  }
});

/* ---------- archiviazione bloccata: errore esplicito, nessun ripiego in memoria ---------- */
const quotaStorage = () => ({ ...memoryStorage(), setItem() { throw new Error('QuotaExceededError'); } });
const droppingStorage = () => ({ ...memoryStorage(), setItem() {} });
const isStorageErr = kind => err => err.name === 'DTPStorageError' && err.code === 'storage-unavailable' && err.storage === kind && /browser non consente/.test(err.message);

test('archiviazione bloccata: il login fallisce in modo esplicito e non resta alcuna sessione in memoria', () => {
  const variants = {
    'setItem solleva': () => ({ sessionStorage: quotaStorage(), localStorage: memoryStorage() }),
    'setItem non salva': () => ({ sessionStorage: droppingStorage(), localStorage: memoryStorage() }),
    'sessionStorage assente': () => ({ localStorage: memoryStorage() }),
    'accesso a sessionStorage negato': () => Object.defineProperty({ localStorage: memoryStorage() }, 'sessionStorage', { get() { throw new Error('SecurityError'); } }),
  };
  for (const [name, make] of Object.entries(variants)) {
    const { A } = core(make());
    assert.ok(A.authenticate('C', 'C1'), name);
    assert.throws(() => A.login('com'), isStorageErr('sessionStorage'), name);
    assert.equal(A.getRole(), null, name + ': nessuna sessione effimera');
    assert.equal(A.decide(O1, A.getRole()).redirect, 'login', name);
    assert.doesNotThrow(() => { A.setFlash('x'); A.clearSession(); A.resetDemoData(); }, name);
    assert.equal(A.takeFlash(), null, name);
    assert.equal(A.isStorageError(new Error('altro')), false);
  }
});

test('dati del cliente di esempio coerenti tra le pagine (canone, aggiornamento della stima in corso, spesa a consumo)', () => {
  const pages = {
    H: openPage(H, { role: 'lr' }),
    M1: openPage('cliente-M1-panoramica.html', { role: 'lr' }),
    M4: openPage('cliente-M4-fatture.html', { role: 'lr' }),
    M5: openPage('cliente-M5-contratto.html', { role: 'lr' }),
    O5: openPage(O5, { role: 'cdg' }),
  };
  /* Issue #75: offerta di sole capability con quantità stimate; canone mensile, consumi a scaglioni, nessun overage. */
  const D = pages.H.w.DTP, E = D.esempio, o = E.offerta();
  assert.equal(o.pacchetti.length, 0, 'nessun pacchetto riconosciuto nella configurazione del cliente di esempio');
  const sp = t => t.replace(/\s+/g, ' ');
  for (const p of Object.values(pages)) p.text = sp(p.text);
  const canone = sp(D.eur(o.canone)), maturato = sp(D.eur(E.consumoMaturato())), previsto = sp(D.eur(E.consumoPrevisto()));
  const stima = E.stimaInCorsoCanone(), fattura = E.fatturaMese();
  for (const name of ['H', 'M5', 'O5']) assert.ok(pages[name].text.includes(canone), name + ' canone mensile');
  for (const name of ['M1', 'O5']) assert.ok(pages[name].text.includes(maturato), name + ' spesa a consumo maturata');
  for (const name of ['H', 'M1', 'M4', 'O5']) assert.ok(pages[name].text.includes(previsto), name + ' spesa a consumo prevista');
  for (const name of ['H', 'O5']) assert.ok(pages[name].text.includes(sp(D.eur(stima.diff))), name + ' aggiornamento della stima in corso');
  assert.ok(pages.M4.text.includes(sp(D.eur(fattura.totale))), 'M4 fattura del periodo: canone e consumi del mese');
  assert.equal(Math.round((fattura.canone + fattura.consumi) * 100) / 100, fattura.totale);
  for (const [name, p] of Object.entries(pages)) {
    assert.ok(!/\b(Base|Medium|Pro|Enterprise)\b/.test(p.text), name + ' senza livelli di offerta');
    assert.ok(!/overage|componente variabile/i.test(p.text), name + ' senza overage né componente variabile');
  }
});

test('«Ripristina dati demo» azzera modifiche, codici, bozza di V-02, account simulato e subentro e toglie il vecchio stato del primo setup', () => {
  const c = core();
  c.local.setItem('dtp-demo-modifiche', '[]');
  c.local.setItem('dtp-demo-config-codes', '{}');
  c.local.setItem('dtp-demo-subentro', '{}');
  c.local.setItem('dtp-demo-lr-setup', JSON.stringify({ delegates: true, done: true }));
  c.local.setItem('dtp-demo-discount-codes', '{}');
  c.session.setItem('dtp-demo-v02-bozza', '{}');
  c.session.setItem('dtp-demo-account', '{}');
  c.session.setItem('dtp-demo-role', 'lr');
  c.A.resetDemoData();
  assert.deepEqual(c.local.dump(), {});
  assert.deepEqual(c.session.dump(), { 'dtp-demo-role': 'lr' }, 'bozza di V-02 e account simulato azzerati, la sessione demo resta');
  c.A.login('lr');
  assert.equal(c.A.destinationAfterLogin('lr'), H);
});

test('area pubblica: stessa testata a due livelli, V-01 con «Acquista» e «Contatta un consulente»', () => {
  const pub = ['vetrina-V01-catalogo.html', 'vetrina-V02-contratto.html', 'vetrina-V03-subentro.html', 'vetrina-V04-servizio.html', 'vetrina-V05-consulente.html'];
  for (const f of pub) {
    const { w } = openPage(f);
    const d = w.document;
    assert.ok(d.querySelector('.pv-util [data-dtp-publicbar]'), f + ': barra di sessione nel primo livello');
    assert.equal(d.querySelector('.pv-seg [aria-current]').textContent, 'Imprese', f);
    assert.ok(d.querySelector('.pv-util-r a[href="vetrina-V05-consulente.html"]'), f + ': «Contatta un consulente» in testata');
    assert.equal(d.querySelector('.pv-menu a[aria-current="page"]').getAttribute('href'), 'vetrina-V01-catalogo.html', f);
    assert.equal(d.querySelectorAll('.pv-menu a').length, 1, f + ': le altre voci del menu non sono navigabili');
    assert.ok(d.querySelector('.pv-toggle[aria-controls="pv-menu"]'), f);
    assert.equal(d.querySelector('header.top'), null, f + ': nessuna testata precedente');
  }
  const crumb = f => [...openPage(f).w.document.querySelectorAll('.pv-crumb li')].map(li => li.textContent);
  assert.deepEqual(crumb('vetrina-V02-contratto.html'), ['Digital Trust Platform', 'Attivazione']);
  assert.deepEqual(crumb('vetrina-V03-subentro.html'), ['Digital Trust Platform', 'Subentro del legale rappresentante']);

  const v01 = html['vetrina-V01-catalogo.html'] + readFileSync(new URL('vetrina-V01.js', mockups), 'utf8');
  assert.doesNotMatch(v01, /Attivazione servizio|Parla con un commerciale/);
  const { w } = openPage('vetrina-V01-catalogo.html');
  const hero = w.document.querySelector('.pv-hero');
  assert.equal(hero.querySelector('img').getAttribute('src'), 'img/dtp-hero.svg');
  assert.deepEqual([...hero.querySelectorAll('.pv-cta a')].map(a => [a.textContent, a.getAttribute('href')]),
    [['Acquista', 'vetrina-V02-contratto.html'], ['Contatta un consulente', 'vetrina-V05-consulente.html']]);
  assert.deepEqual([...w.document.querySelectorAll('#contatti a.btn')].map(a => a.textContent), ['Acquista', 'Contatta un consulente']);
  assert.equal(w.document.querySelectorAll('.pv-how li').length, 4);
  assert.match(w.document.body.textContent, /Prototipo dimostrativo\./);
});

test('U-02: niente più deleghe rinviate, i delegati di esempio sono nei loro gruppi', () => {
  const lr = openPage(U, { role: 'lr' });
  const group = k => lr.app.querySelector('[data-testid="group-' + k + '"]').textContent;
  for (const [k, name] of [['amm', 'Giulia Marchetti'], ['op', 'Davide Sala'], ['tec', 'Andrea Colombo']]) {
    assert.match(group(k), new RegExp(name), k);
    assert.match(group(k), /Attivo/, k);
  }
  assert.doesNotMatch(lr.text, /Da configurare|rinviata|primo setup/);
  assert.doesNotMatch(html[U], /getSetup|deferred/);
});
