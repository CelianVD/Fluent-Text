// Calculs de couleur du sélecteur : conversion hexadécimal / teinte-saturation-luminosité,
// contraste (WCAG) et version « fond sombre » calculée automatiquement.
(() => {
  "use strict";
  const LIGHT_BG = "#ffffff", DARK_BG = "#121212";
  const TARGET = 4.5; // contraste minimal visé (WCAG AA, texte normal)
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  // "#abc", "abc" ou "#aabbcc" → "#aabbcc" ; null si ce n'est pas une couleur.
  function normalize(text) {
    let v = String(text).trim().toLowerCase().replace(/^#/, "");
    if (/^[0-9a-f]{3}$/.test(v)) v = [...v].map(c => c + c).join("");
    return /^[0-9a-f]{6}$/.test(v) ? "#" + v : null;
  }

  const toRgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const toHex = rgb => "#" + rgb.map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, "0")).join("");

  // Teinte 0-360, saturation et luminosité 0-100.
  function toHsl(hex) {
    const [r, g, b] = toRgb(hex).map(v => v / 255);
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    const l = (max + min) / 2;
    const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
    let h = 0;
    if (d) {
      h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
      h *= 60;
    }
    return [h, s * 100, l * 100];
  }
  function fromHsl(h, s, l) {
    s /= 100;
    l /= 100;
    const k = n => (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
    return toHex([f(0), f(8), f(4)].map(v => v * 255));
  }

  const linear = v => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const luminance = ([r, g, b]) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);

  // Contraste d'une couleur posée sur un fond, avec son opacité (le curseur est translucide :
  // on mesure la couleur obtenue une fois mélangée au fond).
  function contrast(hex, bg, alpha = 1) {
    const back = toRgb(bg);
    const mixed = toRgb(hex).map((v, i) => v * alpha + back[i] * (1 - alpha));
    const a = luminance(mixed), b = luminance(back);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  }

  // Version pour fond sombre : même teinte et même saturation, éclaircie uniquement si le
  // contraste sur #121212 est inférieur à 4,5:1.
  function autoDark(hex, alpha = 1) {
    if (contrast(hex, DARK_BG, alpha) >= TARGET) return hex;
    const [h, s, l] = toHsl(hex);
    for (let light = l + 0.5; light < 100; light += 0.5) {
      const candidate = fromHsl(h, s, light);
      if (contrast(candidate, DARK_BG, alpha) >= TARGET) return candidate;
    }
    return fromHsl(h, s, 100);
  }

  globalThis.FluentColor = { LIGHT_BG, DARK_BG, TARGET, normalize, toHsl, fromHsl, contrast, autoDark };
})();
