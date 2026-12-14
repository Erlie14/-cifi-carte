// Constantes, outils de mise en forme, lecture et normalisation de la configuration, règles d'affichage des points.
const VERSION = '238';
const peutModifier = !/[?&]readonly=(1|true)/i.test(location.search);
const FORMES = ['rond', 'goutte', 'carre', 'losange', 'triangle'],
  FORMES_LIB = { rond: 'Rond', goutte: 'Goutte', carre: 'Carré', losange: 'Losange', triangle: 'Triangle' };
const pastille = (f, c, t, bc, be, tail) =>
  `<span class="sw" style="width:${tail + 4}px"><span class="pin f-${f}${sombre(c) ? ' sombre' : ''}" style="background:` +
  `${c};${bc ? (be === 0 ? 'border:0;' : `border:${Math.max(1, Math.round(((be ?? 3) * tail) / 30))}px solid ${bc};`) : ''}width:` +
  `${tail}px;height:${tail}px;font-size:${String(t || '').length > 2 ? Math.round(tail * 0.36) : Math.round(tail * 0.55)}px">` +
  `<span>${esc(t || '')}</span></span></span>`;
const swatch = (f, c, t, bc, be) => pastille(f, c, t, bc, be, 22);
function etiquetteHtml(st, e, vals) {
  // symbole devant un nom : identique au point (bordure comprise) ou personnalisé
  if (e.forme === 'aucune') return '';
  const f = e.forme === 'point' ? st.forme : e.forme,
    c = e.couleur === 'point' ? st.couleur : e.coul,
    bc = st.bordc,
    be = st.borde;
  let t = st.contenu;
  if (e.contenu === 'rien') t = '';
  else if (e.contenu === 'texte') t = e.texte;
  else if (e.contenu === 'colonne' && vals && e.col) t = String(fmt(e.col, vals[e.col]) ?? '').slice(0, 6);
  return pastille(f, c, t, bc, be, e.taille);
}
const OPS = [
  ['=', 'est égal à'],
  ['≠', 'est différent de'],
  ['contient', 'contient'],
  ['>', 'est supérieur à'],
  ['<', 'est inférieur à'],
  ['vide', 'est vide'],
  ['rempli', 'n’est pas vide']
];
const DEFAUT = { couleur: '#000091', forme: 'rond', bordc: '#ffffff', borde: 3 };
const POLICES = {
  'Système (par défaut)': 'system-ui,"Segoe UI",Roboto,sans-serif',
  Marianne: 'Marianne,Arial,sans-serif',
  Arial: 'Arial,Helvetica,sans-serif',
  Verdana: 'Verdana,Geneva,sans-serif',
  Georgia: 'Georgia,serif',
  'Trebuchet MS': '"Trebuchet MS",Helvetica,sans-serif'
};

const geopf = (l, f) =>
  `https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&STYLE=normal&TILEMATRIXSET=PM&FORMAT=` +
  `${f}&LAYER=${l}&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}`;
const fonds = {
  'Plan IGN': L.tileLayer(geopf('GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2', 'image/png'), {
    maxNativeZoom: 19,
    maxZoom: 21,
    keepBuffer: 4,
    attribution: '© IGN – Géoplateforme'
  }),
  'Photographies aériennes': L.tileLayer(geopf('ORTHOIMAGERY.ORTHOPHOTOS', 'image/jpeg'), {
    maxNativeZoom: 19,
    maxZoom: 21,
    keepBuffer: 4,
    attribution: '© IGN – Géoplateforme'
  })
};

