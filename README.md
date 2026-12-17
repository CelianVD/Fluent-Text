# Fluent Text

![Version](https://img.shields.io/badge/version-1.160-blue.svg)
![Licence MIT](https://img.shields.io/badge/Licence-MIT-green.svg)
![Firefox](https://img.shields.io/badge/Firefox-Compatible-0DBA2D?logo=firefox-browser&logoColor=white)
![Chrome](https://img.shields.io/badge/Chrome-Compatible-0DBA2D?logo=google-chrome&logoColor=white)

![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black)
![HTML5](https://img.shields.io/badge/HTML5-E34F26?logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?logo=css3&logoColor=white)

Développé premièrement pour Firefox, **Fluent Text** est une **extension pour navigateur** permettant d'avoir un curseur de saisie fluide qui glisse et clignote en douceur dans vos champs de texte partout sur le web.

---

## Fonctionnalités et limitations

* Glissement fluide et doux du curseur lors de la frappe
* Couleur du curseur au choix : automatique (noir ou blanc selon le champ, par défaut), bleu, rose, rouge, vert ou jaune. Les couleurs s'éclaircissent légèrement sur fond sombre.
* Couleur libre (teinte, saturation, luminosité ou code hexadécimal), avec vérification du contraste sur fond clair et sombre. Une version adaptée au fond sombre est proposée automatiquement (même teinte, éclaircie si besoin) ; on peut la modifier à la main, puis revenir à la proposition automatique.
* Trois préréglages en un clic : Discret, Fluide et Vif.
* Demande d’accès à tous les sites depuis le popup si l’autorisation manque.
* Respect du réglage système « réduire les animations » : pas de glissement ni d'effet de retour.
* Liste des sites enregistrés dans le popup, avec retrait sans y retourner.
* Plusieurs paramètres personnalisables : le niveau de glissement, le clignotement, l'épaisseur, la hauteur et l'opacité du curseur, avec un bouton pour tout réinitialiser (après confirmation).
* Indicateur de Verr. Maj. optionnel (désactivé par défaut) : le curseur change de couleur et/ou s'agrandit quand la touche est active. L'état est lu dès la première touche pressée dans la page.
* Règles de sites avec sous-domaines : `*.example.com` couvre `example.com` et tous ses sous-domaines. `example.com` couvre aussi `www.example.com`.
* Import et export de la configuration (réglages et sites) dans un fichier JSON.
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