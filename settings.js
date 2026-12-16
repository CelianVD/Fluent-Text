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
  const COLORS = ["auto", "blue", "pink", "red", "green", "yellow"];
  const CAPS_COLORS = ["none", "blue", "pink", "red", "green", "yellow"];

  const DEFAULTS = {
    enabled: true, color: "auto",
    caps: false, capsColor: "red", capsBig: true,
    disabledSites: [], enabledSites: []
  };
  for (const [key, limit] of Object.entries(LIMITS)) DEFAULTS[key] = limit[3];

  // Les valeurs du stockage ne sont jamais utilisées sans contrôle.
  function sanitize(s) {
    s.enabled = s.enabled !== false;
    if (!COLORS.includes(s.color)) s.color = "auto";
    if (!CAPS_COLORS.includes(s.capsColor)) s.capsColor = "red";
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

  globalThis.FluentSettings = { api, LIMITS, COLORS, CAPS_COLORS, DEFAULTS, sanitize, load };
})();
