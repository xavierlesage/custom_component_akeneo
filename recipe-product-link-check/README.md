# Contrôle des produits liés des recettes (Akeneo SaaS)

Custom component (SDK script) affiché dans le **panneau latéral** de la fiche
produit (position `pim.product.panel`).

Sur les produits de la famille **Recette**, il contrôle la colonne « Lien
produit » (`produit_lie`) de l'attribut tableau **Ingrédients**
(`ingredients`). Il signale chaque ligne dont le produit lié appartient à une
famille interdite :

- `specifique` (« Produit spécifique ») ;
- `recette` (« Recette »).

Les autres familles sont autorisées. Pour chaque ligne en erreur, le panneau
affiche un picto danger rouge, le numéro de ligne, l'ingrédient, le produit lié
(cliquable, pour l'ouvrir) et sa famille. Sur les autres familles de produits,
le panneau indique simplement que le contrôle ne s'applique pas.

## Limites

- **Contrôle après coup.** La fenêtre de sélection d'Akeneo ne peut pas être
  filtrée : ni la configuration de la colonne « Lien produit », ni une
  extension ne permettent de limiter les familles proposées. Le panneau
  contrôle donc la version **enregistrée** du produit. Après une modification,
  il faut enregistrer puis cliquer sur « Revérifier ».
- **Produits introuvables.** Un produit lié introuvable (supprimé, ou non
  visible avec les droits de l'utilisateur) n'est pas contrôlé ; leur nombre
  est indiqué sous la liste.

## État du sandbox au 10/12/2026

626 recettes, 3 168 liens produit : **57 liens vers `specifique`**, répartis
dans 51 recettes, et aucun vers `recette`.

## Configuration

Tout est dans `src/config.ts` : famille contrôlée (`RECIPE_FAMILY`), attribut
tableau et colonne (`TABLE_ATTRIBUTE`, `PRODUCT_LINK_COLUMN`), familles
interdites (`FORBIDDEN_FAMILIES`).

## Déploiement

```bash
cd recipe-product-link-check
cp ../ingredients-json-report/.env .env    # mêmes identifiants de connexion
sed -i '/^EXTENSION_UUID=/s/=.*/=/' .env    # chaque extension a son propre identifiant
make create     # première fois
make update     # mises à jour
npm test        # tests unitaires
```

## À vérifier au premier déploiement

- Le lien vers le produit lié navigue vers `#/enrich/product/<uuid>` (chemin
  donné par la documentation du SDK).
- Le panneau se charge à l'ouverture de la fiche. Après un enregistrement dans
  le formulaire, utilisez « Revérifier » si le panneau n'est pas rechargé.
