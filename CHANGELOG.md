# Changelog

Toutes les évolutions notables du projet sont listées ici.
Format inspiré de [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/).

## [Non publié]

### Ajouté
- **Nouveau script `courreges-related-colors/` (PIM Courrèges)** : renseigne
  l'attribut `related_colors` de chaque sous-modèle couleur avec les codes
  articles des autres couleurs du même code modèle matière, séparés par `;`.
  Script Node lancé depuis un serveur (API REST), pas une extension UI : une
  règle IA ou une règle native ne voit que le produit traité et ses ancêtres,
  jamais ses « frères ».
  - Mode simulation par défaut ; écriture uniquement avec `--apply`, et
    seulement pour les valeurs qui changent. Chaque valeur écrite (avant →
    après) et chaque remarque sont affichées dans la console. Le rapport CSV
    du début a été retiré : l'historique des modifications est dans Akeneo.
  - Familles retenues automatiquement : celles qui contiennent `related_colors`
    (21 attendues). Seules les variantes où l'attribut est au niveau 1 d'une
    variante à 2 niveaux sont traitées ; les autres sont signalées.
  - Codes d'attributs (code article, modèle matière) à confirmer dans `.env`.
  - Une valeur actuelle qui contient les mêmes codes dans un autre ordre est
    considérée comme inchangée : pas de réécriture inutile.
  - Déploiement sur un serveur du client : `DEPLOY.md` (prérequis à demander,
    préparation Akeneo, installation, crontab horaire, surveillance, codes de
    sortie) et lanceur `run.sh` (verrou, journal `logs/` horodaté avec
    rotation, e-mail cron uniquement en cas d'échec).
  - Le script fonctionne dès Node 18. Une erreur bloquante (réseau, accès)
    affiche un message lisible et sort avec le code 1 ; une valeur non écrite
    sort avec le code 2.
  - Vérifié avec 7 tests unitaires et sur une fausse API Akeneo locale.
    Simulation sur le PIM Courrèges, famille `body` : 13 sous-modèles en
    8 groupes, aucun code article manquant, 1 couleur réellement absente
    d'une liste (`225JBD131JS02200079`), corrigée avec `--apply` sur `body`.
  - Simulation sur les 21 familles du sandbox Courrèges (10/12/2026) :
    787 sous-modèles couleur en 463 groupes, 750 inchangés, 37 à écrire
    (31 à modifier, 6 à créer, uniquement des ajouts) dans 9 modèles matière,
    aucune remarque ni variante écartée ; 6 s, 36 appels API. Journal transmis
    au client (`logs/`, non versionné).
  - Écriture sur les 21 familles du sandbox après GO client (11/12/2026) :
    simulation de contrôle identique à celle du 10/12, puis `--apply` :
    37 sous-modèles mis à jour, 0 échec. Une simulation relancée ensuite
    donne 787 inchangés.
- `CHANGELOG.md` : ce fichier.
- **Nouvelle extension `recipe-product-link-check/`** : panneau latéral de la
  fiche produit (position `pim.product.panel`). Sur les produits de la famille
  `recette`, il contrôle la colonne `produit_lie` (type « Lien produit ») de
  l'attribut tableau `ingredients`, et signale en rouge chaque ligne dont le
  produit lié appartient à une famille interdite (`specifique`, `recette`).
  Affiche le numéro de ligne, l'ingrédient, le produit lié (cliquable) et sa
  famille. Bouton « Revérifier ».
  - Choix de l'option « contrôle après coup » : la fenêtre de sélection
    d'Akeneo ne peut pas être filtrée par famille, ni par configuration de la
    colonne, ni par une extension.
  - Vérifié sur les données du sandbox : 626 recettes, 3 168 liens, dont
    57 vers `specifique` dans 51 recettes.
  - Créée sur le PIM sandbox (UUID `b193b8f9-…`), visible uniquement par
    l'intégrateur (Filter by users) tant que le client n'est pas prévenu.

- **Onglet « Suivi des incohérences » : section « Ingrédients et étapes ».**
  Compare le tableau général `ingredients` aux tableaux des étapes
  `etape_1_ingredients` … `etape_10_ingredients`, sur la colonne
  `nom_ingredient`. Signale les ingrédients du tableau général utilisés dans
  aucune étape (avec leurs lignes) et les ingrédients cités dans une étape mais
  absents du tableau général (avec les étapes). Libellés des ingrédients lus
  dans l'entité référentielle. Résumé du nombre total d'incohérences en haut de
  l'onglet. Vérifié sur le sandbox : 16 recettes en écart sur 626 (18 + 7
  ingrédients). Déployé sur le sandbox.

