# NO EXIT — Bloxd.io

Base de World Code pour un hôtel à anomalies, inspirée du principe de copie de chunks de Dungeon Break. Chaque joueur lance sa propre partie en cliquant sur la réception.

## Installer et tester

1. Dans un **monde de test**, copie [`world-code/worldCode.js`](world-code/worldCode.js) dans le World Code Bloxd (`F8`), puis sauvegarde.
2. À la connexion, le joueur arrive en `[16, 3, 3]`. Clique sur le NPC « NO EXIT | Réception » à `[19.5, 3, 21.5]`, créé par le code.
3. Explore la première salle, puis clique sur le bouton « anomalie » dans l'ascenseur d'entrée ou sur le bouton « aucune anomalie » dans l'ascenseur de sortie.

Les coordonnées et le comportement des boutons doivent encore être **validés en jeu**. Le code interprète chaque bouton comme un bloc cliquable aux coordonnées fournies ; aucun bloc ni aucun bâtiment n'est créé par le code. Si le NPC n'apparaît pas, vérifie les protections et la limite de mobs. Quitter ou mourir termine la partie. Les parties ne survivent pas à un redémarrage du World Code.

**Attention :** chaque partie écrase trois chunks entiers à des positions aléatoires dans la zone X/Z `[-100000, 100000]`, Y `[1000, 10000]`. Les chunks des modèles et ceux des autres parties actives sont évités, mais les constructions existantes et les anciennes parties **ne sont pas détectées**. Assure-toi que cette zone peut être écrasée. Les copies ne sont pas effacées à la fin.

## Coordonnées configurées

Les coordonnées de chunks ci-dessous sont celles des modèles originaux ; un chunk fait 32 × 32 × 32 blocs. La disposition relative des trois chunks est conservée dans chaque partie.

| Élément | Coordonnées |
| --- | --- |
| Couloir / ascenseur d'entrée | chunk `[0, 1, 0]` |
| Salle normale | chunk `[1, 1, 0]` |
| Couloir / ascenseur de sortie | chunk `[-1, 1, 0]` |
| Salles alternatives | chunks `[2, 1, 0]` à `[29, 1, 0]` inclus |
| Apparition dans l'ascenseur | bloc `[29, 35, 17]` |
| Bouton « anomalie » | bloc `[28, 36, 14]` |
| Bouton « aucune anomalie » | bloc `[-29, 36, 18]` |

Le spawn et les boutons sont translatés par rapport au nouveau chunk d'entrée ; ils ne restent donc pas aux coordonnées du modèle original. Les salles alternatives doivent présenter des ouvertures compatibles avec la salle normale. Les **28 salles d'anomalies sont toutes actives** : chacune est une copie de la salle normale modifiée, parfois de façon subtile. Un chunk vide tiré ne peut pas être copié et renvoie le joueur à l'accueil.

### `copyChunk` : conversion des coordonnées

Les modèles sont renseignés en **coordonnées de chunks**, comme ci-dessus. La [documentation Bloxd de `copyChunk`](https://bloxd.io/docs/api-reference#copyChunk) indique toutefois que ses deux paramètres sont des **coordonnées de blocs situés dans les chunks**. Le code multiplie donc chaque coordonnée de chunk par 32 une seule fois : par exemple, `[-1, 1, 0]` devient `[-32, 32, 0]` pour l'appel à l'API. À confirmer par un essai dans le monde.

## Boucle actuelle

- La première salle est toujours normale. Une réponse valide prépare l'étage suivant et ramène le joueur dans le premier ascenseur ; seule la salle centrale est remplacée.
- Aux étages suivants : 34 % salle normale et 66 % salle alternative, tirée uniformément parmi les anomalies actives. Si la liste est vide, la salle normale est utilisée à chaque fois.
- La réponse est comparée au type de la salle. Une bonne réponse mène à l’étage suivant. Une mauvaise réponse termine la partie et renvoie le joueur au spawn `[16, 3, 3]` ; il peut cliquer sur la réception pour recommencer. Les conditions de victoire restent à définir.
- Les chunks source et destination sont demandés via `getBlock` avant `copyChunk`. Le code cherche un bloc témoin dans le modèle, met temporairement le bloc correspondant à l'air **dans la destination**, puis vérifie sa recopie. La recherche est limitée à 64 lectures par tick et ne modifie jamais les modèles. Une source vide ou une copie échouée renvoie à l'accueil. Une salle sans bloc solide ou contenant seulement des blocs qui changent spontanément n'est pas un modèle fiable.
- Les messages utilisent des gris bleutés et du blanc. L'apparence blanc/marron/gris de l'hôtel dépend des constructions.

## Vérifications locales

Node.js suffit : `npm run check` vérifie la syntaxe et exécute les tests avec une API Bloxd simulée. Ces tests ne remplacent pas un essai en jeu.
