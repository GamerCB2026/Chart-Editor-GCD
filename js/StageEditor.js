// =====================================================================
// V0.8.3 Editor GCD Update — Stage Editor
// Pantalla de proyectos, diálogo "Nuevo Stage", editor con lienzo,
// importación .fnfs, recientes en IndexedDB y autoguardado cada 20 min.
//
// Formato .fnfs (zip, parecido a .fnfc):
//   manifest.json  { "format": "fnfs", "version": "1.0.0", "stage": "<id>", "generatedBy": "..." }
//   <id>.json      stage en formato V-Slice (props, characters, cameraZoom, name, directory...)
//   images/<assetPath>.png  imágenes de los props (assetPath del stage)
// =====================================================================

const STG_ASSETS = "Stage Editor/Assets/";
const STG_AUTOSAVE_MS = 20 * 60 * 1000;
const STG_BPM = 100;

// Main Stage oficial (funkin.assets preload/data/stages/mainStage.json)
const STG_MAINSTAGE = {
    version: "1.0.0", name: "Stage nuevo", directory: "week1", cameraZoom: 1.1,
    props: [], // Sin objetos del Main Stage: solo BF, Dad y GF
    characters: {
        bf: { zIndex: 300, position: [989.5, 885], cameraOffsets: [-100, -100] },
        dad: { zIndex: 200, position: [335, 885], cameraOffsets: [150, -100] },
        gf: { zIndex: 100, position: [751.5, 787], cameraOffsets: [0, 0] }
    }
};

const stg = {
    stage: null, personajes: {}, cargaPj: null, imgs: {}, cam: { x: 640, y: 360, zoom: 0.6 },
    sel: null, t0: 0, raf: 0, autosave: 0, abierto: false, dirty: true, _ptrLast: 0
};

// ---------------- Navegación ----------------
function abrirStageEditor() { if (typeof switchTab === "function") switchTab("stage"); }
function cerrarStageEditor() { if (typeof switchTab === "function") switchTab("recientes"); }
function abrirModalNuevoStage() { document.getElementById("stg-modal-inicio")?.classList.add("active"); }
function cerrarModalNuevoStage() { document.getElementById("stg-modal-inicio")?.classList.remove("active"); }
function stgMenuCerrar() { document.querySelectorAll(".stg-menu.open").forEach((m) => m.classList.remove("open")); }

function stgToast(txt) {
    if (typeof mostrarToastGCD === "function") return mostrarToastGCD(txt);
    console.log(txt);
}

// ---------------- IndexedDB "recientes" ----------------
function stgDB() {
    return new Promise((res, rej) => {
        const r = indexedDB.open("GCDStageEditor", 2);
        r.onupgradeneeded = () => { ["recientes", "archivados"].forEach((k) => { if (!r.result.objectStoreNames.contains(k)) r.result.createObjectStore(k, { keyPath: "id" }); }); };
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
    });
}
async function stgDBop(modo, fn, store) {
    const db = await stgDB();
    return new Promise((res, rej) => {
        const tx = db.transaction(store || "recientes", modo);
        const req = fn(tx.objectStore(store || "recientes"));
        tx.oncomplete = () => { res(req && req.result); db.close(); };
        tx.onerror = () => { rej(tx.error); db.close(); };
    });
}
const stgListar = () => stgDBop("readonly", (s) => s.getAll());
const stgGuardarReg = (reg) => stgDBop("readwrite", (s) => s.put(reg));
const stgBorrarReg = (id) => stgDBop("readwrite", (s) => s.delete(id));

async function stgAutoguardar(tipo) {
    if (!stg.stage) return;
    const reg = { id: stg.stage.id, nombre: stg.stage.data.name || "Stage", fecha: Date.now(), tipo: tipo || "auto", data: stg.stage.data, imagenes: stg.stage.imagenes || {} };
    try { await stgGuardarReg(reg); renderizarStagesArchivados(); } catch (e) { console.warn("Autoguardado de stage falló", e); }
}

