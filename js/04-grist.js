// Lien avec Grist : chargement des tables et des libellés, construction des marqueurs, point sélectionné.
/* ================= GRIST ================= */
if (typeof grist === 'undefined') {
  // ni le serveur Grist ni la copie de lib/ n'ont répondu : un message clair plutôt qu'une carte vide
  document.body.insertAdjacentHTML(
    'beforeend',
    '<p role="alert" style="position:fixed;left:10px;right:10px;bottom:10px;z-index:3000;margin:0;background:#fff;border:2px solid #ce0500;padding:10px;font:14px/1.4 sans-serif">Le lien avec Grist n’a pas pu se charger. Rechargez la page ; si le problème persiste, prévenez l’administrateur.</p>'
  );
  throw new Error('grist-plugin-api.js introuvable');
}
grist.ready({
  requiredAccess: 'full', // nécessaire pour lister toutes les colonnes : à n'utiliser qu'avec un widget hébergé sur un serveur de confiance
  allowSelectBy: true,
  onEditOptions: () => demanderConfig(), // fait apparaître le bouton « Ouvrir la configuration » dans le panneau de droite de Grist
  columns: [
    { name: 'nom', title: 'Nom du point', type: 'Text' },
    { name: 'lat', title: 'Latitude', type: 'Numeric' },
    { name: 'lng', title: 'Longitude', type: 'Numeric' }
  ]
});
grist.onOptions(o => {
  optionsChargees = true;
  if (attente && o && o._maj === attente.ts) attente.ok();
  if (modal.classList.contains('ouvert')) return;
  const sg = JSON.stringify({ ...(o || {}), _maj: 0 });
  if (sg === sigOpts) return;
  sigOpts = sg;
  opts = o || {};
  cfg = norm(opts.cfg);
  if (lastRec) construire();
  chargerLiees(true);
});
grist.onRecords((records, mappings) => {
  lastRec = records;
  lastMap = mappings;
  if (!allCols.length)
    allCols = Object.keys(records[0] || {}).filter(
      k => k !== 'id' && k !== 'manualSort' && !k.startsWith('gristHelper_')
    );
  if (!donnees.size) construire();
  maj();
});
let majEnCours = false,
  majRepeter = false;
