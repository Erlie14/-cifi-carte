// Volet « Suivi » : barres d'avancement lues dans des tables Grist.
/* ================= PROGRESSION ================= */
const progPanel = document.createElement('aside');
progPanel.id = 'prog-panel';
progPanel.setAttribute('aria-label', 'Suivi');
progPanel.setAttribute('aria-hidden', 'true');
document.body.appendChild(progPanel);
let progOuvert = false;
function ouvrirProg() {
  fermerFiche();
  fermerIti();
  progOuvert = true;
  derLiees = 0;
  chargerLiees();
  progDessiner();
  progPanel.classList.add('ouvert');
  progPanel.setAttribute('aria-hidden', 'false');
  voletAction = 'prog';
  majFleches();
}
function fermerProg(garder) {
  if (!garder) progLiberer();
  if (voletAction === 'prog') {
    voletAction = null;
    majFleches();
  }
  progOuvert = false;
  progPanel.classList.remove('ouvert');
  progPanel.setAttribute('aria-hidden', 'true');
}
const warnInd = x => !x.tab || !x.cn || !x.cv;
const formatPct = (tn, c) => (((stylesT[tn] || {})[c] || {}).wo || {}).numMode === 'percent'; // la colonne est-elle au format « Pourcentage » dans Grist ?
const progFerme = new Set(); // indicateurs repliés par la personne
let progVue = ''; // vue affichée : les indicateurs portant ce nom de vue (les indicateurs sans vue sont dans toutes)
function progBarres(I, P, lien = P.lien) {
  // une barre par ligne de la table choisie ; les calculs sont faits dans Grist, et le format de la colonne décide de l'affichage
  const tT = I.tab;
  if (!refTabs[tT])
    return {
      gc: I.grp,
      html: `<p class="vide">${refEchec[tT] ? 'Impossible de lire la table « ' + esc(joli(tT)) + ' » : ' + esc(refEchec[tT]) : 'Chargement…'}</p>`
    };
  const pct = formatPct(tT, I.cv); // colonne au format « Pourcentage » de Grist : 0,5 est stocké pour 50 %
  // filtre de la carte choisi pour l'élément : seules les lignes de la valeur choisie ; sans valeur choisie, celles où la colonne est vide
  const sel = I.flt && I.fltCol ? ((progSauve || {}).sel || filtreSel)[I.flt] || [] : null,
    garde = r => {
      const v = fmtG(tT, I.fltCol, r[I.fltCol]),
        vide = v === null || v === undefined || String(v).trim() === '';
      return sel.length ? sel.includes(vide ? '(vide)' : String(v)) : vide;
    };
  const lignes = [...refTabs[tT].values()]
    .filter(r => !sel || garde(r))
    .map(r => {
      const brut = r[I.cv],
        x =
          typeof brut === 'number'
            ? brut
            : parseFloat(
                String(brut ?? '')
                  .replace('%', '')
                  .replace(',', '.')
              ),
        k0 = fmtG(tT, I.cn, r[I.cn]);
      return { nom: k0 ?? '(vide)', v: isNaN(x) ? null : pct ? x * 100 : x, vide: k0 === null || k0 === undefined };
    });
  const max = Math.max(1e-9, ...lignes.map(o => o.v ?? 0)),
    nb = v => Number(v).toLocaleString('fr-FR', { maximumFractionDigits: 2 });
  const coul = v =>
      v === null
        ? '#9aa5b1'
        : !pct
          ? I.paliers[0].couleur
          : ([...I.paliers].reverse().find(p => v >= p.de) || I.paliers[0]).couleur,
    rst = pct && I.reste,
    vide = rst ? I.couleurReste : '#e6e8eb';
  const val = rst ? I.val : I.val === 'rien' ? 'rien' : 'ok',
    part = (n, lib) => `${n} %${I.etiq && lib ? ' ' + esc(lib) : ''}`; // ce que chaque ligne écrit : les deux parts, une seule, ou rien
  const ligne = o => {
    const v = o.v,
      w = v === null ? 0 : borne(pct ? v : (v / max) * 100, 0, 100),
      p = v === null ? null : Math.round(v);
    const t =
      val === 'rien'
        ? ''
        : v === null
          ? '—'
          : rst
            ? [val !== 'reste' && part(p, I.libOk), val !== 'ok' && part(100 - p, I.libReste)]
                .filter(Boolean)
                .join(' · ')
            : pct
              ? I.etiq && I.libOk
                ? part(p, I.libOk)
                : p + ' %'
              : nb(v);
    const barre = `<div class="prog-b"${rst ? ` style="background:${vide}"` : ''}><i style="width:${w}%;background:${coul(v)}"></i></div>`;
    const filtre =
      lien && I.grp
        ? `<button type="button" class="prog-f${cfg.prog.lienPos === 'd' ? ' d' : ''}` +
          `${progFocus && progFocus.c === I.grp && progFocus.v === o.nom ? ' on' : ''}" data-g="` +
          `${esc(o.nom)}">${esc(lien)}</button>`
        : '';
    return `<div class="prog-l" data-g="${esc(o.nom)}"><div class="prog-t"><span>${esc(o.nom)}</span><span>${t}</span></div>${barre}${filtre}</div>`;
  };
  const rows = lignes
    .filter(o => !(P.masq && (o.v === null || o.vide)) && !(P.masqZero && o.v === 0))
    .sort((x, y) =>
      P.tri === 'nom'
        ? String(x.nom).localeCompare(String(y.nom), 'fr')
        : ((x.v ?? -1) - (y.v ?? -1)) * (P.tri === 'asc' ? 1 : -1)
    );
  const leg =
    pct && I.leg && I.paliers.length > 1
      ? `<div class="prog-leg">${I.paliers.map((p, j) => `<span><i style="background:${p.couleur}"></i>${j === 0 ? 'moins de ' + I.paliers[1].de + ' %' : 'dès ' + p.de + ' %'}</span>`).join('')}</div>`
      : '';
  const fondOk =
      I.paliers.length === 1
        ? I.paliers[0].couleur
        : `linear-gradient(90deg,${I.paliers.map(q => q.couleur).join(',')})`,
    pastille = (c, t) => (t ? `<span><i style="background:${c}"></i>${esc(t)}</span>` : '');
  const legR =
    rst && I.leg && (I.libOk || I.libReste)
      ? `<div class="prog-leg">${pastille(fondOk, I.libOk)}${pastille(I.couleurReste, I.libReste)}</div>`
      : ''; // la légende ne dépend pas des valeurs écrites sur les lignes
  return {
    gc: I.grp,
    html:
      `${I.texte ? `<p class="vide note nh">${esc(I.texte)}</p>` : ''}${sel && sel.length ? `<p class="vide note nh">Filtre : ${esc(sel.join(', '))}</p>` : ''}${leg}${legR}
    ` + `${rows.map(ligne).join('') || '<p class="vide">Aucune donnée.</p>'}`
  };
}
// Les pages qui ont au moins un élément complet, avec le numéro de ces éléments
const progPages = () => {
  let k = 0;
  return cfg.prog.pages
    .map(g => ({ nom: g.nom, lien: g.lien, ks: g.elts.map(() => k++).filter(j => !warnInd(cfg.prog.inds[j])) }))
    .filter(g => g.ks.length);
};
function progDessiner() {
  const P = cfg.prog;
  const tete =
    '<div class="fp-tete" style="--niv:var(--accent)"><button type="button" class="fp-fermer" data-p="fermer" aria-label="Fermer">✕</button><h2>' +
    esc(opt('prog_titre', 'Suivi')) +
    '</h2></div>';
  const pgs = progPages(),
    vue = pgs.some(g => g.nom === progVue) ? progVue : (pgs[0] || {}).nom;
  if (!pgs.length) {
    progPanel.innerHTML =
      tete +
      '<div class="fp-corps"><p class="vide">Aucun élément complet. Ouvrez « Configurer le widget », onglet Suivi, ajoutez une page puis un élément, et choisissez la table et les colonnes.</p></div>';
    return;
  }
  const page = pgs.find(g => g.nom === vue),
    vis = page.ks,
    blocs = {};
  vis.forEach(k => {
    blocs[k] = progBarres(P.inds[k], P, (page.lien || '').trim() || P.lien); // texte du lien de la page, sinon le texte général
  });
  const niv =
    pgs.length > 1
      ? `<div class="prog-niv" role="group" aria-label="Pages">${pgs.map((g, n) => `<button type="button" data-p="vue" data-v="${n}" class="iti-btn2${g.nom === vue ? ' on' : ''}" aria-pressed="` + `${g.nom === vue}">${esc(g.nom)}</button>`).join('')}</div>`
      : '';
  progPanel.innerHTML =
    tete +
    `<div class="fp-corps">${niv}
    ${progFocus ? `<div class="prog-focus">Seuls les points de « ${esc(progFocus.v)} » sont affichés. <button type="button" data-p="tous">Afficher tous les points</button></div>` : ''}
    ` +
    `${vis
      .map(k => {
        const I = P.inds[k];
        return vis.length > 1
          ? `<details class="prog-ind" data-ind="${k}" data-c="${esc(blocs[k].gc)}"` +
              `${progFerme.has(k) ? '' : ' open'}><summary>${esc(I.nom || 'Élément ' + (k + 1))}</summary>` +
              `${blocs[k].html}</details>`
          : `<div data-ind="${k}" data-c="${esc(blocs[k].gc)}">${blocs[k].html}</div>`;
      })
      .join('')}</div>`;
}
progPanel.addEventListener('click', e => {
  if (e.target.closest('[data-p="fermer"]')) {
    fermerProg();
    return;
  }
  if (e.target.closest('[data-p="tous"]')) {
    progLiberer();
    progDessiner();
    return;
  }
  const nv = e.target.closest('[data-p="vue"]');
  if (nv) {
    progVue = (progPages()[+nv.dataset.v] || {}).nom || '';
    progLiberer();
    progDessiner();
    return;
  }
  const l = e.target.closest('.prog-f'),
    bl = l && l.closest('[data-ind]');
  if (l && bl && bl.dataset.c) {
    progLimiter(bl.dataset.c, l.dataset.g);
    progDessiner();
  }
});
progPanel.addEventListener(
  'toggle',
  e => {
    const d = e.target;
    if (d.matches && d.matches('details.prog-ind')) {
      if (d.open) progFerme.delete(+d.dataset.ind);
      else progFerme.add(+d.dataset.ind);
    }
  },
  true
);
