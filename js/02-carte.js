// Carte Leaflet, barre de boutons, panneaux (encarts), recherche, filtres, liste et légende.
/* ================= CARTE ET PANNEAU DE GAUCHE ================= */
Object.values(fonds).forEach(c =>
  c.on('tileerror', e => {
    // une tuile qui n'a pas pu se charger est redemandée (sinon la zone reste grise jusqu'au prochain déplacement)
    const t = e.tile,
      n = (t._essais || 0) + 1;
    if (n > 3) return;
    t._essais = n;
    setTimeout(() => {
      if (t.isConnected) t.src = t.src.replace(/&_r=\d+$/, '') + '&_r=' + n;
    }, 500 * n);
  })
);
const map = L.map('map', {
  center: [46.6, 2.5],
  zoom: 6,
  minZoom: 4,
  maxZoom: 21,
  zoomSnap: 0.5,
  zoomDelta: 0.5,
  wheelPxPerZoomLevel: 90,
  zoomControl: false,
  layers: [fonds['Plan IGN']]
});
const barre = document.createElement('div');
barre.id = 'barre';
barre.innerHTML =
  '<div id="barre-btns"></div><div class="pop" id="pop-legende"></div><div class="pop" id="pop-liste"></div><div class="pop" id="pop-commune"></div>';
document.body.appendChild(barre);
const POPS_BARRE = ['legende', 'liste', 'commune']; // boutons de la barre qui ouvrent un petit menu
const barreOn = id => cfg.barre.boutons.some(x => x.id === id && x.on);
function dessinerBarre() {
  const b = cfg.barre,
    cl = BARRE_POS[b.pos] || 'hc';
  barre.className = `pos-${cl} ${cl[0] === 'b' ? 'bas' : 'haut'} ${cl[1] === 'd' ? 'dr' : cl[1] === 'c' ? 'ce' : 'ga'}${b.sens === 'v' ? ' vert' : ''}`;
  const st = barre.style,
    rayon = { carre: '0', arrondi: '10px', rond: '50%' }[b.forme];
  st.setProperty('--bb-t', b.taille + 'px');
  st.setProperty('--bb-fond', b.fond);
  st.setProperty('--bb-bc', b.bordc);
  st.setProperty('--bb-bw', b.borde + 'px');
  st.setProperty('--bb-r', rayon);
  const pop = barre.querySelector('#pop-legende'),
    leg = document.getElementById('legende');
  barre.querySelector('#barre-btns').innerHTML = b.boutons
    .filter(x => x.on)
    .map(
      x =>
        `<button type="button" class="bb" data-b="${x.id}" data-aide="${esc(x.ti)}" aria-label="` +
        `${esc(x.ti)}"${POPS_BARRE.includes(x.id) ? ` aria-pressed="${barre.querySelector('#pop-' + x.id).classList.contains('ouvert')}"` : ''}>` +
        `${x.txt ? esc(x.txt) : ICONES_BARRE[x.id]}</button>`
    )
    .join('');
  if (leg && pop && leg.parentNode !== pop) pop.appendChild(leg);
  if (!barreOn('legende')) pop.classList.remove('ouvert');
  const lb = document.getElementById('b-liste'),
    pl = barre.querySelector('#pop-liste'),
    lst = document.getElementById('liste'),
    lbt = document.getElementById('liste-btn'); // la liste des points peut aussi s'ouvrir depuis la barre
  if (lb && lst && lbt) {
    if (barreOn('liste')) {
      if (lst.parentNode !== pl) pl.appendChild(lst);
      lbt.style.display = 'none';
    } else {
      if (lst.parentNode !== lb) lb.appendChild(lst);
      lbt.style.display = '';
      pl.classList.remove('ouvert');
    }
  }
}
barre.addEventListener('click', e => {
  const x = e.target.closest('button[data-b]');
  if (!x) return;
  const id = x.dataset.b;
  if (id === 'zoomin') map.zoomIn();
  else if (id === 'zoomout') map.zoomOut();
  else if (id === 'iti') ouvrirIti();
  else if (id === 'prog') ouvrirProg();
  else if (POPS_BARRE.includes(id)) {
    const o = barre.querySelector('#pop-' + id).classList.toggle('ouvert');
    x.setAttribute('aria-pressed', String(o));
    if (id === 'liste') setListe(o);
    if (o)
      POPS_BARRE.filter(a => a !== id).forEach(a => {
        barre.querySelector('#pop-' + a).classList.remove('ouvert');
        const bt = barre.querySelector(`[data-b="${a}"]`);
        if (bt) bt.setAttribute('aria-pressed', 'false');
        if (a === 'liste' && barreOn('liste')) setListe(false);
      });
  }
});
let effacerCommune = null; // retire la commune choisie (utilisé par « Réinitialiser les filtres »)
const creerCommune = () => {
  const d = L.DomUtil.create('div', 'panel commune');
  d.id = 'commune-ctl';
  d.innerHTML =
    '<input type="search" id="commune" placeholder="Aller à une commune…" aria-label="Rechercher une commune" autocomplete="off"><div id="commune-res"></div>';
  L.DomEvent.disableClickPropagation(d);
  L.DomEvent.disableScrollPropagation(d);
  const res = d.querySelector('#commune-res');
  let liste = [],
    tm,
    contour = null;
  const effacer = () => {
    if (contour) {
      map.removeLayer(contour);
      contour = null;
    }
    communeZone = null;
  };
  effacerCommune = () => {
    effacer();
    res.innerHTML = '';
    d.querySelector('#commune').value = '';
  };
  d.querySelector('#commune').addEventListener('input', e => {
    clearTimeout(tm);
    const q = e.target.value.trim();
    if (q.length < 2) {
      res.innerHTML = '';
      return;
    }
    tm = setTimeout(() => {
      const url =
        'https://geo.api.gouv.fr/communes?' +
        (/^\d{5}$/.test(q) ? 'codePostal=' + q : 'nom=' + encodeURIComponent(q)) +
        '&fields=nom,codesPostaux,departement,centre,contour&boost=population&limit=6';
      fetch(url)
        .then(r => r.json())
        .then(l => {
          liste = Array.isArray(l) ? l : [];
          res.innerHTML = liste.length
            ? liste
                .map(
                  (c, i) =>
                    `<button type="button" data-i="${i}">${esc(c.nom)} <small>${esc((c.departement && c.departement.nom) || '')} ` +
                    `${esc((c.codesPostaux || [])[0] || '')}</small></button>`
                )
                .join('')
            : '<p class="vide" style="margin:6px">Aucune commune trouvée.</p>';
        })
        .catch(() => {
          res.innerHTML = '<p class="vide" style="margin:6px">Recherche indisponible.</p>';
        });
    }, 300);
  });
  res.addEventListener('click', e => {
    if (e.target.closest('[data-x]')) {
      effacer();
      appliquerFiltres();
      res.innerHTML = '';
      d.querySelector('#commune').value = '';
      return;
    }
    const b = e.target.closest('button[data-i]');
    if (!b) return;
    const c = liste[+b.dataset.i];
    if (!c) return;
    effacer();
    if (c.contour) {
      communeZone = c.contour;
      const trace = L.geoJSON(c.contour, {
        style: { color: '#000091', weight: 2, dashArray: '6 4', fillOpacity: 0.06 },
        interactive: false
      });
      if (opt('commune_contour', true) !== false) {
        contour = trace.addTo(map);
      }
      map.fitBounds(trace.getBounds(), { padding: [30, 30] });
    } else if (c.centre) map.setView([c.centre.coordinates[1], c.centre.coordinates[0]], 13);
    appliquerFiltres();
    res.innerHTML = '<button type="button" data-x="1">✕ Effacer la commune choisie</button>';
  });
  return d;
};
let posCommune = '';
function placerCommune() {
  // la recherche de commune est dans la barre de boutons si le bouton existe, sinon avec les filtres (dans le panneau où elle est placée)
  const ou = barreOn('commune') ? 'barre' : 'zone';
  if (ou === posCommune) return;
  posCommune = ou;
  const zone = document.getElementById('commune-zone'),
    pop = barre.querySelector('#pop-commune'),
    h = ou === 'barre' ? pop : zone;
  if (zone) zone.innerHTML = '';
  if (pop) pop.innerHTML = '';
  if (h) {
    const el = creerCommune();
    el.classList.add('dans-panneau');
    h.appendChild(el);
  }
}
L.control.layers(fonds, null, { position: 'topright' }).addTo(map);
L.control.scale({ metric: true, imperial: false }).addTo(map);
const MODE_CLASSIQUE = 'Regroupement classique (selon le zoom)',
  MODE_PROCHES = 'Seulement les points très proches',
  MODE_AUCUN = 'Aucun regroupement';
