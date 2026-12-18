// Partie commune au popup et à la page des paramètres : traduction, enregistrement des
// réglages, curseurs, sélecteur de couleur, Verr. Maj., réinitialisation et aperçu en direct.
(() => {
  "use strict";
  const { api, LIMITS, PRESETS, load } = FluentSettings;
  const C = FluentColor;
  const $ = id => document.getElementById(id);
  const t = key => api.i18n.getMessage(key);

  // Petit constructeur d'éléments (évite innerHTML).
  function h(tag, props = {}, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === "class") el.className = v;
      else if (k === "text") el.textContent = v;
      else if (k.startsWith("aria-") || k === "role") el.setAttribute(k, v);
      else el[k] = v;
    }
    el.append(...kids);
    return el;
  }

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
  function discard() {
    clearTimeout(timer);
    timer = 0;
    pending = {};
  }
  addEventListener("pagehide", flush);

  // Traduction de l'interface.
  function translate() {
    document.documentElement.lang = api.i18n.getUILanguage();
    for (const el of document.querySelectorAll("[data-i18n]")) el.textContent = t(el.dataset.i18n);
    for (const el of document.querySelectorAll("[data-i18n-label]")) {
      el.setAttribute("aria-label", t(el.dataset.i18nLabel));
      el.title = t(el.dataset.i18nLabel);
    }
    for (const el of document.querySelectorAll("[data-i18n-aria]")) el.setAttribute("aria-label", t(el.dataset.i18nAria));
    for (const el of document.querySelectorAll("[data-i18n-placeholder]")) el.placeholder = t(el.dataset.i18nPlaceholder);
  }

  // ---- Curseurs ---------------------------------------------------------------------
  const UNITS = { speed: " ms", blink: " ms", width: " px", height: " %", opacity: " %" };
  function setupSliders(s, onChange) {
    const shows = [];
    for (const [key, unit] of Object.entries(UNITS)) {
      const input = $(key);
      const [min, max, step] = LIMITS[key];
      Object.assign(input, { min, max, step });
      const show = () => {
        $(key + "Value").textContent = input.value + unit;
        input.style.setProperty("--fill", (input.value - input.min) / (input.max - input.min) * 100 + "%");
      };
      shows.push(() => { input.value = s[key]; show(); });
      input.oninput = () => {
        show();
        s[key] = Number(input.value);
        save({ [key]: s[key] });
        onChange(key);
      };
    }
    return () => shows.forEach(f => f());
  }

  // ---- Couleur du curseur -----------------------------------------------------------
  // Pastilles (automatique, préréglages, personnalisée) + sélecteur repliable avec deux
  // onglets : la couleur sur fond clair et celle sur fond sombre.
  function setupColor(s) {
    const MODES = ["light", "dark"];
    const alpha = () => s.opacity / 100;
    const ratioFormat = new Intl.NumberFormat(api.i18n.getUILanguage(), { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    let mode = "light";
    let custom = s.color === "auto" ? "#007aff" : s.color; // dernière couleur choisie
    // Le sélecteur n'existe que si la pastille multicolore est choisie. Un indicateur à part est
    // nécessaire : la dernière couleur personnalisée peut être identique à un préréglage.
    let customMode = s.color !== "auto" && !Object.values(PRESETS).includes(s.color);
    const cache = {}; // teinte/saturation/luminosité par onglet (évite les arrondis pendant le glissement)
    const el = {};

    const lightHex = () => (s.color === "auto" ? custom : s.color);
    const darkHex = () => s.colorDark || C.autoDark(lightHex(), alpha());
    const shown = m => (m === "light" ? lightHex() : darkHex());
    // Couleur réellement obtenue : en mode automatique, celle du champ (noir ou blanc).
    const applied = m => (s.color === "auto" ? (m === "light" ? "#000000" : "#ffffff") : shown(m));
    const hslOf = m => {
      const hex = shown(m);
      if (cache[m]?.hex !== hex) cache[m] = { hex, hsl: C.toHsl(hex) };
      return cache[m].hsl;
    };

    function persist() {
      save({ color: s.color, colorDark: s.colorDark, darkAuto: s.darkAuto });
      render();
    }
    function setLight(hex) {
      s.color = custom = hex;
      // La version sombre suit tant qu'on ne l'a pas modifiée elle-même.
      if (s.darkAuto || !s.colorDark) {
        s.darkAuto = true;
        s.colorDark = C.autoDark(hex, alpha());
      }
      persist();
    }
    function setDark(hex) {
      if (s.color === "auto") s.color = custom;
      s.colorDark = hex;
      s.darkAuto = false;
      persist();
    }
    const commit = hex => (mode === "light" ? setLight(hex) : setDark(hex));

    function onHsl() {
      const hsl = [el.hue, el.sat, el.lig].map(r => Number(r.input.value));
      const hex = C.fromHsl(...hsl);
      cache[mode] = { hex, hsl };
      commit(hex);
    }

    const slider = (key, max) => {
      const input = h("input", { type: "range", class: "hsl", min: 0, max, step: 1, oninput: onHsl });
      const value = h("b");
      return { input, value, label: h("label", { class: "slider" }, h("span", { text: t(key) }), value, input) };
    };
    el.hue = slider("hue", 360);
    el.sat = slider("saturation", 100);
    el.lig = slider("lightness", 100);

    const select = m => { mode = m; render(); };
    const tab = m => {
      const btn = h("button", { type: "button", class: "tab", role: "tab", onclick: () => select(m) },
        h("span", { class: "dot" }), h("span", { text: t(m === "light" ? "onLight" : "onDark") }));
      el[m + "Tab"] = btn;
      return btn;
    };
    const card = m => {
      const bar = h("span", { class: "bar" });
      const ratio = h("b");
      const btn = h("button", { type: "button", class: "card " + m, onclick: () => select(m) },
        h("span", { class: "sample" }, "Fluent", bar),
        h("span", { class: "cap" }, h("span", { text: t(m === "light" ? "onLight" : "onDark") }), ratio));
      el[m] = { btn, bar, ratio };
      return btn;
    };

    el.hex = h("input", {
      type: "text", id: "hex", maxLength: 7, spellcheck: false, autocomplete: "off",
      oninput: () => {
        const hex = C.normalize(el.hex.value);
        el.hex.classList.toggle("invalid", !hex && el.hex.value !== "");
        if (hex) commit(hex);
      },
      onblur: () => { el.hex.value = shown(mode); el.hex.classList.remove("invalid"); }
    });
    el.note = h("span", { class: "note", text: t("darkFollows") });
    el.auto = h("button", {
      type: "button", class: "pill", text: t("darkAuto"),
      onclick: () => {
        s.darkAuto = true;
        s.colorDark = C.autoDark(lightHex(), alpha());
        persist();
      }
    });

    const picker = h("details", { class: "picker fold" },
      h("summary", {}, h("span", { text: t("pickerTitle") })),
      h("div", { class: "tabs", role: "tablist" }, tab("light"), tab("dark")),
      h("div", { class: "hexrow" }, h("label", { htmlFor: "hex", text: t("hexLabel") }), el.hex, el.note, el.auto),
      el.hue.label, el.sat.label, el.lig.label,
      h("div", { class: "cards" }, card("light"), card("dark")));
    $("picker").replaceWith(picker);

    const swatches = [...document.querySelectorAll("input[name=color]")];
    for (const r of swatches) {
      r.onchange = () => {
        if (!r.checked) return;
        customMode = r.value === "custom";
        if (r.value === "auto") { s.color = "auto"; persist(); return; }
        if (r.value === "custom") { picker.open = true; setLight(custom); return; }
        s.darkAuto = true; // un préréglage est un choix complet : la version sombre repart en automatique
        setLight(PRESETS[r.value]);
      };
    }

    function render() {
      const a = alpha();
      for (const m of MODES) {
        const on = m === mode, c = applied(m);
        el[m + "Tab"].setAttribute("aria-selected", on);
        el[m + "Tab"].firstChild.style.background = c;
        el[m].btn.setAttribute("aria-pressed", on);
        el[m].bar.style.background = c;
        el[m].bar.style.opacity = a;
        // Arrondi vers le bas : « 4,5 » n'est affiché que si le seuil est réellement atteint.
        const ratio = C.contrast(c, m === "light" ? C.LIGHT_BG : C.DARK_BG, a);
        el[m].ratio.textContent = ratioFormat.format(Math.floor(ratio * 10) / 10) + ":1";
        el[m].ratio.classList.toggle("low", ratio < C.TARGET);
      }
      if (document.activeElement !== el.hex) {
        el.hex.value = shown(mode);
        el.hex.classList.remove("invalid");
      }
      const [hue, sat, lig] = hslOf(mode);
      el.hue.input.value = hue;
      el.sat.input.value = sat;
      el.lig.input.value = lig;
      el.hue.value.textContent = Math.round(hue) + "°";
      el.sat.value.textContent = Math.round(sat) + " %";
      el.lig.value.textContent = Math.round(lig) + " %";
      const track = (el_, css) => el_.input.style.setProperty("--track", css);
      track(el.hue, "linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)");
      track(el.sat, `linear-gradient(to right, hsl(${hue} 0% ${lig}%), hsl(${hue} 100% ${lig}%))`);
      track(el.lig, `linear-gradient(to right, #000, hsl(${hue} ${sat}% 50%), #fff)`);
      el.auto.hidden = !(mode === "dark" && !s.darkAuto);
      el.note.hidden = !(mode === "dark" && s.darkAuto);

      const preset = Object.keys(PRESETS).find(k => PRESETS[k] === s.color);
      // Réglages modifiés ailleurs (import…) : on suit la couleur enregistrée.
      if (s.color === "auto") customMode = false;
      else if (!preset) customMode = true;
      const current = s.color === "auto" ? "auto" : (customMode ? "custom" : preset);
      picker.hidden = !customMode;
      for (const r of swatches) r.checked = r.value === current;
    }

    // Le contraste dépend de l'opacité : la version sombre automatique la suit.
    function opacityChanged() {
      if (s.darkAuto && s.color !== "auto") {
        const dark = C.autoDark(s.color, alpha());
        if (dark !== s.colorDark) {
          s.colorDark = dark;
          save({ colorDark: dark });
        }
      }
      render();
    }
    // Premier passage : la version sombre est calculée et enregistrée, ce qui fait passer
    // le curseur de « une seule couleur partout » à « une couleur par fond ».
    function ensureDark() {
      if (s.colorDark) return;
      s.darkAuto = true;
      if (s.color === "auto") return;
      s.colorDark = C.autoDark(s.color, alpha());
      save({ colorDark: s.colorDark, darkAuto: true });
    }
    return { render, opacityChanged, ensureDark };
  }

  // ---- Verr. Maj. -------------------------------------------------------------------
  function setupCaps(s) {
    const swatches = [...document.querySelectorAll("input[name=capsColor]")];
    for (const r of swatches) r.onchange = () => { if (r.checked) { s.capsColor = r.value; save({ capsColor: r.value }); } };
    for (const key of ["caps", "capsBig"]) {
      $(key).onchange = e => {
        s[key] = e.target.checked;
        if (key === "caps") $("capsOptions").hidden = !s.caps;
        save({ [key]: s[key] });
      };
    }
    return () => {
      (swatches.find(r => r.value === s.capsColor) || swatches[0]).checked = true;
      for (const key of ["caps", "capsBig"]) $(key).checked = s[key];
      $("capsOptions").hidden = !s.caps;
    };
  }

  // ---- Réinitialisation, après confirmation : tous les réglages, listes de sites comprises.
  function setupReset() {
    const ask = on => {
      $("confirm").hidden = !on;
      $("reset").hidden = on;
      (on ? $("no") : $("reset")).focus();
    };
    $("reset").onclick = () => ask(true);
    $("no").onclick = () => ask(false);
    $("yes").onclick = async () => {
      discard();
      await api.storage.sync.clear();
      location.reload();
    };
  }

  // ---- Aperçu en direct -------------------------------------------------------------
  // Le texte s'écrit tout seul, puis s'efface, en boucle. Les réglages s'appliquent au
  // curseur pendant la frappe, sans que l'animation reparte du début. Si on clique dans le
  // champ pour écrire soi-même, la frappe automatique s'arrête ; elle reprend dès qu'on
  // retouche à un réglage.
  function setupPreview() {
    const preview = $("preview");
    const PHRASES = [t("previewOne"), t("previewTwo")];
    let auto = true;
    let run = 0; // numéro de la boucle en cours : une seule tourne à la fois
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const put = text => {
      preview.value = text;
      preview.setSelectionRange(text.length, text.length);
    };
    // Autre champ de texte que l'aperçu (code hexadécimal, adresse d'un site…).
    const isText = el => el !== preview && (el instanceof HTMLTextAreaElement
      || el instanceof HTMLInputElement && ["text", "search", "url"].includes(el.type));
    const stop = () => { auto = false; run++; };
    function resume() {
      if (auto) return;
      auto = true;
      demo();
    }

    // Pendant la démo, les réglages peuvent prendre le focus sans que content.js le sache :
    // il garde ainsi le faux curseur dans l'aperçu. On écoute sur la fenêtre (phase de
    // capture) : elle reçoit l'événement avant le document, donc avant content.js. Seule la
    // prise de focus de l'aperçu est transmise. Un autre champ de texte arrête la démo :
    // le curseur fluide l'accompagne alors.
    for (const type of ["focusin", "focusout"]) {
      window.addEventListener(type, e => {
        if (!auto) return;
        if (type === "focusin" && isText(e.target)) return stop();
        if (!(type === "focusin" && e.target === preview)) e.stopPropagation();
      }, true);
    }
    // Clic dans l'aperçu ou un autre champ de texte : on écrit soi-même. Clic ailleurs
    // (réglages) : la démo reprend.
    document.addEventListener("pointerdown", e => (e.target === preview || isText(e.target) ? stop() : resume()), true);
    document.addEventListener("input", e => { if (e.target !== preview && !isText(e.target)) resume(); }, true);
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
  }

  // Charge les réglages et branche tout ce qui est commun aux deux pages.
  async function start() {
    translate();
    const s = await load();
    const renderers = []; // fonctions propres à chaque page, rappelées quand l'état change
    const color = setupColor(s);
    const renderSliders = setupSliders(s, key => { if (key === "opacity") color.opacityChanged(); });
    const renderCaps = setupCaps(s);
    const renderExtra = () => renderers.forEach(fn => fn());

    $("enabled").onchange = e => {
      s.enabled = e.target.checked;
      save({ enabled: s.enabled });
      renderExtra();
    };
    function render() {
      $("enabled").checked = s.enabled;
      renderSliders();
      renderCaps();
      color.render();
      renderExtra();
    }
    // Recharge les réglages (modifiés ailleurs, importés…) sans écraser une saisie en cours.
    async function refresh() {
      if (timer) return;
      Object.assign(s, await load());
      render();
    }

    color.ensureDark();
    render();
    setupReset();
    setupPreview();
    // Les animations des interrupteurs ne démarrent qu'une fois les valeurs chargées.
    requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add("ready")));
    return { s, save, flush, discard, render, refresh, renderers, ensureDark: color.ensureDark };
  }

  globalThis.FluentPanel = { $, t, h, start };
})();