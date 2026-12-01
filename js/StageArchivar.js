// V0.8.3 B1 r13 — Stage Editor:
//  · Los autoguardados ya no salen en Proyectos Stage Editor: solo en Recientes (una entrada por stage).
//  · Archivos > Archivar Stage: guarda el stage completo (imágenes, xml/txt, atlas y personajes) en IndexedDB.
//  · Recientes sin usar por 2 días se borran solos (al cargar y cada hora).
const STG_RECIENTE_MAX_MS = 2 * 24 * 60 * 60 * 1000;
const stgListarArchivados = () => stgDBop("readonly", (s) => s.getAll(), "archivados");
const stgGuardarArchivado = (reg) => stgDBop("readwrite", (s) => s.put(reg), "archivados");
const stgBorrarArchivado = (id) => stgDBop("readwrite", (s) => s.delete(id), "archivados");

// Limpieza de Recientes: una entrada por stage y borra los viejos.
async function stgLimpiarRecientes() {
    let lista = [];
    try { lista = await stgListar(); } catch (e) { return; }
    const ahora = Date.now(), vistos = new Map(), borrar = [];
    lista.sort((a, b) => (b.usado || b.fecha || 0) - (a.usado || a.fecha || 0)).forEach((r) => {
        const uso = r.usado || r.fecha || 0;
        if (ahora - uso > STG_RECIENTE_MAX_MS) return borrar.push(r.id);
        if (vistos.has(r.id)) borrar.push(r.id); else vistos.set(r.id, 1);
    });
    for (const id of borrar) { try { await stgBorrarReg(id); } catch (e) {} }
    return borrar.length;
}
// Autoguardado / guardado: actualiza la entrada del stage en Recientes y su "último uso".
stgAutoguardar = async function (tipo) {
    if (!stg.stage) return;
    const ahora = Date.now();
    const reg = { id: stg.stage.id, nombre: stg.stage.data.name || "Stage", fecha: ahora, usado: ahora, tipo: tipo || "auto", data: stgClon(stg.stage.data), files: stg.stage.files || {} };
    try { await stgGuardarReg(reg); } catch (e) { console.warn("Autoguardado de stage falló", e); }
};
const _stgAbrirRegistroR13 = abrirRegistroStage;
abrirRegistroStage = function (r) {
    r.usado = Date.now();
    stgGuardarReg(r).catch(() => {});
    return _stgAbrirRegistroR13(r);
};

// Archivar Stage
async function stgArchivarStage() {
    if (!stg.stage) return stgToast("No hay ningún stage abierto para archivar.");
    const d = stg.stage.data, files = stg.stage.files || {};
    const reg = { id: "arc_" + stg.stage.id, stageId: stg.stage.id, nombre: d.name || "Stage", fecha: Date.now(), data: stgClon(d), files: Object.assign({}, files),
        imagenes: Object.keys(files).filter((k) => /\.png$/i.test(k)).length,
        personajes: new Set(Object.keys(files).filter((k) => k.startsWith("gcd-pj/")).map((k) => k.split("/")[1])).size };
    let ya = false;
    try { ya = (await stgListarArchivados()).some((x) => x.id === reg.id); } catch (e) {}
    try { await stgGuardarArchivado(reg); } catch (e) { console.warn(e); return stgToast("No se pudo archivar: " + (e.message || e)); }
    stgAutoguardar("manual");
    renderizarStagesArchivados();
    stgToast(`${ya ? "Stage archivado actualizado" : "Stage archivado"}: ${reg.nombre} (${reg.imagenes} imágenes${reg.personajes ? ", " + reg.personajes + " personajes" : ""})`);
}
const _stgMenuR13 = stgMenu;
stgMenu = function (acc) {
    if (acc === "archive") { stgMenuCerrar(); if (!stg.probando) stgArchivarStage(); return; }
    return _stgMenuR13(acc);
};

// Proyectos Stage Editor: solo stages archivados (como "Proyectos Chart Editor").
renderizarStagesArchivados = async function () {
    const grid = document.getElementById("lista-stages-grid");
    if (!grid) return;
    let lista = [];
    try { lista = await stgListarArchivados(); } catch (e) { return; }
    grid.querySelectorAll(".stage-proj").forEach((n) => n.remove());
    lista.sort((a, b) => b.fecha - a.fecha).forEach((r) => {
        const c = document.createElement("div");
        c.className = "folder-card stage-proj stage-archivado";
        c.innerHTML = `<button class="delete-project-btn" title="Eliminar stage archivado"><i class="fa-solid fa-trash"></i></button><img class="folder-icon" src="Icons/Stage Editor/IconArchivar.png" alt=""><h3></h3><small></small>`;
        c.querySelector("h3").textContent = r.nombre;
        c.querySelector("small").textContent = `${new Date(r.fecha).toLocaleString()} · ${r.imagenes || 0} imágenes`;
        c.onclick = () => abrirStageArchivado(r);
        c.querySelector(".delete-project-btn").onclick = async (e) => {
            e.stopPropagation();
            if (!(await gcdConfirmar(`¿Eliminar el stage archivado "${r.nombre}"?`, "Eliminar", "Eliminar"))) return;
            await stgBorrarArchivado(r.id); renderizarStagesArchivados();
        };
        grid.appendChild(c);
    });
    const hint = document.querySelector(".stage-empty-hint");
    if (hint) hint.hidden = lista.length > 0;
};
async function abrirStageArchivado(r) {
    await abrirStageEditorCon({ id: r.stageId || ("stg_" + Date.now()), data: stgSinPropsViejos(stgClon(r.data), r.files), files: Object.assign({}, r.files || {}) });
    stgAutoguardar("auto");
    stgToast("Stage archivado abierto: " + r.nombre);
}

// Recientes: muestra cuándo se borra.
const _stgRecientesR13 = abrirVentanaRecientesStage;
abrirVentanaRecientesStage = async function () {
    await stgLimpiarRecientes();
    await _stgRecientesR13();
    const cont = document.getElementById("stg-lista-recientes");
    const vacio = cont && cont.querySelector(".stg-vacio");
    if (vacio) vacio.textContent = "No hay stages recientes todavía. Se guardan solos cada 20 minutos mientras editas.";
    if (cont && !cont.querySelector(".stg-nota-recientes")) {
        const n = document.createElement("p"); n.className = "stg-vacio stg-nota-recientes";
        n.textContent = "Los recientes que no uses en 2 días se borran solos. Para guardarlos para siempre usa Archivos > Archivar Stage.";
        cont.appendChild(n);
    }
};

(function stgInitR13() {
    const ini = async () => { await stgLimpiarRecientes(); renderizarStagesArchivados(); };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ini); else ini();
    setInterval(stgLimpiarRecientes, 60 * 60 * 1000);
})();
