// Mesure de la position du curseur de saisie, dans un champ classique ou un éditeur riche.
(() => {
  "use strict";
  const COPIED = ["direction", "boxSizing", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft",
    "borderTopWidth", "borderRightWidth", "borderBottomWidth", "borderLeftWidth", "fontStyle", "fontVariant",
    "fontWeight", "fontStretch", "fontSize", "fontFamily", "lineHeight", "textAlign", "textTransform",
    "textIndent", "letterSpacing", "wordSpacing", "tabSize", "overflowWrap", "wordBreak"];

  let mirror;

  // Masque le curseur quand il sort de la zone visible du champ.
  function clip(pos, box) {
    const middle = pos.y + pos.h / 2;
    if (pos.x < box.left - 1 || pos.x > box.right + 1 || middle < box.top || middle > box.bottom) return null;
    return pos;
  }

  // Position dans un input/textarea : on recopie le texte dans un bloc invisible identique,
  // posé temporairement dans `scratch`.
  function fieldRect(el, scratch) {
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
    scratch.append(mirror);
    const m = mirror.getBoundingClientRect();
    const s = marker.getBoundingClientRect();
    mirror.remove();

    const scaleX = el.offsetWidth ? box.width / el.offsetWidth : 1;
    const scaleY = el.offsetHeight ? box.height / el.offsetHeight : 1;
    const x = s.left - m.left - el.scrollLeft;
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

  globalThis.FluentMeasure = { fieldRect, richRect };
})();
