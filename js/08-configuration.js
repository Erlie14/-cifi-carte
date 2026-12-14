// Volet « Configurer le widget » : onglets, réglages, enregistrement dans les options du widget.
const modal = document.createElement('div');
modal.id = 'reglages';
document.body.appendChild(modal);
let onglet = 'points',
  minuteur,
  etatSauv = '';
const listeDe = g =>
  g === 'p' ? cfg.popup : g === 'i' ? cfg.itiCols : g === 'f' ? cfg.filtres : cfg.sections[+g].cols;
const deplacer = (l, i, d) => {
  const j = i + d;
  if (j >= 0 && j < l.length) [l[i], l[j]] = [l[j], l[i]];
};
const LISTES = [
  // les listes modifiables de la configuration : où elle est, quel numéro d'élément, quelles actions la déplacent ou en retirent un (sure : retrait en deux clics)
  { up: 'up', down: 'down', del: 'del', l: b => listeDe(b.dataset.g), n: b => +b.dataset.i },
  { up: 'eh-sup', down: 'eh-sdown', del: 'eh-sdel', l: b => cfg.entetes[b.dataset.h].sous, n: b => +b.dataset.i },
  { up: 'sup', down: 'sdown', del: 'sdel', sure: 1, l: () => cfg.sections, n: b => +b.dataset.g },
  { up: 'lc-up', down: 'lc-down', del: 'lc-del', l: b => cfg.sections[+b.dataset.g].lie.cols, n: b => +b.dataset.j },
  { up: 'rup', down: 'rdown', del: 'rdel', sure: 1, l: () => cfg.regles, n: b => +b.dataset.r },
  { up: 'fl-up', down: 'fl-down', del: 'fl-del', sure: 1, l: () => cfg.filtres, n: b => +b.dataset.i },
  { up: 'rc-up', down: 'rc-down', del: 'rc-del', l: () => cfg.recherche.cols, n: b => +b.dataset.i },
  { up: 'pg-up', down: 'pg-down', del: 'pg-del', sure: 1, l: () => cfg.prog.pages, n: b => +b.dataset.i },
  {
    up: 'pi-up',
    down: 'pi-down',
    del: 'pi-del',
    sure: 1,
    l: b => pageDe(+b.dataset.i).elts,
    n: b => pageDe(+b.dataset.i).elts.indexOf(cfg.prog.inds[+b.dataset.i])
  },
  { up: 'enc-up', down: 'enc-down', del: 'enc-del', l: () => cfg.encarts, n: b => +b.dataset.i },
  { up: 'tri-up', down: 'tri-down', del: 'tri-del', l: () => cfg.tri, n: b => +b.dataset.i },
  {
    up: 'en-el-up',
    down: 'en-el-down',
    del: 'en-el-del',
    l: b => cfg.encarts[+b.dataset.e.split(':')[0]].elts,
    n: b => cfg.encarts[+b.dataset.e.split(':')[0]].elts.indexOf(b.dataset.e.split(':')[1])
  }
];
const pageDe = i => cfg.prog.pages.find(g => g.elts.includes(cfg.prog.inds[i])) || { elts: [] }; // la page d'un élément (numéroté à la suite sur toutes les pages)
const listeDeBouton = b => {
  const L = LISTES.find(x => [x.up, x.down, x.del].includes(b.dataset.a));
  if (!L) return null;
  const l = L.l(b),
    n = L.n(b);
  return n >= 0 && n < l.length ? { L, l, n } : null;
};
function actionListe(a, b, sure) {
  // monter, descendre ou retirer : un même geste pour toutes les listes ; renvoie false si l'action n'en est pas une, null si le retrait attend sa confirmation
  if (!LISTES.some(L => [L.up, L.down, L.del].includes(a))) return false;
  const x = listeDeBouton({ dataset: { ...b.dataset, a } });
  if (!x) return true;
  if (a === x.L.del) {
    if (x.L.sure && !sure()) return null;
    x.l.splice(x.n, 1);
  } else deplacer(x.l, x.n, a === x.L.up ? -1 : 1);
  return true;
}
function deposerListe(source, cible) {
  // glisser-déposer : l'élément prend la place de celui sur lequel on le lâche (même liste uniquement)
  const A = listeDeBouton(source),
    B = listeDeBouton(cible);
  if (!A || !B || A.l !== B.l || A.n === B.n) return false;
  A.l.splice(B.n, 0, A.l.splice(A.n, 1)[0]);
  return true;
}
const poigneeDe = s => [...s.querySelectorAll('button[data-a]')].find(x => LISTES.some(L => L.up === x.dataset.a)); // le bouton ▲ d'une ligne dit de quelle liste elle fait partie
const selectHtml = (attrs, choix, val, vide) =>
  `<select ${attrs}>${vide === undefined ? '' : `<option value="">${esc(vide)}</option>`}` +
  `${choix.map(([v, t]) => `<option value="${esc(v)}"${v === val ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`; // liste déroulante : choix = [[valeur, texte]]
const colsOpt = (cols, lib = libel) => cols.map(c => [c, lib(c)]),
  tabsOpt = () => tablesDispo().map(t => [t, joli(t)]);
const selCol = (attrs, val, vide = 'Colonne…') =>
  selectHtml(`${attrs} aria-label="Colonne"`, colsOpt(allCols), val, vide);
const sd = (cle, titre, h) =>
  `<details class="rg-sd" data-sd="${cle}"${elOuverts.has(cle) ? ' open' : ''}><summary>${titre}</summary>${h}</details>`; // sous-section repliable (fermée par défaut)
const lig = (t, h, c = '') => `<div class="rg-l2 rg-lg${c}"><span class="rg-lt">${t}</span>${h}</div>`; // une ligne de réglage : intitulé à largeur fixe, puis les contrôles
// Bouton flèche : un clic inverse le sens (↑ croissant, ↓ décroissant)
const sensBtn = (a, att, dir, lib) => {
  const t = dir === 'asc' ? lib[0] : lib[1];
  return (
    `<button type="button" class="btn-sens" data-a="${a}" ${att} title="Cliquer pour inverser le sens">` +
    `${dir === 'asc' ? '↑' : '↓'} ${t}</button>`
  );
};
const selForme = (attrs, val, dis) =>
  selectHtml(
    `${attrs}${dis ? ' disabled' : ''} aria-label="Forme"`,
    FORMES.map(f => [f, FORMES_LIB[f]]),
    val
  );
const btn = (a, att, t, lab) =>
  `<button type="button" data-a="${a}" ${att}${lab ? ` aria-label="${lab}" data-aide="${lab}"` : ''}>${t}</button>`;

const sl = (n, ch) =>
  `<select data-o="${n}">${ch.map(c => `<option${opt(n, ch[0]) === c ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select>`;
const optCase = (n, t) =>
  `<div class="rg-l2"><label><input type="checkbox" data-o="${n}"${opt(n, true) !== false ? ' checked' : ''}> ${t}</label></div>`;
const noteStyleGrist =
  '<p class="vide note">Les couleurs, dates et nombres définis dans Grist se reprennent pour tout le widget : réglage unique dans l’onglet Général.</p>';
const optStyleGrist = () =>
  `<label><input type="checkbox" data-o="style_grist"${opt('style_grist', false) === true ? ' checked' : ''}> Reprendre le style et le format des colonnes de Grist pour la table du widget (couleurs, gras, dates, nombres)</label>`;
function blocFicheSections() {
  return (
    blocEntete('fiche') +
    cfg.sections
      .map((sec, i) => {
        const G = `data-g="${i}"`,
          vide = sec.type === 'lie' ? !sec.lie.table || !sec.lie.cle || !sec.lie.cols.some(x => x.c) : !sec.cols.length;
        return rgd(
          'sec',
          i,
          '',
          sec.o,
          `<span class="rg-nom">${esc(sec.nom || 'Section')}</span><small class="res` +
            `${vide ? ' warn' : ''}">${vide ? '⚠ vide' : sec.type === 'lie' ? 'tableau lié · ' + sec.lie.cols.length + ' colonne(s)' : sec.cols.length + ' colonne(s)'}</small>` +
            `<span class="rg-btns">${btn('sup', G, '▲', 'Monter')}${btn('sdown', G, '▼', 'Descendre')}` +
            `${btn('sdel', G, ICO_SUPPR, 'Supprimer la section')}</span>`,
          `<div class="rg-l2"><input type="text" value="${esc(sec.nom)}" data-a="nom" ` +
            `${G} aria-label="Nom de la section" placeholder="Nom de la section"></div>` +
            `<div class="rg-l2"><input type="text" value="${esc(sec.desc)}" data-a="sdesc" ` +
            `${G} aria-label="Description de la section" placeholder="Description sous le titre (facultatif)">` +
            `</div>${blocSection(sec, i)}`
        );
      })
      .join('') +
    '<button type="button" class="rg-ajout" data-a="sadd">＋ Ajouter une section</button>'
  );
}
function autoLie(table) {
  // réglage de départ générique : table, colonne de lien (même libellé ou référence vers cette table), date et premières colonnes
  const tabs = tablesDispo(),
    pref = table || tabs[0] || '',
    cc = colsDe(pref),
    nrm = x => sansAccent(String(x)).replace(/[^a-z0-9]/g, '');
  const mainLib = new Map(allCols.map(c => [nrm(libel(c)), c])),
    typ = c => (typesT[pref] || {})[c] || '';
  let cle = '',
    cle2 = '';
  const ref = cc.find(c => {
    const r = refDe(typ(c));
    return r && r.table === tid;
  });
  if (ref)
    cle = ref; // colonne Référence vers la table affichée : lien par l'identifiant de la ligne
  else {
    const cand = cc.filter(c => mainLib.has(nrm(libelT(pref, c))));
    cle = cand.find(c => /siret|siren|identifiant|^id|code|num|ref/i.test(libelT(pref, c))) || cand[0] || '';
    if (cle) cle2 = mainLib.get(nrm(libelT(pref, cle)));
  }
  const date = cc.find(c => typ(c).startsWith('Date')) || '';
  const cols = [date]
    .concat(cc.filter(c => c !== cle && c !== date))
    .filter(Boolean)
    .slice(0, 5);
  return nLie({ table: pref, cle, cle2, triCol: date, cols: cols.map(c => ({ c, nom: '' })) });
}
function bilanLie(sec) {
  // un seul message : la table est-elle lue, et des fiches y sont-elles reliées ?
  const lien = sec.lie;
  if (!lien.table || !lien.cle) return '';
  const tab = refTabs[lien.table],
    boite = (c, t) => `<div class="lie-bilan ${c}">${t}</div>`;
  if (!tab)
    return boite(
      'ko',
      refEchec[lien.table]
        ? `⚠ Table illisible : ${esc(refEchec[lien.table])}`
        : 'Table non chargée : réessayez dans un instant.'
    );
  const main = donnees.size
      ? [...donnees.entries()].map(([id, o]) => ({ id, vals: o }))
      : [...marqueurs.values()].map(m => ({ id: m._cifi.id, vals: m._cifi.vals })),
    lk = new Set();
  tab.forEach(row => lk.add(nk(cleLiee(lien.table, lien.cle, row, lien.cle2))));
  const n = main.filter(r => lk.has(nk(lien.cle2 ? r.vals[lien.cle2] : r.id))).length;
  return n
    ? boite('ok', `✓ Table lue : ${tab.size} ligne(s), ${n} fiche(s) sur ${main.length} reliée(s).`)
    : boite('ko', `⚠ Table lue (${tab.size} ligne(s)) mais aucune fiche reliée : vérifiez les colonnes de lien.`);
}
const blocStyleTab = (o, A) => {
  // champ (en-têtes) et valeur d'un tableau : taille et style ; A(f) = attributs du réglage f
  const ligne = (titre, ft, ff, fc) =>
    `<div class="rg-sous">${titre}</div>${lig('Taille', `<input type="number" min="8" max="30" ${A(ft)} value="${o[ft] || ''}" placeholder="auto" style="width:80px"> px`, ' rg-lgl')}` +
    `${lig('Style', selectHtml(A(ff), [['', 'Par défaut'], ...FONTES], o[ff] || ''), ' rg-lgl')}` +
    lig(
      'Couleur',
      `<label><input type="checkbox" ${A(fc + '-on')}${o[fc] ? ' checked' : ''}> Choisir</label>` +
        `${o[fc] ? `<input type="color" ${A(fc)} value="${o[fc]}" aria-label="Couleur">` : ''}`,
      ' rg-lgl'
    );
  return ligne('Style du champ (en-têtes)', 'tailleTh', 'nf', 'nc') + ligne('Style de la valeur', 'taille', 'vf', 'vc');
};
// Liste « Classer par » d'un tableau lié : aucun regroupement, année de la colonne de tri (si c'est une date), ou une colonne
function selectGroupe(lien, A, cT) {
  const parDate = /^Date/.test((typesT[lien.table] || {})[lien.triCol] || '');
  const annee = parDate
    ? '<option value="__annee"' + (lien.grp === '__annee' ? ' selected' : '') + '>Année de la colonne de tri</option>'
    : '';
  const colonnes = cT
    .map(c => `<option value="${esc(c)}"${c === lien.grp ? ' selected' : ''}>${esc(libelT(lien.table, c))}</option>`)
    .join('');
  return `<select ${A('grp')}><option value="">Aucun regroupement</option>${annee}${colonnes}</select>`;
}
function blocLie(sec, i) {
  const lien = sec.lie,
    G = `data-g="${i}"`,
    A = f => `data-a="lie" ${G} data-f="${f}"`,
    cT = colsDe(lien.table);
  const selT = (f, v, vide) =>
    selectHtml(
      A(f),
      colsOpt(cT, c => libelT(lien.table, c)),
      v,
      vide
    );
  return (
    `<div class="rg-sous">Table liée</div>
    <div class="rg-l2">${selectHtml(`${A('table')} aria-label="Table liée"`, tabsOpt(), lien.table, 'Choisir une table…')}</div>
    ` +
    (lien.table
      ? `<div class="rg-sous">Lien avec la fiche</div>
    ${lig('Colonne de la table liée', selT('cle', lien.cle, 'Choisir…'), ' rg-lgl')}
    ` +
        `${lig('Colonne de la fiche', selectHtml(A('cle2'), colsOpt(allCols), lien.cle2, '(identifiant de la ligne)'), ' rg-lgl')}
    <div class="rg-sous">Style d’affichage dans la fiche</div>
    ` +
        `${blocStyleTab(lien, A)}
    ${lig(
      'Largeur des colonnes',
      selectHtml(
        A('larg'),
        [
          ['auto', 'Ajustée : colonnes courtes sur une ligne, texte long à la ligne'],
          ['ligne', 'Tout sur une ligne (défilement horizontal, comme dans Grist)']
        ],
        lien.larg
      ),
      ' rg-lgl'
    )}
    <label>` +
        `<input type="checkbox" ${A('gs')}${lien.gs ? ' checked' : ''}> Reprendre le style et le format des colonnes de Grist pour cette table liée (couleurs, gras, dates, nombres)</label>
    <div class="rg-sous">Regroupement (sous-sections pliables)</div>
    ` +
        `${lig('Classer par', selectGroupe(lien, A, cT), ' rg-lgl')}
    ` +
        `${
          lien.grp
            ? `${lig('Ordre', sensBtn('sens-lie', `${G} data-f="grpDir"`, lien.grpDir, ['Croissant', 'Décroissant']), ' rg-lgl')}
    ` +
              `${lig(
                'Sous-sections dépliées',
                selectHtml(
                  A('sousOuvert'),
                  [
                    ['premiere', 'La première'],
                    ['toutes', 'Toutes'],
                    ['aucune', 'Aucune']
                  ],
                  lien.sousOuvert
                ),
                ' rg-lgl'
              )}
    <label>` +
              `<input type="checkbox" ${A('grpHide')}${lien.grpHide ? ' checked' : ''}> Masquer la colonne de classement dans le tableau</label>`
            : ''
        }
    <div class="rg-sous">Colonnes du tableau</div>
    ` +
        `${lien.cols
          .map((x, j) => {
            const B = `${G} data-j="${j}"`,
              e = `lc:${i}:${j}`;
            return rgd(
              'el',
              '',
              `data-e="${e}"`,
              elOuverts.has(e) || !x.c,
              `<span class="rg-nom">${esc(x.c ? libelT(lien.table, x.c) : 'Choisir une colonne…')}` +
                `${x.nom ? ' <small>→ ' + esc(x.nom) + '</small>' : ''}</span>` +
                `${GEAR}<span class="rg-btns">${btn('lc-up', B, '▲', 'Monter')}${btn('lc-down', B, '▼', 'Descendre')}` +
                `${btn('lc-del', B, ICO_SUPPR, 'Retirer la colonne')}</span>`,
              `<div class="rg-l2">${selectHtml(
                `data-a="lc" ${B} data-f="c" aria-label="Colonne"`,
                colsOpt(cT, c => libelT(lien.table, c)),
                x.c,
                'Colonne…'
              )}<input type="text" data-a="lc" ` +
                `${B} data-f="nom" value="${esc(x.nom)}" placeholder="Titre (par défaut : nom de la colonne)" style="flex:1;min-width:120px" aria-label="Titre"></div>`
            );
          })
          .join('')}
    ` +
        `${btn('lc-add', G, '+ colonne')}
    <div class="rg-sous">Tri et limite</div>
    ` +
        `${lig('Colonne de tri', selT('triCol', lien.triCol, 'Aucune (ordre de Grist)'), ' rg-lgl')}
    ` +
        `${lien.triCol ? lig('Sens', sensBtn('sens-lie', `${G} data-f="triDir"`, lien.triDir, ['Croissant : du plus ancien au plus récent', 'Décroissant : du plus récent au plus ancien']), ' rg-lgl') : ''}
    ` +
        `${lig(
          'Disposition',
          selectHtml(
            A('dispo'),
            [
              ['h', 'Horizontale : une ligne par résultat, une colonne par champ'],
              ['v', 'Verticale : un champ par ligne, un résultat par colonne']
            ],
            lien.dispo
          ),
          ' rg-lgl'
        )}
    <label>Nombre maximal de lignes <input type="number" min="0" max="200" ` +
        `${A('max')} value="${lien.max || ''}" placeholder="toutes" style="width:90px">` +
        `</label>
    <label><input type="checkbox" ${A('afficherVide')}${lien.afficherVide ? ' checked' : ''}> Afficher la section quand il n’y a aucun résultat</label>
    ` +
        `${lien.afficherVide ? `<label>Texte affiché <input type="text" ${A('videTxt')} value="${esc(lien.videTxt)}" placeholder="Aucun résultat"></label>` : ''}
    ${bilanLie(sec)}`
      : '')
  );
}
function blocSection(sec, i) {
  const type = `<div class="rg-l2"><label>Type de section ${selectHtml(
    `data-a="sec-type" data-g="${i}"`,
    [
      ['liste', 'Liste de colonnes'],
      ['lie', 'Tableau lié (lignes d’une autre table)']
    ],
    sec.type
  )}</label></div>`;
  return type + (sec.type === 'lie' ? blocLie(sec, i) : blocListe(String(i)));
}
function rgd(ok, idx, extra, open, sum, body) {
  return (
    `<details class="regle gen el" data-ok="${ok}" data-i="${idx}" ${extra}${open ? ' open' : ''}>` +
    `<summary data-aide="Configurer">${ok === 'el' ? sum : sum.replace('<span class="rg-btns">', GEAR + '<span class="rg-btns">')}</summary>` +
    `<div class="rg-corps-r">${body}</div></details>`
  );
}
const blocStyleUnique = (p, titre) => {
  const on = opt(p + '_coul_on', false) === true;
  return (
    `<div class="rg-sous">${titre}</div><div class="rg-l2"><label>Taille <input type="number" min="0" max="40" data-o="` +
    `${p}_taille" data-zero="1" value="${+opt(p + '_taille', 0) || ''}" placeholder="auto" style="width:80px"> px</label>
    <label>Style ` +
    `${selectHtml(`data-o="${p}_fonte"`, FONTES, opt(p + '_fonte', 'n'))}</label>
    <label>` +
    `<input type="checkbox" data-o="${p}_coul_on"${on ? ' checked' : ''}> Couleur</label>` +
    `${on ? `<input type="color" data-o="${p}_coul" value="${coul(opt(p + '_coul', '')) || '#161616'}" aria-label="Couleur">` : ''}</div>`
  );
};
function blocListe(g) {
  const l = listeDe(g);
  return (
    `<ul>${l
      .map((x, i) => {
        const at = `data-g="${g}" data-i="${i}"`;
        return `<li>${rgd(
          'col',
          i,
          `data-g="${g}"`,
          x.o,
          `<span class="rg-nom">${esc(libel(x.c))}${x.nom ? ' <small>→ ' + esc(x.nom) + '</small>' : ''}</span>` +
            `<span class="rg-btns">${btn('up', at, '▲', 'Monter')}${btn('down', at, '▼', 'Descendre')}${btn('del', at, ICO_SUPPR, 'Retirer')}</span>`,
          `<div class="rg-l2"><input type="text" value="${esc(x.nom)}" placeholder="Nom affiché (par défaut : ` +
            `${esc(libel(x.c))})" data-a="lib" ${at} aria-label="Nom affiché"></div>
`
        )}</li>`;
      })
      .join('')}</ul>
    <button type="button" class="rg-ajout" data-a="pk-open" data-g="` + `${g}">+ Ajouter des colonnes…</button>`
  );
}
let picker = null,
  menuOuvert = null;
const elOuverts = new Set(),
  NOMS_BARRE = {
    zoomin: 'Zoom avant (+)',
    zoomout: 'Zoom arrière (−)',
    legende: 'Légende',
    liste: 'Liste des points',
    iti: 'Préparer un itinéraire',
    prog: 'Suivi',
    commune: 'Recherche de commune'
  };
function menuAjout(cle, items, action, libelle) {
  // bouton « + Ajouter … » qui propose les éléments connus non affichés
  if (!items.length) return '';
  return (
    `<div class="rg-ajout-zone"><button type="button" class="rg-ajout" data-a="menu" data-m="` +
    `${cle}" aria-expanded="${menuOuvert === cle}">+ ${libelle}</button>${menuOuvert === cle ? `<div class="rg-menu">${items.map(([k, nom]) => btn(action, `data-e="${k}"`, esc(nom))).join('')}</div>` : ''}</div>`
  );
}
function blocStyleTexte(k) {
  const x = cfg.styles[k],
    D = `data-a="st" data-sk="${k}"`;
  return (
    `<div class="rg-sous">Style : ${esc(STYLES_TXT[k][0])}</div><div class="rg-l2">` +
    `<label><input type="checkbox" ${D} data-f="coul-on"${x.coul ? ' checked' : ''}> Couleur</label>` +
    `<input type="color" ${D} data-f="coul" value="${x.coul || '#161616'}"` +
    `${x.coul ? '' : ' disabled'} aria-label="Couleur du texte">
    <label>` +
    `<input type="checkbox" ${D} data-f="fond-on"${x.fond ? ' checked' : ''}> Fond</label>` +
    `<input type="color" ${D} data-f="fond" value="${x.fond || '#e8eef7'}"` +
    `${x.fond ? '' : ' disabled'} aria-label="Couleur du fond">
    <label>Taille <input type="number" min="0" max="40" ` +
    `${D} data-f="taille" value="${x.taille || ''}" placeholder="par défaut" style="width:92px"> px</label>
    <label>Style ` +
    `${selFonte(`${D} data-f="fonte"`, x.gras, x.ital)}</label></div>`
  );
}
const FONTES = [
  ['n', 'Normal'],
  ['g', 'Gras'],
  ['i', 'Italique'],
  ['gi', 'Gras italique']
];
const fonteDe = (g, i) => (g ? (i ? 'gi' : 'g') : i ? 'i' : 'n');
const selFonte = (attrs, g, i) => selectHtml(`${attrs} aria-label="Style de texte"`, FONTES, fonteDe(g, i));
const ICO_SUPPR =
  '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true" style="vertical-align:-2px"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg>'; // icône poubelle des boutons « retirer »
const GEAR = '<span class="gear" aria-hidden="true">⚙</span>';
function blocElt(k) {
  // réglages d’un élément : le texte et l’icône de son titre (les boutons se règlent dans Panneaux et Barre de boutons) et ses styles
  const L_ = ['iti', 'prog', 'liste'].includes(k) ? null : LIB[k],
    HINTS = { commune: 'Texte de la barre de recherche de commune' };
  return (
    (L_
      ? `<div class="rg-l2"><input type="text" data-o="${L_[0]}" value="${esc(opt(L_[0], L_[1]))}" placeholder="` +
        `${esc(HINTS[k] || 'Texte affiché')}" style="flex:1;min-width:150px" aria-label="Texte : ` +
        `${esc(ELTS_GAUCHE[k])}"></div>`
      : '') +
    (k === 'iti'
      ? `<div class="rg-l2"><input type="text" data-o="iti_titre" value="${esc(opt('iti_titre', 'Itinéraire'))}" placeholder="Titre" style="flex:1;min-width:200px" aria-label="Titre">` +
        `</div><div class="rg-l2"><input type="text" data-o="iti_avert" value="` +
        `${esc(optBrut('iti_avert', ITI_AVERT))}" placeholder="Avertissement (laissez vide pour le masquer)" style="flex:1;min-width:200px" aria-label="Avertissement">` +
        `</div><div class="rg-l2"><input type="text" data-o="iti_avert_pied" value="` +
        `${esc(optBrut('iti_avert_pied', ITI_AVERT_PIED))}" placeholder="Avertissement supplémentaire pour l’itinéraire à pied (laissez vide pour le masquer)" style="flex:1;min-width:200px" aria-label="Avertissement à pied"></div>`
      : '') +
    (ELT_STYLES[k] || []).map(blocStyleTexte).join('')
  );
}
const sectionElt = (k, titre) => {
  const c = blocElt(k);
  return c ? `<section><h3>${titre}</h3>${c}</section>` : '';
};
const boutonPanneau = (k, bloc) => {
  // texte et icône d'un bouton qui se trouve dans un panneau d'encart ; la liste n'a son propre bouton que dans un panneau toujours visible
  const champ = (o, d, ph, w) =>
    `<input type="text" data-o="${o}" value="${esc(opt(o, d))}" placeholder="${ph}" style="${w}" aria-label="${ph}">`;
  if (k === 'liste')
    return bloc
      ? `<div class="rg-l2"><b>${esc(ELTS_GAUCHE[k])}</b></div><div class="rg-l2">` +
          `${champ('lib_liste', LIB.liste[1], 'Texte quand la liste est fermée', 'flex:1;min-width:150px')}` +
          `${champ('ico_liste', '', 'Icône', 'max-width:90px')}</div>` +
          `<div class="rg-l2">${champ('lib_liste2', 'Masquer la liste des points', 'Texte quand la liste est ouverte', 'flex:1;min-width:150px')}` +
          `${champ('ico_liste2', '', 'Icône', 'max-width:90px')}</div>` +
          `${optCase('ouv_liste', 'Liste dépliée au démarrage')}`
      : '';
  return (
    `<div class="rg-l2"><b>${esc(ELTS_GAUCHE[k])}</b></div><div class="rg-l2">` +
    `${champ('lib_' + k, LIB[k][1], 'Texte du bouton', 'flex:1;min-width:150px')}` +
    `${champ('ico_' + k, ICO_DEF[k] || '', 'Icône', 'max-width:90px')}</div>`
  );
};
// Réglages « Ouverture et taille » d'un panneau
function blocOuverture(e, D, num) {
  return (
    `<div class="rg-l2"><label>Ouverture ${selectHtml(`${D} data-f="ouv"`, ouvChoix(cfg.disposition.sens), e.ouv)}</label></div>` +
    `<p class="vide note">Un volet s’ouvre sur le bord de l’écran, sur toute la hauteur de la carte. Un seul volet est ouvert à la fois.</p>` +
    `<div class="rg-l2"><label>Largeur du panneau ${num('larg', 800, 'auto', 80)} px</label>` +
    `<label>Hauteur ${num('haut', 1200, 'auto', 40)} px</label></div>`
  );
}
function blocEncarts() {
  const place = new Set(cfg.encarts.flatMap(e => e.elts));
  const lignes = cfg.encarts
    .map((e, i) => {
      const E = `data-i="${i}"`,
        D = `data-a="en" ${E}`,
        ck = (f, t) => `<label><input type="checkbox" ${D} data-f="${f}"${e[f] ? ' checked' : ''}> ${t}</label>`;
      const num = (f, mx, vide, mn = 0) =>
          `<input type="number" min="${mn}" max="${mx}" ${D} data-f="${f}" value="${e[f] || ''}" placeholder="${vide}" style="width:80px">`,
        coul = (f, def, lab) => `<input type="color" ${D} data-f="${f}" value="${e[f] || def}" aria-label="${lab}">`;
      const btns =
        `<span class="rg-btns">${btn('enc-up', E, '▲', 'Monter')}${btn('enc-down', E, '▼', 'Descendre')}` +
        `${btn('enc-del', E, ICO_SUPPR, 'Supprimer le panneau')}</span>`;
      const els = e.elts
        .map(k => {
          const X = `data-e="${i}:${k}"`;
          return (
            `<li><div class="rg-simple"><span class="rg-nom">${esc(ELTS_GAUCHE[k])}` +
            `${cfg.barre.boutons.some(b => b.id === k && b.on) ? ' <small>⚠ déjà dans la barre de boutons : il ne s’affiche pas ici</small>' : ''}</span>` +
            `<span class="rg-btns">${btn('en-el-up', X, '▲', 'Monter')}${btn('en-el-down', X, '▼', 'Descendre')}` +
            `${btn('en-el-del', X, ICO_SUPPR, 'Retirer du panneau')}</span></div></li>`
          );
        })
        .join('');
      const autres = Object.keys(ELTS_GAUCHE)
        .filter(k => !e.elts.includes(k))
        .map(k => [`${i}:${k}`, ELTS_GAUCHE[k] + (place.has(k) ? ' (déplacer ici)' : '')]);
      const direct = estAction(e); // un seul bouton d'action : pas de panneau à régler
      const corps =
        `<div class="rg-l2"><input type="text" ${D} data-f="titre" value="${esc(e.titre)}" placeholder="Titre du panneau, avec une icône si vous le souhaitez. Variables : {n} points affichés, {(n)} idem entre parenthèses, {total} tous les points." style="flex:1;min-width:150px" aria-label="Titre du panneau">` +
        `</div>
            <div class="rg-l2">${ck('pliable', 'Format bouton')}${e.pliable ? ck('ouvD', 'Ouvert au démarrage') : ''}</div>
      ` +
        `${direct ? '' : sd('sd:' + e.id + ':ouv', 'Ouverture et taille', blocOuverture(e, D, num))}
      ` +
        `${
          direct
            ? ''
            : e.elts
                  .filter(k => ['liste', 'iti', 'prog'].includes(k))
                  .map(k => boutonPanneau(k, !e.pliable))
                  .join('')
              ? `<div class="rg-sous">Boutons dans ce panneau</div>${e.elts
                  .filter(k => ['liste', 'iti', 'prog'].includes(k))
                  .map(k => boutonPanneau(k, !e.pliable))
                  .join('')}`
              : ''
        }
      ` +
        `${sd(
          'sd:' + e.id + ':app',
          'Apparence du bouton',
          `      <div class="rg-sous">Cadre</div>
      <div class="rg-l2">${ck('fond', 'Fond')}` +
            `${coul('fondc', '#ffffff', 'Couleur du fond')}${ck('ombre', 'Ombre')}</div>
`
        )}
      <div class="rg-sous">Contenu (dans l’ordre d’affichage)</div>` +
        `<ul>${els || '<li class="vide">Ce panneau est vide : il ne sera pas affiché.</li>'}</ul>` +
        `${menuAjout('en' + i, autres, 'en-el-add', 'Ajouter un élément')}`;
      return `<li>${rgd('el', '', `data-e="enc:${e.id}"`, elOuverts.has('enc:' + e.id), `<span class="rg-nom">${esc(e.titre || 'Panneau sans titre')}</span>${GEAR}${btns}`, corps)}</li>`;
    })
    .join('');
  const dp = cfg.disposition,
    D2 = 'data-a="disp"';
  return (
    `<section><h3>Disposition des panneaux</h3><div class="rg-l2"><label>Les panneaux se suivent ` +
    `${selectHtml(
      `${D2} data-f="sens"`,
      [
        ['h', 'côte à côte'],
        ['v', 'les uns sous les autres']
      ],
      dp.sens
    )}</label>` +
    `</div>
    <div class="rg-l2"><label>Emplacement sur la carte ${selectHtml(`${D2} data-f="pos"`, Object.entries(ZONES), dp.pos)}</label>` +
    `</div>
    <div class="rg-sous">Bordure des panneaux</div>
    <div class="rg-l2">` +
    `<input type="color" ${D2} data-f="bordc" value="${dp.bordc || '#dddddd'}" aria-label="Couleur de la bordure">` +
    `<label>Épaisseur <input type="number" min="0" max="6" ${D2} data-f="borde" value="` +
    `${dp.borde}" style="width:60px"> px</label></div>
    <div class="rg-l2">` +
    `${[
      ['bh', 'haut'],
      ['bd', 'droite'],
      ['bb', 'bas'],
      ['bg', 'gauche']
    ]
      .map(([k, t]) => `<label><input type="checkbox" ${D2} data-f="${k}"${dp[k] ? ' checked' : ''}> ${t}</label>`)
      .join('')}</div>
    <div class="rg-sous">Titre des panneaux</div>
    <div class="rg-l2">` +
    `<label><input type="checkbox" ${D2} data-f="tGras"${dp.tGras ? ' checked' : ''}> Gras</label>` +
    `<label><input type="checkbox" ${D2} data-f="tItal"${dp.tItal ? ' checked' : ''}> Italique</label>` +
    `<label>Taille <input type="number" min="0" max="40" ${D2} data-f="tTaille" value="` +
    `${dp.tTaille || ''}" placeholder="auto" style="width:70px"> px</label>` +
    `<label>Couleur <input type="color" ${D2} data-f="tCoul" value="${dp.tCoul || '#161616'}" aria-label="Couleur du titre">` +
    `</label></div>
    ${
      dp.sens === 'v'
        ? `<div class="rg-l2"><label>Largeur des boutons <input type="number" min="60" max="600" ` +
          `${D2} data-f="uw" value="${dp.uw || ''}" placeholder="auto" style="width:80px"> px</label>` +
          `<label>Hauteur <input type="number" min="24" max="200" ${D2} data-f="uh" value="` +
          `${dp.uh || ''}" placeholder="auto" style="width:80px"> px</label></div>` +
          `<p class="vide note">Les uns sous les autres, les boutons ont tous la largeur du plus large. Indiquez une largeur pour la fixer.</p>`
        : `<label><input type="checkbox" ${D2} data-f="unif"${dp.unif ? ' checked' : ''}> Même taille pour tous les boutons</label>
    ` +
          (dp.unif
            ? `<div class="rg-l2"><label>Largeur <input type="number" min="60" max="600" ` +
              `${D2} data-f="uw" value="${dp.uw || ''}" placeholder="auto" style="width:80px"> px</label>` +
              `<label>Hauteur <input type="number" min="24" max="200" ${D2} data-f="uh" value="` +
              `${dp.uh || ''}" placeholder="auto" style="width:80px"> px</label></div>`
            : '')
    }</section>
    <section>` +
    `<h3>Panneaux</h3><p class="vide note">Chaque panneau se règle séparément. Changez l’ordre avec ▲ ▼ ou en glissant la ligne ; ⚙ ouvre ses réglages.</p>
    <div class="rg-ajout-zone">` +
    `<button type="button" class="rg-ajout" data-a="enc-add">＋ Ajouter un panneau</button>` +
    `</div><ul>${lignes}</ul></section>`
  );
}
function blocBoutonsBarre() {
  const b = cfg.barre,
    vis = b.boutons.filter(x => x.on),
    cache = b.boutons.filter(x => !x.on);
  return (
    `<section><h3>Boutons de la barre</h3><p class="vide note">Un bouton placé dans la barre de boutons n’apparaît plus dans les panneaux.</p>
    ` +
    `${menuAjout(
      'barre',
      cache.map(x => [x.id, NOMS_BARRE[x.id]]),
      'bb-add',
      'Ajouter un bouton'
    )}<ul>` +
    `${vis
      .map(x => {
        const E = `data-e="${x.id}"`;
        return `<li>${rgd(
          'el',
          '',
          `data-e="b:${x.id}"`,
          elOuverts.has('b:' + x.id),
          `<span class="rg-nom">${esc(NOMS_BARRE[x.id])}</span>${GEAR}<span class="rg-btns">` +
            `${btn('bb-up', E, '▲', 'Monter')}${btn('bb-down', E, '▼', 'Descendre')}${btn('bb-del', E, ICO_SUPPR, 'Retirer de la barre')}</span>`,
          `<div class="rg-l2"><input type="text" data-a="bb-b" ${E} data-f="txt" value="` +
            `${esc(x.txt)}" placeholder="Symbole ou emoji" style="max-width:150px" aria-label="Symbole">` +
            `<input type="text" data-a="bb-b" ${E} data-f="ti" value="${esc(x.ti)}" placeholder="Nom du bouton (affiché au survol)" style="flex:1;min-width:150px" aria-label="Nom du bouton"></div>` +
            (x.id === 'legende'
              ? `<div class="rg-sous">Fenêtre de la légende</div>${champNb('taille_legende', 'Taille du texte', 10, 22, 13)}` +
                `${champNb('larg_pop_leg', 'Largeur', 200, 560, 260)}${champNb('haut_pop_leg', 'Hauteur maximale', 120, 700, 360)}`
              : '')
        )}</li>`;
      })
      .join('')}</ul></section>`
  );
}
function blocPicker() {
  // sélecteur de colonnes : recherche et ajout de plusieurs colonnes d'un coup
  const l = listeDe(picker.g),
    dispo = allCols.filter(c => !l.some(x => x.c === c)),
    q = sansAccent(picker.q);
  return (
    `<div class="pk"><div class="rg-l1"><button type="button" data-a="pk-cancel">← Retour</button>` +
    `<b>Ajouter des colonnes</b></div>
    <input type="search" data-a="pk-q" value="` +
    `${esc(picker.q)}" placeholder="Rechercher une colonne…" aria-label="Rechercher une colonne" style="width:100%;margin:8px 0">
    <div class="pk-liste">` +
    `${
      dispo
        .map(c => {
          const lib = sansAccent(libel(c) + ' ' + c);
          return (
            `<label class="pk-item" data-lib="${esc(lib)}"${q && !lib.includes(q) ? ' style="display:none"' : ''}>` +
            `<input type="checkbox" data-a="pk-chk" data-c="${esc(c)}"${picker.sel.has(c) ? ' checked' : ''}> ` +
            `${esc(libel(c))}</label>`
          );
        })
        .join('') || '<p class="vide">Toutes les colonnes sont déjà ajoutées.</p>'
    }</div>
    <div class="rg-l2">` +
    `<button type="button" data-a="pk-all">Tout cocher / décocher (colonnes affichées)</button>` +
    `<button type="button" class="rg-ajout" data-a="pk-add">Ajouter les colonnes cochées (<span id="pk-n">` +
    `${picker.sel.size}</span>)</button></div></div>`
  );
}
function carteRegle(r, i) {
  const R = `data-r="${i}"`;
  return (
    `<details class="regle" ${R}${r.o ? ' open' : ''}><summary>${swatch(r.forme || cfg.defaut.forme, r.couleur || cfg.defaut.couleur, r.contenu.t === 'emoji' ? r.contenu.e : '', r.bordc || cfg.defaut.bordc, r.bordc ? r.borde : cfg.defaut.borde)}<span class="rg-nom">` +
    `${esc(nomRegle(r))}</span>${regleActive(r) ? '' : '<small class="res warn">⚠ condition incomplète</small>'}<span class="rg-btns">` +
    `${btn('rdup', R, '⧉', 'Dupliquer la règle')}${btn('rup', R, '▲', 'Monter')}` +
    `${btn('rdown', R, '▼', 'Descendre')}${btn('rdel', R, ICO_SUPPR, 'Supprimer la règle')}</span>` +
    `</summary>
    <div class="rg-corps-r"><div class="rg-sous">Nom dans la légende</div>` +
    `<div class="rg-l2"><input type="text" value="${esc(r.nom)}" placeholder="facultatif" data-a="rnom" ` +
    `${R} aria-label="Nom dans la légende"></div>
    <div class="rg-sous">Si</div>
    ` +
    `${r.si
      .map((k, j) => {
        const K = `${R} data-k="${j}"`;
        return (
          `<div class="rg-l2">${selCol(`data-a="cc" ${K}`, k.c)}${selectHtml(`data-a="co" ${K} aria-label="Condition"`, OPS, k.op)}` +
          (k.op === 'vide' || k.op === 'rempli'
            ? ''
            : `<input type="text" data-a="cv" ${K} value="${esc(k.v)}" placeholder="valeur" aria-label="Valeur">`) +
          `${btn('cdel', K, ICO_SUPPR, 'Retirer la condition')}</div>`
        );
      })
      .join('')}
    ` +
    `${btn('cadd', R, '+ condition (ET)')}
    <div class="rg-sous">Alors</div>
    ` +
    `${lig(
      'Couleur',
      `${selectHtml(
        `data-a="rcm" ${R} aria-label="Couleur"`,
        [
          ['', 'Inchangée'],
          ['perso', 'Personnalisée']
        ],
        r.couleur ? 'perso' : ''
      )}` + (r.couleur ? `<input type="color" data-a="rc" ${R} value="${r.couleur}" aria-label="Couleur">` : '')
    )}
    ` +
    `${lig(
      'Forme',
      selectHtml(
        `data-a="rf" ${R} aria-label="Forme"`,
        FORMES.map(f => [f, FORMES_LIB[f]]),
        r.forme,
        'Inchangée'
      )
    )}
    ` +
    `${lig(
      'Bordure',
      `${selectHtml(
        `data-a="rdm" ${R} aria-label="Bordure"`,
        [
          ['', 'Inchangée'],
          ['perso', 'Personnalisée']
        ],
        r.bordc ? 'perso' : ''
      )}` +
        (r.bordc
          ? `<input type="color" data-a="rdc" ${R} value="${r.bordc}" aria-label="Couleur de la bordure">` +
            `<input type="number" min="0" max="8" data-a="rde" ${R} value="${r.borde}" style="width:52px" aria-label="Épaisseur de la bordure"> px`
          : '')
    )}
    ` +
    `${lig(
      'Sur le point',
      `${selectHtml(
        `data-a="rct" ${R} aria-label="Contenu du point"`,
        [
          ['', 'Rien'],
          ['emoji', 'Emoji ou texte'],
          ['valeur', 'Valeur d’une colonne']
        ],
        r.contenu.t
      )}` +
        `${r.contenu.t === 'emoji' ? `<input type="text" data-a="re" ${R} value="${esc(r.contenu.e)}" placeholder="ex. ✅" style="max-width:90px" aria-label="Emoji">` : r.contenu.t === 'valeur' ? selCol(`data-a="rcc" ${R}`, r.contenu.c) : ''}`
    )}
    ` +
    `${lig(
      'Badge',
      `${selectHtml(
        `data-a="rbm" ${R} aria-label="Badge"`,
        [
          ['', 'Aucun'],
          ['texte', 'Texte fixe'],
          ['col', 'Valeur d’une colonne']
        ],
        !r.bulle.t ? '' : r.bulle.src === 'col' ? 'col' : 'texte'
      )}` +
        (r.bulle.t
          ? (r.bulle.src === 'col'
              ? selCol(`data-a="rbc" ${R}`, r.bulle.c)
              : `<input type="text" data-a="rbe" ${R} value="${esc(r.bulle.e)}" placeholder="ex. ! ou 3" style="max-width:100px" aria-label="Texte du badge">`) +
            `<input type="color" data-a="rbk" ${R} value="${r.bulle.couleur}" aria-label="Couleur du badge">` +
            `<label><input type="checkbox" data-a="rbn" ${R}${r.bulle.nf ? ' checked' : ''}> Sans fond</label>` +
            (r.bulle.nf
              ? ''
              : selectHtml(
                  `data-a="rbf" ${R} aria-label="Forme du fond"`,
                  [
                    ['carre', 'Fond carré'],
                    ['arrondi', 'Fond arrondi'],
                    ['rond', 'Fond rond']
                  ],
                  r.bulle.f
                ))
          : '')
    )}
    ` +
    `${lig(
      'Halo animé',
      `${selectHtml(
        `data-a="rpum" ${R} aria-label="Halo animé"`,
        [
          ['', 'Aucun'],
          ['lent', 'Lent'],
          ['normal', 'Normal'],
          ['rapide', 'Rapide']
        ],
        r.pulse.on ? r.pulse.rythme : ''
      )}` +
        (r.pulse.on
          ? `<input type="color" data-a="rpuc" ${R} value="${r.pulse.couleur}" aria-label="Couleur du halo">`
          : '')
    )}
  </div></details>`
  );
}
function blocSauvegarde() {
  return (
    `<section><h3>Sauvegarde et partage des réglages</h3><p class="vide note">Exportez vos réglages en texte pour les conserver ou les reprendre dans un autre widget. Pour les appliquer ici, collez un texte exporté et importez-le.</p>
    <div class="rg-l2">` +
    `<button type="button" data-a="exp">Exporter les réglages</button></div>
    <textarea id="rg-exp" readonly rows="4" style="width:100%;font:12px monospace;margin-top:6px" placeholder="Le texte exporté apparaît ici" aria-label="Réglages exportés">` +
    `</textarea>
    <div class="rg-sous">Importer</div><textarea id="rg-imp" rows="4" style="width:100%;font:12px monospace" placeholder="Collez ici des réglages exportés" aria-label="Réglages à importer">` +
    `</textarea>
    <div class="rg-l2"><button type="button" data-a="imp" class="rg-ajout">Importer et remplacer mes réglages</button></div></section>`
  );
}
function blocMessages() {
  const m = cfg.message,
    A = f => `data-a="ms" data-f="${f}"`,
    tabs = tabsOpt(),
    cols = m.tab ? colsOpt(colsDe(m.tab), c => libelT(m.tab, c)) : [],
    txt = msgTexte();
  return (
    `<p class="vide note">Une bande d’informations s’affiche en haut de la carte. Son texte est la première valeur non vide d’une colonne d’une table Grist : pour le changer, modifiez cette table. Les couleurs et la mise en forme de Grist ne sont pas reprises.</p>
    ` +
    `${lig('Texte lu dans', selectHtml(A('tab') + ' aria-label="Table"', tabs, m.tab, 'Table…') + selectHtml(A('col') + ' aria-label="Colonne"', cols, m.col, 'Colonne…'))}
    ` +
    `${m.tab && m.col ? `<div class="rg-l2"><small class="res${txt ? '' : ' warn'}">${txt ? 'Message actuel : ' + esc(txt.slice(0, 80)) : '⚠ colonne vide : aucun message'}</small>` + `${btn('ms-prev', '', 'Aperçu')}</div>` : ''}
    ` +
    `${lig(
      'Type de message',
      selectHtml(
        A('style'),
        [
          ['info', 'Information'],
          ['attention', 'Attention'],
          ['urgent', 'Urgent']
        ],
        m.style
      )
    )}
    ` +
    `${lig(
      'Position',
      selectHtml(
        A('pos'),
        [
          ['haut', 'En haut de la carte'],
          ['bas', 'En bas de la carte']
        ],
        m.pos
      )
    )}
    ` +
    `${lig('Durée', `<input type="number" min="0" max="600" ${A('duree')} value="${m.duree || ''}" placeholder="jusqu’à la fermeture" style="width:150px"> s`)}
    ` +
    `${lig(
      'Répétition',
      selectHtml(
        A('rep'),
        [
          ['ouverture', 'À chaque ouverture'],
          ['session', 'Une fois par session'],
          ['intervalle', 'À intervalle régulier']
        ],
        m.rep
      ) +
        (m.rep === 'intervalle'
          ? `<input type="number" min="1" max="240" ${A('min')} value="${m.min}" style="width:64px" aria-label="Minutes"> min`
          : '')
    )}`
  );
}
function blocRecherche() {
  const R = cfg.recherche;
  const ligne = (x, i) => {
    const I = `data-i="${i}"`;
    return (
      `<div class="rg-sec">${selCol(`data-a="rcr" ${I} data-f="c"`, x.c)}` +
      `<input type="text" data-a="rcr" ${I} data-f="nom" value="${esc(x.nom)}" placeholder="Libellé (facultatif)" aria-label="Libellé">` +
      `${btn('rc-up', I, '▲', 'Monter')}${btn('rc-down', I, '▼', 'Descendre')}${btn('rc-del', I, ICO_SUPPR, 'Retirer')}</div>`
    );
  };
  return `${R.cols.map(ligne).join('')}
    <button type="button" class="rg-ajout" data-a="rc-add">+ Ajouter un champ de recherche</button>
    <p class="vide note nh">La recherche porte toujours sur le nom du point. Avec plusieurs mots, le point doit tous les contenir.</p>${blocElt('q')}`;
}
// Filtre à choix unique : case « Proposer une entrée Tous » et texte de cette entrée
function optionTous(f, A) {
  const texte = f.tous
    ? `<input type="text" ${A} data-f="tousTxt" value="${esc(f.tousTxt)}" placeholder="Tous" style="max-width:120px" aria-label="Texte de l’entrée Tous">`
    : '<span class="vide" style="font-size:12px">La première valeur est alors sélectionnée.</span>';
  return `<div class="rg-l2"><label><input type="checkbox" ${A} data-f="tous"${f.tous ? ' checked' : ''}> Proposer une entrée « Tous »</label>${texte}</div>`;
}
function blocFiltres() {
  return (
    `<section><h3>Recherche de commune</h3>${blocElt('commune')}
    ${lig(
      'Emplacement',
      selectHtml(
        'data-a="commune-pos"',
        [
          ['filtres', 'Avec les filtres'],
          ['barre', 'Dans la barre de boutons']
        ],
        barreOn('commune') ? 'barre' : 'filtres'
      ),
      ' rg-lgl'
    )}
    ` +
    `${optCase('commune_filtre', 'Ne garder que les points situés dans la commune')}` +
    `${optCase('commune_contour', 'Tracer le contour de la commune sur la carte')}</section>
    <section>` +
    `<h3>Filtres</h3><p class="vide note">La barre de recherche se place en premier. Son ordre d’affichage se règle dans l’onglet Panneaux.</p>
    ` +
    `${rgd('el', '', 'data-e="rch"', elOuverts.has('rch'), `<span class="rg-nom">Barre de recherche</span><small class="res">recherche par texte</small>${GEAR}`, blocRecherche())}
    ` +
    `${cfg.filtres
      .map((f, i) => {
        const A = `data-a="fl" data-i="${i}"`,
          I = `data-i="${i}"`,
          TL = { multi: 'choix multiples', unique: 'choix unique', oui: 'case oui/non', curseur: 'curseur oui/non' };
        return rgd(
          'fl',
          i,
          '',
          f.o,
          `<span class="rg-nom">${esc(f.nom || (f.c ? libel(f.c) : 'Nouveau filtre'))}</span>` +
            `${f.c ? `<small class="res">${TL[f.type]}</small>` : '<small class="res warn">⚠ choisissez une colonne</small>'}<span class="rg-btns">` +
            `${btn('fl-up', I, '▲', 'Monter')}${btn('fl-down', I, '▼', 'Descendre')}${btn('fl-del', I, ICO_SUPPR, 'Supprimer')}</span>`,
          `${lig('Colonne', selCol(`${A} data-f="c"`, f.c), ' rg-lgl')}
      ${lig('Nom affiché', `<input type="text" ${A} data-f="nom" value="${esc(f.nom)}" placeholder="par défaut : ` + `${esc(f.c ? libel(f.c) : 'nom de la colonne')}" aria-label="Nom affiché">`, ' rg-lgl')}
      ` +
            `${lig(
              'Type',
              selectHtml(
                `${A} data-f="type" aria-label="Type de filtre"`,
                [
                  ['multi', 'Choix multiples (cases à cocher)'],
                  ['unique', 'Choix unique (liste déroulante)'],
                  ['oui', 'Oui / non : case « seulement les oui »'],
                  ['curseur', 'Oui / non : curseur Tous · Oui · Non']
                ],
                f.type
              ),
              ' rg-lgl'
            )}
      ` +
            `${f.type === 'oui' || f.type === 'curseur' ? `<div class="rg-l2"><label>Texte qui signifie « oui » <input type="text" ` + `${A} data-f="oui" value="${esc(f.oui)}" style="max-width:110px"></label>` + `${f.type === 'curseur' ? `<label>Texte qui signifie « non » <input type="text" ${A} data-f="non" value="${esc(f.non)}" style="max-width:110px"></label>` : ''}</div>` : ''}
      ` +
            `${
              f.type === 'oui'
                ? `<div class="rg-l2"><label>Apparence ${selectHtml(
                    `${A} data-f="bouton"`,
                    [
                      ['', 'Case à cocher'],
                      ['1', 'Bouton cliquable']
                    ],
                    f.bouton ? '1' : ''
                  )}</label>` +
                  `<label><input type="checkbox" ${A} data-f="def"${f.def ? ' checked' : ''}> Coché au départ</label>` +
                  `</div>${f.bouton ? `<div class="rg-l2"><input type="text" ${A} data-f="aide" value="${esc(f.aide)}" placeholder="Aide au survol, facultatif" aria-label="Aide au survol"></div>` : ''}`
                : ''
            }
      ` +
            `${f.type === 'multi' ? `<div class="rg-l2"><label><input type="checkbox" ${A} data-f="menu"${f.menu ? ' checked' : ''}> Afficher en liste déroulante</label>` + `<label><input type="checkbox" ${A} data-f="bt"${f.bt ? ' checked' : ''}> Afficher les boutons Tous / Aucun</label></div>` : ''}
      ` +
            `${f.type === 'unique' ? optionTous(f, A) : ''}
      ` +
            (f.type === 'oui' && !f.bouton
              ? `<div class="rg-l2"><label><input type="checkbox" ${A} data-f="fond-on"` +
                `${f.fond ? ' checked' : ''}> Fond</label><input type="color" ${A} data-f="fond" value="` +
                `${f.fond || '#fff3bf'}"${f.fond ? '' : ' disabled'} aria-label="Couleur du fond">` +
                `<label><input type="checkbox" ${A} data-f="coul-on"${f.coul ? ' checked' : ''}> Couleur du texte</label>` +
                `<input type="color" ${A} data-f="coul" value="${f.coul || '#161616'}"${f.coul ? '' : ' disabled'} aria-label="Couleur du texte">` +
                `<label>Style ${selFonte(`${A} data-f="fonte"`, f.gras, f.ital)}</label></div>`
              : '')
        );
      })
      .join('')}
    <button type="button" class="rg-ajout" data-a="pk-open" data-g="f">+ Ajouter des filtres…</button>` +
    `</section>
    <section><h3>Présentation des filtres</h3>
    <label>Hauteur maximale des listes dépliées <input type="number" min="0" max="1500" data-o="liste_max" data-zero="1" value="` +
    `${+opt('liste_max', 0) || ''}" placeholder="aucune limite" style="width:120px"> px</label>
    <label>` +
    `<input type="checkbox" data-o="filtres_sous_ouvert"${opt('filtres_sous_ouvert', false) === true ? ' checked' : ''}> Listes à cases (choix multiples) dépliées par défaut</label>` +
    `${blocStyleTexte('filtre')}${blocStyleTexte('valeurs')}</section>`
  );
}
// Un palier de couleur d'une barre du Suivi (élément i, palier j)
function palierHtml(x, i, q, j) {
  const IJ = `data-i="${i}" data-j="${j}"`;
  const seuil =
    j === 0
      ? `<span class="pal-lab">${x.paliers[1] ? 'Moins de ' + x.paliers[1].de + ' %' : 'Toutes les valeurs'}</span>`
      : `<span class="pal-lab">À partir de</span><input type="number" min="0" max="1000" data-a="pp" ${IJ} data-f="de" value="${q.de}" style="width:70px" aria-label="Seuil"> %`;
  return (
    `<div class="rg-l2">${seuil}<input type="color" data-a="pp" ${IJ} data-f="couleur" value="${q.couleur}" aria-label="Couleur">` +
    `${j > 0 ? btn('pp-del', IJ, ICO_SUPPR, 'Retirer ce palier') : ''}</div>`
  );
}
function blocProg() {
  const P = cfg.prog,
    selV = (at, v, vide) => selectHtml(at, colsOpt(allCols), v, vide);
  return (
    `<section><h3>Affichage</h3>
    <label>Titre <input type="text" data-o="prog_titre" value="` +
    `${esc(opt('prog_titre', 'Suivi'))}" placeholder="Suivi"></label>
    <label>Tri des barres ` +
    `${selectHtml(
      'data-a="pg-tri"',
      [
        ['nom', 'Par nom'],
        ['res', 'Par résultat']
      ],
      P.tri === 'nom' ? 'nom' : 'res'
    )}</label>
    ` +
    `${P.tri === 'nom' ? '' : lig('Sens', sensBtn('sens-pg', '', P.tri, ['Du plus petit au plus grand', 'Du plus grand au plus petit']))}
    <div class="rg-sous">Lignes à masquer (tous les éléments)</div>
    <label>` +
    `<input type="checkbox" data-a="pg" data-f="masq"${P.masq ? ' checked' : ''}> Lignes incomplètes (nom ou valeur vide)</label>
    <label>` +
    `<input type="checkbox" data-a="pg" data-f="masqZero"${P.masqZero ? ' checked' : ''}> Valeur égale à 0</label>
    <p class="vide note">Chaque élément affiche une table de Grist : une barre par ligne. Les valeurs sont calculées dans Grist. Elles ne changent pas avec la recherche ni avec les filtres de la carte.</p>` +
    `</section>
    <section><h3>Lien vers la carte</h3>${blocLiens()}</section>
    ` +
    `${(() => {
      const elt = (x, i) => {
        const A = `data-a="pi" data-i="${i}"`,
          colsT = x.tab ? colsOpt(colsDe(x.tab), c => libelT(x.tab, c)) : [],
          pct = !!(x.tab && formatPct(x.tab, x.cv));
        return rgd(
          'pi',
          i,
          '',
          x.o,
          `<span class="rg-nom">${esc(x.nom || 'Élément ' + (i + 1))}</span>${warnInd(x) ? '<small class="res warn">⚠ à compléter</small>' : ''}<span class="rg-btns">` +
            `${btn('pi-up', `data-i="${i}"`, '▲', 'Monter')}${btn('pi-down', `data-i="${i}"`, '▼', 'Descendre')}` +
            `${btn('pi-dup', `data-i="${i}"`, '⧉', 'Dupliquer l’élément')}${btn('pi-del', `data-i="${i}"`, ICO_SUPPR, 'Supprimer l’élément')}</span>`,
          `<div class="rg-sous">Données</div>
      <label>Titre de l’élément <input type="text" ` +
            `${A} data-f="nom" value="${esc(x.nom)}" placeholder="ex. Contrôles réalisés" style="max-width:260px">` +
            `</label>
      <label>Table ${selectHtml(`${A} data-f="tab" aria-label="Table"`, tabsOpt(), x.tab, 'Choisir une table…')}</label>
      ` +
            `${
              x.tab
                ? `<label>Une barre par… ${selectHtml(`${A} data-f="cn" aria-label="Une barre par (colonne)"`, colsT, x.cn, 'Colonne…')}</label>
      <label>Valeur affichée ` +
                  `${selectHtml(
                    `${A} data-f="cv" aria-label="Valeur affichée (colonne)"`,
                    colsT.filter(([v]) => v !== x.cn),
                    x.cv,
                    'Colonne…'
                  )}</label>
      ` +
                  (x.cv
                    ? `<p class="vide note">${pct ? 'Une colonne au format Pourcentage dans Grist affiche une barre de pourcentage.' : 'La colonne choisie n’est pas au format Pourcentage dans Grist. Les valeurs s’affichent telles quelles, sans « % ».'}</p>`
                    : '')
                : ''
            }
      <label>Colonne des points correspondant à la barre (pour le lien vers la carte) ` +
            `${selV(`${A} data-f="grp"`, x.grp, 'Aucune (pas de lien)')}</label>
      <label>Filtre de la carte qui agit sur cet élément ${selectHtml(
        `${A} data-f="flt"`,
        cfg.filtres
          .filter(f => f.c && (f.type === 'unique' || f.type === 'multi'))
          .map(f => [f.c, f.nom || libel(f.c)]),
        x.flt,
        'Aucun'
      )}</label>
      ` +
            (x.flt
              ? `<label>Colonne de la table comparée au filtre ${selectHtml(`${A} data-f="fltCol"`, colsT, x.fltCol, 'Colonne…')}</label>
      <p class="vide note">Quand une valeur est choisie dans ce filtre, seules les lignes où cette colonne a la même valeur s’affichent. Sans valeur choisie, ce sont les lignes où elle est vide (ex. le total de tous les départements).</p>`
              : '') +
            `
      <label>Description (facultatif) <input type="text" ` +
            `${A} data-f="texte" value="${esc(x.texte)}" placeholder="Texte affiché sous le titre" style="max-width:260px">` +
            `</label>
      ${sd(
        'sd:pi' + i + ':bar',
        'Barre',
        `
      ${pct ? `<label><input type="checkbox" ${A} data-f="reste"${x.reste ? ' checked' : ''}> Afficher la part non atteinte (2ᵉ couleur)</label>` : ''}` +
          `${pct && x.reste ? `<label>Couleur de la part non atteinte <input type="color" ${A} data-f="couleurReste" value="${x.couleurReste}"></label>` : ''}
      ` +
          (!pct
            ? `<label>Couleur des barres <input type="color" data-a="pp" data-i="${i}" data-j="0" data-f="couleur" value="` +
              `${x.paliers[0].couleur}"></label>`
            : `<div class="rg-sous">Couleur de la barre selon le résultat</div>${x.paliers.map((q, j) => palierHtml(x, i, q, j)).join('')}` +
              `${btn('pp-add', `data-i="${i}"`, '+ palier de couleur')}`)
      )}
      ` +
            `${sd(
              'sd:pi' + i + ':txt',
              'Texte et légende',
              `${pct && (x.reste || x.paliers.length > 1) ? `<label><input type="checkbox" ${A} data-f="leg"${x.leg ? ' checked' : ''}> Afficher la légende en haut des barres</label>` : ''}
      ` +
                `${pct && x.reste ? `<label>Légende de la couleur principale <input type="text" ${A} data-f="libOk" value="` + `${esc(x.libOk)}" placeholder="ex. réalisés" style="max-width:140px"></label>` + `<label>Légende de la part non atteinte <input type="text" ${A} data-f="libReste" value="` + `${esc(x.libReste)}" placeholder="ex. restants" style="max-width:140px"></label>` : ''}
      ` +
                (x.cv
                  ? `<label>Valeur écrite sur chaque ligne <select ${A} data-f="val">${(pct && x.reste
                      ? [
                          ['deux', 'Les deux parts'],
                          ['ok', 'Seulement la part principale'],
                          ['reste', 'Seulement le reste'],
                          ['rien', 'Aucune']
                        ]
                      : [
                          ['ok', 'La valeur'],
                          ['rien', 'Aucune']
                        ]
                    )
                      .map(
                        ([v, t]) =>
                          `<option value="${v}"${x.val === v || (v === 'ok' && !(pct && x.reste) && x.val !== 'rien') ? ' selected' : ''}>${t}</option>`
                      )
                      .join('')}</select>` +
                    `</label>${pct && x.reste && x.val !== 'rien' ? `<label><input type="checkbox" ${A} data-f="etiq"${x.etiq ? ' checked' : ''}> Écrire le libellé après chaque valeur (ex. « 57 % ciblés »)</label>` : ''}`
                  : '')
            )}`
        );
      };
      let k = 0;
      return P.pages
        .map((g, p) =>
          rgd(
            'pg',
            p,
            '',
            g.o,
            `<span class="rg-nom">${esc(g.nom)}</span><small class="res">${g.elts.length} élément` +
              `${g.elts.length > 1 ? 's' : ''}</small><span class="rg-btns">${btn('pg-up', `data-i="${p}"`, '▲', 'Monter')}` +
              `${btn('pg-down', `data-i="${p}"`, '▼', 'Descendre')}${btn('pg-del', `data-i="${p}"`, ICO_SUPPR, 'Supprimer la page')}</span>`,
            lig(
              'Nom de la page',
              `<input type="text" data-a="pg-nom" data-i="${p}" value="${esc(g.nom)}" placeholder="affiché sur le bouton" style="flex:1;min-width:120px" aria-label="Nom de la page">`,
              ' rg-lgl'
            ) +
              lig(
                'Texte du lien',
                `<input type="text" data-a="pg-lien" data-i="${p}" value="${esc(g.lien)}" maxlength="120" ` +
                  `placeholder="vide : « ${esc(P.lien || 'aucun lien')} »" style="flex:1;min-width:120px" aria-label="Texte du lien sous les barres de cette page">`,
                ' rg-lgl'
              ) +
              `${g.elts.map(x => elt(x, k++)).join('')}<button type="button" class="rg-ajout" data-a="pi-add" data-i="` +
              `${p}">+ Ajouter un élément</button>`
          )
        )
        .join('');
    })()}
    <button type="button" class="rg-ajout" data-a="pg-add">+ Ajouter une page</button>`
  );
}
function blocEtiquette(k, titre) {
  const e = cfg.etiquettes[k],
    D = `data-a="et" data-ek="${k}"`,
    S = (f, ch, v) => selectHtml(`${D} data-f="${f}"`, ch, v);
  const corps =
    `    <label>Forme ${S(
      'forme',
      [
        ['point', 'Identique au point'],
        ['rond', 'Rond'],
        ['goutte', 'Goutte'],
        ['carre', 'Carré'],
        ['losange', 'Losange'],
        ['triangle', 'Triangle'],
        ['aucune', 'Aucun symbole']
      ],
      e.forme
    )}</label>
    <label>Couleur ` +
    `${S(
      'couleur',
      [
        ['point', 'Identique au point'],
        ['fixe', 'Couleur fixe']
      ],
      e.couleur
    )} ` +
    `${e.couleur === 'fixe' ? `<input type="color" ${D} data-f="coul" value="${e.coul}" aria-label="Couleur">` : ''}</label>
    <label>Contenu ` +
    `${S(
      'contenu',
      [
        ['point', 'Identique au point'],
        ['rien', 'Rien'],
        ['texte', 'Texte ou emoji fixe']
      ].concat(k === 'liste' ? [['colonne', 'Valeur d’une colonne']] : []),
      e.contenu
    )}
      ` +
    `${e.contenu === 'texte' ? `<input type="text" ${D} data-f="texte" value="${esc(e.texte)}" placeholder="ex. ● ou AF" style="max-width:110px" aria-label="Texte">` : e.contenu === 'colonne' ? `<select ${D} data-f="col"><option value="">Choisir…</option>${allCols.map(c => `<option value="${esc(c)}"${c === e.col ? ' selected' : ''}>${esc(libel(c))}</option>`).join('')}</select>` : ''}</label>
    <label>Taille du symbole <input type="number" min="12" max="44" ` +
    `${D} data-f="taille" value="${e.taille}"> px</label>`;
  return titre ? `<section><h3>${titre}</h3>${corps}</section>` : corps;
}
function blocBarre() {
  const b = cfg.barre,
    D = 'data-a="bb"';
  return (
    `<section><h3>Apparence de la barre</h3>
    <label>Emplacement <select ` +
    `${D} data-f="pos">${Object.keys(BARRE_POS)
      .map(p => `<option${p === b.pos ? ' selected' : ''}>${p}</option>`)
      .join('')}</select>` +
    `</label>
    <label>Les boutons se suivent ${selectHtml(
      `${D} data-f="sens"`,
      [
        ['h', 'côte à côte'],
        ['v', 'les uns sous les autres']
      ],
      b.sens
    )}</label>
    <label>Taille des boutons <input type="number" min="26" max="60" ` +
    `${D} data-f="taille" value="${b.taille}"> px</label>
    <label>Forme ` +
    `${selectHtml(
      `${D} data-f="forme"`,
      [
        ['carre', 'Carré'],
        ['arrondi', 'Coins arrondis'],
        ['rond', 'Rond']
      ],
      b.forme
    )}</label>
    <label>Fond <input type="color" ` +
    `${D} data-f="fond" value="${b.fond}"></label>
    <label>Bordure <input type="color" ` +
    `${D} data-f="bordc" value="${b.bordc}"> <input type="number" min="0" max="4" ` +
    `${D} data-f="borde" value="${b.borde}" style="width:56px"> px</label></section>
    ` +
    `${blocBoutonsBarre()}`
  );
}
function blocEntete(k) {
  const h = cfg.entetes[k],
    D = `data-a="eh" data-h="${k}"`;
  return (
    `<section><h3>En-tête ${k === 'popup' ? 'du popup' : 'de la fiche'}</h3>
    <label>Titre ` +
    `${selectHtml(`${D} data-f="titre"`, colsOpt(allCols), h.titre, libNom())}</label>
    <div class="rg-sous">Sous-titre (une ou plusieurs colonnes, séparées par « · »)</div>
    ` +
    `${h.sous
      .map((c, i) => {
        const S = `data-h="${k}" data-i="${i}"`;
        return (
          `<div class="rg-sec">${selectHtml(`data-a="eh-s" ${S} aria-label="Colonne du sous-titre ${i + 1}"`, colsOpt(allCols), c, 'Choisir une colonne…')}` +
          `${btn('eh-sup', S, '▲', 'Monter')}${btn('eh-sdown', S, '▼', 'Descendre')}` +
          `${btn('eh-sdel', S, ICO_SUPPR, 'Retirer')}</div>`
        );
      })
      .join('')}
    <button type="button" data-a="eh-sadd" data-h="` +
    `${k}">＋ Ajouter une colonne au sous-titre</button>
    <label><input type="checkbox" ` +
    `${D} data-f="etiq"${h.etiq ? ' checked' : ''}> Afficher l’étiquette de la règle d’affichage des points</label>
    <label>Fond ` +
    `${selectHtml(
      `${D} data-f="fond"`,
      [
        ['neutre', 'Gris clair'],
        ['point', 'Couleur du point'],
        ['perso', 'Couleur personnalisée']
      ],
      h.fond
    )}
      ` +
    `${h.fond === 'perso' ? `<input type="color" ${D} data-f="fondc" value="${h.fondc}" aria-label="Couleur du fond">` : ''}</label>
    <label>` +
    `<input type="checkbox" data-a="eh-txt-on" data-h="${k}"${h.txtc ? ' checked' : ''}> Couleur du titre de l’en-tête <input type="color" ` +
    `${D} data-f="txtc" value="${h.txtc || '#161616'}"${h.txtc ? '' : ' disabled'} aria-label="Couleur du titre">` +
    `</label>
    <label>Taille du titre de l’en-tête <input type="number" min="0" max="30" ` +
    `${D} data-f="taille" value="${h.taille || ''}" placeholder="automatique" style="width:110px"> px</label></section>`
  );
}
const oeil = n =>
  `<label class="oeil" data-aide="Afficher ou masquer ce bouton"><input type="checkbox" data-o="` +
  `${n}"${opt(n, true) !== false ? ' checked' : ''} aria-label="Afficher ce bouton">` +
  `<span aria-hidden="true">👁</span></label>`;
