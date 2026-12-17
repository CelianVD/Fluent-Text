const { api, LIMITS, PRESETS, load, sameSite, matchSite, parseSite } = FluentSettings;
const $ = id => document.getElementById(id);
const t = key => api.i18n.getMessage(key);

// storage.sync limite le nombre d'écritures par minute : pendant qu'on fait glisser un
// curseur, on regroupe les changements et on n'écrit qu'une fois toutes les 600 ms.
let pending = {}, timer = 0, lastWrite = 0;
const WRITE_EVERY = 600;
function flush() {
  clearTimeout(timer);
  timer = 0;
  const values = pending;
  pending = {};
  if (!Object.keys(values).length) return;
  lastWrite = Date.now();
  api.storage.sync.set(values);
}
function save(values) {
  Object.assign(pending, values);
  if (!timer) timer = setTimeout(flush, Math.max(0, lastWrite + WRITE_EVERY - Date.now()));
}
addEventListener("pagehide", flush);

// Traduction de l'interface.
document.documentElement.lang = api.i18n.getUILanguage();
for (const el of document.querySelectorAll("[data-i18n]")) el.textContent = t(el.dataset.i18n);
for (const el of document.querySelectorAll("[data-i18n-label]")) {
  el.setAttribute("aria-label", t(el.dataset.i18nLabel));
  el.title = t(el.dataset.i18nLabel);
}
for (const el of document.querySelectorAll("[data-i18n-aria]")) el.setAttribute("aria-label", t(el.dataset.i18nAria));

// Sans l'accès à tous les sites, le script de la page n'est pas injecté. Firefox permet de
// le refuser ou de le retirer à tout moment : on le redemande depuis le popup.
const ALL_SITES = { origins: ["<all_urls>"] };
async function checkAccess() {
  $("access").hidden = await api.permissions.contains(ALL_SITES);
}
$("grant").onclick = () => {
  // request() doit être appelé directement dans le clic, sans « await » avant.
  api.permissions.request(ALL_SITES).then(checkAccess);
  // Firefox : le popup peut masquer la demande, on le ferme.
  if (api.runtime.getURL("").startsWith("moz-extension:")) close();
};

