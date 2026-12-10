# Déploiement : calcul automatique de `related_colors` (Courrèges)

Ce document s'adresse à l'équipe qui installe le script sur un serveur du client.

## Ce que fait le script

Toutes les heures, le script relit dans Akeneo les modèles produits des familles qui contiennent l'attribut `related_colors`. Pour chaque sous-modèle couleur, il calcule la liste des codes articles des **autres** couleurs qui ont le même modèle matière, séparés par `;`. Il n'écrit que les valeurs qui ont changé, et rien d'autre.

Il passe uniquement par l'API REST d'Akeneo. Il n'a pas de base de données, n'expose aucun port et ne fait tourner aucun service en permanence.

---

## 1. Ce qu'il faut demander au client

| Besoin | Détail |
|---|---|
| **Serveur Linux avec cron** | N'importe quelle distribution, même une machine existante. Les besoins sont très faibles : quelques secondes de calcul par heure et quelques Mo de mémoire. |
| **Un compte utilisateur non-root** | C'est ce compte qui porte la crontab et les fichiers. Pour l'installation, il faut soit un accès SSH à ce compte, soit que l'équipe du client suive ce document. |
| **Node.js 18 ou plus récent** | À vérifier avec `node --version`. Aucun autre paquet n'est nécessaire, pas même de `npm install`. |
| **Accès HTTPS sortant** | Vers `https://<pim>.cloud.akeneo.com`, port 443. C'est à vérifier si leur pare-feu filtre les connexions sortantes. |
| **Une adresse e-mail d'alerte** | Cron y envoie un message **seulement en cas d'échec**. Il faut aussi que le serveur sache envoyer des e-mails : sinon, prévoir leur outil de supervision. |

## 2. Ce qu'il faut préparer dans Akeneo (PIM de production)

1. **Créer une connexion dédiée.** Dans Connexions, créez une connexion de type « Autre », nommée par exemple « Calcul related_colors ». Notez son identifiant client, son secret, son nom d'utilisateur et son mot de passe. Les modifications du script apparaîtront sous ce nom dans l'historique des produits.
2. **Vérifier le rôle de la connexion.** Il doit avoir accès à l'API web et autoriser :
   - la lecture des attributs et des familles, y compris les variantes de famille ;
   - la lecture et la modification des modèles produits.
3. **Vérifier le groupe d'utilisateurs de la connexion.** Il doit avoir le droit de **modification** sur les catégories qui contiennent les produits, ainsi que sur le groupe d'attributs de `related_colors`. Sans ce droit, l'écriture est refusée produit par produit et le script échoue.
4. **Vérifier où se trouve l'attribut.** Dans chaque variante de famille, `related_colors` doit être placé au **niveau du sous-modèle couleur** (niveau 1 d'une variante à 2 niveaux). Les variantes de famille qui ne respectent pas ce schéma sont listées par le script et ignorées.

## 3. Livraison

Depuis le dépôt Git, exportez uniquement ce dossier, sans le reste du dépôt :

```bash
git archive --format=tar.gz -o courreges-related-colors.tar.gz HEAD:courreges-related-colors
```

L'archive contient `related-colors.mjs`, `lib/`, `run.sh`, `.env.example`, le README, ce document et les tests. Elle ne contient **aucun accès** : le `.env` est créé directement sur le serveur.

## 4. Installation sur le serveur

Toutes ces commandes se lancent avec le compte dédié. Dans les exemples, le dossier est `/opt/courreges-related-colors`. N'importe quel dossier de ce compte convient, comme `~/courreges-related-colors`.

```bash
mkdir -p /opt/courreges-related-colors
tar -xzf courreges-related-colors.tar.gz -C /opt/courreges-related-colors
cd /opt/courreges-related-colors
chmod +x run.sh

cp .env.example .env
chmod 600 .env          # lisible par ce compte uniquement
nano .env               # renseigner les accès de PRODUCTION
```

Le fichier `.env` contient ces valeurs :

