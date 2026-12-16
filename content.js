(() => {
  "use strict";
  const { api, DEFAULTS, sanitize, load, matchSite } = FluentSettings;
  const { fieldRect, richRect } = FluentMeasure;
  const TYPES = ["text", "search", "url", "tel", ""];

  let settings = sanitize({ ...DEFAULTS });
  // « Réduire les animations » (réglage système) : ni glissement, ni effet de retour.
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let host, caret, blink, morph;
  let caps = false; // Verr. Maj. active (lue sur les événements clavier et souris)
  let fromNative = false; // au retour d'un mouvement, on part de l'aspect du curseur natif
  const MORPH = 160;
  let typedAt = -1000; // un défilement provoqué par la frappe ne doit pas faire basculer
  let target = null, frame = 0, last = "";
  // Masquage temporaire : renouvelé à chaque image. Si l'extension est retirée ou
  // désactivée, il expire tout seul et le curseur d'origine revient.
  let hideNative = null, showFake = null;
  const LEASE = 600;
  let snapUntil = 0; // jusqu'à cet instant, le curseur se place sans glisser
  let quietUntil = 0; // jusqu'à cet instant, la page bouge : curseur natif seul
  let origin = ""; // position du champ et de son contenu : si elle change, on ne glisse pas
  const SETTLE = 60; // délai sans défilement avant de reprendre le curseur fluide
  const BOUNCE = 250; // en bout de page seulement : couvre le rebond élastique (macOS)
  let restyle = false; // un réglage a changé : on réapplique le style sans repartir de zéro

  // Le suivi n'a pas besoin de tourner à chaque image : on mesure sur événement (frappe,
  // sélection, défilement, redimensionnement), pendant un court instant d'activité, puis
  // à intervalle lent pour rattraper les changements que la page fait sans prévenir.
  const IDLE_POLL = 200;
  let busyUntil = 0, poll = 0, resizer = null;

  const SENSITIVE = /\b(cc-|one-time-code|current-password|new-password)/i;

  // Couleurs système d'Apple : [version claire, version pour fond sombre].
  const PALETTE = {
    blue: ["#007aff", "#0a84ff"], pink: ["#ff4fa8", "#ff69b8"], red: ["#ff3b30", "#ff453a"],
    green: ["#34c759", "#30d158"], yellow: ["#ffcc00", "#ffd60a"]
  };

  // Courbe de glissement fixe : douce (cubic-bezier(0, 0, 0.58, 1)).
  const SOFT_CURVE = "cubic-bezier(0, 0, 0.58, 1)";

  // Vrai si la couleur (rgb/rgba) est claire, donc probablement posée sur un fond sombre.
  function isLight(color) {
    const n = color.match(/[\d.]+/g);
    if (!n || n.length < 3 || !color.startsWith("rgb")) return false;
    return (0.299 * n[0] + 0.587 * n[1] + 0.114 * n[2]) / 255 > 0.6;
  }

  // Les iframes suivent le réglage du site affiché dans l'onglet.
  function siteName() {
    const origins = location.ancestorOrigins;
    if (origins && origins.length) {
      try { return new URL(origins[origins.length - 1]).hostname; } catch (e) { /* origine opaque */ }
    }
    return location.hostname;
  }
  // Activée partout sauf sur les sites listés, ou désactivée partout sauf sur les sites listés.
  function active() {
    const site = siteName();
    const listed = rules => rules.some(rule => matchSite(rule, site));
    return settings.enabled ? !listed(settings.disabledSites) : listed(settings.enabledSites);
  }

  function build() {
    if (host) return;
    // Restes d'une version précédente rechargée sans actualiser la page.
    document.querySelectorAll("fluent-text").forEach(n => n.remove());
    host = document.createElement("fluent-text");
    host.style.cssText = "all:initial;position:fixed;left:0;top:0;width:0;height:0;z-index:2147483647;pointer-events:none;margin:0;padding:0;border:0;overflow:visible;background:transparent";
    // Couche supérieure du navigateur : au-dessus des fenêtres superposées, et
    // insensible aux transformations ou découpes appliquées par la page.
    if (host.showPopover) host.popover = "manual";
    const root = host.attachShadow({ mode: "closed" });
    caret = document.createElement("div");
    caret.style.cssText = "position:fixed;left:0;top:0;border-radius:1px;pointer-events:none;display:none;visibility:hidden";
    root.append(caret);
  }

  // Renvoie l'élément à suivre, ou null (mot de passe, lecture seule, etc.).
  function editable(el) {
    if (el && el.getAttribute && SENSITIVE.test(el.getAttribute("autocomplete") || "")) return null;
    if (el instanceof HTMLTextAreaElement) return el.readOnly || el.disabled ? null : el;
    if (el instanceof HTMLInputElement) {
      return TYPES.includes(el.type) && !el.readOnly && !el.disabled ? el : null;
    }
    if (el && el.isContentEditable) {
      while (el.parentElement && el.parentElement.isContentEditable) el = el.parentElement;
      return el;
    }
    return null;
  }

  // La couleur que le navigateur donnerait à son propre curseur. Beaucoup de champs
  // ont un texte transparent (coloration par-dessus) avec un curseur bien visible.
  function nativeColor(el) {
    hideNative?.cancel(); // lecture sans notre masquage, relancé juste après
    const style = getComputedStyle(el);
    return style.caretColor === "auto" ? style.color : style.caretColor;
  }
  const isInvisible = color => color === "transparent" || /^rgba\(.*, 0\)$|\/ 0\)$/.test(color);

  function keepAlive() {
    if (!hideNative) {
      hideNative = target.animate({ caretColor: ["transparent", "transparent"] }, LEASE);
      showFake = caret.animate({ visibility: ["visible", "visible"] }, LEASE);
    }
    for (const a of [hideNative, showFake]) {
      a.currentTime = 0;
      a.play();
    }
  }

  function release() {
    hideNative?.cancel();
    showFake?.cancel();
    hideNative = showFake = null;
  }

  function hideCaret() {
    release();
    if (caret) caret.style.display = "none";
    last = "";
  }

  // Demande une mesure à la prochaine image, et des mesures à chaque image pendant `ms`.
  function wake(ms = 250) {
    busyUntil = Math.max(busyUntil, performance.now() + ms);
    if (!frame && target) frame = requestAnimationFrame(loop);
  }

  function loop() {
    frame = 0;
    if (!target) return;
    tick();
    if (target && performance.now() < busyUntil) frame = requestAnimationFrame(loop);
  }

  // Une mesure : place le curseur sur celui du champ qui a le focus.
  function tick() {
    if (!target.isConnected) return detach();
    if (!document.hasFocus()) return hideCaret();
    const rich = !("selectionStart" in target);
    // Pendant un défilement, seul le curseur natif reste exactement collé au texte.
    if (performance.now() < quietUntil) return;
    const pos = rich ? richRect(target) : fieldRect(target, caret.parentNode);
    if (!pos) return hideCaret();

    const moved = [pos.x, pos.y, pos.h].map(n => n.toFixed(1)).join();
    if (moved === last && !restyle) return keepAlive();
    // Le champ lui-même a bougé (mise en page, redimensionnement, animation) ou son
    // contenu a défilé : le curseur suit d'un coup, sans glisser.
    const where = place();
    const carried = last !== "" && where !== origin;
    origin = where;
    const first = last === "";
    if (first) snapUntil = performance.now() + 150; // laisse la page se réorganiser
    last = moved;
    restyle = false;

    let source = target;
    if (rich) {
      const node = document.getSelection()?.anchorNode;
      source = (node && (node.nodeType === 1 ? node : node.parentElement)) || target;
    }
    const color = nativeColor(source);
    // Le site masque volontairement le curseur (il dessine le sien) : on n'en ajoute pas.
    if (isInvisible(color)) return hideCaret();
    const ms = still.matches || carried || performance.now() < snapUntil ? 0 : settings.speed;
    const shade = name => {
      // Le texte du champ indique si le fond est sombre (sinon, on se fie au curseur natif).
      const text = getComputedStyle(source).color;
      const dark = isLight(isInvisible(text) ? color : text);
      if (name === "custom") return dark ? settings.customColorDark || settings.customColor : settings.customColor;
      return PALETTE[name][dark ? 1 : 0];
    };
    // Verr. Maj. active : couleur choisie et/ou curseur agrandi.
    const alert = settings.caps && caps;
    const big = alert && settings.capsBig;
    let paint = color;
    if (alert && settings.capsColor !== "none") paint = shade(settings.capsColor);
    else if (settings.color !== "auto") paint = shade(settings.color);
    caret.style.background = paint;
    const w = settings.width * (big ? 1.6 : 1);
    const h = pos.h * settings.height / 100 * (big ? 1.3 : 1);
    const max = settings.opacity / 100;
    const left = pos.x - w / 2, top = pos.y + (pos.h - h) / 2;

    caret.style.width = w + "px";
    caret.style.height = h + "px";
    caret.style.opacity = max;
    caret.style.display = "block";
    keepAlive();
    caret.style.transition = `transform ${ms}ms ${SOFT_CURVE}, height ${ms}ms ease-out, width ${ms}ms ease-out`;
    caret.style.transform = `translate(${left}px, ${top}px)`;

    morph?.cancel();
    const back = fromNative && !still.matches;
    fromNative = false;
    if (back) {
      morph = caret.animate(
        [{ width: "1px", height: pos.h + "px", opacity: 1, transform: `translate(${pos.x - 0.5}px, ${pos.y}px)` }, {}],
        { duration: MORPH, easing: "ease-out" });
    }

    // Reste plein pendant la frappe, puis clignote selon le type choisi.
    blink?.cancel();
    blink = null;
    if (settings.blinkStyle === "none") return;
    const [frames, easing] = blinkFrames(settings.blinkStyle, max);
    blink = caret.animate(frames, { duration: settings.blink, delay: 400, iterations: Infinity, easing });
  }

  // Images clés et courbe de chaque type de clignotement.
  function blinkFrames(style, max) {
    // Net : allumé la moitié du temps, éteint l'autre, sans transition.
    if (style === "sharp") {
      return [[{ opacity: max, offset: 0 }, { opacity: max, offset: 0.5 },
        { opacity: 0, offset: 0.5 }, { opacity: 0, offset: 1 }], "linear"];
    }
    // Respiration : varie en continu sans jamais disparaître.
    if (style === "breathe") {
      return [[{ opacity: max, easing: "ease-in-out" }, { opacity: max * 0.25, easing: "ease-in-out" },
        { opacity: max }], "linear"];
    }
    return [[{ opacity: max, offset: 0 }, { opacity: max, offset: 0.4 }, { opacity: 0, offset: 0.6 },
      { opacity: 0, offset: 0.85 }, { opacity: max, offset: 1 }], "ease-in-out"];
  }

  function attach(el) {
    if (el === target) return;
    detach();
    fromNative = false;
    if (!el || !active() || !document.documentElement || document.designMode === "on" && !document.body) return;
    build();
    document.documentElement.append(host);
    if (host.popover) host.showPopover();
    target = el;
    resizer = new ResizeObserver(() => wake(300));
    resizer.observe(el);
    poll = setInterval(() => wake(0), IDLE_POLL);
    wake(400); // laisse la page se réorganiser
  }

  function detach() {
    cancelAnimationFrame(frame);
    clearInterval(poll);
    resizer?.disconnect();
    resizer = null;
    frame = 0;
    target = null;
    hideCaret();
    host?.remove();
  }

  // Position du champ à l'écran et de son contenu.
  function place() {
    const box = target.getBoundingClientRect();
    return [box.left, box.top, target.scrollLeft, target.scrollTop].map(n => n.toFixed(1)).join();
  }

  // Défilement de la page, d'un conteneur ou du champ : le navigateur déplace le texte
  // avant que nous puissions recalculer, on lui rend donc la main jusqu'à l'arrêt.
  function onScroll(e) {
    if (!target) return;
    const node = e.target;
    // Un défilement ailleurs dans la page (fil de discussion, etc.) ne nous concerne pas.
    if (node !== document && node !== target && !node.contains?.(target) && !target.contains(node)
        && !node.contains?.(target.getRootNode().host)) return;
    // Frappe : le curseur suit directement. Champ immobile (fenêtre superposée,
    // en-tête fixe) : rien à faire.
    const inside = node !== target && target.contains(node);
    if (performance.now() - typedAt < 100 || !inside && place() === origin) return wake(100);
    pause(SETTLE);
  }

  function pause(ms) {
    quietUntil = Math.max(quietUntil, performance.now() + ms);
    fromNative = true;
    hideCaret();
    wake(ms + 60); // une mesure juste après la fin de la pause
  }

  // En bout de page, le rebond déplace le contenu sans émettre de "scroll" : on se
  // fie au geste. Ailleurs, l'événement "scroll" suffit.
  function onWheel(e) {
    if (!target) return;
    const page = document.scrollingElement || document.documentElement;
    const side = Math.abs(e.deltaX) > Math.abs(e.deltaY);
    const delta = side ? e.deltaX : e.deltaY;
    const room = el => {
      const max = side ? el.scrollWidth - el.clientWidth : el.scrollHeight - el.clientHeight;
      const at = side ? el.scrollLeft : el.scrollTop;
      return max > 1 && (delta < 0 ? at > 0 : at < max - 1);
    };
    // Une page qui ne défile pas ne rebondit pas.
    if (side ? page.scrollWidth <= page.clientWidth + 1 : page.scrollHeight <= page.clientHeight + 1) return;
    // Une zone interne qui peut encore défiler absorbe le geste.
    for (const el of e.composedPath()) {
      if (el === page || el === document.body || !(el instanceof Element)) continue;
      const style = getComputedStyle(el);
      if (/auto|scroll/.test(side ? style.overflowX : style.overflowY) && room(el)) return;
    }
    if (!room(page)) pause(BOUNCE);
  }

  // Frappe ou clic : l'utilisateur est revenu, on reprend sans attendre.
  const resume = () => { quietUntil = 0; wake(); };
  const typing = () => { typedAt = performance.now(); resume(); };

  // activeElement traverse les shadow DOM ouverts.
  function focused() {
    let el = document.activeElement;
    while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
    // Mode "document entier éditable" (certains éditeurs en iframe).
    if (document.designMode === "on") return document.body;
    return editable(el);
  }
  const refresh = () => attach(focused());

  // Suppression d'une sélection ou d'une ligne entière : pas de glissement.
  document.addEventListener("beforeinput", e => {
    if (!target || !e.inputType.startsWith("delete")) return;
    const selected = "selectionStart" in target
      ? target.selectionStart !== target.selectionEnd
      : !document.getSelection()?.isCollapsed;
    if (selected || e.inputType.includes("Line")) {
      hideCaret();
      snapUntil = performance.now() + 150;
    }
  }, true);

  document.addEventListener("scroll", onScroll, { capture: true, passive: true });

  document.addEventListener("wheel", onWheel, { capture: true, passive: true });

  // Verr. Maj. : lue sur chaque événement clavier ou souris (aucune autre API ne la donne).
  function readCaps(e) {
    const on = e.getModifierState?.("CapsLock") === true;
    if (on === caps) return;
    caps = on;
    if (settings.caps) { restyle = true; wake(); }
  }
  for (const type of ["keydown", "keyup", "pointerdown"]) document.addEventListener(type, readCaps, true);

  document.addEventListener("keydown", typing, true);
  document.addEventListener("beforeinput", typing, true);
  document.addEventListener("pointerdown", resume, true);

  document.addEventListener("focusin", refresh, true);
  document.addEventListener("focusout", () => setTimeout(refresh), true);
  document.addEventListener("selectionchange", () => { if (!target) refresh(); else wake(); });
  for (const type of ["keyup", "input", "compositionupdate", "pointerup"]) {
    document.addEventListener(type, () => wake(), true);
  }
  for (const type of ["resize", "focus", "blur"]) window.addEventListener(type, () => wake(300));

  still.addEventListener("change", () => { restyle = true; wake(); });

  load().then(s => { settings = s; refresh(); }).catch(() => refresh());
  api.storage.onChanged.addListener((changes, area) => {
    if (area !== "sync") return;
    const wasActive = active();
    for (const k in changes) if (k in DEFAULTS) settings[k] = changes[k].newValue ?? DEFAULTS[k];
    sanitize(settings);
    // Activation modifiée : on repart de zéro. Sinon (épaisseur, vitesse, etc.),
    // le curseur reste en place et prend les nouveaux réglages en direct.
    if (active() !== wasActive || !target) { detach(); refresh(); }
    else { restyle = true; wake(); }
  });
})();