# Suivi des incohérences des recettes (Akeneo SaaS)

Custom component (SDK script) affiché comme **onglet « Suivi des
incohérences »** dans le menu de gauche de la fiche produit (position
`pim.product.tab`).

Sur les produits de la famille **Recette**, l'onglet affiche un résumé
(nombre d'incohérences), puis deux sections.

### 1. Produits liés aux ingrédients

Contrôle de la colonne « Lien produit » (`produit_lie`) de l'attribut tableau
**Ingrédients** (`ingredients`). Chaque ligne dont le produit lié appartient à
une famille interdite est signalée :

- `specifique` (« Produit spécifique ») ;
- `recette` (« Recette »).

Les autres familles sont autorisées. Pour chaque ligne en erreur : picto danger
rouge, numéro de ligne, ingrédient, produit lié (cliquable, pour l'ouvrir) et
sa famille.

### 2. Alerte sur produits désactivés

Signale chaque ligne du tableau **Ingrédients** dont le produit lié
(`produit_lie`) est **désactivé** dans le PIM : numéro de ligne, ingrédient et
produit lié (cliquable). À corriger en remplaçant le produit lié, ou en
réactivant le produit. Les modèles de produit, qui n'ont pas de statut
activé / désactivé, ne sont pas concernés.

### 3. Ingrédients et étapes

Comparaison entre le tableau général `ingredients` et les tableaux des étapes
`etape_1_ingredients` … `etape_10_ingredients`. Un ingrédient est identifié
par la colonne `nom_ingredient` (code de l'enregistrement dans l'entité
Ingrédients), présente dans tous ces tableaux. Deux cas sont signalés :

- **ingrédient du tableau général utilisé dans aucune étape** (avec ses numéros
  de ligne) ;
- **ingrédient cité dans une étape mais absent du tableau général** (avec les
  numéros d'étape).

Les ingrédients sont affichés avec leur libellé (« Sel et poivre » plutôt que
le code « 138 »). Si aucune étape n'est renseignée, un avertissement remplace
la comparaison.

Sur les autres familles de produits, l'onglet indique simplement que le
contrôle ne s'applique pas.

## Limites

- **Contrôle après coup.** La fenêtre de sélection d'Akeneo ne peut pas être
  filtrée : ni la configuration de la colonne « Lien produit », ni une
  extension ne permettent de limiter les familles proposées.
  L'onglet contrôle donc la version **enregistrée** du produit. Après une modification,
  il faut enregistrer puis cliquer sur « Revérifier ».
- **Produits introuvables.** Un produit lié introuvable (supprimé, ou non
  visible avec les droits de l'utilisateur) n'est pas contrôlé ; leur nombre
  est indiqué sous la liste.

## État du sandbox au 10/12/2026

626 recettes :

- 3 168 liens produit, dont **57 vers `specifique`** dans 51 recettes, et aucun
  vers `recette` ;
- **150 liens vers un produit désactivé** dans 134 recettes (55 produits
  désactivés sur les 612 produits liés distincts) ;
- **16 recettes** dont les étapes ne correspondent pas au tableau général :
  18 ingrédients utilisés dans aucune étape, 7 ingrédients cités dans une étape
  mais absents du tableau général. Il s'agit souvent d'ingrédients proches
  (ex. « Sel et poivre » dans le tableau général, « Poivre » à l'étape 1 ;
  « Citron » / « Citron jaune »).

## Configuration

Tout est dans `src/config.ts` : famille contrôlée (`RECIPE_FAMILY`), attribut
tableau et colonne (`TABLE_ATTRIBUTE`, `PRODUCT_LINK_COLUMN`), familles
interdites (`FORBIDDEN_FAMILIES`), colonne d'identification des ingrédients
(`INGREDIENT_COLUMN`), entité des ingrédients (`INGREDIENTS_ENTITY`) et
attributs des étapes (`STEP_ATTRIBUTES`).

## Déploiement

```bash
cd recipe-product-link-check
cp ../inconsistencies-dashboard/.env .env     # mêmes identifiants de connexion
sed -i '/^EXTENSION_UUID=/s/=.*/=/' .env    # chaque extension a son propre identifiant
make create     # première fois
make update     # mises à jour
npm test        # tests unitaires
```

## À vérifier au premier déploiement

- Le lien vers le produit lié navigue vers `#/enrich/product/<uuid>` (chemin
  donné par la documentation du SDK).
- Après un enregistrement dans le formulaire, utilisez « Revérifier » si
  l'onglet n'est pas rechargé.
- Position de l'onglet dans le menu : la documentation Akeneo ne dit pas où
  les onglets d'extension se placent par rapport aux onglets natifs ; le poids
  (`weight`) ne règle l'ordre qu'entre extensions.
