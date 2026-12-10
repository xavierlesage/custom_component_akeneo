# Custom components Akeneo : contrôles des ingrédients et des recettes

Extensions Akeneo SaaS (SDK scripts) pour fiabiliser les ingrédients et les
recettes :

| Dossier | Position | Rôle |
|---|---|---|
| [`record-json-validator/`](record-json-validator/README.md) | Onglet de la fiche d'un enregistrement | Saisie de `mode_expression`, avec contrôle du JSON à la sortie du champ et enregistrement bloqué si le JSON est mal formé |
| [`inconsistencies-dashboard/`](inconsistencies-dashboard/README.md) | Menu Activité | « Dashboard incohérences » : vue synthétique de toutes les erreurs du PIM (JSON mal formés, écarts ingrédients / étapes, produits de famille interdite, produits désactivés), avec un lien vers chaque élément |
| [`recipe-product-link-check/`](recipe-product-link-check/README.md) | Onglet « Suivi des incohérences » de la fiche produit | Sur les recettes : signale les ingrédients liés à un produit des familles interdites (`specifique`, `recette`) ou désactivé, et les écarts entre le tableau général des ingrédients et les étapes |
| `common/` | — | Scripts de build et de déploiement issus de [akeneo/extension-sdk](https://github.com/akeneo/extension-sdk) |

Chaque extension se déploie séparément depuis son dossier (`make start` la
première fois, puis `make update`). Voir le README de chaque dossier.
