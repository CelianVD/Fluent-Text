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

async function init() {
  const s = await load();
  const [tab] = await api.tabs.query({ active: true, currentWindow: true });
  let site = "";
  try { site = new URL(tab.url).hostname; } catch (e) { /* page sans adresse lisible */ }

  $("enabled").checked = s.enabled;
  $("site").checked = !s.disabledSites.includes(site);
  $("site").disabled = !s.enabled || !site;
  $("siteLabel").textContent = site || t("thisSiteUnavailable");

  $("enabled").onchange = e => {
    $("site").disabled = !e.target.checked || !site;
    save({ enabled: e.target.checked });
  };
  $("site").onchange = e => {
    s.disabledSites = s.disabledSites.filter(h => h !== site);
    if (!e.target.checked) s.disabledSites.push(site);
    save({ disabledSites: s.disabledSites });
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

  const swatches = [...document.querySelectorAll("input[name=color]")];
  const current = swatches.find(r => r.value === s.color) || swatches[0];
  current.checked = true;
  for (const r of swatches) r.onchange = () => r.checked && save({ color: r.value });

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
