// Préparation d'un itinéraire : étapes, géocodage, optimisation de l'ordre, calcul du trajet, export.
/* ================= ITINÉRAIRE DE CONTRÔLE ================= */
const itiPanel = document.createElement('aside');
itiPanel.id = 'iti-panel';
itiPanel.setAttribute('aria-label', 'Préparation d’un itinéraire');
itiPanel.setAttribute('aria-hidden', 'true');
document.body.appendChild(itiPanel);
const ITI_AVERT =
    'Attention : les itinéraires sont calculés automatiquement et peuvent contenir des erreurs (travaux, accès fermés, sens interdits…). Vérifiez le trajet avant de partir.',
  ITI_AVERT_PIED =
    'À pied : trajet donné à titre indicatif, il peut emprunter des chemins difficiles ou non praticables.'; // textes par défaut des avertissements du panneau d’itinéraire
const ITI_TOUS = 'Tous les points visibles',
  ITI_DEP = 'Point de départ',
  ITI_ARR = 'Point d’arrivée',
  ITI_PH = 'Choisir un point ou saisir une adresse';
const nouvAdr = role => ({ ouvert: false, q: '', pts: [], res: [], msg: '', role: role || 'dep' }); // recherche en cours : role = dep, arr ou etape ; pts = points de la carte trouvés, res = adresses trouvées
const iti = {
  ids: [],
  mode: 'car',
  depart: null,
  departLib: '',
  arrivee: null,
  arriveeLib: '',
  adr: nouvAdr(),
  legs: [],
  total: null,
  msg: ''
};
const itiRoute = L.featureGroup().addTo(map),
  itiPts = L.layerGroup().addTo(map);
let attendDepart = false;
const hav = (a, b) => {
  const t = Math.PI / 180,
    dl = (b.lat - a.lat) * t,
    dn = (b.lng - a.lng) * t,
    x = Math.sin(dl / 2) ** 2 + Math.cos(a.lat * t) * Math.cos(b.lat * t) * Math.sin(dn / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(x));
};
const adrEt = {}; // étapes qui sont une adresse ou un endroit de la carte : clé 'a1', 'a2'… → { pt, lib }
let nAdrEt = 0;
const ptDe = id => {
  if (typeof id === 'string') return adrEt[id] ? adrEt[id].pt : null;
  const m = marqueurs.get(id);
  return m ? m.getLatLng() : null;
};
const nomDe = id => {
  if (typeof id === 'string') return adrEt[id] ? adrEt[id].lib : '(supprimé)';
  const m = marqueurs.get(id);
  return m ? m._cifi.nom || 'Sans nom' : '(supprimé)';
};
const ITI_MAX = 100; // plafond d'étapes : au-delà, l'optimisation devient très lente (200 étapes : 3 s, 400 : 38 s) et le calcul envoie une demande par tronçon
let itiTrop = false; // une étape a été refusée : le message est affiché après la mise à jour du volet
const itiPousse = id => {
  if (iti.ids.length >= ITI_MAX) {
    itiTrop = true;
    return;
  }
  iti.ids.push(id);
};
const itiAddAdr = (pt, lib) => {
  if (iti.ids.length >= ITI_MAX) {
    itiTrop = true;
    return;
  }
  const k = 'a' + ++nAdrEt;
  adrEt[k] = { pt: L.latLng(pt.lat, pt.lng), lib };
  iti.ids.push(k);
};
const fmtDist = m => (m >= 1000 ? (m / 1000).toFixed(1).replace('.', ',') + ' km' : Math.round(m) + ' m');
const fmtDuree = s => {
  const m = Math.round(s / 60);
  return m >= 60 ? Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0') : m + ' min';
};
function itiChoisirPoint(id) {
  // départ, arrivée ou étape choisi en cliquant sur un point de la carte
  const m = marqueurs.get(id),
    ro = attendDepart;
  if (ro !== 'etape') attendDepart = false;
  if (!m) return;
  // Les étapes se choisissent à la suite, jusqu'à « Terminer »
  if (ro === 'etape') {
    if (!iti.ids.includes(id)) itiPousse(id);
    itiReset();
    itiDessiner();
    return;
  }
  const pt = m.getLatLng(),
    lib = m._cifi.nom || 'Sans nom';
  // L'identifiant sert à afficher le niveau de risque
  if (ro === 'arr') {
    iti.arrivee = pt;
    iti.arriveeLib = lib;
    iti.arriveeId = id;
  } else {
    iti.depart = pt;
    iti.departLib = lib;
    iti.departId = id;
  }
  itiReset();
  itiDessiner();
}
const itiCache = new Map(); // tronçons déjà calculés (mode, service, départ, arrivée) : changer l'ordre des étapes ne redemande que les tronçons nouveaux
let itiPlanif = 0,
  itiJeton = 0; // calcul automatique du trajet (attente de 0,8 s après le dernier changement) ; le jeton annule un calcul périmé
function itiPlanifier() {
  clearTimeout(itiPlanif);
  if (iti.valide) return;
  itiPlanif = setTimeout(() => {
    if (!iti.valide && iti.ids.length + (iti.depart ? 1 : 0) + (iti.arrivee ? 1 : 0) >= 2)
      itiCalculer(true).catch(() => {});
  }, 800);
}
let itiOrdre = 'trajet',
  itiRecalc = false; // classement choisi : 'trajet', 'col' ou null ; il se refait tout seul à chaque changement, jusqu'à ce qu'on déplace une étape à la main
