# Custom components Akeneo : contrôle JSON des ingrédients

Deux extensions Akeneo SaaS (SDK scripts) autour de l'attribut `mode_expression`
de l'entité référentielle des ingrédients :

| Dossier | Position | Rôle |
|---|---|---|
| [`record-json-validator/`](record-json-validator/README.md) | Onglet de la fiche d'un enregistrement | Saisie de `mode_expression`, avec contrôle du JSON à la sortie du champ et enregistrement bloqué si le JSON est mal formé |
| [`ingredients-json-report/`](ingredients-json-report/README.md) | Menu Activité | Liste de tous les ingrédients dont le JSON est mal formé, avec un lien vers chaque fiche |
| `common/` | — | Scripts de build et de déploiement issus de [akeneo/extension-sdk](https://github.com/akeneo/extension-sdk) |

Chaque extension se déploie séparément depuis son dossier (`make start` la
première fois, puis `make update`). Voir le README de chaque dossier.
