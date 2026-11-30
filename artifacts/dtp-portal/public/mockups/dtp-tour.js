/* Visita guidata della homepage H per il legale rappresentante (grafica di design/H-visita-guidata.html).
   Parte alla prima apertura di H da parte del legale rappresentante; al termine o al salto lo stato si salva in
   localStorage "dtp-demo-lr-tour" e la visita non riparte. «Rivedi la visita guidata», nel gruppo del profilo in testata,
   la riapre; nell'accesso demo «Ripristina la visita guidata» e «Ripristina dati demo» la azzerano.
   Accessibilità: riquadro con role="dialog", focus trattenuto nel riquadro, Esc chiude, movimenti ridotti rispettati. */
(function (root) {
  'use strict';
  var KEY = 'dtp-demo-lr-tour';
  var doc = root.document;
  var STEPS = [
    { sel: '.dtp-hero', title: 'Benvenuto nell’area clienti', text: 'Qui vedi lo stato del contratto: servizi configurati, scadenza e servizi in soglia.' },
    { sel: 'section[aria-labelledby="titolo-decidere"]', title: 'Le decisioni che spettano a te', text: 'Quando un delegato chiede un’approvazione o una scadenza si avvicina, la trovi qui con l’azione da compiere. Ti avvisiamo anche via e-mail.' },
    { sel: 'section[aria-label="Avvisi"]', title: 'Avvisi sui servizi', text: 'Esaurimenti, soglie superate, proposte di upgrade e avvisi sui pagamenti compaiono qui.' },
    { sel: '#catalogo', title: 'Catalogo e modifiche dell’offerta', text: 'Aggiungi servizi o quantità: ogni variazione è un upgrade o una modifica dell’offerta e del contratto.' },
    { sel: 'nav[aria-label="Pagine del portale"]', title: 'Menu', text: 'Da qui raggiungi Utenze e deleghe, Contratto e consumi, Assistenza e le Notifiche. La visita si può rivedere dal profilo, con «Rivedi la visita guidata».' }
  ];

  function store() { try { var s = root.localStorage; if (s && typeof s.getItem === 'function') return s; } catch (e) {} return null; }
  function isDone() { var s = store(); if (!s) return false; try { return s.getItem(KEY) === 'done'; } catch (e) { return false; } }
  function markDone() { var s = store(); if (s) { try { s.setItem(KEY, 'done'); } catch (e) {} } }
  function reduced() { try { return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } }

  var state = null; /* { i, scrim, tip, spot, back, onKey, observer } */

  function el(tag, attrs, text) {
    var n = doc.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (text != null) n.textContent = text;
    return n;
  }
  function target(i) { var app = doc.getElementById('app'); return app ? app.querySelector(STEPS[i].sel) : null; }
  function clearSpot() { if (state && state.spot) state.spot.classList.remove('tour-spot'); if (state) state.spot = null; }

  function place() {
    if (!state) return;
    var t = target(state.i), tip = state.tip;
    clearSpot();
    if (t) { t.classList.add('tour-spot'); state.spot = t; }
    var r = t ? t.getBoundingClientRect() : { left: 16, top: 80, bottom: 80, width: 0 };
    var sx = root.scrollX || root.pageXOffset || 0, sy = root.scrollY || root.pageYOffset || 0;
    var vw = doc.documentElement.clientWidth || root.innerWidth || 1024;
    var w = Math.min(340, vw - 32);
    var left = Math.max(16, Math.min(r.left + sx, sx + vw - w - 16));
    tip.style.left = left + 'px';
    tip.style.top = (r.bottom + sy + 14) + 'px';
  }

  function render() {
    var s = STEPS[state.i], n = state.i + 1, last = state.i === STEPS.length - 1;
    var tip = state.tip;
    tip.replaceChildren();
    tip.appendChild(el('h2', { id: 'tour-t' }, s.title));
    tip.appendChild(el('p', { id: 'tour-d' }, s.text));
    var foot = el('div', { 'class': 'tour-foot' });
    var dots = el('div', { 'class': 'tour-dots', role: 'img', 'aria-label': 'Passo ' + n + ' di ' + STEPS.length });
    STEPS.forEach(function (_, k) { dots.appendChild(el('i', k === state.i ? { 'class': 'on' } : {})); });
    foot.appendChild(dots);
    var btns = el('span', { style: 'display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end' });
    var mk = function (label, cls, fn, id) { var b = el('button', { type: 'button', 'class': 'tour-btn ' + cls, 'data-tour': id }, label); b.addEventListener('click', fn); btns.appendChild(b); return b; };
    if (state.i > 0) mk('Indietro', 'o', function () { go(state.i - 1); }, 'back');
    if (!last) mk('Salta la visita', 'o', function () { close(true); }, 'skip');
    var main = last ? mk('Fine', 'p', function () { close(true); }, 'end') : mk('Avanti', 'p', function () { go(state.i + 1); }, 'next');
    foot.appendChild(btns);
    tip.appendChild(foot);
    var t = target(state.i);
    if (t && t.scrollIntoView) { try { t.scrollIntoView({ block: 'center', behavior: reduced() ? 'auto' : 'smooth' }); } catch (e) { t.scrollIntoView(); } }
    place();
    main.focus();
  }
  function go(i) { if (!state || i < 0 || i >= STEPS.length) return; state.i = i; render(); }

  function onKey(ev) {
    if (!state) return;
    if (ev.key === 'Escape') { ev.preventDefault(); close(true); return; }
    if (ev.key === 'Tab') {
      var f = state.tip.querySelectorAll('button');
      if (!f.length) return;
      var first = f[0], lastB = f[f.length - 1], a = doc.activeElement;
      if (!state.tip.contains(a)) { ev.preventDefault(); first.focus(); return; }
      if (ev.shiftKey && a === first) { ev.preventDefault(); lastB.focus(); }
      else if (!ev.shiftKey && a === lastB) { ev.preventDefault(); first.focus(); }
    }
  }

  function open() {
    if (state) return;
    var app = doc.getElementById('app');
    if (!app || !app.firstElementChild) return;
    state = { i: 0, back: doc.activeElement };
    state.scrim = el('div', { 'class': 'tour-scrim', 'data-testid': 'tour-scrim' });
    if (reduced()) state.scrim.style.animation = 'none';
    state.tip = el('div', { 'class': 'tour-tip', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'tour-t', 'aria-describedby': 'tour-d', 'data-testid': 'tour' });
    doc.body.appendChild(state.scrim);
    doc.body.appendChild(state.tip);
    doc.addEventListener('keydown', onKey, true);
    /* Ogni render della pagina ricrea il contenuto: l'evidenziazione si riapplica al nuovo elemento. */
    if (root.MutationObserver) { state.observer = new root.MutationObserver(function () { if (state) place(); }); state.observer.observe(app, { childList: true }); }
    root.addEventListener('resize', place);
    render();
  }
  function close(save) {
    if (!state) return;
    if (save) markDone();
    clearSpot();
    if (state.observer) state.observer.disconnect();
    root.removeEventListener('resize', place);
    doc.removeEventListener('keydown', onKey, true);
    state.scrim.remove(); state.tip.remove();
    var back = state.back; state = null;
    /* Il focus torna a «Rivedi la visita guidata», oppure all'elemento attivo prima dell'apertura. */
    var to = doc.getElementById('tour-review') || (back && doc.contains(back) ? back : null);
    if (to && to.focus) to.focus();
  }

  /* «Rivedi la visita guidata» nel gruppo del profilo (identità ed Esci) della testata, solo per il legale rappresentante. */
  function addReview() {
    var app = doc.getElementById('app');
    if (!app || app.querySelector('#tour-review')) return;
    var acc = app.querySelector('.dtp-client-account'), logout = acc && acc.querySelector('[data-dtp-logout]');
    if (!acc || !logout) return;
    var b = el('button', { type: 'button', id: 'tour-review', 'class': 'dtp-tour-review', 'data-testid': 'button-rivedi-visita' }, 'Rivedi la visita guidata');
    b.addEventListener('click', function () { open(); });
    acc.insertBefore(b, logout);
  }

  function isLr() { try { return !!(root.DTPAuth && root.DTPAuth.getRole() === 'lr'); } catch (e) { return false; } }
  /* Chiamata da H dopo ogni render. */
  function afterRender() {
    if (!isLr()) return;
    addReview();
    if (!state && !isDone() && !afterRender.started) { afterRender.started = true; open(); }
  }

  root.DTPTour = { KEY: KEY, STEPS: STEPS, isDone: isDone, open: open, close: close, afterRender: afterRender, isOpen: function () { return !!state; }, step: function () { return state ? state.i : -1; } };
})(typeof window !== 'undefined' ? window : globalThis);