async function renderizarStagesArchivados() {
    const grid = document.getElementById("lista-stages-grid");
    if (!grid) return;
    grid.querySelectorAll(".stage-proj").forEach((n) => n.remove());
    let lista = [];
    try { lista = await stgListar(); } catch (e) { return; }
    lista.sort((a, b) => b.fecha - a.fecha).forEach((r) => {
        const c = document.createElement("div");
        c.className = "folder-card stage-proj";
        c.innerHTML = `<i class="fa-solid fa-cubes folder-icon"></i><h3></h3><small></small>`;
        c.querySelector("h3").textContent = r.nombre;
        c.querySelector("small").textContent = new Date(r.fecha).toLocaleString();
        c.onclick = () => abrirRegistroStage(r);
        grid.appendChild(c);
    });
}

async function abrirVentanaRecientesStage() {
    const modal = document.getElementById("stg-modal-recientes");
    const cont = document.getElementById("stg-lista-recientes");
    cont.innerHTML = "";
    let lista = [];
    try { lista = await stgListar(); } catch (e) {}
    if (!lista.length) cont.innerHTML = `<p class="stg-vacio">No hay stages recientes todavía. Se guardan solos cada 20 minutos mientras editas.</p>`;
    lista.sort((a, b) => b.fecha - a.fecha).forEach((r) => {
        const fila = document.createElement("div");
        fila.className = "stg-fila";
        fila.innerHTML = `<i class="fa-solid fa-cubes"></i><span class="stg-fila-t"><b></b><small></small></span><button class="stg-fila-del" title="Borrar"><i class="fa-solid fa-trash"></i></button>`;
        fila.querySelector("b").textContent = r.nombre;
        fila.querySelector("small").textContent = `${new Date(r.fecha).toLocaleString()} · ${r.tipo === "manual" ? "Guardado" : r.tipo === "import" ? "Importado" : "Autoguardado"}`;
        fila.onclick = () => { modal.classList.remove("active"); abrirRegistroStage(r); };
        fila.querySelector(".stg-fila-del").onclick = async (e) => { e.stopPropagation(); await stgBorrarReg(r.id); abrirVentanaRecientesStage(); renderizarStagesArchivados(); };
        cont.appendChild(fila);
    });
    modal.classList.add("active");
}

