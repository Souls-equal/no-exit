# NO EXIT — Bloxd.io

Base de World Code pour un hôtel à anomalies, inspirée du principe de copie de chunks de Dungeon Break. Un shop gratuit s’ouvre à proximité du NPC de réception pour lancer une partie solo ou créer et rejoindre un groupe.

## Installer et tester

1. Dans un **monde de test**, copie [`world-code/worldCode.js`](world-code/worldCode.js), la version compressée prête à l’emploi, dans le World Code Bloxd (`F8`), puis sauvegarde.
2. À la connexion, le joueur arrive en `[16, 3, 3]`. Approche-toi à 4 blocs ou moins du NPC « Reception » à `[19.5, 3, 21.5]` pour ouvrir le shop automatiquement.
3. Dans le menu, choisis **Play solo**, ou crée un salon avec **Create a party**. Les autres joueurs du même lobby choisissent **Join a party** et le numéro du salon ; l’hôte lance la partie avec **Start party**.
4. Explorez la première salle, puis cliquez sur le bouton « anomalie » dans l'ascenseur de sortie ou sur « aucune anomalie » dans l'ascenseur d'entrée.

Les coordonnées et le comportement des boutons doivent encore être **validés en jeu**. Le code interprète chaque bouton comme un bloc cliquable aux coordonnées fournies ; aucun bloc ni aucun bâtiment n'est créé par le code. Si le NPC n'apparaît pas, vérifie les protections et la limite de mobs. Quitter ou demander un respawn retire le joueur de la partie ; elle continue pour les autres membres et se termine quand le dernier part. Les parties ne survivent pas à un redémarrage du World Code. Le shop et le multijoueur restent à valider dans Bloxd.

**Attention :** chaque partie écrase trois chunks entiers. Dans les lobbies autres que `no_exit-v1`, leur position est aléatoire dans la zone X/Z `[-100000, 100000]`, Y `[1000, 10000]`. Les chunks des modèles et ceux des autres parties actives sont évités, mais les constructions existantes et les anciennes parties **ne sont pas détectées**. Les copies ne sont pas effacées à la fin.

Dans le lobby `no_exit-v1`, les parties réutilisent toujours les **mêmes trois chunks**, autour du point `[4096, 1000, 4096]`, pour limiter le chargement du monde d'édition. Le point Y=1000 appartient au chunk dont la base est Y=992 ; la construction occupe donc Y=992 à 1023. Les trois chunks couvrent X=4032 à 4127 et Z=4096 à 4127 : **assure-toi que cette zone peut être écrasée** avant de lancer une partie. Le point est modifiable via `FIXED_TEST_ANCHOR` dans `src/worldCode.js` (puis `npm run build`). Les modèles configurés ne seront pas écrasés : une collision avec eux est refusée.

Dans ce lobby de test uniquement, **une seule partie peut être active à la fois**, pour éviter que les joueurs remplacent mutuellement leurs salles. Les autres joueurs sont invités à attendre ; la zone se libère à la fin de la partie ou à la déconnexion. Un groupe partage une seule partie et peut donc jouer ensemble dans cette zone fixe. Dans les autres lobbies, les parties solo et les groupes occupent des zones aléatoires distinctes.

## Shop et parties en groupe

À 4 blocs ou moins de **Reception** (distance en trois dimensions par rapport à sa position réelle), la catégorie **Play** du shop s’ouvre automatiquement. À plus de 4 blocs, le menu est fermé et les six éléments personnalisés sont supprimés pour ce joueur ; les actions reçues à distance sont ignorées. Si le joueur ferme lui-même le menu près du NPC, il peut cliquer sur celui-ci pour le rouvrir sans devoir ressortir. La fermeture ne supprime pas son salon d’attente.

Le code retire uniquement ses propres éléments de shop : Bloxd peut avoir d’autres éléments ou boutons natifs selon le mode de jeu, qui ne sont pas supprimables par cette fonction. L’apparence exacte du bouton de shop est à vérifier en jeu.

Ses boutons sont gratuits et utilisent les icônes Font Awesome demandées pour jouer en solo, créer, quitter et démarrer une party. Leur rendu est à vérifier en jeu :

- **Play solo** lance directement une partie individuelle.
- **Create a party** crée un salon d’attente nommé **Alice's Party** si l’hôte s’appelle Alice. Le nom suit le nouvel hôte en cas de transfert.
- **Join a party** permet de sélectionner un salon ouvert dans la liste. Si deux hôtes ont le même nom affiché, la sélection ambiguë est refusée. Les salons accueillent jusqu’à 16 joueurs (`MAX_PARTY_SIZE` dans le code). Les membres déjà présents reçoivent le pseudo du nouvel arrivant.
- L’hôte choisit **Start party** quand tout le monde est prêt. **Leave party** permet de quitter avant le lancement. Si l’hôte part, le premier joueur restant devient hôte.

