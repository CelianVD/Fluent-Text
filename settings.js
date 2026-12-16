// Réglages partagés par le popup et le script de page : valeurs par défaut, bornes,
// contrôle des valeurs lues dans le stockage, chargement (avec migration).
(() => {
  "use strict";
  // Firefox expose "browser", Chrome "chrome" : on prend ce qui existe.
  const api = globalThis.browser ?? globalThis.chrome;

  // Pour chaque curseur : [minimum, maximum, pas, valeur par défaut].
  const LIMITS = {
    speed: [30, 200, 10, 80],
    blink: [500, 2000, 100, 1100],
    width: [1, 3, 0.5, 1.5],
    height: [60, 100, 5, 90],
    opacity: [30, 100, 5, 80]
  };
  const COLORS = ["auto", "blue", "pink", "red", "green", "yellow", "custom"];
  const CAPS_COLORS = ["none", "blue", "pink", "red", "green", "yellow"];

  const BLINK_STYLES = ["fade", "sharp", "breathe", "none"];
  // Un préréglage règle le mouvement et la forme, jamais la couleur ni les sites.
  const PRESETS = {
    discreet: { speed: 60, blink: 1600, width: 1, height: 80, opacity: 60, blinkStyle: "breathe" },
    fluid: { speed: 120, blink: 1200, width: 1.5, height: 90, opacity: 80, blinkStyle: "fade" },
    lively: { speed: 40, blink: 700, width: 2.5, height: 100, opacity: 100, blinkStyle: "sharp" }
  };

  const DEFAULTS = {
    enabled: true, color: "auto", customColor: "#8b5cf6", customColorDark: null, customDarkAuto: true,
    blinkStyle: "fade",
    caps: false, capsColor: "red", capsBig: true,
    disabledSites: [], enabledSites: []
  };
  for (const [key, limit] of Object.entries(LIMITS)) DEFAULTS[key] = limit[3];

  // Les valeurs du stockage ne sont jamais utilisées sans contrôle.
  function sanitize(s) {
    s.enabled = s.enabled !== false;
    if (!COLORS.includes(s.color)) s.color = "auto";
    if (!CAPS_COLORS.includes(s.capsColor)) s.capsColor = "red";
    if (!/^#[0-9a-f]{6}$/i.test(s.customColor)) s.customColor = DEFAULTS.customColor;
    // Version pour fond sombre : absente (null) tant que le popup ne l'a pas calculée.
    if (!/^#[0-9a-f]{6}$/i.test(s.customColorDark)) s.customColorDark = null;
    s.customDarkAuto = s.customDarkAuto !== false;
    if (!BLINK_STYLES.includes(s.blinkStyle)) s.blinkStyle = "fade";
    s.caps = s.caps === true;
    s.capsBig = s.capsBig !== false;
    for (const [key, [min, max, , fallback]] of Object.entries(LIMITS)) {
      s[key] = Number.isFinite(s[key]) ? Math.min(max, Math.max(min, s[key])) : fallback;
    }
    // Sites désactivés (quand l'extension est active partout) et sites autorisés (quand
    // elle est désactivée partout).
    for (const list of ["disabledSites", "enabledSites"]) {
      s[list] = Array.isArray(s[list]) ? s[list].filter(h => typeof h === "string") : [];
    }
    return s;
  }

  // Règles de sites : « example.com » vaut aussi pour « www.example.com » (et inversement),
  // « *.example.com » vaut pour le domaine et tous ses sous-domaines.
  const bare = host => host.replace(/^www\./, "");
  const sameSite = (a, b) => bare(a) === bare(b);
  function matchSite(rule, host) {
    if (!rule.startsWith("*.")) return sameSite(rule, host);
    const base = bare(rule.slice(2));
    return host === base || host.endsWith("." + base);
  }
  // Adresse complète, nom de domaine ou « *.domaine » → règle propre, ou "" si invalide.
  function parseSite(text) {
    text = text.trim().replace(/^[a-z][a-z0-9+.-]*:\/\//i, "");
    const wild = text.startsWith("*.");
    if (wild) text = text.slice(2);
    let host = "";
    try { host = new URL("https://" + text).hostname; } catch (e) { return ""; }
    if (!host || /[*%]/.test(host)) return "";
    return wild ? "*." + bare(host) : host;
  }

  // Les réglages vivent dans storage.sync (partagés entre appareils). Ceux des versions
  // précédentes, restés dans storage.local, sont recopiés une fois puis effacés.
  async function load() {
    const old = await api.storage.local.get(null);
    if (Object.keys(old).length) {
      if (!Object.keys(await api.storage.sync.get(null)).length) await api.storage.sync.set(old);
      await api.storage.local.clear();
    }
    return sanitize(await api.storage.sync.get(DEFAULTS));
  }

  globalThis.FluentSettings = { api, LIMITS, COLORS, CAPS_COLORS, PRESETS, DEFAULTS, sanitize, load, sameSite, matchSite, parseSite };
})();