// ---------------- Importar .fnfs ----------------
function pedirImportarFNFS() { const i = document.getElementById("import-fnfs-input"); if (i) { i.value = ""; i.click(); } }
async function importarArchivoFNFS(input) {
    const f = input.files && input.files[0];
    if (!f) return;
    try {
        const zip = await JSZip.loadAsync(f);
        let manifest = {};
        if (zip.file("manifest.json")) manifest = JSON.parse(await zip.file("manifest.json").async("string"));
        let jsonFile = manifest.stage ? zip.file(`${manifest.stage}.json`) : null;
        if (!jsonFile) jsonFile = zip.file(/\.json$/i).find((z) => !/manifest\.json$/i.test(z.name));
        if (!jsonFile) throw new Error("El .fnfs no contiene el JSON del stage.");
        const data = JSON.parse(await jsonFile.async("string"));
        if (!data.characters && !data.props) throw new Error("El JSON no parece un stage de V-Slice.");
        const imagenes = {};
        for (const z of zip.file(/\.png$/i)) {
            const clave = z.name.replace(/^images\//i, "").replace(/\.png$/i, "");
            imagenes[clave] = "data:image/png;base64," + (await z.async("base64"));
        }
        if (!data.name) data.name = f.name.replace(/\.(fnfs|zip)$/i, "");
        cerrarModalNuevoStage();
        await abrirStageEditorCon({ id: "stg_" + Date.now(), data, imagenes });
        stgAutoguardar("import");
        stgToast(`Stage importado: ${data.name}`);
    } catch (e) {
        console.warn(e);
        alert("No se pudo importar el stage: " + e.message);
    }
}

// ---------------- Abrir / crear / salir ----------------
function crearStageNuevo() {
    // Siempre con BF, Dad y GF como personajes base
    if (typeof salirStageEditor === "function" && stg.abierto) stgAutoguardar("auto");
    abrirStageEditorCon({ id: "stg_" + Date.now(), data: JSON.parse(JSON.stringify(STG_MAINSTAGE)), imagenes: {} });
}
function abrirRegistroStage(r) { abrirStageEditorCon({ id: r.id, data: r.data, imagenes: r.imagenes || {} }); }

function stgPersonajesBase() { return JSON.parse(JSON.stringify(STG_MAINSTAGE.characters)); }
async function abrirStageEditorCon(stage) {
    // Si el stage no trae personajes, se ponen BF, Dad y GF como base (posiciones del Main Stage).
    if (!stage.data.characters || !Object.keys(stage.data.characters).length) stage.data.characters = stgPersonajesBase();
    stg.stage = stage;
    stg.sel = null;
    stg.imgs = {};
    Object.entries(stage.imagenes || {}).forEach(([k, url]) => { const im = new Image(); im.src = url; stg.imgs[k] = im; });
    document.getElementById("stg-nombre").textContent = stage.data.name || "Stage";
    document.getElementById("main-menu")?.classList.add("hidden");
    document.querySelector(".beta-badge")?.classList.add("stg-oculto");
    document.getElementById("stage-editor").classList.remove("hidden");
    document.body.classList.add("stage-editor-abierto");
    stg.abierto = true;
    stgActualizarBarra();
    stgAjustarCanvas();
    stgEncuadrar();
    clearInterval(stg.autosave);
    stg.autosave = setInterval(() => stgAutoguardar("auto"), STG_AUTOSAVE_MS);
    stg.t0 = performance.now();
    cancelAnimationFrame(stg.raf);
    stg.raf = requestAnimationFrame(stgFrame);
    await stgCargarPersonajes();
}

function salirStageEditor() {
    stg.abierto = false;
    clearInterval(stg.autosave);
    cancelAnimationFrame(stg.raf);
    document.getElementById("stage-editor").classList.add("hidden");
    document.body.classList.remove("stage-editor-abierto");
    document.querySelector(".beta-badge")?.classList.remove("stg-oculto");
    document.getElementById("main-menu")?.classList.remove("hidden");
    if (typeof switchTab === "function") switchTab("stage");
    renderizarStagesArchivados();
}

// ---------------- Personajes (V-Slice character data + Animate atlas) ----------------
function stgCargarImg(url) {
    return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("No carga " + url)); i.src = url; });
}
async function stgCargarPersonaje(id) {
    const base = encodeURI(STG_ASSETS);
    // En file:// Chrome bloquea fetch(); se usan los datos embebidos de js/StageDefaults.js.
    const emb = (window.GCD_STAGE_DEFAULTS || {})[id];
    const leer = async (url, k) => {
        if (emb && emb[k]) return emb[k];
        const r = await fetch(url); if (!r.ok) throw new Error(`HTTP ${r.status} ${url}`);
        return JSON.parse((await r.text()).replace(/^\uFEFF/, ""));
    };
    const datos = await leer(`${base}data/${id}.json`, "datos");
    const carpeta = String(datos.assetPath || `characters/${id}`).replace(/^[^:]*:/, "");
    const anim = await leer(`${base}${carpeta}/Animation.json`, "anim");
    const smap = await leer(`${base}${carpeta}/spritemap1.json`, "smap");
    const img = await stgCargarImg(`${base}${carpeta}/spritemap1.png`);
    const modelo = atlasParsearAnimacion(anim);
    atlasAgregarSpritemap(modelo, atlasLeerSpritemap(smap), img);
    const anims = {};
    (datos.animations || []).forEach((a) => {
        const r = atlasBuscarAnimacion(modelo, { prefijo: a.prefix, indices: a.frameIndices, animType: a.animType });
        if (r) anims[a.name] = Object.assign({ fps: a.frameRate || 24, offsets: a.offsets || [0, 0] }, r);
    });
    const idle = anims.idle || anims.danceRight || anims.danceLeft || Object.values(anims)[0];
    const b = atlasBounds(modelo, idle.timeline, idle.frames[0]) || { minX: 0, minY: 0, maxX: 100, maxY: 100 };
    const escala = Number(datos.scale) || 1;
    return { id, datos, modelo, anims, bounds: b, escala, w: (b.maxX - b.minX) * escala, h: (b.maxY - b.minY) * escala,
        flipX: false, flipXJson: !!datos.flipX, offsets: datos.offsets || [0, 0], danza: anims.danceLeft && anims.danceRight };
}
async function stgCargarPersonajes() {
    if (!stg.cargaPj) {
        stg.cargaPj = Promise.all(["bf", "dad", "gf"].map((id) => stgCargarPersonaje(id).then((p) => { stg.personajes[id] = p; })
            .catch((e) => { console.warn("Stage Editor: no se pudo cargar", id, e);
                if (typeof mostrarToastGCD === "function") mostrarToastGCD(`No se pudo cargar ${id}: ${e.message || e}`); })));
    }
    await stg.cargaPj;
}

