// Conversions de couleur et calcul de contraste (WCAG), utilisés par le popup.
(() => {
  "use strict";
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));

  function luminance(channels) {
    const [r, g, b] = channels.map(v => {
      v /= 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  // Contraste du curseur tel qu'il est vu : couleur mélangée au fond selon l'opacité.
  function contrast(color, background, alpha = 1) {
    const bg = rgb(background);
    const seen = rgb(color).map((v, i) => v * alpha + bg[i] * (1 - alpha));
    const [hi, lo] = [luminance(seen), luminance(bg)].sort((a, b) => b - a);
    return (hi + 0.05) / (lo + 0.05);
  }

  function toHex(h, s, l) {
    s /= 100;
    l /= 100;
    const f = n => {
      const k = (n + h / 30) % 12;
      const v = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
      return Math.round(v * 255).toString(16).padStart(2, "0");
    };
    return "#" + f(0) + f(8) + f(4);
  }

  function toHsl(hex) {
    const [r, g, b] = rgb(hex).map(v => v / 255);
    const max = Math.max(r, g, b), d = max - Math.min(r, g, b), l = max - d / 2;
    const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
    let h = 0;
    if (d) h = max === r ? (g - b) / d : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [Math.round((h * 60 + 360) % 360), Math.round(s * 100), Math.round(l * 100)];
  }

  // Version proposée pour un fond sombre : même teinte, éclaircie seulement si le contraste
  // est insuffisant (4,5:1 visé, au-delà du minimum de 3:1 exigé pour un élément graphique).
  function forDark(hex, alpha = 1, background = "#121212", target = 4.5) {
    if (contrast(hex, background, alpha) >= target) return hex;
    const [h, s, l0] = toHsl(hex);
    for (let l = l0 + 1; l <= 90; l++) {
      const candidate = toHex(h, s, l);
      if (contrast(candidate, background, alpha) >= target) return candidate;
    }
    return toHex(h, s, Math.max(l0, 90));
  }

  globalThis.FluentColor = { contrast, toHex, toHsl, forDark };
})();