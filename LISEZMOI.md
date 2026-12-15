# CIFI – Widget carte pour Grist numérique

Widget personnalisé (Leaflet) qui affiche sur une carte les points d'une table Grist (établissements, sites…), avec des règles de couleur et de forme, des filtres, des fiches pliables, un volet de suivi et la préparation d'itinéraires. La carte se met à jour automatiquement quand la table change.

Le dossier ne contient **aucune donnée** : uniquement des fichiers statiques (HTML, JavaScript, CSS). Les données restent dans Grist.

---

## Partie 1 – Pour la personne qui publie (service informatique)

### Contenu du dossier
Classé par ordre d'importance :
```
cifi-carte/
├── index.html      ← 1. le widget (page d'entrée, l'adresse à donner à Grist)
├── js/             ← 2. code du widget (8 fichiers, voir partie 3)
├── css/carte.css   ← 3. styles du widget
├── lib/            ← 4. bibliothèques Leaflet et API Grist (copies locales, déjà fournies)
├── LISEZMOI.md     ← 5. ce document (README.md : le résumé en quelques lignes)
└── tests/          ← 6. outils de relecture : vérifications automatiques et réglages Prettier
                         (non nécessaires à la publication)
```

### Étape 1 – Le dossier `lib`
`lib/` contient déjà Leaflet 1.9.4, Leaflet.markercluster 1.5.3 (3 fichiers CSS, 2 fichiers JS, un sous-dossier `images/`) et une copie de secours de `grist-plugin-api.js`, utilisée quand le serveur Grist ne répond pas ou que le réseau le bloque. Il n'y a rien à télécharger.

### Étape 2 – Publier le dossier en HTTPS
Déposez tout le dossier `cifi-carte` sur un espace qui sert des pages web statiques (serveur interne, forge avec pages web, GitHub Pages…). Notez l'adresse finale, par exemple :
`https://votre-espace.exemple.fr/cifi-carte/index.html`

### Points de vigilance
- **HTTPS obligatoire.**
- **Affichage dans un cadre autorisé** : Grist affiche le widget dans un iframe. Le serveur ne doit pas envoyer `X-Frame-Options: DENY`, ni une directive CSP `frame-ancestors` qui exclurait `https://grist.numerique.gouv.fr`.
- **Accès sans authentification** depuis le navigateur des utilisateurs (le widget est chargé par leur navigateur).
- **Services externes** : les utilisateurs doivent pouvoir joindre `https://data.geopf.fr` (Géoplateforme IGN : fonds de carte, recherche d'adresse, calcul d'itinéraire) et `https://geo.api.gouv.fr` (recherche de commune). Ce sont les seuls serveurs auxquels le widget envoie des requêtes (liste `HOTES_OK` dans `js/01-base.js`), en plus du chargement de `grist-plugin-api.js` depuis le serveur Grist (copie de secours dans `lib/` s'il ne répond pas). Pour utiliser vos propres tuiles, modifiez `geopf` et `fonds` au début de `js/01-base.js`.
- **Adresse de Grist** : `index.html` charge `https://grist.numerique.gouv.fr/grist-plugin-api.js`. Si une autre instance est utilisée, modifiez cette ligne.

### Mise à jour
Remplacez sur le serveur `index.html` **et** les dossiers `css/` et `js/`. Les utilisateurs verront la nouvelle version en rechargeant la page Grist (Ctrl+F5 si besoin). Le numéro de version s'affiche en haut du volet « Configurer le widget ».

---

## Partie 2 – Pour l'utilisatrice (dans Grist)

1. Ouvrez votre document, puis **Ajouter nouveau > Ajouter un widget à la page**.
2. Dans « Sélectionner le widget », choisissez **Personnalisé**, puis la table qui contient vos établissements.
3. Cliquez sur les trois points du widget > **Options du widget**. Dans « Entrer l'URL personnalisée », collez l'adresse du widget, puis validez.
4. Choisissez le niveau d'accès **« Accès complet »**. Le widget en a besoin pour lire les noms et formats de toutes les colonnes, et les tables liées choisies dans ses réglages. N'utilisez donc qu'un widget publié sur un serveur de confiance.
5. Dans le panneau de droite, associez les colonnes :
   - **Nom du point** (obligatoire)
   - **Latitude** et **Longitude** (obligatoires, colonnes numériques)
6. Cliquez sur **« Ouvrir la configuration »** dans le panneau de droite pour choisir les colonnes du popup et de la fiche, les règles de couleur des points, les filtres, etc. Seules les personnes autorisées à modifier la structure du document peuvent enregistrer ces réglages.

### Astuces
- Pour relier la carte à une fiche détaillée : sur le widget carte, utilisez « Sélectionner par » avec l'autre widget. Un clic sur un point sélectionne alors la ligne correspondante.
- Les colonnes affichées dans le popup et la fiche se choisissent dans la configuration (onglet « Popup et fiche »).
- Les filtres choisis sont gardés tant que l'onglet Grist reste ouvert : on peut aller sur une autre page du document et revenir sans les perdre. Ils sont propres à chaque personne et ne modifient pas le document ; « Réinitialiser les filtres » revient aux filtres de départ.
- **Garder une trace des itinéraires programmés** : créez une table (ex. « Itinéraires ») avec une colonne pour le point (texte, ou référence vers la table de la carte) et une case « Vu » à cocher au retour. Choisissez-la dans la configuration, onglet Itinéraire, « Enregistrer les itinéraires programmés ». Chaque clic sur le bouton de validation y ajoute une ligne par point, dans l'ordre des étapes. Pour savoir quand et par qui, ajoutez deux colonnes remplies par Grist à la création de la ligne (« Définir la formule d'initialisation », appliquée aux nouveaux enregistrements, pas aux modifications) :
  - « Validé le » (Date et heure) : `NOW()` ;
  - « Validé par » (Texte) : `user.Name` (ou `user.Email`).
