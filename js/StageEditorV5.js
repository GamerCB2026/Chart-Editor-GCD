// =====================================================================
// V0.8.3 Editor GCD Update — Stage Editor (ronda 5)
// Basado en el Stage Editor oficial de FNF V-Slice:
//   source/funkin/ui/debug/stageeditor/StageEditorState.hx, handlers/StageDataHandler.hx,
//   handlers/AssetDataHandler.hx, toolboxes/*.hx y assets exclude/data/ui/stage-editor/*.xml
//
// Formato .fnfs oficial (StageDataHandler.packShitToZip / unpackShitFromZip):
//   zip con  <stageId>.json   (StageData, en la raíz: el único .json sin "/")
//            <assetPath>.png  (+ <assetPath>.xml Sparrow / .txt Packer)  archivos de los props
//   Se sigue leyendo el formato viejo de GCD (manifest.json + images/<assetPath>.png).
// Funciona en file:// (sin fetch de archivos locales; FileReader / JSZip / Blob).
// =====================================================================

Object.assign(stg, {
    modo: "assets", selObj: -1, sel: null, probando: false, camPrevia: null, tInicioTest: 0, testChar: 0,
    vista: { chars: true, nombres: true, suelo: false, marcadores: false, camara: false }, tema: document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark",
    undo: [], redo: [], portapapeles: null, moveStep: 1, angleStep: 5, rt: {}, raton: null, ultimoGuardado: null
});
const STG_MOVE_STEPS = [1, 2, 3, 5, 10, 25, 50, 100];
const STG_ANGLE_STEPS = [0.5, 1, 2, 5, 10, 15, 45, 75, 90, 180];
const STG_BLEND_ES = { NONE: "Ninguno", ADD: "Sumar", DARKEN: "Oscurecer", DIFFERENCE: "Diferencia", HARDLIGHT: "Luz fuerte", INVERT: "Invertir", LIGHTEN: "Aclarar", MULTIPLY: "Multiplicar", OVERLAY: "Superponer", SCREEN: "Trama", SUBTRACT: "Restar", COLORDODGE: "Sobreexponer color", COLORBURN: "Subexponer color", SOFTLIGHT: "Luz suave", EXCLUSION: "Exclusión", HUE: "Tono", SATURATION: "Saturación", COLOR: "Color", LUMINOSITY: "Luminosidad" };
const STG_BLENDS = ["NONE", "ADD", "DARKEN", "DIFFERENCE", "HARDLIGHT", "INVERT", "LIGHTEN", "MULTIPLY", "OVERLAY", "SCREEN", "SUBTRACT", "COLORDODGE", "COLORBURN", "SOFTLIGHT", "EXCLUSION", "HUE", "SATURATION", "COLOR", "LUMINOSITY"];
const STG_BLEND_CANVAS = { ADD: "lighter", DARKEN: "darken", DIFFERENCE: "difference", HARDLIGHT: "hard-light", INVERT: "difference", LIGHTEN: "lighten", MULTIPLY: "multiply", OVERLAY: "overlay", SCREEN: "screen", SUBTRACT: "difference", COLORDODGE: "color-dodge", COLORBURN: "color-burn", SOFTLIGHT: "soft-light", EXCLUSION: "exclusion", HUE: "hue", SATURATION: "saturation", COLOR: "color", LUMINOSITY: "luminosity" };
const STG_COLORES_PJ = { bf: "255,0,0", gf: "128,0,128", dad: "0,255,255" };
const STG_ORDEN_PJ = ["bf", "gf", "dad"];
const STG_LIBRERIAS = ["shared", "tutorial", "week1", "week2", "week3", "week4", "week5", "week6", "week7", "weekend1"];
const stgClon = (o) => JSON.parse(JSON.stringify(o));
const stgEsTexto = (n) => /\.(xml|txt|json)$/i.test(n);

// ---------------- Datos del stage (StageData) ----------------
function stgNormalizarProp(p) {
    return Object.assign({ name: "Sin nombre", assetPath: "#FFFFFF", position: [0, 0], zIndex: 0, isPixel: false, scale: [1, 1], alpha: 1,
        danceEvery: 0, scroll: [1, 1], animations: [], startingAnimation: null, animType: "sparrow", flipX: false, flipY: false,
        angle: 0, blend: "", color: "#FFFFFF" }, p, {
        scale: Array.isArray(p.scale) ? p.scale.slice() : [p.scale ?? 1, p.scale ?? 1], position: (p.position || [0, 0]).slice(), scroll: (p.scroll || [1, 1]).slice()
    });
}
function stgNormalizarPj(c, id) {
    const base = STG_MAINSTAGE.characters[id];
    return Object.assign({ zIndex: base.zIndex, position: base.position.slice(), cameraOffsets: base.cameraOffsets.slice(), scale: 1, alpha: 1, angle: 0, scroll: [1, 1] }, c || {});
}
function stgNormalizarStage(d) {
    d.version = d.version || "1.0.0";
    d.name = d.name || "Sin nombre"; d.cameraZoom = Number(d.cameraZoom) || 1; d.directory = d.directory || "shared";
    d.props = (d.props || []).map(stgNormalizarProp);
    if (!d.characters || !Object.keys(d.characters).length) d.characters = stgPersonajesBase();
    ["bf", "dad", "gf"].forEach((k) => { d.characters[k] = stgNormalizarPj(d.characters[k], k); });
    return d;
}
// StageDataHandler.formatStageId: lowerCamelCase sin caracteres especiales
function stgFormatStageId(name) {
    let n = String(name || "").replace(/[^A-Za-z0-9_\-]/g, "");
    n = n.charAt(0).toLowerCase() + n.substring(1);
    return n.length ? n : "unnamed";
}

// ---------------- Archivos del stage (allFiles) ----------------
function stgArchivosDe(assetPath) {
    const f = stg.stage.files || {};
    return Object.keys(f).filter((n) => n.replace(/\.[^./]+$/, "") === assetPath);
}
function stgRuntime(pr) {
    if (!pr.assetPath || pr.assetPath.startsWith("#")) return null;
    const files = stg.stage.files || {};
    const png = files[pr.assetPath + ".png"];
    const frameTxt = files[pr.assetPath + (pr.animType === "packer" ? ".txt" : ".xml")] || files[pr.assetPath + ".xml"] || files[pr.assetPath + ".txt"] || null;
    const clave = pr.assetPath + "|" + (png ? png.length : 0) + "|" + (frameTxt ? frameTxt.length : 0) + "|" + pr.animType;
    let r = stg.rt[pr.assetPath];
    if (r && r.clave === clave) return r;
    r = stg.rt[pr.assetPath] = { clave, img: null, frames: null, tintes: {} };
    if (png) { r.img = new Image(); r.img.src = png; }
    if (frameTxt) {
        try { r.frames = /<\s*TextureAtlas/i.test(frameTxt) ? stgParsearSparrow(frameTxt) : stgParsearPacker(frameTxt); }
        catch (e) { console.warn("Frames inválidos", pr.assetPath, e); }
    }
    return r;
}
function stgParsearSparrow(xml) {
    const doc = new DOMParser().parseFromString(xml, "text/xml");
    return [...doc.getElementsByTagName("SubTexture")].map((n) => {
        const g = (k, d = 0) => (n.hasAttribute(k) ? Number(n.getAttribute(k)) : d);
        const w = g("width"), h = g("height");
        return { name: n.getAttribute("name"), x: g("x"), y: g("y"), w, h, fx: g("frameX"), fy: g("frameY"),
            fw: g("frameWidth", w), fh: g("frameHeight", h), rot: n.getAttribute("rotated") === "true" };
    });
}
function stgParsearPacker(txt) {
    return txt.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => {
        const [name, rest] = l.split("=").map((s) => s.trim());
        const [x, y, w, h] = (rest || "").split(/\s+/).map(Number);
        return { name, x, y, w, h, fx: 0, fy: 0, fw: w, fh: h, rot: false };
    }).filter((f) => f.name && f.w > 0);
}
function stgFramesAnim(r, a) {
    if (!r || !r.frames) return [];
    const pre = a.prefix || "";
    const num = (f) => parseInt(f.name.slice(pre.length).replace(/\D/g, "") || "0", 10);
    const lista = r.frames.filter((f) => f.name.startsWith(pre)).sort((x, y) => num(x) - num(y) || x.name.localeCompare(y.name));
    if (a.frameIndices && a.frameIndices.length) return a.frameIndices.map((i) => lista[i]).filter(Boolean);
    return lista;
}