async function maj() {
  // un seul chargement à la fois : si Grist envoie des données pendant ce temps, on recommence ensuite (une réponse ancienne ne peut pas écraser une plus récente)
  if (majEnCours) {
    majRepeter = true;
    return;
  }
  majEnCours = true;
  if (premierChargement && !marqueurs.size) afficherMsg('<div>Chargement des données…</div>');
  try {
    do {
      majRepeter = false;
      if (!labelsCharges) await chargerLibelles();
      else await chargerTable();
      construire();
    } while (majRepeter);
  } catch (e) {
    console.warn('Chargement impossible', e);
    if (!marqueurs.size)
      afficherMsg(
        '<div><strong>Données indisponibles</strong><br>Le chargement de la table a échoué. Rechargez la page ; si le problème persiste, vérifiez vos droits sur le document.</div>'
      );
  } finally {
    majEnCours = false;
  }
}
async function chargerLibelles() {
  labelsCharges = true;
  try {
    tid = await grist.selectedTable.getTableId();
    const T = await grist.docApi.fetchTable('_grist_Tables'),
      C = await grist.docApi.fetchTable('_grist_Tables_column'),
      tDe = {},
      cDe = {};
    T.id.forEach((id, k) => {
      tDe[id] = T.tableId[k];
    });
    C.id.forEach((id, k) => {
      cDe[id] = C.colId[k];
    });
    C.id.forEach((_, k) => {
      const tn = tDe[C.parentId[k]];
      if (!tn) return;
      const cn = C.colId[k];
      (labelsT[tn] = labelsT[tn] || {})[cn] = C.label[k];
      (typesT[tn] = typesT[tn] || {})[cn] = C.type[k];
      {
        let wo = {};
        try {
          wo = JSON.parse(C.widgetOptions[k] || '{}') || {};
        } catch (e) {
          /* options illisibles */
        }
        (stylesT[tn] = stylesT[tn] || {})[cn] = {
          wo,
          regles: []
            .concat(C.rules ? C.rules[k] || [] : [])
            .filter(x => typeof x === 'number')
            .map(x => cDe[x])
        };
      }
      if (C.visibleCol && C.visibleCol[k] && cDe[C.visibleCol[k]])
        (visT[tn] = visT[tn] || {})[cn] = cDe[C.visibleCol[k]];
    });
    labels = labelsT[tid] || {};
    types = typesT[tid] || {};
  } catch (e) {
    console.warn('Libellés indisponibles', e);
    try {
      bandeau('Les libellés des colonnes n’ont pas pu être lus : les noms techniques sont affichés.', 8000);
    } catch (e2) {
      /* affichage seul */
    }
  }
  await chargerTable();
}
let tablesRef = []; // tables que les colonnes « Référence » affichées désignent (pour écrire le nom au lieu du numéro)
const tablesLues = () => [tid, ...tablesLiees(), ...tablesRef].filter(Boolean); // les seules tables dont le contenu est lu : celle de la carte, celles choisies dans les réglages et celles des colonnes « Référence »
async function chargerTabLiee(x) {
  try {
    if (!tablesLues().includes(x)) throw new Error('table non utilisée dans les réglages : lecture refusée');
    const rt = await grist.docApi.fetchTable(x),
      mm = new Map();
    rt.id.forEach((id, k) => {
      const o = { id };
      Object.keys(rt).forEach(c => {
        if (c !== 'id') o[c] = rt[c][k];
      });
      mm.set(id, o);
    });
    refTabs[x] = mm;
    delete refEchec[x];
  } catch (e) {
    refEchec[x] = String((e && e.message) || e);
  }
}
let derLiees = 0;
async function chargerLiees(manquantes) {
  // charge les tables liées (seulement celles qui manquent, ou toutes au plus toutes les 4 s), puis remet à jour la fiche, la progression et la configuration
  const need = manquantes ? tablesLiees().filter(x => !refTabs[x]) : tablesLiees();
  if (!need.length || (!manquantes && Date.now() - derLiees < 4000)) return;
  if (!manquantes) derLiees = Date.now();
  await Promise.all(need.map(chargerTabLiee));
  planifierMessages();
  if (ficheId !== null && !lieeOuverte) ouvrirFiche(ficheId, false);
  if (progOuvert && cfg.prog.inds.some(x => x.tab)) progDessiner();
  if (manquantes && modal.classList.contains('ouvert')) dessiner();
}
async function chargerTable() {
  try {
    if (!tid) tid = await grist.selectedTable.getTableId();
    if (!docNom && grist.docApi.getDocName) docNom = await grist.docApi.getDocName().catch(() => '');
    const t = await grist.docApi.fetchTable(tid),
      cols = Object.keys(t).filter(k => k !== 'id' && k !== 'manualSort'), // les colonnes d'aide de Grist sont gardées : elles disent quelle règle de style conditionnel s'applique
      m = new Map();
    t.id.forEach((id, k) => {
      const o = {};
      cols.forEach(c => {
        o[c] = t[c][k];
      });
      m.set(id, o);
    });
    allCols = cols.filter(k => !k.startsWith('gristHelper_')); // mais elles ne sont pas proposées dans la configuration
    donnees = m;
    refTabs[tid] = m;
    erreurAcces = '';
    const liees = new Set(
      Object.values(types)
        .map(refDe)
        .filter(Boolean)
        .map(r => r.table)
    );
    tablesLiees().forEach(x => liees.add(x));
    [...liees].forEach(x =>
      Object.values(typesT[x] || {})
        .map(refDe)
        .filter(Boolean)
        .forEach(r => {
          if (r.table !== tid) liees.add(r.table);
        })
    ); // tables des colonnes « Référence » et des tableaux liés
    tablesRef = [...liees];
    await Promise.all([...liees].map(chargerTabLiee));
    derLiees = Date.now(); // toutes en même temps ; elles viennent d'être relues, chargerLiees() n'a pas à recommencer tout de suite
  } catch (e) {
    erreurAcces = String((e && e.message) || e);
  }
}