- Les points sans latitude/longitude valides ne s'affichent pas ; leur nombre est indiqué en haut à gauche.

### En cas de problème
| Constat | Cause probable |
|---|---|
| Le widget reste blanc | L'adresse est incorrecte, ou les dossiers `js`, `css` ou `lib` sont mal publiés |
| Message « Associez les colonnes » | Les colonnes nom, latitude, longitude ne sont pas encore choisies |
| Message « Le lien avec Grist n'a pas pu se charger » | `grist-plugin-api.js` n'a pu être lu ni depuis le serveur Grist ni depuis `lib/` : vérifiez que `lib/` est bien publié |
| Fond de carte gris | `data.geopf.fr` est bloqué sur le réseau |
| Aucun point | Latitude et longitude vides, ou inversées, ou au mauvais format (texte avec virgule) |
| Tous les points ont la même couleur | Aucune règle d'affichage ne s'applique : voir l'onglet « Points » de la configuration |

---

## Partie 3 – Pour la personne qui modifie ou relit le code

### Organisation du code
Le widget est une page statique, sans étape de compilation. `index.html` charge les bibliothèques de `lib/`, puis `css/carte.css` et les scripts de `js/` **dans l'ordre** ; ces scripts partagent les mêmes variables globales.

| Fichier | Contenu |
|---|---|
| `js/01-base.js` | Constantes et version, fonds de carte, outils (échappement HTML `esc`, liste blanche des serveurs `urlSure`), lecture et normalisation de la configuration (fonctions `n…` : `norm`, `nRegle`, `nEncart`…), état global, règles d'affichage des points |
| `js/02-carte.js` | Carte Leaflet, regroupement des points, barre de boutons, panneaux, recherche, filtres, liste des points, légende |
| `js/03-fiches.js` | Popup et fiche complète d'un point, tableaux liés, formats et styles repris de Grist |
| `js/04-grist.js` | Lien avec Grist : `grist.ready`, lecture des tables et des libellés, construction des marqueurs (`construire`) |
| `js/05-interface.js` | Suggestions de recherche, aides au survol, bande d'informations |
| `js/06-suivi.js` | Volet « Suivi » (barres d'avancement) |
| `js/07-itineraire.js` | Itinéraire : étapes, géocodage, optimisation de l'ordre, calcul du trajet, export PDF |
| `js/08-configuration.js` | Volet « Configurer le widget » et enregistrement des réglages dans les options du widget |

Points d'attention pour la relecture :
- **Sécurité** : tout texte venant des données ou des réglages passe par `esc()` avant d'être inséré dans la page ; les couleurs passent par `hex()` ; une configuration importée est filtrée par `optionsSures()` et `norm()`.
- **Accès** : le widget demande l'accès complet (`requiredAccess: 'full'`, dans `js/04-grist.js`) pour lire les libellés et formats des colonnes ; il ne lit que les tables choisies dans ses réglages (`tablesLues()`).
- **Écriture** : le widget n'écrit dans les données qu'à un seul endroit : à la validation d'un itinéraire, si une table des itinéraires est choisie dans ses réglages (onglet Itinéraire), il y ajoute une ligne par point (`itiEnregistrer()`, dans `js/07-itineraire.js`). Il ne modifie ni ne supprime jamais de ligne. Ses réglages sont enregistrés dans les options du widget.

### Version
À chaque nouvelle version, augmentez `VERSION` dans `js/01-base.js` **et** le `?v=` des liens de `index.html` (même numéro), pour que les navigateurs ne gardent pas d'anciens fichiers en cache. Les vérifications automatiques contrôlent que les deux numéros sont égaux.

### Vérifications automatiques
Avant de publier une nouvelle version, lancez les vérifications (Node 18 ou plus récent, aucune installation nécessaire) :
```
node tests/verifier.js
```
Elles font tourner le widget sans navigateur, essaient chaque réglage de la configuration, l'itinéraire, et vérifient qu'aucun texte venant des données n'est interprété comme du code. Après un changement voulu du comportement de la configuration, enregistrez la nouvelle référence avec `node tests/verifier.js --maj`.

### Mise en forme
Le code est mis en forme avec [Prettier](https://prettier.io) (réglages dans `tests/.prettierrc.json`) :
```
npx prettier --config tests/.prettierrc.json --write "js/*.js" "css/*.css" "tests/*.js"
```
