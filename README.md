# Fluent Text

![Version](https://img.shields.io/badge/version-1.11-blue.svg)
![Licence MIT](https://img.shields.io/badge/Licence-MIT-green.svg)
![Firefox](https://img.shields.io/badge/Firefox-Compatible-0DBA2D?logo=firefox-browser&logoColor=white)
![Chrome](https://img.shields.io/badge/Chrome-Compatible-0DBA2D?logo=google-chrome&logoColor=white)

![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black)
![HTML5](https://img.shields.io/badge/HTML5-E34F26?logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?logo=css3&logoColor=white)

Développé premièrement pour Firefox, **Fluent Text** est une **extension pour navigateur** permettant d'avoir un curseur de saisie fluide qui glisse et clignote en douceur dans vos champs de texte partout sur le web.

---

## Fonctionnalités et limitations

* Glissement fluide du curseur lors de la frappe
* Couleur du curseur au choix : automatique (noir ou blanc selon le champ, par défaut), bleu, rose, rouge, vert ou jaune. Les couleurs s'éclaircissent légèrement sur fond sombre.
* Plusieurs paramètrès personnalisables : le niveau de glissement, le clignotement, l'épaisseur, la hauteur et l'opacité du curseur.
* **Il est possible de désactiver l'extension partout ou que pour le site actuel** pour permettre à chacun de désactiver sur les sites qui pourraient ne pas marcher convenablement. D'ailleurs, il n'est pas garanti que l'extension marchera sur tous les sites.
* Il n'est pas possible de rentre la frappe de la recherche via la barre de recherche du navigateur fluide car c'est un composant du navigateur et non de la page web sur laquelle l'extension peut agir.

## Installation

### Firefox
1. Téléchargez l'extension **depuis [Firefox Add-ons (AMO)](https://addons.mozilla.org/fr/firefox/addon/fluent-text/)** *(ou clonez ce dépôt)*.
2. Installation manuelle (développement) :
   - Ouvrez `about:debugging#/runtime/this-firefox` dans Firefox.
   - Cliquez sur **Charger un module complémentaire temporaire…**
   - Sélectionnez le fichier `manifest.json` du projet.

### Google Chrome / Edge / Brave *(non testé)*
1. Téléchargez ou clonez ce dépôt sur votre ordinateur.
2. Ouvrez `chrome://extensions/` dans votre navigateur.
3. Activez le **Mode développeur** en haut à droite.
4. Cliquez sur **Charger l'extension non empaquetée** et sélectionnez le dossier du projet.

---
