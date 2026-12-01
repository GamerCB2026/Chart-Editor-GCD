// V0.8.3 B1 r14 — Stage Editor: "Modo Vertical" (apartado exclusivo para pantallas en vertical,
// inspirado en editores móviles tipo Funky Maker: Mobile; diseño propio GCD).
// Vista previa arriba, panel de herramientas y barra de pestañas grande abajo. Pinch = zoom, arrastrar = mover/paneo, tocar = seleccionar.
const STG_VM_KEY = "gcd_stg_vertical"; // "auto" | "on" | "off"
let stgVmPestana = "obj";
function stgVmPref() { return localStorage.getItem(STG_VM_KEY) || "auto"; }
function stgVmActivo() {
    const p = stgVmPref();
    return p === "on" || (p === "auto" && window.matchMedia("(orientation: portrait)").matches && innerWidth < 900);
}
const STG_VM_TABS = [
    ["obj", "fa-cubes", "Objetos"], ["pj", "fa-user", "Personajes"], ["prop", "fa-sliders", "Propiedades"],
    ["cam", "fa-video", "Cámara"], ["test", "fa-play", "Probar"], ["arc", "fa-box-archive", "Archivo"]];
function stgVmBtn(icono, txt, fn, extra) {
    const b = document.createElement("button"); b.type = "button"; b.className = "stg-vm-btn" + (extra ? " " + extra : "");
    b.innerHTML = `<i class="fa-solid ${icono}"></i><span></span>`; b.querySelector("span").textContent = txt;
    b.onclick = (e) => { e.stopPropagation(); fn(b); };
    return b;
}
function stgVmGrupo(titulo, btns, cls) {
    const g = document.createElement("div"); g.className = "stg-vm-grupo";
    if (titulo) { const h = document.createElement("div"); h.className = "stg-vm-tit"; h.textContent = titulo; g.appendChild(h); }
    const r = document.createElement("div"); r.className = "stg-vm-fila " + (cls || ""); btns.forEach((b) => r.appendChild(b)); g.appendChild(r);
    return g;
}
function stgVmPad() {
    const mv = (dx, dy) => () => stgMover(dx * stg.moveStep, dy * stg.moveStep);
    const pad = stgVmGrupo("Mover selección", [
        stgVmBtn("fa-arrow-left", "", mv(-1, 0)), stgVmBtn("fa-arrow-up", "", mv(0, -1)), stgVmBtn("fa-arrow-down", "", mv(0, 1)), stgVmBtn("fa-arrow-right", "", mv(1, 0)),
        stgVmBtn("fa-ruler", "Paso: " + stg.moveStep + "px", () => { stg.moveStep = STG_MOVE_STEPS[(STG_MOVE_STEPS.indexOf(stg.moveStep) + 1) % STG_MOVE_STEPS.length]; stgActualizarBarra(); stgVmPintar(); }, "ancho")], "pad");
    return pad;
}
function stgVmRotar(sig) { const pr = stgPropSel(); if (!pr) return stgToast("Selecciona un objeto primero."); stgAccion(); pr.angle = (pr.angle || 0) + sig * stg.angleStep; stgRefrescarTodo(); }
function stgVmVentana(w) { stgAbrirVentana(w, true); }
function stgVmPintar() {
    const panel = document.getElementById("stg-vm-panel"); if (!panel || !stg.stage) return;
    const top = document.getElementById("stg-vm-nombre"); if (top) top.textContent = stg.stage.data.name || "Stage";
    const sel = document.getElementById("stg-vm-sel");
    if (sel) sel.textContent = stg.modo === "chars" ? (stg.sel ? "Personaje: " + stg.sel.toUpperCase() : "Toca un personaje") : (stgPropSel() ? "Objeto: " + stgPropSel().name : "Toca un objeto");
    document.querySelectorAll(".stg-vm-tab").forEach((t) => t.classList.toggle("on", t.dataset.tab === stgVmPestana));
    panel.innerHTML = "";
    const add = (g) => panel.appendChild(g);
    const ir = (modo) => { if (stg.modo !== modo) { stg.modo = modo; _stgRefrescarR14(); } };
    if (stgVmPestana === "obj") {
        ir("assets");
        const lista = document.createElement("div"); lista.className = "stg-vm-lista";
        stg.stage.data.props.forEach((p, i) => {
            const b = stgVmBtn("fa-image", p.name, () => { stg.modo = "assets"; stg.selObj = i; const k = stgCajaProp(p, 0); stg.cam.x = k.x + k.w / 2; stg.cam.y = k.y + k.h / 2; stgRefrescarTodo(); }, "item" + (stg.selObj === i ? " on" : ""));
            lista.appendChild(b);
        });
        if (!stg.stage.data.props.length) { const v = document.createElement("p"); v.className = "stg-vm-vacio"; v.textContent = "Aún no hay objetos. Toca «Nuevo» para agregar uno."; lista.appendChild(v); }
        add(stgVmGrupo("Objetos del stage", [lista], "full"));
        add(stgVmGrupo("Acciones", [stgVmBtn("fa-square-plus", "Nuevo", () => stgMenu("newobj"), "main"), stgVmBtn("fa-magnifying-glass", "Buscar", () => stgMenu("find")),
            stgVmBtn("fa-copy", "Copiar", () => stgMenu("copy")), stgVmBtn("fa-scissors", "Cortar", () => stgMenu("cut")), stgVmBtn("fa-paste", "Pegar", () => stgMenu("paste")),
            stgVmBtn("fa-trash", "Borrar", () => stgMenu("delete"), "peligro"), stgVmBtn("fa-xmark", "Ninguno", () => stgMenu("none"))]));
        add(stgVmPad());
        add(stgVmGrupo("Girar", [stgVmBtn("fa-rotate-left", "-" + stg.angleStep + "°", () => stgVmRotar(-1)), stgVmBtn("fa-rotate-right", "+" + stg.angleStep + "°", () => stgVmRotar(1)),
            stgVmBtn("fa-compass-drafting", "Ángulo: " + stg.angleStep + "°", () => { stg.angleStep = STG_ANGLE_STEPS[(STG_ANGLE_STEPS.indexOf(stg.angleStep) + 1) % STG_ANGLE_STEPS.length]; stgActualizarBarra(); stgVmPintar(); }, "ancho")]));
    } else if (stgVmPestana === "pj") {
        ir("chars");
        add(stgVmGrupo("Elige personaje", ["bf", "dad", "gf"].map((k) => stgVmBtn("fa-user", k.toUpperCase(), () => { stg.modo = "chars"; stg.sel = k; stgRefrescarTodo(); }, "grande" + (stg.sel === k ? " on" : "")))));
        add(stgVmGrupo("Personaje", [stgVmBtn("fa-file-import", "Cargar / editar personaje", () => { if (!stg.sel) { stg.sel = "bf"; stgRefrescarTodo(); } stgVmVentana("char"); }, "main ancho")]));
        add(stgVmPad());
    } else if (stgVmPestana === "prop") {
        add(stgVmGrupo("Ventanas", [stgVmBtn("fa-sliders", "Propiedades del objeto", () => stgVmVentana("props")), stgVmBtn("fa-image", "Gráfico del objeto", () => stgVmVentana("graphic")),
            stgVmBtn("fa-film", "Animaciones del objeto", () => stgVmVentana("anims")), stgVmBtn("fa-user-gear", "Propiedades del personaje", () => stgVmVentana("char")),
            stgVmBtn("fa-gear", "Ajustes del stage", () => stgVmVentana("stage"))], "col"));
        add(stgVmGrupo("Editor", [stgVmBtn("fa-rotate-left", "Deshacer", () => stgMenu("undo")), stgVmBtn("fa-rotate-right", "Rehacer", () => stgMenu("redo")),
            stgVmBtn("fa-arrows-left-right", stg.modo === "chars" ? "Modo: Personajes" : "Modo: Objetos", () => { stgCambiarModo(); stgVmPintar(); }, "ancho")]));
    } else if (stgVmPestana === "cam") {
        const c = stgCanvas(), z = (f) => () => { stgZoomEn(c.width / 2, c.height / 2, f); stgVmPintar(); };
        add(stgVmGrupo("Zoom: " + stg.cam.zoom.toFixed(2) + "x", [stgVmBtn("fa-magnifying-glass-minus", "Alejar", z(1 / 1.2)), stgVmBtn("fa-magnifying-glass-plus", "Acercar", z(1.2)),
            stgVmBtn("fa-expand", "Encuadrar", () => { stgEncuadrar(); stgVmPintar(); }, "ancho")]));
        const pan = (dx, dy) => () => { const v = 60 / stg.cam.zoom; stg.cam.x += dx * v; stg.cam.y += dy * v; };
        add(stgVmGrupo("Mover cámara (o arrastra con un dedo en el fondo)", [stgVmBtn("fa-arrow-left", "", pan(-1, 0)), stgVmBtn("fa-arrow-up", "", pan(0, -1)), stgVmBtn("fa-arrow-down", "", pan(0, 1)), stgVmBtn("fa-arrow-right", "", pan(1, 0))], "pad"));
        const vistas = [["chars", "Ver personajes"], ["nombres", "Ver nombres"], ["suelo", "Líneas del suelo"], ["marcadores", "Marcadores"], ["camara", "Cámara"]];
        add(stgVmGrupo("Vista", vistas.map(([k, t]) => stgVmBtn(stg.vista[k] ? "fa-square-check" : "fa-square", t, () => { document.querySelector(`#stage-editor .stg-menubar [data-vista="${k}"]`).click(); stgMenuCerrar(); stgVmPintar(); }, stg.vista[k] ? "on" : "")), "col"));
        add(stgVmGrupo("Tema", [stgVmBtn("fa-sun", "Claro", () => { stg.tema = "light"; stgSyncMenus(); stgVmPintar(); }, stg.tema === "light" ? "on" : ""), stgVmBtn("fa-moon", "Oscuro", () => { stg.tema = "dark"; stgSyncMenus(); stgVmPintar(); }, stg.tema !== "light" ? "on" : "")]));
    } else if (stgVmPestana === "test") {
        add(stgVmGrupo("Probar Stage", [stgVmBtn("fa-play", "Probar Stage (pantalla completa)", () => stgMenu("test"), "main ancho grande")]));
        const p = document.createElement("p"); p.className = "stg-vm-vacio"; p.textContent = "Para detener: toca el botón ■ flotante o pulsa Esc."; panel.appendChild(p);
    } else if (stgVmPestana === "arc") {
        add(stgVmGrupo("Stage", [stgVmBtn("fa-file", "Nuevo", () => stgMenu("new")), stgVmBtn("fa-folder-open", "Abrir / Importar", () => stgMenu("open")), stgVmBtn("fa-clock-rotate-left", "Recientes", () => stgMenu("recent")),
            stgVmBtn("fa-floppy-disk", "Guardar", () => stgMenu("save"), "main"), stgVmBtn("fa-file-export", "Guardar como", () => stgMenu("saveas")), stgVmBtn("fa-box-archive", "Archivar Stage", () => stgMenu("archive"), "main")]));
        add(stgVmGrupo("Más", [stgVmBtn("fa-broom", "Limpiar assets", () => stgMenu("clear"), "peligro"), stgVmBtn("fa-circle-question", "Guía", () => stgMenu("guide")), stgVmBtn("fa-circle-info", "Acerca de", () => stgMenu("about")),
            stgVmBtn("fa-mobile-screen", "Modo vertical: " + ({ auto: "Auto", on: "Siempre", off: "Nunca" })[stgVmPref()], () => stgVmCiclo()), stgVmBtn("fa-right-from-bracket", "Salir", () => stgMenu("exit"), "peligro")]));
    }
}
function stgVmCiclo() {
    const sig = { auto: "on", on: "off", off: "auto" }[stgVmPref()];
    localStorage.setItem(STG_VM_KEY, sig); stgToast("Modo vertical: " + ({ auto: "Automático (pantalla vertical)", on: "Siempre", off: "Nunca" })[sig]); stgVmAplicar();
}
function stgVmConstruir() {
    const ed = document.getElementById("stage-editor"); if (!ed || document.getElementById("stg-vm-panel")) return;
    const top = document.createElement("div"); top.className = "stg-vm-top";
    top.innerHTML = `<div class="stg-vm-info"><b id="stg-vm-nombre">Stage</b><small id="stg-vm-sel"></small></div>`;
    top.prepend(stgVmBtn("fa-arrow-left", "", () => stgMenu("exit"), "redondo"));
    [["fa-rotate-left", "undo"], ["fa-rotate-right", "redo"], ["fa-floppy-disk", "save"]].forEach(([i, a]) => top.appendChild(stgVmBtn(i, "", () => stgMenu(a), "redondo")));
    top.appendChild(stgVmBtn("fa-play", "", () => stgMenu("test"), "redondo play"));
    ed.querySelector(".stg-area").before(top);
    const panel = document.createElement("div"); panel.id = "stg-vm-panel"; panel.className = "stg-vm-panel";
    const tabs = document.createElement("nav"); tabs.className = "stg-vm-tabs";
    STG_VM_TABS.forEach(([id, ic, t]) => { const b = stgVmBtn(ic, t, () => { if (id === "test") { stgVmPestana = id; stgVmPintar(); return stgMenu("test"); } stgVmPestana = id; stgCerrarVentanas(); stgVmPintar(); }, "stg-vm-tab"); b.dataset.tab = id; tabs.appendChild(b); });
    ed.querySelector(".stg-area").after(panel); panel.after(tabs);
    // Vista > Modo vertical
    const vista = [...ed.querySelectorAll(".stg-menu")].find((m) => m.querySelector("[data-vista]"));
    if (vista) { const hr = document.createElement("hr"); const b = document.createElement("button"); b.id = "stg-btn-vertical"; b.type = "button";
        b.onclick = (e) => { e.stopPropagation(); stgMenuCerrar(); stgVmCiclo(); }; vista.querySelector(".stg-drop").append(hr, b); }
}
function stgVmAplicar() {
    const ed = document.getElementById("stage-editor"); if (!ed) return;
    stgVmConstruir();
    const on = stgVmActivo(), antes = ed.classList.contains("stg-vertical");
    ed.classList.toggle("stg-vertical", on);
    const b = document.getElementById("stg-btn-vertical");
    if (b) b.innerHTML = `<i class="fa-solid fa-mobile-screen"></i> Modo vertical: ${({ auto: "Auto", on: "Siempre", off: "Nunca" })[stgVmPref()]}`;
    if (on) stgVmPintar();
    if (antes !== on && stg.abierto) requestAnimationFrame(() => { stgAjustarCanvas(); });
}
// En vertical las ventanas son hojas inferiores: solo una abierta a la vez.
const _stgAbrirVentanaR14 = stgAbrirVentana;
stgAbrirVentana = function (w, ...r) {
    const ed = document.getElementById("stage-editor");
    if (ed && ed.classList.contains("stg-vertical")) document.querySelectorAll(".stg-win.open").forEach((x) => { if (x.dataset.w !== w) x.classList.remove("open"); });
    return _stgAbrirVentanaR14(w, ...r);
};
const _stgRefrescarR14 = stgRefrescarTodo;
stgRefrescarTodo = function () { _stgRefrescarR14(); const ed = document.getElementById("stage-editor"); if (ed && ed.classList.contains("stg-vertical")) stgVmPintar(); };
const _stgAbrirConR14 = abrirStageEditorCon;
abrirStageEditorCon = async function (...a) { stgVmAplicar(); const r = await _stgAbrirConR14(...a); stgVmAplicar(); stgAjustarCanvas(); return r; };
(function () {
    const ini = () => stgVmAplicar();
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ini); else ini();
    window.addEventListener("resize", () => stgVmAplicar());
    window.addEventListener("orientationchange", () => setTimeout(stgVmAplicar, 150));
})();
