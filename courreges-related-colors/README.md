# Courrèges : calcul de `related_colors`

Ce script renseigne l'attribut `related_colors` de chaque **sous-modèle couleur**. La valeur est la liste des codes articles des **autres** sous-modèles couleur qui ont le même code modèle matière, séparés par `;`.

Ce n'est pas une extension UI : c'est un script Node lancé depuis un serveur, qui passe par l'API REST. Une règle IA ou une règle native ne peut pas faire ce calcul, car elle ne voit que le produit traité et ses ancêtres, jamais ses « frères ».

## Fonctionnement

1. Le script lit la définition de l'attribut cible : type, localisable ou scopable, longueur maximale (255 caractères pour un attribut texte).
2. Il retient les familles qui contiennent `related_colors`.
3. Pour chaque variante de famille, il vérifie où se trouve l'attribut. Seul le cas **niveau 1 d'une variante à 2 niveaux** (sous-modèle couleur, puis tailles) est traité. Les autres cas sont listés dans « Variantes de famille non traitées ».
4. Il lit les modèles produits de ces familles et regroupe les sous-modèles selon leur code modèle matière :
   - si `MODELE_MATIERE_ATTRIBUTE` est renseigné, sa valeur est lue sur le sous-modèle, sinon sur le modèle racine ; deux modèles racines avec le même code modèle matière forment alors un seul groupe ;
   - si ce paramètre est vide, le groupe est le modèle racine.
5. Pour chaque sous-modèle, il calcule la liste des autres codes articles du groupe, triée et sans doublon.
6. Il affiche dans la console chaque valeur à écrire (avant → après) et chaque remarque. Avec `--apply` seulement, il écrit les valeurs qui changent. L'historique des modifications se consulte dans Akeneo.

| Statut | Signification |
|---|---|
| à créer | `related_colors` est vide, une valeur sera écrite |
| à modifier | la valeur actuelle diffère de la valeur calculée |
| à vider | le sous-modèle est seul dans son groupe, mais `related_colors` contient une valeur |
| inchangé | la valeur est déjà correcte |
| ignoré | aucun code modèle matière n'a été trouvé |
| erreur | la valeur calculée dépasse la longueur maximale de l'attribut (elle ne sera pas écrite) |

## Utilisation

```bash
cp .env.example .env      # puis renseigner les accès API et les codes d'attributs
node related-colors.mjs   # SIMULATION : rien n'est écrit, les changements prévus sont affichés
node related-colors.mjs --apply   # écriture, seulement après validation du rapport
npm test                  # tests unitaires du calcul
```

Il faut Node 18 ou plus récent. Le script n'a aucune dépendance : pas de `npm install`.

Le jeton API est demandé à chaque exécution et reste en mémoire : rien n'est écrit dans `.env`. Le script peut être relancé sans risque, car il n'écrit que les différences. Il peut donc être planifié (cron) une fois validé : voir [DEPLOY.md](DEPLOY.md), qui utilise le lanceur `run.sh`.

Pour un premier essai, vous pouvez limiter le traitement à quelques familles avec `FAMILIES=code1,code2`.

## Paramètres (`.env`)

| Clé | Rôle | Valeur par défaut |
|---|---|---|
| `TARGET_ATTRIBUTE` | attribut à renseigner | `related_colors` |
| `ARTICLE_CODE_ATTRIBUTE` | attribut « code article » du sous-modèle | code du sous-modèle |
| `MODELE_MATIERE_ATTRIBUTE` | attribut qui regroupe les couleurs | code du modèle racine |
| `LOCALE` / `SCOPE` | à renseigner si les attributs sont localisables ou scopables | — |
| `SEPARATOR` | séparateur | `;` |
| `INCLUDE_SELF` | inclut aussi le code article du sous-modèle lui-même dans sa liste | `false` |
| `FAMILIES` | limite le traitement à certaines familles | toutes celles qui ont l'attribut |

## État (11/12/2026)

| Étape | Statut |
|---|---|
| Simulation sur la famille `body` (sandbox) | fait : 1 valeur corrigée avec `--apply` |
| Simulation sur les 21 familles (sandbox) | fait : 787 sous-modèles, 750 inchangés, 37 à écrire (que des ajouts), 0 remarque |
| Écriture sur les 21 familles (sandbox) | fait le 11/12 après GO client : 37 sous-modèles mis à jour, 0 échec ; la simulation relancée ensuite donne 787 inchangés |
| Mise en production | **à faire** : serveur du client + crontab horaire, voir [DEPLOY.md](DEPLOY.md) |

Les journaux de simulation transmis au client sont dans `logs/`, non versionné.
