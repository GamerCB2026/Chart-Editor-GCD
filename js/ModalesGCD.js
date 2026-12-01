// V0.8.3 Ronda 10 — Avisos dentro de la página (sin alert/confirm/prompt nativos)
// y protección de la pantalla completa al abrir selectores de archivos/carpetas.
(function () {
    "use strict";
    let abiertos = 0;
    function crear(titulo, mensaje, opciones) {
        return new Promise((resolver) => {
            const fondo = document.createElement("div");
            fondo.className = "gcd-dlg-fondo";
            fondo.innerHTML = `<div class="gcd-dlg" role="dialog" aria-modal="true"><div class="gcd-dlg-head"><span></span></div><div class="gcd-dlg-body"><p class="gcd-dlg-msg"></p></div><div class="gcd-dlg-btns"></div></div>`;
            fondo.querySelector(".gcd-dlg-head span").textContent = titulo;
            fondo.querySelector(".gcd-dlg-msg").textContent = String(mensaje ?? "");
            let input = null;
            if (opciones.entrada) {
                input = document.createElement("input"); input.className = "gcd-dlg-input"; input.value = opciones.valor ?? "";
                fondo.querySelector(".gcd-dlg-body").appendChild(input);
            }
            const cerrar = (v) => { fondo.remove(); abiertos--; document.removeEventListener("keydown", tecla, true); resolver(v); };
            const btns = fondo.querySelector(".gcd-dlg-btns");
            opciones.botones.forEach((b) => {
                const x = document.createElement("button"); x.type = "button"; x.className = "gcd-dlg-btn" + (b.main ? " main" : ""); x.textContent = b.t;
                x.onclick = () => cerrar(b.v === "input" ? input.value : b.v); btns.appendChild(x);
            });
            const tecla = (e) => {
                if (e.key === "Escape") { e.preventDefault(); cerrar(opciones.cancelar); }
                else if (e.key === "Enter") { e.preventDefault(); const m = opciones.botones.find((b) => b.main) || opciones.botones[0]; cerrar(m.v === "input" ? input.value : m.v); }
                e.stopImmediatePropagation();
            };
            document.addEventListener("keydown", tecla, true);
            abiertos++;
            document.body.appendChild(fondo);
            (input || btns.querySelector(".main") || btns.lastChild).focus();
            if (input) input.select();
        });
    }
    window.gcdAlerta = (mensaje, titulo) => crear(titulo || "Aviso", mensaje, { botones: [{ t: "Aceptar", v: undefined, main: true }], cancelar: undefined });
    window.gcdConfirmar = (mensaje, titulo, si, no) => crear(titulo || "Confirmar", mensaje, { botones: [{ t: no || "Cancelar", v: false }, { t: si || "Aceptar", v: true, main: true }], cancelar: false });
    window.gcdPedirTexto = (mensaje, valor, titulo) => crear(titulo || "Escribe", mensaje, { entrada: true, valor, botones: [{ t: "Cancelar", v: null }, { t: "Aceptar", v: "input", main: true }], cancelar: null });
    window.gcdModalAbierto = () => abiertos > 0;
    // alert() nativo saca de la pantalla completa en varios navegadores: se reemplaza por el aviso de la página.
    window.alert = (m) => { window.gcdAlerta(m); };

    // ---------- Pantalla completa que no se pierde ----------
    const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement || null;
    let deseado = !!fsEl(), pendiente = false, enSelector = 0;
    window.gcdSalidaFSIntencional = () => { deseado = false; pendiente = false; };
    function pedirFS() {
        const el = document.documentElement, req = el.requestFullscreen || el.webkitRequestFullscreen;
        if (!req || fsEl()) { pendiente = false; return; }
        try { Promise.resolve(req.call(el, { navigationUI: "hide" })).then(() => { pendiente = false; }).catch(() => {}); } catch (e) {}
    }
    function onCambio() {
        if (fsEl()) { deseado = true; pendiente = false; return; }
        if (deseado && (Date.now() < enSelector || document.hidden || !document.hasFocus())) pendiente = true;
        else deseado = false;
    }
    document.addEventListener("fullscreenchange", onCambio);
    document.addEventListener("webkitfullscreenchange", onCambio);
    // Cualquier <input type=file> (con o sin carpeta) que se abra.
    document.addEventListener("click", (e) => {
        const t = e.target;
        if (t && t.tagName === "INPUT" && t.type === "file" && deseado) enSelector = Date.now() + 10 * 60 * 1000;
    }, true);
    const volver = () => {
        if (!enSelector) return;
        enSelector = Date.now() + 1500;
        setTimeout(() => { if (pendiente || (deseado && !fsEl())) { pendiente = true; pedirFS(); } }, 60);
    };
    window.addEventListener("focus", volver);
    document.addEventListener("change", (e) => { if (e.target && e.target.type === "file") volver(); }, true);
    document.addEventListener("cancel", (e) => { if (e.target && e.target.type === "file") volver(); }, true);
    // Si el navegador exige un gesto, se vuelve a pedir en el siguiente toque/tecla.
    const gesto = () => { if (pendiente && deseado && !fsEl()) pedirFS(); };
    document.addEventListener("pointerdown", gesto, true);
    document.addEventListener("keydown", gesto, true);
})();