| Clé | Valeur |
|---|---|
| `PIM_HOST` | `https://<pim-production>.cloud.akeneo.com`. Attention à ne pas laisser l'adresse du sandbox. |
| `CLIENT_ID`, `CLIENT_SECRET`, `PIM_USERNAME`, `PASSWORD` | Les accès de la connexion créée à l'étape 2 |
| `ARTICLE_CODE_ATTRIBUTE` | Même valeur que celle validée sur le sandbox |
| `MODELE_MATIERE_ATTRIBUTE` | Même valeur que celle validée sur le sandbox |
| `FAMILIES` | **Vide**, pour traiter toutes les familles qui contiennent `related_colors` |

Si `node` n'est pas dans le `PATH` de cron, ce qui est fréquent avec nvm, repérez son chemin avec `command -v node`. Indiquez ensuite ce chemin dans la crontab avec `NODE=` (voir l'étape 6).

## 5. Premier lancement, à la main

```bash
cd /opt/courreges-related-colors
node related-colors.mjs            # SIMULATION : rien n'est écrit
```

Avant d'aller plus loin, contrôlez la sortie :
- le nombre de familles (21 attendues) ;
- la liste « Variantes de famille non traitées » ;
- les « Remarques » (codes articles absents) ;
- la liste « Valeurs qui seraient écrites ».

Si tout est correct, lancez l'écriture, puis une simulation de contrôle :

```bash
node related-colors.mjs --apply    # écriture
node related-colors.mjs            # contrôle : tout doit être « inchangé »
```

## 6. Planification (crontab)

Ouvrez la crontab avec `crontab -e`, sous le compte dédié, et ajoutez :

```cron
MAILTO=alerte@client.fr
# related_colors : recalcul toutes les heures, à la minute 5
5 * * * * /opt/courreges-related-colors/run.sh --apply
```

Pour indiquer le chemin de Node, écrivez plutôt `5 * * * * NODE=/chemin/vers/node /opt/courreges-related-colors/run.sh --apply`.

Le lanceur `run.sh` :
- **écrit tout dans `logs/related-colors.log`**, horodaté, avec une rotation à 5 Mo vers `related-colors.log.1` ;
- **ne produit aucune sortie quand tout va bien**, donc cron n'envoie aucun e-mail ;
- **affiche un résumé et les 40 dernières lignes en cas d'échec**, et cron les envoie à `MAILTO` ;
- **empêche deux exécutions en même temps** : si la précédente tourne encore, le passage est ignoré (cela nécessite `flock`, présent sur la plupart des distributions).

D'autres fréquences sont possibles : `5 2 * * *` pour une exécution chaque nuit à 2 h 05, `*/15 * * * *` pour une exécution toutes les 15 minutes.

## 7. Surveillance

```bash
tail -n 50 /opt/courreges-related-colors/logs/related-colors.log
```

Chaque exécution laisse dans le journal :
- la date de démarrage et le mode ;
- le nombre de familles et de sous-modèles traités ;
- les valeurs écrites (avant → après) ;
- les remarques ;
- une dernière ligne `----- fin, code de sortie N`.

Dans Akeneo, chaque modification apparaît dans l'historique du sous-modèle couleur, sous le nom de la connexion.

| Code de sortie | Signification | Que faire |
|---|---|---|
| `0` | OK, avec ou sans modifications | — |
| `1` | Erreur bloquante : réseau, accès refusé, attribut introuvable… Rien n'a été écrit. | Lire la ligne `ERREUR :` dans l'e-mail ou dans le journal. |
| `2` | Le script s'est exécuté, mais certaines valeurs n'ont pas pu être écrites : droits insuffisants sur un produit, ou valeur trop longue. | Corriger dans Akeneo les produits cités. Les autres produits ont bien été mis à jour. |

## 8. Mettre à jour le script

Remplacez les fichiers par une nouvelle archive. Le `.env` et le dossier `logs/` ne sont pas dans l'archive, ils sont donc conservés :

```bash
tar -xzf courreges-related-colors.tar.gz -C /opt/courreges-related-colors
```

## 9. Arrêter

- **Suspendre :** ouvrez `crontab -e` et commentez la ligne en ajoutant `#` au début.
- **Désinstaller :** supprimez la ligne de la crontab et le dossier, puis désactivez la connexion dans Akeneo.

Les valeurs déjà écrites dans `related_colors` restent en place : elles ne sont simplement plus recalculées.
