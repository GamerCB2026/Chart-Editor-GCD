// V0.8.3 R4 — Animation Editor: Importar .json (V-Slice / Psych) + sprites obligatorios, offset de cámara, nuevos controles (PC y móvil).
Object.assign(ae, { movil: "", camOff: [0, 0], jsonImp: null });

// ---------- Importar .json ----------
function aeNormalizarJson(d) {
    if (Array.isArray(d.animations) && d.animations.some((a) => "anim" in a)) { // Psych Engine
        const img = String(d.image || "").split(",")[0];
        return { _psych: true, name: (d.healthicon || img.split("/").pop() || "personaje"), renderType: "sparrow", assetPath: img, scale: d.scale || 1, flipX: !!d.flip_x,
            cameraOffsets: d.camera_position || [0, 0], healthIcon: { id: d.healthicon || "" },
            animations: d.animations.map((a) => ({ name: a.anim, prefix: a.name, offsets: a.offsets || [0, 0], looped: !!a.loop, frameRate: a.fps || 24, frameIndices: a.indices || [] })) };
    }
    if (Array.isArray(d.animations)) return d;
    throw new Error("Ese .json no parece un personaje de V-Slice ni de Psych.");
}
function aeImportarJson() {
    const i = document.createElement("input"); i.type = "file"; i.accept = ".json,application/json";
    i.onchange = async () => { const f = i.files[0]; if (!f) return;
        let d; try { d = aeNormalizarJson(JSON.parse(await f.text())); } catch (e) { return aeToast(e.message || "JSON inválido."); }
        const base = String(d.assetPath || "").split("/").pop();
        d.animations.forEach((a) => { if (!a.assetPath && base) a._fuente = base; });
        aeAbrirImportar(); ae.jsonImp = d; aeImp.archivos = []; aeImp.todas = []; aeImp.json = d; aeImpRefrescarFuentes(true);
        aeImp.filas.forEach((r, k) => { if (!r.fuente && d.animations[k] && d.animations[k]._fuente) r.fuente = d.animations[k]._fuente; }); aeImpPintarFilas();
        document.getElementById("ae-imp-nombre").value = String(f.name).replace(/\.json$/i, "");
        if (d.scale) document.getElementById("ae-imp-escala").value = d.scale;
        const est = document.getElementById("ae-imp-estado");
        est.className = "ae-imp-estado aviso";
        est.innerHTML = `<i class="fa-solid fa-file-code"></i> JSON cargado: <b>${aeEsc(f.name)}</b> (${d._psych ? "Psych Engine" : "V-Slice"} · ${d.animations.length} animaciones · ${aeEsc(d.renderType || "sparrow")}). Ahora coloca los sprites del personaje${base ? ` (<b>${aeEsc(base)}</b>)` : ""}: elige sus archivos o la carpeta.`;
        document.querySelectorAll('#ae-modal-imp [data-i="aplicar"], #ae-modal-imp [data-i="exportar"]').forEach((b) => b.disabled = true);
        aeToast("Ahora selecciona los sprites del personaje.");
    };
    i.click();
}
function aeAjustarPrefijos() { const pref = aeImp.pref || [];
    aeImp.filas.forEach((r) => { if (!r.prefijo || pref.some((p) => p.prefijo === r.prefijo && (!r.fuente || p.fuente === r.fuente))) return;
        const n = r.prefijo.replace(/\d+$/, "").trim(); const p = pref.find((p) => (!r.fuente || p.fuente === r.fuente) && (p.prefijo === n || p.prefijo.trim() === n)) || pref.find((p) => p.prefijo === n);
        if (p) { r.prefijo = p.prefijo; r.fuente = p.fuente; r.tipo = p.tipo; } }); }
