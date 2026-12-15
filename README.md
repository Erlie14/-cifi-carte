# CIFI – Widget carte pour Grist

Widget personnalisé pour Grist qui affiche sur une carte les points d'une table, avec des règles de couleur et de forme, des filtres, des fiches, un volet de suivi et la préparation d'itinéraires.

- **Utiliser** : dans Grist, ajoutez un widget « Personnalisé » avec l'adresse `https://erlie14.github.io/-cifi-carte/`, niveau d'accès « Accès complet au document », puis associez les colonnes nom, latitude et longitude.
- **Configurer** : bouton « Ouvrir la configuration » dans le panneau de droite de Grist.
- **Données** : le dossier ne contient que des fichiers statiques ; les données restent dans Grist. Le widget n'écrit que si une table d'itinéraires programmés est choisie dans ses réglages.
- **Vérifier** : `node tests/verifier.js` (Node 18 ou plus récent).

Documentation complète (publication, utilisation, relecture du code) : [LISEZMOI.md](LISEZMOI.md).
