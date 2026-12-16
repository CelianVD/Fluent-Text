// Import et export de la configuration, dans un onglet de l'extension.
(() => {
  "use strict";
  const { api, DEFAULTS, sanitize, load, parseSite } = FluentSettings;
  const t = key => api.i18n.getMessage(key);
  const $ = id => document.getElementById(id);
  document.documentElement.lang = api.i18n.getUILanguage();
  for (const el of document.querySelectorAll("[data-i18n]")) el.textContent = t(el.dataset.i18n);

  $("export").onclick = async () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(await load(), null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "fluent-text-config.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // Seules les clés connues sont gardées, puis contrôlées comme le reste des réglages.
  function read(text) {
    const data = JSON.parse(text);
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error();
    const keys = Object.keys(DEFAULTS).filter(k => Object.hasOwn(data, k));
    if (!keys.length) throw new Error();
    const s = { ...DEFAULTS };
    for (const k of keys) s[k] = data[k];
    sanitize(s);
    for (const list of ["disabledSites", "enabledSites"]) {
      s[list] = [...new Set(s[list].map(parseSite).filter(Boolean))];
    }
    return s;
  }

  let ready = null;
  const ask = values => {
    ready = values;
    $("confirm").hidden = !values;
    $("import").hidden = !!values;
  };
  $("import").onclick = () => $("file").click();
  $("file").onchange = async () => {
    const file = $("file").files[0];
    $("file").value = "";
    if (!file) return;
    $("status").textContent = "";
    try { ask(read(await file.text())); } catch (e) { $("status").textContent = t("transferInvalid"); }
  };
  $("no").onclick = () => ask(null);
  $("yes").onclick = async () => {
    const values = ready;
    ask(null);
    try {
      await api.storage.sync.set(values);
      $("status").textContent = t("transferDone");
    } catch (e) {
      $("status").textContent = `${t("transferFailed")} ${e.message}`;
    }
  };
})();