// El .json importado se mantiene al elegir los sprites
const _aeImpProcesarR3 = aeImpProcesar;
aeImpProcesar = async function (files, opts) {
    await _aeImpProcesarR3(files, opts);
    const d = ae.jsonImp; if (!d) return;
    const base = String(d.assetPath || "").split("/").pop();
    if (base && aeImp.todas.length && !aeImp.todas.some((f) => f.clave.toLowerCase() === base.toLowerCase()) && d.renderType !== "animateatlas")
        aeImp.log.push(["mal", `El .json pide "${base}" y no se encontró con ese nombre; se usará el primer sprite.`]);
    aeImp.json = d; aeImpRefrescarFuentes(true);
    aeImp.filas.forEach((r, k) => { const a = d.animations[k]; if (!a) return; if (!r.fuente) r.fuente = a._fuente || ""; if (!aeImp.fuentes.some((f) => f.clave === r.fuente)) r.fuente = ""; }); aeAjustarPrefijos(); aeImpPintarFilas();
    if (d.scale) document.getElementById("ae-imp-escala").value = d.scale;
};
const _aeImpAplicarR3 = aeImpAplicar;
aeImpAplicar = async function () {
    const d = ae.jsonImp, ok = await _aeImpAplicarR3();
    if (ok) { ae.camOff = d ? [...(d.cameraOffsets || [0, 0])].map(Number) : [0, 0]; if (d) { ae.flip = !!d.flipX; ae.pj.jsonBase = d; } ae.jsonImp = null; if (ae.pj.crudo) ae.pj.crudo.camOff = ae.camOff; aePintarControles(); }
    return ok;
};
const _aeAbrirImportarR3 = aeAbrirImportar;
aeAbrirImportar = function () { _aeAbrirImportarR3(); const m = document.getElementById("ae-modal-imp");
    if (!m.dataset.r4) { m.dataset.r4 = "1"; m.querySelectorAll('[data-i="cerrar"]').forEach((b) => b.addEventListener("click", () => { ae.jsonImp = null; })); } };

// ---------- Offset de cámara ----------
const _aeJsonR3 = aeJsonVSlice;
aeJsonVSlice = function () { const j = _aeJsonR3(); j.cameraOffsets = [...ae.camOff]; j.flipX = !!ae.flip;
    const b = ae.pj && ae.pj.jsonBase; if (b && !b._psych) ["healthIcon", "isPixel", "danceEvery", "singTime", "offsets"].forEach((k) => { if (b[k] !== undefined) j[k] = b[k]; }); return j; };
const _aeArchivarR3 = aeArchivar;
aeArchivar = async function () { if (ae.pj && ae.pj.crudo) ae.pj.crudo.camOff = [...ae.camOff]; return _aeArchivarR3.apply(this, arguments); };
const _aeConstruirCrudoR3 = aeConstruirDesdeCrudo;
aeConstruirDesdeCrudo = async function (c) { const pj = await _aeConstruirCrudoR3(c); ae.camOff = c && c.camOff ? [...c.camOff] : [0, 0]; return pj; };
const _aeAbrirR3 = aeAbrir;
aeAbrir = async function () { ae.camOff = [0, 0]; return _aeAbrirR3.apply(this, arguments); };
// Punto de cámara: centro del personaje (pose idle) + cameraOffsets
function aePuntoCamara(c) {
    const b = aeBoundsRef(ae.pj), S = ae.zoom * (ae.dpr || 1) * (ae.pj.escala || 1), O = aeOrigen(c), fx = ae.flip ? -1 : 1;
    return { x: O.x + fx * (b.minX + b.maxX) / 2 * S + ae.camOff[0] * ae.zoom * (ae.dpr || 1), y: O.y + (b.minY + b.maxY) / 2 * S + ae.camOff[1] * ae.zoom * (ae.dpr || 1) };
}
const _aeBucleR3 = aeBucle;
aeBucle = function (t) {
    if (!ae.abierto) return;
    // Dibuja el frame normal sin volver a pedir rAF dos veces
    const raf = window.requestAnimationFrame; let pedido = false;
    window.requestAnimationFrame = (f) => { pedido = true; return raf(f); };
    try { _aeBucleR3(t); } finally { window.requestAnimationFrame = raf; }
    if (ae.pj && ae.tipo === "animacion") { const c = document.getElementById("ae-canvas"), ctx = c.getContext("2d"), d = ae.dpr || 1, p = aePuntoCamara(c);
        ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.strokeStyle = "#4aa3df"; ctx.fillStyle = "#4aa3df"; ctx.lineWidth = 2 * d;
        ctx.beginPath(); ctx.arc(p.x, p.y, 10 * d, 0, Math.PI * 2); ctx.moveTo(p.x - 16 * d, p.y); ctx.lineTo(p.x + 16 * d, p.y); ctx.moveTo(p.x, p.y - 16 * d); ctx.lineTo(p.x, p.y + 16 * d); ctx.stroke();
        ctx.font = `${11 * d}px sans-serif`; ctx.fillText(`cámara [${ae.camOff.join(", ")}]`, p.x + 14 * d, p.y - 12 * d); ctx.lineWidth = 1; }
    const ci = document.getElementById("ae-cx"), cj = document.getElementById("ae-cy");
    if (ci && document.activeElement !== ci && document.activeElement !== cj) { if (+ci.value !== ae.camOff[0]) ci.value = ae.camOff[0]; if (+cj.value !== ae.camOff[1]) cj.value = ae.camOff[1]; }
};