// Un point supprimé dans Grist sort aussi de l'itinéraire (les adresses saisies restent)
function purgerIti() {
  const n0 = iti.ids.length;
  iti.ids = iti.ids.filter(id => typeof id === 'string' || marqueurs.has(id));
  if (iti.ids.length !== n0) {
    itiReset();
    itiDessiner();
  }
}
function itiReset() {
  if (itiOrdre && !itiRecalc && iti.ids.length > 1) {
    itiRecalc = true;
    try {
      itiOptimiserCalc(itiOrdre === 'col');
    } finally {
      itiRecalc = false;
    }
  }
  iti.legs = [];
  iti.total = null;
  iti.msg = itiTrop ? `Limité à ${ITI_MAX} étapes : filtrez la carte pour choisir les points qui comptent.` : '';
  itiTrop = false;
  itiJeton++;
  itiRoute.clearLayers();
  itiPlanifier();
}
function itiAjouter(ids) {
  iti.valide = false;
  ids.forEach(id => {
    if (!iti.ids.includes(id) && marqueurs.has(id)) itiPousse(id);
  });
  itiReset();
  ouvrirIti();
}
function ouvrirIti() {
  fermerFiche();
  fermerProg(true);
  itiRoute.addTo(map);
  itiPts.addTo(map);
  itiDessiner();
  itiPanel.classList.add('ouvert');
  itiPanel.setAttribute('aria-hidden', 'false');
  voletAction = 'iti';
  majFleches();
}
function fermerIti() {
  if (voletAction === 'iti') {
    voletAction = null;
    majFleches();
  }
  attendDepart = false;
  map.removeLayer(itiRoute);
  map.removeLayer(itiPts); // le tracé quitte la carte ; l'itinéraire reste en mémoire pour la réouverture
  itiPanel.classList.remove('ouvert');
  itiPanel.setAttribute('aria-hidden', 'true');
}
function itiMarques() {
  itiPts.clearLayers();
  const n0 = iti.depart ? 1 : 0,
    // Numéros : départ = 1, étapes, arrivée = dernier
    nb = (p, n) => {
      if (p)
        L.marker(p, {
          icon: L.divIcon({
            className: '',
            iconSize: [18, 18],
            iconAnchor: [26, 26],
            html: `<div class="iti-num">${n}</div>`
          }),
          interactive: false,
          zIndexOffset: 1000
        }).addTo(itiPts);
    };
  iti.ids.forEach((id, k) => nb(ptDe(id), n0 + k + 1));
  nb(iti.depart, 1);
  nb(iti.arrivee, n0 + iti.ids.length + 1);
}
function itiAvert() {
  // avertissements affichés sous le titre (textes modifiables dans la configuration ; vides = masqués)
  const a = String(optBrut('iti_avert', ITI_AVERT)),
    b = String(optBrut('iti_avert_pied', ITI_AVERT_PIED));
  return (
    (a ? `<p class="iti-avert">⚠ ${esc(a)}</p>` : '') +
    (iti.mode === 'pedestrian' && b ? `<p class="iti-avert">🚶 ${esc(b)}</p>` : '')
  );
}
async function itiChercherAdresse() {
  // géocodage par la Géoplateforme (IGN) : le texte saisi est envoyé à ce service
  iti.adr.q = String((itiPanel.querySelector(`[data-iti-q="${iti.adr.role}"]`) || {}).value || iti.adr.q).trim();
  iti.adr.res = [];
  if (iti.adr.q.length < 3) {
    iti.adr.msg = 'Saisissez au moins 3 caractères.';
    itiDessiner();
    return;
  }
  iti.adr.msg = 'Recherche…';
  itiDessiner();
  try {
    const r = await fetch(
      `${urlSure(opt('geocode_url', 'https://data.geopf.fr/geocodage/search'), 'https://data.geopf.fr/geocodage/search')}?q=` +
        `${encodeURIComponent(iti.adr.q)}&limit=5`
    );
    if (!r.ok) throw new Error('HTTP ' + r.status);
    iti.adr.res = ((await r.json()).features || [])
      .map(f => {
        const c = f.geometry && f.geometry.coordinates,
          p = f.properties || {};
        return c && c.length > 1
          ? { lat: +c[1], lng: +c[0], lib: String(p.label || p.fulltext || p.name || iti.adr.q) }
          : null;
      })
      .filter(x => x && isFinite(x.lat) && isFinite(x.lng));
    iti.adr.msg = iti.adr.res.length ? '' : 'Aucune adresse trouvée.';
  } catch (e) {
    iti.adr.msg = 'Recherche impossible pour le moment (' + e.message + ').';
  }
  itiDessiner();
}
function pastilleIti(id) {
  // pastille de la liste des points devant chaque étape (réglage de l'onglet Itinéraire)
  const m = opt('iti_niveau', true) !== false && marqueurs.get(id);
  return m ? devant(m._cifi) : '';
}
function itiResHtml() {
  // résultats sous le champ actif : points de la carte (en direct), puis adresses (après recherche)
  const A = iti.adr,
    adr =
      A.q.trim().length >= 3 && !A.res.length
        ? `<li><button type="button" data-i="adr-go">🔎 Chercher l’adresse « ${esc(A.q.trim())} »</button></li>`
        : '';
  return (
    A.pts
      .map((r, k) => `<li><button type="button" data-i="pt-ok" data-k="${k}">📌 ${esc(r.lib)}</button></li>`)
      .join('') +
    A.res
      .map((r, k) => `<li><button type="button" data-i="adr-ok" data-k="${k}">🔎 ${esc(r.lib)}</button></li>`)
      .join('') +
    adr +
    (A.msg ? `<li class="msg">${esc(A.msg)}</li>` : '')
  );
}
function itiOptHtml() {
  // « Optimiser par » : visible si au moins un ordre est proposé ; l'ordre par le trajet est appliqué dès le départ, la colonne est un interrupteur qui y revient
  const tr = opt('iti_aff_opt', true) !== false,
    col = opt('iti_col', ''),
    B = (a, on, t) =>
      `<button type="button" data-i="${a}" class="iti-btn2${on ? ' on' : ''}" aria-pressed="${on}">${on ? '✓ ' : ''}${t}</button>`;
  if (!iti.ids.length || (!tr && !col)) return '';
  return (
    `<div class="iti-actions iti-optim" role="group" aria-label="Optimiser par">` +
    `<span class="iti-optlib">Optimiser par :</span>${tr ? B('opt', itiOrdre === 'trajet', 'Le trajet') : ''}` +
    `${col ? B('opt-col', itiOrdre === 'col', esc(libel(col))) + `<button type="button" data-i="opt-dir" class="iti-btn2${itiOrdre === 'col' ? ' on' : ''}" title="Inverser l’ordre" aria-label="Inverser l’ordre (actuellement ` + `${itiDir === 'desc' ? 'décroissant' : 'croissant'})">${itiDir === 'desc' ? '↓' : '↑'}</button>` : ''}</div>`
  );
}
function itiDessiner() {
  const legDe = k => (iti.legs.length ? iti.legs[iti.depart ? k : k - 1] : undefined);
  const info = l =>
    l === undefined
      ? ''
      : l === null
        ? '<small>Trajet non calculé</small>'
        : `<small>${fmtDist(l.d)} · ${fmtDuree(l.t)}</small>`;
  const finLeg = iti.arrivee && iti.legs.length ? iti.legs[iti.legs.length - 1] : undefined;
  const A = iti.adr,
    ph = esc(opt('iti_ph', ITI_PH)),
    res = role => `<ul class="iti-adr-res" data-res="${role}">${A.role === role ? itiResHtml() : ''}</ul>`;
  const champ = (role, titre, pt, lib, leg, pid) =>
    `<div class="iti-bloc"${iti.valide ? '' : pt ? ` data-s="${role === 'dep' ? 0 : (iti.depart ? 1 : 0) + iti.ids.length}"` : ` data-vide="${role}"`}>` +
    `<div class="iti-tit">${esc(titre)}</div>${
      pt
        ? `<div class="iti-val${iti.valide ? '' : ' iti-gl'}" draggable="${!iti.valide}" data-s="` +
          `${role === 'dep' ? 0 : (iti.depart ? 1 : 0) + iti.ids.length}"><span class="iti-poi iti-edit" aria-hidden="true" title="Glisser pour déplacer">⋮⋮</span>` +
          `<span class="num">${role === 'dep' ? 1 : (iti.depart ? 1 : 0) + iti.ids.length + 1}</span> <span>` +
          `${pid !== undefined ? pastilleIti(pid) : ''}${esc(lib || 'point choisi sur la carte')}${info(leg)}</span>` +
          `<button type="button" data-i="${role === 'dep' ? 'deldep' : 'delarr'}" class="iti-btn2 iti-edit" aria-label="Retirer">✕</button></div>`
        : `<div class="iti-champ iti-edit"><input type="search" data-iti-q="${role}" value="` +
          `${esc(A.role === role ? A.q : '')}" placeholder="${ph}" aria-label="${esc(titre)}">` +
          `</div><p class="vide iti-aide iti-edit" data-hint="${role}" style="font-size:13px"` +
          `${attendDepart === role ? '' : ' hidden'}>Cliquez sur un point de la carte, ou tapez un nom ou une adresse.</p>${res(role)}`
    }</div>`;
  const defil = (itiPanel.querySelector('.fp-corps') || {}).scrollTop || 0;
  const etapeHtml = (id, k) => {
    const s = (iti.depart ? 1 : 0) + k;
    return (
      `<li draggable="${!iti.valide}" data-k="${k}" data-s="${s}">` +
      `<span class="iti-poi iti-edit" aria-hidden="true" title="Glisser pour déplacer">⋮⋮</span>` +
      `<span class="num">${s + 1}</span><span>${pastilleIti(id)}${esc(nomDe(id))}${info(legDe(k))}</span>` +
      `<span class="iti-edit"><button type="button" data-i="up" data-k="${k}" aria-label="Monter">▲</button> ` +
      `<button type="button" data-i="down" data-k="${k}" aria-label="Descendre">▼</button> ` +
      `<button type="button" data-i="del" data-k="${k}" aria-label="Retirer">✕</button></span></li>`
    );
  };
  const etapes = iti.ids.length
    ? `<div class="iti-bloc"><div class="iti-tit">Étapes</div><ol class="iti-liste">${iti.ids.map(etapeHtml).join('')}</ol></div>`
    : '';
  itiPanel.innerHTML =
    `<div class="fp-tete" style="--niv:var(--accent)"><button type="button" class="fp-fermer" data-i="fermer" aria-label="Fermer">✕</button>` +
    `<h2>${esc(opt('iti_titre', 'Itinéraire'))}</h2></div>
    <div class="fp-corps` +
    `${iti.valide ? ' iti-lecture' : ''}">${itiAvert()}
      <div class="iti-ligne iti-edit">` +
    `<label><input type="radio" name="itimode" value="car"${iti.mode === 'car' ? ' checked' : ''}> 🚗 Voiture</label>` +
    `<label><input type="radio" name="itimode" value="pedestrian"${iti.mode === 'pedestrian' ? ' checked' : ''}> 🚶 À pied</label>` +
    `</div>
      ${champ('dep', opt('iti_lib_dep', ITI_DEP), iti.depart, iti.departLib, undefined, iti.departId)}
      ` +
    `${etapes}
      ` +
    `${champ('arr', opt('iti_lib_arr', ITI_ARR), iti.arrivee, iti.arriveeLib, finLeg, iti.arriveeId)}
      <div class="iti-bloc iti-edit">
      <button type="button" class="iti-plus iti-edit" data-i="plus">＋ Ajouter une étape</button>
      ` +
    `${
      (A.ouvert && A.role === 'etape') || attendDepart === 'etape'
        ? `<div class="iti-champ iti-edit"><input type="search" data-iti-q="etape" value="` +
          `${esc(A.role === 'etape' ? A.q : '')}" placeholder="${ph}" aria-label="Ajouter une étape">` +
          `</div>
      <p class="vide iti-aide iti-edit" data-hint="etape" style="font-size:13px"` +
          `${attendDepart === 'etape' ? '' : ' hidden'}>Cliquez sur des points de la carte, ou tapez un nom ou une adresse. <button type="button" data-i="fin-etape" class="iti-btn2">Terminer</button>` +
          `</p>${res('etape')}`
        : ''
    }
      ` +
    `${opt('iti_aff_tous', true) === false ? '' : `<div class="iti-actions iti-edit"><button type="button" data-i="tous" class="iti-btn2">＋ ` + `${esc(opt('iti_lib_tous', ITI_TOUS))}</button></div>`}
      <div class="iti-edit">` +
    `${itiOptHtml()}</div></div>
      <div class="iti-actions iti-fin"><button type="button" data-i="vider" class="iti-btn2">Réinitialiser</button>` +
    `${iti.valide ? '<button type="button" data-i="modifier" class="iti-btn2 gr">Modifier l’itinéraire</button>' : `<button type="button" data-i="valider" class="prim">${esc(opt('iti_lib_valider', 'Valider l’itinéraire'))}</button>`}</div>
      ` +
    `${iti.msg ? `<p class="vide" style="font-size:13px">${esc(iti.msg)}</p>` : ''}
      ` +
    `${iti.total ? `<div class="iti-total">Total : ${fmtDist(iti.total.d)} · ${fmtDuree(iti.total.t)}</div>` : ''}
    </div>` +
    (iti.valide && (opt('iti_aff_exp1', true) !== false || opt('iti_aff_exp2', true) !== false)
      ? `<div class="fp-pied"><p class="vide note">Dans la fenêtre qui s’ouvre, choisissez « Enregistrer au format PDF ».</p>` +
        `<div class="iti-exp">${opt('iti_aff_exp1', true) === false ? '' : `<button type="button" class="iti-btn2" data-i="exp-syn">${esc(opt('iti_lib_exp1', 'Exporter l’itinéraire'))}</button> `}` +
        `${opt('iti_aff_exp2', true) === false ? '' : `<button type="button" class="iti-btn2" data-i="exp-comp">${esc(opt('iti_lib_exp2', 'Exporter l’itinéraire et la fiche des points'))}</button>`}</div></div>`
      : '');
  const cp = itiPanel.querySelector('.fp-corps');
  if (cp) cp.scrollTop = defil; // le panneau ne remonte pas à chaque changement
  itiMarques();
}
let itiDir = 'asc'; // sens du tri « selon une colonne »
function itiOptimiser(pc) {
  itiOrdre = pc ? 'col' : 'trajet';
  itiRecalc = true;
  try {
    if (iti.ids.length > 1) itiOptimiserCalc(pc);
    itiReset();
  } finally {
    itiRecalc = false;
  }
}
function itiOptimiserCalc(parColonne) {
  if (iti.ids.length < 2) return;
  // Par colonne : même tri que la liste des points ; les étapes-adresses viennent à la fin
  if (parColonne) {
    const c = opt('iti_col', ''),
      pts = iti.ids
        .filter(id => marqueurs.get(id))
        .sort((a, b) => comparerListe(marqueurs.get(a)._cifi, marqueurs.get(b)._cifi, c, itiDir));
    iti.ids = pts.concat(iti.ids.filter(id => typeof id === 'string' && adrEt[id]));
    itiReset();
    return;
  }
  const sansPt = iti.ids.filter(id => !ptDe(id)),
    P = new Map(iti.ids.filter(id => ptDe(id)).map(id => [id, ptDe(id)])); // une étape sans position (adresse disparue) garde sa place, à la fin
  if (P.size < 2) return;
  const dep = iti.depart;
  let reste = [...P.keys()],
    ordre = [],
    cur = dep;
  if (!dep) {
    ordre.push(reste.shift());
    cur = P.get(ordre[0]);
  }
  while (reste.length) {
    let bi = 0,
      bd = Infinity;
    reste.forEach((id, i) => {
      const d = hav(cur, P.get(id));
      if (d < bd) {
        bd = d;
        bi = i;
      }
    });
    const id = reste.splice(bi, 1)[0];
    ordre.push(id);
    cur = P.get(id);
  }
  // amélioration locale (2-opt) : inverser ordre[i..j] ne change que les deux liaisons aux extrémités, on compare donc ces deux liaisons seulement
  const pt = k => (k < 0 ? dep : k >= ordre.length ? iti.arrivee : P.get(ordre[k])),
    dist = (a, b) => (a && b ? hav(a, b) : 0);
  let mieux = true,
    tours = 0;
  while (mieux && tours++ < 40) {
    mieux = false;
    for (let i = dep ? 0 : 1; i < ordre.length - 1; i++)
      for (let j = i + 1; j < ordre.length; j++) {
        const a = pt(i - 1),
          b = pt(i),
          c = pt(j),
          e = pt(j + 1);
        if (dist(a, c) + dist(b, e) < dist(a, b) + dist(c, e) - 1) {
          for (let x = i, y = j; x < y; x++, y--) [ordre[x], ordre[y]] = [ordre[y], ordre[x]];
          mieux = true;
        }
      }
  }
  iti.ids = ordre.concat(sansPt);
  itiReset();
}
function itiDessinerEnGardantLeFocus() {
  // redessine le panneau sans interrompre une saisie en cours
  const a = typeof document !== 'undefined' ? document.activeElement : null,
    ro = a && a.dataset && a.dataset.itiQ;
  itiDessiner();
  if (ro) {
    const n = itiPanel.querySelector(`[data-iti-q="${ro}"]`);
    if (n && n.focus) {
      n.focus();
      try {
        n.setSelectionRange(n.value.length, n.value.length);
      } catch (e) {
        /* champ sans sélection */
      }
    }
  }
}
async function itiCalculer(auto) {
  // auto : calcul en direct pendant la préparation (la carte ne bouge pas) ; sinon calcul final à la validation
  if (iti.ids.length + (iti.depart ? 1 : 0) + (iti.arrivee ? 1 : 0) < 2) {
    iti.msg = 'Il faut au moins 2 points : un départ, des étapes ou une arrivée.';
    itiDessiner();
    return;
  }
  const jeton = ++itiJeton;
  iti.msg = 'Calcul en cours…';
  itiDessinerEnGardantLeFocus();
  itiRoute.clearLayers();
  const url = urlSure(
      opt('iti_url', 'https://data.geopf.fr/navigation/itineraire'),
      'https://data.geopf.fr/navigation/itineraire'
    ),
    res = String(opt('iti_resource', 'bdtopo-osrm'));
  const pts = (iti.depart ? [iti.depart] : []).concat(iti.ids.map(ptDe).filter(Boolean));
  if (iti.arrivee) pts.push(iti.arrivee);
  const legs = [];
  let td = 0,
    tt = 0,
    ko = 0;
  const trace = g => {
    if (g)
      L.geoJSON(g, {
        style: {
          color: iti.mode === 'car' ? '#000091' : '#2a9d8f',
          weight: 5,
          opacity: 0.85,
          dashArray: iti.mode === 'car' ? null : '2 8',
          lineCap: 'round'
        },
        interactive: false
      }).addTo(itiRoute);
  };
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1],
      b = pts[i],
      cle = [iti.mode, res, url, a.lat.toFixed(6), a.lng.toFixed(6), b.lat.toFixed(6), b.lng.toFixed(6)].join('|'),
      connu = itiCache.get(cle);
    // Tronçon déjà calculé : pas de nouvelle demande au service
    if (connu) {
      legs.push({ d: connu.d, t: connu.t });
      td += connu.d;
      tt += connu.t;
      trace(connu.g);
      continue;
    }
    try {
      const r = await fetch(
        `${url}?resource=${encodeURIComponent(res)}&start=${a.lng},${a.lat}&end=` +
          `${b.lng},${b.lat}&profile=${iti.mode}&optimization=fastest&geometryFormat=geojson&getSteps=false&distanceUnit=meter&timeUnit=second`
      );
      if (jeton !== itiJeton) return;
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json(),
        d = (+j.distance || 0) * (j.distanceUnit === 'kilometer' ? 1000 : 1),
        t = (+j.duration || 0) * (j.timeUnit === 'hour' ? 3600 : j.timeUnit === 'minute' ? 60 : 1);
      legs.push({ d, t });
      td += d;
      tt += t;
      trace(j.geometry);
      itiCache.set(cle, { d, t, g: j.geometry || null });
      if (itiCache.size > 500) itiCache.delete(itiCache.keys().next().value);
    } catch (e) {
      legs.push(null);
      ko++;
    }
    await new Promise(ok => setTimeout(ok, 230)); // le service accepte 5 requêtes par seconde
    if (jeton !== itiJeton) return;
  }
  iti.legs = legs;
  iti.total = { d: td, t: tt };
  iti.msg = ko ? `${ko} trajet(s) non calculé(s) : service injoignable ou point hors du réseau routier.` : '';
  itiDessinerEnGardantLeFocus();
  if (!auto && itiRoute.getLayers().length) map.fitBounds(itiRoute.getBounds(), { padding: [50, 50] });
}
const itiImp = document.createElement('div'),
  itiImpTete = document.createElement('div'); // titre de l'export, imprimé au-dessus de la carte
itiImp.id = 'iti-print';
itiImpTete.id = 'iti-print-tete';
document.body.appendChild(itiImp);
document.body.insertBefore(itiImpTete, document.getElementById('map'));
function ficheOuverte(d) {
  return corpsFiche(d)
    .replace(/<div class="fp-outils">.*?<\/div>/s, '')
    .replace(/<details\b([^>]*)>/g, (m, a) => '<details' + a.replace(/\sopen(?=\s|$)/g, '') + ' open>');
}
function infosEtape(d) {
  // sous le nom de l'étape (exports) : colonnes choisies sur une ligne, puis l'étiquette de niveau de risque
  const ch = champsDe(cfg.itiCols, d.vals)
    .map(([lib, v]) => `<b>${esc(lib)} :</b> ${esc(v)}`)
    .join(' &nbsp;·&nbsp; ');
  return (
    (ch ? `<div class="ip-inf">${ch}</div>` : '') +
    (opt('iti_risque', true) !== false && d.style.cat >= 0 ? `<div class="ip-ri">${etiquette(d)}</div>` : '')
  );
}
function itiFeuille(complete) {
  // feuille d'export : la mission dans l'ordre (départ, étapes, arrivée), avec le contenu du popup, puis (programmation complète) la fiche de chaque point
  const stops = [];
  if (iti.depart) stops.push({ id: iti.departId, lib: iti.departLib || 'Point choisi sur la carte' });
  iti.ids.forEach(id => stops.push({ id, lib: nomDe(id) }));
  if (iti.arrivee) stops.push({ id: iti.arriveeId, lib: iti.arriveeLib || 'Point choisi sur la carte' });
  const leg = k => {
    const l = k > 0 && iti.legs[k - 1];
    return l ? `${fmtDist(l.d)} · ${fmtDuree(l.t)}` : '';
  };
  const liste = stops
    .map((x, k) => {
      const m = x.id !== undefined ? marqueurs.get(x.id) : null,
        d = m ? m._cifi : null;
      return (
        `<div class="ip-et"><div class="ip-tete"><span class="ip-n">${k + 1}</span>` +
        `${d ? devant(d) : ''}<span>${esc(d ? d.nom || 'Sans nom' : x.lib)}</span>` +
        `</div>${leg(k) ? `<div class="ip-leg">${esc(leg(k))}</div>` : ''}${d ? infosEtape(d) : ''}</div>`
      );
    })
    .join('');
  const fiches = complete
    ? stops
        .map((x, k) => {
          const m = x.id !== undefined ? marqueurs.get(x.id) : null;
          return m
            ? `<section class="ip-page">${(eh => `<div class="fp-tete ip-fiche-tete" style="--niv:${m._cifi.style.couleur};` + `${eh.st}"><span class="ip-n">${k + 1}</span><h2 style="${eh.ts}">${eh.titreH}</h2>` + `${eh.sous ? `<div class="sous">${eh.sousH}</div>` : ''}${eh.etiq}</div>`)(enteteDe(m._cifi, 'fiche'))}<div class="fp-corps">` +
                `${ficheOuverte(m._cifi)}</div></section>`
            : '';
        })
        .join('')
    : '';
  const tot = iti.total ? ` · Total : ${fmtDist(iti.total.d)} · ${fmtDuree(iti.total.t)}` : '',
    nEt = stops.length;
  return {
    tete:
      `<h1>${esc(opt('iti_titre', 'Itinéraire'))}</h1><p class="ip-meta">${nEt} étape${nEt > 1 ? 's' : ''} · ` +
      `${iti.mode === 'car' ? 'En voiture' : 'À pied'}${tot} · ${new Date().toLocaleDateString('fr-FR')}</p>`,
    corps: `<h2 class="ip-titre">Étapes</h2>${liste}${fiches}`
  };
}
async function itiExporter(complete) {
  // le navigateur ouvre la fenêtre d'impression : choisir « Enregistrer au format PDF »
  const c = map.getCenter(),
    z = map.getZoom(),
    pts = [iti.depart, ...iti.ids.map(ptDe), iti.arrivee].filter(Boolean),
    cadre = L.latLngBounds(pts);
  if (itiRoute.getLayers().length) cadre.extend(itiRoute.getBounds());
  const f = itiFeuille(complete);
  itiImpTete.innerHTML = f.tete;
  itiImp.innerHTML = f.corps;
  document.body.classList.add('imprime-iti');
  try {
    map.invalidateSize();
    if (cadre.isValid()) map.fitBounds(cadre, { padding: [24, 24], animate: false });
    await new Promise(ok => setTimeout(ok, 1500)); // le temps que le fond de carte se charge
    window.print();
  } catch (e) {
    afficherMsg('Export impossible ici : ' + esc(e.message || e));
  } finally {
    document.body.classList.remove('imprime-iti');
    itiImp.innerHTML = itiImpTete.innerHTML = '';
    map.invalidateSize();
    map.setView(c, z, { animate: false });
  }
}
itiPanel.addEventListener('click', e => {
  const b = e.target.closest('button[data-i]');
  if (!b) return;
  const a = b.dataset.i,
    k = +b.dataset.k;
  switch (a) {
    case 'fermer':
      fermerIti();
      return;
    case 'tous':
      itiAjouter(
        [...marqueurs.values()]
          .filter(m => cluster.hasLayer(m))
          .sort((x, y) => String(x._cifi.nom).localeCompare(String(y._cifi.nom), 'fr'))
          .map(m => m._cifi.id)
      );
      return;
    case 'vider':
      iti.valide = false;
      iti.ids = [];
      iti.depart = iti.arrivee = null;
      iti.departLib = iti.arriveeLib = '';
      iti.departId = iti.arriveeId = undefined;
      iti.adr = nouvAdr();
      attendDepart = false;
      itiOrdre = 'trajet';
      itiReset();
      break; // remet tout à zéro : départ, arrivée, étapes et trajet
    case 'up':
    case 'down': {
      const j = k + (a === 'up' ? -1 : 1);
      if (j >= 0 && j < iti.ids.length) {
        [iti.ids[k], iti.ids[j]] = [iti.ids[j], iti.ids[k]];
        itiOrdre = null;
        itiReset();
      }
      break;
    }
    case 'del':
      iti.ids.splice(k, 1);
      itiReset();
      break;
    case 'opt':
    case 'opt-col':
    // Un trajet déjà calculé est refait avec le nouvel ordre
    case 'opt-dir': {
      const avait = !!iti.total;
      if (a === 'opt-dir') itiDir = itiDir === 'desc' ? 'asc' : 'desc';
      itiOptimiser(a === 'opt-dir' || (a === 'opt-col' && itiOrdre !== 'col'));
      if (avait) {
        itiCalculer();
        return;
      }
      break;
    }
    case 'plus':
      iti.adr = { ...nouvAdr('etape'), ouvert: !(iti.adr.ouvert && iti.adr.role === 'etape') };
      if (!iti.adr.ouvert) attendDepart = false;
      itiDessiner();
      {
        const q = itiPanel.querySelector('[data-iti-q="etape"]');
        if (iti.adr.ouvert && q) q.focus();
      }
      return; // le champ s'ouvre et prend le focus : le choix sur la carte s'active
    case 'fin-etape':
      attendDepart = false;
      break;
    case 'deldep':
      iti.depart = null;
      iti.departLib = '';
      iti.departId = undefined;
      itiReset();
      break;
    case 'delarr':
      iti.arrivee = null;
      iti.arriveeLib = '';
      iti.arriveeId = undefined;
      itiReset();
      break;
    case 'adr-go':
      itiChercherAdresse();
      return;
    case 'adr-ok':
    case 'pt-ok': {
      const r = (a === 'pt-ok' ? iti.adr.pts : iti.adr.res)[k],
        ro = iti.adr.role;
      if (r) {
        if (ro === 'etape') {
          if (r.id !== undefined) {
            if (!iti.ids.includes(r.id)) itiPousse(r.id);
          } else itiAddAdr(L.latLng(r.lat, r.lng), 'Adresse : ' + r.lib);
        } else {
          const pt = L.latLng(r.lat, r.lng),
            lib = r.id !== undefined ? r.lib : 'Adresse : ' + r.lib;
          if (ro === 'arr') {
            iti.arrivee = pt;
            iti.arriveeLib = lib;
            iti.arriveeId = r.id;
          } else {
            iti.depart = pt;
            iti.departLib = lib;
            iti.departId = r.id;
          }
        }
        iti.adr = ro === 'etape' ? { ...nouvAdr('etape'), ouvert: true } : nouvAdr();
        itiReset();
      }
      break;
    }
    case 'exp-syn':
      itiExporter(false);
      return;
    case 'exp-comp':
      itiExporter(true);
      return;
    case 'valider':
      iti.valide = true;
      clearTimeout(itiPlanif);
      attendDepart = false;
      itiCalculer(false);
      itiEnregistrer();
      return; // la programmation est terminée : le panneau passe en lecture
    case 'modifier':
      iti.valide = false;
      itiDessiner();
      itiPlanifier();
      return;
    default:
      return;
  }
  itiDessiner();
});
// À la validation : une ligne par établissement de l'itinéraire dans la table choisie (onglet Itinéraire des réglages).
// C'est la seule écriture du widget dans les données, et seulement dans cette table.
function valeurDate(tn, c, ms) {
  const t = (typesT[tn] || {})[c] || '',
    d = new Date(ms);
  if (t === 'Date') return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 1000; // jour local, stocké à minuit UTC comme dans Grist
  if (t.startsWith('DateTime')) return Math.floor(ms / 1000);
  return d.toLocaleString('fr-FR');
}
async function itiEnregistrer() {
  const tn = opt('iti_enr_table', ''),
    cs = opt('iti_enr_siret', ''),
    src = opt('iti_enr_src', ''),
    cols = colsDe(tn);
  if (!tn || !cs) return;
  if (!tablesDispo().includes(tn) || !cols.includes(cs)) {
    bandeau('Mission non enregistrée : la table ou la colonne choisie dans les réglages n’existe plus.', 9000);
    return;
  }
  const ids = [...new Set([iti.departId, ...iti.ids, iti.arriveeId])].filter(id => marqueurs.has(id)); // établissements seulement, pas les adresses
  if (!ids.length) return;
  const t = (typesT[tn] || {})[cs] || '',
    val = id => {
      if (t === 'Ref:' + tid) return id; // référence vers la table de la carte : la ligne est reliée
      const v = src ? marqueurs.get(id)._cifi.vals[src] : marqueurs.get(id)._cifi.nom;
      return t === 'Numeric' || t === 'Int' ? v : String(v ?? '');
    },
    champs = { [cs]: ids.map(val) },
    maintenant = Date.now(),
    cd = opt('iti_enr_date', ''),
    co = opt('iti_enr_ordre', '');
  if (cd && cols.includes(cd)) champs[cd] = ids.map(() => valeurDate(tn, cd, maintenant));
  if (co && cols.includes(co)) champs[co] = ids.map((_, k) => k + 1);
  try {
    await grist.docApi.applyUserActions([['BulkAddRecord', tn, ids.map(() => null), champs]]);
    bandeau(`Mission enregistrée : ${ids.length} établissement(s) ajouté(s) dans « ${joli(tn)} ».`, 6000, 'info');
  } catch (e) {
    bandeau(
      `Mission non enregistrée dans « ${joli(tn)} » : ${(e && e.message) || e}. Vérifiez que vous avez le droit de modifier le document.`,
      12000
    );
  }
}
let glisse = -1; // étape en cours de déplacement
const itiGl = e => e.target.closest && e.target.closest('[data-s][draggable="true"]'),
  itiCible = e => e.target.closest && e.target.closest('[data-s]'); // départ au clavier : non ; la cible de dépôt est tout le bloc, titre compris
function itiDeplacer(de, vers) {
  // départ, étapes et arrivée forment une seule suite : le premier devient le départ, le dernier l'arrivée
  const hasD = !!iti.depart,
    hasA = !!iti.arrivee;
  const q = [];
  if (hasD) q.push({ id: iti.departId, pt: iti.depart, lib: iti.departLib });
  iti.ids.forEach(id => q.push({ id, pt: ptDe(id), lib: nomDe(id) }));
  if (hasA) q.push({ id: iti.arriveeId, pt: iti.arrivee, lib: iti.arriveeLib });
  const [x] = q.splice(de, 1);
  q.splice(vers, 0, x);
  const fin = t => ({ id: typeof t.id === 'string' ? undefined : t.id, pt: t.pt, lib: t.lib });
  if (hasD) {
    const t = fin(q.shift());
    iti.depart = t.pt;
    iti.departLib = t.lib;
    iti.departId = t.id;
  }
  if (hasA) {
    const t = fin(q.pop());
    iti.arrivee = t.pt;
    iti.arriveeLib = t.lib;
    iti.arriveeId = t.id;
  }
  iti.ids = q.map(t => {
    if (t.id !== undefined) return t.id;
    const k = 'a' + ++nAdrEt;
    adrEt[k] = { pt: L.latLng(t.pt.lat, t.pt.lng), lib: t.lib };
    return k;
  });
  itiOrdre = null;
  itiReset();
}
itiPanel.addEventListener('dragstart', e => {
  const li = itiGl(e);
  if (!li) return;
  glisse = +li.dataset.s;
  li.classList.add('glisse');
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', String(glisse));
});
itiPanel.addEventListener('dragover', e => {
  const li = itiCible(e) || (e.target.closest && e.target.closest('[data-vide]'));
  if (glisse < 0 || !li) return;
  e.preventDefault();
  itiPanel.querySelectorAll('.depot').forEach(x => x.classList.remove('depot'));
  li.classList.add('depot');
});
function itiPromouvoir(s, dep) {
  // une étape déposée sur un champ Départ ou Arrivée vide en devient le départ ou l'arrivée
  const k = s - (iti.depart ? 1 : 0);
  if (k < 0 || k >= iti.ids.length) return;
  const id = iti.ids[k],
    pt = ptDe(id),
    lib = nomDe(id),
    ident = typeof id === 'string' ? undefined : id;
  if (!pt) return;
  iti.ids.splice(k, 1);
  if (dep) {
    iti.depart = pt;
    iti.departLib = lib;
    iti.departId = ident;
  } else {
    iti.arrivee = pt;
    iti.arriveeLib = lib;
    iti.arriveeId = ident;
  }
  itiOrdre = null;
  itiReset();
}
itiPanel.addEventListener('drop', e => {
  const v = e.target.closest && e.target.closest('[data-vide]');
  if (glisse >= 0 && v) {
    e.preventDefault();
    const de = glisse;
    glisse = -1;
    itiPromouvoir(de, v.dataset.vide === 'dep');
    itiDessiner();
    return;
  }
  const li = itiCible(e);
  if (glisse < 0 || !li) return;
  e.preventDefault();
  const j = +li.dataset.s;
  const de = glisse;
  glisse = -1;
  if (j !== de) itiDeplacer(de, j);
  itiDessiner();
});
itiPanel.addEventListener('dragend', () => {
  glisse = -1;
  itiPanel.querySelectorAll('.glisse, .depot').forEach(x => x.classList.remove('glisse', 'depot'));
});
map.on('click', e => {
  // clic sur le fond de la carte pendant le choix d'un départ, d'une arrivée ou d'une étape : l'endroit cliqué est pris
  if (!attendDepart) return;
  const ro = attendDepart;
  if (ro === 'etape') itiAddAdr(e.latlng, 'Endroit choisi sur la carte');
  else {
    attendDepart = false;
    if (ro === 'arr') {
      iti.arrivee = e.latlng;
      iti.arriveeLib = '';
      iti.arriveeId = undefined;
    } else {
      iti.depart = e.latlng;
      iti.departLib = '';
      iti.departId = undefined;
    }
  }
  itiReset();
  itiDessiner();
});
itiPanel.addEventListener('focusin', e => {
  // un clic dans une barre active le choix sur la carte (il s'arrête au choix, avec Échap, ou en passant à une autre barre)
  const ro = e.target && e.target.dataset && e.target.dataset.itiQ;
  if (!ro) return;
  attendDepart = ro;
  itiPanel.querySelectorAll('[data-hint]').forEach(h => {
    h.hidden = h.dataset.hint !== ro;
  });
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && attendDepart) {
    attendDepart = false;
    itiPanel.querySelectorAll('[data-hint]').forEach(h => {
      h.hidden = true;
    });
  }
});
itiPanel.addEventListener('input', e => {
  // saisie dans un champ : les points dont le nom correspond apparaissent en direct (rien n'est envoyé ailleurs)
  const t = e.target,
    role = t && t.dataset && t.dataset.itiQ;
  if (!role) return;
  if (iti.adr.role !== role) iti.adr = { ...nouvAdr(role), ouvert: iti.adr.ouvert && role === 'etape' };
  iti.adr.q = t.value;
  iti.adr.res = [];
  iti.adr.msg = '';
  const q = sansAccent(t.value);
  iti.adr.pts =
    q.length < 2
      ? []
      : [...marqueurs.values()]
          .filter(m => sansAccent(m._cifi.nom || '').includes(q))
          .slice(0, 6)
          .map(m => ({
            id: m._cifi.id,
            lat: m.getLatLng().lat,
            lng: m.getLatLng().lng,
            lib: m._cifi.nom || 'Sans nom'
          }));
  const ul = itiPanel.querySelector(`[data-res="${role}"]`);
  if (ul) ul.innerHTML = itiResHtml();
});
// Entrée : recherche d'adresse
itiPanel.addEventListener('keydown', e => {
  const ro = e.target && e.target.dataset && e.target.dataset.itiQ;
  if (e.key === 'Enter' && ro) {
    e.preventDefault();
    iti.adr.role = ro;
    itiChercherAdresse();
  }
});
itiPanel.addEventListener('change', e => {
  const t = e.target;
  if (t.name === 'itimode') {
    iti.mode = t.value;
    itiReset();
    itiDessiner();
  }
});