/* ================= OUTILS ================= */
const HOTES_OK = ['data.geopf.fr', 'geo.api.gouv.fr']; // seuls serveurs auxquels le widget envoie des données ; pour un autre service, l'ajouter ici (code relu), pas dans la configuration
// Une adresse de service saisie dans la configuration n'est utilisée que si elle est en https et sur un serveur autorisé
const urlSure = (u, defaut) => {
  try {
    const x = new URL(String(u || ''), location.href);
    return x.protocol === 'https:' && HOTES_OK.includes(x.hostname) ? String(u) : defaut;
  } catch (e) {
    return defaut;
  }
};
const esc = s =>
  String(s ?? '').replace(
    /[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
const sansAccent = t =>
  String(t)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
const lireChamp = (t, num) =>
  t.type === 'checkbox'
    ? t.checked
    : t.type === 'number'
      ? num
        ? num(t)
        : +t.value
          ? Math.max(+t.min, Math.min(+t.max, +t.value))
          : 0
      : t.value; // valeur d'un champ de réglage : case, nombre borné ou texte
const joli = k =>
  String(k)
    .replace(/_/g, ' ')
    .replace(/^./, c => c.toUpperCase());
function formater(k, v) {
  if (v == null || v === '') return null;
  if (v instanceof Date) {
    if (isNaN(v)) return null;
    const m = !v.getUTCHours() && !v.getUTCMinutes() && !v.getUTCSeconds();
    return m ? v.toLocaleDateString('fr-FR', { timeZone: 'UTC' }) : v.toLocaleString('fr-FR');
  }
  if (typeof v === 'boolean') return v ? 'Oui' : 'Non';
  if (Array.isArray(v)) return v.filter(x => x !== 'L').join(', ') || null;
  if (typeof v === 'object') return null;
  return String(v);
}
function sombre(h) {
  const m = /^#?([0-9a-f]{6})$/i.exec(h || '');
  if (!m) return false;
  const n = parseInt(m[1], 16);
  return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 170;
}
const afficherMsg = h => {
  const m = document.getElementById('msg');
  m.innerHTML = h;
  m.style.display = h ? 'flex' : 'none';
};

/* ================= ÉTAT ================= */
const nEntree = x => ({ c: x.c, nom: x.nom || '', o: x.o === true }); // le style du texte est commun à toutes les colonnes (voir styleTexte)
const nRegle = r => {
  const b = r.bulle || {},
    hc = x => (/^#[0-9a-f]{6}$/i.test(x || '') ? x : '#e1000f');
  const pu = r.pulse || {};
  return {
    o: r.o === true,
    nom: r.nom || '',
    si: (r.si || []).map(k => ({ c: k.c || '', op: k.op || '=', v: k.v ?? '' })),
    couleur: hex(r.couleur),
    forme: FORMES.includes(r.forme) ? r.forme : '',
    bordc: hex(r.bordc),
    borde: borne(+r.borde || 0, 0, 8),
    contenu: {
      t: (r.contenu && r.contenu.t) || '',
      e: (r.contenu && r.contenu.e) || '',
      c: (r.contenu && r.contenu.c) || ''
    },
    bulle: {
      t: b.t === 'coin' ? 'coin' : '',
      src: b.src || '',
      e: b.e || '',
      c: b.c || '',
      couleur: hc(b.couleur),
      nf: b.nf === true,
      f: ['carre', 'arrondi', 'rond'].includes(b.f) ? b.f : 'carre'
    },
    pulse: {
      on: pu.on === true,
      couleur: hc(pu.couleur),
      rythme: ['lent', 'normal', 'rapide'].includes(pu.rythme) ? pu.rythme : 'normal'
    }
  };
};
const ELTS_GAUCHE = {
  commune: 'Recherche de commune (si placée dans un panneau)',
  q: 'Recherche par nom',
  filtres: 'Filtres',
  count: 'Nombre de points affichés',
  liste: 'Liste des points',
  iti: 'Bouton « Préparer un itinéraire »',
  prog: 'Bouton « Suivi »'
};
// Encarts en haut de la carte : chacun a un titre, un cadre, un style et la liste des éléments qu'il contient (dans l'ordre).

const ELEM_ID = {
  commune: 'commune-zone',
  q: 'b-q',
  filtres: 'filtres',
  count: 'count',
  liste: 'b-liste',
  prog: 'prog-btn',
  iti: 'iti-btn'
};
// Où se place l'ensemble des panneaux
const ZONES = {
  hg: 'Haut à gauche',
  hc: 'Haut au centre',
  hd: 'Haut à droite',
  bg: 'Bas à gauche',
  bc: 'Bas au centre',
  bd: 'Bas à droite'
};
// Style du titre : le même pour tous les panneaux (reprend celui du premier panneau des anciennes configurations) ; bordure commune des panneaux (reprend celle du premier panneau des anciennes configurations) — sens : h = côte à côte, v = les uns sous les autres
const nDisp = (d, e0) => {
  d = d || {};
  e0 = e0 || {};
  const eb = d.borde !== undefined ? d.borde : e0.borde;
  return {
    sens: d.sens === 'v' ? 'v' : 'h',
    pos: ZONES[d.pos] ? d.pos : 'hg',
    unif: d.unif === true,
    uw: borne(d.uw, 60, 600),
    uh: borne(d.uh, 24, 200),
    bordc: hex(d.bordc !== undefined ? d.bordc : e0.bordc),
    borde: borne(eb === undefined ? 1 : +eb || 0, 0, 6),
    bh: d.bh !== false,
    bd: d.bd !== false,
    bb: d.bb !== false,
    bg: d.bg !== false,
    tTaille: borne(+(d.tTaille !== undefined ? d.tTaille : e0.tTaille) || 0, 0, 40),
    tGras: (d.tGras !== undefined ? d.tGras : e0.tGras) !== false,
    tItal: (d.tItal !== undefined ? d.tItal : e0.tItal) === true,
    tCoul: hex(d.tCoul !== undefined ? d.tCoul : e0.tCoul)
  };
};
const borne = (v, mn, mx) => (+v ? Math.max(mn, Math.min(mx, +v)) : 0); // 0 = automatique
const ACTIONS = ['iti', 'prog'];
const estAction = en => !!(en.pliable && en.titre && en.elts.length === 1 && ACTIONS.includes(en.elts[0])); // éléments qui sont eux-mêmes un bouton d'action : seul dans un panneau, il devient le bouton du panneau
const OUV = {
  bas: 'Sous ou à côté du bouton',
  droite: 'Volet à droite de l’écran',
  gauche: 'Volet à gauche de l’écran'
};
const ouvChoix = sens => [
  ['bas', sens === 'v' ? 'À côté du bouton' : 'Sous le bouton'],
  ['droite', OUV.droite],
  ['gauche', OUV.gauche]
]; // avec des panneaux côte à côte le contenu s'ouvre sous le bouton ; les uns sous les autres, à côté (sinon il recouvrirait le bouton suivant)
const nEncart = (e, i) => {
  e = e || {};
  const elts = (Array.isArray(e.elts) ? e.elts : []).filter((k, j, t) => ELTS_GAUCHE[k] && t.indexOf(k) === j);
  return {
    id:
      String(e.id || 'e' + (i + 1))
        .replace(/[^\w-]/g, '')
        .slice(0, 20) || 'e' + (i + 1),
    titre: ((e.ico ? String(e.ico).slice(0, 8) + ' ' : '') + String(e.titre ?? '')).slice(0, 80),
    pliable: e.pliable !== false,
    ouvD: e.ouvD === true,
    ouv: OUV[e.ouv] ? e.ouv : elts.includes('filtres') ? 'bas' : 'droite',
    larg: borne(e.larg, 80, 800),
    haut: borne(e.haut, 40, 1200),
    fond: e.fond !== false,
    fondc: hex(e.fondc),
    ombre: e.ombre !== false,
    elts
  };
};
const encartsDef = () => [
  // blocs de départ
  { id: 'e1', titre: 'Explorateur de données et filtres', elts: ['commune', 'q', 'filtres', 'count', 'liste'] },
  { id: 'e4', titre: 'Outils', elts: ['iti'] }
];
const normEncarts = a => {
  // identifiants uniques ; un élément n'est que dans un seul bloc (le premier)
  const vus = new Set(),
    ids = new Set();
  return (Array.isArray(a) ? a : encartsDef()).map(nEncart).map(e => {
    while (ids.has(e.id)) e.id += 'x';
    ids.add(e.id);
    e.elts = e.elts.filter(k => !vus.has(k) && vus.add(k));
    return e;
  });
};
const LIB = {
  q: ['lib_q', 'Rechercher un nom…'],
  liste: ['lib_liste', 'Afficher la liste des points'],
  iti: ['lib_iti', 'Préparer un itinéraire'],
  prog: ['lib_prog', 'Suivi'],
  commune: ['lib_commune', 'Aller à une commune…']
};
const hex = c => (/^#[0-9a-f]{6}$/i.test(c || '') ? c : '');
const nEnt = h => {
  h = h || {};
  return {
    titre: h.titre || '',
    sous: (Array.isArray(h.sous) ? h.sous : h.sous ? [h.sous] : []).map(x => String(x || '')),
    etiq: h.etiq !== false,
    fond: ['neutre', 'point', 'perso'].includes(h.fond) ? h.fond : 'neutre',
    fondc: hex(h.fondc) || '#f6f8fb',
    txtc: hex(h.txtc),
    taille: +h.taille || 0
  };
};
const nDef = d => {
  d = d || {};
  return {
    couleur: hex(d.couleur) || DEFAUT.couleur,
    forme: FORMES.includes(d.forme) ? d.forme : DEFAUT.forme,
    bordc: hex(d.bordc) || DEFAUT.bordc,
    borde: d.borde === undefined || d.borde === null || isNaN(+d.borde) ? DEFAUT.borde : borne(+d.borde, 0, 8)
  };
};
const BARRE_POS = {
  'Haut au centre': 'hc',
  'Haut à gauche': 'hg',
  'Haut à droite': 'hd',
  'Bas au centre': 'bc',
  'Bas à gauche': 'bg',
  'Bas à droite': 'bd'
};
const BOUTONS_DEF = [
  { id: 'zoomin', on: true, txt: '', ti: 'Zoomer' },
  { id: 'zoomout', on: true, txt: '', ti: 'Dézoomer' },
  { id: 'legende', on: true, txt: '', ti: 'Légende' },
  { id: 'liste', on: false, txt: '', ti: 'Liste des points' },
  { id: 'iti', on: false, txt: '', ti: 'Préparer un itinéraire' },
  { id: 'prog', on: true, txt: '', ti: 'Suivi' },
  { id: 'commune', on: false, txt: '', ti: 'Rechercher une commune' }
];
const ICONES_BARRE = {
  zoomin: '+',
  zoomout: '−',
  iti: '🧭',
  prog: '📊',
  liste: '☰',
  commune: '📍',
  legende:
    '<svg viewBox="0 0 24 24" width="60%" height="60%" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1.2 15h-2.4v-6.5h2.4V17zM12 9.3a1.4 1.4 0 1 1 0-2.8 1.4 1.4 0 0 1 0 2.8z"/></svg>'
};
const nBarre = b => {
  b = b || {};
  const sv = Array.isArray(b.boutons) ? b.boutons : [],
    out = [];
  sv.forEach(x => {
    const d = BOUTONS_DEF.find(y => y.id === x.id);
    if (d && !out.some(o => o.id === d.id))
      out.push({
        id: d.id,
        on: x.on === undefined ? d.on : x.on === true,
        txt: String(x.txt || ''),
        ti: String(x.ti || d.ti)
      });
  });
  BOUTONS_DEF.forEach(d => {
    if (!out.some(o => o.id === d.id)) out.push({ ...d });
  });
  return {
    pos: Object.keys(BARRE_POS).includes(b.pos) ? b.pos : 'Bas à gauche',
    sens: b.sens === 'v' ? 'v' : 'h',
    taille: Math.max(26, Math.min(60, +b.taille || 36)),
    forme: ['carre', 'arrondi', 'rond'].includes(b.forme) ? b.forme : 'carre',
    fond: hex(b.fond) || '#ffffff',
    bordc: hex(b.bordc) || '#d5dbe3',
    borde: borne(b.borde === undefined ? 1 : +b.borde || 0, 0, 4),
    boutons: out
  };
};
const nEtq = e => {
  e = e || {};
  return {
    forme: ['point', 'rond', 'goutte', 'carre', 'losange', 'triangle', 'aucune'].includes(e.forme) ? e.forme : 'point',
    couleur: e.couleur === 'fixe' ? 'fixe' : 'point',
    coul: hex(e.coul) || '#000091',
    contenu: ['point', 'rien', 'texte', 'colonne'].includes(e.contenu) ? e.contenu : 'point',
    texte: String(e.texte || ''),
    col: String(e.col || ''),
    taille: Math.max(12, Math.min(44, +e.taille || 22))
  };
};
const ETQ_LEG = nEtq({ taille: 19 }); // symbole de la légende : toujours identique au point
const egalTxt = (a, b) => sansAccent(a ?? '').trim() === sansAccent(b ?? '').trim();
const STYLES_TXT = {
  filtre: ['Noms des filtres', '#filtres details.flt-d > summary, #filtres label.flt'],
  valeurs: ['Valeurs dans les filtres', '#filtres .liste label'],
  liste: ['Noms dans la liste des points', '#liste button']
};
const ELT_STYLES = { liste: ['liste'] };
// Style du champ (en-tête) et de la valeur d'un tableau
const nStyT = l => ({
  nf: ['n', 'g', 'i', 'gi'].includes(l.nf) ? l.nf : '',
  vf: ['n', 'g', 'i', 'gi'].includes(l.vf) ? l.vf : '',
  nc: hex(l.nc) || '', // couleur du champ ; vide = couleur par défaut
  vc: hex(l.vc) || '' // couleur de la valeur
});
const nLie = l => {
  l = l || {};
  return {
    ...nStyT(l),
    table: String(l.table || ''),
    cle: String(l.cle || ''),
    cle2: String(l.cle2 || ''),
    cols: (l.cols || []).map(x => ({ c: String((x && x.c) || ''), nom: String((x && x.nom) || '') })),
    triCol: String(l.triCol || l.dateCol || ''),
    triDir: l.triDir === 'asc' ? 'asc' : 'desc',
    max: borne(+l.max || 0, 0, 200),
    afficherVide: l.afficherVide !== false,
    taille: borne(+l.taille || 0, 0, 30),
    tailleTh: borne(+l.tailleTh || 0, 0, 30),
    larg: l.larg === 'ligne' || l.larg === 'contenu' ? 'ligne' : 'auto',
    gs: l.gs === true,
    videTxt: String(l.videTxt || ''),
    grp: String(l.grp || ''),
    grpDir: l.grpDir === 'asc' ? 'asc' : 'desc',
    dispo: l.dispo === 'v' ? 'v' : 'h',
    grpHide: l.grpHide !== false,
    sousOuvert: ['premiere', 'toutes', 'aucune'].includes(l.sousOuvert) ? l.sousOuvert : 'premiere'
  };
};
const nSec = s => ({
  taille: borne(+(s && s.taille) || 0, 0, 30),
  o: !!(s && s.o),
  nom: (s && s.nom) || '',
  desc: String((s && s.desc) || ''),
  cols: ((s && s.cols) || []).map(nEntree),
  type: s && s.type === 'lie' ? 'lie' : 'liste',
  lie: nLie(s && s.lie)
});
// Le texte vient d'une colonne d'une table Grist
const nMsg = m => {
  m = m || {};
  return {
    tab: String(m.tab || ''),
    col: String(m.col || ''),
    style: ['info', 'attention', 'urgent'].includes(m.style) ? m.style : 'info',
    pos: m.pos === 'bas' ? 'bas' : 'haut',
    duree: borne(+m.duree || 0, 0, 600),
    rep: ['ouverture', 'session', 'intervalle'].includes(m.rep) ? m.rep : 'ouverture',
    min: Math.max(1, Math.min(240, +m.min || 10))
  };
};
const nRech = r => {
  r = r || {};
  return { cols: (r.cols || []).map(x => ({ c: String((x && x.c) || ''), nom: String((x && x.nom) || '') })) };
};
const nSt = x => {
  x = x || {};
  return { coul: hex(x.coul), fond: hex(x.fond), taille: borne(+x.taille || 0, 0, 40), gras: !!x.gras, ital: !!x.ital };
};
const ICO_DEF = { iti: '🧭', prog: '📊' };
const nFiltre = f => {
  f = f || {};
  return {
    menu: f.menu === true,
    bt: f.bt !== false,
    tous: f.tous !== false,
    tousTxt: String(f.tousTxt || ''),
    bouton: f.bouton === true,
    def: f.def === true,
    aide: String(f.aide || ''),
    o: f.o === true,
    fond: hex(f.fond),
    coul: hex(f.coul),
    gras: !!f.gras,
    ital: f.ital === true,
    c: String(f.c || ''),
    nom: String(f.nom || ''),
    type: ['multi', 'unique', 'oui', 'curseur'].includes(f.type) ? f.type : 'multi',
    oui: String(f.oui || 'Oui'),
    non: String(f.non || 'Non')
  };
};
const nInd = i => {
  i = i || {};
  let pal =
    Array.isArray(i.paliers) && i.paliers.length
      ? i.paliers.map(p => ({ de: borne(+p.de || 0, 0, 1000), couleur: hex(p.couleur) || '#2a9d8f' }))
      : [{ de: 0, couleur: '#000091' }]; // une seule couleur au départ ; la personne ajoute des paliers si elle veut
  pal.sort((a, b) => a.de - b.de);
  pal[0].de = 0;
  const r = {
    o: i.o === true,
    nom: String(i.nom || ''),
    tab: String(i.tab || ''),
    cn: String(i.cn || ''),
    cv: '',
    grp: String(i.grp || ''), // table lue (calculs faits dans Grist), colonne du nom, colonne du pourcentage, colonne des points pour le clic
    texte: String(i.texte || ''),
    reste: i.reste === true,
    couleurReste: hex(i.couleurReste) || '#e1000f',
    leg: i.leg !== false,
    val: ['deux', 'ok', 'reste', 'rien'].includes(i.val) ? i.val : 'deux',
    etiq: i.etiq === true,
    libOk: String(i.libOk || ''),
    libReste: String(i.libReste || ''),
    paliers: pal
  };
  r.cv = String(i.cv || (Array.isArray(i.cvs) ? i.cvs[0] : '') || ''); // une colonne de valeur (les anciennes configurations à plusieurs colonnes gardent la première)
  return r;
};
const LIEN_DEF = 'Voir sur la carte'; // texte du lien sous chaque barre par défaut ; vide = pas de lien
const nPage = (g, i) => (
  (g = g || {}),
  {
    nom:
      String(g.nom || '')
        .trim()
        .slice(0, 60) || 'Page ' + (i + 1),
    o: g.o === true,
    lien: typeof g.lien === 'string' ? g.lien.slice(0, 120) : '', // texte du lien propre à la page ; vide = texte général
    elts: (Array.isArray(g.elts) ? g.elts : []).map(nInd)
  }
); // une page = un bouton du panneau ; ses éléments sont des barres ou un tableau
const nProg = p => {
  p = p || {};
  let pages = Array.isArray(p.pages) ? p.pages.map(nPage) : [];
  // Anciens réglages : un groupe d'indicateurs devient une page
  if (!pages.length && Array.isArray(p.inds) && p.inds.length) {
    const m = new Map();
    p.inds.forEach(x => {
      const n = String(x.vue || '').trim() || 'Page 1';
      if (!m.has(n)) m.set(n, []);
      m.get(n).push(x);
    });
    pages = [...m].map(([nom, elts], i) => nPage({ nom, elts }, i));
  }
  const r = {
    pages,
    tri: ['nom', 'asc', 'desc'].includes(p.tri) ? p.tri : 'nom',
    masq: p.masq !== false || p.masqVide !== false,
    masqZero: p.masqZero === true,
    lien: typeof p.lien === 'string' ? p.lien.slice(0, 120) : LIEN_DEF,
    lienPos: p.lienPos === 'd' ? 'd' : 'g'
  };
  // Tous les éléments à la suite (non enregistré)
  Object.defineProperty(r, 'inds', {
    get() {
      return this.pages.flatMap(g => g.elts);
    }
  });
  return r;
};
const nTri = a => [...new Set(a.filter(x => typeof x === 'string' && x))]; // liste ordonnée de colonnes
const norm = c => {
  c = c || {};
  return {
    tri: nTri(Array.isArray(c.tri) ? c.tri : []),
    triDir: c.triDir === 'desc' ? 'desc' : 'asc',
    triOn: c.triOn === true,
    popup: (c.popup || []).map(nEntree),
    itiCols: (c.itiCols || []).map(nEntree),
    sections: (c.sections || []).map(nSec),
    regles: (c.regles || []).map(nRegle),
    defaut: nDef(c.defaut),
    entetes: { popup: nEnt((c.entetes || {}).popup), fiche: nEnt((c.entetes || {}).fiche) },
    encarts: normEncarts(c.encarts),
    disposition: nDisp(c.disposition, (c.encarts || [])[0]),
    listeAvecFiltres: c.listeAvecFiltres !== false,
    barre: nBarre(c.barre),
    message: nMsg(c.message),
    recherche: nRech(c.recherche),
    styles: Object.fromEntries(Object.keys(STYLES_TXT).map(k => [k, nSt((c.styles || {})[k])])),
    filtres: (c.filtres || []).map(nFiltre),
    prog: nProg(c.prog),
    etiquettes: { liste: nEtq((c.etiquettes || {}).liste) }
  };
};
let opts = {},
  cfg = norm(),
  lastRec = null,
  lastMap = null,
  labels = {},
  types = {},
  allCols = [],
  donnees = new Map(),
  tid = null,
  erreurAcces = '',
  labelsCharges = false,
  labelsT = {},
  typesT = {},
  visT = {},
  refTabs = {},
  lieeOuverte = false;
let communeZone = null,
  recherche = '',
  premierChargement = true,
  idSelectionne = null,
  ficheId = null,
  sansGps = 0,
  sigOpts = '',
  attente = null,
  optionsChargees = false,
  progFocus = null,
  sugIdx = -1,
  sugList = [],
  msgTimer = null,
  msgTxt = '',
  msgSig = '',
  msgFin = null,
  aideT = null,
  sigFiltres = '',
  sigFiltresDef = '',
  etatFiltres = new Map(),
  sigStyles = '',
  filtresDefs = [],
  listeOuverte = false,
  sigAff = '',
  legCats = [];
const marqueurs = new Map(),
  masques = new Set(),
  filtreSel = {},
  etatSections = new Map();
// Une configuration importée ne garde que des réglages simples (nom sûr, texte, nombre ou oui/non), jamais d'objet
const optionsSures = o => {
  const r = {};
  if (o && typeof o === 'object' && !Array.isArray(o))
    for (const [k, v] of Object.entries(o))
      if (/^[a-z][a-z0-9_]{0,60}$/i.test(k) && k !== 'cfg' && ['string', 'number', 'boolean'].includes(typeof v))
        r[k] = typeof v === 'string' ? v.slice(0, 2000) : v;
  return r;
};
const optBrut = (n, d) => (opts[n] === undefined || opts[n] === null ? d : opts[n]); // une valeur vide enregistrée est conservée (titre ou texte volontairement vide)
const opt = (n, d) => (opts[n] === undefined || opts[n] === null || opts[n] === '' ? d : opts[n]);
const libel = c => labels[c] || joli(c);
const refDe = t => {
  const m = /^Ref(List)?:(.+)$/.exec(t || '');
  return m ? { table: m[2] } : null;
};
function nomRef(tn, c, id) {
  const rf = refDe((typesT[tn] || {})[c]),
    row = rf && refTabs[rf.table] && refTabs[rf.table].get(id),
    vc = (visT[tn] || {})[c];
  if (!row) return String(id);
  return (vc ? fmtG(rf.table, vc, row[vc]) : null) ?? String(id);
}
function fmtG(tn, c, v) {
  // formatage selon le type réel de la colonne ; les colonnes « Référence » affichent la valeur de la fiche liée
  const t = (typesT[tn] || {})[c] || '';
  if (refDe(t)) {
    const ids = (Array.isArray(v) ? v.filter(x => x !== 'L') : [v]).filter(x => x > 0);
    return ids.length ? ids.map(i => nomRef(tn, c, i)).join(', ') : null;
  }
  const wo = gsOn() ? ((stylesT[tn] || {})[c] || {}).wo || {} : {}; // format défini dans Grist (si l'option est cochée)
  if (typeof v === 'number' && t === 'Date')
    return wo.dateFormat
      ? fmtDate(v * 1000, wo.dateFormat)
      : new Date(v * 1000).toLocaleDateString('fr-FR', { timeZone: 'UTC' });
  if (typeof v === 'number' && t.startsWith('DateTime')) return new Date(v * 1000).toLocaleString('fr-FR');
  if (typeof v === 'number' && wo.numMode) {
    const f = fmtNum(v, wo);
    if (f !== null) return f;
  }
  return formater(c, v);
}
const fmt = (c, v) => fmtG(tid, c, v);
const caseG = (tn, c, v) =>
  gsOn() &&
  typeof v === 'boolean' &&
  (typesT[tn] || {})[c] === 'Bool' &&
  (((stylesT[tn] || {})[c] || {}).wo || {}).widget !== 'TextBox'
    ? v
      ? '✔︎'
      : ''
    : null; // colonne booléenne : coche si vrai, vide si faux, comme dans Grist
function refInfo(c, v) {
  const rf = refDe(types[c]);
  if (!rf) return null;
  const ids = (Array.isArray(v) ? v.filter(x => x !== 'L') : [v]).filter(x => x > 0);
  if (!ids.length) return null;
  return { t: rf.table, ids, noms: ids.map(i => nomRef(tid, c, i)) };
}

/* ================= RÈGLES D'AFFICHAGE DES POINTS ================= */
function numDe(c, v) {
  if (v instanceof Date) return v.getTime();
  const t = types[c] || '';
  if (typeof v === 'number') return t === 'Date' || t.startsWith('DateTime') ? v * 1000 : v;
  return null;
}
function numSaisie(s) {
  s = String(s).trim().replace(',', '.');
  if (s !== '' && !isNaN(Number(s))) return Number(s);
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s);
  if (m) return Date.UTC(+m[3], +m[2] - 1, +m[1]);
  const d = Date.parse(s);
  return isNaN(d) ? null : d;
}
function test(k, vals) {
  const raw = vals[k.c],
    f = fmt(k.c, raw),
    t = sansAccent(f ?? '').trim(),
    a = sansAccent(k.v ?? '').trim();
  switch (k.op) {
    case '=':
      return t === a;
    case '≠':
      return t !== a;
    case 'contient':
      return t.includes(a);
    case 'vide':
      return f === null;
    case 'rempli':
      return f !== null;
    case '>':
    case '<': {
      const x = numDe(k.c, raw),
        y = numSaisie(k.v);
      if (x === null || y === null) return false;
      return k.op === '>' ? x > y : x < y;
    }
  }
  return false;
}
const regleActive = r => r.si.length && r.si.every(k => k.c);
const nomRegle = r =>
  r.nom.trim() ||
  (r.si[0] && r.si[0].c
    ? `${libel(r.si[0].c)} ${(OPS.find(o => o[0] === r.si[0].op) || [])[0] || ''} ${r.si[0].v || ''}`.trim()
    : 'Règle');
function styleDe(vals) {
  let couleur = null,
    forme = null,
    contenu = null,
    bulle = null,
    pulse = null,
    bordc = null,
    borde = null,
    cat = -1;
  const regles = [];
  cfg.regles.forEach((r, i) => {
    if (!regleActive(r) || !r.si.every(k => test(k, vals))) return;
    regles.push(i);
    if (cat < 0) cat = i;
    if (couleur === null && r.couleur) couleur = r.couleur;
    if (forme === null && r.forme) forme = r.forme;
    if (bordc === null && r.bordc) {
      bordc = r.bordc;
      borde = r.borde;
    }
    if (bulle === null && r.bulle.t)
      bulle = {
        t: r.bulle.t,
        couleur: r.bulle.couleur,
        nf: r.bulle.nf,
        f: r.bulle.f,
        txt: r.bulle.src === 'col' ? String(fmt(r.bulle.c, vals[r.bulle.c]) ?? '').slice(0, 24) : r.bulle.e
      };
    if (pulse === null && r.pulse.on) pulse = { couleur: r.pulse.couleur, rythme: r.pulse.rythme };
    if (contenu === null && r.contenu.t)
      contenu =
        r.contenu.t === 'emoji'
          ? r.contenu.e
          : r.contenu.c
            ? String(fmt(r.contenu.c, vals[r.contenu.c]) ?? '').slice(0, 6)
            : '';
  });
  return {
    couleur: couleur || cfg.defaut.couleur,
    forme: forme || cfg.defaut.forme,
    contenu: contenu || '',
    bulle,
    pulse,
    bordc: bordc || cfg.defaut.bordc,
    borde: bordc ? borde : cfg.defaut.borde,
    cat,
    regles
  };
}