async function init() {
  checkAccess();
  const s = await load();
  const [tab] = await api.tabs.query({ active: true, currentWindow: true });
  let site = "";
  try { site = new URL(tab.url).hostname; } catch (e) { /* page sans adresse lisible */ }

  $("enabled").checked = s.enabled;
  $("siteLabel").textContent = site || t("thisSiteUnavailable");

  // Activée partout : l'interrupteur du site la désactive pour ce site. Désactivée partout :
  // il l'active uniquement pour ce site.
  // Si une règle « *. » couvre le site, l'interrupteur est verrouillé : le basculer
  // toucherait aussi les autres sous-domaines. La règle se retire dans la liste.
  const renderSite = () => {
    const rules = s[s.enabled ? "disabledSites" : "enabledSites"];
    const listed = !!site && rules.some(rule => matchSite(rule, site));
    const wild = site && rules.find(rule => rule.startsWith("*.") && matchSite(rule, site));
    $("site").checked = s.enabled ? !listed : listed;
    $("site").disabled = !site || !!wild;
    $("siteHint").textContent = wild ? `${t("siteCoveredBy")} ${wild}` : t("thisSiteOnly");
    $("siteHint").hidden = !site || (s.enabled && !wild);
  };
  renderSite();

  // Liste des sites enregistrés, avec un bouton pour retirer chacun.
  const renderSites = () => {
    let total = 0;
    for (const group of document.querySelectorAll("[data-list]")) {
      const list = group.dataset.list;
      group.hidden = !s[list].length;
      total += s[list].length;
      group.querySelector("ul").replaceChildren(...[...s[list]].sort().map(host => {
        const item = document.createElement("li");
        const name = document.createElement("span");
        const remove = document.createElement("button");
        name.textContent = name.title = host;
        remove.type = "button";
        remove.textContent = "×";
        remove.title = t("removeSite");
        remove.setAttribute("aria-label", `${t("removeSite")} : ${host}`);
        remove.onclick = () => {
          s[list] = s[list].filter(h => h !== host);
          save({ [list]: s[list] });
          renderSite();
          renderSites();
          (document.querySelector("#sites li button") || document.querySelector("#sites summary")).focus();
        };
        item.append(name, remove);
        return item;
      }));
    }
    $("siteCount").textContent = total;
    $("noSites").hidden = total > 0;
  };
  renderSites();

  // Ajout d'un site à la main : adresse complète ou simple nom de domaine. Il va dans la
  // liste qui compte pour le mode actuel (sites désactivés si l'extension est active partout,
  // sites autorisés sinon), comme l'interrupteur du site.
  const addSite = () => {
    const host = parseSite($("newSite").value);
    $("newSite").setAttribute("aria-invalid", !host && $("newSite").value.trim() !== "");
    if (!host) return;
    const list = s.enabled ? "disabledSites" : "enabledSites";
    if (!s[list].some(h => sameSite(h, host))) {
      s[list].push(host);
      save({ [list]: s[list] });
    }
    $("newSite").value = "";
    renderSite();
    renderSites();
  };
  $("addSite").onclick = addSite;
  $("newSite").onkeydown = e => { if (e.key === "Enter") addSite(); };
  $("newSite").oninput = () => $("newSite").removeAttribute("aria-invalid");

  $("enabled").onchange = e => {
    s.enabled = e.target.checked;
    renderSite();
    save({ enabled: s.enabled });
  };
  $("site").onchange = e => {
    const list = s.enabled ? "disabledSites" : "enabledSites";
    s[list] = s[list].filter(h => !sameSite(h, site));
    if (e.target.checked !== s.enabled) s[list].push(site);
    save({ [list]: s[list] });
    renderSites();
  };

  // Met à jour l'affichage d'une jauge (valeur et remplissage).
  const shows = {};
  // Préréglage enfoncé : seulement si toutes ses valeurs correspondent.
  const markPreset = () => {
    for (const b of document.querySelectorAll("[data-preset]")) {
      b.setAttribute("aria-pressed", Object.entries(PRESETS[b.dataset.preset]).every(([k, v]) => s[k] === v));
    }
  };

  for (const [key, unit] of [["speed", " ms"], ["blink", " ms"], ["width", " px"], ["height", " %"], ["opacity", " %"]]) {
    const input = $(key);
    const [min, max, step] = LIMITS[key];
    Object.assign(input, { min, max, step });
    const show = () => {
      $(key + "Value").textContent = input.value + unit;
      input.style.setProperty("--fill", (input.value - input.min) / (input.max - input.min) * 100 + "%");
    };
    input.value = s[key];
    show();
    shows[key] = show;
    input.oninput = () => {
      s[key] = Number(input.value);
      show();
      markPreset();
      if (key === "opacity") renderChecks();
      save({ [key]: s[key] });
    };
  }

  for (const b of document.querySelectorAll("[data-preset]")) {
    b.onclick = () => {
      const values = PRESETS[b.dataset.preset];
      Object.assign(s, values);
      for (const [key, show] of Object.entries(shows)) {
        $(key).value = s[key];
        show();
      }
      renderChecks();
      markPreset();
      save(values);
    };
  }
  markPreset();

  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const renderStill = () => { $("stillNote").hidden = !still.matches; };
  still.addEventListener("change", renderStill);
  renderStill();

  // Couleur libre, en deux versions : une pour fond clair, une pour fond sombre. Tant qu'on
  // ne touche pas à la seconde, elle est proposée automatiquement (même teinte, éclaircie
  // si besoin). Les deux cartes de contraste servent aussi de sélecteur : les réglages
  // modifient celle qui est enfoncée. Sélecteur maison : dans Firefox, la fenêtre de
  // <input type="color"> peut fermer le popup avant que la couleur soit enregistrée.
  let editing = "onLight";
  const darkColor = () => s.customColorDark || s.customColor;
  const editedColor = () => (editing === "onDark" ? darkColor() : s.customColor);
  function renderChecks() {
    if (s.customDarkAuto) {
      const auto = FluentColor.forDark(s.customColor, s.opacity / 100);
      if (auto !== s.customColorDark) {
        s.customColorDark = auto;
        save({ customColorDark: auto });
      }
    }
    $("darkAuto").hidden = s.customDarkAuto;
    for (const [name, bg, color] of [["onLight", "#ffffff", s.customColor], ["onDark", "#121212", darkColor()]]) {
      const box = document.querySelector("." + name);
      const ratio = FluentColor.contrast(color, bg, s.opacity / 100);
      const ok = ratio >= 3; // seuil WCAG 1.4.11 pour un élément non textuel
      box.classList.toggle("fail", !ok);
      box.setAttribute("aria-pressed", name === editing);
      const tab = document.querySelector(`.tab[data-edit=${name}]`);
      tab.setAttribute("aria-selected", name === editing);
      tab.querySelector("i").style.background = color;
      box.querySelector("i").style.cssText = `background:${color};opacity:${s.opacity / 100}`;
      // Tronqué, pas arrondi : 2,99 ne doit pas s'afficher « 3,0 ».
      const shown = (Math.floor(ratio * 10) / 10).toLocaleString(api.i18n.getUILanguage(), { minimumFractionDigits: 1 });
      box.querySelector("b").textContent = `${ok ? "✓" : "✗"} ${shown}:1 ${t(ok ? "contrastOk" : "contrastLow")}`;
    }
    $("picker").style.setProperty("--custom", editedColor());
    document.querySelector(".swatch[value=custom]").style.setProperty("--c", s.customColor);
  }
  const paintTracks = () => {
    const h = $("hue").value, sat = $("sat").value, l = $("light").value;
    $("sat").style.setProperty("--track", `linear-gradient(to right, hsl(${h} 0% ${l}%), hsl(${h} 100% ${l}%))`);
    $("light").style.setProperty("--track", `linear-gradient(to right, #000, hsl(${h} ${sat}% 50%), #fff)`);
  };
  const syncSliders = () => {
    [$("hue").value, $("sat").value, $("light").value] = FluentColor.toHsl(editedColor());
    paintTracks();
  };
  const showEdited = () => {
    $("hex").value = editedColor();
    syncSliders();
  };
  const setColor = hex => {
    if (editing === "onDark") {
      // Modifiée à la main : elle ne suit plus la couleur pour fond clair.
      s.customColorDark = hex;
      s.customDarkAuto = false;
      save({ customColorDark: hex, customDarkAuto: false });
    } else {
      s.customColor = hex;
      save({ customColor: hex });
    }
    renderChecks();
  };
  for (const id of ["hue", "sat", "light"]) {
    $(id).oninput = () => {
      const hex = FluentColor.toHex($("hue").value, $("sat").value, $("light").value);
      $("hex").value = hex;
      paintTracks();
      setColor(hex);
    };
  }
  $("hex").oninput = () => {
    const hex = "#" + $("hex").value.trim().replace(/^#/, "").toLowerCase();
    if (!/^#[0-9a-f]{6}$/.test(hex)) return;
    setColor(hex);
    syncSliders();
  };
  $("hex").onchange = () => { $("hex").value = editedColor(); };
  for (const el of document.querySelectorAll("[data-edit]")) {
    el.onclick = () => {
      editing = el.dataset.edit;
      showEdited();
      renderChecks();
    };
  }
  $("darkAuto").onclick = () => {
    s.customDarkAuto = true;
    save({ customDarkAuto: true });
    renderChecks();
    showEdited();
    (editing === "onDark" ? document.querySelector(".onDark") : $("hex")).focus();
  };
  showEdited();
  renderChecks();

  // Pastilles de couleur (curseur, puis couleur avec Verr. Maj.).
  for (const name of ["color", "capsColor"]) {
    const swatches = [...document.querySelectorAll(`input[name=${name}]`)];
    (swatches.find(r => r.value === s[name]) || swatches[0]).checked = true;
    for (const r of swatches) {
      r.onchange = () => {
        if (!r.checked) return;
        if (name === "color") $("picker").hidden = r.value !== "custom";
        save({ [name]: r.value });
      };
    }
  }

  $("picker").hidden = s.color !== "custom";

  // Verr. Maj.
  for (const key of ["caps", "capsBig"]) {
    $(key).checked = s[key];
    $(key).onchange = e => {
      if (key === "caps") $("capsOptions").hidden = !e.target.checked;
      save({ [key]: e.target.checked });
    };
  }
  $("capsOptions").hidden = !s.caps;

  // Import / export dans un onglet : dans Firefox, le sélecteur de fichier ferme le popup.
  $("transfer").onclick = async () => {
    clearTimeout(timer);
    timer = 0;
    const values = pending;
    pending = {};
    if (Object.keys(values).length) await api.storage.sync.set(values);
    await api.tabs.create({ url: api.runtime.getURL("transfer.html") });
    close();
  };

  // Réinitialisation, après confirmation : tous les réglages, liste des sites comprise.
  const ask = on => {
    $("confirm").hidden = !on;
    $("reset").hidden = $("transfer").hidden = on;
    (on ? $("no") : $("reset")).focus();
  };
  $("reset").onclick = () => ask(true);
  $("no").onclick = () => ask(false);
  $("yes").onclick = async () => {
    clearTimeout(timer);
    timer = 0;
    pending = {};
    await api.storage.sync.clear();
    location.reload();
  };

  // Aperçu en direct : le texte s'écrit tout seul, puis s'efface, en boucle. Les réglages
  // s'appliquent au curseur pendant la frappe, sans que l'animation reparte du début.
  // Si on clique dans le champ pour écrire soi-même, la frappe automatique s'arrête ;
  // elle reprend dès qu'on retouche à un réglage.
  const preview = $("preview");
  const PHRASES = [t("previewOne"), t("previewTwo")];
  let auto = true;
  let run = 0; // numéro de la boucle en cours : une seule tourne à la fois
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const put = text => {
    preview.value = text;
    preview.setSelectionRange(text.length, text.length);
  };

  // Pendant la démo, les réglages peuvent prendre le focus sans que content.js le sache :
  // il garde ainsi le faux curseur dans l'aperçu. On écoute sur la fenêtre (phase de
  // capture) : elle reçoit l'événement avant le document, donc avant content.js, quel que
  // soit l'ordre d'enregistrement. Seule la prise de focus de l'aperçu est transmise.
  for (const type of ["focusin", "focusout"]) {
    window.addEventListener(type, e => {
      if (auto && !(type === "focusin" && e.target === preview)) e.stopPropagation();
    }, true);
  }

  const stop = () => { auto = false; run++; };
  function resume() {
    if (auto) return;
    auto = true;
    demo();
  }
  // Clic dans le champ : on écrit soi-même. Clic ailleurs (réglages) : la démo reprend.
  document.addEventListener("pointerdown", e => (e.target === preview ? stop() : resume()), true);
  document.addEventListener("input", e => { if (e.target !== preview) resume(); }, true);
  preview.addEventListener("keydown", stop);

  async function demo() {
    const id = ++run;
    const live = () => auto && id === run;
    preview.value = "";
    if (document.activeElement !== preview) preview.focus({ preventScroll: true });
    for (let n = 0; live(); n++) {
      const text = PHRASES[n % PHRASES.length];
      for (let i = 1; i <= text.length && live(); i++) {
        put(text.slice(0, i));
        await sleep(180 + Math.random() * 90);
      }
      await sleep(1600);
      for (let i = text.length - 1; i >= 0 && live(); i--) {
        put(text.slice(0, i));
        await sleep(70);
      }
      await sleep(500);
    }
  }
  demo();

  // Les animations des interrupteurs ne démarrent qu'une fois les valeurs chargées.
  requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add("ready")));
}
init();