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

// Deux pages côte à côte dans le popup : l'accueil et les options avancées. On passe de l'une à
// l'autre avec le bouton du bas, le bouton « Retour » ou un balayage horizontal à deux doigts
// sur le pavé tactile (doigts vers la gauche : options avancées, vers la droite : retour).
function setupPages() {
  const viewport = $("viewport"), track = $("track");
  const pages = [$("pageMain"), $("pageAdv")];
  let current = 0;
  let dragging = false;

  // progress : 0 = accueil, 1 = options avancées. La hauteur suit le même avancement.
  const heights = () => pages.map(page => page.offsetHeight);
  function show(progress) {
    const [h0, h1] = heights();
    track.style.transform = `translateX(${-progress * 100}%)`;
    viewport.style.height = h0 + (h1 - h0) * progress + "px";
  }
  const observer = new ResizeObserver(() => { if (!dragging) show(current); });
  pages.forEach(page => observer.observe(page));

  function go(index, focus = true) {
    dragging = false;
    viewport.classList.remove("drag");
    const changed = index !== current;
    current = index;
    pages.forEach((page, i) => { page.inert = i !== index; });
    show(index);
    if (changed) {
      pages[index].scrollTop = 0;
      if (focus) $(index ? "back" : "settingsLink").focus({ preventScroll: true });
    }
  }
  $("settingsLink").onclick = () => go(1);
  $("back").onclick = () => go(0);

  // Balayage à deux doigts : la page suit les doigts en direct (le sens est celui de macOS, défilement
  // naturel). Quand les événements s'arrêtent (l'inertie comprise), la page se pose sur celle des
  // deux qui est la plus proche, avec une préférence pour le sens du geste.
  let progress = 0, last = 0, timer = 0;
  function release() {
    timer = 0;
    const moved = progress - current;
    go(Math.abs(moved) > 0.25 ? 1 - current : current);
  }
  document.addEventListener("wheel", e => {
    if (!dragging && Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    e.preventDefault(); // évite le « précédent / suivant » du navigateur
    if (!dragging) {
      dragging = true;
      progress = current;
      viewport.classList.add("drag");
    }
    progress = Math.min(1, Math.max(0, progress + e.deltaX / viewport.offsetWidth));
    show(progress);
    clearTimeout(timer);
    timer = setTimeout(release, 110);
  }, { passive: false });

  show(0);
}

async function init() {
  checkPermNotice();
  setupPages();
  const ctx = await FluentPanel.start();
  const { s, save, renderers } = ctx;
  FluentAdvanced.setup(ctx);
  ctx.render();
  const [tab] = await api.tabs.query({ active: true, currentWindow: true });
  let site = "";
  try {
    // Seuls les sites web comptent : ouvert comme page d'options, l'onglet actif est l'extension elle-même.
    const url = new URL(tab.url);
    if (/^https?:$/.test(url.protocol)) site = url.hostname;
  } catch (e) { /* page sans adresse lisible */ }

  $("siteLabel").textContent = site || t("thisSiteUnavailable");

  // Activée partout : l'interrupteur du site la désactive pour ce site. Désactivée partout :
  // il l'active uniquement pour ce site. « exemple.fr » dans la liste couvre aussi www.
  const key = () => (s.enabled ? "disabledSites" : "enabledSites");
  const renderSite = () => {
    const rule = site ? listed(s[key()], site) : undefined;
    // Une règle à joker (*.exemple.fr) se modifie dans les options avancées.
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