let sigCluster = '';
function nouveauCluster(mode, dist) {
  if (mode === MODE_AUCUN) return L.layerGroup();
  const classique = mode === MODE_CLASSIQUE;
  // en mode « très proches », le rayon (en pixels) correspond à une distance réelle fixe en mètres, quel que soit le zoom
  const rayon = classique
    ? () => 45
    : z => Math.max(0.05, dist / ((156543.03392 * Math.cos((map.getCenter().lat * Math.PI) / 180)) / Math.pow(2, z)));
  const g = L.markerClusterGroup({
    showCoverageOnHover: false,
    maxClusterRadius: rayon,
    zoomToBoundsOnClick: classique,
    spiderfyOnMaxZoom: classique
  });
  if (!classique) g.on('clusterclick', a => a.layer.spiderfy());
  return g;
}
let cluster = nouveauCluster(MODE_PROCHES, 20);
map.addLayer(cluster);
function majCluster() {
  const mode = opt('regroupement', MODE_PROCHES),
    dist = +opt('distance_m', 20) || 20,
    sig = mode + '|' + dist;
  if (sig === sigCluster) return;
  sigCluster = sig;
  map.removeLayer(cluster);
  cluster = nouveauCluster(mode, dist);
  map.addLayer(cluster);
}
function montrer(m, cb) {
  if (cluster.zoomToShowLayer) cluster.zoomToShowLayer(m, cb);
  else {
    map.setView(m.getLatLng(), Math.max(map.getZoom(), 16));
    cb();
  }
}

const haut = L.control({ position: 'topleft' });
haut.onAdd = () => {
  const d = L.DomUtil.create('div', '');
  d.id = 'support'; // les panneaux sont construits par dessinerEncarts() ; en attendant, tous les éléments sont rangés dans la réserve cachée
  d.innerHTML =
    `<div id="reserve" hidden><div id="commune-zone"></div><div id="b-q" class="b-q">` +
    `<input type="search" id="q" placeholder="Rechercher un nom…" aria-label="Rechercher un point">` +
    `<div id="q-aide" class="q-aide" hidden></div>` +
    `<div id="q-sug" class="sug" role="listbox" style="display:none"></div>` +
    `</div><div id="filtres"></div><div class="count" id="count"></div>
    <div id="b-liste">` +
    `<button class="link" id="liste-btn" type="button" aria-expanded="false">Afficher la liste des points</button>` +
    `<div id="liste" style="display:none"></div></div>
    <button class="link" id="prog-btn" type="button">📊 Suivi</button>` +
    `<button class="link" id="iti-btn" type="button">🧭 Préparer un itinéraire</button>
    <div class="legend" id="legende">` +
    `</div></div><div id="cfg-secours" class="panel"></div>`;
  L.DomEvent.disableClickPropagation(d);
  L.DomEvent.disableScrollPropagation(d);
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(ajusterAideRech).observe(d.querySelector('#q')); // largeur connue quand le panneau s'ouvre
  d.querySelector('#q').addEventListener('input', e => {
    recherche = sansAccent(e.target.value.trim());
    sugIdx = -1;
    appliquerFiltres();
    majSug();
  });
  d.querySelector('#q').addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!sugList.length) return;
      e.preventDefault();
      sugIdx = borne(sugIdx + (e.key === 'ArrowDown' ? 1 : -1), 0, sugList.length - 1);
      majSug();
    } else if (e.key === 'Enter') {
      if (sugIdx >= 0 && sugList[sugIdx] !== undefined) {
        e.preventDefault();
        choisirSug(sugList[sugIdx]);
      } else cacherSug();
    } else if (e.key === 'Escape') cacherSug();
  });
  d.querySelector('#q-sug').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.classList.contains('sug-tous')) {
      cacherSug();
      recentrer();
    } else if (b.dataset.id) {
      choisirSug(Number(b.dataset.id));
    }
  });
  d.querySelector('#count').addEventListener('click', e => {
    if (e.target.id === 'prog-x') {
      progLiberer();
      if (progOuvert) progDessiner();
    }
  });
  d.querySelector('#iti-btn').addEventListener('click', () => ouvrirIti());
  d.querySelector('#prog-btn').addEventListener('click', () => ouvrirProg());
  d.querySelector('#filtres').addEventListener('change', e => {
    const c = e.target.dataset.c;
    if (!c) return;
    const t = e.target.dataset.t;
    progLacher();
    if (t === 'unique') filtreSel[c] = e.target.value ? [e.target.value] : [];
    else if (t === 'oui') filtreSel[c] = e.target.checked ? ['__oui__'] : [];
    else if (t === 'curseur') {
      const v = +e.target.value;
      filtreSel[c] = v === 1 ? ['__oui__'] : v === 2 ? ['__non__'] : [];
      e.target.parentNode.querySelectorAll('.cur-l span').forEach((x, i) => x.classList.toggle('on', i === v));
    } else {
      const det = e.target.closest('details');
      filtreSel[c] = [...det.querySelectorAll('input:checked')].map(x => x.value);
      const df = filtresDefs.find(f => f.c === c);
      det.querySelector('summary').textContent = titreMulti(df || { c }, filtreSel[c]);
    }
    appliquerFiltres();
  });
  d.querySelector('#filtres').addEventListener('click', e => {
    // filtre « oui » affiché comme bouton : un clic active ou désactive
    if (e.target.closest('#flt-raz')) {
      progLacher();
      Object.keys(filtreSel).forEach(c => delete filtreSel[c]);
      defAppliques.clear();
      filtresParDefaut();
      const q = document.getElementById('q'); // la recherche par nom et la commune choisie sont aussi effacées
      if (q) q.value = '';
      recherche = '';
      cacherSug();
      if (effacerCommune) effacerCommune();
      document.getElementById('filtres').innerHTML = filtresBloc();
      appliquerFiltres();
      return;
    }
    const eff = e.target.closest('.flt-eff'); // « Tout effacer » d'une liste déroulante
    if (eff) {
      progLacher(); // « Tout sélectionner » coche les valeurs affichées (selon la recherche) ; « Tout effacer » décoche tout
      const det = eff.closest('details'),
        c = eff.dataset.c,
        tout = !!eff.dataset.tout;
      det.querySelectorAll('input[type=checkbox]').forEach(x => {
        if (!tout) x.checked = false;
        else if (!x.parentNode.hidden) x.checked = true;
      });
      filtreSel[c] = [...det.querySelectorAll('input:checked')].map(x => x.value);
      det.querySelector('summary').textContent = titreMulti(filtresDefs.find(f => f.c === c) || { c }, filtreSel[c]);
      appliquerFiltres();
      return;
    }
    const b = e.target.closest('button.flt-btn');
    if (!b) return;
    progLacher();
    const c = b.dataset.c,
      on = !(filtreSel[c] && filtreSel[c].length);
    filtreSel[c] = on ? ['__oui__'] : [];
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
    b.textContent = (on ? '✓ ' : '') + b.dataset.nom;
    appliquerFiltres();
  });
  d.querySelector('#filtres').addEventListener(
    'toggle',
    e => {
      const t = e.target;
      if (!t.matches) return;
      if (t.dataset && t.dataset.c) etatFiltres.set(t.dataset.c, t.open);
    },
    true
  );
  const fermerMenus = hors =>
    document.querySelectorAll('#filtres details.flt-d.menu[open]').forEach(m => {
      if (!hors || !m.contains(hors)) m.open = false;
    });
  document.addEventListener('click', e => {
    // un clic ailleurs referme les listes déroulantes ; un panneau ouvert ne se referme que par son bouton ou la touche Échap
    fermerMenus(e.target);
  });
  // Échap ferme d'abord la fiche ; le panneau ouvert reste jusqu'à l'Échap suivant
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      fermerMenus(null);
      if (ficheId === null) ouvrirEnc(null);
    }
  });
  d.querySelector('#filtres').addEventListener('input', e => {
    // recherche dans une liste déroulante : on masque les valeurs qui ne correspondent pas
    if (e.target.classList.contains('flt-rech')) {
      const q = sansAccent(e.target.value.trim());
      e.target.parentNode.querySelectorAll('label').forEach(l => {
        l.hidden = !sansAccent(l.textContent).includes(q);
      });
      return;
    }
    if (e.target.dataset.t === 'curseur') e.target.dispatchEvent(new Event('change', { bubbles: true }));
  });
  d.querySelector('#liste-btn').addEventListener('click', () => {
    listeOuverte = !listeOuverte;
    setListe(listeOuverte);
  });
  d.querySelector('#liste').addEventListener('click', e => {
    const f = e.target.closest('[data-tri="d"]');
    if (f) {
      const t = triEnCours();
      triU = { c: t.c, d: t.d === 'desc' ? 'asc' : 'desc' };
      majListe();
      return;
    }
    const b = e.target.closest('button[data-id]');
    if (b) allerA(Number(b.dataset.id));
  });
  d.querySelector('#liste').addEventListener('change', e => {
    if (e.target.dataset && e.target.dataset.tri === 'c') {
      triU = { c: e.target.value, d: cfg.triDir };
      majListe();
    }
  });
  d.querySelector('#legende').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const on = b.getAttribute('aria-pressed') === 'true';
    b.setAttribute('aria-pressed', String(!on));
    on ? masques.add(b.dataset.k) : masques.delete(b.dataset.k);
    appliquerFiltres();
  });
  return d;
};
haut.addTo(map);