const rangeeIti = (t, cle, def, aff) =>
  lig(
    t,
    `${aff ? oeil(aff) : ''}<input type="text" data-o="${cle}" value="${esc(opt(cle, def))}" aria-label="Nom du bouton : ` +
      `${esc(t)}" style="flex:1;min-width:140px">`
  );
function blocIti() {
  return (
    sectionElt('iti', 'Itinéraire') +
    `<section><h3>Départ et arrivée</h3>
    <label>Nom du départ <input type="text" data-o="iti_lib_dep" value="` +
    `${esc(opt('iti_lib_dep', ITI_DEP))}"></label>
    <label>Nom de l’arrivée <input type="text" data-o="iti_lib_arr" value="` +
    `${esc(opt('iti_lib_arr', ITI_ARR))}"></label>
    <label>Texte d’aide dans les champs <input type="text" data-o="iti_ph" value="` +
    `${esc(opt('iti_ph', ITI_PH))}"></label></section>
    <section><h3>Boutons du volet</h3>` +
    `<p class="vide note">L’œil affiche ou masque un bouton. Modifiez son nom dans le champ.</p>
    ` +
    `${rangeeIti('Ajout', 'iti_lib_tous', ITI_TOUS, 'iti_aff_tous')}
    ${lig('Optimiser par', `${oeil('iti_aff_opt')}<span>le trajet</span>`)}
    ` +
    `${lig('', selectHtml('data-o="iti_col" aria-label="Colonne d’optimisation"', colsOpt(allCols), opt('iti_col', ''), 'Aucune colonne'))}
    <p class="vide note">Le menu « Optimiser par » apparaît dès qu’un ordre est proposé. Les étapes sont d’abord rangées par le trajet, automatiquement. Le bouton de la colonne est un interrupteur : un second appui revient au trajet (pour une colonne de type Choix, l’ordre des choix dans Grist est utilisé).</p>
    ` +
    `${rangeeIti('Validation', 'iti_lib_valider', 'Valider l’itinéraire')}
    ` +
    `${rangeeIti('Export court', 'iti_lib_exp1', 'Exporter l’itinéraire', 'iti_aff_exp1')}
    ` +
    `${rangeeIti('Export complet', 'iti_lib_exp2', 'Exporter l’itinéraire et la fiche des points', 'iti_aff_exp2')}</section>
    <section>` +
    `<h3>Étapes</h3>
    <label><input type="checkbox" data-o="iti_niveau"` +
    `${opt('iti_niveau', true) !== false ? ' checked' : ''}> Afficher le symbole de chaque point (comme dans la liste des points)</label>
    <div class="rg-sous">Informations sous chaque étape (exports)</div>
    <p class="vide note">Colonnes écrites sous le nom de chaque point dans les exports, sur une ligne séparées par « · ». Exemple : identifiant et adresse.</p>
    ` +
    `${optCase('iti_risque', 'Afficher l’étiquette de la règle d’affichage')}${blocListe('i')}</section>
    ${blocEnrMission()}
    <section>` +
    `<details><summary>Avancé : service de calcul d’itinéraire</summary><label>Adresse du service de calcul d’itinéraire <input type="text" data-o="iti_url" value="` +
    `${esc(opt('iti_url', 'https://data.geopf.fr/navigation/itineraire'))}">` +
    `</label>
    <label>Ressource <input type="text" data-o="iti_resource" value="` +
    `${esc(opt('iti_resource', 'bdtopo-osrm'))}"></label></details></section>`
  );
}
// Enregistrement des missions validées : une ligne par établissement dans la table choisie
function blocEnrMission() {
  const tn = opt('iti_enr_table', ''),
    cT = tn ? colsDe(tn) : [],
    selT = (o, vide) =>
      selectHtml(
        `data-o="${o}"`,
        colsOpt(cT, c => libelT(tn, c)),
        opt(o, ''),
        vide
      );
  return (
    `<section><h3>Enregistrer les missions validées</h3>
    <p class="vide note">À chaque clic sur « Valider », une ligne par établissement de l’itinéraire est ajoutée dans la table choisie. ` +
    `Ajoutez-y vous-même dans Grist les colonnes à remplir au retour (ex. case « Vu »). Les personnes sans droit de modification du document voient un message « mission non enregistrée ».</p>
    ` +
    lig(
      'Table',
      selectHtml('data-o="iti_enr_table" aria-label="Table des missions"', tabsOpt(), tn, 'Ne pas enregistrer'),
      ' rg-lgl'
    ) +
    (tn
      ? lig('Colonne à remplir', selT('iti_enr_siret', 'Choisir…'), ' rg-lgl') +
        lig('avec la valeur de', selCol('data-o="iti_enr_src"', opt('iti_enr_src', ''), 'Nom du point'), ' rg-lgl') +
        `<p class="vide note">Si la colonne à remplir est une référence vers la table de la carte, la ligne de l’établissement y est reliée directement.</p>` +
        lig('Date de validation', selT('iti_enr_date', 'Ne pas remplir'), ' rg-lgl') +
        lig('Numéro d’étape', selT('iti_enr_ordre', 'Ne pas remplir'), ' rg-lgl') +
        `<p class="vide note">Toutes les lignes d’une même validation reçoivent la même date et heure : une formule Grist peut s’en servir pour numéroter la mission.</p>`
      : '') +
    `</section>`
  );
}
// Tri de départ de la liste des points
const blocTri = () => {
  const L = triListe(),
    reste = [['@nom', libNom()], ...allCols.filter(c => c !== colNom()).map(c => [c, libel(c)])].filter(
      ([c]) => !L.includes(c)
    );
  const lignes = L.map((c, i) => {
    const X = `data-i="${i}"`;
    return (
      `<li><div class="rg-simple"><span class="rg-nom">${esc(c === '@nom' ? libNom() : libel(c))}</span>` +
      `<span class="rg-btns">${btn('tri-up', X, '▲', 'Monter')}${btn('tri-down', X, '▼', 'Descendre')}` +
      `${btn('tri-del', X, ICO_SUPPR, 'Retirer')}</span></div></li>`
    );
  }).join('');
  return (
    `<section><h3>Tri de la liste des points</h3>
    <p class="vide note">La liste est triée par nom. Cochez la case pour proposer un menu « Trier par » aux personnes qui consultent la carte.</p>
    <label>` +
    `<input type="checkbox" data-a="tri-on"${cfg.triOn ? ' checked' : ''}> Proposer un menu « Trier par » dans la liste</label>
    ` +
    `${cfg.triOn ? `<p class="vide note">La première ligne donne le tri au départ.</p><ul>` + `${lignes || '<li class="vide">Aucune colonne : la liste reste triée par nom.</li>'}</ul>` + `${menuAjout('tri', reste, 'tri-add', 'Ajouter une colonne')}${lig('Sens', sensBtn('sens-tri', '', cfg.triDir, ['Croissant (A → Z, 0 → 9)', 'Décroissant (Z → A, 9 → 0)']))}` : ''}
  </section>`
  );
};
function blocLiens() {
  // texte (ou emoji) du lien sous chaque barre, et sa position
  const P = cfg.prog;
  return (
    `<p class="vide note">Ce lien, sous chaque barre, affiche sur la carte uniquement les points de cette barre. Il faut pour cela choisir la colonne des points. Les filtres sont désactivés pendant ce temps. Laissez vide pour ne pas afficher de lien. Chaque page peut avoir son propre texte : voir le réglage de la page, sous son nom.</p>
    <label>Texte du lien <input type="text" data-a="pg" data-f="lien" value="` +
    `${esc(P.lien)}" placeholder="ex. ${esc(LIEN_DEF)} ou 🗺️" maxlength="120">` +
    `</label>
    <label>Position ${selectHtml(
      `data-a="pg" data-f="lienPos"`,
      [
        ['g', 'À gauche, sous la barre'],
        ['d', 'À droite, sous la barre']
      ],
      P.lienPos
    )}</label>`
  );
}
function blocPointsPlus() {
  // regroupement, taille des points, liste des points
  return (
    `<section><h3>Taille et regroupement</h3>
    <label>Taille des points <input type="number" min="16" max="48" data-o="taille" value="` +
    `${+opt('taille', 30)}"> px</label>
    <label>Regroupement des points ` +
    `${sl('regroupement', [MODE_PROCHES, MODE_AUCUN, MODE_CLASSIQUE])}</label>
    <label>Distance de regroupement (points plus proches que cette distance) <input type="number" min="5" max="5000" step="5" data-o="distance_m" value="` +
    `${+opt('distance_m', 20)}"> m</label></section>
    <section><h3>Liste des points</h3>` +
    `<label><input type="checkbox" data-a="lav"${cfg.listeAvecFiltres ? ' checked' : ''}> S’ouvre en même temps que les filtres</label>` +
    `${blocElt('liste')}<div class="rg-sous">Symbole devant le nom</div>${blocEtiquette('liste')}</section>
    ${blocTri()}`
  );
}
function blocTailles(champs) {
  return `<section><h3>Tailles</h3>${champs.join('')}</section>`;
}
const champNb = (o, t, mn, mx, d, u) =>
  `<label>${t} <input type="number" min="${mn}" max="${mx}" data-o="${o}" value="${+opt(o, d)}"> ${u || 'px'}</label>`;