function construire() {
  if (!lastRec) return;
  const mapped = grist.mapColumnNames(lastRec),
    m = lastMap;
  if (!mapped || !m) {
    afficherMsg(
      '<div><strong>Associez les colonnes</strong><br>Dans le panneau de droite, indiquez le nom, la latitude et la longitude.</div>'
    );
    return;
  }
  afficherMsg('');
  filtresDefs = cfg.filtres.filter(f => f.c);
  const cFil = filtresDefs.map(f => f.c);
  const vus = new Set(),
    presents = new Set();
  sansGps = 0;
  lastRec.forEach((raw, i) => {
    const r = mapped[i],
      lat = Number(r.lat),
      lng = Number(r.lng);
    if (
      r.lat == null ||
      r.lng == null ||
      r.lat === '' ||
      r.lng === '' ||
      !isFinite(lat) ||
      !isFinite(lng) ||
      Math.abs(lat) > 90 ||
      Math.abs(lng) > 180
    ) {
      sansGps++;
      return;
    }
    const vals = donnees.get(raw.id) || raw,
      fv = {};
    cFil.forEach(c => {
      fv[c] = fmt(c, vals[c]) ?? '(vide)';
    });
    const d = { id: raw.id, nom: r.nom, vals, fv, style: styleDe(vals), rk: rechIndex(vals, r.nom) };
    vus.add(raw.id);
    if (d.style.regles.length) d.style.regles.forEach(i => presents.add(i));
    else presents.add(-1);
    let mk = marqueurs.get(raw.id);
    if (mk) mk.setLatLng([lat, lng]);
    else {
      mk = L.marker([lat, lng], { title: r.nom || '', keyboard: true });
      mk.bindPopup(() => fichier(mk._cifi), { maxWidth: 320, className: 'cifi-popup' });
      // La fiche ouverte suit le point cliqué, sauf si elle montre une ligne d'une autre table ; pendant le choix d'un départ ou d'une arrivée, un clic sur un point le choisit
      mk.on('click', () => {
        if (attendDepart) {
          itiChoisirPoint(raw.id);
          mk.closePopup();
          return;
        }
        choisirPoint(raw.id);
        if (ficheId !== null && !lieeOuverte && ficheId !== raw.id) ouvrirFiche(raw.id, false);
        grist.setSelectedRows([raw.id]);
      });
      marqueurs.set(raw.id, mk);
    }
    mk._cifi = d;
    mk.setIcon(icone(d, raw.id === idSelectionne));
    if (mk.isPopupOpen()) mk.getPopup().update();
  });
  for (const [id, x] of [...marqueurs])
    if (!vus.has(id)) {
      cluster.removeLayer(x);
      marqueurs.delete(id);
    }
  purgerIti();

  legCats = cfg.regles
    .map((r, i) => ({ i, r }))
    .filter(x => regleActive(x.r) && presents.has(x.i))
    .map(x => ({
      k: 'r' + x.i,
      label: nomRegle(x.r),
      couleur: x.r.couleur || cfg.defaut.couleur,
      forme: x.r.forme || cfg.defaut.forme,
      emoji: x.r.contenu.t === 'emoji' ? x.r.contenu.e : '',
      bordc: x.r.bordc || cfg.defaut.bordc,
      borde: x.r.bordc ? x.r.borde : cfg.defaut.borde,
      pulse: x.r.pulse.on ? x.r.pulse : null,
      coin: x.r.bulle.t === 'coin' ? x.r.bulle : null
    }));
  if (legCats.length && presents.has(-1))
    legCats.push({
      k: 'r-1',
      label: 'Autres',
      couleur: cfg.defaut.couleur,
      forme: cfg.defaut.forme,
      emoji: '',
      bordc: cfg.defaut.bordc,
      borde: cfg.defaut.borde,
      pulse: null,
      coin: null
    });
  majLegende();

  const defSig = opt('filtres_sous_ouvert', false);
  if (defSig !== sigFiltresDef) {
    sigFiltresDef = defSig;
    etatFiltres.clear();
    sigFiltres = '';
  }
  const sig = JSON.stringify(
    filtresDefs.map(f => [
      f.c,
      f.nom,
      f.type,
      f.oui,
      f.non,
      f.fond,
      f.coul,
      f.gras,
      f.bouton,
      f.aide,
      f.ital,
      f.tous,
      f.tousTxt,
      f.type === 'oui' || f.type === 'curseur' ? 0 : valsDe(f.c)
    ])
  );
  restaurerFiltres(); // la première fois : filtres laissés par la personne lors de sa dernière visite de la page
  Object.keys(filtreSel).forEach(c => {
    const df = filtresDefs.find(f => f.c === c);
    if (!df) delete filtreSel[c];
    else if (df.type !== 'oui' && df.type !== 'curseur') {
      const vs = new Set(valsDe(c));
      filtreSel[c] = (filtreSel[c] || []).filter(v => vs.has(v));
    }
  });
  if (!progFocus) filtresParDefaut(); // pendant « Voir sur la carte », les filtres par défaut restent désactivés
  if (sig !== sigFiltres) {
    sigFiltres = sig;
    document.getElementById('filtres').innerHTML = filtresBloc();
  }
  majCluster();
  appliquerFiltres();
  appliquerAffichage();
  if (ficheId !== null && !lieeOuverte) {
    marqueurs.has(ficheId) ? ouvrirFiche(ficheId, false) : fermerFiche();
  }
  if (premierChargement && marqueurs.size) {
    recentrer();
    premierChargement = false;
  }
}

// Le signal suit le dernier point choisi (clic sur la carte, recherche ou ligne sélectionnée dans Grist) ; null l'efface.
function choisirPoint(id) {
  const ancien = marqueurs.get(idSelectionne);
  idSelectionne = id;
  if (ancien) ancien.setIcon(icone(ancien._cifi, false));
  const m = marqueurs.get(id);
  if (m) m.setIcon(icone(m._cifi, true));
}
map.on('click', () => choisirPoint(null)); // un clic dans le vide de la carte efface le signal
let curseurInitial = true; // la ligne active envoyée au chargement n'est pas un choix de la personne
grist.onRecord(rec => {
  if (curseurInitial) {
    curseurInitial = false;
    return;
  }
  const m = marqueurs.get(rec ? rec.id : null),
    ouverte = m ? m.isPopupOpen() : false;
  choisirPoint(rec ? rec.id : null);
  if (!m) return;
  if (!ouverte && cluster.hasLayer(m))
    montrer(m, () => {
      map.panTo(m.getLatLng());
      m.openPopup();
    });
});
