/* Delegati del cliente di esempio (Assicurazioni Aurora S.p.A.), condivisi tra U-02 e M1-07.
   Il legale rappresentante è unico e ha sempre tutte le funzioni; per ciascun tipo di delega (amministrativa,
   operativa, tecnica) si possono nominare più delegati, solo da «Utenze e deleghe» (U).
   Deleghe gerarchiche: il legale rappresentante nomina e modifica i poteri di tutti i delegati, il delegato
   amministrativo dei soli delegati operativi e tecnici, il delegato operativo dei soli delegati tecnici.
   Sostituzione e revoca restano al legale rappresentante.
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
    amm: [['acquisti', 'Acquisti, upgrade e modifiche dell’offerta'], ['soglie', 'Soglie e destinatari delle notifiche'], ['fatture', 'Consumi, fatture e pagamenti']],
    op: [['journey', 'Configurazione di servizi e journey'], ['consumi', 'Consumi in quantità'], ['nomina-tec', 'Nomina e modifica dei poteri dei delegati tecnici']],
    tec: [['api', 'Developer portal: API, SDK, sandbox, collaudo'], ['consumi', 'Consumi in quantità']]
  };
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
  function byType(key) { return list().filter(function (d) { return d.key === key; }); }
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
    else if (load().list.some(function (d) { return d.email.toLowerCase() === email; }) || email === 'p.ferretti@aurora.example') err.email = 'Questo indirizzo è già associato a un’utenza del portale.';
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

  root.DTPDeleghe = {
    KEY: KEY, ORDER: ORDER, TYPES: TYPES, CAN: CAN, PEOPLE: PEOPLE,
    list: list, byType: byType, active: active, events: events, nameOf: nameOf, full: full,
    canNominate: canNominate, nominable: nominable, funcsFor: funcsFor, validate: validate,
    nominate: nominate, resend: resend, cancel: cancel, editPowers: editPowers, accept: accept, activated: activated,
    /* Solo per i test: rilegge lo stato salvato. */
    _reload: function () { memory = null; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