On rejoint uniquement un salon **avant** le lancement, pas une partie déjà en cours. Les listes sont mises à jour dans les shops ouverts ; une sélection périmée est refusée. Chaque membre occupe la même zone et reçoit ses propres flèches et son tutoriel. Une réponse donnée par n’importe quel membre s’applique à tout le groupe : bonne réponse, tous passent à l’étage suivant ; mauvaise réponse ou échec de copie, tous retournent à l’accueil. Pendant le remplacement de la salle, tous attendent dans l’ascenseur d’entrée et les autres clics sont ignorés.

Si un joueur se déconnecte ou demande un respawn, il quitte seul la partie ; les autres continuent. La zone et le nettoyage de salle restent réservés jusqu’au départ du dernier joueur. Une seule zone partagée est réservée par groupe, même dans `no_exit-v1`.

## Présentation et records

- À la connexion, les options client configurent le respawn automatique immédiat, la lumière ambiante `#384A68`, le brouillard à `0.35`, 10 points de vie, désactivent le saut et masquent les coordonnées, l’inventaire et les nametags à travers les murs ; `auraPerLevel` est fixé à `0`.
- Après une bonne réponse, l’écran passe progressivement au noir en 1 seconde. La téléportation et le remplacement de la salle se font ensuite ; le noir est maintenu jusqu’à la fin de la copie vérifiée, puis disparaît progressivement en 1 seconde. En cas de sortie ou d’échec, la teinte est retirée.
- Le meilleur étage **effectivement atteint** est enregistré individuellement avec `api.setPlayerDbValue`, clé `noExitBestFloor` : la salle de référence vaut 0 et la suivante 1. En groupe, chaque membre obtient son propre record après confirmation de son arrivée. Une mauvaise réponse ou une copie/arrivée ratée ne valide pas l’étage suivant.
- Le classement natif du **lobby** affiche les joueurs présents et leurs records, avec `lobbyLeaderboardInfo` et `lobbyLeaderboardValues` comme dans Block Pirate. Les records sont persistants via la base Bloxd, mais ce tableau n’est pas un classement mondial des joueurs hors ligne.
- Si la base est momentanément indisponible, lecture, écriture et publication sont réessayées. Une ancienne valeur non lue n’est pas écrasée ; si la sauvegarde reste impossible au départ, elle est signalée dans les logs. Les options, le fondu, le classement et le respawn automatique doivent encore être testés en jeu.

## Modifier et générer le World Code

Le fichier lisible à modifier est [`src/worldCode.js`](src/worldCode.js). Ne modifie pas directement `world-code/worldCode.js` : il est généré et sera écrasé à la prochaine compilation.

```sh
npm ci             # une fois après le clonage
npm run build      # régénère world-code/worldCode.js
npm run check      # vérifie la génération et les tests
```

Après chaque modification de `onRoomEvent`, des modèles ou des messages dans `src/worldCode.js`, relance `npm run build`, puis copie à nouveau le fichier compressé dans Bloxd. Les noms des callbacks et de `onRoomEvent` sont conservés. La génération est vérifiée automatiquement, et les mêmes tests s'exécutent sur la source et sur le fichier compressé.

## Guide de bienvenue

Les messages et dialogues affichés aux joueurs sont en anglais.

À chaque nouvelle partie, « The Voice » présente les règles **en deux temps**, sans bloquer le jeu :

1. Quand le joueur entre dans la première salle, toujours normale, il est invité à en mémoriser les détails.
2. Quand il entre dans la salle suivante, il est invité à chercher ce qui a changé ou paraît étrange, puis à choisir le bon bouton.

Le tutoriel se lance individuellement environ 4 secondes après l’arrivée confirmée dans le couloir, pour les deux premières salles, sans attendre l’entrée dans leur chunk. Chaque étape ne se déclenche qu’une fois par partie ; une nouvelle partie les réactive. Une étape en attente ou affichée est annulée lors du passage à l’étage suivant, en cas de défaite ou de respawn. Si un guide est déjà affiché, le tutoriel attend sa fin ; `/guide` ou `/guide stop` annule une étape automatique encore en attente. Le joueur peut utiliser `/guide` pour relire toutes les consignes à tout moment ou `/guide stop` pour fermer le panneau. Comme les autres commandes World Code, celles-ci ne sont pas reçues en mode admin.

