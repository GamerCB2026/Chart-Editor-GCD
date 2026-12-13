/* V0.8.3 — Proyectos Shader Editor (PRÓXIMAMENTE, V0.9.0 Beta 2) */
function shdProximamente() {
    const m = "El Shader Editor llega en la V0.9.0 Beta 2. ¡Paciencia, estimado espectador! 💔";
    let t = document.getElementById("shd-toast"); if (!t) { t = document.createElement("div"); t.id = "shd-toast"; document.body.appendChild(t); }
    t.textContent = m; t.classList.add("on"); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("on"), 2600);
}
(function shdInit() {
    const sync = () => { const p = document.getElementById("panel-shd"); document.body.classList.toggle("shd-editor-mode", !!(p && p.classList.contains("active"))); };
    document.addEventListener("click", (e) => { if (e.target.closest(".tab-btn")) setTimeout(sync, 0); });
    if (typeof window.switchTab === "function" && !window.switchTab._shd) { const o = window.switchTab; window.switchTab = function () { const r = o.apply(this, arguments); setTimeout(sync, 0); return r; }; window.switchTab._shd = true; }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", sync); else sync();
})();