function choisirSug(id) {
  // remplit la barre de recherche avec le nom choisi, puis va sur l'établissement
  const m = marqueurs.get(id),
    q = document.getElementById('q');
  if (m && q) {
    q.value = m._cifi.nom || '';
    recherche = sansAccent(String(q.value).trim());
    appliquerFiltres();
  }
  cacherSug();
  allerA(id);
}
function allerA(id) {
  const m = marqueurs.get(id);
  if (!m) return;
  if (!cluster.hasLayer(m)) {
    map.setView(m.getLatLng(), Math.max(map.getZoom(), 16));
    return;
  }
  choisirPoint(id);
  grist.setSelectedRows([id]);
  if (ficheId !== null && !lieeOuverte && ficheId !== id) ouvrirFiche(id, false); // comme un clic sur la carte : la fiche ouverte suit le point choisi
  montrer(m, () => {
    map.panTo(m.getLatLng());
    m.openPopup();
  });
}
function recentrer() {
  const p = [...marqueurs.values()].filter(m => cluster.hasLayer(m)).map(m => m.getLatLng());
  if (p.length) map.fitBounds(p, { padding: [40, 40], maxZoom: 17 });
}
function symboleLegende(c) {
  // pastille de la légende + halo animé de la règle
  const e = ETQ_LEG,
    sym = etiquetteHtml(
      { forme: c.forme, couleur: c.couleur, contenu: c.emoji, bordc: c.bordc, borde: c.borde },
      e,
      null
    );
  if (!sym || (!c.pulse && !c.coin)) return sym;
  const p = c.pulse,
    k = c.coin; // seule la pastille dans le coin est reprise ; la bulle de texte n'apparaît pas dans la légende
  const pu = p
    ? `<span class="pulse" style="--bc:${p.couleur};left:2px;width:${e.taille}px;height:` +
      `${e.taille}px;animation-duration:${{ lent: 2.6, normal: 1.6, rapide: 0.9 }[p.rythme] || 1.6}s"></span>`
    : '';
  const co = k
    ? `<span class="bul coin leg-coin" style="${k.nf ? `background:none;border:0;box-shadow:none;color:${k.couleur}` : `background:${k.couleur};color:${sombre(k.couleur) ? '#161616' : '#fff'};border-radius:` + `${{ carre: '0', arrondi: '6px', rond: '999px' }[k.f] || '0'}`}">` +
      `${k.src === 'col' ? '…' : esc(k.e || '')}</span>`
    : '';
  return `<span class="leg-sym">${pu}${sym}${co}</span>`;
}
function majLegende() {
  // la légende vit dans la fenêtre du bouton de la barre ; son titre est le nom de ce bouton
  const z = document.getElementById('legende');
  if (!z) return;
  const bt = cfg.barre.boutons.find(x => x.id === 'legende');
  z.innerHTML = legCats.length
    ? `<strong>${esc((bt && bt.ti) || 'Légende')}</strong>` +
      legCats
        .map(
          c =>
            `<button type="button" data-k="${esc(c.k)}" aria-pressed="${!masques.has(c.k)}">${symboleLegende(c)}${esc(c.label)}</button>`
        )
        .join('')
    : '';
}
function setListe(ouvert) {
  const b = document.getElementById('liste-btn'),
    l = document.getElementById('liste');
  if (!b || !l) return;
  listeOuverte = ouvert;
  b.setAttribute('aria-expanded', String(ouvert));
  {
    const ic = ouvert ? opt('ico_liste2', '') : opt('ico_liste', '');
    b.textContent =
      (ic ? ic + ' ' : '') +
      (ouvert ? opt('lib_liste2', 'Masquer la liste des points') : opt('lib_liste', LIB.liste[1]));
  }
  l.style.display = ouvert ? 'block' : 'none';
  majListe();
}
function rechIndex(vals, nom) {
  const o = { __nom: sansAccent(nom ?? '') };
  cfg.recherche.cols.forEach(x => {
    if (x.c) o['c:' + x.c] = sansAccent(fmt(x.c, vals[x.c]) ?? '');
  });
  return o;
}
function correspondRech(d) {
  // plusieurs mots : tous doivent être trouvés dans le nom ou dans les champs de recherche
  if (!recherche) return true;
  const rk = d.rk || {},
    hay =
      (rk.__nom || '') +
      ' ' +
      cfg.recherche.cols
        .filter(x => x.c)
        .map(x => rk['c:' + x.c] || '')
        .join(' ');
  return recherche
    .split(/\s+/)
    .filter(Boolean)
    .every(t => hay.includes(t));
}
function majPlaceholderRech() {
  const q = document.getElementById('q'),
    cols = cfg.recherche.cols.filter(x => x.c);
  if (!q) return;
  q.dataset.ph = opt(
    'lib_q',
    cols.length ? 'Rechercher : ' + ['nom'].concat(cols.map(x => x.nom || libel(x.c))).join(', ') + '…' : LIB.q[1]
  );
  q.placeholder = q.dataset.ph;
  ajusterAideRech();
}
// Un texte d'aide trop long pour la barre de recherche serait coupé : il est alors affiché en entier sous la barre
let mesureTxt = null;
function ajusterAideRech() {
  const q = document.getElementById('q'),
    a = document.getElementById('q-aide');
  if (!q || !a || !q.clientWidth) return; // panneau fermé : on attend qu'il s'ouvre
  const t = q.dataset.ph || '',
    cs = window.getComputedStyle(q);
  mesureTxt = mesureTxt || document.createElement('canvas').getContext('2d');
  mesureTxt.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  const place = q.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 22; // 22 : croix d'effacement
  const long = mesureTxt.measureText(t).width > place;
  q.placeholder = long ? 'Rechercher…' : t;
  q.title = t;
  a.textContent = t;
  a.hidden = !long;
}
function appliquerAides() {
  // style de la bulle d'aide au survol
  const r = document.documentElement;
  if (r && r.style) {
    r.style.setProperty('--aide-fond', hex(opt('aide_fond', '')) || '#161616');
    r.style.setProperty('--aide-coul', hex(opt('aide_coul', '')) || '#ffffff');
    r.style.setProperty('--aide-fs', (+opt('aide_taille', 12) || 12) + 'px');
  }
}
function appliquerStyles() {
  // couleur, fond (en pastille), taille, gras, italique de chaque texte du panneau
  const sig = JSON.stringify(cfg.styles);
  if (sig === sigStyles) return;
  sigStyles = sig;
  let el = document.getElementById('styles-dyn');
  if (!el) {
    el = document.createElement('style');
    el.id = 'styles-dyn';
    (document.head || document.body).appendChild(el);
  }
  el.textContent = Object.entries(STYLES_TXT)
    .map(([k, [, sel]]) => {
      const x = cfg.styles[k],
        d = [];
      if (x.coul) d.push(`color:${x.coul}`);
      if (x.fond) {
        d.push(`background:${x.fond}`, 'padding:2px 8px', 'border-radius:0');
      }
      if (x.taille) d.push(`font-size:${x.taille}px`);
      if (x.gras) d.push('font-weight:700');
      if (x.ital) d.push('font-style:italic');
      return d.length ? `${sel} { ${d.map(v => v + ' !important').join('; ')} }` : '';
    })
    .join('\n');
}
const avecIco = (k, txt) => {
  const i = opt('ico_' + k, ICO_DEF[k] || '');
  return (i ? i + ' ' : '') + txt;
};
let sigEnc = '',
  encartsVus = [],
  hotesEnc = {},
  zonesEnc = {},
  encOuverts = new Set(),
  encOuvert,
  voletAction = null,
  nbVis = 0,
  // VoletAction : 'iti' ou 'prog' quand ce volet est ouvert ; encOuvert : le bloc dont le panneau est ouvert (un seul à la fois)
  nbTot = 0;