// ---------------- Undo / Redo ----------------
function stgFoto() { const d = stg.stage.data; return JSON.stringify({ name: d.name, cameraZoom: d.cameraZoom, directory: d.directory, props: d.props, characters: d.characters }); }
function stgAccion() { if (!stg.stage) return; stg.undo.push(stgFoto()); if (stg.undo.length > 120) stg.undo.shift(); stg.redo = []; stg.ultimoGuardado = false; }
function stgAplicarFoto(f) { Object.assign(stg.stage.data, JSON.parse(f)); if (stg.selObj >= stg.stage.data.props.length) stg.selObj = -1; stgRefrescarTodo(); }
function stgUndo() { if (!stg.undo.length) return stgToast("Nada que deshacer"); stg.redo.push(stgFoto()); stgAplicarFoto(stg.undo.pop()); }
function stgRedo() { if (!stg.redo.length) return stgToast("Nada que rehacer"); stg.undo.push(stgFoto()); stgAplicarFoto(stg.redo.pop()); }

// ---------------- Abrir / guardar / autoguardado ----------------
async function abrirStageEditorCon(stage) {
    stage.data = stgNormalizarStage(stage.data);
    stage.files = stage.files || {};
    Object.entries(stage.imagenes || {}).forEach(([k, url]) => { if (!stage.files[k + ".png"]) stage.files[k + ".png"] = url; });
    delete stage.imagenes;
    if (stg.probando) stgAlternarPrueba();
    stg.stage = stage; stg.sel = null; stg.selObj = -1; stg.rt = {}; stg.undo = []; stg.redo = []; stg.ultimoGuardado = true;
    document.getElementById("main-menu")?.classList.add("hidden");
    document.querySelector(".beta-badge")?.classList.add("stg-oculto");
    document.getElementById("stage-editor").classList.remove("hidden");
    document.body.classList.add("stage-editor-abierto");
    stg.abierto = true;
    stgAjustarCanvas(); stgEncuadrar(); stgRefrescarTodo();
    clearInterval(stg.autosave);
    stg.autosave = setInterval(() => stgAutoguardar("auto"), STG_AUTOSAVE_MS);
    stg.t0 = performance.now();
    stg.dirty = true;
    cancelAnimationFrame(stg.raf); stg.raf = 0;
    stgPedirFrame();
    if (!stg._visHook) {
        stg._visHook = true;
        document.addEventListener("visibilitychange", () => {
            if (document.hidden) { cancelAnimationFrame(stg.raf); stg.raf = 0; }
            else if (stg.abierto) { stg.dirty = true; stgPedirFrame(); }
        }, { passive: true });
    }
    await stgCargarPersonajes();
    stgRefrescarTodo();
}
// Recientes viejos (antes de V0.8.3 r8) traían los objetos del Main Stage sin imagen: se quitan al abrirlos.
const STG_PROPS_VIEJOS = { stageBack: "stageback", stageFront: "stagefront", stageCurtains: "stagecurtains" };
function stgSinPropsViejos(data, files) {
    const d = stgClon(data); if (!Array.isArray(d.props)) return d;
    d.props = d.props.filter((p) => !(STG_PROPS_VIEJOS[p.name] === p.assetPath && !(files && files[p.assetPath + ".png"])));
    return d;
}
function abrirRegistroStage(r) { abrirStageEditorCon({ id: r.id, data: stgSinPropsViejos(r.data, r.files), files: Object.assign({}, r.files || {}), imagenes: r.imagenes || {} }); }
function crearStageNuevo() {
    if (stg.abierto) stgAutoguardar("auto");
    abrirStageEditorCon({ id: "stg_" + Date.now(), data: stgClon(STG_MAINSTAGE), files: {} });
}
async function stgAutoguardar(tipo) {
    if (!stg.stage) return;
    const reg = { id: stg.stage.id, nombre: stg.stage.data.name || "Stage", fecha: Date.now(), tipo: tipo || "auto", data: stgClon(stg.stage.data), files: stg.stage.files || {} };
    try { await stgGuardarReg(reg); renderizarStagesArchivados(); } catch (e) { console.warn("Autoguardado de stage falló", e); }
}
async function stgSalirConfirmado() {
    if (stg.ultimoGuardado === false && !(await gcdConfirmar("Hay cambios que no guardaste en un .fnfs (igual quedan en Recientes). ¿Salir del Stage Editor?", "Salir", "Salir"))) return;
    stgAutoguardar("auto"); if (stg.probando) stgAlternarPrueba(); stgCerrarVentanas(); salirStageEditor();
}
async function stgLimpiarAssets() {
    if (!(await gcdConfirmar("Esto destruye todos los objetos del stage.\n\n¿Seguro?", "Limpiar assets", "Limpiar"))) return;
    stgAccion(); stg.stage.data.props = []; stg.selObj = -1; stgRefrescarTodo();
}

// ---------------- .fnfs (formato oficial) ----------------
function pedirImportarFNFS() { const i = document.getElementById("import-fnfs-input"); if (i) { i.value = ""; i.click(); } }
async function stgLeerFNFS(blob, nombreArchivo) {
    if (typeof JSZip === "undefined") throw new Error("JSZip no está cargado (se necesita internet la primera vez).");
    const zip = await JSZip.loadAsync(blob);
    let data = null; const files = {};
    for (const e of Object.values(zip.files)) {
        if (e.dir) continue;
        let n = e.name.replace(/\\/g, "/");
        if (/(^|\/)manifest\.json$/i.test(n)) continue;
        if (/\.json$/i.test(n) && !n.includes("/")) {
            const d = JSON.parse((await e.async("string")).replace(/^\uFEFF/, ""));
            if (d && (d.props || d.characters)) { data = d; continue; }
        }
        if (/^images\//i.test(n)) n = n.slice(7);
        files[n] = stgEsTexto(n) ? await e.async("string") : `data:${/\.png$/i.test(n) ? "image/png" : "application/octet-stream"};base64,${await e.async("base64")}`;
    }
    if (!data) throw new Error("El .fnfs no contiene el JSON del stage (un .json en la raíz del zip).");
    if (!data.name) data.name = String(nombreArchivo || "Stage").replace(/\.(fnfs|zip)$/i, "");
    return { data, files };
}
async function importarArchivoFNFS(input) {
    const f = input.files && input.files[0];
    if (!f) return;
    try {
        const { data, files } = await stgLeerFNFS(f, f.name);
        cerrarModalNuevoStage();
        await abrirStageEditorCon({ id: "stg_" + Date.now(), data, files });
        stgAutoguardar("import");
        stgToast(`Stage importado: ${data.name}`);
    } catch (e) { console.warn(e); stgToast("No se pudo importar: " + e.message); }
}
// StageDataHandler.packShitToZip
async function stgEmpaquetarFNFS() {
    const d = stg.stage.data;
    const end = { version: d.version || "1.0.0", name: d.name, cameraZoom: d.cameraZoom, directory: d.directory, props: [], characters: {} };
    const usados = new Set();
    d.props.forEach((p) => {
        const color = p.assetPath.startsWith("#");
        const o = { name: p.name, assetPath: p.assetPath, position: p.position.slice(), zIndex: p.zIndex, isPixel: !!p.isPixel, scale: p.scale.slice(),
            alpha: p.alpha, danceEvery: p.danceEvery, scroll: p.scroll.slice(), animations: stgClon(p.animations || []), startingAnimation: p.startingAnimation,
            animType: p.animType, flipX: !!p.flipX, flipY: !!p.flipY, angle: p.angle, blend: p.blend || "", color: color ? "#FFFFFF" : (p.color || "#FFFFFF") };
        if (p.atlasSettings) o.atlasSettings = p.atlasSettings;
        end.props.push(o);
        stgArchivosDe(p.assetPath).forEach((n) => usados.add(n));
    });
    ["bf", "dad", "gf"].forEach((k) => { end.characters[k] = stgClon(d.characters[k]); });
    const zip = new JSZip(), files = stg.stage.files || {};
    for (const n of usados) {
        const v = files[n];
        if (v.startsWith("data:")) zip.file(n, v.split(",")[1], { base64: true });
        else zip.file(n, v);
    }
    zip.file(stgFormatStageId(end.name) + ".json", JSON.stringify(end, null, 2));
    return zip.generateAsync({ type: "blob", compression: "STORE" });
}
async function stgGuardarStage(como) {
    if (!stg.stage) return;
    let nombre = stgFormatStageId(stg.stage.data.name) + ".fnfs";
    if (como) { const r = await gcdPedirTexto("Nombre del archivo:", nombre, "Guardar stage como"); if (!r) return; nombre = /\.fnfs$/i.test(r) ? r : r + ".fnfs"; }
    try {
        const blob = await stgEmpaquetarFNFS();
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob); a.download = nombre;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        stg.ultimoGuardado = true;
        stgAutoguardar("manual");
        stgToast("Stage guardado: " + nombre);
    } catch (e) { console.warn(e); stgToast("No se pudo guardar: " + e.message); }
}

