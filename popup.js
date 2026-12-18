const { api, listed, matchesSite } = FluentSettings;
const { $, t } = FluentPanel;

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

// Ouvre la page des paramètres (avec le volet d'import/export déplié si on passe une ancre).
function openSettings(hash = "") {
  const done = () => window.close();
  try {
    const opened = hash
      ? api.tabs.create({ url: api.runtime.getURL("options.html") + hash })
      : api.runtime.openOptionsPage();
    Promise.resolve(opened).then(done, done);
  } catch (_) { /* rien à faire : le popup reste ouvert */ }
}

async function init() {
  checkPermNotice();
  const { s, save, renderers } = await FluentPanel.start();
  const [tab] = await api.tabs.query({ active: true, currentWindow: true });
  let site = "";
  try { site = new URL(tab.url).hostname; } catch (e) { /* page sans adresse lisible */ }

  $("siteLabel").textContent = site || t("thisSiteUnavailable");
  $("openSettings").onclick = $("settingsLink").onclick = () => openSettings();
  $("transfer").onclick = () => openSettings("#transfer");

  // Activée partout : l'interrupteur du site la désactive pour ce site. Désactivée partout :
  // il l'active uniquement pour ce site. « exemple.fr » dans la liste couvre aussi www.
  const key = () => (s.enabled ? "disabledSites" : "enabledSites");
  const renderSite = () => {
    const rule = site ? listed(s[key()], site) : undefined;
    // Une règle à joker (*.exemple.fr) se modifie dans la page des paramètres.
    const byRule = !!rule && rule.startsWith("*.");
    $("site").checked = s.enabled ? !rule : !!rule;
    $("site").disabled = !site;
    $("siteHint").textContent = t(byRule ? "siteRule" : "thisSiteOnly");
    $("siteHint").hidden = !site || (s.enabled && !byRule);
  };
  renderers.push(renderSite);
  renderSite();

  $("site").onchange = e => {
    const list = key();
    const wanted = e.target.checked !== s.enabled; // le site doit-il figurer dans la liste ?
    s[list] = s[list].filter(p => p.startsWith("*.") || !matchesSite(p, site));
    if (wanted && !listed(s[list], site)) s[list].push(site.replace(/^www\./, ""));
    save({ [list]: s[list] });
    renderSite();
  };
}
init();