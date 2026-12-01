/* V0.8.3 — ComodidadGCD: ayudas mínimas de comodidad. No cambia la lógica de ningún editor. */
(function () {
  "use strict";
  var root = document.documentElement;
  // 1) Teclado virtual: marca el estado para que los modales no queden tapados y acerca el campo enfocado.
  var vv = window.visualViewport;
  if (vv) {
    var base = vv.height;
    var chk = function () { root.classList.toggle("cmg-keyboard", vv.height < base - 120); };
    vv.addEventListener("resize", chk);
    window.addEventListener("orientationchange", function () { setTimeout(function () { base = vv.height; }, 400); });
  }
  document.addEventListener("focusin", function (e) {
    var t = e.target;
    if (!t || !/^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName)) return;
    setTimeout(function () { try { t.scrollIntoView({ block: "center", behavior: "smooth" }); } catch (x) {} }, 280);
  });
  // 2) Tooltips suaves en PC: reutiliza el title que ya traen los botones, sin tocar su HTML lógico.
  if (window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
    var poner = function (scope) {
      (scope || document).querySelectorAll(".stg-menu-btn[title], .ae-menu-btn[title], .ce-menu-btn[title], .ce-btn[title], .stg-win-head button[title], .ce-win-h button[title]").forEach(function (b) {
        if (b.dataset.cmgTip) return;
        b.dataset.cmgTip = "1"; b.dataset.tip = b.getAttribute("title"); b.classList.add("cmg-tip");
        b.removeAttribute("title"); // evita el tooltip nativo duplicado
      });
    };
    poner();
    var moRaf = 0;
    new MutationObserver(function (muts) {
      var hay = false;
      for (var i = 0; i < muts.length; i++) {
        if (muts[i].addedNodes && muts[i].addedNodes.length) { hay = true; break; }
      }
      if (!hay || moRaf) return;
      moRaf = requestAnimationFrame(function () { moRaf = 0; poner(); });
    }).observe(document.body, { childList: true, subtree: true });
  }
})();
