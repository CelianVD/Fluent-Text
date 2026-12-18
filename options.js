const { api, DEFAULTS, sanitize } = FluentSettings;
const { $, t, h } = FluentPanel;

// Adresse saisie → règle de la liste, ou null si elle est inutilisable.
//   https://www.exemple.fr/page?x=1  →  www.exemple.fr   (le chemin et le port sont retirés)
//   exemple.fr                       →  exemple.fr        (couvre aussi www.exemple.fr)
//   *.exemple.fr                     →  *.exemple.fr      (le domaine et tous ses sous-sites)
function parseSite(input) {
  let v = String(input).trim().toLowerCase();
  v = v.replace(/^[a-z][a-z0-9+.-]*:\/\//, "").replace(/[/?#].*$/, "").replace(/^[^@]*@/, "");
  const wildcard = v.startsWith("*.");
  if (wildcard) v = v.slice(2);
  v = v.replace(/:\d+$/, "").replace(/\.$/, "");
  if (!v || v.includes("*")) return null;
  let host;
  try { host = new URL("http://" + v).hostname; } catch (e) { return null; }
  if (!host || host.length > 253) return null;
  return (wildcard ? "*." : "") + host;
}

// Une liste de sites (ignorés, ou autorisés quand l'extension est désactivée partout).
function setupList(ctx, key, prefix) {
  const { s, save } = ctx;
  const list = $(prefix + "List"), input = $(prefix + "Input"), error = $(prefix + "Error");
  const fail = message => { error.textContent = t(message); error.hidden = false; };

  const draw = () => {
    list.replaceChildren();
    if (!s[key].length) list.append(h("li", { class: "empty", text: t("siteEmpty") }));
    for (const site of [...s[key]].sort()) {
      list.append(h("li", {},
        h("span", { text: site }),
        h("button", {
          type: "button", title: t("siteRemove"), "aria-label": t("siteRemove") + " " + site, text: "✕",
          onclick: () => {
            s[key] = s[key].filter(x => x !== site);
            save({ [key]: s[key] });
            draw();
          }
        })));
    }
  };

  // On peut coller plusieurs adresses d'un coup (séparées par un espace, une virgule ou une ligne).
  $(prefix + "Form").onsubmit = e => {
    e.preventDefault();
    error.hidden = true;
    const rules = input.value.split(/[\s,;]+/).filter(Boolean).map(parseSite);
    if (!rules.length) return;
    if (rules.includes(null)) return fail("siteInvalid");
    const added = [...new Set(rules)].filter(r => !s[key].includes(r));
    if (!added.length) return fail("siteDuplicate");
    const next = [...s[key], ...added];
    if (JSON.stringify(next).length > 7000) return fail("siteFull"); // limite de storage.sync
    s[key] = next;
    save({ [key]: next });
    input.value = "";
    draw();
  };
  input.oninput = () => { error.hidden = true; };
  ctx.renderers.push(draw);
}

// Volet d'export / import d'un fichier .json.
function setupTransfer(ctx) {
  const { s } = ctx;
  const pane = $("transferPane");
  const status = $("status");
  const say = (message, bad) => {
    status.textContent = t(message);
    status.classList.toggle("bad", !!bad);
    status.hidden = false;
  };

  const open = scroll => {
    pane.open = true;
    if (scroll) {
      const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
      pane.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "center" });
    }
  };
  if (location.hash === "#transfer") open(false);
  addEventListener("hashchange", () => { if (location.hash === "#transfer") open(true); });
  $("transfer").onclick = () => open(true);

  $("export").onclick = () => {
    const settings = {};
    for (const key of Object.keys(DEFAULTS)) settings[key] = s[key];
    const blob = new Blob([JSON.stringify({ app: "fluent-text", format: 1, settings }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = h("a", { href: url, download: `fluent-text-${new Date().toISOString().slice(0, 10)}.json` });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    status.hidden = true;
  };

  $("import").onclick = () => $("importFile").click();
  $("importFile").onchange = async e => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    try {
      if (file.size > 1e6) throw new Error("too big");
      const data = JSON.parse(await file.text());
      const raw = data?.settings ?? data;
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("format");
      const next = {};
      for (const key of Object.keys(DEFAULTS)) if (key in raw) next[key] = raw[key];
      if (!Object.keys(next).length) throw new Error("empty");
      for (const key of ["disabledSites", "enabledSites"]) {
        next[key] = Array.isArray(next[key]) ? next[key].map(parseSite).filter(Boolean) : [];
      }
      // Les réglages absents du fichier reprennent leur valeur par défaut.
      const clean = sanitize({ ...DEFAULTS, ...next });
      ctx.discard();
      await api.storage.sync.clear();
      await api.storage.sync.set(clean);
      Object.assign(s, clean);
      ctx.ensureDark();
      ctx.flush();
      ctx.render();
      say("importOk");
    } catch (err) {
      say("importBad", true);
    }
  };
}

(async () => {
  const ctx = await FluentPanel.start();
  setupList(ctx, "disabledSites", "ignored");
  setupList(ctx, "enabledSites", "allowed");
  // La liste des sites autorisés ne sert que si l'extension est désactivée partout.
  ctx.renderers.push(() => { $("allowedSection").hidden = ctx.s.enabled; });
  setupTransfer(ctx);
  ctx.render();

  // De retour sur l'onglet : on reprend ce qui a pu changer depuis le popup.
  document.addEventListener("visibilitychange", () => { if (!document.hidden) ctx.refresh(); });
})();
