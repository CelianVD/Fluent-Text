// Réglages partagés par le popup, la page des paramètres et le script de page : valeurs par
// défaut, bornes, contrôle des valeurs lues dans le stockage, chargement (avec migration),
// et correspondance entre un site et la liste des sites.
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
  // Préréglages de couleur (version pour fond clair). Les versions précédentes stockaient
  // le nom de la couleur : il est converti en code hexadécimal au chargement.
  const PRESETS = { blue: "#007aff", pink: "#ff4fa8", red: "#ff3b30", green: "#34c759", yellow: "#ffcc00" };
  const CAPS_COLORS = ["none", "blue", "pink", "red", "green", "yellow"];

  // color : "auto" ou un code #rrggbb, utilisé sur fond clair.
  // colorDark : la version pour fond sombre. Vide tant que le popup (ou la page des
  // paramètres) n'a pas été ouvert : le curseur garde alors une seule couleur partout.
  // darkAuto : la version sombre suit la version claire (calculée automatiquement).
  const DEFAULTS = {
    enabled: true, color: "auto", colorDark: "", darkAuto: true,
    caps: false, capsColor: "red", capsBig: true,
    disabledSites: [], enabledSites: []
  };
  for (const [key, limit] of Object.entries(LIMITS)) DEFAULTS[key] = limit[3];

  const HEX = /^#[0-9a-f]{6}$/;
  const hexOr = (value, fallback) => {
    const v = typeof value === "string" ? value.trim().toLowerCase() : "";
    return HEX.test(v) ? v : fallback;
  };

  // storage.sync accepte 8 Ko par entrée : on limite le nombre de sites retenus.
  const MAX_SITES = 500;
  function siteList(list) {
    const out = [];
    if (!Array.isArray(list)) return out;
    for (const item of list) {
      const v = typeof item === "string" ? item.trim().toLowerCase() : "";
      if (v && v.length <= 253 && !out.includes(v)) out.push(v);
      if (out.length >= MAX_SITES) break;
    }
    return out;
  }

  // Les valeurs du stockage ne sont jamais utilisées sans contrôle.
  function sanitize(s) {
    s.enabled = s.enabled !== false;
    s.color = Object.hasOwn(PRESETS, s.color) ? PRESETS[s.color] : hexOr(s.color, "auto");
    s.colorDark = hexOr(s.colorDark, "");
    s.darkAuto = s.darkAuto !== false;
    if (!CAPS_COLORS.includes(s.capsColor)) s.capsColor = "red";
    s.caps = s.caps === true;
    s.capsBig = s.capsBig !== false;
    for (const [key, [min, max, , fallback]] of Object.entries(LIMITS)) {
      s[key] = Number.isFinite(s[key]) ? Math.min(max, Math.max(min, s[key])) : fallback;
    }
    // Sites désactivés (quand l'extension est active partout) et sites autorisés (quand
    // elle est désactivée partout).
    for (const list of ["disabledSites", "enabledSites"]) s[list] = siteList(s[list]);
    return s;
  }

  // « exemple.fr » couvre aussi www.exemple.fr ; « *.exemple.fr » couvre le domaine
  // lui-même et tous ses sous-domaines.
  function matchesSite(pattern, host) {
    if (pattern.startsWith("*.")) {
      const base = pattern.slice(2);
      return host === base || host.endsWith("." + base);
    }
    return host === pattern || host === "www." + pattern;
  }
  // Renvoie la première règle de la liste qui couvre ce site (ou undefined).
  const listed = (list, host) => list.find(pattern => matchesSite(pattern, host));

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

  globalThis.FluentSettings = {
    api, LIMITS, PRESETS, CAPS_COLORS, DEFAULTS, sanitize, load, matchesSite, listed
  };
})();