// ---------------- Personajes ----------------
function stgCentroCam() {
    const ch = (stg.stage && stg.stage.data.characters) || STG_MAINSTAGE.characters;
    const xs = ["bf", "dad", "gf"].map((k) => (ch[k] || STG_MAINSTAGE.characters[k]).position);
    return [(Math.min(...xs.map((p) => p[0])) + Math.max(...xs.map((p) => p[0]))) / 2, Math.max(...xs.map((p) => p[1])) - 360 + 40];
}
// Stage.hx: personaje.scale *= stageChar.scale; position = feet - (width/2, height)
function stgPosPersonaje(p) {
    const sc = stg.stage.data.characters[p.id] || STG_MAINSTAGE.characters[p.id];
    const s = (Number(sc.scale) || 1);
    const w = p.w * s, h = p.h * s;
    const pos = sc.position;
    const ox = pos[0] - w / 2, oy = pos[1] - h;
    const camOff = sc.cameraOffsets || [0, 0], jsonCam = p.datos.cameraOffsets || [0, 0];
    return { x: ox, y: oy, w, h, s, z: sc.zIndex || 0, ox, oy, sc,
        foco: [ox + w / 2 + jsonCam[0] + camOff[0], oy + h / 2 + jsonCam[1] + camOff[1]] };
}
// Estáticos en el frame 0 salvo en "Probar Stage" (StageEditorState: los boppers no bailan hasta testear)
function stgAnimActual(p, t) {
    const idle = p.anims.idle || p.anims.danceLeft || Object.values(p.anims)[0];
    if (!stg.probando) return { a: idle, f: 0 };
    const beat = 60 / STG_BPM, nb = Math.floor(t / beat);
    if (p.danza) {
        const a = nb % 2 === 0 ? p.anims.danceLeft : p.anims.danceRight;
        return { a, f: Math.min(a.frames.length - 1, Math.floor((t - nb * beat) * a.fps)) };
    }
    const inicio = Math.floor(nb / 2) * 2 * beat;
    return { a: idle, f: Math.min(idle.frames.length - 1, Math.floor((t - inicio) * idle.fps)) };
}
// Props: danceEvery > 0 -> reinicia la animación cada N beats (Bopper.dance); si no, startingAnimation en loop
function stgFrameProp(pr, r, t) {
    const anims = pr.animations || [];
    if (!r || !r.frames || !r.frames.length) return null;
    if (!anims.length) return r.frames[0];
    let a = anims.find((x) => x.name === pr.startingAnimation) || anims[0];
    let frames;
    if (pr.danceEvery > 0) {
        const dl = anims.find((x) => x.name === "danceLeft"), dr = anims.find((x) => x.name === "danceRight");
        if (dl && dr) a = dl; else a = anims.find((x) => x.name === "idle") || a;
    }
    frames = stgFramesAnim(r, a);
    if (!frames.length) return r.frames[0];
    if (!stg.probando) return frames[0];
    const fps = a.frameRate || 24, beat = 60 / STG_BPM;
    if (pr.danceEvery > 0) {
        const per = pr.danceEvery * beat, nb = Math.floor(t / per);
        const dl = anims.find((x) => x.name === "danceLeft"), dr = anims.find((x) => x.name === "danceRight");
        if (dl && dr) { const fr = stgFramesAnim(r, nb % 2 ? dr : dl); return fr[Math.min(fr.length - 1, Math.floor((t - nb * per) * fps))] || frames[0]; }
        return frames[Math.min(frames.length - 1, Math.floor((t - nb * per) * fps))];
    }
    const i = Math.floor(t * fps);
    return a.looped === false ? frames[Math.min(frames.length - 1, i)] : frames[i % frames.length];
}
function stgTinte(r, color) {
    if (!color || /^#?f{6}$/i.test(color)) return r.img;
    if (r.tintes[color]) return r.tintes[color];
    const cv = document.createElement("canvas"); cv.width = r.img.naturalWidth; cv.height = r.img.naturalHeight;
    const x = cv.getContext("2d");
    x.drawImage(r.img, 0, 0); x.globalCompositeOperation = "multiply"; x.fillStyle = color; x.fillRect(0, 0, cv.width, cv.height);
    x.globalCompositeOperation = "destination-in"; x.drawImage(r.img, 0, 0);
    return (r.tintes[color] = cv);
}

// ---------------- Render ----------------
function stgCajaProp(pr, t) {
    const sc = pr.scale, scrollX = stg.cam.x - 640, scrollY = stg.cam.y - 360, sf = pr.scroll;
    const x = pr.position[0] + scrollX * (1 - sf[0]), y = pr.position[1] + scrollY * (1 - sf[1]);
    if (pr.assetPath.startsWith("#")) return { x, y, w: Math.abs(sc[0]), h: Math.abs(sc[1]), color: pr.assetPath };
    const r = stgRuntime(pr);
    if (!r || !r.img || !r.img.complete || !r.img.naturalWidth) return { x, y, w: 0, h: 0, r };
    const fr = stgFrameProp(pr, r, t);
    const fw = fr ? fr.fw : r.img.naturalWidth, fh = fr ? fr.fh : r.img.naturalHeight;
    return { x, y, w: fw * sc[0], h: fh * sc[1], r, fr };
}
function stgObjetos(t) {
    const objs = [];
    stg.stage.data.props.forEach((pr, i) => objs.push({ tipo: "prop", pr, i, z: pr.zIndex || 0, caja: stgCajaProp(pr, t) }));
    if (stg.vista.chars) Object.values(stg.personajes).filter(stgPjEnStage).forEach((p) => { const pos = stgPosPersonaje(p); objs.push({ tipo: "pj", p, pos, z: pos.z }); });
    return objs.sort((a, b) => a.z - b.z);
}
function stgMarcarSucio() { stg.dirty = true; }
function stgPedirFrame() {
    if (!stg.abierto) return;
    if (stg.raf) return;
    stg.raf = requestAnimationFrame(stgFrame);
}
function stgFrame(now) {
    stg.raf = 0;
    if (!stg.abierto) return;
    const animando = !!stg.probando;
    if (!stg.dirty && !animando) return;
    stg.dirty = false;
    if (animando) stgPedirFrame();
    const c = stgCanvas(); if (!c || !c.width || !stg.stage) return;
    const ctx = c.getContext("2d");
    const t = (now - (stg.probando ? stg.tInicioTest : stg.t0)) / 1000;
    if (stg.probando) stgCamaraTest(t);
    const claro = stg.tema === "light", z = stg.cam.zoom, d = stg.dpr || 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
    const tmG = window.GCDTemasEd ? GCDTemasEd.canvas("stage") : null; // pg30: tema / grilla personalizados
    ctx.fillStyle = stg.probando ? "#000" : tmG ? tmG.bg : claro ? "#dbe8fb" : "#050b1a";
    ctx.fillRect(0, 0, c.width, c.height);
    if (!stg.probando && tmG) GCDTemasEd.gridStage(ctx, c, tmG, stgPantallaAMundo, stgMundoAPantalla);
    else if (!stg.probando) {
        ctx.strokeStyle = claro ? "rgba(31,116,224,0.12)" : "rgba(77,163,255,0.08)"; ctx.lineWidth = 1;
        const paso = 100, [wx0, wy0] = stgPantallaAMundo(0, 0), [wx1, wy1] = stgPantallaAMundo(c.width, c.height);
        ctx.beginPath();
        for (let x = Math.floor(wx0 / paso) * paso; x < wx1; x += paso) { const [sx] = stgMundoAPantalla(x, 0); ctx.moveTo(sx, 0); ctx.lineTo(sx, c.height); }
        for (let y = Math.floor(wy0 / paso) * paso; y < wy1; y += paso) { const [, sy] = stgMundoAPantalla(0, y); ctx.moveTo(0, sy); ctx.lineTo(c.width, sy); }
        ctx.stroke();
    }
    const objs = stgObjetos(t);
    for (const o of objs) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        if (o.tipo === "prop") {
            const pr = o.pr, k = o.caja;
            if (!k.w && !k.h) continue;
            ctx.globalAlpha = Math.max(0, Math.min(1, pr.alpha ?? 1));
            ctx.globalCompositeOperation = STG_BLEND_CANVAS[String(pr.blend || "").toUpperCase()] || "source-over";
            ctx.imageSmoothingEnabled = !pr.isPixel;
            const [sx, sy] = stgMundoAPantalla(k.x, k.y);
            const w = k.w * z, h = k.h * z;
            ctx.translate(sx + w / 2, sy + h / 2); ctx.rotate((pr.angle || 0) * Math.PI / 180); ctx.scale(pr.flipX ? -1 : 1, pr.flipY ? -1 : 1);
            if (k.color) { ctx.fillStyle = k.color; ctx.fillRect(-w / 2, -h / 2, w, h); }
            else {
                const img = stgTinte(k.r, pr.color), fr = k.fr, ex = pr.scale[0] * z, ey = pr.scale[1] * z;
                if (fr) {
                    if (fr.rot) { ctx.save(); ctx.translate(-w / 2 - fr.fx * ex, -h / 2 - fr.fy * ey + fr.w * ey); ctx.rotate(-Math.PI / 2); ctx.drawImage(img, fr.x, fr.y, fr.h, fr.w, 0, 0, fr.h * ey, fr.w * ex); ctx.restore(); }
                    else ctx.drawImage(img, fr.x, fr.y, fr.w, fr.h, -w / 2 - fr.fx * ex, -h / 2 - fr.fy * ey, fr.w * ex, fr.h * ey);
                } else ctx.drawImage(img, -w / 2, -h / 2, w, h);
            }
            ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
            if (!stg.probando && stg.modo === "assets" && stg.selObj === o.i) {
                ctx.strokeStyle = "#4da3ff"; ctx.lineWidth = 2 * d; ctx.setLineDash([8 * d, 5 * d]); ctx.strokeRect(sx, sy, w, h); ctx.setLineDash([]);
            }
            if (!stg.probando && stg.vista.nombres && stg.selObj === o.i) { ctx.fillStyle = "#fff"; ctx.font = `bold ${12 * d}px sans-serif`; ctx.fillText(pr.name, sx + 4 * d, sy - 6 * d); }
            continue;
        }
        const p = o.p, { a, f } = stgAnimActual(p, t), s = p.escala * o.pos.s;
        const ao = a.offsets || [0, 0];
        const [sx, sy] = stgMundoAPantalla(o.pos.x - (ao[0] - p.offsets[0]) * s, o.pos.y - (ao[1] - p.offsets[1]) * s);
        const e = s * z, b = p.bounds;
        ctx.globalAlpha = o.pos.sc.alpha ?? 1;
        if (typeof stgDibujarPjCustom === "function" && p.custom) stgDibujarPjCustom(ctx, p, a, f, e, sx, sy);
        else atlasDibujar(ctx, p.modelo, a.timeline, a.frames[f], [e, 0, 0, e, sx - b.minX * e, sy - b.minY * e]);
        ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
        if (stg.probando) continue;
        const [hx, hy] = stgMundoAPantalla(o.pos.x, o.pos.y);
        if (stg.modo === "chars" && stg.sel === p.id) { ctx.strokeStyle = "#4da3ff"; ctx.lineWidth = 2 * d; ctx.setLineDash([8 * d, 5 * d]); ctx.strokeRect(hx, hy, o.pos.w * z, o.pos.h * z); ctx.setLineDash([]); }
        if (stg.vista.nombres) { ctx.fillStyle = `rgb(${STG_COLORES_PJ[p.id]})`; ctx.font = `bold ${13 * d}px sans-serif`; ctx.fillText(p.id.toUpperCase(), hx + 4 * d, hy - 6 * d); }
    }
    if (!stg.probando) stgGuias(ctx, objs);
    else stgLetterbox(ctx, c);
}
function stgGuias(ctx, objs) {
    const z = stg.cam.zoom, d = stg.dpr || 1, cz = stg.stage.data.cameraZoom || 1, c = stgCanvas();
    ctx.font = `${11 * d}px sans-serif`;
    for (const o of objs) {
        if (o.tipo !== "pj") continue;
        const col = STG_COLORES_PJ[o.p.id] || "77,163,255", f = o.pos.foco, pos = o.pos.sc.position;
        if (stg.vista.suelo) { const [, fy] = stgMundoAPantalla(0, pos[1]); ctx.strokeStyle = `rgba(${col},0.8)`; ctx.lineWidth = 2 * d; ctx.beginPath(); ctx.moveTo(0, fy); ctx.lineTo(c.width, fy); ctx.stroke(); }
        if (stg.vista.marcadores) { const [px, py] = stgMundoAPantalla(pos[0], pos[1]); ctx.fillStyle = `rgb(${col})`; ctx.beginPath(); ctx.arc(px, py, 6 * d, 0, Math.PI * 2); ctx.fill(); }
        if (stg.vista.camara) {
            const fw = 1280 / cz, fh = 720 / cz, [fx, fy] = stgMundoAPantalla(f[0] - fw / 2, f[1] - fh / 2);
            ctx.fillStyle = `rgba(${col},0.08)`; ctx.fillRect(fx, fy, fw * z, fh * z);
            ctx.strokeStyle = `rgba(${col},0.6)`; ctx.lineWidth = 1.5 * d; ctx.strokeRect(fx, fy, fw * z, fh * z);
            ctx.fillStyle = `rgba(${col},0.9)`; ctx.fillText(`Cam ${o.p.id}`, fx + 6 * d, fy + 14 * d);
        }
        if (stg.modo === "chars" && stg.sel === o.p.id) { // camMarker
            const [mx, my] = stgMundoAPantalla(f[0], f[1]), r = 30 * z;
            ctx.strokeStyle = `rgb(${col})`; ctx.lineWidth = 2 * d;
            ctx.beginPath(); ctx.moveTo(mx - r, my); ctx.lineTo(mx + r, my); ctx.moveTo(mx, my - r); ctx.lineTo(mx, my + r); ctx.stroke();
        }
    }
}
// Vista de prueba 16:9 (FlxG 1280x720) con zoom del stage
function stgLetterbox(ctx, c) {
    const r = Math.min(c.width / 1280, c.height / 720), w = 1280 * r, h = 720 * r;
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, (c.width - w) / 2, c.height); ctx.fillRect((c.width + w) / 2, 0, c.width, c.height);
    ctx.fillRect(0, 0, c.width, (c.height - h) / 2); ctx.fillRect(0, (c.height + h) / 2, c.width, c.height);
    ctx.fillStyle = "rgba(255,255,255,.85)"; ctx.font = `${12 * stg.dpr}px sans-serif`;
    ctx.fillText(`Probando: ${STG_ORDEN_PJ[stg.testChar].toUpperCase()}  ·  TAB siguiente  ·  ENTER detener`, (c.width - w) / 2 + 10 * stg.dpr, (c.height + h) / 2 - 10 * stg.dpr);
}
function stgCamaraTest(t) {
    const c = stgCanvas();
    const nuevo = Math.floor(t / (8 * 60 / STG_BPM)) % 3;
    if (nuevo !== stg.ultimoCiclo) { stg.ultimoCiclo = nuevo; stg.testChar = (stg.testBase + nuevo) % 3; }
    const p = stg.personajes[STG_ORDEN_PJ[stg.testChar]];
    const foco = p ? stgPosPersonaje(p).foco : stgCentroCam();
    stg.cam.x += (foco[0] - stg.cam.x) * 0.04; stg.cam.y += (foco[1] - stg.cam.y) * 0.04;
    stg.cam.zoom = (stg.stage.data.cameraZoom || 1) * Math.min(c.width / 1280, c.height / 720);
}