La voix utilise le préréglage natif `regular` de l’option `dialogue` de Bloxd. Il produit des sons synthétiques par syllabe pendant que les mots s’affichent ; ce n’est pas une voix humaine lisant les phrases. Le texte, le rythme (`GUIDE_LINE_MS`) et le préréglage (`GUIDE_VOICE`) sont modifiables dans `src/worldCode.js` ; relance ensuite `npm run build`. L'audibilité, la lisibilité et le rythme restent à vérifier dans Bloxd.

## Ambiance

- La réceptionniste affiche « Open game menu » quand on la vise ; l’interaction native ouvre le shop à portée (4 blocs maximum).
- À l’accueil, `Slow-Motion-Bensound` est sélectionnée avec l’option `music`, comme dans Dungeon Break. Pendant une partie (y compris le chargement), l’option est forcée à `null` environ toutes les 4 secondes. Au retour à l’accueil, le morceau revient ; sa lecture et sa répétition effectives restent à vérifier dans Bloxd.
- Une bonne réponse joue `suspenseRiser` pour chaque membre ; des sons inquiétants de la liste configurée sont tirés toutes les 30 à 65 secondes de jeu actif, au même moment pour le groupe.
- La salle centrale émet des particules tombantes uniquement près des joueurs présents dans ce chunk : une émission par groupe proche, toutes les 1,5 secondes, avec au maximum quatre émissions par partie. Pas de particules dans les ascenseurs ou au chargement.
- À partir de la salle 2, le narrateur commente parfois le numéro ou l’ambiance. Il attend qu’aucun guide ne soit ouvert pour chaque destinataire ; il ne coupe jamais le tutoriel ni `/guide`. Ses interventions sont espacées d’environ 41 à 83 secondes de jeu actif (fréquence augmentée d’un tiers) et s’interrompent à la transition ou à la sortie. Deux phrases identiques ne se suivent pas.
- Les sons, particules, libellés et dialogues reposent sur les API Bloxd ; leur rendu, leur volume, les noms des sons et les performances restent à vérifier en jeu.

## Coordonnées configurées

Les coordonnées de chunks ci-dessous sont celles des modèles originaux ; un chunk fait 32 × 32 × 32 blocs. La disposition des modèles est indépendante de celle de la partie : dans la copie, la salle est placée entre les deux couloirs.

| Élément | Coordonnées |
| --- | --- |
| Couloir / ascenseur d'entrée | chunk `[0, 1, 0]` |
| Salle normale | chunk `[1, 1, 0]` |
| Couloir / ascenseur de sortie | chunk `[-1, 1, 0]` |
| Salles alternatives | chunks `[2, 1, 0]` à `[29, 1, 0]` inclus |
| Apparition dans l'ascenseur | bloc `[29, 35, 17]` |
| Board du numéro d’étage | bloc `[1, 38, 16]` |
| Bouton « anomalie » (sortie) | bloc `[-29, 36, 18]` |
| Bouton « aucune anomalie » (entrée) | bloc `[28, 36, 14]` |

Dans chaque partie, en partant du chunk d'entrée et en avançant vers les X négatifs :

```text
entrée [0, 0, 0]  →  salle [-1, 0, 0]  →  sortie [-2, 0, 0]
```

Ces décalages sont des **chunks relatifs**, pas les coordonnées des modèles. La première salle est copiée depuis `[1, 1, 0]` ; aux étages suivants, la salle normale ou une anomalie est copiée au **même emplacement central**. Les deux couloirs restent en place. Les boutons et le spawn sont translatés selon leur propre chunk de destination, et le centre fourni à `onRoomEvent` est celui de la salle centrale. L'alignement réel des ouvertures et le sens de parcours doivent encore être vérifiés en jeu.

Le spawn et les boutons ne restent donc pas aux coordonnées du modèle original. Les salles alternatives doivent présenter des ouvertures compatibles avec la salle normale. Les **28 salles d'anomalies sont toutes actives** : chacune est une copie de la salle normale modifiée, parfois de façon subtile. Un chunk vide tiré ne peut pas être copié et renvoie le joueur à l'accueil.

### `copyChunk` : conversion des coordonnées

