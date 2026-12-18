# Fluent Text

![Version](https://img.shields.io/badge/version-2.1-blue.svg)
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
* Couleur du curseur au choix : automatique (noir ou blanc selon le champ, par défaut), bleu, rose, rouge, vert, jaune ou **n'importe quelle couleur** via un sélecteur repliable, affiché seulement quand la pastille multicolore est choisie (code hex, teinte, saturation, luminosité).
  * Deux onglets, « Sur fond clair » et « Sur fond sombre », avec le contraste obtenu pour chacun (opacité comprise).
  * La version sombre est calculée automatiquement : même teinte, éclaircie seulement si le contraste sur `#121212` est inférieur à 4,5:1. Elle suit la couleur claire, l'opacité et les préréglages tant qu'on ne la modifie pas ; le bouton « Automatique » rétablit la proposition.
  * Le curseur prend la version sombre quand le texte du champ est clair.
* Plusieurs paramètres personnalisables : le niveau de glissement, le clignotement, l'épaisseur, la hauteur et l'opacité du curseur, avec un bouton pour tout réinitialiser (options avancées, après confirmation).
* Indicateur de majuscules optionnel (désactivé par défaut) : le curseur change de couleur et/ou s'agrandit quand Verr. Maj. est active ou que la touche Maj. est maintenue. L'état est lu dès la première touche pressée dans la page.
* **Options avancées** (bouton en bas du popup, ou balayage à deux doigts vers la gauche sur le pavé tactile ; le geste inverse ou « Retour » revient) : une seconde page qui glisse à côté de la première, avec la **liste des sites ignorés**, l'import / export et la réinitialisation. On y ajoute un site à partir de son adresse : `exemple.fr` inclut aussi `www.exemple.fr`, `*.exemple.fr` inclut le domaine et tous ses sous-sites. Plusieurs adresses peuvent être collées d'un coup.
* **Import / export** de la configuration (réglages et listes de sites) dans un fichier `.json`, depuis les options avancées.
* Réglages synchronisés entre vos appareils (via la synchronisation du navigateur).
* Interface en français, anglais et espagnol (selon la langue du navigateur).
* **Il est possible de désactiver l'extension partout ou que pour le site actuel** pour permettre à chacun de désactiver sur les sites qui pourraient ne pas marcher convenablement. Désactivée partout, l'interrupteur du site devient « Uniquement sur ce site » : on peut ainsi n'activer l'extension que sur quelques sites. D'ailleurs, il n'est pas garanti que l'extension marchera sur tous les sites.
* **Les langues qui s'écrivent de droite à gauche (arabe, hébreu…) ne sont pas gérées** dans les champs de texte classiques : le curseur fluide peut y être mal placé. Dans ce cas, désactivez l'extension pour le site concerné.
* Il n'est pas possible de rentre la frappe de la recherche via la barre de recherche du navigateur fluide car c'est un composant du navigateur et non de la page web sur laquelle l'extension peut agir.

## Installation

### Firefox
1. Téléchargez l'extension **depuis [Firefox Add-ons (AMO)](https://addons.mozilla.org/fr/firefox/addon/fluent-text/)** *(ou clonez ce dépôt)*.
2. Installation manuelle (développement) :
   - Ouvrez `about:debugging#/runtime/this-firefox` dans Firefox.
   - Cliquez sur **Charger un module complémentaire temporaire…**
   - Sélectionnez le fichier `manifest.json` du projet.

### Google Chrome / Edge / Brave *(testé sommairement)*
1. Téléchargez ou clonez ce dépôt sur votre ordinateur.
2. Ouvrez `chrome://extensions/` dans votre navigateur.
3. Activez le **Mode développeur** en haut à droite.
4. Cliquez sur **Charger l'extension non empaquetée** et sélectionnez le dossier du projet.

---
