# Feed Instagram Anekdote

[Ouvrir le feed](https://raphaeldumaslevillain-commits.github.io/FEED-INSTA/)

La page publique affiche le téléphone et ses dix publications, avec un bouton d’ajout temporaire en dehors du téléphone. Double-cliquer ou toucher deux fois un visuel pour ouvrir la publication. Utiliser les flèches ou balayer les images pour parcourir un carrousel. Échap revient à la grille.

Le contenu de la page est fourni par `release.js` dans la branche `main`. Les médias sont enregistrés dans `assets/posts/` et `feed/images/`. Pour diffuser une autre sélection, modifier le fichier et les médias dans Git puis actualiser le numéro de version du script dans `index.html`. Le bouton « Ajouter un post » ouvre un fichier image local (20 Mo maximum) et l’insère juste après les posts épinglés. Les ajouts restent en mémoire uniquement : aucun envoi, aucune écriture dans GitHub ni stockage local. Ils sont effacés à l’actualisation ou via « Retirer les ajouts ».

Lancer `npm test` pour contrôler les données et `npm run dev` pour vérifier l’affichage. Les tests de navigation sont dans `tests/browser.html`.

Les visuels et marques restent la propriété de leurs titulaires. Voir `assets/CREDITS.md`.
