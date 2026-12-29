# Portfolio d'Eva Billaud

Site statique hébergé sur Netlify, avec une page de statistiques anonymes.

- `index.html` : le portfolio (page unique)
- `p/`, `fonts/` : images, vidéo et polices
- `flag-quest/`, `guitar-lab/` : les deux applications, déjà construites
- `cv-eva-billaud.pdf` : le CV
- `netlify/functions/` : `collect` (compte une visite), `stats` (publie les totaux), `nightly` (supprime chaque nuit les empreintes du jour)
- `netlify/lib/stats-core.mjs` : la logique de mesure
- `package.json`, `netlify.toml` : réglages Netlify (dossier publié = racine, fonctions = `netlify/functions`)

## Statistiques

Aucun cookie, aucun service tiers. L'adresse IP n'est jamais enregistrée : elle sert uniquement, le temps de la requête, à calculer une empreinte valable un jour (clé effacée chaque nuit) et à lire le pays fourni par Netlify. Seuls des totaux par jour sont conservés, dans Netlify Blobs. Rien n'est mesuré si le navigateur envoie « Do Not Track » ou « Global Privacy Control ».

La page `#/statistiques` ne se remplit qu'une fois le site en ligne sur Netlify (les fonctions n'existent pas en local ni dans un simple aperçu).
