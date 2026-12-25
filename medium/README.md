# Médium

« Que pense Johnny ? » Une personne tirée au sort répond en secret à une question dont la réponse est un nombre. Tous les autres écrivent le nombre qu'elle a mis, pas la bonne réponse. Les plus proches marquent.

En ligne : https://kikitmt-bit.github.io/medium/ (grand écran, facultatif : `/tv`)

## Les règles
- De 2 à 12 joueurs, un téléphone chacun. Une télé ou une tablette en plus montre la partie et fait les sons.
- Tout le monde répond en même temps, en 30 secondes (45 ou 60 au choix). Dès que tout le monde a répondu, on révèle, du plus loin au plus proche.
- Points au plus proche : 3 à 3 ou 4 joueurs ; 3 et 2 à 5 ou 6 ; 3, 2 et 1 à partir de 7. À égalité, mêmes points. Rien pour la personne sur la sellette.
- Chacun passe trois fois à 3 joueurs, deux fois de 4 à 6, une fois à partir de 7. Personne ne repasse avant que tout le monde soit passé.
- À 2, on joue ensemble, pour un seul score sur 30 : quatre questions chacun, 3, 2 ou 1 point selon l'écart entre les deux nombres (en proportion), puis une dernière question où il faut écrire le même nombre, points doublés. Un record est gardé sur le téléphone.
- Dernière question, « Que pense tout le monde ? » : on vise le milieu (la médiane) de toutes les réponses, points doublés. Égalité à la fin : une question pour départager.
- La personne sur la sellette peut changer de question une fois.
- Les questions de Noël ne sortent qu'en décembre et jusqu'au 6 janvier.
- Sept questions sur dix sont concrètes, avec une vraie réponse : celui qui la connaît doit deviner de combien l'autre va se tromper. Une ou deux par partie parlent d'un joueur (« Combien de crêpes peut manger Joséphine ? »), et c'est toujours quelqu'un d'autre qui répond.

## Les fichiers
- `js/questions.js` : les 476 questions, par thème. `~` devant un nombre : pas de vraie réponse, juste un ordre de grandeur pour les robots. `N` : un joueur tiré au sort, jamais celui qui répond. `t` : on peut vérifier sur place, le jeu le propose à la révélation. `x` : seulement avec « Avec piment ». `r` : nombre géant, on compare en nombre de fois. `a` : une année.
- `js/engine.js` : les règles, sans affichage ni réseau. `js/host.js` : l'arbitre ; un seul appareil applique les règles, un autre prend le relais s'il disparaît.
- `js/net.js` : la synchronisation Firebase, sur la même base que les autres jeux de la famille. `js/localnet.js` : le même réseau dans un seul navigateur, pour tester (`?local=Nom`, et `&rapide` pour passer les animations).
- `js/main.js`, `css/style.css` : les écrans. `js/heads.js` : les douze têtes. `js/sound.js` : les sons et la musique, fabriqués par le navigateur.
- `css/fonts/` : Righteous et Lexend (licence OFL), servies par le jeu.
- **Tester** : `python tests/test.py` (Chrome + Playwright), huit parties, trois à la fois.
- **Images** : `python tools/images.py` refait les icônes et `og.jpg`.
- Pas d'étape de fabrication : il suffit de publier le dossier sur GitHub Pages.

## L'univers
Une affiche des années 70 : anneaux orange, profils rayés, œil fermé. Tout ce qui se lit est en aubergine sur orange ou en crème sur aubergine. Quand c'est ton tour, l'écran s'inverse. Le cœur de la tête s'ouvre sur un « ? », puis sur un « ! » à la révélation.