Les modèles sont renseignés en **coordonnées de chunks**, comme ci-dessus. La [documentation Bloxd de `copyChunk`](https://bloxd.io/docs/api-reference#copyChunk) indique toutefois que ses deux paramètres sont des **coordonnées de blocs situés dans les chunks**. Le code multiplie donc chaque coordonnée de chunk par 32 une seule fois : par exemple, `[-1, 1, 0]` devient `[-32, 32, 0]` pour l'appel à l'API. À confirmer par un essai dans le monde.

## Boucle actuelle

- Avec `useInventory: false`, un clic sur une porte classique commande manuellement ses deux moitiés : état ouvert/fermé, sans modifier `rot` pour éviter un double quart de tour, puis retour à la position initiale au clic suivant. Les sons positionnels `doorOpen-bloxd` et `doorClose` sont audibles à proximité. Les trappes restent exclues et les données de bloc sont conservées ; l’action native des portes est bloquée pour éviter une double interaction. Les collisions, les portes ouvertes et le tactile restent à vérifier en jeu.
- Les interactions alternatives avec les lits sont bloquées ; l’ouverture et la fermeture des trappes sont refusées via `onPlayerChangeBlock`, sans bloquer leur pose ou leur destruction, ni la Bedrock ou les autres blocs. La documentation Bloxd signale que certains comportements prédits par le client peuvent nécessiter un essai en jeu.
- Le PvP est désactivé dans tout le lobby : les dégâts causés par un joueur à un autre sont bloqués. Cela ne désactive pas les autres sources de dégâts.
- Deux indicateurs de direction personnels pointent vers le centre des boutons : rouge `#F4513B` pour signaler une anomalie et vert `#93EA61` pour indiquer qu’il n’y en a pas. Ils disparaissent à la fin de la partie. Bloxd les affiche comme des chevrons en bord d’écran ou des points quand la cible est visible.
- La board dans l’ascenseur d’entrée affiche `000` pour la salle de référence, puis `001`, `002`, etc. jusqu’à `999`, en taille 2. Sa position dans le modèle `[1, 38, 16]` est translatée vers chaque partie (dans `no_exit-v1` : `[4097, 998, 4112]`). Le numéro est mis à jour après la copie vérifiée ; les autres données de la board sont conservées. La mise à jour des données ne vérifie pas le nom du bloc : elle fonctionne notamment avec un `Noticeboard`. Vérifie qu’un panneau est bien présent à cet emplacement pour éviter d’écrire les données sur un autre bloc. En cas d’erreur de l’API de données, elle est journalisée et la partie continue. Au-delà de 999, l’affichage reste à `999` sans terminer la partie : les conditions de victoire restent à définir. La mise à jour réelle est à vérifier dans Bloxd.
- À l’arrivée de chaque étage, chaque joueur est orienté vers le couloir (`[-1, 0, 0]`) après sa téléportation ; la caméra reste ensuite libre. Une fois les copies prêtes, son arrivée dans l’un des trois chunks est vérifiée : si nécessaire, une deuxième tentative est faite après environ 400 ms. Si le joueur reste hors de la partie après environ 800 ms, il est renvoyé à l’accueil et retiré de la partie, sans interrompre les autres membres. Dès qu’il est arrivé, la vérification s’arrête ; les déplacements ne sont pas surveillés ensuite. Cette vérification ne remplace pas l’attente de chargement des chunks.
- La première salle est toujours normale. Une réponse valide prépare l'étage suivant et ramène le joueur dans le premier ascenseur ; seule la salle centrale est remplacée.
- Aux étages suivants : 42 % salle normale et 58 % salle alternative, tirée uniformément parmi les anomalies actives. Si la liste est vide, la salle normale est utilisée à chaque fois.
- La réponse est comparée au type de la salle. Une bonne réponse mène tout le groupe à l’étage suivant. Une mauvaise réponse termine la partie et renvoie tous les membres au spawn `[16, 3, 3]` ; ils peuvent recommencer depuis la réception. Les conditions de victoire restent à définir.
- Les chunks source et destination sont demandés via `getBlock` avant `copyChunk` ; `null` et `"Unloaded"` sont considérés comme indisponibles et les lectures sont réessayées. Le code cherche un bloc témoin dans le modèle, met temporairement le bloc correspondant à l'air **dans la destination**, puis attend et vérifie sa recopie. En cas de délai ou d’échec, `api.log` indique la phase et les coordonnées des chunks ; le temps limite concerne les phases bloquées, pas une recherche qui progresse. La recherche est limitée à 64 lectures par tick et ne modifie jamais les modèles. Une source vide ou une copie échouée renvoie à l'accueil. Une salle sans bloc solide ou contenant seulement des blocs qui changent spontanément n'est pas un modèle fiable.
- Les messages utilisent des segments stylés gris bleutés et blancs, sans préfixe textuel « NO EXIT ». Le NPC de réception est à 75 % de sa taille normale. L'apparence blanc/marron/gris de l'hôtel dépend des constructions.

## Programmer ses anomalies : `onRoomEvent`

Modifie la fonction `onRoomEvent` tout en haut de [`src/worldCode.js`](src/worldCode.js), puis lance `npm run build`. Elle est appelée **une fois pour chaque salle prête**, après la copie vérifiée, juste avant que la salle soit jouable, y compris pour la première salle. Au changement d’étage, les joueurs attendent dans l’ascenseur d’entrée pendant la copie. Elle est appelée une seule fois pour le groupe, et pas si la copie échoue ou si tous les joueurs quittent avant la fin du chargement.

```js
function onRoomEvent(roomId, roomNum, x, y, z, playerId) {
  api.log(roomId);       // "default" ou numéro d'anomalie
  api.log(roomNum);      // 0, 1, 2... ; la première salle est toujours 0
  api.log([x, y, z]);    // centre du chunk copié, à base Y + 4

  if (roomId === 2 && roomNum >= 1) {
    // Ton code pour l'anomalie 2, par exemple autour de [x, y, z].
  }
}
```

- `roomId` vaut `"default"` pour une salle normale, sinon le numéro **stable** du modèle : `2` pour `[2,1,0]`, …, `29` pour `[29,1,0]`. Il ne dépend pas de l'ordre du tirage.
- `roomNum` compte les salles de cette partie à partir de **0**. Le texte d'étage affiché au joueur commence lui aussi à 0.
- `x`, `y`, `z` sont des coordonnées de blocs **dans la copie de la partie**, et non dans les modèles. Plus précisément : origine du chunk de salle copiée + `[16, 4, 16]` ; aucune recherche automatique du sol n'est faite.
- `playerId` est le premier membre encore présent au moment de l’appel ; il peut changer si ce joueur quitte la partie. Il n’identifie donc pas tous les membres du groupe. Tu peux omettre cet argument dans ta fonction si tu n’en as pas besoin.
- La fonction est synchrone. Une exception est journalisée avec `api.log` sans arrêter la partie, mais ses éventuelles modifications déjà effectuées ne sont pas annulées. Pour nettoyer tes entités et effets, tu peux retourner une fonction comme expliqué ci-dessous.

### Nettoyer une anomalie

`onRoomEvent` peut retourner une **fonction de nettoyage**. Le moteur la garde pour cette salle et l'appelle une seule fois : avant son remplacement, ou lorsque la partie se termine (mauvaise réponse, départ du dernier membre ou fermeture normale du World Code). Chaque partie conserve son propre nettoyage.

Par exemple, pour faire apparaître un NPC dans l'anomalie 2 et le retirer ensuite :

```js
function onRoomEvent(roomId, roomNum, x, y, z, playerId) {
  if (roomId === 2) {
    const mobId = api.attemptSpawnMob("NPC", x, y, z, { name: "Anomaly" });

    // Le spawn peut échouer et renvoyer null.
    return () => {
      if (mobId != null) api.despawnMob(mobId);
    };
  }
}
```

Le nettoyage est facultatif : une salle qui ne retourne rien fonctionne comme avant. Pour plusieurs mobs ou effets, retourne une seule fonction qui les nettoie tous. Les erreurs synchrones dans cette fonction sont journalisées sans interrompre la partie. Si `onRoomEvent` échoue **avant de retourner** sa fonction, aucun nettoyage ne peut être enregistré : gère toi-même les ressources déjà créées dans ce cas. Une fermeture brutale du serveur ne garantit pas l'exécution de `onClose`.

La salle centrale est recopiée à chaque étage, mais les blocs modifiés ailleurs, les mobs et les effets ne sont pas nettoyés automatiquement : prévois leur suppression dans la fonction retournée. Pour les tâches différées, annule-les ou empêche-les d'agir après le nettoyage, afin qu'elles ne recréent pas une anomalie une fois la salle quittée.

Pour ajouter un modèle plus tard, ajoute dans `NO_EXIT.templates.anomalies` une entrée avec un `id` numérique unique et une `source` en blocs, par exemple `{ id: 30, source: chunkToBlock([30, 1, 0]) }`. Ne réutilise pas un identifiant déjà présent. Ces identifiants restent associés à leurs modèles même si la liste est réordonnée ou qu'une entrée est retirée.

## Vérifications locales

Avec Node.js et les dépendances installées via `npm ci`, `npm run check` vérifie que le fichier compressé est à jour, contrôle la syntaxe et exécute les tests sur les deux versions avec une API Bloxd simulée. Ces tests ne remplacent pas un essai en jeu.
