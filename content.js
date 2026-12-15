(() => {
  "use strict";
  const TYPES = ["text", "search", "url", "tel", ""];
  const COPIED = ["direction", "boxSizing", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft",
    "borderTopWidth", "borderRightWidth", "borderBottomWidth", "borderLeftWidth", "fontStyle", "fontVariant",
    "fontWeight", "fontStretch", "fontSize", "fontFamily", "lineHeight", "textAlign", "textTransform",
    "textIndent", "letterSpacing", "wordSpacing", "tabSize", "overflowWrap", "wordBreak"];

  let settings = { enabled: true, speed: 80, blink: 1100, width: 1.5, height: 90, opacity: 80, color: "auto", disabledSites: [] };
  let host, caret, blink, mirror, morph;
  let fromNative = false; // au retour d'un mouvement, on part de l'aspect du curseur natif
  const MORPH = 160;
  let typedAt = -1000; // un défilement provoqué par la frappe ne doit pas faire basculer
  let target = null, frame = 0, last = "";
  // Masquage temporaire : renouvelé à chaque image. Si l'extension est retirée ou
  // désactivée, il expire tout seul et le curseur d'origine revient.
  let hideNative = null, showFake = null;
  const LEASE = 500;
  let snapUntil = 0; // jusqu'à cet instant, le curseur se place sans glisser
  let quietUntil = 0; // jusqu'à cet instant, la page bouge : curseur natif seul
  let origin = ""; // position du champ et de son contenu : si elle change, on ne glisse pas
  const SETTLE = 60; // délai sans défilement avant de reprendre le curseur fluide
  const BOUNCE = 250; // en bout de page seulement : couvre le rebond élastique (macOS)
  let restyle = false; // un réglage a changé : on réapplique le style sans repartir de zéro

  const SENSITIVE = /\b(cc-|one-time-code|current-password|new-password)/i;
  const LIMITS = { speed: [30, 200, 80], blink: [500, 2000, 1100], width: [1, 3, 1.5], height: [60, 100, 90], opacity: [30, 100, 80] };

  // Couleurs système d'Apple : [version claire, version pour fond sombre].
  const PALETTE = {
    blue: ["#007aff", "#0a84ff"], pink: ["#ff4fa8", "#ff69b8"], red: ["#ff3b30", "#ff453a"],
    green: ["#34c759", "#30d158"], yellow: ["#ffcc00", "#ffd60a"]
  };

  // Vrai si la couleur (rgb/rgba) est claire, donc probablement posée sur un fond sombre.
  function isLight(color) {
    const n = color.match(/[\d.]+/g);
    if (!n || n.length < 3 || !color.startsWith("rgb")) return false;
    return (0.299 * n[0] + 0.587 * n[1] + 0.114 * n[2]) / 255 > 0.6;
  }

  // Les valeurs du stockage ne sont jamais utilisées sans contrôle.
  function sanitize(s) {
    if (s.color !== "auto" && !(s.color in PALETTE)) s.color = "auto";
    for (const [key, [min, max, fallback]] of Object.entries(LIMITS)) {
      s[key] = Number.isFinite(s[key]) ? Math.min(max, Math.max(min, s[key])) : fallback;
    }
    if (!Array.isArray(s.disabledSites)) s.disabledSites = [];
    return s;
  }

  // Les iframes suivent le réglage du site affiché dans l'onglet.
  function siteName() {
    const origins = location.ancestorOrigins;
    if (origins && origins.length) {
      try { return new URL(origins[origins.length - 1]).hostname; } catch (e) { /* origine opaque */ }
    }
    return location.hostname;
  }
  const active = () => settings.enabled && !settings.disabledSites.includes(siteName());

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

  // Position dans un input/textarea : on recopie le texte dans un bloc invisible identique.
  function fieldRect(el) {
    if (el.selectionStart !== el.selectionEnd) return null;
    const style = getComputedStyle(el);
    const box = el.getBoundingClientRect();
    const multi = el instanceof HTMLTextAreaElement;
    if (!mirror) mirror = document.createElement("div");
    mirror.textContent = "";
    for (const p of COPIED) mirror.style[p] = style[p];
    const border = parseFloat(style.borderLeftWidth) + parseFloat(style.borderRightWidth);
    // clientWidth exclut la barre de défilement.
    const width = multi ? el.clientWidth + border : el.offsetWidth;
    Object.assign(mirror.style, {
      position: "fixed", left: "0", top: "0", visibility: "hidden", overflow: "hidden",
      boxSizing: "border-box", borderStyle: "solid", width: width + "px", height: "auto",
      whiteSpace: multi ? "pre-wrap" : "pre"
    });
    const marker = document.createElement("span");
    marker.textContent = "​";
    mirror.append(el.value.slice(0, el.selectionStart), marker, el.value.slice(el.selectionStart) || " ");
    caret.parentNode.append(mirror);
    const m = mirror.getBoundingClientRect();
    const s = marker.getBoundingClientRect();
    mirror.remove();

    const scaleX = el.offsetWidth ? box.width / el.offsetWidth : 1;
    const scaleY = el.offsetHeight ? box.height / el.offsetHeight : 1;
    let x = s.left - m.left - el.scrollLeft;
    let y = s.top - m.top - el.scrollTop;
    // Un input centre son texte verticalement.
    if (!multi) y = (el.offsetHeight - s.height) / 2;
    return clip({ x: box.left + x * scaleX, y: box.top + y * scaleY, h: s.height * scaleY }, box);
  }

  // Position dans un éditeur riche : on interroge la sélection.
  function richRect(el) {
    const root = el.getRootNode();
    const sel = (root.getSelection ? root : document).getSelection();
    if (!sel || !sel.rangeCount || !sel.isCollapsed || !el.contains(sel.anchorNode)) return null;
    const range = sel.getRangeAt(0);
    let r = range.getClientRects()[0];
    if (!r || !r.height) {
      // Ligne vide : on se base sur l'élément qui contient le curseur.
      let node = range.startContainer;
      if (node.nodeType === 1 && node.childNodes[range.startOffset]?.nodeType === 1) {
        node = node.childNodes[range.startOffset];
        // Éditeur vidé : on descend jusqu'à la ligne réelle (paragraphe, span, br).
        while (node.firstElementChild) node = node.firstElementChild;
      }
      if (node.nodeType !== 1) node = node.parentElement;
      const b = node.getBoundingClientRect();
      const st = getComputedStyle(node);
      const size = parseFloat(st.fontSize) * 1.2;
      const line = node.nodeName === "BR" ? b.height : parseFloat(st.lineHeight) || size;
      const left = node.nodeName === "BR" ? b.left : b.left + parseFloat(st.paddingLeft) + parseFloat(st.borderLeftWidth);
      const top = node.nodeName === "BR" ? b.top : b.top + parseFloat(st.paddingTop) + parseFloat(st.borderTopWidth);
      r = { left, top: top + Math.max(0, (line - size) / 2), height: Math.min(line, size) };
    }
    return clip({ x: r.left, y: r.top, h: r.height }, el.getBoundingClientRect());
  }

  // Masque le curseur quand il sort de la zone visible du champ.
  function clip(pos, box) {
    const middle = pos.y + pos.h / 2;
    if (pos.x < box.left - 1 || pos.x > box.right + 1 || middle < box.top || middle > box.bottom) return null;
    return pos;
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

  // Boucle active uniquement pendant qu'un champ a le focus : suit défilement, zoom, animations.
  function tick() {
    if (!target) return;
    if (!target.isConnected) return detach();
    frame = requestAnimationFrame(tick);
    if (!document.hasFocus()) return hideCaret();
    const rich = !("selectionStart" in target);
    // Pendant un défilement, seul le curseur natif reste exactement collé au texte.
    if (performance.now() < quietUntil) return;
    const pos = rich ? richRect(target) : fieldRect(target);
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
    const ms = carried || performance.now() < snapUntil ? 0 : settings.speed;
    caret.style.transition = `transform ${ms}ms ease-out, height ${ms}ms ease-out`;
    let paint = color;
    if (settings.color !== "auto") {
      // Le texte du champ indique si le fond est sombre (sinon, on se fie au curseur natif).
      const text = getComputedStyle(source).color;
      paint = PALETTE[settings.color][isLight(isInvisible(text) ? color : text) ? 1 : 0];
    }
    caret.style.background = paint;
    const h = pos.h * settings.height / 100;
    const max = settings.opacity / 100;
    caret.style.width = settings.width + "px";
    caret.style.height = h + "px";
    caret.style.opacity = max;
    caret.style.display = "block";
    keepAlive();
    caret.style.transform = `translate(${pos.x - settings.width / 2}px, ${pos.y + (pos.h - h) / 2}px)`;

    morph?.cancel();
    if (fromNative) {
      fromNative = false;
      morph = caret.animate(
        [{ width: "1px", height: pos.h + "px", opacity: 1, transform: `translate(${pos.x - 0.5}px, ${pos.y}px)` }, {}],
        { duration: MORPH, easing: "ease-out" });
    }

    // Reste plein pendant la frappe, puis reprend le fondu.
    blink?.cancel();
    blink = caret.animate(
      [{ opacity: max, offset: 0 }, { opacity: max, offset: 0.4 }, { opacity: 0, offset: 0.6 },
       { opacity: 0, offset: 0.85 }, { opacity: max, offset: 1 }],
      { duration: settings.blink, delay: 400, iterations: Infinity, easing: "ease-in-out" });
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
    tick();
  }

  function detach() {
    cancelAnimationFrame(frame);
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
    if (performance.now() - typedAt < 100 || !inside && place() === origin) return;
    pause(SETTLE);
  }

  function pause(ms) {
    quietUntil = Math.max(quietUntil, performance.now() + ms);
    fromNative = true;
    hideCaret();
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
  const resume = () => { quietUntil = 0; };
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

  document.addEventListener("keydown", typing, true);
  document.addEventListener("beforeinput", typing, true);
  document.addEventListener("pointerdown", resume, true);

  document.addEventListener("focusin", refresh, true);
  document.addEventListener("focusout", () => setTimeout(refresh), true);
  document.addEventListener("selectionchange", () => { if (!target) refresh(); });

  browser.storage.local.get(settings).then(s => { settings = sanitize(s); refresh(); });
  browser.storage.onChanged.addListener(changes => {
    const wasActive = active();
    for (const k in changes) settings[k] = changes[k].newValue;
    sanitize(settings);
    // Activation modifiée : on repart de zéro. Sinon (épaisseur, vitesse, etc.),
    // le curseur reste en place et prend les nouveaux réglages en direct.
    if (active() !== wasActive || !target) { detach(); refresh(); }
    else restyle = true;
  });
})();