// ---------- Panel derecho: cámara + modos móviles ----------
const _aePintarControlesR3 = aePintarControles;
aePintarControles = function () {
    _aePintarControlesR3();
    const cont = document.getElementById("ae-controles"); if (!cont) return;
    const box = document.createElement("div");
    box.innerHTML = `${ae.tipo === "animacion" ? `<div class="ae-off-pose"><span>Offset de cámara <small>(cameraOffsets)</small></span><label>X <input type="number" id="ae-cx" value="${ae.camOff[0]}"></label><label>Y <input type="number" id="ae-cy" value="${ae.camOff[1]}"></label><button class="ae-btn" data-c4="cam0" title="Cámara a 0"><i class="fa-solid fa-rotate-left"></i></button></div>` : ""}
      <div class="ae-fila ae-modos"><button class="ae-btn ${ae.movil === "entorno" ? "on" : ""}" data-c4="entorno" title="Arrastrar mueve la vista sin cambiar el offset (PC: Shift)"><i class="fa-solid fa-up-down-left-right"></i> Mover entorno</button><button class="ae-btn ${ae.movil === "camara" ? "on" : ""}" data-c4="camara" title="Arrastrar mueve la cámara del personaje (PC: Ctrl)"><i class="fa-solid fa-video"></i> Mover cámara</button></div>`;
    [...box.children].forEach((n) => cont.appendChild(n));
    cont.querySelectorAll("[data-c4]").forEach((b) => b.onclick = () => { const o = b.dataset.c4;
        if (o === "cam0") ae.camOff = [0, 0]; else ae.movil = ae.movil === o ? "" : o; aeGuardarCam(); aePintarControles(); });
    const cx = document.getElementById("ae-cx"), cy = document.getElementById("ae-cy");
    if (cx) [cx, cy].forEach((i) => i.oninput = () => { ae.camOff = [+cx.value || 0, +cy.value || 0]; aeGuardarCam(); });
};
function aeGuardarCam() { if (ae.pj && ae.pj.crudo) ae.pj.crudo.camOff = [...ae.camOff]; }