// ---------------- Selección / barra inferior ----------------
function stgPropSel() { return stg.selObj >= 0 ? stg.stage.data.props[stg.selObj] : null; }
function stgCajaEn(px, py) {
    const [wx, wy] = stgPantallaAMundo(px, py), t = (performance.now() - stg.t0) / 1000;
    const objs = stgObjetos(t).reverse();
    for (const o of objs) {
        if (stg.modo === "chars" && o.tipo === "pj") { const p = o.pos; if (wx >= p.x && wx <= p.x + p.w && wy >= p.y && wy <= p.y + p.h) return o; }
        if (stg.modo === "assets" && o.tipo === "prop") { const k = o.caja; if (k.w && wx >= k.x && wx <= k.x + k.w && wy >= k.y && wy <= k.y + k.h) return o; }
    }
    return null;
}
function stgSeleccionar(o) {
    if (!o) { if (stg.modo === "chars") stg.sel = null; else stg.selObj = -1; }
    else if (o.tipo === "pj") stg.sel = o.p.id; else stg.selObj = o.i;
    stgRefrescarTodo();
}
function stgActualizarBarra() {
    if (!stg.stage) return;
    const $ = (id) => document.getElementById(id);
    $("stg-modo-txt").textContent = "Modo: " + (stg.modo === "chars" ? "Personajes" : "Objetos");
    const pr = stgPropSel();
    $("stg-sel-txt").textContent = stg.modo === "chars" ? (stg.sel ? stg.sel.toUpperCase() : "Ninguno") : (pr ? pr.name : "Ninguno");
    $("stg-step-txt").textContent = `Paso: ${stg.moveStep}px`;
    $("stg-angle-txt").textContent = `Ángulo: ${stg.angleStep}°`;
    $("stg-zoom").textContent = `Zoom ${stg.cam.zoom.toFixed(2)}x`;
    $("stg-nombre").textContent = stg.stage.data.name || "Stage";
}
function stgRefrescarTodo() { stgActualizarBarra(); stgSyncMenus(); stgPintarVentanas(); stgMarcarSucio(); stgPedirFrame(); }
function stgZoomEn(px, py, factor) {
    const [wx, wy] = stgPantallaAMundo(px, py);
    stg.cam.zoom = Math.min(6, Math.max(0.11, stg.cam.zoom * factor));
    const [nx, ny] = stgPantallaAMundo(px, py);
    stg.cam.x += wx - nx; stg.cam.y += wy - ny;
    stgActualizarBarra();
 stgMarcarSucio(); stgPedirFrame();
}
function stgMover(dx, dy) {
    if (stg.modo === "chars") { if (!stg.sel) return; stgAccion(); const pos = stg.stage.data.characters[stg.sel].position; pos[0] += dx; pos[1] += dy; }
    else { const pr = stgPropSel(); if (!pr) return; stgAccion(); pr.position[0] += dx; pr.position[1] += dy; }
    stgRefrescarTodo();
}

