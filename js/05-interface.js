// Suggestions de recherche, aides au survol, bande d'informations.
/* ================= SUGGESTIONS DE RECHERCHE ================= */
function cacherSug() {
  sugIdx = -1;
  sugList = [];
  const z = document.getElementById('q-sug');
  if (z) {
    z.innerHTML = '';
    z.style.display = 'none';
  }
}
function champTape(d) {
  // sous le nom : le champ de recherche qui correspond à ce que la personne a tapé (rien si le nom suffit)
  const rk = d.rk || {},
    mots = recherche.split(/\s+/).filter(Boolean);
  if (mots.every(t => (rk.__nom || '').includes(t))) return '';
  const x = cfg.recherche.cols.find(c => c.c && mots.some(t => (rk['c:' + c.c] || '').includes(t)));
  return x ? `<small>${esc(fmt(x.c, d.vals[x.c]) ?? '')}</small>` : '';
}
function majSug() {
  // propose, pendant la frappe, les établissements qui correspondent (déjà chargés : aucune requête externe)
  const z = document.getElementById('q-sug');
  if (!z) return;
  const q = recherche;
  if (q.length < 2) {
    cacherSug();
    return;
  }
  const vis = [...marqueurs.values()]
    .filter(m => cluster.hasLayer(m))
    .map(m => m._cifi)
    .filter(d => correspondRech(d));
  const score = d => {
    const n = sansAccent(d.nom || '');
    return n.startsWith(q) ? 0 : n.split(/\s+/).some(w => w.startsWith(q)) ? 1 : n.includes(q) ? 2 : 3;
  };
  const l = vis
    .slice()
    .sort((a, b) => score(a) - score(b) || String(a.nom).localeCompare(String(b.nom), 'fr'))
    .slice(0, 8);
  if (!l.length) {
    cacherSug();
    return;
  }
  sugList = l.map(d => d.id);
  if (sugIdx >= l.length) sugIdx = -1;
  z.innerHTML =
    l
      .map(
        (d, i) =>
          `<button type="button" role="option" class="sug-i${i === sugIdx ? ' on' : ''}" data-id="` +
          `${Number(d.id)}"><span>${esc(d.nom || 'Sans nom')}</span>${champTape(d)}</button>`
      )
      .join('') +
    (vis.length > l.length
      ? `<button type="button" class="sug-tous">Voir tous les résultats (${vis.length})</button>`
      : '');
  z.style.display = '';
}
document.addEventListener('click', e => {
  if (e.target.closest && !e.target.closest('#b-q')) cacherSug();
});

/* ================= AIDES AU SURVOL ================= */
const aideEl = document.createElement('div');
aideEl.id = 'aide';
aideEl.setAttribute('role', 'tooltip');
document.body.appendChild(aideEl);
function aideMontrer(el) {
  const t = el.getAttribute('data-aide');
  if (!t || (opt('aide_on', true) === false && !el.closest('#reglages'))) return;
  clearTimeout(aideT);
  aideT = setTimeout(
    () => {
      aideEl.textContent = t;
      aideEl.style.display = 'block';
      const r = el.getBoundingClientRect(),
        w = aideEl.offsetWidth,
        h = aideEl.offsetHeight;
      let x = r.left + r.width / 2 - w / 2,
        y = r.bottom + 8;
      if (y + h > window.innerHeight - 4) y = r.top - h - 8;
      x = Math.max(6, Math.min(window.innerWidth - w - 6, x));
      aideEl.style.left = x + 'px';
      aideEl.style.top = Math.max(6, y) + 'px';
    },
    Math.max(0, +opt('aide_delai', 400) || 0)
  );
}
function aideCacher() {
  clearTimeout(aideT);
  aideEl.style.display = 'none';
}
['mouseover', 'focusin'].forEach(ev =>
  document.addEventListener(ev, e => {
    const el = e.target.closest && e.target.closest('[data-aide]');
    if (el) aideMontrer(el);
  })
);
['mouseout', 'focusout', 'click'].forEach(ev =>
  document.addEventListener(ev, e => {
    if (ev === 'click' || (e.target.closest && e.target.closest('[data-aide]'))) aideCacher();
  })
);

/* ================= MESSAGES PASSAGERS ================= */
const msgEl = document.createElement('div');
msgEl.id = 'message';
msgEl.setAttribute('role', 'status');
msgEl.setAttribute('aria-live', 'polite');
msgEl.innerHTML = '<span class="txt"></span><button type="button" class="x" aria-label="Fermer le message">✕</button>';
document.body.appendChild(msgEl);
const MSG_STYLES = { info: ['#e8edff', '#0063cb'], attention: ['#fff4e5', '#7a4a00'], urgent: ['#ffe9e9', '#b30000'] },
  msgVus = new Set();
// Première valeur non vide de la colonne
const msgTexte = () => {
  const m = cfg.message,
    t = m.tab && m.col && refTabs[m.tab];
  if (t)
    for (const r of t.values()) {
      const v = String(r[m.col] ?? '').trim();
      if (v) return v;
    }
  return '';
};
function msgSession(k, poser) {
  k = 'cifi-msg-' + k;
  if (poser) {
    msgVus.add(k);
    try {
      sessionStorage.setItem(k, '1');
    } catch (e) {
      /* stockage indisponible */
    }
    return true;
  }
  try {
    return sessionStorage.getItem(k) === '1' || msgVus.has(k);
  } catch (e) {
    return msgVus.has(k);
  }
}
function afficherMessage() {
  const m = cfg.message,
    [fond, coul] = MSG_STYLES[m.style];
  msgEl.style.background = fond;
  msgEl.style.color = coul;
  msgEl.style.borderLeft = '5px solid ' + coul;
  msgEl.className = 'ouvert ' + m.pos;
  msgEl.querySelector('.txt').textContent = msgTxt;
  clearTimeout(msgFin);
  if (m.duree > 0) msgFin = setTimeout(fermerMessage, m.duree * 1000);
  if (m.rep === 'session') msgSession(msgTxt, true);
}
function fermerMessage() {
  clearTimeout(msgFin);
  msgEl.className = '';
}
function planifierMessages() {
  // un seul message, lu dans une table Grist ; répété selon le réglage
  const rg = document.getElementById('reglages');
  if (rg && rg.classList && rg.classList.contains('ouvert')) {
    msgSig = '';
    return;
  }
  const m = cfg.message,
    txt = msgTexte(),
    sig = JSON.stringify([m, txt]);
  if (sig === msgSig) return;
  msgSig = sig;
  clearInterval(msgTimer);
  fermerMessage();
  msgTxt = txt;
  if (!txt || (m.rep === 'session' && msgSession(txt))) return;
  afficherMessage();
  if (m.rep === 'intervalle')
    msgTimer = setInterval(async () => {
      await chargerTabLiee(m.tab);
      msgTxt = msgTexte();
      if (msgTxt) afficherMessage();
    }, m.min * 60000);
}
msgEl.querySelector('.x').addEventListener('click', () => fermerMessage());