function contenuOnglet() {
  if (onglet === 'points')
    return (
      `<section><h3>Style par défaut des points</h3><div class="rg-l2"><label>Couleur <input type="color" data-a="defc" value="` +
      `${cfg.defaut.couleur}"></label><label>Forme ${selForme('data-a="deff"', cfg.defaut.forme)}</label>` +
      `<label>Bordure <input type="color" data-a="defbc" value="${cfg.defaut.bordc}" aria-label="Couleur de la bordure"> <input type="number" min="0" max="8" data-a="defbe" value="` +
      `${cfg.defaut.borde}" style="width:56px" aria-label="Épaisseur de la bordure"> px</label>` +
      `</div></section>
    <section><h3>Point sélectionné</h3><div class="rg-l2">` +
      `<label>Halo autour du point ${selectHtml(
        'data-o="sel_signal"',
        [
          ['contour', 'Contour'],
          ['pulse', 'Halo animé'],
          ['both', 'Contour et halo animé']
        ],
        opt('sel_signal', 'contour')
      )}</label>` +
      `<label>Couleur <input type="color" data-o="sel_couleur" value="${coul(opt('sel_couleur', '')) || '#000091'}" aria-label="Couleur du halo">` +
      `</label></div></section>
    <section><h3>Règles d’affichage des points</h3>` +
      `<p class="vide note">Une règle donne un style aux points qui respectent toutes ses conditions : couleur, forme, bordure, contenu, badge ou halo animé. Si plusieurs règles donnent la même couleur, forme ou contenu, la première règle de la liste s’applique.</p>
    ` +
      `${cfg.regles.map(carteRegle).join('')}<button type="button" class="rg-ajout" data-a="radd">＋ Ajouter une règle</button></section>` +
      blocPointsPlus()
    );
  if (onglet === 'popup') {
    const reinit = t =>
      `<div class="rg-pied-onglet"><button type="button" data-a="reset" data-t="` +
      `${t}">${'Réinitialiser ' + (t === 'popup' ? 'le popup' : 'la fiche')}</button></div>`;
    return (
      noteStyleGrist +
      optCase('lisere', 'Liseré de la couleur du point à gauche de l’en-tête (popup et fiche)') +
      sd(
        'sd:popup',
        'Popup',
        optCase('pop_fiche', 'Afficher le bouton « Voir la fiche complète » dans le popup') +
          optCase('pop_iti', 'Afficher le bouton « ＋ Itinéraire » dans le popup') +
          blocEntete('popup') +
          `<section><h3>Colonnes du popup (clic sur un point)</h3>${blocListe('p')}</section>` +
          `<section><h3>Style du texte</h3><p class="vide note">Ce réglage vaut pour tous les champs du popup. « auto » garde la taille par défaut.</p>` +
          `${blocStyleUnique('pn', 'Noms des colonnes')}${blocStyleUnique('pv', 'Valeurs')}</section>` +
          blocTailles([
            champNb('larg_popup', 'Largeur du popup', 220, 640, 300),
            champNb('haut_popup', 'Hauteur maximale du contenu', 120, 700, 260),
            champNb('larg_noms', 'Part de la largeur réservée aux noms des champs (popup et fiche)', 15, 70, 38, '%')
          ]) +
          reinit('popup')
      ) +
      sd(
        'sd:fiche',
        'Fiche',
        optCase('fiche_iti', 'Afficher le bouton « Ajouter à l’itinéraire » en bas de la fiche') +
          blocFicheSections() +
          `<section><h3>Style du texte des listes de colonnes</h3><p class="vide note">Ce réglage vaut pour toutes les sections de type « Liste de colonnes ». « auto » garde la taille par défaut.</p>` +
          `${blocStyleUnique('fn', 'Noms des colonnes')}${blocStyleUnique('fv', 'Valeurs')}</section>` +
          `<section><h3>Ouverture</h3><label>Sections dépliées à l’ouverture ${sl('ouverture', ['Première section', 'Toutes', 'Aucune'])}</label></section>` +
          blocTailles([
            champNb('larg_fiche', 'Largeur de la fiche', 320, 760, 400),
            champNb('taille_fiche', 'Taille du texte', 10, 24, 14)
          ]) +
          reinit('fiche')
      )
    );
  }
  if (onglet === 'iti') return blocIti();
  if (onglet === 'barre') return blocBarre();
  if (onglet === 'encarts') return blocEncarts();
  if (onglet === 'filtres') return blocFiltres();
  if (onglet === 'messages') return blocMessages();
  if (onglet === 'prog') return blocProg();
  return (
    `<section><h3>Aides au survol</h3>
    <label><input type="checkbox" data-o="aide_on"` +
    `${opt('aide_on', true) !== false ? ' checked' : ''}> Afficher une info-bulle quand on survole un bouton</label>
    <label>Délai avant affichage <input type="number" min="0" max="3000" data-o="aide_delai" value="` +
    `${+opt('aide_delai', 400)}" style="width:72px"> ms · taille du texte <input type="number" min="10" max="20" data-o="aide_taille" value="` +
    `${+opt('aide_taille', 12)}" style="width:56px"> px</label>
    <label>Fond de l’info-bulle <input type="color" data-o="aide_fond" value="` +
    `${hex(opt('aide_fond', '')) || '#161616'}"> Texte <input type="color" data-o="aide_coul" value="` +
    `${hex(opt('aide_coul', '')) || '#ffffff'}"></label>
    <p class="vide note">Rédigez l’aide au survol de chaque élément dans son propre onglet (Filtres, Itinéraire…). Pour les boutons de la barre, utilisez l’onglet Barre de boutons.</p>` +
    `</section>
    <section><h3>Apparence</h3>
    ${optStyleGrist()}
    <label>Police d’écriture ` +
    `${sl('police', Object.keys(POLICES))}</label>
    <p class="vide note">Police de tous les textes du widget.</p>` +
    `</section>
    ${blocSauvegarde()}`
  );
}
const AIDES_ONGLET = {
  points: '',
  popup:
    'Popup (clic sur un point) et fiche complète (ouverte depuis le popup, en sections pliables : liste de colonnes ou tableau de lignes d’une autre table).',
  encarts:
    'Les panneaux en haut de la carte : leur ordre, leur titre, leur cadre et les éléments qu’ils contiennent. Un élément qui n’est dans aucun panneau n’est pas affiché.',
  filtres:
    'Réglages de la recherche, de la recherche de commune et des filtres : liste à cases, liste déroulante, case ou bouton oui/non, curseur.',
  messages: 'Bandeau temporaire affiché sur la carte, dont le texte est lu dans une table Grist.',
  prog: 'Barres d’avancement calculées à partir des colonnes de votre choix, éventuellement classées selon une colonne.',
  barre:
    'Choisissez les boutons affichés directement sur la carte (zoom, légende, itinéraire…) et leur ordre. Un bouton placé sur la carte n’est plus affiché dans les panneaux.',
  iti: 'Bouton d’itinéraire, titre, avertissements et service de calcul.',
  general:
    'Aides au survol, police, et export des réglages. Les autres réglages se trouvent dans l’onglet de l’élément concerné.'
};
const avertOnglet = () => ({
  points: cfg.regles.filter(r => !regleActive(r)).length,
  filtres: cfg.filtres.filter(f => !f.c).length,
  prog: cfg.prog.inds.filter(warnInd).length,
  messages: cfg.message.tab && cfg.message.col && !msgTexte() ? 1 : 0,
  popup: cfg.sections.filter(x =>
    x.type === 'lie' ? !x.lie.table || !x.lie.cle || !x.lie.cols.some(c => c.c) : !x.cols.length
  ).length
});
function majCfgClasses() {
  const b = document.body;
  if (b && b.classList)
    b.classList.toggle('cfg-large', modal.classList.contains('ouvert') && !modal.classList.contains('reduit'));
}
const cleLib = ks => ks.map(k => (LIB[k] || [])[0]).filter(Boolean); // réglages (hors cfg) remis à zéro par « Réinitialiser cet onglet »
const CLES_ONGLET = {
  points: [
    'taille',
    'regroupement',
    'distance_m',
    ...cleLib(['liste']),
    'lib_liste2',
    'ico_liste',
    'ico_liste2',
    'ouv_liste'
  ],
  popup: [
    'lisere',
    'larg_popup',
    'haut_popup',
    'larg_noms',
    'pn_taille',
    'pn_fonte',
    'pn_coul_on',
    'pn_coul',
    'pv_taille',
    'pv_fonte',
    'pv_coul_on',
    'pv_coul'
  ],
  fiche: [
    'lisere',
    'larg_fiche',
    'taille_fiche',
    'ouverture',
    'fn_taille',
    'fn_fonte',
    'fn_coul_on',
    'fn_coul',
    'fv_taille',
    'fv_fonte',
    'fv_coul_on',
    'fv_coul'
  ],
  filtres: ['commune_filtre', 'commune_contour', 'liste_max', ...cleLib(['q', 'commune']), 'aide_q'],
  iti: [
    'iti_lib_dep',
    'iti_lib_arr',
    'iti_ph',
    'iti_niveau',
    'iti_col',
    'iti_aff_tous',
    'iti_aff_opt',
    'iti_aff_exp1',
    'iti_aff_exp2',
    'iti_lib_tous',
    'iti_risque',
    'iti_lib_valider',
    'iti_lib_exp1',
    'iti_lib_exp2',
    'iti_url',
    'iti_resource',
    'iti_titre',
    'iti_avert',
    'iti_avert_pied',
    'iti_enr_table',
    'iti_enr_siret',
    'iti_enr_src',
    'iti_enr_date',
    'iti_enr_ordre',
    ...cleLib(['iti']),
    'ico_iti',
    'aide_iti'
  ],
  prog: [...cleLib(['prog']), 'ico_prog', 'prog_titre'],
  barre: ['taille_legende', 'larg_pop_leg', 'haut_pop_leg'],
  general: ['police', 'style_grist', 'aide_on', 'aide_delai', 'aide_taille', 'aide_fond', 'aide_coul']
};
function dessiner() {
  const y = (modal.querySelector('.rg-corps') || {}).scrollTop || 0,
    av = avertOnglet();
  modal.innerHTML =
    `<div class="rg-onglet-reduit"><button type="button" data-a="reduire" aria-label="Rouvrir les réglages">⚙ Réglages ▸</button>` +
    `</div><div class="rg-boite" role="dialog" aria-label="Configurer le widget">` +
    `<div class="rg-tete"><h2>Configurer le widget <small class="rg-ver">version ` +
    `${VERSION}</small></h2><span id="rg-etat" class="rg-etat">${esc(etatSauv)}</span>` +
    `${btn('reduire', '', '◂ Réduire', 'Réduire pour voir toute la carte')}` +
    `${btn('fermer', '', 'Fermer')}</div>
    <div class="rg-onglets" role="tablist">` +
    `${[
      ['points', 'Points'],
      ['popup', 'Popup et fiche'],
      ['filtres', 'Filtres'],
      ['encarts', 'Panneaux'],
      ['iti', 'Itinéraire'],
      ['prog', 'Suivi'],
      ['barre', 'Barre de boutons'],
      ['messages', 'Bande d’informations'],
      ['general', 'Général']
    ]
      .map(
        ([k, t]) =>
          `<button type="button" role="tab" data-a="onglet" data-t="${k}" aria-pressed="` +
          `${onglet === k}" aria-selected="${onglet === k}">${t}${av[k] ? ` <span class="warn" title="Réglages incomplets">⚠ ${av[k]}</span>` : ''}</button>`
      )
      .join('')}</div>
    <div class="rg-corps">` +
    (erreurAcces
      ? `<p style="color:#e1000f;font-size:13px">Impossible de lire toutes les colonnes : vérifiez que le widget est en « Accès complet » dans le panneau de droite de Grist.</p>`
      : '') +
    `${picker ? blocPicker() : (AIDES_ONGLET[onglet] ? `<p class="rg-aide">${AIDES_ONGLET[onglet]}</p>` : '') + contenuOnglet() + (onglet === 'popup' ? '' : `<div class="rg-pied-onglet"><button type="button" data-a="reset">Réinitialiser cet onglet</button></div>`)}</div></div>`;
  modal.querySelector('.rg-corps').scrollTop = y;
  modal.querySelectorAll('summary, .rg-simple').forEach(x => {
    if (poigneeDe(x)) {
      x.draggable = true;
      x.dataset.dnd = '1';
      x.title = 'Glisser pour changer l’ordre';
    }
  });
}
function fermerReglages() {
  modal.classList.remove('ouvert');
  picker = null;
  majCfgClasses();
  msgSig = '';
  planifierMessages();
}
function bandeau(texte, duree, style = 'urgent') {
  // petit message d'information sur la carte (refus d'accès, mission enregistrée, etc.)
  fermerMessage();
  const [fond, coul] = MSG_STYLES[style] || MSG_STYLES.urgent;
  msgEl.style.background = fond;
  msgEl.style.color = coul;
  msgEl.style.borderLeft = '5px solid ' + coul;
  msgEl.className = 'ouvert haut';
  msgEl.querySelector('.txt').textContent = texte;
  clearTimeout(msgFin);
  msgFin = setTimeout(fermerMessage, duree || 7000);
}
function ecrireEtConfirmer(delai) {
  // écrit les réglages, puis attend que Grist les renvoie : preuve que l'enregistrement a vraiment eu lieu
  const ts = Date.now() + '-' + Math.random().toString(36).slice(2, 6);
  opts._maj = ts;
  opts.cfg = cfg;
  const prec = attente; // écriture précédente encore en attente : elle partage le résultat de celle-ci (évite un faux « non enregistré »)
  return new Promise(res => {
    let t = null;
    const fin = ok => {
      clearTimeout(t);
      if (attente && attente.ts === ts) attente = null;
      res(ok);
      if (prec && prec.fin) prec.fin(ok);
    };
    t = setTimeout(() => fin(false), delai || 4000);
    attente = { ts, ok: () => fin(true), fin };
    Promise.resolve()
      .then(() => (grist.setOptions ? grist.setOptions(opts) : grist.setOption('cfg', cfg)))
      .catch(() => fin(false));
  });
}
async function demanderConfig() {
  // c'est Grist qui décide : le volet ne s'ouvre que si l'enregistrement est confirmé
  if (modal.classList.contains('ouvert')) {
    modal.classList.remove('reduit');
    majCfgClasses();
    return;
  }
  if (!optionsChargees) {
    bandeau('Les réglages se chargent : réessayez dans un instant.', 4000);
    return;
  }
  if (!/[?&]config=force/.test(location.search) && !(await ecrireEtConfirmer())) {
    bandeau(
      'Les réglages sont réservés aux personnes autorisées à modifier la structure du document : Grist n’a pas confirmé l’enregistrement.',
      12000
    );
    return;
  }
  ouvrirReglages();
}
function ouvrirReglages() {
  dessiner();
  modal.classList.add('ouvert');
  majCfgClasses();
}
function etat(t) {
  etatSauv = t;
  const e = document.getElementById('rg-etat');
  if (e) e.textContent = t;
}
function enregistrer() {
  clearTimeout(minuteur);
  etat('Enregistrement…');
  minuteur = setTimeout(() => {
    ecrireEtConfirmer().then(ok =>
      etat(ok ? '✓ Enregistré' : '⚠ Non enregistré : Grist n’a pas confirmé (droits insuffisants ?)')
    );
  }, 300);
}
function sauver(redessiner = true) {
  enregistrer();
  construire();
  if (redessiner) dessiner();
  chargerLiees(true);
}
modal.addEventListener('click', e => {
  if (e.target === modal) {
    fermerReglages();
    return;
  }
  const b = e.target.closest('button[data-a]');
  if (!b) return;
  const a = b.dataset.a,
    g = b.dataset.g,
    i = +b.dataset.i,
    r = +b.dataset.r,
    k = +b.dataset.k;
  const sure = () => {
    // confirmation en deux clics, sans fenêtre du navigateur (souvent bloquée dans Grist)
    if (b.dataset.arme === '1') return true;
    b.dataset.arme = '1';
    b.dataset.txt = b.textContent;
    b.textContent = 'Confirmer ?';
    b.classList.add('danger');
    setTimeout(() => {
      delete b.dataset.arme;
      b.textContent = b.dataset.txt;
      b.classList.remove('danger');
    }, 3000);
    return false;
  };
  const fait = actionListe(a, b, sure);
  if (fait === null) return;
  if (fait) {
    if (/^tri-/.test(a)) triU = null;
    sauver();
    return;
  }
  switch (a) {
    case 'fermer':
      fermerReglages();
      return;
    case 'reduire':
      modal.classList.toggle('reduit');
      majCfgClasses();
      return;
    case 'pk-open':
      picker = { g, q: '', sel: new Set() };
      dessiner();
      return;
    case 'pk-cancel':
      picker = null;
      dessiner();
      return;
    case 'pk-add': {
      const l = listeDe(picker.g);
      picker.sel.forEach(c => {
        if (!l.some(x => x.c === c))
          l.push(picker.g === 'f' ? nFiltre({ c, type: types[c] === 'Bool' ? 'oui' : 'multi' }) : nEntree({ c }));
      });
      picker = null;
      break;
    }
    case 'pk-all': {
      const it = [...modal.querySelectorAll('.pk-item')].filter(x => x.style.display !== 'none'),
        tout = it.length && it.every(x => x.querySelector('input').checked);
      it.forEach(x => {
        const c = x.querySelector('input');
        c.checked = !tout;
        if (tout) picker.sel.delete(c.dataset.c);
        else picker.sel.add(c.dataset.c);
      });
      const n = modal.querySelector('#pk-n');
      if (n) n.textContent = picker.sel.size;
      return;
    }
    case 'rdup':
      cfg.regles.splice(r + 1, 0, JSON.parse(JSON.stringify(cfg.regles[r])));
      break;
    case 'exp': {
      const o = {};
      Object.keys(opts).forEach(x => {
        if (x !== 'cfg' && x !== '_maj') o[x] = opts[x];
      });
      const ta = modal.querySelector('#rg-exp');
      ta.value = JSON.stringify({ cifi: 'configuration', version: VERSION, cfg, options: o });
      ta.select();
      let ok = false;
      try {
        ok = document.execCommand('copy');
      } catch (e) {
        /* copie manuelle */
      }
      etat(ok ? '✓ Réglages exportés et copiés' : 'Réglages exportés : copiez le texte');
      return;
    }
    case 'imp': {
      let o;
      try {
        o = JSON.parse(modal.querySelector('#rg-imp').value);
      } catch (e) {
        etat('⚠ Texte non reconnu');
        return;
      }
      if (!o || o.cifi !== 'configuration' || !o.cfg) {
        etat('⚠ Ce texte n’est pas une configuration de ce widget');
        return;
      }
      if (!sure()) return;
      cfg = norm(o.cfg);
      Object.keys(opts)
        .filter(x => x !== 'cfg')
        .forEach(x => {
          delete opts[x];
        });
      Object.assign(opts, optionsSures(o.options));
      break;
    }
    case 'reset': {
      if (!sure()) return;
      const o = b.dataset.t || onglet;
      if (o === 'points') {
        cfg.regles = [];
        cfg.defaut = nDef({});
        cfg.tri = [];
        cfg.triOn = false;
        cfg.triDir = 'asc';
      } else if (o === 'popup') {
        cfg.popup = [];
        cfg.entetes.popup = nEnt({});
      } else if (o === 'fiche') {
        cfg.sections = [];
        cfg.entetes.fiche = nEnt({});
      } else if (o === 'iti') {
        cfg.itiCols = [];
      } else if (o === 'encarts') {
        cfg.encarts = normEncarts(null);
        cfg.disposition = nDisp();
      } else if (o === 'filtres') {
        cfg.filtres = [];
        cfg.recherche = nRech({});
      } else if (o === 'messages') cfg.message = nMsg({});
      else if (o === 'prog') cfg.prog = nProg({});
      else if (o === 'barre') cfg.barre = nBarre({});
      if (o === 'points') cfg.etiquettes.liste = nEtq({});
      Object.keys(opts)
        .filter(x => (CLES_ONGLET[o] || []).includes(x))
        .forEach(x => {
          delete opts[x];
        });
      break;
    }
    case 'sens-lie': {
      const lien = cfg.sections[+g].lie,
        f = b.dataset.f;
      lien[f] = lien[f] === 'asc' ? 'desc' : 'asc';
      break;
    }
    case 'sens-tri':
      cfg.triDir = cfg.triDir === 'desc' ? 'asc' : 'desc';
      triU = null;
      break;
    case 'sens-pg':
      cfg.prog.tri = cfg.prog.tri === 'asc' ? 'desc' : 'asc';
      break;
    case 'onglet':
      onglet = b.dataset.t;
      menuOuvert = null;
      dessiner();
      return;
    case 'eh-sadd':
      cfg.entetes[b.dataset.h].sous.push('');
      break;
    case 'sadd':
      cfg.sections.push(nSec({ nom: 'Nouvelle section' }));
      break;
    case 'lc-add': {
      const l = cfg.sections[+g].lie.cols;
      l.push({ c: '', nom: '' });
      elOuverts.add(`lc:${g}:${l.length - 1}`);
      break;
    }
    case 'radd':
      cfg.regles.push(nRegle({ o: true, si: [{ c: '', op: '=', v: '' }], couleur: '#e1000f' }));
      break;
    case 'cadd':
      cfg.regles[r].si.push({ c: '', op: '=', v: '' });
      break;
    case 'cdel':
      cfg.regles[r].si.splice(k, 1);
      break;
    case 'ms-prev':
      msgTxt = msgTexte();
      if (msgTxt) afficherMessage();
      else bandeau('Aucun message : choisissez une table et une colonne contenant du texte.');
      return;
    case 'rc-add':
      cfg.recherche.cols.push({ c: '', nom: '' });
      break;
    case 'pp-add': {
      const X = cfg.prog.inds[i],
        l = X.paliers[X.paliers.length - 1];
      X.paliers.push({ de: X.paliers.length === 1 ? 50 : Math.min(1000, l.de + 10), couleur: '#2a9d8f' });
      break;
    }
    case 'pp-del': {
      const X = cfg.prog.inds[i];
      if (X.paliers.length > 1) X.paliers.splice(+b.dataset.j, 1);
      break;
    }
    case 'pg-add': {
      cfg.prog.pages.push(nPage({ nom: '', o: true }, cfg.prog.pages.length));
      break;
    }
    case 'pi-add': {
      const g = cfg.prog.pages[i];
      if (g) {
        g.elts.push(nInd({ nom: 'Nouvel élément', o: true }));
        g.o = true;
      }
      break;
    }
    case 'pi-dup': {
      const c = JSON.parse(JSON.stringify(cfg.prog.inds[i]));
      c.nom = (c.nom || 'Élément') + ' (copie)';
      c.o = true;
      const g = pageDe(i);
      g.elts.splice(g.elts.indexOf(cfg.prog.inds[i]) + 1, 0, nInd(c));
      break;
    }
    case 'bb-up':
    case 'bb-down': {
      const l = cfg.barre.boutons,
        vis = l.filter(x => x.on),
        p = vis.findIndex(x => x.id === b.dataset.e),
        q = vis[p + (a === 'bb-up' ? -1 : 1)];
      if (p >= 0 && q) {
        const i2 = l.findIndex(x => x.id === b.dataset.e),
          j2 = l.indexOf(q);
        [l[i2], l[j2]] = [l[j2], l[i2]];
      }
      break;
    }
    case 'enc-add': {
      let n = cfg.encarts.length + 1;
      while (cfg.encarts.some(x => x.id === 'e' + n)) n++;
      cfg.encarts.push(nEncart({ id: 'e' + n, titre: 'Nouveau panneau' }, n));
      elOuverts.add('enc:e' + n);
      break;
    }
    case 'tri-add': {
      const c = b.dataset.e;
      if (c && !cfg.tri.includes(c)) cfg.tri.push(c);
      triU = null;
      menuOuvert = null;
      break;
    }
    case 'en-el-add': {
      const [i, k] = b.dataset.e.split(':'),
        E = cfg.encarts[+i]; // ajouter un élément à un panneau (data-e = « n° du panneau:élément »), en le retirant du panneau où il était
      cfg.encarts.forEach(x => {
        x.elts = x.elts.filter(y => y !== k);
      });
      E.elts.push(k);
      menuOuvert = null;
      break;
    }
    case 'menu':
      menuOuvert = menuOuvert === b.dataset.m ? null : b.dataset.m;
      dessiner();
      return;
    case 'bb-del': {
      const x = cfg.barre.boutons.find(y => y.id === b.dataset.e);
      if (x) x.on = false;
      break;
    }
    case 'bb-add': {
      const x = cfg.barre.boutons.find(y => y.id === b.dataset.e);
      if (x) x.on = true;
      menuOuvert = null;
      break;
    }
    default:
      return;
  }
  sauver();
});
let cfgGlisse = null; // glisser-déposer des lignes de la configuration (le bouton ▲ de la ligne dit de quelle liste il s'agit)
modal.addEventListener('dragstart', e => {
  const s = e.target.closest && e.target.closest('[data-dnd]');
  cfgGlisse = s ? poigneeDe(s) : null;
  if (cfgGlisse && e.dataTransfer) {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', 'cifi');
  }
});
modal.addEventListener('dragover', e => {
  const s = cfgGlisse && e.target.closest && e.target.closest('[data-dnd]'),
    c = s && poigneeDe(s);
  modal.querySelectorAll('.depot').forEach(x => x.classList.remove('depot'));
  if (c && c !== cfgGlisse && (listeDeBouton(c) || {}).l === (listeDeBouton(cfgGlisse) || {}).l) {
    e.preventDefault();
    s.classList.add('depot');
  }
});
modal.addEventListener('drop', e => {
  const s = cfgGlisse && e.target.closest && e.target.closest('[data-dnd]'),
    c = s && poigneeDe(s);
  e.preventDefault();
  const ok = c && deposerListe(cfgGlisse, c);
  cfgGlisse = null;
  if (ok) sauver();
  else dessiner();
});
modal.addEventListener('dragend', () => {
  cfgGlisse = null;
  modal.querySelectorAll('.depot').forEach(x => x.classList.remove('depot'));
});
modal.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.o) {
    const n = t.dataset.o,
      v =
        t.type === 'checkbox'
          ? t.checked
          : t.type === 'number'
            ? (() => {
                const n = t.value === '' ? (t.dataset.zero ? 0 : +t.defaultValue) : +t.value;
                return Math.min(
                  t.max === '' || t.max == null ? Infinity : +t.max,
                  Math.max(+t.min || 0, isNaN(n) ? +t.min || 0 : n)
                );
              })()
            : t.value;
    opts[n] = v;
    construire();
    enregistrer();
    if (n.endsWith('_coul_on') || n === 'iti_enr_table') dessiner(); // nouvelle table : ses colonnes sont proposées
    return;
  }
  const a = t.dataset.a;
  if (!a) return;
  const g = t.dataset.g,
    i = +t.dataset.i,
    r = +t.dataset.r,
    k = +t.dataset.k,
    R = cfg.regles[r];
  switch (a) {
    case 'lib':
      listeDe(g)[i].nom = t.value;
      break;
    case 'rbm':
      R.bulle.t = t.value ? 'coin' : '';
      R.bulle.src = t.value === 'col' ? 'col' : '';
      break;
    case 'rbc':
      R.bulle.c = t.value;
      break;
    case 'rbe':
      R.bulle.e = t.value;
      break;
    case 'rbk':
      R.bulle.couleur = t.value;
      break;
    case 'rbn':
      R.bulle.nf = t.checked;
      break;
    case 'rbf':
      R.bulle.f = t.value;
      break;
    case 'rpum':
      R.pulse.on = !!t.value;
      if (t.value) R.pulse.rythme = t.value;
      break;
    case 'rpuc':
      R.pulse.couleur = t.value;
      break;
    case 'defbc':
      cfg.defaut.bordc = t.value;
      break;
    case 'defbe':
      cfg.defaut.borde = borne(t.value === '' ? 3 : +t.value || 0, 0, 8);
      break;
    case 'rnom':
      R.nom = t.value;
      break;
    case 'rdm':
      R.bordc = t.value ? '#161616' : '';
      if (t.value && !R.borde) R.borde = 3;
      break;
    case 'rdc':
      R.bordc = t.value;
      break;
    case 'rde':
      R.borde = borne(t.value === '' ? 3 : +t.value || 0, 0, 8);
      break;
    case 'eh': {
      const H = cfg.entetes[t.dataset.h];
      H[t.dataset.f] = lireChamp(t, x => +x.value || 0);
      break;
    }
    case 'eh-s':
      cfg.entetes[t.dataset.h].sous[+t.dataset.i] = t.value;
      break;
    case 'eh-txt-on':
      cfg.entetes[t.dataset.h].txtc = t.checked ? '#161616' : '';
      break;
    case 'ms': {
      const M = cfg.message,
        f = t.dataset.f;
      M[f] = lireChamp(t, x => Math.max(+x.min, Math.min(+x.max, +x.value || 0)));
      if (f === 'tab') M.col = '';
      break;
    }
    case 'pk-chk': {
      if (t.checked) picker.sel.add(t.dataset.c);
      else picker.sel.delete(t.dataset.c);
      const n = modal.querySelector('#pk-n');
      if (n) n.textContent = picker.sel.size;
      return;
    }
    case 'lie': {
      const lien = cfg.sections[+t.dataset.g].lie,
        f = t.dataset.f;
      if (f === 'afficherVide' || f === 'grpHide' || f === 'gs') lien[f] = t.checked;
      else if (f === 'max' || f === 'taille' || f === 'tailleTh') lien[f] = Math.max(0, +t.value || 0);
      else if (f === 'nc-on' || f === 'vc-on')
        lien[f.slice(0, 2)] = t.checked ? '#161616' : ''; // case cochée : noir, modifiable ensuite
      else if (f === 'nc' || f === 'vc') lien[f] = hex(t.value) || '';
      else {
        lien[f] = t.value;
        if (f === 'table') {
          const a = autoLie(t.value);
          lien.cle = a.cle;
          lien.cle2 = a.cle2;
          lien.triCol = a.triCol;
          lien.cols = a.cols;
        }
      }
      break;
    }
    case 'lc': {
      const X = cfg.sections[+t.dataset.g].lie.cols[+t.dataset.j];
      if (X) X[t.dataset.f] = t.value;
      break;
    }
    case 'sec-type': {
      const S = cfg.sections[+t.dataset.g];
      S.type = t.value;
      if (t.value === 'lie' && !S.lie.table) S.lie = autoLie();
      break;
    }
    case 'rch':
      cfg.recherche[t.dataset.f] = lireChamp(t);
      break;
    case 'rcr': {
      const X = cfg.recherche.cols[+t.dataset.i];
      if (X) X[t.dataset.f] = t.value;
      break;
    }
    case 'fl': {
      const F = cfg.filtres[+t.dataset.i],
        f = t.dataset.f;
      if (F) {
        if (f === 'fond-on') F.fond = t.checked ? '#fff3bf' : '';
        else if (f === 'coul-on') F.coul = t.checked ? '#161616' : '';
        else if (f === 'fonte') {
          F.gras = t.value.includes('g');
          F.ital = t.value.includes('i');
        } else if (f === 'bouton') F.bouton = t.value === '1';
        else F[f] = lireChamp(t);
      }
      break;
    }
    case 'st': {
      const X = cfg.styles[t.dataset.sk],
        f = t.dataset.f;
      if (f === 'coul-on') X.coul = t.checked ? '#161616' : '';
      else if (f === 'fond-on') X.fond = t.checked ? '#e8eef7' : '';
      else if (f === 'taille') X.taille = borne(+t.value || 0, 0, 40);
      else if (f === 'fonte') {
        X.gras = t.value.includes('g');
        X.ital = t.value.includes('i');
      } else X[f] = lireChamp(t);
      break;
    }
    case 'pg': {
      cfg.prog[t.dataset.f] = lireChamp(t);
      break;
    }
    case 'tri-on':
      cfg.triOn = t.checked;
      if (t.checked && !cfg.tri.length) cfg.tri.push('@nom');
      triU = null;
      break;
    case 'pg-tri':
      cfg.prog.tri = t.value === 'nom' ? 'nom' : cfg.prog.tri === 'nom' ? 'desc' : cfg.prog.tri;
      break;
    case 'pi': {
      const X = cfg.prog.inds[+t.dataset.i],
        f = t.dataset.f;
      if (X) {
        X[f] = lireChamp(t);
        if (f === 'tab') {
          X.cn = '';
          X.cv = '';
          X.grp = '';
          X.fltCol = '';
        }
      }
      break;
    }
    case 'pg-nom': {
      const g = cfg.prog.pages[+t.dataset.i];
      if (g) g.nom = t.value.slice(0, 60);
      break;
    }
    case 'pg-lien': {
      const g = cfg.prog.pages[+t.dataset.i];
      if (g) g.lien = t.value.slice(0, 120);
      break;
    }
    case 'pp': {
      const X = cfg.prog.inds[+t.dataset.i];
      if (X) {
        const q = X.paliers[+t.dataset.j];
        if (t.dataset.f === 'de') q.de = borne(+t.value || 0, 0, 1000);
        else q.couleur = t.value;
        X.paliers.sort((u, v) => u.de - v.de);
        X.paliers[0].de = 0;
      }
      break;
    }
    case 'disp':
      cfg.disposition[t.dataset.f] = lireChamp(t);
      break;
    case 'lav':
      cfg.listeAvecFiltres = t.checked;
      break;
    case 'commune-pos': {
      const b = cfg.barre.boutons.find(x => x.id === 'commune');
      b.on = t.value === 'barre';
      if (!b.on && !cfg.encarts.some(e => e.elts.includes('commune'))) {
        const e = cfg.encarts.find(e => e.elts.includes('filtres')) || cfg.encarts[0];
        if (e) e.elts.unshift('commune');
      }
      break;
    }
    case 'en': {
      const X = cfg.encarts[+t.dataset.i],
        f = t.dataset.f;
      if (X) {
        X[f] = lireChamp(t);
        if (f === 'ouvD') {
          encOuvert = undefined;
          encOuverts = new Set();
        }
      }
      break;
    }
    case 'bb': {
      cfg.barre[t.dataset.f] = lireChamp(t, x =>
        Math.max(+x.min, Math.min(+x.max, x.value === '' ? +x.defaultValue : +x.value))
      );
      break;
    }
    case 'bb-b': {
      const x = cfg.barre.boutons.find(y => y.id === t.dataset.e);
      if (x) x[t.dataset.f] = lireChamp(t);
      break;
    }
    case 'et': {
      const E = cfg.etiquettes[t.dataset.ek],
        f = t.dataset.f;
      if (t.type === 'number') {
        const n = t.value === '' ? +t.defaultValue : +t.value;
        E[f] = Math.max(+t.min, Math.min(+t.max, isNaN(n) ? +t.min : n));
      } else E[f] = t.value;
      break;
    }
    case 'nom':
      cfg.sections[+g].nom = t.value;
      break;
    case 'sdesc':
      cfg.sections[+g].desc = t.value;
      break;
    case 'defc':
      cfg.defaut.couleur = t.value;
      break;
    case 'deff':
      cfg.defaut.forme = t.value;
      break;
    case 'rcm':
      R.couleur = t.value ? R.couleur || '#e1000f' : '';
      break;
    case 'rc':
      {
        R.couleur = t.value;
        const pin = t.closest && t.closest('details') && t.closest('details').querySelector('summary .pin');
        if (pin) pin.style.background = t.value;
      }
      break;
    case 'rf':
      R.forme = t.value;
      break;
    case 'rct':
      R.contenu.t = t.value;
      break;
    case 're':
      R.contenu.e = t.value;
      break;
    case 'rcc':
      R.contenu.c = t.value;
      break;
    case 'cc':
      R.si[k].c = t.value;
      break;
    case 'co':
      R.si[k].op = t.value;
      break;
    case 'cv':
      R.si[k].v = t.value;
      break;
    default:
      return;
  }
  sauver(
    ['tri-on', 'rcm', 'rct', 'cc', 'co', 'rbm', 'rbn', 'rpum', 'eh-txt-on', 'rdm'].includes(a) ||
      (a === 'eh' && t.dataset.f === 'fond') ||
      (a === 'et' && ['couleur', 'contenu'].includes(t.dataset.f)) ||
      a === 'pg-nom' ||
      a === 'pg-lien' ||
      a === 'pg-tri' ||
      (a === 'disp' && ['unif', 'sens'].includes(t.dataset.f)) ||
      (a === 'pi' && ['forme', 'reste', 'grp', 'val', 'tab', 'cn', 'cv', 'flt'].includes(t.dataset.f)) ||
      (a === 'fl' && ['type', 'tous', 'bouton', 'fond-on', 'coul-on'].includes(t.dataset.f)) ||
      (a === 'st' && /-on$/.test(t.dataset.f)) ||
      (a === 'lie' && /-on$/.test(t.dataset.f)) ||
      (a === 'ms' && ['tab', 'rep'].includes(t.dataset.f)) ||
      a === 'sec-type' ||
      (a === 'lie' && ['table', 'afficherVide', 'grp'].includes(t.dataset.f))
  );
});
modal.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset && t.dataset.a === 'pk-q' && picker) {
    picker.q = t.value;
    const q = sansAccent(t.value);
    modal.querySelectorAll('.pk-item').forEach(x => {
      x.style.display = !q || x.dataset.lib.includes(q) ? '' : 'none';
    });
  }
});
modal.addEventListener(
  'toggle',
  e => {
    const d = e.target;
    if (!d.matches || !d.matches('details.gen')) return;
    if (d.dataset.ok === 'el') {
      if (d.open) elOuverts.add(d.dataset.e);
      else elOuverts.delete(d.dataset.e);
      return;
    }
    const i = +d.dataset.i,
      k = d.dataset.ok,
      o =
        k === 'col'
          ? listeDe(d.dataset.g)[i]
          : k === 'sec'
            ? cfg.sections[i]
            : k === 'fl'
              ? cfg.filtres[i]
              : k === 'pi'
                ? cfg.prog.inds[i]
                : k === 'pg'
                  ? cfg.prog.pages[i]
                  : null;
    if (o) o.o = d.open;
  },
  true
);
modal.addEventListener(
  'toggle',
  e => {
    const d = e.target;
    if (d.matches && d.matches('details.rg-sd')) {
      if (d.open) elOuverts.add(d.dataset.sd);
      else elOuverts.delete(d.dataset.sd);
    }
  },
  true
);
modal.addEventListener(
  'toggle',
  e => {
    const d = e.target;
    if (d.matches && d.matches('details.regle') && cfg.regles[+d.dataset.r]) cfg.regles[+d.dataset.r].o = d.open;
  },
  true
);
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && modal.classList.contains('ouvert')) fermerReglages();
});
function boutonSecours() {
  const z = document.getElementById('cfg-secours');
  if (!z || !peutModifier) return;
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'link';
  b.textContent = '⚙ Configurer le widget';
  b.addEventListener('click', demanderConfig);
  z.appendChild(b);
}
if (/[?&]config=(1|force)/.test(location.search)) boutonSecours(); // secours : ajouter ?config=1 à l'adresse du widget