// ---------------- Edición ----------------
function stgNombreUnico(base) {
    const n = new Set(stg.stage.data.props.map((p) => p.name)); if (!n.has(base)) return base;
    let i = 1; while (n.has(`${base} (${i})`)) i++; return `${base} (${i})`;
}
function stgCopiar() { const pr = stgPropSel(); if (!pr) return stgToast("No hay objeto seleccionado"); stg.portapapeles = stgClon(pr); stgToast("Copiado: " + pr.name); }
function stgCortar() { if (!stgPropSel()) return; stgCopiar(); stgBorrar(); }
function stgPegar() {
    if (!stg.portapapeles) return stgToast("Nada para pegar");
    stgAccion();
    const p = stgNormalizarProp(stgClon(stg.portapapeles)); p.name = stgNombreUnico(p.name); p.position[0] += 20; p.position[1] += 20;
    stg.stage.data.props.push(p); stg.selObj = stg.stage.data.props.length - 1; stg.modo = "assets"; stgRefrescarTodo();
}
function stgBorrar() {
    const pr = stgPropSel(); if (!pr) return;
    stgAccion(); stg.stage.data.props.splice(stg.selObj, 1); stg.selObj = -1; stgRefrescarTodo();
}
function stgNuevoObjeto(nombre) {
    stgAccion();
    const zs = stg.stage.data.props.map((p) => p.zIndex || 0);
    const p = stgNormalizarProp({ name: stgNombreUnico(nombre || "Sin nombre"), assetPath: "#FFFFFF", scale: [100, 100], zIndex: zs.length ? Math.max(...zs) + 1 : 0 });
    p.position = [Math.round(stg.cam.x - 50), Math.round(stg.cam.y - 50)];
    stg.stage.data.props.push(p); stg.modo = "assets"; stg.selObj = stg.stage.data.props.length - 1; stgRefrescarTodo();
}

// ---------------- Diálogos ----------------
function stgDialogo(titulo, html, botones) {
    document.querySelector(".stg-dlg-fondo")?.remove();
    const f = document.createElement("div"); f.className = "stg-dlg-fondo";
    f.innerHTML = `<div class="stg-dlg"><div class="stg-win-head"><span></span><button class="stg-x">×</button></div><div class="stg-dlg-body">${html}</div><div class="stg-btns"></div></div>`;
    f.querySelector(".stg-win-head span").textContent = titulo;
    const cerrar = () => f.remove();
    f.querySelector(".stg-x").onclick = cerrar; f.onclick = (e) => { if (e.target === f) cerrar(); };
    (botones || [{ t: "OK" }]).forEach((b) => {
        const x = document.createElement("button"); x.className = "stg-btn" + (b.main ? " stg-btn-main" : ""); x.textContent = b.t;
        x.onclick = () => { if (!b.fn || b.fn(f) !== false) cerrar(); }; f.querySelector(".stg-btns").appendChild(x);
    });
    document.getElementById("stage-editor").appendChild(f);
    f.querySelector("input")?.focus();
    return f;
}
function stgDlgNuevoObjeto() {
    stgDialogo("Nuevo objeto", `<label class="stg-txt">Nombre del objeto<input id="stg-dlg-nombre" value="${stgNombreUnico("Sin nombre")}"></label>`,
        [{ t: "Cancelar" }, { t: "Crear", main: true, fn: (f) => { const v = f.querySelector("#stg-dlg-nombre").value.trim(); if (!v) { f.querySelector("input").classList.add("stg-invalido"); return false; } stgNuevoObjeto(v); } }]);
}
function stgDlgBuscar() {
    const d = stgDialogo("Buscar objeto", `<label class="stg-txt">Nombre del objeto<input id="stg-dlg-buscar" placeholder="nombre..."></label><div class="stg-lista-buscar"></div>`, [{ t: "Cerrar" }]);
    const inp = d.querySelector("input"), lista = d.querySelector(".stg-lista-buscar");
    const pintar = () => {
        lista.innerHTML = "";
        stg.stage.data.props.forEach((p, i) => {
            if (inp.value && !p.name.toLowerCase().includes(inp.value.toLowerCase())) return;
            const b = document.createElement("button"); b.className = "stg-btn"; b.textContent = p.name;
            b.onclick = () => { stg.modo = "assets"; stg.selObj = i; const k = stgCajaProp(p, 0); stg.cam.x = k.x + k.w / 2; stg.cam.y = k.y + k.h / 2; d.remove(); stgRefrescarTodo(); };
            lista.appendChild(b);
        });
    };
    inp.oninput = pintar; pintar();
}
function stgDlgAbout() {
    stgDialogo("Acerca de", `<p><b>Stage Editor</b> · FNF Chart Editor GCD V0.8.4</p><p>Basado en el Stage Editor de Friday Night Funkin' V-Slice (StageEditorState). Formato .fnfs compatible.</p>`);
}
function stgDlgGuia() {
    stgDialogo("Guía de uso", `<div class="stg-guia">
<p><b>TAB</b> cambia entre modo Objetos y Personajes.</p><p><b>Clic</b> selecciona · <b>arrastrar</b> mueve el seleccionado (o la cámara si no hay nada) · <b>rueda / pellizco</b> zoom.</p>
<p><b>Flechas</b> mueven según el Paso · <b>Shift+Flechas</b> x10 · <b>R + ←/→</b> rota (Ángulo) · <b>WASD</b> mueve la cámara.</p>
<p><b>ENTER</b> o <b>Probar Stage</b> inicia/detiene la prueba (TAB = siguiente personaje).</p>
<p><b>Ctrl+S</b> guarda .fnfs · <b>Ctrl+O</b> abre · <b>Ctrl+Z/Y</b> deshacer/rehacer · <b>Supr</b> borra.</p></div>`);
}

// ---------------- Vista / menús / prueba ----------------
function stgSyncMenus() {
    const ed = document.getElementById("stage-editor"); if (!ed) return;
    ed.querySelectorAll("[data-vista]").forEach((b) => b.classList.toggle("on", !!stg.vista[b.dataset.vista]));
    ed.querySelectorAll("[data-tema]").forEach((b) => b.classList.toggle("on", stg.tema === b.dataset.tema));
    ed.querySelectorAll("[data-win]").forEach((b) => b.classList.toggle("on", !!document.querySelector(`.stg-win.open[data-w="${b.dataset.win}"]`)));
    ed.querySelectorAll("[data-bloq-prueba] .stg-menu-btn").forEach((b) => { b.disabled = stg.probando; });
    const pb = document.getElementById("stg-probar");
    if (pb) { pb.classList.toggle("on", stg.probando); pb.innerHTML = stg.probando ? `<i class="fa-solid fa-stop"></i> <span>Detener</span>` : `<i class="fa-solid fa-play"></i> <span>Probar Stage</span>`; }
    ed.classList.toggle("stg-probando", stg.probando);
    ed.classList.toggle("stg-tema-claro", stg.tema === "light");
    const pr = stgPropSel();
    ed.querySelectorAll('[data-acc="copy"],[data-acc="cut"],[data-acc="delete"]').forEach((b) => { b.disabled = !pr; });
    ed.querySelectorAll('[data-acc="paste"]').forEach((b) => { b.disabled = !stg.portapapeles; });
    ed.querySelectorAll('[data-acc="undo"]').forEach((b) => { b.disabled = !stg.undo.length; });
    ed.querySelectorAll('[data-acc="redo"]').forEach((b) => { b.disabled = !stg.redo.length; });
}
function stgAlternarPrueba() {
    stgMenuCerrar();
    stg.probando = !stg.probando;
    if (stg.probando) {
        stg.camPrevia = Object.assign({}, stg.cam);
        stg.ventanasPrevias = [...document.querySelectorAll(".stg-win.open")].map((w) => w.dataset.w);
        stgCerrarVentanas();
        stg.tInicioTest = performance.now(); stg.testBase = Math.max(0, STG_ORDEN_PJ.indexOf(stg.sel)); stg.testChar = stg.testBase; stg.ultimoCiclo = 0;
    } else {
        if (stg.camPrevia) Object.assign(stg.cam, stg.camPrevia);
        (stg.ventanasPrevias || []).forEach((w) => stgAbrirVentana(w));
    }
    stgRefrescarTodo();
}