- **Onglet « Suivi des incohérences » : section « Alerte sur produits
  désactivés ».** Liste les lignes du tableau `ingredients` dont le produit lié
  est désactivé dans le PIM (comptées dans le résumé d'incohérences). Le
  statut activé / désactivé est chargé avec les produits liés, sans appel API
  supplémentaire. Vérifié sur le sandbox : 150 liens vers 55 produits
  désactivés, dans 134 recettes (ex. « Carry de poulet », ligne 13). Déployé
  sur le sandbox.
- **Dashboard incohérences : section « Recettes : produits liés
  désactivés »** et 4ᵉ chiffre clé, avec le même contrôle que l'onglet.
  Vérifié sur le sandbox : 233 incohérences au total (1 + 25 + 57 + 150).
  Déployé sur le sandbox.

### Modifié
- **« Ingrédients : JSON invalides » devient « Dashboard incohérences »**, la
  vue synthétique de toutes les erreurs du PIM. Dossier renommé
  `ingredients-json-report/` → `inconsistencies-dashboard/` ; même extension
  dans le PIM (identifiant interne `ingredients_json_report` conservé, avec ses
  réglages de visibilité). Trois sections, précédées d'un résumé et de trois
  chiffres clés cliquables :
  - JSON `mode_expression` mal formés (ingrédients) ;
  - recettes : ingrédients non cités dans les étapes, ou cités dans une étape
    mais inconnus du tableau général ;
  - recettes : produits liés d'une famille interdite (`specifique`, `recette`).
  Les contrôles sont importés des deux autres extensions, pas réécrits.
  Vérifié sur le sandbox : 83 incohérences (1 + 25 + 57), 31 appels API,
  ~10 s. Déployé sur le sandbox.
- `recipe-product-link-check` : renommée « Suivi des incohérences » et
  déplacée du panneau latéral (`pim.product.panel`, où Akeneo affichait le
  titre générique « Extension Panel ») vers un onglet du menu de gauche de la
  fiche produit (`pim.product.tab`). Déployé sur le sandbox.
- `common/update-extension.mjs` : la mise à jour conserve désormais les
  restrictions de visibilité (e-mails, groupes d'utilisateurs) réglées dans le
  PIM, et vérifie après coup qu'elles n'ont pas changé. Le script du SDK les
  aurait effacées, rendant l'extension visible par tous.

### Corrigé
- **Tableau de bord : seuls les 100 premiers ingrédients étaient analysés.**
  Le lien vers la page suivante transmis par le SDK n'était pas reconnu, et la
  lecture s'arrêtait à la première page. Un JSON invalide plus loin dans la
  liste (ex. `brocoli`, 8e page) n'apparaissait donc pas. La pagination
  accepte maintenant toutes les formes du lien « next » et, à défaut, utilise
  le code du dernier enregistrement comme curseur (`search_after`). Vérifié
  sur le PIM sandbox : 823 ingrédients lus, `brocoli` détecté.

### Déploiement
- Les deux extensions ont été créées sur le PIM sandbox
  (`prosol-sandbox.cloud.akeneo.com`).
- Code de l'entité confirmé : `ingredients` (823 enregistrements, dont 748
  avec `mode_expression` renseigné).
- La correction de pagination est en ligne sur le sandbox. Validé dans le
  PIM : le tableau de bord affiche bien `brocoli` avec son JSON mal formé.
- `make update` était d'abord refusé (403 « You are not allowed to access the
  web API ») : le compte API pouvait créer une extension mais pas la modifier.
  Résolu en ajoutant la permission sur les UI extensions au rôle de
  l'utilisateur de la connexion (Système → Rôles → Permissions Web API).
  Après un changement de permissions, il faut un jeton neuf : vider
  `API_TOKEN`, `REFRESH_TOKEN` et `TOKEN_CREATED_AT` dans le `.env`, puis
  relancer `make update`.

## [0.1.0] - 2026-12-10

Première version : deux extensions Akeneo SaaS (SDK scripts) pour fiabiliser
l'attribut JSON `mode_expression` de l'entité référentielle des ingrédients.

### Ajouté

#### Onglet « Contrôle JSON » (`record-json-validator/`)
- Onglet affiché dans la fiche d'un enregistrement d'entité référentielle
  (position `pim.reference-entity-record.tab`).
- Zone de saisie de `mode_expression`, pré-remplie avec la valeur enregistrée.
  Si l'attribut dépend de la locale ou du canal, c'est la valeur de ceux
  sélectionnés dans le PIM.
- **Contrôle du JSON à la sortie du champ**, quand le texte n'est pas vide.
  La valeur déjà enregistrée est contrôlée dès l'ouverture de l'onglet.
- Affichage des erreurs : picto danger rouge, ligne, colonne, extrait avec
  curseur `^`, et piste de correction en français.
