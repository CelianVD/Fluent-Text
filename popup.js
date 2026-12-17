const { api, LIMITS, load } = FluentSettings;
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

// Sans l'accès à tous les sites, le curseur ne s'affiche nulle part : on prévient l'utilisateur
// et on lui propose de l'accorder.
async function checkPermNotice() {
  const notice = $("permNotice");
  const link = $("permLink");
  if (!notice || !link || !api.permissions?.contains) return;

  const granted = await api.permissions.contains({ origins: ["<all_urls>"] });
  notice.hidden = granted;

  link.onclick = async e => {
    e.preventDefault();
    try {
      if (await api.permissions.request({ origins: ["<all_urls>"] })) {
        notice.hidden = true;
        return;
      }
    } catch (_) { /* demande impossible : on passe par la page des modules */ }
    try {
      await api.tabs.create({ url: "about:addons" });
    } catch (_) {
      // Firefox refuse parfois d'ouvrir cette page depuis une extension : on explique le chemin.
      $("permHint").hidden = false;
    }
  };
}

async function init() {
  checkPermNotice();
  const s = await load();
  const [tab] = await api.tabs.query({ active: true, currentWindow: true });
  let site = "";
  try { site = new URL(tab.url).hostname; } catch (e) { /* page sans adresse lisible */ }

  $("enabled").checked = s.enabled;
  $("siteLabel").textContent = site || t("thisSiteUnavailable");

  // Activée partout : l'interrupteur du site la désactive pour ce site. Désactivée partout :
  // il l'active uniquement pour ce site.
  const renderSite = () => {
    $("site").checked = s.enabled ? !s.disabledSites.includes(site) : s.enabledSites.includes(site);
    $("site").disabled = !site;
    $("siteHint").hidden = s.enabled || !site;
  };
  renderSite();

  $("enabled").onchange = e => {
    s.enabled = e.target.checked;
    renderSite();
    save({ enabled: s.enabled });
  };
  $("site").onchange = e => {
    const list = s.enabled ? "disabledSites" : "enabledSites";
    s[list] = s[list].filter(h => h !== site);
    if (e.target.checked !== s.enabled) s[list].push(site);
    save({ [list]: s[list] });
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
    input.oninput = () => { show(); save({ [key]: Number(input.value) }); };
  }

  // Pastilles de couleur (curseur, puis couleur avec Verr. Maj.).
  for (const name of ["color", "capsColor"]) {
    const swatches = [...document.querySelectorAll(`input[name=${name}]`)];
    (swatches.find(r => r.value === s[name]) || swatches[0]).checked = true;
    for (const r of swatches) r.onchange = () => r.checked && save({ [name]: r.value });
  }

  // Verr. Maj.
  for (const key of ["caps", "capsBig"]) {
    $(key).checked = s[key];
    $(key).onchange = e => {
      if (key === "caps") $("capsOptions").hidden = !e.target.checked;
      save({ [key]: e.target.checked });
    };
  }
  $("capsOptions").hidden = !s.caps;

  // Réinitialisation, après confirmation : tous les réglages, liste des sites comprise.
  const ask = on => {
    $("confirm").hidden = !on;
    $("reset").hidden = on;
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