// ---------------- Ventanas (toolboxes de V-Slice) ----------------
const STG_TITULOS = { graphic: "Gráfico del objeto", anims: "Animaciones del objeto", props: "Propiedades del objeto", char: "Propiedades del personaje", stage: "Ajustes del stage" };
function stgVentana(w) {
    let el = document.querySelector(`.stg-win[data-w="${w}"]`);
    if (el) return el;
    el = document.createElement("div"); el.className = "stg-win"; el.dataset.w = w;
    el.innerHTML = `<div class="stg-win-head"><span>${STG_TITULOS[w]}</span><button class="stg-x" title="Cerrar">×</button></div><div class="stg-win-body"></div>`;
    const n = Object.keys(STG_TITULOS).indexOf(w);
    el.style.left = (16 + n * 26) + "px"; el.style.top = (16 + n * 26) + "px";
    el.querySelector(".stg-x").onclick = () => { el.classList.remove("open"); stgSyncMenus(); };
    const head = el.querySelector(".stg-win-head");
    head.addEventListener("pointerdown", (e) => {
        if (e.target.closest(".stg-x")) return;
        const sx = e.clientX, sy = e.clientY, l = el.offsetLeft, t = el.offsetTop;
        head.setPointerCapture(e.pointerId);
        const mv = (ev) => { const par = el.parentElement.getBoundingClientRect();
            el.style.left = Math.max(0, Math.min(par.width - 60, l + ev.clientX - sx)) + "px"; el.style.top = Math.max(0, Math.min(par.height - 30, t + ev.clientY - sy)) + "px"; };
        const up = () => { head.removeEventListener("pointermove", mv); head.removeEventListener("pointerup", up); };
        head.addEventListener("pointermove", mv); head.addEventListener("pointerup", up);
    });
    el.addEventListener("pointerdown", () => { document.querySelectorAll(".stg-win").forEach((x) => (x.style.zIndex = 5)); el.style.zIndex = 6; });
    document.getElementById("stg-ventanas").appendChild(el);
    return el;
}
function stgAbrirVentana(w, alternar) {
    if (stg.probando) return;
    const el = stgVentana(w);
    if (alternar && el.classList.contains("open")) el.classList.remove("open");
    else { el.classList.add("open"); stgPintarVentana(w); }
    stgSyncMenus();
}
function stgCerrarVentanas() { document.querySelectorAll(".stg-win.open").forEach((w) => w.classList.remove("open")); }
function stgPintarVentanas() { document.querySelectorAll(".stg-win.open").forEach((w) => { if (!w.contains(document.activeElement) || document.activeElement.tagName === "BUTTON") stgPintarVentana(w.dataset.w); }); }
// Constructor de campos: {l, tipo: num|txt|chk|sel|color, v, set, min, max, step, ops}
function stgCampos(cont, campos) {
    const g = document.createElement("div"); g.className = "stg-campos";
    campos.forEach((c) => {
        if (c.sec) { const s = document.createElement("div"); s.className = "stg-seccion"; s.textContent = c.sec; g.appendChild(s); return; }
        const lab = document.createElement("label"); lab.className = c.tipo === "chk" ? "stg-chk" : "";
        const span = document.createElement("span"); span.textContent = c.l;
        let inp;
        if (c.tipo === "sel") { inp = document.createElement("select"); c.ops.forEach((o) => { const op = document.createElement("option"); op.value = o; op.textContent = STG_BLEND_ES[o || "NONE"] || o; inp.appendChild(op); }); inp.value = c.v ?? ""; }
        else { inp = document.createElement("input"); inp.type = { num: "number", chk: "checkbox", color: "color" }[c.tipo] || "text";
            if (c.tipo === "chk") inp.checked = !!c.v; else inp.value = c.v ?? "";
            ["min", "max", "step"].forEach((k) => { if (c[k] != null) inp[k] = c[k]; }); }
        if (c.dis) inp.disabled = true;
        inp.addEventListener("change", () => {
            let v = c.tipo === "chk" ? inp.checked : c.tipo === "num" ? Number(inp.value) : inp.value;
            if (c.tipo === "num") { if (!isFinite(v)) { inp.classList.add("stg-invalido"); return; } if (c.min != null) v = Math.max(c.min, v); if (c.max != null) v = Math.min(c.max, v); }
            inp.classList.remove("stg-invalido");
            if (c.local) return c.set(v);
            stgAccion(); c.set(v); stgRefrescarTodo();
        });
        if (c.tipo === "chk") lab.append(inp, span); else lab.append(span, inp);
        g.appendChild(lab);
    });
    cont.appendChild(g);
    return g;
}
function stgBoton(cont, txt, fn, main) { const b = document.createElement("button"); b.className = "stg-btn" + (main ? " stg-btn-main" : ""); b.textContent = txt; b.onclick = fn; cont.appendChild(b); return b; }
function stgPintarVentana(w) {
    const el = document.querySelector(`.stg-win[data-w="${w}"]`); if (!el || !stg.stage) return;
    const body = el.querySelector(".stg-win-body"); body.innerHTML = "";
    const d = stg.stage.data, pr = stgPropSel();
    const vacio = (t) => { const p = document.createElement("p"); p.className = "stg-vacio"; p.textContent = t; body.appendChild(p); };
    if (w === "stage") {
        stgCampos(body, [
            { l: "Nombre del stage", tipo: "txt", v: d.name, set: (v) => { d.name = v || "Sin nombre"; } },
            { l: "Zoom de cámara", tipo: "num", v: d.cameraZoom, min: 0.15, max: 10, step: 0.05, set: (v) => { d.cameraZoom = v; } },
            { l: "Librería (carpeta)", tipo: "sel", ops: [...new Set([...STG_LIBRERIAS, d.directory])], v: d.directory, set: (v) => { d.directory = v; } }]);
        const s = document.createElement("p"); s.className = "stg-sub"; s.textContent = `ID: ${stgFormatStageId(d.name)} · ${d.props.length} objetos`; body.appendChild(s);
        const bj = document.createElement("div"); bj.className = "stg-btns stg-btns-json"; body.appendChild(bj);
        stgBoton(bj, "Descargar Stage (.json)", () => stgDescargarJSON(), true);
        stgBoton(bj, "Importar Stage (.json)", () => stgImportarJSONAjustes());
        return;
    }
    if (w === "char") {
        if (!stg.sel) return vacio("Selecciona un personaje (modo Personajes, TAB).");
        const c = d.characters[stg.sel];
        stgCampos(body, [
            { sec: `Personaje: ${stg.sel.toUpperCase()}` },
            { l: "Posición X", tipo: "num", v: c.position[0], set: (v) => { c.position[0] = v; } }, { l: "Posición Y", tipo: "num", v: c.position[1], set: (v) => { c.position[1] = v; } },
            { l: "zIndex", tipo: "num", v: c.zIndex, step: 1, set: (v) => { c.zIndex = Math.round(v); } },
            { l: "Cámara X", tipo: "num", v: c.cameraOffsets[0], set: (v) => { c.cameraOffsets[0] = v; } }, { l: "Cámara Y", tipo: "num", v: c.cameraOffsets[1], set: (v) => { c.cameraOffsets[1] = v; } },
            { l: "Escala", tipo: "num", v: c.scale, step: 0.05, min: 0.05, set: (v) => { c.scale = v; } },
            { l: "Opacidad (alpha)", tipo: "num", v: c.alpha, step: 0.05, min: 0, max: 1, set: (v) => { c.alpha = v; } },
            { l: "Ángulo", tipo: "num", v: c.angle, set: (v) => { c.angle = v; } },
            { l: "Desplazamiento X", tipo: "num", v: c.scroll[0], step: 0.05, set: (v) => { c.scroll[0] = v; } }, { l: "Desplazamiento Y", tipo: "num", v: c.scroll[1], step: 0.05, set: (v) => { c.scroll[1] = v; } },
            { l: "Probar como personaje", tipo: "sel", ops: [stg.sel], v: stg.sel, dis: true, set: () => {} }]);
        return;
    }
    if (!pr) return vacio("Selecciona un objeto (modo Objetos).");
    if (w === "props") {
        stgCampos(body, [
            { l: "Nombre", tipo: "txt", v: pr.name, set: (v) => { pr.name = stgNombreUnico(v || "Sin nombre"); } },
            { l: "Posición X", tipo: "num", v: pr.position[0], set: (v) => { pr.position[0] = v; } }, { l: "Posición Y", tipo: "num", v: pr.position[1], set: (v) => { pr.position[1] = v; } },
            { l: "zIndex", tipo: "num", v: pr.zIndex, step: 1, set: (v) => { pr.zIndex = Math.round(v); } },
            { l: "Escala X", tipo: "num", v: pr.scale[0], step: 0.05, set: (v) => { pr.scale[0] = v; } }, { l: "Escala Y", tipo: "num", v: pr.scale[1], step: 0.05, set: (v) => { pr.scale[1] = v; } },
            { l: "Opacidad (alpha)", tipo: "num", v: pr.alpha, step: 0.05, min: 0, max: 1, set: (v) => { pr.alpha = v; } },
            { l: "Ángulo", tipo: "num", v: pr.angle, set: (v) => { pr.angle = v; } },
            { l: "Desplazamiento X", tipo: "num", v: pr.scroll[0], step: 0.05, set: (v) => { pr.scroll[0] = v; } }, { l: "Desplazamiento Y", tipo: "num", v: pr.scroll[1], step: 0.05, set: (v) => { pr.scroll[1] = v; } },
            { l: "Bailar cada (beats)", tipo: "num", v: pr.danceEvery, min: 0, step: 1, set: (v) => { pr.danceEvery = v; } },
            { l: "Modo de fusión", tipo: "sel", ops: ["", ...STG_BLENDS.slice(1)], v: String(pr.blend || "").toUpperCase(), set: (v) => { pr.blend = v; } },
            { l: "Tinte", tipo: "color", v: /^#[0-9a-f]{6}$/i.test(pr.color) ? pr.color : "#ffffff", set: (v) => { pr.color = v.toUpperCase(); } },
            { l: "Suavizado", tipo: "chk", v: !pr.isPixel, set: (v) => { pr.isPixel = !v; } },
            { l: "Voltear X", tipo: "chk", v: pr.flipX, set: (v) => { pr.flipX = v; } }, { l: "Voltear Y", tipo: "chk", v: pr.flipY, set: (v) => { pr.flipY = v; } }]);
        return;
    }
    if (w === "graphic") {
        const r = stgRuntime(pr), prev = document.createElement("div"); prev.className = "stg-preview";
        if (pr.assetPath.startsWith("#")) prev.style.background = pr.assetPath; else if (r && r.img) prev.appendChild(r.img.cloneNode());
        body.appendChild(prev);
        stgCampos(body, [
            { l: "Ruta del asset / #color", tipo: "txt", v: pr.assetPath, set: (v) => { pr.assetPath = v || "#FFFFFF"; } },
            { l: "Tipo de animación", tipo: "sel", ops: ["sparrow", "packer"], v: pr.animType, set: (v) => { pr.animType = v; } }]);
        const btns = document.createElement("div"); btns.className = "stg-btns"; body.appendChild(btns);
        stgBoton(btns, "Cargar imagen", () => stgCargarGrafico(pr, false), true);
        stgBoton(btns, "Cargar desde internet", () => stgCargarDeURL(pr));
        stgBoton(btns, "Cargar frames (.xml/.txt)", () => stgCargarGrafico(pr, true));
        stgBoton(btns, "Reiniciar", () => { stgAccion(); pr.assetPath = "#FFFFFF"; pr.scale = [100, 100]; pr.animations = []; stgRefrescarTodo(); });
        const s = document.createElement("p"); s.className = "stg-sub"; s.textContent = r && r.frames ? `${r.frames.length} frames cargados` : "Sin frames (imagen estática)"; body.appendChild(s);
        return;
    }
    if (w === "anims") {
        const r = stgRuntime(pr), anims = pr.animations;
        const lista = document.createElement("div"); lista.className = "stg-campos";
        anims.forEach((a, i) => {
            const fila = document.createElement("div"); fila.className = "stg-seccion";
            fila.textContent = `${a.name} · ${a.prefix} · ${a.frameRate || 24}fps${pr.startingAnimation === a.name ? " ★" : ""} (${stgFramesAnim(r, a).length} frames)`;
            const x = document.createElement("button"); x.className = "stg-x"; x.textContent = "×"; x.onclick = () => { stgAccion(); anims.splice(i, 1); stgRefrescarTodo(); }; fila.appendChild(x);
            lista.appendChild(fila);
        });
        body.appendChild(lista);
        const nuevo = { name: "idle", prefix: "", frameRate: 24, looped: true, indices: "", ofx: 0, ofy: 0 };
        stgCampos(body, [{ sec: "Nueva animación" },
            { l: "Nombre", tipo: "txt", v: nuevo.name, set: (v) => (nuevo.name = v) , local: true }, { l: "Prefijo", tipo: "txt", v: "", set: (v) => (nuevo.prefix = v) , local: true },
            { l: "Índices de frames (1,2,3)", tipo: "txt", v: "", set: (v) => (nuevo.indices = v) , local: true }, { l: "FPS", tipo: "num", v: 24, min: 1, set: (v) => (nuevo.frameRate = v) , local: true },
            { l: "Desfase X", tipo: "num", v: 0, set: (v) => (nuevo.ofx = v) , local: true }, { l: "Desfase Y", tipo: "num", v: 0, set: (v) => (nuevo.ofy = v) , local: true },
            { l: "En bucle", tipo: "chk", v: true, set: (v) => (nuevo.looped = v) , local: true }]);
        const btns = document.createElement("div"); btns.className = "stg-btns"; body.appendChild(btns);
        stgBoton(btns, "Agregar / Actualizar", () => {
            if (!nuevo.name || !nuevo.prefix) return stgToast("Falta el nombre o el prefijo");
            stgAccion();
            const a = { name: nuevo.name, prefix: nuevo.prefix, frameRate: nuevo.frameRate, looped: nuevo.looped, offsets: [nuevo.ofx, nuevo.ofy], flipX: false, flipY: false };
            const idx = String(nuevo.indices).split(",").map((s) => parseInt(s, 10)).filter((n) => isFinite(n)); if (idx.length) a.frameIndices = idx;
            const j = anims.findIndex((x) => x.name === a.name); if (j >= 0) anims[j] = a; else anims.push(a);
            if (!pr.startingAnimation) pr.startingAnimation = a.name;
            stgRefrescarTodo();
        }, true);
        stgCampos(body, [{ l: "Animación inicial", tipo: "sel", ops: ["", ...anims.map((a) => a.name)], v: pr.startingAnimation || "", set: (v) => { pr.startingAnimation = v || null; } }]);
    }
}
function stgElegirArchivo(accept) {
    return new Promise((res) => { const i = document.createElement("input"); i.type = "file"; i.accept = accept; i.onchange = () => res(i.files[0] || null); i.click(); });
}
const stgLeerComo = (f, modo) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); modo === "texto" ? r.readAsText(f) : r.readAsDataURL(f); });
async function stgCargarGrafico(pr, frames) {
    const f = await stgElegirArchivo(frames ? ".xml,.txt" : "image/png,.png"); if (!f) return;
    const base = pr.assetPath.startsWith("#") ? f.name.replace(/\.[^.]+$/, "") : pr.assetPath;
    stgAccion();
    if (frames) { const txt = await stgLeerComo(f, "texto"); const ext = /\.txt$/i.test(f.name) ? ".txt" : ".xml"; pr.animType = ext === ".txt" ? "packer" : "sparrow"; stg.stage.files[base + ext] = txt; }
    else { stg.stage.files[base + ".png"] = await stgLeerComo(f); if (pr.assetPath.startsWith("#")) pr.scale = [1, 1]; }
    pr.assetPath = base; stgRefrescarTodo();
}
async function stgCargarDeURL(pr) {
    const url = await gcdPedirTexto("URL de la imagen (.png):", "", "Cargar desde internet"); if (!url) return;
    try {
        const r = await fetch(url); if (!r.ok) throw new Error("HTTP " + r.status);
        const data = await stgLeerComo(await r.blob());
        const base = (url.split("/").pop() || "image").replace(/\?.*$/, "").replace(/\.[^.]+$/, "") || "image";
        stgAccion(); stg.stage.files[base + ".png"] = data; pr.assetPath = base; pr.scale = [1, 1]; stgRefrescarTodo();
    } catch (e) { stgToast("No se pudo descargar (el sitio debe permitir CORS): " + e.message); }
}

