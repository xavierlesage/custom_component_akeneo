# Contrôle JSON des enregistrements d'entité référentielle (Akeneo SaaS)

Custom component (SDK script) affiché sous forme d'**onglet** dans la fiche d'un
enregistrement d'entité référentielle (`pim.reference-entity-record.tab`).

L'onglet sert à **saisir l'attribut `mode_expression`** avec un contrôle JSON :

- la zone de saisie est pré-remplie avec la valeur enregistrée, pour la locale et
  le canal sélectionnés dans le PIM si l'attribut en dépend ;
- **à la sortie du champ**, si le texte n'est pas vide, le JSON est contrôlé. En
  cas d'erreur, l'onglet affiche un picto danger rouge, la ligne, la colonne, un
  extrait avec un curseur `^` et une piste de correction (virgule en trop ou
  manquante, guillemets simples ou typographiques, clé sans guillemets,
  `True`/`None`, commentaire, antislash non échappé, clé en double, espace
  insécable, etc.) ;
- le bouton **Enregistrer** de l'onglet reste grisé tant que le JSON est
  invalide. Il enregistre la valeur via l'API, puis recharge la page pour que le
  formulaire d'enrichissement affiche la nouvelle valeur ;
- un texte vide est accepté : il supprime la valeur ;
- les valeurs des autres locales et canaux sont aussi contrôlées et affichées
  en lecture seule.

## Limites

- Une extension Akeneo SaaS ne peut ni lire ni contrôler les champs du
  formulaire d'enrichissement d'Akeneo : elle ne voit que son propre onglet.
  `mode_expression` reste donc modifiable sans contrôle dans le formulaire
  d'enrichissement. Il faut **demander aux utilisateurs de le saisir dans
  l'onglet « Contrôle JSON »**. Une valeur invalide enregistrée par l'autre voie
  est signalée dès l'ouverture de l'onglet.
- Enregistrer depuis l'onglet recharge la page : les modifications non
  enregistrées des autres attributs sont perdues. L'onglet affiche un
  avertissement à ce sujet.
- Aucune position d'extension n'existe sur la liste des enregistrements d'une
  entité référentielle. On ne peut donc pas y afficher de picto.

## Prérequis

- Node.js 22 ou plus.
- Une connexion API sur le PIM (client id / secret, utilisateur API), ou un App token.
- Les droits de gérer les extensions (Système > Extensions).

## Installation et déploiement

```bash
cd record-json-validator
make start        # installe, configure le .env, puis crée l'extension dans le PIM
```

Ensuite :

| Commande          | Effet                                                      |
|-------------------|------------------------------------------------------------|
| `make update-dev` | build de développement, puis envoi au PIM                  |
| `make watch`      | renvoi automatique au PIM à chaque sauvegarde de fichier   |
| `make update`     | build de production (minifié), puis envoi au PIM           |
| `npm test`        | tests unitaires du validateur                              |

Déploiement manuel possible : lancez `npm run build`, puis dans le PIM allez dans
**Système > Extensions > Créer**. Choisissez le type *SDK Script* et la position
*Reference Entity Record Tab*, puis téléversez `dist/record-json-validator.js`.

Le dossier `../common` (scripts de build et de déploiement) vient du dépôt
officiel [akeneo/extension-sdk](https://github.com/akeneo/extension-sdk).

## Attribut contrôlé

Le code de l'attribut est défini dans `src/config.ts` (`ATTRIBUTE_CODE`).

Conseil côté modélisation : `mode_expression` doit être un attribut **Texte**,
avec l'option *zone de texte* activée et l'*éditeur de texte riche* désactivé.
Sinon, le contenu est enregistré en HTML. Pensez aussi à augmenter le nombre
maximum de caractères si nécessaire.

## À vérifier au premier déploiement

Akeneo ne documente pas la forme exacte de `PIM.context` pour cette position.
`src/recordContext.ts` cherche donc les codes de l'entité et de l'enregistrement
sous plusieurs écritures possibles, puis se rabat sur l'URL de la page. Si
l'onglet affiche « Impossible de déterminer l'enregistrement affiché », il
affiche aussi le contexte reçu. Ajustez alors `fromContext()` en conséquence.

## Structure

```
src/
  main.tsx           point d'entrée (thème Akeneo Design System)
  App.tsx            interface de l'onglet
  jsonValidator.ts   parseur JSON strict, messages et indices en français
  checkRecord.ts     contrôle des valeurs enregistrées
  editing.ts         valeur éditée (locale / canal) et enregistrement
  recordContext.ts   identification de l'enregistrement courant
  config.ts          attribut contrôlé (mode_expression)
tests/               tests unitaires (node:test)
```
