// Popup et fiche complète d'un point, tableaux liés, styles repris de Grist.
/* ================= FICHES ================= */
const coul = hex;
const lignes = (l, px, ps) =>
  `<dl${px ? ` style="font-size:${+px}px"` : ''}>${l
    .map(([k, v, x]) => {
      x = x || {};
      ps = ps || {};
      const sd = (coul(x.cn) ? `color:${coul(x.cn)};` : '') + (ps.n || ''),
        sv = (coul(x.cw) ? `color:${coul(x.cw)};` : '') + (ps.v || ''),
        cn = [x.gn && 'b', x.gi && 'i'].filter(Boolean).join(' '),
        cv = [x.vg && 'b', x.vi && 'i'].filter(Boolean).join(' ');
      const val = x.ref
        ? x.ref.ids
            .map(
              (id, i) =>
                `<a class="ref" href="#" data-t="${esc(x.ref.t)}" data-id="${esc(id)}" data-n="` +
                `${esc(x.ref.noms[i])}">${esc(x.ref.noms[i])}<span class="ref-ico" aria-hidden="true">↗</span></a>`
            )
            .join(', ')
        : esc(v);
      return (
        `<dt${cn ? ` class="${cn}"` : ''}${sd ? ` style="${sd}"` : ''}>${esc(k)}</dt>` +
        `<dd${cv ? ` class="${cv}"` : ''}${sv ? ` style="${sv}"` : ''}>${x.gs && cssG(x.gs) ? `<span style="${cssG(x.gs)}">${val}</span>` : val}</dd>`
      );
    })
    .join('')}</dl>`;
const champsDe = (liste, vals) =>
  liste
    .map(x => [
      (x.nom || '').trim() || libel(x.c),
      caseG(tid, x.c, vals[x.c]) ?? fmt(x.c, vals[x.c]),
      { ...x, ref: refInfo(x.c, vals[x.c]), gs: gsOn() ? styleGrist(tid, x.c, vals[x.c], vals) : null }
    ])
    .filter(a => a[1] !== null && a[1] !== ''); // une valeur vide (ou booléen faux) n'affiche pas la ligne
const etiquette = d =>
  d.style.cat >= 0
    ? `<span class="niv" style="background:${d.style.couleur};color:${sombre(d.style.couleur) ? '#161616' : '#fff'}">` +
      `${esc(nomRegle(cfg.regles[d.style.cat]))}</span>`
    : '';
function enteteDe(d, k) {
  const h = cfg.entetes[k],
    tc = h.titre ? fmt(h.titre, d.vals[h.titre]) : null,
    sousL = h.sous
      .map(c => [c, c ? fmt(c, d.vals[c]) : null])
      .filter(([, v]) => v !== null && v !== undefined && String(v).trim() !== ''),
    sous = sousL.map(([, v]) => v).join(' · ') || null;
  // texte de l'en-tête avec le style de sa colonne dans Grist (couleur, gras…), si l'option est cochée
  const styleCol = (c, txt) => {
    const st = c && gsOn() ? cssG(styleGrist(tid, c, d.vals[c], d.vals)) : '';
    return st ? `<span style="${st}">${esc(txt)}</span>` : esc(txt);
  };
  const fond = h.fond === 'point' ? d.style.couleur : h.fond === 'perso' ? h.fondc : '',
    txt = h.txtc || (fond ? (sombre(fond) ? '#161616' : '#fff') : '');
  return {
    titre: tc || d.nom || 'Sans nom',
    sous,
    titreH: tc ? styleCol(h.titre, tc) : esc(d.nom || 'Sans nom'),
    sousH: sousL.map(([c, v]) => styleCol(c, v)).join(' · '),
    etiq: h.etiq ? etiquette(d) : '',
    st:
      (opt('lisere', true) === false ? 'border-left:0;' : '') +
      (fond ? `background:${fond};` : '') +
      (txt ? `color:${txt};` : ''),
    ts: h.taille ? `font-size:${h.taille}px;` : ''
  };
}
function styleTexte(p) {
  // un seul style pour toutes les listes de colonnes : champ (n) et valeur (v) ; p = 'p' (popup) ou 'f' (fiche)
  const r = {};
  ['n', 'v'].forEach(k => {
    const f = String(opt(p + k + '_fonte', 'n')),
      t = +opt(p + k + '_taille', 0);
    r[k] = {
      g: f.includes('g'),
      i: f.includes('i'),
      c: opt(p + k + '_coul_on', false) === true ? coul(opt(p + k + '_coul', '')) : '',
      t: t > 0 ? Math.min(40, t) : 0
    };
  });
  return r;
}
function stylerCols(cols, p) {
  // colonnes + styles à passer à lignes()
  const S = styleTexte(p);
  return {
    cols: cols.map(x => ({ ...x, gn: S.n.g, gi: S.n.i, vg: S.v.g, vi: S.v.i, cn: S.n.c, cw: S.v.c })),
    ps: { n: S.n.t ? `font-size:${S.n.t}px;` : '', v: S.v.t ? `font-size:${S.v.t}px;` : '' }
  };
}
function fichier(d) {
  const e = enteteDe(d, 'popup');
  const boutons = [
    opt('pop_fiche', true) !== false &&
      `<button type="button" class="btn-fiche" data-id="${Number(d.id)}">Voir la fiche complète</button>`,
    opt('pop_iti', true) !== false &&
      `<button type="button" class="btn-iti" data-id="${Number(d.id)}" style="background:#fff;color:var(--accent);border:1px solid var(--accent)">＋ Itinéraire</button>`
  ]
    .filter(Boolean)
    .join(' ');
  return (
    `<div class="fiche" style="--niv:${d.style.couleur}"><header style="${e.st}">` +
    `<h3 style="${e.ts}">${e.titreH}</h3>${e.sous ? `<div class="sous">${e.sousH}</div>` : ''}` +
    `${e.etiq}</header>
    <div class="corps">` +
    `${cfg.popup.length ? (R => lignes(champsDe(R.cols, d.vals), 0, R.ps))(stylerCols(cfg.popup, 'p')) : '<p style="padding:10px 14px;margin:0;color:var(--muted);font-size:13px">Choisissez les colonnes du popup dans « Configurer le widget ».</p>'}</div>
    ` +
    `${boutons ? `<div class="pied">${boutons}</div>` : ''}</div>`
  );
}
let gsForce = null; // pendant l'affichage d'un tableau lié : sa propre case décide (oui ou non), pas le réglage général
const gsOn = () => (gsForce !== null ? gsForce : opt('style_grist', false) === true);
const stylesT = {}; // style des colonnes de Grist : options (couleurs, gras…) et colonnes d'aide des règles conditionnelles
const cssG = (st, cell) =>
  !st
    ? ''
    : [
        /^#[0-9a-f]{6}$/i.test(st.textColor || '') && `color:${st.textColor}`,
        /^#[0-9a-f]{6}$/i.test(st.fillColor || '') &&
          `background:${st.fillColor}${cell ? '' : ';padding:1px 6px;border-radius:6px'}`,
        st.fontBold && 'font-weight:700',
        st.fontItalic && 'font-style:italic',
        (st.fontUnderline || st.fontStrikethrough) &&
          `text-decoration:${[st.fontUnderline && 'underline', st.fontStrikethrough && 'line-through'].filter(Boolean).join(' ')}`,
        ['left', 'center', 'right'].includes(st.alignment) && `text-align:${st.alignment}`
      ]
        .filter(Boolean)
        .join(';');
function styleGrist(tn, c, v, row) {
  // colonne, valeur de liste de choix, puis première règle conditionnelle qui s'applique
  const m = (stylesT[tn] || {})[c];
  if (!m) return null;
  const wo = m.wo || {},
    st = { ...wo };
  if (wo.choiceOptions && v != null)
    []
      .concat(Array.isArray(v) ? v.filter(x => x !== 'L') : v)
      .forEach(x => Object.assign(st, wo.choiceOptions[String(x)] || {}));
  const ro = wo.rulesOptions || [];
  for (let j = 0; j < (m.regles || []).length; j++)
    if (row && row[m.regles[j]] && ro[j]) {
      Object.assign(st, ro[j]);
      break;
    }
  return st;
}
const gsT = (tn, c, r) => {
  const x = gsOn() ? cssG(styleGrist(tn, c, r[c], r), true) : '';
  return x ? ` style="${x}"` : '';
};
// Jetons des formats de date de Grist ; [texte] reste tel quel
const fmtDate = (ms, f) => {
  const d = new Date(ms),
    p = n => String(n).padStart(2, '0'),
    mois = o => d.toLocaleDateString('fr-FR', { month: o, timeZone: 'UTC' }),
    jour = o => d.toLocaleDateString('fr-FR', { weekday: o, timeZone: 'UTC' }),
    T = {
      YYYY: d.getUTCFullYear(),
      YY: p(d.getUTCFullYear() % 100),
      MMMM: mois('long'),
      MMM: mois('short'),
      MM: p(d.getUTCMonth() + 1),
      M: d.getUTCMonth() + 1,
      DD: p(d.getUTCDate()),
      D: d.getUTCDate(),
      Do: d.getUTCDate() === 1 ? '1er' : d.getUTCDate(),
      dddd: jour('long'),
      ddd: jour('short')
    };
  return f.replace(/\[([^\]]*)\]|YYYY|YY|MMMM|MMM|MM|M|Do|DD|D|dddd|ddd/g, (k, lit) =>
    lit !== undefined ? lit : T[k]
  );
};
const fmtNum = (v, wo) => {
  try {
    const o =
      wo.numMode === 'currency'
        ? { style: 'currency', currency: wo.currency || 'EUR' }
        : wo.numMode === 'percent'
          ? { style: 'percent' }
          : {};
    if (wo.decimals != null) o.minimumFractionDigits = wo.decimals;
    if (wo.maxDecimals != null) o.maximumFractionDigits = wo.maxDecimals;
    return v.toLocaleString('fr-FR', o);
  } catch (e) {
    return null;
  }
};
const refEchec = {}; // tables liées illisibles : motif renvoyé par Grist
// Identifiants numériques : espaces et zéros initiaux ignorés
const nk = v => {
  const t = String(v ?? '').trim(),
    c = t.replace(/\s+/g, '');
  return /^\d+$/.test(c) ? c.replace(/^0+(?=\d)/, '') : t;
};
const tablesLiees = () => [
  ...new Set(
    cfg.sections
      .filter(x => x.type === 'lie' && x.lie.table)
      .map(x => x.lie.table)
      .concat(cfg.prog.inds.map(x => x.tab).filter(Boolean), cfg.message.tab || [])
  )
]; // tableaux liés de la fiche et tables lues par les indicateurs
const libelT = (tn, c) => (labelsT[tn] || {})[c] || joli(c);
const colsDe = tn =>
  Object.keys(labelsT[tn] || {}).filter(c => c !== 'id' && c !== 'manualSort' && !c.startsWith('gristHelper_'));
const tablesDispo = () => Object.keys(labelsT).filter(t => t !== tid && !t.startsWith('_'));
function anneeDe(tn, c, v) {
  const t = (typesT[tn] || {})[c] || '';
  if (typeof v === 'number' && (t === 'Date' || t.startsWith('DateTime'))) return new Date(v * 1000).getUTCFullYear();
  if (v instanceof Date) return v.getUTCFullYear();
  const m = /\b(19|20)\d{2}\b/.exec(String(v ?? ''));
  return m ? +m[0] : null;
}
function cleLiee(tn, lien, row, M) {
  if (refDe((typesT[tn] || {})[lien])) return M ? String(fmtG(tn, lien, row[lien]) ?? '').trim() : String(row[lien]);
  return String(row[lien] ?? '').trim();
}
// Explique pourquoi un tableau lié est vide
const diagLie = (sec, d) => ({
  total: refTabs[sec.lie.table].size,
  cleP: String(nk(sec.lie.cle2 ? d.vals[sec.lie.cle2] : d.id))
});
function ligneLiees(sec, d) {
  // lignes de l'autre table qui concernent ce point, triées
  const lien = sec.lie,
    tab = refTabs[lien.table];
  if (!tab || !lien.cle) return [];
  const cleP = nk(lien.cle2 ? d.vals[lien.cle2] : d.id);
  if (!cleP) return [];
  const rows = [];
  tab.forEach(row => {
    if (nk(cleLiee(lien.table, lien.cle, row, lien.cle2)) === cleP) rows.push(row);
  });
  const tc = lien.triCol;
  if (tc) {
    const sg = lien.triDir === 'asc' ? 1 : -1;
    rows.sort((a, b) => {
      const x = a[tc],
        y = b[tc];
      return (
        sg *
        (typeof x === 'number' && typeof y === 'number' ? x - y : String(x ?? '').localeCompare(String(y ?? ''), 'fr'))
      );
    });
  }
  return lien.max ? rows.slice(0, lien.max) : rows;
}
const largeurs = (heads, m) =>
  heads.map((h, j) => {
    // colonne courte : une seule ligne, largeur de son contenu ; colonne de texte long : reçoit la place restante
    const v = m.map(r => String(r[j] ?? '')),
      tot = Math.max(0, ...v.map(x => x.length)),
      mot = Math.max(...[String(h), ...v].map(x => Math.max(0, ...x.split(/\s+/).map(y => y.length))));
    return tot <= 16 ? { nw: true, w: Math.max(tot, mot) + 2 + 'ch' } : { nw: false, w: '' };
  });
const styleTab = o => {
  // tailles et style du champ (th) et de la valeur (td), en variables CSS
  const v = (k, f) => [
    f && `--${k}-w:${f.includes('g') ? 700 : 400}`,
    f && `--${k}-i:${f.includes('i') ? 'italic' : 'normal'}`
  ];
  return [
    o.taille && `font-size:${o.taille}px`,
    o.tailleTh && `--th:${o.tailleTh}px`,
    ...v('th', o.nf),
    ...v('td', o.vf),
    o.nc && `--th-c:${o.nc}`,
    o.vc && `--td-c:${o.vc}`
  ]
    .filter(Boolean)
    .join(';');
};
const tabHtml = (o, heads, rows, w) => {
  const st = styleTab(o),
    a = o.larg === 'auto';
  return (
    `<div class="mini-wrap"><table class="mini${a ? '' : ' ligne'}"${st ? ` style="${st}"` : ''}>` +
    `${a ? `<colgroup>${w.map(c => `<col${c.w ? ` style="width:${c.w}"` : ''}>`).join('')}</colgroup>` : ''}<thead>` +
    `<tr>${heads.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>` +
    `${rows.map(r => `<tr>${r.map((x, j) => `<td${x.s || ''}${a && w[j].nw ? ' class="nw"' : ''}>${esc(x.v ?? '')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
  );
};
const tabVert = (o, heads, rows) => {
  // disposition verticale : un champ par ligne, un résultat par colonne
  const l = heads
    .map((h, j) => ({ h, c: rows.map(r => r[j]) }))
    .filter(x => x.c.some(y => y && y.v !== null && y.v !== undefined && y.v !== ''));
  const st = styleTab(o); // mêmes réglages que le tableau horizontal
  return (
    `<div class="mini-wrap"><table class="mini vert"${st ? ` style="${st}"` : ''}>` +
    `<tbody>${l.map(x => `<tr><th scope="row">${esc(x.h)}</th>${x.c.map(y => `<td${(y && y.s) || ''}>${esc((y && y.v) ?? '')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
  );
};
function sectionDonnees(sec, vals, d, i) {
  // section « liste de colonnes » ou « tableau lié »
  if (sec.type === 'lie') {
    const lien = sec.lie,
      cols = lien.cols.filter(x => x.c),
      msg = t => ({
        n: 0,
        force: true,
        html: `<p class="vide" style="padding:6px 12px 10px;margin:0;font-size:13px">${t}</p>`
      });
    if (!lien.table || !lien.cle || !cols.length)
      return msg(
        'Tableau lié incomplet : choisissez la table, la colonne de lien et au moins une colonne (onglet Fiche des réglages).'
      );
    if (!refTabs[lien.table])
      return msg(
        refEchec[lien.table]
          ? `Impossible de lire la table « ${esc(joli(lien.table))} » : ${esc(refEchec[lien.table])}`
          : 'Chargement…'
      );
    const rows = d ? ligneLiees(sec, d) : [];
    if (!rows.length) {
      if (!lien.afficherVide) return { n: 0, html: '' };
      const dg = d ? diagLie(sec, d) : null;
      const det = !dg
        ? ''
        : `Aucune ligne de la table ne correspond à cette fiche (valeur de lien : « ${esc(dg.cleP)} » ; ${dg.total} ligne(s) dans la table).`;
      return msg(lien.videTxt ? esc(lien.videTxt) : esc('Aucun résultat') + (det ? `<br><small>${det}</small>` : ''));
    }
    const hd = cs => cs.map(x => x.nom || libelT(lien.table, x.c)),
      cel = (cs, rs) => {
        gsForce = !!lien.gs;
        try {
          return rs.map(r =>
            cs.map(x => ({
              v: caseG(lien.table, x.c, r[x.c]) ?? fmtG(lien.table, x.c, r[x.c]),
              s: gsT(lien.table, x.c, r)
            }))
          );
        } finally {
          gsForce = null;
        }
      };
    const lg = cs =>
        largeurs(
          hd(cs),
          cel(cs, rows).map(r => r.map(c => c.v))
        ),
      tab = (cs, rs, w) =>
        lien.dispo === 'v' ? tabVert(lien, hd(cs), cel(cs, rs)) : tabHtml(lien, hd(cs), cel(cs, rs), w);
    let html = '';
    if (!lien.grp) html = tab(cols, rows, lg(cols));
    else {
      // sous-sections pliables : une par valeur de la colonne choisie (ou par année de la date)
      const g = new Map(),
        cle = r =>
          String(
            lien.grp === '__annee'
              ? (anneeDe(lien.table, lien.triCol, r[lien.triCol]) ?? '(sans date)')
              : (fmtG(lien.table, lien.grp, r[lien.grp]) ?? '(vide)')
          );
      rows.forEach(r => {
        const k = cle(r);
        if (!g.has(k)) g.set(k, []);
        g.get(k).push(r);
      });
      const ks = [...g.keys()].sort(
          (a, b) => (isNaN(a - b) ? a.localeCompare(b, 'fr') : a - b) * (lien.grpDir === 'asc' ? 1 : -1)
        ),
        cs = lien.grpHide ? cols.filter(x => x.c !== lien.grp) : cols,
        w = lg(cs);
      html = ks
        .map((k, j) => {
          const id = `s${i}:${k}`,
            o = etatSections.has(id)
              ? etatSections.get(id)
              : lien.sousOuvert === 'toutes' || (lien.sousOuvert === 'premiere' && j === 0);
          return (
            `<details class="theme sub" data-t="${esc(id)}"${o ? ' open' : ''}><summary>` +
            `${esc(k)} <span class="nb">(${g.get(k).length})</span></summary>${tab(cs, g.get(k), w)}</details>`
          );
        })
        .join('');
    }
    return { n: rows.length, html };
  }
  const R = stylerCols(sec.cols, 'f'),
    l = champsDe(R.cols, vals);
  return { n: l.length, html: lignes(l, 0, R.ps) };
}
function corpsFiche(d) {
  const secs = cfg.sections
    .map((sec, i) => ({ sec, i, r: sectionDonnees(sec, d.vals, d, i) }))
    .filter(x => x.r.n || x.r.force);
  if (!secs.length)
    return '<p class="vide">Aucune section à afficher. Créez vos sections dans « Configurer le widget », onglet Fiche.</p>';
  const o = opt('ouverture', 'Première section'),
    ouvert = (k, i) => (etatSections.has(k) ? etatSections.get(k) : o === 'Toutes' || (o !== 'Aucune' && i === 0));
  return (
    (secs.length > 1
      ? '<div class="fp-outils"><button type="button" class="fp-tout">Tout déplier / replier</button></div>'
      : '') +
    secs
      .map(
        (x, k) =>
          `<details class="theme" data-t="s${x.i}"${ouvert('s' + x.i, k) ? ' open' : ''}>` +
          `<summary>${esc(x.sec.nom || 'Section')} <span class="nb">(${x.r.n})</span>` +
          `</summary>${x.sec.desc ? `<p class="sec-desc">${esc(x.sec.desc)}</p>` : ''}${x.r.html}</details>`
      )
      .join('')
  );
}
const panneau = document.getElementById('fiche-panel');
function ouvrirFiche(id, focus = true) {
  const m = marqueurs.get(id);
  if (!m) return;
  const d = m._cifi;
  ficheId = id;
  lieeOuverte = false;
  fermerIti();
  fermerProg(true);
  if (focus) chargerLiees();
  const eh = enteteDe(d, 'fiche'); // relecture des tables liées seulement à l'ouverture par la personne : un nouvel affichage (après chargement, clic sur un autre point) n'en relance pas
  panneau.style.setProperty('--niv', d.style.couleur);
  panneau.innerHTML =
    `<div class="fp-tete" style="${eh.st}"><button type="button" class="fp-fermer" aria-label="Fermer la fiche">✕</button>` +
    `<h2 style="${eh.ts}">${eh.titreH}</h2>${eh.sous ? `<div class="sous">${eh.sousH}</div>` : ''}` +
    `${eh.etiq}</div>
    <div class="fp-corps">` +
    `${corpsFiche(d)}</div>${opt('fiche_iti', true) !== false ? '<div class="fp-pied"><button type="button" class="fp-iti">＋ Ajouter à l’itinéraire</button></div>' : ''}`;
  panneau.classList.add('ouvert');
  panneau.setAttribute('aria-hidden', 'false');
  if (focus) panneau.querySelector('.fp-fermer').focus();
}
function ouvrirLiee(t, id, nom) {
  // fiche liée (colonne « Référence ») : lecture seule, dans le même volet
  const row = refTabs[t] && refTabs[t].get(id);
  if (!row) return;
  const cols = Object.keys(row).filter(k => k !== 'id' && k !== 'manualSort' && !k.startsWith('gristHelper_'));
  const l = cols.map(c => [(labelsT[t] || {})[c] || joli(c), fmtG(t, c, row[c]), {}]).filter(a => a[1] !== null);
  lieeOuverte = true;
  fermerIti();
  fermerProg(true);
  panneau.style.setProperty('--niv', '#6b7785');
  panneau.innerHTML =
    `<div class="fp-tete"><button type="button" class="fp-fermer" aria-label="Fermer">✕</button>` +
    `<h2>${esc(nom || 'Fiche liée')}</h2><span class="niv" style="background:#6b7785;color:#fff">` +
    `${esc(joli(t))}</span></div>
    <div class="fp-corps">${l.length ? lignes(l) : '<p class="vide">Aucune information renseignée.</p>'}</div>` +
    `<div class="fp-pied"><button type="button" class="fp-retour">← Retour</button></div>`;
  panneau.classList.add('ouvert');
  panneau.setAttribute('aria-hidden', 'false');
}
function fermerFiche() {
  ficheId = null;
  lieeOuverte = false;
  panneau.classList.remove('ouvert');
  panneau.setAttribute('aria-hidden', 'true');
}
panneau.addEventListener(
  'toggle',
  e => {
    if (e.target.matches && e.target.matches('details.theme')) etatSections.set(e.target.dataset.t, e.target.open);
  },
  true
);
panneau.addEventListener('click', e => {
  if (e.target.closest('.fp-fermer')) fermerFiche();
  if (e.target.closest('.fp-retour')) {
    if (ficheId !== null) ouvrirFiche(ficheId, false);
    else fermerFiche();
    return;
  }
  const a = e.target.closest('a.ref');
  if (a) {
    e.preventDefault();
    ouvrirLiee(a.dataset.t, +a.dataset.id, a.dataset.n);
    return;
  }
  if (e.target.closest('.fp-tout')) {
    const t = [...panneau.querySelectorAll('details.theme')],
      o = t.some(x => !x.open);
    t.forEach(x => {
      x.open = o;
    });
  }
  const it = e.target.closest('.fp-iti');
  if (it && ficheId !== null) {
    const id = ficheId;
    itiAjouter([id]);
  }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && ficheId !== null) fermerFiche();
});
map.on('popupopen', e => {
  const el = e.popup.getElement();
  if (!el || el._lie) return;
  el._lie = true;
  el.addEventListener('click', ev => {
    const b = ev.target.closest('button[data-id]');
    if (b) {
      const id = Number(b.dataset.id);
      if (b.classList.contains('btn-fiche')) {
        ouvrirFiche(id);
        map.closePopup();
      } else if (b.classList.contains('btn-iti')) {
        itiAjouter([id]);
      }
      return;
    }
    const a = ev.target.closest('a.ref');
    if (a) {
      ev.preventDefault();
      ouvrirLiee(a.dataset.t, +a.dataset.id, a.dataset.n);
      map.closePopup();
    }
  });
});
