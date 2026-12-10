# Ingrédients : JSON invalides (tableau de bord Akeneo SaaS)

Custom component (SDK script) affiché dans le menu **Activité** du PIM
(position `pim.activity.navigation.tab`).

Il parcourt tous les enregistrements de l'entité référentielle `ingredients` et
liste ceux dont l'attribut `mode_expression` contient un JSON mal formé. Pour
chaque valeur fautive (par locale et canal), il affiche :

- un picto danger rouge ;
- le libellé et le code de l'ingrédient ;
- la locale et le canal concernés ;
- l'erreur, avec sa ligne et sa colonne.

Un clic sur une ligne ouvre la fiche de l'ingrédient. On corrige ensuite le
JSON dans l'onglet « Contrôle JSON » (projet `../record-json-validator`).

Le contrôle est exactement le même que dans l'onglet : le code est importé
depuis `../record-json-validator/src`. Les valeurs vides ne sont pas signalées.

## Pourquoi pas un picto directement dans la liste des ingrédients ?

Akeneo SaaS ne propose aucune position d'extension sur l'écran qui liste les
enregistrements d'une entité référentielle. Ce tableau de bord en tient lieu.

## Configuration

Dans `src/config.ts` :

- `REFERENCE_ENTITY_CODE` : code de l'entité, `ingredients` par défaut. À
  vérifier dans *Entités > Ingrédients > Propriétés*.
- Le code de l'attribut contrôlé vient de `../record-json-validator/src/config.ts`.

## Déploiement

```bash
cd ingredients-json-report
make start      # première fois : configure le .env et crée l'extension
make update     # mises à jour
npm test        # tests unitaires
```

## À vérifier au premier déploiement

- **Le lien vers la fiche** : le composant navigue vers
  `#/reference-entity/<entité>/record/<code>/enrich`. Si le clic n'ouvre pas la
  bonne page, comparez avec l'URL affichée quand vous ouvrez un ingrédient à la
  main, puis ajustez `recordPath()` dans `src/report.ts`.
- **Le temps d'analyse** : l'API renvoie 100 enregistrements par page. Quelques
  milliers d'ingrédients se lisent en quelques secondes ; au-delà, l'analyse
  prend plus de temps.