const zoneEnc = c =>
  zonesEnc[c] ||
  ((zonesEnc[c] = Object.assign(document.createElement('div'), { className: 'zone-enc zp-' + c })),
  document.body.appendChild(zonesEnc[c]),
  zonesEnc[c]);
function majEnc() {
  // reflète sur la page les blocs ouverts
  cfg.encarts.forEach(en => {
    const o = encOuverts.has(en.id),
      p = document.getElementById('enc-p-' + en.id),
      b = document.getElementById('enc-b-' + en.id);
    if (!p) return;
    p.classList.toggle('ouvert', o);
    b.setAttribute('aria-expanded', String(o));
    b.textContent = (o ? '▾ ' : '▸ ') + titreEnc(en);
    if (en.elts.includes('liste')) setListe(o); // la liste des points s'affiche avec son panneau
  });
}
const barreOnListe = () => typeof barreOn === 'function' && barreOn('liste');
const blocListeAvecFiltres = sauf =>
  cfg.listeAvecFiltres && !barreOnListe()
    ? cfg.encarts.find(
        x => x.id !== sauf && x.pliable && x.titre && x.elts.includes('liste') && !x.elts.includes('filtres')
      )
    : null; // panneau de la liste qui s'ouvre avec celui des filtres
const aFiltres = () => cfg.encarts.some(x => x.elts.includes('filtres') && encOuverts.has(x.id));
function listeBarre(ouv) {
  // la liste est dans la barre de boutons : son menu s'ouvre et se ferme avec les filtres
  if (!cfg.listeAvecFiltres || !barreOnListe()) return;
  const pl = barre.querySelector('#pop-liste'),
    bt = barre.querySelector('[data-b="liste"]');
  pl.classList.toggle('ouvert', ouv);
  if (bt) bt.setAttribute('aria-pressed', String(ouv));
  setListe(ouv);
  if (ouv)
    ['legende', 'commune'].forEach(a => {
      barre.querySelector('#pop-' + a).classList.remove('ouvert');
      const bt = barre.querySelector(`[data-b="${a}"]`);
      if (bt) bt.setAttribute('aria-pressed', 'false');
    });
}
function ouvrirEnc(id) {
  // ouvre un panneau (null : tout fermer). Les autres se referment ; la liste des points s'ouvre avec les filtres si elle est réglée ainsi
  const avant = aFiltres(),
    c = cfg.encarts.find(x => x.id === id),
    avecListe = !!(c && cfg.listeAvecFiltres && c.elts.includes('liste') && !c.elts.includes('filtres'));
  // Ouvrir la liste laisse les filtres ouverts
  const garde = k => {
    const e = cfg.encarts.find(x => x.id === k);
    return !!(avecListe && e && e.elts.includes('filtres') && (e.ouv === 'bas' || e.ouv !== c.ouv));
  };
  encOuverts = new Set([...encOuverts].filter(garde));
  if (c) encOuverts.add(id);
  encOuvert = c ? id : null;
  const lie = c && c.elts.includes('filtres') && blocListeAvecFiltres(id);
  if (lie) encOuverts.add(lie.id);
  if (aFiltres() !== avant) listeBarre(!avant);
  majEnc();
}
function fermerEnc(id) {
  const avant = aFiltres();
  encOuverts.delete(id);
  const c = cfg.encarts.find(x => x.id === id),
    lie = c && c.elts.includes('filtres') && blocListeAvecFiltres(id);
  if (lie) encOuverts.delete(lie.id); // la liste ouverte avec les filtres se ferme avec eux
  encOuvert = [...encOuverts].pop() || null;
  if (avant && !aFiltres()) listeBarre(false);
  majEnc();
}
const titreEnc = en =>
  en.titre
    .replace(/\{\(n\)\}/g, '(' + nbVis + ')')
    .replace(/\{n\}/g, nbVis)
    .replace(/\{total\}/g, nbTot); // {n} : points affichés, {total} : tous les points
