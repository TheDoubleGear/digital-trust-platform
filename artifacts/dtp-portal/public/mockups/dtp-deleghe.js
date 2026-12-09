/* Delegati del cliente di esempio (Assicurazioni Aurora S.p.A.), condivisi tra U-02 e M1-07.
   Il legale rappresentante è unico e ha sempre tutte le funzioni; per ciascun tipo di delega (amministrativa,
   operativa, tecnica) si possono nominare più delegati, solo da «Utenze e deleghe» (U).
   Deleghe gerarchiche: il legale rappresentante nomina e modifica i poteri di tutti i delegati, il delegato
   amministrativo dei soli delegati operativi e tecnici, il delegato operativo dei soli delegati tecnici.
   Sostituzione e revoca restano al legale rappresentante: hanno una data di efficacia (oggi o una data futura) e generano
   un atto firmato da lui (firma simulata e verificata in automatico). Alla data di efficacia il delegato uscente passa tra
   i «Delegati revocati» e i suoi avvisi vanno al legale rappresentante, oppure al subentrante dopo la sua accettazione.
   Il nuovo delegato resta «Invito in attesa» finché non accetta l'atto di delega (fuori dal prototipo).
   Dati dimostrativi salvati in localStorage "dtp-demo-deleghe" di questo browser; «Ripristina dati demo»
   li riporta ai delegati di esempio. Se il browser non consente di salvare, lo stato vive solo nella pagina aperta. */