// ---------------- Menús ----------------
function stgMenu(acc) {
    stgMenuCerrar();
    if (stg.probando && acc !== "test" && acc !== "guide" && acc !== "about") return;
    ({ new: async () => { if (stg.ultimoGuardado === false && !(await gcdConfirmar("¿Crear un stage nuevo? Los cambios quedan en Recientes.", "Nuevo stage", "Crear"))) return; crearStageNuevo(); },
        open: pedirImportarFNFS, recent: abrirVentanaRecientesStage, save: () => stgGuardarStage(false), saveas: () => stgGuardarStage(true),
        clear: stgLimpiarAssets, exit: stgSalirConfirmado, undo: stgUndo, redo: stgRedo, copy: stgCopiar, cut: stgCortar, paste: stgPegar, delete: stgBorrar,
        newobj: stgDlgNuevoObjeto, find: stgDlgBuscar, none: () => { stg.sel = null; stg.selObj = -1; stgRefrescarTodo(); },
        guide: stgDlgGuia, about: stgDlgAbout, test: stgAlternarPrueba }[acc] || (() => {}))();
}
function stgCambiarModo() { stg.modo = stg.modo === "chars" ? "assets" : "chars"; stgRefrescarTodo(); }

// ---------------- Entrada ----------------
(function stgInitV5() {
    const init = () => {
        const c = stgCanvas(), ed = document.getElementById("stage-editor"); if (!c || !ed) return;
        // Menús desplegables
        ed.querySelectorAll(".stg-menu").forEach((m) => {
            const btn = m.querySelector(".stg-menu-btn"), drop = m.querySelector(".stg-drop");
            btn.addEventListener("click", (e) => {
                e.stopPropagation();
                if (btn.dataset.acc) return stgMenu(btn.dataset.acc);
                const abierto = m.classList.contains("open"); stgMenuCerrar();
                if (!abierto && drop) { m.classList.add("open"); const r = btn.getBoundingClientRect(); drop.style.left = Math.min(r.left, innerWidth - 230) + "px"; drop.style.top = r.bottom + "px"; stgSyncMenus(); }
            });
            btn.addEventListener("pointerenter", (pe) => { if (pe.pointerType === "mouse" && document.querySelector(".stg-menu.open") && !m.classList.contains("open") && drop) btn.click(); });
        });
        ed.addEventListener("click", (e) => {
            const b = e.target.closest(".stg-drop button"); if (!b || b.disabled) return;
            if (b.dataset.acc) stgMenu(b.dataset.acc);
            else if (b.dataset.vista) { stg.vista[b.dataset.vista] = !stg.vista[b.dataset.vista]; stgSyncMenus(); }
            else if (b.dataset.tema) { stg.tema = b.dataset.tema; stgSyncMenus(); }
            else if (b.dataset.win) { stgMenuCerrar(); stgAbrirVentana(b.dataset.win, true); }
        });
        document.addEventListener("click", (e) => { if (!e.target.closest(".stg-menu")) stgMenuCerrar(); });
        document.getElementById("stg-modo-txt").onclick = stgCambiarModo;
        document.getElementById("stg-step-txt").onclick = () => { stg.moveStep = STG_MOVE_STEPS[(STG_MOVE_STEPS.indexOf(stg.moveStep) + 1) % STG_MOVE_STEPS.length]; stgActualizarBarra(); };
        document.getElementById("stg-angle-txt").onclick = () => { stg.angleStep = STG_ANGLE_STEPS[(STG_ANGLE_STEPS.indexOf(stg.angleStep) + 1) % STG_ANGLE_STEPS.length]; stgActualizarBarra(); };

        // Lienzo: clic selecciona, arrastrar mueve el objeto (o la cámara), rueda/pinch zoom
        const punteros = new Map(); let arrastre = null, pinchD = 0;
        let _rect = null, _rectT = 0; const pt = (e) => { const n = performance.now(); if (!_rect || n - _rectT > 250) { _rect = c.getBoundingClientRect(); _rectT = n; } return [(e.clientX - _rect.left) * stg.dpr, (e.clientY - _rect.top) * stg.dpr]; };
        c.addEventListener("wheel", (e) => { e.preventDefault(); if (stg.probando) return; const [x, y] = pt(e); stgZoomEn(x, y, e.deltaY < 0 ? 1.1 : 1 / 1.1); }, { passive: false });
        c.addEventListener("pointerdown", (e) => {
            if (stg.probando) return;
            c.setPointerCapture(e.pointerId); const p = pt(e); punteros.set(e.pointerId, p);
            if (punteros.size === 1) {
                const o = stgCajaEn(p[0], p[1]);
                arrastre = { ini: p, o, movido: false, base: null };
                if (o) {
                    stgSeleccionar(o);
                    const pos = o.tipo === "pj" ? stg.stage.data.characters[o.p.id].position : o.pr.position;
                    arrastre.pos = pos; arrastre.base = pos.slice(); arrastre.foto = stgFoto();
                }
            } else if (punteros.size === 2) { const [a, b] = [...punteros.values()]; pinchD = Math.hypot(a[0] - b[0], a[1] - b[1]); if (arrastre) arrastre.movido = true; }
        });
        c.addEventListener("pointermove", (e) => {
            if (!punteros.has(e.pointerId)) return;
            const ahora = performance.now();
            const minGap = (typeof stgEsMovil === "function" && stgEsMovil()) ? 32 : 12;
            if (stg._ptrLast && ahora - stg._ptrLast < minGap) return;
            stg._ptrLast = ahora;
            const prev = punteros.get(e.pointerId), cur = pt(e); punteros.set(e.pointerId, cur);
            if (punteros.size === 1 && arrastre) {
                if (Math.hypot(cur[0] - arrastre.ini[0], cur[1] - arrastre.ini[1]) > 3 * stg.dpr) arrastre.movido = true;
                if (!arrastre.movido) return;
                if (arrastre.base) {
                    const st = stg.moveStep, dx = (cur[0] - arrastre.ini[0]) / stg.cam.zoom, dy = (cur[1] - arrastre.ini[1]) / stg.cam.zoom;
                    arrastre.pos[0] = arrastre.base[0] + Math.round(dx / st) * st; arrastre.pos[1] = arrastre.base[1] + Math.round(dy / st) * st;
                } else { stg.cam.x -= (cur[0] - prev[0]) / stg.cam.zoom; stg.cam.y -= (cur[1] - prev[1]) / stg.cam.zoom; }
                stgMarcarSucio(); stgPedirFrame();
            } else if (punteros.size === 2) {
                const [a, b] = [...punteros.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
                if (pinchD > 0) stgZoomEn((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, d / pinchD); pinchD = d;
            }
        }, { passive: true });
        const fin = (e) => {
            if (!punteros.has(e.pointerId)) return;
            if (punteros.size === 1 && arrastre) {
                if (!arrastre.movido && !arrastre.o) stgSeleccionar(null);
                if (arrastre.base && (arrastre.pos[0] !== arrastre.base[0] || arrastre.pos[1] !== arrastre.base[1])) {
                    stg.undo.push(arrastre.foto); stg.redo = []; stg.ultimoGuardado = false; stgRefrescarTodo();
                }
                arrastre = null;
            }
            punteros.delete(e.pointerId); if (punteros.size < 2) pinchD = 0;
        };
        c.addEventListener("pointerup", fin); c.addEventListener("pointercancel", fin);
        window.addEventListener("resize", () => { if (stg.abierto) stgAjustarCanvas(); });

        // Teclado (StageEditorState.handleKeybinds)
        const teclas = new Set();
        document.addEventListener("keyup", (e) => teclas.delete(e.key.toLowerCase()));
        document.addEventListener("keydown", (e) => {
            if (!stg.abierto) return;
            const k = e.key.toLowerCase(); teclas.add(k);
            if (e.target.closest && e.target.closest("input,select,textarea")) { if (k === "escape") e.target.blur(); return; }
            if (document.querySelector(".stg-dlg-fondo")) { if (k === "escape") document.querySelector(".stg-dlg-fondo").remove(); return; }
            const ctrl = e.ctrlKey || e.metaKey;
            if (k === "enter") { e.preventDefault(); return stgAlternarPrueba(); }
            if (k === "f1") { e.preventDefault(); return stgDlgGuia(); }
            if (stg.probando) { if (k === "tab") { e.preventDefault(); stg.testBase = (stg.testBase + 1) % 3; stg.ultimoCiclo = -1; } return; }
            const mapa = ctrl ? { n: "new", o: "open", s: e.shiftKey ? "saveas" : "save", q: "exit", z: "undo", y: "redo", c: "copy", x: "cut", v: "paste", f: "find", d: "none", delete: "delete" }[k]
                : { delete: "delete" }[k];
            if (mapa) { e.preventDefault(); return stgMenu(mapa); }
            if (k === "tab") { e.preventDefault(); return stgCambiarModo(); }
            const flechas = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k];
            if (flechas) {
                e.preventDefault();
                if (teclas.has("r") && (k === "arrowleft" || k === "arrowright") && stg.modo === "assets") {
                    const pr = stgPropSel(); if (pr) { stgAccion(); pr.angle = (pr.angle || 0) + flechas[0] * stg.angleStep; stgRefrescarTodo(); } return;
                }
                const m = stg.moveStep * (e.shiftKey ? 10 : 1); return stgMover(flechas[0] * m, flechas[1] * m);
            }
            const wasd = { w: [0, -1], a: [-1, 0], s: [0, 1], d: [1, 0] }[k];
            if (wasd && !ctrl) { const v = (e.shiftKey ? 50 : 15) / stg.cam.zoom; stg.cam.x += wasd[0] * v; stg.cam.y += wasd[1] * v; stgMarcarSucio(); stgPedirFrame(); }
        });
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