// ---------- Controles: arrastrar = offset de pose · Shift = entorno · Ctrl = cámara ----------
(function aeR4Mov() {
    const ini = () => {
        const c = document.getElementById("ae-canvas"); if (!c) return; let drag = null;
        const pt = (e) => { const r = c.getBoundingClientRect(), d = ae.dpr || 1; return { x: (e.clientX - r.left) * d, y: (e.clientY - r.top) * d }; };
        // V0.8.3 t32: en el celular el dedo mueve de verdad (antes el scroll/zoom de la página robaba el gesto)
        // y con 2 dedos se pellizca para zoom y se arrastra el entorno.
        const dedos = new Map(); let pinch = null;
        const zoomEn = (px, py, f) => { const Z0 = ae.zoom * (ae.dpr || 1), wx = ae.cam.x + (px - c.width / 2) / Z0, wy = ae.cam.y + (py - c.height / 2) / Z0;
            ae.zoom = Math.max(0.1, Math.min(6, ae.zoom * f)); const Z1 = ae.zoom * (ae.dpr || 1); ae.cam.x = wx - (px - c.width / 2) / Z1; ae.cam.y = wy - (py - c.height / 2) / Z1; };
        c.style.touchAction = "none";
        c.addEventListener("pointerdown", (e) => {
            if (e.pointerType === "touch") { dedos.set(e.pointerId, pt(e));
                if (dedos.size >= 2) { e.stopImmediatePropagation(); try { c.setPointerCapture(e.pointerId); } catch (x) {}
                    if (drag && drag.modo === "off") { const a0 = aeAnimActual(); if (a0) a0.offsets = [...drag.off]; } // el 1er dedo no deja la pose movida
                    if (drag && drag.modo === "camara") { ae.camOff = [...drag.co]; aeGuardarCam(); }
                    drag = null; const [p1, p2] = [...dedos.values()]; pinch = { d: Math.hypot(p1.x - p2.x, p1.y - p2.y), m: { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 } }; return; } }
            e.stopImmediatePropagation(); const p = pt(e), a = aeAnimActual();
            let modo = e.button !== 0 || e.shiftKey || ae.movil === "entorno" ? "vista" : (e.ctrlKey || e.metaKey || ae.movil === "camara") ? "camara" : "off";
            if (modo === "off" && (ae.tipo !== "animacion" || !a)) modo = "vista";
            if (modo === "camara" && ae.tipo !== "animacion") modo = "vista";
            drag = { modo, p, cam: { ...ae.cam }, off: a ? [...(a.offsets || [0, 0])] : [0, 0], co: [...ae.camOff] };
            c.setPointerCapture(e.pointerId); c.classList.add("arrastrando");
        }, true);
        c.addEventListener("pointermove", (e) => {
            if (e.pointerType === "touch" && dedos.has(e.pointerId)) { dedos.set(e.pointerId, pt(e));
                if (pinch && dedos.size >= 2) { e.stopImmediatePropagation(); e.preventDefault(); const [p1, p2] = [...dedos.values()], d = Math.hypot(p1.x - p2.x, p1.y - p2.y), m = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 }, Z = ae.zoom * (ae.dpr || 1);
                    ae.cam.x -= (m.x - pinch.m.x) / Z; ae.cam.y -= (m.y - pinch.m.y) / Z; if (pinch.d > 0 && d > 0) zoomEn(m.x, m.y, d / pinch.d); pinch = { d, m }; return; } }
            if (!drag) return; e.stopImmediatePropagation(); if (e.pointerType === "touch") e.preventDefault();
            const p = pt(e), Z = ae.zoom * (ae.dpr || 1), dx = (p.x - drag.p.x) / Z, dy = (p.y - drag.p.y) / Z, s = ae.pj ? ae.pj.escala || 1 : 1;
            if (drag.modo === "vista") { ae.cam.x = drag.cam.x - dx; ae.cam.y = drag.cam.y - dy; }
            else if (drag.modo === "camara") { ae.camOff = [Math.round(drag.co[0] + dx), Math.round(drag.co[1] + dy)]; aeGuardarCam(); }
            else { const a = aeAnimActual(); if (a) a.offsets = [Math.round(drag.off[0] - dx / s), Math.round(drag.off[1] - dy / s)]; }
        }, true);
        const fin = (e) => { if (e.pointerType === "touch") { dedos.delete(e.pointerId); if (pinch) { if (dedos.size < 2) pinch = null; e.stopImmediatePropagation(); if (!dedos.size) { drag = null; c.classList.remove("arrastrando"); } return; } }
            if (!drag) return; e.stopImmediatePropagation(); if (drag.modo === "off") aePintarMini(); drag = null; c.classList.remove("arrastrando"); };
        c.addEventListener("pointerup", fin, true); c.addEventListener("pointercancel", fin, true);
        const ay = document.getElementById("ae-ayuda");
        if (ay) ay.textContent = "Arrastrar: offset de la pose · Shift+arrastrar (o clic derecho): moverse en el entorno · Ctrl+arrastrar: offset de cámara · Flechas: offset (Shift ×10) · Rueda: zoom · R: centrar · C: centrar cámara · En celular usa «Mover entorno» / «Mover cámara»";
        // Menú Archivos: Importar .json
        const imp = document.querySelector('#anim-editor [data-ae="importar"]');
        if (imp && !document.querySelector('#anim-editor [data-ae4="json"]')) { const b = document.createElement("button"); b.dataset.ae4 = "json"; b.innerHTML = '<i class="fa-solid fa-file-code"></i> Importar .json';
            b.onclick = () => { document.querySelectorAll("#anim-editor .ae-menu.open").forEach((x) => x.classList.remove("open")); aeImportarJson(); }; imp.after(b); }
        const bi = document.getElementById("ae-btn-importar");
        if (bi && !document.getElementById("ae-btn-json")) { const b = document.createElement("button"); b.type = "button"; b.className = "ae-btn ae-ancho"; b.id = "ae-btn-json"; b.innerHTML = '<i class="fa-solid fa-file-code"></i> Importar .json'; b.onclick = aeImportarJson; b.style.marginTop = "6px"; bi.after(b); }
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ini); else ini();
})();