// Posición V-Slice: Stage.hx (position - characterOrigin) + BaseCharacter.globalOffsets (offsets del JSON)
// characterOrigin = (width / 2, height) del primer frame del idle.
function stgPosPersonaje(p) {
    const sc = stg.stage.data.characters && stg.stage.data.characters[p.id];
    const pos = (sc && sc.position) || STG_MAINSTAGE.characters[p.id].position;
    const ox = pos[0] - p.w / 2, oy = pos[1] - p.h; // originalPosition (Stage.hx)
    const camOff = (sc && sc.cameraOffsets) || [0, 0], jsonCam = p.datos.cameraOffsets || [0, 0];
    return { x: ox, y: oy, z: (sc && sc.zIndex) || 0, ox, oy,
        // BaseCharacter.resetCameraFocusPoint + Stage.hx (cameraOffsets del stage)
        foco: [ox + p.w / 2 + jsonCam[0] + camOff[0], oy + p.h / 2 + jsonCam[1] + camOff[1]] };
}
function stgPjEnStage(p) { return !!(stg.stage && stg.stage.data.characters && stg.stage.data.characters[p.id]); }
function stgAnimActual(p, t) {
    const beat = 60 / STG_BPM;
    const nb = Math.floor(t / beat);
    if (p.danza) { // GF: danceLeft / danceRight alternando cada beat
        const a = nb % 2 === 0 ? p.anims.danceLeft : p.anims.danceRight;
        return { a, f: Math.min(a.frames.length - 1, Math.floor((t - nb * beat) * a.fps)) };
    }
    const a = p.anims.idle; // BF / Dad: idle cada 2 beats
    const inicio = Math.floor(nb / 2) * 2 * beat;
    return { a, f: Math.min(a.frames.length - 1, Math.floor((t - inicio) * a.fps)) };
}

// ---------------- Cámara / lienzo ----------------
function stgCanvas() { return document.getElementById("stg-canvas"); }
function stgEsMovil() {
    return !!(window.GCDAndroid || document.documentElement.classList.contains("gcd-apk")
        || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || "")
        || (navigator.maxTouchPoints > 1 && Math.min(screen.width, screen.height) < 900));
}
function stgAjustarCanvas() {
    const c = stgCanvas(); if (!c) return;
    const r = c.parentElement.getBoundingClientRect();
    const cap = stgEsMovil() ? 1.5 : 2;
    const dpr = Math.min(window.devicePixelRatio || 1, cap);
    const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
    if (c.width === w && c.height === h && stg.dpr === dpr) return;
    c.width = w; c.height = h;
    c.style.width = r.width + "px"; c.style.height = r.height + "px";
    stg.dpr = dpr;
    if (typeof stgMarcarSucio === "function") stgMarcarSucio();
}
function stgEncuadrar() {
    const c = stgCanvas(); if (!c) return;
    // Igual que StageEditorState: camFollow.screenCenter() -> (640, 360), zoom 1 sobre la vista 1280x720.
    // Encuadre inicial: todos los personajes a la vista (centro entre ellos, margen para BF/Dad/GF completos).
    const [cx, cy] = stgCentroCam();
    stg.cam.x = cx; stg.cam.y = cy;
    stg.cam.zoom = Math.max(0.2, Math.min(c.width / 1500, c.height / 900));
    if (typeof stgActualizarBarra === "function" && stg.stage) stgActualizarBarra();
}
function stgMundoAPantalla(x, y) {
    const c = stgCanvas();
    return [(x - stg.cam.x) * stg.cam.zoom + c.width / 2, (y - stg.cam.y) * stg.cam.zoom + c.height / 2];
}
function stgPantallaAMundo(px, py) {
    const c = stgCanvas();
    return [(px - c.width / 2) / stg.cam.zoom + stg.cam.x, (py - c.height / 2) / stg.cam.zoom + stg.cam.y];
}

// Render, entrada, menús y ventanas: ver js/StageEditorV5.js