- Bouton **Enregistrer** grisé tant que le JSON est invalide. Il n'envoie que
  `mode_expression` au PIM via l'API, affiche le message du PIM en cas de
  refus, puis recharge la page.
- Texte vide accepté : il supprime la valeur.
- Bouton « Annuler les modifications ».
- Contrôle en lecture seule des valeurs des autres locales et canaux.

#### Tableau de bord « Ingrédients : JSON invalides » (`ingredients-json-report/`)
- Page dans le menu **Activité** du PIM (position `pim.activity.navigation.tab`).
- Lecture de tous les ingrédients (pagination de l'API, 100 par page) avec
  compteur de progression.
- Liste des ingrédients dont `mode_expression` est mal formé : picto danger
  rouge, libellé et code, locale et canal, erreur avec ligne et colonne.
- Clic sur une ligne : ouverture de la fiche de l'ingrédient.
- Résumé (nombre en erreur sur le total) et bouton « Relancer l'analyse ».
- Même contrôle que l'onglet : le code du validateur est partagé.

#### Validateur JSON (`record-json-validator/src/jsonValidator.ts`)
- Parseur JSON strict, indépendant du navigateur, qui donne la position exacte
  de l'erreur.
- Détection des fautes de frappe courantes : virgule en trop ou manquante,
  guillemets simples ou typographiques, clé sans guillemets, `True` / `None` /
  `undefined`, `=` au lieu de `:`, `;` au lieu de `,`, commentaires, antislash
  non échappé, zéro en tête, virgule décimale, clé en double, accolade ou
  crochet en trop ou mal fermé, chaîne non terminée, espace insécable, BOM.

#### Outillage
- Dossier `common/` : scripts de build et de déploiement repris du SDK officiel
  [akeneo/extension-sdk](https://github.com/akeneo/extension-sdk).
- Commandes `make start`, `make update`, `make watch` dans chaque extension.
- 49 tests unitaires (`npm test`) : 45 pour l'onglet, 4 pour le tableau de bord.
- README à la racine et dans chaque extension (installation, déploiement,
  limites).
- Dépôt GitHub : https://github.com/xavierlesage/custom_component_akeneo

### Historique des choix (pendant le développement)

Ces étapes ont eu lieu avant le premier commit ; elles expliquent la forme
finale.

1. **Contrôle après enregistrement.** La première version contrôlait les
   attributs listés dans les *custom variables* de l'extension, ou détectait
   automatiquement les textes commençant par `{` ou `[`, sur la version
   enregistrée (bouton « Revérifier »). Elle proposait aussi une zone
   « Tester un texte ».
2. **Restriction à `mode_expression`.** Les custom variables et la détection
   automatique ont été supprimées : seul `mode_expression` est contrôlé
   (constante `ATTRIBUTE_CODE` dans `src/config.ts`).
3. **Contrôle à la sortie du champ (option 1 retenue).** Contrôler après
   l'enregistrement n'étant pas pertinent, la saisie se fait désormais dans
   l'onglet, avec contrôle à la sortie du champ et enregistrement bloqué si le
   JSON est invalide. La zone « Tester un texte » et le bouton « Revérifier »
   ont été retirés.
4. **Tableau de bord.** Il remplace le picto demandé dans la liste des
   ingrédients, impossible à afficher à cet endroit (voir ci-dessous).

### Limites connues
- **Formulaire d'enrichissement Akeneo :** une extension SaaS ne peut ni lire
  ni contrôler ses champs. `mode_expression` y reste modifiable sans contrôle ;
  il faut le saisir dans l'onglet « Contrôle JSON ». Une valeur invalide
  enregistrée par l'autre voie est signalée dans l'onglet et dans le tableau
  de bord.
- **Bouton « Enregistrer » natif :** une extension ne peut pas le bloquer.
- **Liste des enregistrements :** aucune position d'extension n'existe sur cet
  écran, d'où le tableau de bord à la place d'un picto par ligne.
- **Rechargement après enregistrement :** enregistrer depuis l'onglet recharge
  la page, donc les modifications non enregistrées des autres attributs sont
  perdues. Un avertissement l'indique dans l'onglet.

### À vérifier au premier déploiement
- Le contexte transmis par Akeneo à l'onglet, non documenté :
  `record-json-validator/src/recordContext.ts` teste plusieurs formats, puis
  lit l'URL de la page.
- Le code de l'entité : `ingredients` est supposé, voir
  `ingredients-json-report/src/config.ts`.
- Le lien vers la fiche depuis le tableau de bord :
  `#/reference-entity/<entité>/record/<code>/enrich`, voir `recordPath()` dans
  `ingredients-json-report/src/report.ts`.
