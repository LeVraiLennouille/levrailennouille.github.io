<div align="center">

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:207EDE,100:134C85&height=200&section=header&text=Lennouille.fr&fontSize=60&fontAlignY=38" alt="Lennouille.Fr" />

<p align="center">
  <strong>Branding</strong> &nbsp;·&nbsp; <strong>UI/UX &amp; Design Systems</strong> &nbsp;·&nbsp; <strong>Développement Web</strong>
</p>

<p align="center">
<a href="https://lennouille.fr">
  <img src="https://img.shields.io/badge/PORTFOLIO-LENNOUILLE.FR-0B0B0F?style=for-the-badge&logo=vercel&logoColor=white&labelColor=555555" alt="Portfolio" />
</a>
<a href="https://linkedin.com/in/lennouille">
  <img src="https://img.shields.io/badge/LINKEDIN-LENNOUILLE-0A66C2?style=for-the-badge&logo=data%3Aimage%2Fsvg%2Bxml%3Bbase64%2CPHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCIgZmlsbD0id2hpdGUiPjxjaXJjbGUgY3g9IjQiIGN5PSI0IiByPSIyLjUiLz48cmVjdCB4PSIxLjUiIHk9IjguNSIgd2lkdGg9IjUiIGhlaWdodD0iMTQiLz48cGF0aCBkPSJNOSA4LjVoNC44djJjLjctMS4zIDIuNC0yLjMgNC42LTIuMyA0LjQgMCA1LjEgMi45IDUuMSA2LjZ2Ny43aC01di02LjhjMC0xLjYgMC0zLjQtMi4xLTMuNHMtMi40IDEuNi0yLjQgMy4zdjYuOUg5eiIvPjwvc3ZnPg%3D%3D&labelColor=555555" alt="LinkedIn" />
</a>
<a href="https://instagram.com/lennouille.fr">
  <img src="https://img.shields.io/badge/INSTAGRAM-LENNOUILLE.FR-E4405F?style=for-the-badge&logo=instagram&logoColor=white&labelColor=555555" alt="Instagram" />
</a>
</p>

</div>

# Lennouille - Portfolio UI/UX & Code

Voici le code source de mon portfolio professionnel hébergé sur GitHub Pages. Ce site démontre mon expertise en design d'interface et en développement web.


## La démarche technique

L'objectif de cette plateforme consiste à convertir les visiteurs en clients grâce à une interface ergonomique et des performances optimales. Le site est codé à la main, sans framework lourd.

- HTML5 sémantique avec balisage structuré.
- CSS3 basé sur une architecture Bento Grid.
- JavaScript natif pour les interactions.
- Intégration de balises JSON-LD pour le SEO local (Poitiers et Reims).
- Images optimisées aux formats WebP lossless et SVG.
- Site statique généré avec Jekyll, déployé via GitHub Actions sur GitHub Pages.
- Objectif de performance : un score Lighthouse de 90+.


## Stack

<div align="center">

<img src="https://skillicons.dev/icons?i=html,css,js,figma,xd,illustrator,vscode,git,github" alt="HTML, CSS, JavaScript, Figma, Adobe XD, Adobe Illustrator, VS Code, Git, GitHub" />

</div>


## Les pôles d'expertise

L'interface détaille mes interventions professionnelles :

<details>
<summary>Voir les 5 pôles d'expertise</summary>

- Sites Web & Landing Pages
- Identité Visuelle & Design System
- Audit UX & Refonte Complète
- E-commerce & Conversion
- Product Design & App Métier

</details>


## Zones d'intervention

Basé à Poitiers, présent à Reims, avec des rendez-vous sur place ou en visio et un accompagnement à distance partout en France.

- [Webdesigner à Poitiers](https://lennouille.fr/villes/poitiers)
- [Webdesigner à Reims](https://lennouille.fr/villes/reims)

## Mes outils professionnels

- [LennAudits](https://lennouille.fr/LennAudits/)
- [LennOutils](https://lennouille.fr/LennOutils/)
- [LennSimu](https://lennouille.fr/LennSimu/)

## Dernières réalisations

<details>
<summary>Voir les dernières réalisations</summary>

- [GymAddict](https://lennouille.fr/reals/gymaddict)
- [Zeno](https://lennouille.fr/reals/zeno)
- [MythoMytho](https://lennouille.fr/reals/mytho-mytho)

</details>

Tous les projets sont sur [lennouille.fr/reals](https://lennouille.fr/reals).


## Contact

Tu as un projet web ou une question sur ce dépôt :
- **Site en direct :** [lennouille.fr](https://lennouille.fr)
- **Blog :** [lennouille.fr/blog](https://lennouille.fr/blog)
- **GitHub :** [LeVraiLennouille](https://github.com/LeVraiLennouille/)
- **Auteur :** Lenny Gadroy

## Pages villes (`/villes/…`)

Les pages villes sont générées par le layout `_layouts/city.html` à partir de données : le fichier `villes/<slug>.html` ne contient que le front matter.

| Fichier | Rôle |
|---|---|
| `_data/cities.yml` | Liste des villes (nom, zone, coordonnées pour la carte, `base: true` pour la ville de départ) |
| `_data/city.yml` (clé `pages`) | Contenu propre à chaque ville (accroche, paragraphes, clients visés, bandeau « autres villes », plans de fond) |
| `_data/city.yml` (clé `common`), `offers.yml`, `method.yml` | Contenu commun : titres de sections, prestations et tarifs, méthode |
| `_data/faq.yml` | FAQ (visible **et** JSON-LD) : `questions` communes + `pages.<slug>` par page |
| `_data/city_clients.yml` / `city_cases.yml` | Références et cas concret par ville |
| `_data/avis.yml` | Avis ; l'attribut `pages: [reims, paris]` choisit les villes où ils s'affichent |

**Ajouter une ville** : une entrée dans `cities.yml`, `city.yml` (clé `pages`) et `faq.yml` (clé `pages`), les plans `img/maps/<slug>-2200.webp` et `-1400.webp`, l'image de partage `img/og/<slug>.jpg`, puis le fichier `villes/<slug>.html` :

```yaml
---
layout: city
city: <slug>
title: "UX Designer & Webdesigner à <Ville> | Lennouille"
description: "…"
og_image: /img/og/<slug>.jpg
og_image_alt: "…"
redirect_from: []
---
```