function majTitres() {
  // met à jour les titres qui contiennent {n} ou {total}
  cfg.encarts.forEach(en => {
    const b = document.getElementById('enc-b-' + en.id),
      h = document.getElementById('enc-h-' + en.id);
    if (b) b.textContent = (encOuverts.has(en.id) ? '▾ ' : '▸ ') + titreEnc(en);
    if (h) h.textContent = titreEnc(en);
  });
  majFleches();
}
// 2e clic : referme le volet
function lancerAction(k) {
  if (voletAction === k) {
    if (k === 'iti') fermerIti();
    else fermerProg();
    return;
  }
  const e = document.getElementById(ELEM_ID[k]);
  if (e) e.click();
}
// Flèche des boutons d'action : ▾ quand leur volet est ouvert
function majFleches() {
  cfg.encarts.forEach(en => {
    const t = document.getElementById('enc-a-' + en.id);
    if (t) t.textContent = (voletAction === en.elts[0] ? '▾ ' : '▸ ') + titreEnc(en);
  });
}
const iconeEnc = en => (/^[\p{L}\p{N}(\[{]/u.test(en.titre) ? '▸ ' : ''); // la flèche par défaut, sauf si le titre commence déjà par une icône
function dessinerEncarts() {
  // range les éléments dans leurs encarts (reconstruit seulement si la configuration des blocs a changé)
  const reserve = document.getElementById('reserve'),
    sig = JSON.stringify([cfg.encarts, cfg.disposition]);
  if (!reserve || sig === sigEnc) return;
  sigEnc = sig;
  encartsVus = [];
  hotesEnc = {};
  // Couleur et épaisseur de la bordure des panneaux : posées une seule fois, elles atteignent le cadre des panneaux ouverts (au moins un trait fin)
  {
    const rt = document.documentElement;
    if (rt && rt.style && rt.style.setProperty) {
      rt.style.setProperty('--bp', cfg.disposition.bordc || '#9a9a9a');
      rt.style.setProperty('--bw', (cfg.disposition.borde || 1) + 'px');
    }
  }
  Object.values(ELEM_ID).forEach(id => {
    const e = document.getElementById(id);
    if (e) reserve.appendChild(e);
  });
  Object.values(zonesEnc).forEach(z => {
    z.innerHTML = '';
  });
  const dp = cfg.disposition,
    zone = zoneEnc(dp.pos);
  const grille = dp.unif && dp.sens === 'h'; // côte à côte : « même taille » en grille ; les uns sous les autres : largeur et hauteur des boutons
  zone.className = 'zone-enc zp-' + dp.pos + ' ' + dp.sens + (grille ? ' unif' + (dp.uw ? ' unif-w' : '') : '');
  zone.style.cssText =
    dp.sens === 'v'
      ? [dp.uw && `width:${dp.uw}px`, dp.uh && `--uh:${dp.uh}px`].filter(Boolean).join(';')
      : dp.unif
        ? [
            dp.uw && (dp.sens === 'h' ? `grid-auto-columns:${dp.uw}px` : `grid-template-columns:${dp.uw}px`),
            dp.uh && `grid-auto-rows:${dp.uh}px`
          ]
            .filter(Boolean)
            .join(';')
        : ''; // tous les blocs se suivent dans une même zone
  cfg.encarts.forEach(en => {
    // Un bloc avec titre « pliable » est un bouton ; ses éléments s'ouvrent dans un panneau à part (sous le bouton, ou sur le bord de l'écran). Sinon c'est un bloc toujours visible.
    const sec = document.createElement('section'),
      corps = document.createElement('div'),
      bc = cfg.disposition.bordc || 'var(--line)',
      bouton = en.pliable && en.titre;
    sec.className = 'panel encart' + (bouton ? ' enc-bouton' : '');
    sec.id = 'enc-' + en.id;
    corps.className = 'enc-c';
    const st = [
      `background:${en.fond ? en.fondc || 'var(--paper)' : 'transparent'}`,
      `box-shadow:${en.ombre ? '0 2px 8px #0002' : 'none'}`
    ];
    const B = cfg.disposition;
    [
      ['bh', 'top'],
      ['bd', 'right'],
      ['bb', 'bottom'],
      ['bg', 'left']
    ].forEach(([k, c]) => st.push(`border-${c}:${B[k] && B.borde ? B.borde + 'px solid ' + bc : '0'}`));
    if (!bouton) st.push(en.larg ? `width:${en.larg}px` : '', en.haut ? `height:${en.haut}px;overflow:auto` : '');
    sec.style.cssText = st.filter(Boolean).join(';');
    if (en.titre) {
      const t = document.createElement(bouton ? 'button' : 'div');
      t.className = 'enc-t';
      t.style.cssText =
        `font-weight:${cfg.disposition.tGras ? 700 : 400};font-style:${cfg.disposition.tItal ? 'italic' : 'normal'}` +
        (cfg.disposition.tTaille ? ';font-size:' + cfg.disposition.tTaille + 'px' : '') +
        (cfg.disposition.tCoul ? ';color:' + cfg.disposition.tCoul : '');
      if (estAction(en)) {
        // un seul bouton d'action dans le panneau : le bouton du panneau le déclenche directement
        t.type = 'button';
        t.id = 'enc-a-' + en.id;
        t.textContent = iconeEnc(en) + titreEnc(en);
        t.addEventListener('click', () => {
          ouvrirEnc(null);
          lancerAction(en.elts[0]);
        });
      } else if (bouton) {
        t.id = 'enc-b-' + en.id;
        t.type = 'button';
        t.textContent = iconeEnc(en) + titreEnc(en);
        t.setAttribute('aria-expanded', 'false');
        t.addEventListener('click', () => {
          if (encOuverts.has(en.id)) fermerEnc(en.id);
          else ouvrirEnc(en.id);
        });
      } else {
        t.id = 'enc-h-' + en.id;
        t.textContent = titreEnc(en);
      }
      sec.appendChild(t);
    }
    const direct = estAction(en);
    if (!direct)
      en.elts.forEach((k, i) => {
        const e = document.getElementById(ELEM_ID[k]);
        if (e) {
          e.style.order = i;
          corps.appendChild(e);
          hotesEnc[k] = corps;
        }
      });
    if (direct) {
      /* rien à ouvrir */
    } else if (bouton) {
      const p = document.createElement('div'),
        bord = en.ouv !== 'bas';
      p.id = 'enc-p-' + en.id;
      p.className =
        'enc-p ouv-' +
        en.ouv +
        (dp.pos[0] === 'b' ? ' vers-haut' : '') +
        (dp.sens === 'v' ? ' cote' : '') +
        (['hd', 'bd'].includes(dp.pos) ? ' ar' : '');
      p.style.cssText =
        `background:${en.fondc || 'var(--paper)'};width:${bord ? `min(${en.larg || 360}px,100%)` : (en.larg || 320) + 'px'}` +
        (en.haut ? `;height:${en.haut}px${bord ? ';bottom:auto' : ''}` : '');
      // Ces boutons ouvrent leur propre volet
      p.addEventListener('click', e => {
        if (e.target.closest && e.target.closest('#prog-btn, #iti-btn')) ouvrirEnc(null);
      });
      if (bord) {
        const h = document.createElement('div'),
          ht = document.createElement('span'),
          x = document.createElement('button');
        h.className = 'enc-ph';
        ht.id = 'enc-h-' + en.id;
        ht.textContent = titreEnc(en);
        x.className = 'enc-x';
        x.type = 'button';
        x.textContent = '✕';
        x.setAttribute('aria-label', 'Fermer');
        x.addEventListener('click', () => fermerEnc(en.id));
        h.appendChild(ht);
        h.appendChild(x);
        p.appendChild(h);
      }
      p.appendChild(corps);
      (bord ? zoneEnc(en.ouv === 'droite' ? 'vd' : 'vg') : sec).appendChild(p);
    } else sec.appendChild(corps);
    zone.appendChild(sec);
    encartsVus.push({ sec, ks: en.elts });
  });
  if (encOuvert === undefined) {
    // au premier dessin (ou si « ouvert au démarrage » change) : ouvre les blocs demandés
    encOuvert = null;
    encOuverts = new Set();
    cfg.encarts
      .filter(e => e.ouvD && e.pliable && e.titre)
      .forEach(e => {
        if (estAction(e))
          setTimeout(() => {
            if (voletAction !== e.elts[0]) lancerAction(e.elts[0]);
          }, 0);
        else ouvrirEnc(e.id);
      });
  }
  encOuverts = new Set([...encOuverts].filter(k => cfg.encarts.some(e => e.id === k)));
  majEnc();
  majFleches();
}
function appliquerAffichage() {
  // éléments affichés ou masqués, selon la configuration
  const show = (id, on) => {
    const e = document.getElementById(id);
    if (e) e.style.display = on ? '' : 'none';
  };
  const qq = document.getElementById('q');
  if (qq) qq.placeholder = opt('lib_q', LIB.q[1]);
  const ib = document.getElementById('iti-btn');
  if (ib) ib.textContent = avecIco('iti', opt('lib_iti', LIB.iti[1]));
  appliquerStyles();
  appliquerAides();
  planifierMessages();
  majPlaceholderRech();
  dessinerEncarts();
  {
    const dispo = {
      liste: !barreOn('liste'),
      prog: !barreOn('prog') && cfg.prog.inds.length > 0,
      iti: !barreOn('iti')
    };
    Object.keys(dispo).forEach(k => show(ELEM_ID[k], dispo[k]));
  }
  {
    const pb = document.getElementById('prog-btn');
    if (pb) pb.textContent = avecIco('prog', opt('lib_prog', LIB.prog[1]));
  }
  placerCommune();
  {
    const ci = document.getElementById('commune');
    if (ci) ci.placeholder = opt('lib_commune', 'Aller à une commune…');
  }
  dessinerBarre();
  // Un bloc sans rien à montrer disparaît
  encartsVus.forEach(({ sec, ks }) => {
    sec.style.display = ks.some(k => {
      const e = document.getElementById(ELEM_ID[k]);
      return e && e.style.display !== 'none' && (k !== 'commune' || e.children.length);
    })
      ? ''
      : 'none';
  });
  const racine = document.documentElement;
  if (racine && racine.style) {
    [
      ['--larg-popup', 'larg_popup', 300],
      ['--haut-popup', 'haut_popup', 260],
      ['--larg-fiche', 'larg_fiche', 400],
      ['--fs-legende', 'taille_legende', 13],
      ['--larg-pop-leg', 'larg_pop_leg', 260],
      ['--haut-pop-leg', 'haut_pop_leg', 360]
    ].forEach(([v, o, d]) => racine.style.setProperty(v, (+opt(o, d) || d) + 'px'));
    racine.style.setProperty('--larg-noms', (+opt('larg_noms', 38) || 38) + '%');
    racine.style.setProperty('--liste-max', +opt('liste_max', 0) > 0 ? +opt('liste_max', 0) + 'px' : '45vh');
    racine.style.setProperty('--larg-gauche', (+opt('largeur_gauche', 240) || 240) + 'px');
    racine.style.setProperty(
      '--police',
      POLICES[opt('police', 'Système (par défaut)')] || POLICES['Système (par défaut)']
    );
    racine.style.setProperty('--fs-popup', (+opt('taille_popup', 13) || 13) + 'px');
    racine.style.setProperty('--fs-fiche', (+opt('taille_fiche', 14) || 14) + 'px');
  }
  show('liste-btn', !barreOn('liste'));
  const sig = JSON.stringify([opt('ouv_liste', false)]);
  if (sig !== sigAff) {
    sigAff = sig;
    listeOuverte = opt('ouv_liste', false) === true;
  }
  setListe(listeOuverte);
  majLegende();
}
function devant(d) {
  return etiquetteHtml(d.style, cfg.etiquettes.liste, d.vals);
}
let progSauve = null; // filtres de la carte tels qu'ils étaient avant un clic sur « Voir la réalisation » (rétablis quand on retire la limite)
function progLimiter(c, v) {
  // limite la carte à une barre et désactive les filtres du bloc Filtres (y compris ceux cochés par défaut)
  if (!progFocus) progSauve = { sel: JSON.parse(JSON.stringify(filtreSel)), def: [...defAppliques] };
  Object.keys(filtreSel).forEach(k => delete filtreSel[k]);
  progFocus = { c, v };
  const f = document.getElementById('filtres');
  if (f) f.innerHTML = filtresBloc();
  appliquerFiltres();
  recentrer();
}
// La personne modifie un filtre : la limite s'arrête, ses filtres sont conservés
const progLacher = () => {
  progFocus = null;
  progSauve = null;
};
function progLiberer() {
  // retire la limite et rétablit les filtres d'avant le clic
  if (!progFocus) return;
  progFocus = null;
  if (progSauve) {
    Object.keys(filtreSel).forEach(k => delete filtreSel[k]);
    Object.assign(filtreSel, progSauve.sel);
    defAppliques.clear();
    progSauve.def.forEach(c => defAppliques.add(c));
    progSauve = null;
  }
  const f = document.getElementById('filtres');
  if (f) f.innerHTML = filtresBloc();
  appliquerFiltres();
}
let triU = null; // tri choisi par la personne dans la liste : { c, d } (sinon tri de départ du configurateur)
const colNom = () => (lastMap && lastMap.nom) || '',
  libNom = () => (colNom() ? libel(colNom()) : 'Nom du point'); // colonne choisie comme « Nom des points »
const triListe = () => cfg.tri.filter(c => c === '@nom' || (c !== colNom() && allCols.includes(c))),
  triActif = () => cfg.triOn && triListe().length > 0,
  triCol = c => (c === '@nom' ? '' : c); // la liste ordonnée du configurateur (la 1re ligne = tri au départ) ; '' = par nom
// Tri en cours : celui choisi par la personne, sinon la 1re ligne de la liste du configurateur (sinon le nom), dans le sens choisi
const triEnCours = () => triU || { c: triActif() ? triCol(triListe()[0]) : '', d: cfg.triDir };
function comparerListe(a, b, col, dir) {
  // tri de la liste des points : nom, ou colonne choisie (ordre des choix de Grist, ou ordre saisi)
  const { c, d } = col === undefined ? triEnCours() : { c: col, d: dir },
    sg = d === 'desc' ? -1 : 1,
    nom = String(a.nom).localeCompare(String(b.nom), 'fr');
  if (!c) return sg * nom;
  const num = !refDe((typesT[tid] || {})[c] || ''),
    // Une colonne Référence se trie sur le texte affiché, pas sur le numéro de ligne
    val = m => {
      const v = m.vals[c];
      return typeof v === 'number' && num ? v : (fmt(c, v) ?? '');
    };
  const vide = v => v === '' || v === null || v === undefined,
    x = val(a),
    y = val(b);
  if (vide(x) || vide(y)) return vide(x) && vide(y) ? nom : vide(x) ? 1 : -1; // valeurs vides toujours à la fin
  const ch = ((stylesT[tid] || {})[c] || {}).wo,
    choix = ch && Array.isArray(ch.choices) ? ch.choices : null;
  const ordre = (choix && choix.length ? choix.map(String) : []).map(v => v.trim().toLowerCase()).filter(Boolean),
    rang = v => {
      const k = ordre.indexOf(String(v).trim().toLowerCase());
      return k < 0 ? ordre.length : k;
    };
  const r = ordre.length
    ? rang(x) - rang(y)
    : typeof x === 'number' && typeof y === 'number'
      ? x - y
      : String(x).localeCompare(String(y), 'fr', { numeric: true });
  return sg * r || nom;
}
function barreTri() {
  // « Trier par » + flèche, en haut de la liste (colonnes proposées par le configurateur)
  if (!triActif()) return '';
  const { c, d } = triEnCours(),
    liste = [
      ...new Set(
        triListe()
          .map(triCol)
          .concat(c ? [c] : [])
      )
    ];
  return (
    `<div class="liste-tri"><label>Trier par <select data-tri="c" aria-label="Trier par">` +
    `${liste.map(k => `<option value="${esc(k)}"${k === c ? ' selected' : ''}>${esc(k ? libel(k) : libNom())}</option>`).join('')}</select>` +
    `</label><button type="button" data-tri="d" title="Inverser l’ordre" aria-label="Inverser l’ordre (actuellement ` +
    `${d === 'desc' ? 'décroissant' : 'croissant'})">${d === 'desc' ? '↓' : '↑'}</button></div>`
  );
}
function majListe() {
  if (!listeOuverte) return;
  const tous = [...marqueurs.values()].filter(m => cluster.hasLayer(m)).sort((a, b) => comparerListe(a._cifi, b._cifi)),
    l = tous.slice(0, 5000);
  document.getElementById('liste').innerHTML =
    barreTri() +
    (l.length
      ? l
          .map(
            m =>
              `<button type="button" data-id="${Number(m._cifi.id)}">${devant(m._cifi)}${esc(m._cifi.nom || 'Sans nom')}</button>`
          )
          .join('') +
        (tous.length > l.length
          ? `<p class="vide" style="margin:8px">Seuls les ${l.length} premiers points sur ` +
            `${tous.length} sont listés : affinez avec les filtres ou la recherche.</p>`
          : '')
      : '<p class="vide" style="margin:8px">Aucun point.</p>');
}
const fs = f => {
  // seule la case « oui/non » (pas le bouton, au style fixe) a son propre style, prioritaire sur la présentation générale
  const c = f.type === 'oui' && !f.bouton,
    a = c
      ? (coul(f.coul) ? `color:${coul(f.coul)} !important;` : '') +
        (coul(f.fond)
          ? `background:${coul(f.fond)} !important;padding:2px 8px;border-radius:0;width:fit-content;`
          : '') +
        (f.gras ? 'font-weight:700 !important;' : '') +
        (f.ital ? 'font-style:italic !important;' : '')
      : '';
  return (a ? ` style="${a}"` : '') + (f.aide ? ` data-aide="${esc(f.aide)}"` : '');
};
// Titre d'un filtre à choix multiples : « Nom (2) », ou « Nom : valeur, valeur » (jusqu'à 4) / « Nom : 5 sélectionnés » en liste déroulante.
function titreMulti(f, choix) {
  const nom = f.nom || libel(f.c);
  if (!choix.length) return nom;
  return f.menu
    ? `${nom} : ${choix.length <= 4 ? choix.join(', ') : choix.length + ' sélectionnés'}`
    : `${nom} (${choix.length})`;
}
function filtreHtml(f) {
  const c = f.c,
    nom = f.nom || libel(c),
    sl = new Set(filtreSel[c] || []);
  if (f.type === 'oui' && f.bouton) {
    const on = sl.size > 0;
    return (
      `<button type="button" class="flt-btn${on ? ' on' : ''}" data-c="${esc(c)}" data-nom="` +
      `${esc(nom)}" aria-pressed="${on}"${fs(f)}>${on ? '✓ ' : ''}${esc(nom)}</button>`
    );
  }
  if (f.type === 'oui')
    return `<label class="flt"${fs(f)}><input type="checkbox" data-c="${esc(c)}" data-t="oui"${sl.size ? ' checked' : ''}> ${esc(nom)}</label>`;
  if (f.type === 'curseur') {
    const pos = sl.has('__oui__') ? 1 : sl.has('__non__') ? 2 : 0;
    return (
      `<label class="flt"${fs(f)}>${esc(nom)}<span class="cur"><input type="range" min="0" max="2" step="1" value="` +
      `${pos}" data-c="${esc(c)}" data-t="curseur" aria-label="${esc(nom)} : tous, oui ou non">` +
      `<span class="cur-l">${['Tous', 'Oui', 'Non'].map((t, i) => `<span${i === pos ? ' class="on"' : ''}>${t}</span>`).join('')}</span></span></label>`
    );
  }
  const vals = valsDe(c);
  if (f.type === 'unique')
    return (
      `<label class="flt"${fs(f)}>${esc(nom)}<select data-c="${esc(c)}" data-t="unique">` +
      (f.tous !== false ? `<option value="">${esc(f.tousTxt || 'Tous')}</option>` : '') +
      `${vals.map(v => `<option${sl.has(v) ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select></label>`
    );
  const ouv = etatFiltres.has(c) ? etatFiltres.get(c) : opt('filtres_sous_ouvert', false) === true;
  return (
    `<details class="flt-d${f.menu ? ' menu' : ''}" data-c="${esc(c)}"${ouv ? ' open' : ''}>` +
    `<summary${fs(f)}>${esc(titreMulti(f, [...sl]))}</summary><div class="liste">` +
    (f.menu
      ? '<input type="search" class="flt-rech" placeholder="Rechercher…" aria-label="Rechercher dans la liste">' +
        (f.bt
          ? '<button type="button" class="flt-eff" data-c="' +
            esc(c) +
            '" data-tout="1">Tous</button><button type="button" class="flt-eff" data-c="' +
            esc(c) +
            '">Aucun</button>'
          : '')
      : '') +
    `${vals.map(v => `<label><input type="checkbox" data-c="${esc(c)}" value="${esc(v)}"${sl.has(v) ? ' checked' : ''}> ${esc(v)}</label>`).join('')}</div></details>`
  );
}
const valsDe = c =>
  ordreValeurs(
    c,
    [...new Set([...marqueurs.values()].map(x => x._cifi.fv[c]))].filter(
      v => v !== undefined && v !== '' && v !== '(vide)'
    )
  ).slice(0, 1000); // valeurs proposées par un filtre : celles des points présents
function ordreValeurs(c, vs) {
  // ordre des choix d'un filtre : celui des choix dans Grist, sinon date, nombre ou ordre alphabétique
  const t = (typesT[tid] || {})[c] || '',
    wo = ((stylesT[tid] || {})[c] || {}).wo || {},
    choix = /^Choice/.test(t) && Array.isArray(wo.choices) ? wo.choices.map(String) : [];
  const brut = new Map();
  marqueurs.forEach(m => {
    if (!brut.has(m._cifi.fv[c])) brut.set(m._cifi.fv[c], m._cifi.vals[c]);
  });
  const rang = v => {
    const l = (Array.isArray(v) ? v : [v]).map(e => choix.indexOf(String(e))).filter(i => i >= 0);
    return l.length ? Math.min(...l) : choix.length;
  };
  const alpha = (a, b) => String(a).localeCompare(String(b), 'fr', { numeric: true });
  return vs.sort((a, b) => {
    const x = brut.get(a),
      y = brut.get(b);
    if (choix.length) return rang(x) - rang(y) || alpha(a, b);
    if (typeof x === 'number' && typeof y === 'number' && !refDe(t)) return x - y || alpha(a, b);
    return alpha(a, b);
  });
}
const defAppliques = new Set(); // filtres « oui » cochés au départ, appliqués une seule fois (la personne peut ensuite les décocher)
// Les filtres choisis sont gardés tant que l'onglet Grist reste ouvert : en revenant sur la page du widget, la personne
// les retrouve. Ils sont propres à chaque personne (dans son navigateur, jamais dans le document Grist).
let docNom = '',
  filtresRestaures = false;
const cleFiltres = () => 'cifi-filtres:' + docNom + ':' + tid;
function sauverFiltres() {
  if (!filtresRestaures) return;
  const e = progSauve || { sel: filtreSel, def: [...defAppliques] }; // pendant « Voir sur la carte » : les filtres d'avant
  try {
    sessionStorage.setItem(cleFiltres(), JSON.stringify({ sel: e.sel, def: e.def }));
  } catch (er) {
    /* stockage indisponible : les filtres ne seront simplement pas gardés */
  }
}
function restaurerFiltres() {
  if (filtresRestaures || !tid) return;
  filtresRestaures = true;
  try {
    const e = JSON.parse(sessionStorage.getItem(cleFiltres()) || 'null');
    if (!e || !e.sel || typeof e.sel !== 'object' || !Array.isArray(e.def)) return;
    for (const [c, v] of Object.entries(e.sel))
      if (c !== '__proto__' && Array.isArray(v)) filtreSel[c] = v.filter(x => typeof x === 'string');
    e.def.forEach(c => typeof c === 'string' && defAppliques.add(c));
  } catch (er) {
    /* rien de lisible : filtres de départ */
  }
}
const filtresModifies = () =>
  !!recherche ||
  !!communeZone ||
  Object.keys(filtreSel).some(
    c => !filtresDefs.some(f => f.c === c && f.type === 'oui' && f.def) && (filtreSel[c] || []).length > 0
  ); // un filtre « oui » coché par défaut (coché ou non) ne compte jamais
function filtresParDefaut() {
  // sans « Tous », la première valeur d'une liste est sélectionnée
  filtresDefs.forEach(f => {
    if (f.type !== 'oui') return;
    if (!f.def) defAppliques.delete(f.c);
    else if (!defAppliques.has(f.c)) {
      defAppliques.add(f.c);
      filtreSel[f.c] = ['__oui__'];
    }
  });
  filtresDefs.forEach(f => {
    if (f.type === 'unique' && f.tous === false) {
      const v = valsDe(f.c);
      if (v.length && !(filtreSel[f.c] && filtreSel[f.c].length)) filtreSel[f.c] = [v[0]];
    }
  });
}
function filtresBloc() {
  // les filtres, puis le bouton de remise à zéro
  return (
    filtresDefs.map(f => filtreHtml(f)).join('') +
    (filtresDefs.length
      ? '<button type="button" class="link" id="flt-raz" hidden>✕ Réinitialiser les filtres</button>'
      : '')
  );
}
// Un point est-il dans la commune choisie ? (contour GeoJSON : Polygon ou MultiPolygon, trous compris)
function dansPolygone(pt, polygone) {
  const dans = anneau => {
    let vrai = false;
    for (let i = 0, j = anneau.length - 1; i < anneau.length; j = i++) {
      const [xi, yi] = anneau[i],
        [xj, yj] = anneau[j];
      if (yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) vrai = !vrai;
    }
    return vrai;
  };
  return dans(polygone[0]) && !polygone.slice(1).some(dans);
}
function dansCommune(latlng) {
  if (!communeZone || opt('commune_filtre', true) === false) return true;
  const pt = [latlng.lng, latlng.lat],
    polygones = communeZone.type === 'MultiPolygon' ? communeZone.coordinates : [communeZone.coordinates];
  return polygones.some(p => dansPolygone(pt, p));
}
function appliquerFiltres() {
  let n = 0;
  const defs = new Map(filtresDefs.map(f => [f.c, f]));
  const raz = document.getElementById('flt-raz');
  if (raz) raz.hidden = !filtresModifies();
  for (const m of marqueurs.values()) {
    const d = m._cifi;
    const ok =
      !(d.style.regles.length ? d.style.regles.some(i => masques.has('r' + i)) : masques.has('r-1')) &&
      correspondRech(d) &&
      dansCommune(m.getLatLng()) &&
      (!progFocus || (fmt(progFocus.c, d.vals[progFocus.c]) ?? '(vide)') === progFocus.v) &&
      Object.entries(filtreSel).every(([c, v]) => {
        if (!v || !v.length) return true;
        const df = defs.get(c);
        if (df && df.type === 'oui') return egalTxt(d.fv[c], df.oui);
        if (df && df.type === 'curseur') return egalTxt(d.fv[c], v.includes('__oui__') ? df.oui : df.non);
        return v.includes(d.fv[c]);
      });
    if (ok) {
      n++;
      if (!cluster.hasLayer(m)) cluster.addLayer(m);
    } else if (cluster.hasLayer(m)) cluster.removeLayer(m);
  }
  document.getElementById('count').innerHTML =
    `<strong>${n}/${marqueurs.size}</strong>` +
    (sansGps ? `<br>${sansGps} sans coordonnées valides` : '') +
    (progFocus
      ? `<br>Seuls les points de « ${esc(progFocus.v)} » sont affichés. <button type="button" class="link" id="prog-x">Afficher tous les points</button>`
      : '');
  nbVis = n;
  nbTot = marqueurs.size;
  sauverFiltres();
  majTitres();
  majListe();
  if (progOuvert) progDessiner();
}
function icone(d, sel) {
  const t = +opt('taille', 30) || 30,
    s = d.style,
    c = s.contenu,
    g = s.forme === 'goutte',
    b = s.bulle,
    p = s.pulse;
  const signal = opt('sel_signal', 'contour'),
    couleurSel = coul(opt('sel_couleur', '')) || '#000091';
  const contour = sel && signal !== 'pulse',
    pulseSel = sel && signal !== 'contour';
  let avant = '',
    apres = '';
  if (pulseSel) avant = `<span class="pulse" style="--bc:${couleurSel};width:${t}px;height:${t}px"></span>`;
  if (p)
    avant +=
      `<span class="pulse" style="--bc:${p.couleur};width:${t}px;height:${t}px;animation-duration:` +
      `${{ lent: 2.6, normal: 1.6, rapide: 0.9 }[p.rythme] || 1.6}s"></span>`;
  if (b) {
    const fond = b.nf
      ? `background:none;border:0;box-shadow:none;color:${b.couleur};text-shadow:-1px 0 #fff,1px 0 #fff,0 -1px #fff,0 1px #fff`
      : `background:${b.couleur};color:${sombre(b.couleur) ? '#161616' : '#fff'};border-radius:` +
        `${{ carre: '0', arrondi: '6px', rond: '999px' }[b.f] || '0'}`;
    if (b.t === 'coin') apres = `<span class="bul coin" style="${fond}">${esc(b.txt)}</span>`;
  }
  return L.divIcon({
    className: '',
    iconSize: [t, t],
    iconAnchor: g ? [t / 2, Math.round(t * 1.2)] : [t / 2, t / 2],
    popupAnchor: g ? [0, -Math.round(t * 1.25)] : [0, -t / 2],
    html:
      avant +
      `<div class="pin f-${s.forme}${contour ? ' sel' : ''}${sombre(s.couleur) ? ' sombre' : ''}" style="--sel:` +
      `${couleurSel};background:${s.couleur};${s.forme !== 'triangle' ? `border:${s.borde}px solid ${s.bordc};` : ''}width:` +
      `${t}px;height:${t}px;font-size:${c.length > 2 ? 10 : Math.round(t * 0.5)}px">` +
      `<span>${esc(c)}</span></div>` +
      apres
  });
}