(function (root) {
  'use strict';

  var KEY = 'dtp-demo-deleghe';
  var ORDER = ['amm', 'op', 'tec'];
  var TYPES = {
    amm: { label: 'Amministrativo', one: 'delegato amministrativo', many: 'delegati amministrativi', group: 'Delegati amministrativi', short: 'amministrativa',
      scope: 'Acquisti, soglie, consumi, fatture e pagamenti; avvio delle modifiche dell’offerta e firma dell’atto dopo l’approvazione del legale rappresentante; nomina e modifica dei poteri dei delegati operativi e tecnici.' },
    op: { label: 'Operativo', one: 'delegato operativo', many: 'delegati operativi', group: 'Delegati operativi', short: 'operativa',
      scope: 'Configurazione di servizi e journey; consumi in quantità; nomina e modifica dei poteri dei delegati tecnici.' },
    tec: { label: 'Tecnico', one: 'delegato tecnico', many: 'delegati tecnici', group: 'Delegati tecnici', short: 'tecnica',
      scope: 'Developer portal: API, SDK, sandbox, collaudo; consumi in quantità.' }
  };
  /* Tipi che ciascun ruolo può nominare e di cui può modificare i poteri. */
  var CAN = { lr: ['amm', 'op', 'tec'], amm: ['op', 'tec'], op: ['tec'] };
  /* Funzioni attribuibili per tipo di delega. Chi può nominare un tipo (deleghe gerarchiche) gli attribuisce tutte
     le funzioni proprie di quel tipo. Un eventuale limite «non oltre le proprie funzioni» è [DA DEFINIRE]. */
  var FUNCS = {
    amm: [['acquisti', 'Acquisti, modifiche dell’offerta e aggiornamenti delle stime'], ['soglie', 'Gestione soglie e stime, destinatari delle notifiche'], ['fatture', 'Consumi, fatture e pagamenti']],
    op: [['journey', 'Configurazione di servizi e journey'], ['consumi', 'Consumi in quantità'], ['nomina-tec', 'Nomina e modifica dei poteri dei delegati tecnici']],
    tec: [['api', 'Developer portal: API, SDK, sandbox, collaudo'], ['consumi', 'Consumi in quantità']]
  };
  /* Avvisi di M1-07 per tipo di delega: ai delegati tecnici non ne arrivano. */
  var ALERTS = { amm: 'tutte le soglie, ordini, fatture', op: 'solo avvisi sui consumi: soglie critiche e superamento della stima, in unità' };
  var PEOPLE = {
    lr: { name: 'Paolo Ferretti' },
    amm: { name: 'Giulia Marchetti' },
    op: { name: 'Davide Sala' }
  };
  var MESI = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];
  function at(y, mo, d, h, m) { return new Date(y, mo - 1, d, h || 0, m || 0).getTime(); }
  function full(ts) { var d = new Date(ts); return d.getDate() + ' ' + MESI[d.getMonth()] + ' ' + d.getFullYear(); }

  /* Delegati di esempio: due amministrativi (uno con invito in attesa), due operativi, un tecnico. */
  function base() {
    return [
      { id: 'gm', key: 'amm', nome: 'Giulia', cognome: 'Marchetti', email: 'g.marchetti@aurora.example', state: 'active', g: 'f',
        nominated: at(2026, 3, 2, 12, 0), act: 'atto firmato il 2 mar, accettato il 2 mar', last: 'oggi' },
      { id: 'lb', key: 'amm', nome: 'Laura', cognome: 'Bianchi', email: 'l.bianchi@aurora.example', state: 'invited', g: 'f',
        nominated: at(2026, 11, 28, 10, 20), invited: at(2026, 11, 28, 10, 20), by: 'Paolo Ferretti', signed: { by: 'Paolo Ferretti', at: at(2026, 11, 28, 10, 20) } },
      { id: 'ds', key: 'op', nome: 'Davide', cognome: 'Sala', email: 'd.sala@aurora.example', state: 'active', g: 'm',
        nominated: at(2026, 3, 2, 12, 0), act: 'atto firmato il 2 mar, accettato il 3 mar', last: 'ieri' },
      { id: 'sg', key: 'op', nome: 'Stefano', cognome: 'Galli', email: 's.galli@aurora.example', state: 'active', g: 'm',
        nominated: at(2026, 9, 14, 11, 0), act: 'atto firmato il 14 set, accettato il 15 set', last: '26 nov 2026' },
      { id: 'ac', key: 'tec', nome: 'Andrea', cognome: 'Colombo', email: 'a.colombo@aurora.example', state: 'active', g: 'm',
        nominated: at(2026, 3, 10, 10, 15), act: 'atto firmato il 10 mar, accettato l’11 mar', last: 'oggi' }
    ];
  }
  /* Attività di esempio legate ai delegati, per il registro di U. */
  var BASE_EVENTS = [
    { ts: at(2026, 11, 28, 10, 20), who: 'Paolo Ferretti', what: 'ha nominato Laura Bianchi delegato amministrativo e firmato l’atto di delega' },
    { ts: at(2026, 9, 15, 9, 30), who: 'Stefano Galli', what: 'ha firmato l’accettazione della delega operativa' },
    { ts: at(2026, 9, 14, 11, 0), who: 'Paolo Ferretti', what: 'ha nominato Stefano Galli delegato operativo' }
  ];

  function storage() {
    try { var s = root.localStorage; if (s && typeof s.getItem === 'function') return s; } catch (e) {}
    return null;
  }
  var memory = null;
  function load() {
    if (memory) return memory;
    var s = storage(), v = null;
    if (s) { try { v = JSON.parse(s.getItem(KEY) || 'null'); } catch (e) { v = null; } }
    memory = v && typeof v === 'object' && Array.isArray(v.list) ? v : { list: base(), events: [] };
    if (!Array.isArray(memory.events)) memory.events = [];
    if (!Array.isArray(memory.notices)) memory.notices = [];
    sweep(Date.now());
    return memory;
  }
  function save(v) {
    memory = v;
    var s = storage();
    if (s) { try { s.setItem(KEY, JSON.stringify(v)); } catch (e) {} }
  }
  function copy(x) { return JSON.parse(JSON.stringify(x)); }
  function str(x) { return String(x == null ? '' : x).trim(); }
  function nameOf(d) { return d.nome + ' ' + d.cognome; }

  function list() { return copy(load().list); }
  /* Delegati in carica (attivi o con invito in attesa): esclusi quelli revocati o sostituiti. */
  function current() { return list().filter(function (d) { return d.state !== 'revoked'; }); }
  function revoked() { return list().filter(function (d) { return d.state === 'revoked'; }); }
  function byType(key) { return current().filter(function (d) { return d.key === key; }); }
  function active() { return list().filter(function (d) { return d.state === 'active'; }); }
  function events() { return BASE_EVENTS.concat(copy(load().events)); }
  function canNominate(role, key) { return (CAN[role] || []).indexOf(key) >= 0; }
  function nominable(role) { return (CAN[role] || []).slice(); }
  /* Funzioni del tipo di delega che chi può nominare quel tipo attribuisce. */
  function funcsFor(role, key) {
    if (!canNominate(role, key)) return [];
    return (FUNCS[key] || []).map(function (f) { return { id: f[0], label: f[1] }; });
  }
  function funcIds(role, key) { return funcsFor(role, key).map(function (f) { return f.id; }); }

  /* Controlli formali della nomina. Restituisce un oggetto con un messaggio per ogni campo non valido. */
  var CF = /^[A-Z]{6}[0-9LMNPQRSTUV]{2}[ABCDEHLMPRST][0-9LMNPQRSTUV]{2}[A-Z][0-9LMNPQRSTUV]{3}[A-Z]$/;
  function validate(role, o) {
    o = o || {};
    var err = {}, key = o.key, email = str(o.email).toLowerCase(), cf = str(o.cf).toUpperCase();
    if (!canNominate(role, key)) err.key = 'Scegli un tipo di delega che puoi nominare.';
    if (!str(o.nome)) err.nome = 'Inserisci il nome.';
    if (!str(o.cognome)) err.cognome = 'Inserisci il cognome.';
    if (!email) err.email = 'Inserisci l’e-mail aziendale.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) err.email = 'Inserisci un indirizzo e-mail valido, ad esempio nome@azienda.it.';
    else if (load().list.some(function (d) { return d.state !== 'revoked' && d.email.toLowerCase() === email; }) || email === 'p.ferretti@aurora.example') err.email = 'Questo indirizzo è già associato a un’utenza del portale.';
    if (!cf) err.cf = 'Inserisci il codice fiscale.';
    else if (!CF.test(cf)) err.cf = 'Il codice fiscale deve avere 16 caratteri nel formato corretto, ad esempio RSSMRA80A01H501U.';
    if (!err.key) {
      var allowed = funcIds(role, key);
      var funcs = (o.funcs || []).filter(function (f) { return allowed.indexOf(f) >= 0; });
      if (!funcs.length) err.funcs = 'Seleziona almeno una funzione da attribuire.';
    }
    return err;
  }

  /* Nomina: il delegato compare nel suo gruppo come «Invito in attesa» e la nomina va nel registro.
     Quando nomina il legale rappresentante, firma lui l'atto di delega generato dalla piattaforma (RF-C29, PA-20):
     la firma è simulata e verificata in automatico. Quando nomina un delegato, il firmatario è [DA DEFINIRE]. */
  function nominate(role, o, now) {
    var err = validate(role, o);
    if (Object.keys(err).length) return { ok: false, errors: err };
    var cur = load(), ts = now || Date.now();
    var allowed = funcIds(role, o.key);
    var d = { id: 'n' + ts.toString(36) + cur.list.length, key: o.key, nome: str(o.nome), cognome: str(o.cognome), email: str(o.email).toLowerCase(),
      cf: str(o.cf).toUpperCase(), state: 'invited', nominated: ts, invited: ts, by: PEOPLE[role].name,
      funcs: (o.funcs || []).filter(function (f) { return allowed.indexOf(f) >= 0; }) };
    if (role === 'lr') d.signed = { by: PEOPLE.lr.name, at: ts };
    var next = copy(cur);
    next.list.push(d);
    if (role === 'lr') {
      next.events.push({ ts: ts, who: PEOPLE.lr.name, what: 'ha nominato ' + nameOf(d) + ' ' + TYPES[o.key].one + ' e firmato l’atto di delega' });
      next.events.push({ ts: ts + 1, who: 'Piattaforma', what: 'ha verificato in automatico la firma dell’atto di delega di ' + nameOf(d) + ': esito positivo' });
    } else {
      next.events.push({ ts: ts, who: PEOPLE[role].name, what: 'ha nominato ' + nameOf(d) + ' ' + TYPES[o.key].one + ' e inviato l’invito' });
    }
    save(next);
    return { ok: true, delegate: copy(d) };
  }
  function find(id) { var l = load().list; for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return null; }
  /* Reinvio e annullamento dell'invito: a chi può nominare quel tipo di delega. */
  function resend(role, id, now) {
    var d = find(id);
    if (!d || d.state !== 'invited' || !canNominate(role, d.key)) return false;
    var next = copy(load()), ts = now || Date.now();
    next.list.forEach(function (x) { if (x.id === id) x.invited = ts; });
    next.events.push({ ts: ts, who: PEOPLE[role].name, what: 'ha reinviato l’invito a ' + nameOf(d) + ' (' + TYPES[d.key].one + ')' });
    save(next);
    return true;
  }
  function cancel(role, id, now) {
    var d = find(id);
    if (!d || d.state !== 'invited' || !canNominate(role, d.key)) return false;
    var next = copy(load()), ts = now || Date.now();
    next.list = next.list.filter(function (x) { return x.id !== id; });
    next.events.push({ ts: ts, who: PEOPLE[role].name, what: 'ha annullato l’invito a ' + nameOf(d) + ' (' + TYPES[d.key].one + ')' });
    save(next);
    return true;
  }
  /* Accettazione dell'atto da parte del delegato (azione dimostrativa sull'invito in attesa): la delega diventa attiva
     e il legale rappresentante riceve in N «Delega attivata». */
  function accept(role, id, now) {
    var d = find(id);
    if (!d || d.state !== 'invited' || !canNominate(role, d.key)) return false;
    var next = copy(load()), ts = now || Date.now();
    next.list.forEach(function (x) {
      if (x.id !== id) return;
      x.state = 'active'; x.accepted = ts; x.last = 'non ancora effettuato';
      x.act = (x.signed ? 'atto firmato da ' + x.signed.by + ' il ' + short(x.signed.at) : 'atto generato il ' + short(x.nominated) + ' · firmatario [DA DEFINIRE]') + ', accettato il ' + short(ts);
    });
    next.events.push({ ts: ts, who: nameOf(d), what: 'ha accettato l’atto di delega: la delega ' + TYPES[d.key].short + ' è attiva' });
    save(next);
    return true;
  }
  function activated() { return list().filter(function (d) { return d.accepted; }); }
  function short(ts) { var x = full(ts).split(' '); return x[0] + ' ' + x[1]; }
  /* Modifica dei poteri di un delegato attivo, con l'atto di modifica: se modifica il legale rappresentante firma lui l'atto;
     se modifica un delegato, il firmatario è [DA DEFINIRE]. */
  function editPowers(role, id, now) {
    var d = find(id);
    if (!d || d.state !== 'active' || !canNominate(role, d.key)) return false;
    var next = copy(load()), ts = now || Date.now();
    next.list.forEach(function (x) { if (x.id === id) x.edited = { ts: ts, who: PEOPLE[role].name, lr: role === 'lr' }; });
    next.events.push({ ts: ts, who: PEOPLE[role].name, what: 'ha modificato i poteri della delega ' + TYPES[d.key].short + ' di ' + nameOf(d) + ' e firmato l’atto di modifica' });
    save(next);
    return true;
  }


  /* ---- Revoca e sostituzione con data di efficacia (solo legale rappresentante) ---- */
  function day(ts) { var d = new Date(ts); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  /* Data nel formato del campo «Data di efficacia» (AAAA-MM-GG). */
  function iso(ts) { var d = new Date(ts); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parseDay(v) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str(v));
    if (!m) return null;
    var d = new Date(+m[1], +m[2] - 1, +m[3]);
    return d.getMonth() === +m[2] - 1 && d.getDate() === +m[3] ? d.getTime() : null;
  }
  function checkEff(v, now) {
    var eff = parseDay(v);
    if (eff == null) return { err: 'Inserisci la data di efficacia.' };
    if (eff < day(now)) return { err: 'La data di efficacia non può essere precedente a oggi.' };
    return { eff: eff };
  }
  function canRevoke(role, d) { return role === 'lr' && !!d && d.state === 'active' && !d.planned; }
  /* Impatti mostrati nella finestra: funzioni del tipo di delega e avvisi di cui il delegato è destinatario in M1-07. */
  function impacts(id) {
    var d = find(id);
    if (!d) return null;
    var ids = d.funcs && d.funcs.length ? d.funcs : FUNCS[d.key].map(function (f) { return f[0]; });
    return {
      funcs: FUNCS[d.key].filter(function (f) { return ids.indexOf(f[0]) >= 0; }).map(function (f) { return f[1]; }),
      alerts: ALERTS[d.key] || ''
    };
  }
  function notice(next, ts, title, text) { next.notices.push({ ts: ts, title: title, text: text }); }
  /* Applica la revoca o la sostituzione programmata di un delegato (stato già copiato in next). */
  function applyIn(next, d, ts) {
    var p = d.planned, succ = null;
    if (!p) return;
    if (p.successor) next.list.forEach(function (x) { if (x.id === p.successor) succ = x; });
    d.state = 'revoked';
    d.revoked = { kind: p.kind, eff: p.eff, signed: p.signed, successor: succ ? succ.id : null, successorName: succ ? nameOf(succ) : (p.successorName || null) };
    delete d.planned;
    var to = succ && succ.state === 'active' ? nameOf(succ) : PEOPLE.lr.name + (succ ? ' fino all’accettazione di ' + nameOf(succ) : '');
    if (p.kind === 'sostituzione') {
      next.events.push({ ts: ts, who: 'Piattaforma', what: 'ha applicato la sostituzione di ' + nameOf(d) + ' con ' + d.revoked.successorName + ', efficace dal ' + full(p.eff) + ': funzioni e avvisi assegnati a ' + to });
      notice(next, ts, 'Delega sostituita: ' + nameOf(d) + ' → ' + d.revoked.successorName,
        'Dal ' + full(p.eff) + ' la delega ' + TYPES[d.key].short + ' di ' + nameOf(d) + ' non è più attiva. Funzioni e avvisi sono assegnati a ' + to + '.');
    } else {
      next.events.push({ ts: ts, who: 'Piattaforma', what: 'ha disattivato la delega ' + TYPES[d.key].short + ' di ' + nameOf(d) + ', revoca efficace dal ' + full(p.eff) + ': funzioni e avvisi assegnati a ' + PEOPLE.lr.name });
      notice(next, ts, 'Delega revocata: ' + nameOf(d),
        'Dal ' + full(p.eff) + ' la delega ' + TYPES[d.key].short + ' di ' + nameOf(d) + ' non è più attiva. Funzioni e avvisi passano a ' + PEOPLE.lr.name + '.');
    }
  }
  /* Alla data di efficacia la piattaforma applica le revoche e le sostituzioni programmate. */
  function sweep(now) {
    var cur = memory, today = day(now), due = cur.list.some(function (d) { return d.planned && d.planned.eff <= today; });
    if (!due) return;
    cur.list.forEach(function (d) { if (d.planned && d.planned.eff <= today) applyIn(cur, d, now); });
    save(cur);
  }
  function plan(next, d, kind, eff, ts, succ) {
    var signed = { by: PEOPLE.lr.name, at: ts };
    var target = null;
    next.list.forEach(function (x) { if (x.id === d.id) target = x; });
    target.planned = { kind: kind, eff: eff, signed: signed, successor: succ ? succ.id : null, successorName: succ ? nameOf(succ) : null };
    var future = eff > day(ts);
    var noun = kind === 'sostituzione' ? 'sostituzione' : 'revoca';
    next.events.push({ ts: ts, who: PEOPLE.lr.name,
      what: (kind === 'sostituzione' ? 'ha sostituito ' + nameOf(d) + ' (' + TYPES[d.key].one + ') con ' + nameOf(succ) : 'ha revocato la delega ' + TYPES[d.key].short + ' di ' + nameOf(d)) +
        ', con efficacia dal ' + full(eff) + ', e firmato l’atto di ' + noun,
      summary: noun + ' di un ' + TYPES[d.key].one });
    next.events.push({ ts: ts + 1, who: 'Piattaforma', what: 'ha verificato in automatico la firma dell’atto di ' + noun + ' di ' + nameOf(d) + ': esito positivo' });
    if (future) {
      notice(next, ts, (kind === 'sostituzione' ? 'Sostituzione programmata: ' : 'Revoca programmata: ') + nameOf(d) + ' dal ' + full(eff),
        'Atto di ' + noun + ' firmato da ' + PEOPLE.lr.name + ' il ' + full(ts) + '. Fino al ' + full(eff) + ' ' + nameOf(d) + ' resta attivo' +
        (succ ? '; subentra ' + nameOf(succ) + '.' : '.'));
    } else {
      applyIn(next, target, ts + 2);
    }
    return target;
  }
  /* Revoca: data di efficacia oggi (effetto immediato) o futura (revoca programmata). */
  function revoke(role, id, o, now) {
    var d = find(id), ts = now || Date.now();
    if (!canRevoke(role, d)) return { ok: false, errors: { eff: 'Revoca non consentita.' } };
    var c = checkEff((o || {}).eff, ts);
    if (c.err) return { ok: false, errors: { eff: c.err } };
    var next = copy(load());
    var t = plan(next, d, 'revoca', c.eff, ts, null);
    save(next);
    return { ok: true, delegate: copy(t) };
  }
  /* Sostituzione: un unico atto firmato dal legale rappresentante con uscente, subentrante e data di efficacia;
     il subentrante riceve l'invito come nella nomina. */
  function replace(role, id, o, now) {
    var d = find(id), ts = now || Date.now();
    o = o || {};
    if (!canRevoke(role, d)) return { ok: false, errors: { eff: 'Sostituzione non consentita.' } };
    var err = validate('lr', Object.assign({}, o, { key: d.key }));
    var c = checkEff(o.eff, ts);
    if (c.err) err.eff = c.err;
    if (Object.keys(err).length) return { ok: false, errors: err };
    var allowed = funcIds('lr', d.key), cur = load();
    var s = { id: 'n' + ts.toString(36) + cur.list.length, key: d.key, nome: str(o.nome), cognome: str(o.cognome), email: str(o.email).toLowerCase(),
      cf: str(o.cf).toUpperCase(), state: 'invited', nominated: ts, invited: ts, by: PEOPLE.lr.name, replaces: d.id,
      funcs: (o.funcs || []).filter(function (f) { return allowed.indexOf(f) >= 0; }), signed: { by: PEOPLE.lr.name, at: ts } };
    var next = copy(cur);
    next.list.push(s);
    var t = plan(next, d, 'sostituzione', c.eff, ts, s);
    save(next);
    return { ok: true, delegate: copy(t), successor: copy(s) };
  }
  /* Azione dimostrativa: porta la revoca o la sostituzione programmata alla sua data di efficacia. */
  function simulateEffective(role, id, now) {
    var d = find(id);
    if (role !== 'lr' || !d || !d.planned) return false;
    var next = copy(load()), ts = now || Date.now();
    next.list.forEach(function (x) { if (x.id === id) applyIn(next, x, ts); });
    save(next);
    return true;
  }
  /* Avvisi di M1-07 passati al legale rappresentante: delegati revocati, o sostituiti da chi non ha ancora accettato. */
  function alertsToLr() {
    var l = list();
    return l.filter(function (d) {
      if (d.state !== 'revoked' || !ALERTS[d.key]) return false;
      var s = d.revoked.successor && l.filter(function (x) { return x.id === d.revoked.successor; })[0];
      return !s || s.state !== 'active';
    }).map(function (d) {
      var s = d.revoked.successor && l.filter(function (x) { return x.id === d.revoked.successor; })[0];
      return { name: nameOf(d), key: d.key, kind: d.revoked.kind, until: s && s.state !== 'revoked' ? nameOf(s) : null };
    });
  }
  function notices() { return copy(load().notices); }

  root.DTPDeleghe = {
    KEY: KEY, ORDER: ORDER, TYPES: TYPES, CAN: CAN, PEOPLE: PEOPLE,
    list: list, byType: byType, active: active, events: events, nameOf: nameOf, full: full,
    canNominate: canNominate, nominable: nominable, funcsFor: funcsFor, validate: validate,
    nominate: nominate, resend: resend, cancel: cancel, editPowers: editPowers, accept: accept, activated: activated,
    ALERTS: ALERTS, current: current, revoked: revoked, iso: iso, day: day, impacts: impacts, canRevoke: function (role, id) { return canRevoke(role, find(id)); },
    revoke: revoke, replace: replace, simulateEffective: simulateEffective, alertsToLr: alertsToLr, notices: notices,
    /* Solo per i test: rilegge lo stato salvato. */
    _reload: function () { memory = null; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
