# On joue à quoi ?

La page qui réunit les jeux de soirée : https://kikitmt-bit.github.io/
Pour ajouter un jeu : copier son `og.jpg` dans `img/`, dupliquer un bloc `<article>` dans `index.html` (`--f` = couleur de fond, `--e` = couleur du texte).
Chaque bloc dit, toujours dans le même ordre : combien de joueurs, **combien de téléphones il faut au minimum**, puis ce qu'apporte une télé ou une tablette, avec la mention « facultatif ». Le bouton « Cet écran est la télé » ne s'affiche que sur un grand écran ; sur téléphone, le pied de page explique comment faire.
`python tools/images.py` recopie l'`og.jpg` de chaque jeu dans `img/` et refait l'`og.jpg` commun : à lancer quand l'image d'un jeu change.
Les liens sont relatifs : ils ne marchent que sur le site en ligne.

Médium n'a pas de dépôt à lui : il est ici, dans `medium/`, avec son propre README et ses tests. Les autres jeux ont chacun le leur.
