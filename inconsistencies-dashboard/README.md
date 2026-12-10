# Dashboard incohérences (Akeneo SaaS)

Custom component (SDK script) affiché dans le menu **Activité** du PIM
(position `pim.activity.navigation.tab`). C'est la **vue synthétique de toutes
les incohérences du PIM** ; il remplace l'ancien tableau de bord
« Ingrédients : JSON invalides » (même extension dans le PIM, renommée).

## Contenu

En haut : un résumé (nombre total d'incohérences, ingrédients et recettes à
corriger) et quatre chiffres clés cliquables, qui mènent chacun à sa section.

| Section | Contrôle | Corriger dans |
|---|---|---|
| Ingrédients : JSON mal formé | `mode_expression` des enregistrements de l'entité `ingredients` | onglet « Contrôle JSON » de l'ingrédient |
| Recettes : ingrédients non cités ou inconnus dans les étapes | tableau général `ingredients` comparé aux tableaux `etape_1_ingredients` … `etape_10_ingredients` (colonne `nom_ingredient`) | fiche de la recette, onglet « Suivi des incohérences » |
| Recettes : produits de famille interdite | colonne `produit_lie` du tableau `ingredients`, familles `specifique` et `recette` | fiche de la recette, onglet « Suivi des incohérences » |
| Recettes : produits liés désactivés | colonne `produit_lie` du tableau `ingredients`, produits désactivés dans le PIM | fiche de la recette (remplacer le produit), ou réactiver le produit |

Chaque ligne en erreur porte un picto danger rouge ; un clic ouvre
l'ingrédient ou la recette concernés. Bouton « Relancer l'analyse » en haut.

Les contrôles ne sont pas réécrits : le tableau de bord importe ceux des
autres extensions (`../record-json-validator/src` et
`../recipe-product-link-check/src`), y compris leurs réglages. Le tableau de
bord et les onglets affichent donc toujours les mêmes erreurs.

## Données lues

- tous les enregistrements de l'entité `ingredients` (100 par page) ;
- tous les produits de la famille `recette` (100 par page) ;
- la famille et le libellé de chaque produit lié aux recettes (par lots de 100).

Sur le sandbox (823 ingrédients, 626 recettes) : 31 appels API, une dizaine de
secondes.

## État du sandbox au 10/12/2026

233 incohérences : 1 JSON mal formé (Brocoli), 25 écarts ingrédients / étapes
(18 non cités, 7 inconnus), 57 produits de la famille `specifique`, 150 liens
vers un produit désactivé (134 recettes).

## Configuration

`src/config.ts` : code de l'entité des ingrédients. Les autres réglages
viennent des deux autres extensions (`record-json-validator/src/config.ts`,
`recipe-product-link-check/src/config.ts`).

## Déploiement

```bash
cd inconsistencies-dashboard
make update     # mises à jour (l'extension existe déjà dans le PIM)
npm test        # tests unitaires
```

L'identifiant interne de l'extension dans le PIM reste
`ingredients_json_report` (seul le libellé affiché a changé), pour conserver la
même extension et ses réglages de visibilité.

## À vérifier

- Les liens d'ouverture : `#/reference-entity/<entité>/record/<code>/enrich`
  pour un ingrédient, `#/enrich/product/<uuid>` pour une recette.
