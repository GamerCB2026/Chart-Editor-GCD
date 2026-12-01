/* V0.8.3 — Animation Editor: formato vertical móvil (estilo Funky Maker Mobile) */
(function aeVerticalInit() {
    const KEY = "gcd-ae-vertical"; // auto | on | off
    const TABS = [["spr", "fa-images", "Sprites"], ["off", "fa-up-down-left-right", "Offsets"], ["transp", "fa-clone", "Transp."], ["flip", "fa-left-right", "Flip X"], ["imp", "fa-file-import", "Importar"], ["play", "fa-play", "Play"]];
    let tab = "spr";
    const modo = () => localStorage.getItem(KEY) || "auto";
    const auto = () => window.innerHeight > window.innerWidth; // solo con la ventana realmente en vertical (en PC horizontal no se permite)
    const ctl = (c) => document.querySelector(`#ae-controles [data-c="${c}"]`);
    function montar() {
        const ed = document.getElementById("anim-editor"); if (!ed || document.getElementById("ae-vt-tabs")) return;
        const drop = ed.querySelector('[data-ae-tema="dark"]'); if (drop) { const b = document.createElement("button"); b.id = "ae-vt-btn"; b.type = "button"; b.innerHTML = '<i class="fa-solid fa-mobile-screen"></i> Vista vertical (móvil) <span class="k" id="ae-vt-k"></span>'; drop.after(b);
            b.addEventListener("click", (e) => { e.stopPropagation(); const m = modo(), sig = m === "auto" ? (auto() ? "off" : "on") : m === "on" ? "off" : "auto"; localStorage.setItem(KEY, sig); aplicar(); }); }
        const nav = document.createElement("nav"); nav.id = "ae-vt-tabs"; nav.className = "ae-vt-tabs";
        nav.innerHTML = TABS.map(([k, i, t]) => `<button type="button" data-vt="${k}"><i class="fa-solid ${i}"></i><span>${t}</span></button>`).join("");
        ed.appendChild(nav);
        nav.addEventListener("click", (e) => { const b = e.target.closest("[data-vt]"); if (!b) return; const k = b.dataset.vt;
            if (k === "spr" || k === "off") { const cer = ed.classList.contains("ae-vt-cerrado"); ed.classList.toggle("ae-vt-cerrado", tab === k && !cer); tab = k; setTimeout(aplicar, 0); }
            else if (k === "imp") { const i = document.getElementById("ae-btn-importar"); if (i) i.click(); }
            else { const c = ctl(k); if (c) c.click(); else aviso(k === "play" ? "Elige una animación para reproducir" : "Primero importa o elige un sprite"); }
            pintar(); });
        // los controles se re-renderizan: refresca estados
        const obs = new MutationObserver(() => pintar()); const cc = document.getElementById("ae-controles"); if (cc) obs.observe(cc, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
    }
    function aviso(t) { let d = document.getElementById("ae-vt-toast"); if (!d) { d = document.createElement("div"); d.id = "ae-vt-toast"; document.getElementById("anim-editor").appendChild(d); } d.textContent = t; d.classList.add("on"); clearTimeout(d._h); d._h = setTimeout(() => d.classList.remove("on"), 1800); }
    function pintar() {
        const ed = document.getElementById("anim-editor"), nav = document.getElementById("ae-vt-tabs"); if (!ed || !nav) return;
        ed.dataset.vt = tab; const cerr = ed.classList.contains("ae-vt-cerrado");
        nav.querySelectorAll("[data-vt]").forEach((b) => { const k = b.dataset.vt, c = ctl(k);
            b.classList.toggle("on", (k === tab && !cerr) || ((k === "transp" || k === "flip" || k === "play") && !!c && c.classList.contains("on")));
            b.classList.toggle("off", (k === "transp" || k === "flip" || k === "play") && !c);
            if (k === "play") { const pl = c && (c.classList.contains("on") || /pause/.test(c.innerHTML)); b.innerHTML = `<i class="fa-solid ${pl ? "fa-pause" : "fa-play"}"></i><span>${pl ? "Pausa" : "Play"}</span>`; } });
        const k = document.getElementById("ae-vt-k"); if (k) k.textContent = modo();
    }
    function aplicar() {
        montar(); const ed = document.getElementById("anim-editor"); if (!ed) return;
        const m = modo(), on = auto() && m !== "off";
        const antes = ed.classList.contains("ae-vertical"); ed.classList.toggle("ae-vertical", on);
        const mini = document.getElementById("ae-mini"); if (on && mini) mini.classList.remove("min");
        pintar(); if (antes !== on || on) setTimeout(() => { if (typeof aeAjustar === "function" && typeof ae !== "undefined" && ae.abierto) aeAjustar(); else window.dispatchEvent(new Event("resize")); if (on && antes !== on) centrar(); }, 30);
    }
    function centrar() { setTimeout(() => { const c = ctl("centrar"); if (c) c.click(); }, 60); }
    window.aeVerticalAplicar = aplicar;
    (function vigilar() { const ed = document.getElementById("anim-editor"); if (!ed) return; let oculto = ed.classList.contains("hidden");
        new MutationObserver(() => { const h = ed.classList.contains("hidden"); if (oculto && !h && ed.classList.contains("ae-vertical")) setTimeout(() => { aplicar(); centrar(); }, 250); oculto = h; }).observe(ed, { attributes: true, attributeFilter: ["class"] }); })();
    window.addEventListener("resize", () => { const ed = document.getElementById("anim-editor"); if (ed && ed.classList.contains("ae-vertical") !== (auto() && modo() !== "off")) aplicar(); });
    window.addEventListener("orientationchange", () => setTimeout(aplicar, 200));
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", aplicar); else aplicar();
})();
