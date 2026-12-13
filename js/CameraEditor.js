// V0.8.3 R6 — Camera Editor (FNF V-Slice): proyectos, ventana de datos, editor tipo video con Focus Camera / Zoom Camera / Camera Bop.
const CE_EASES = [["CLASSIC", "Clásica (ignora duración)"], ["INSTANT", "Instantánea (ignora duración)"], ["linear", "Lineal"], ["sine", "Sine"], ["quad", "Quad"], ["cube", "Cube"], ["quart", "Quart"], ["quint", "Quint"], ["expo", "Expo"], ["smoothStep", "Smooth Step"], ["smootherStep", "Smoother Step"], ["elastic", "Elastic"], ["back", "Back"], ["bounce", "Bounce"], ["circ", "Circ"]];
const CE_TARGETS = [[0, "Jugador"], [1, "Oponente"], [2, "Girlfriend"], [-1, "Posición"]];
const CE_DIRS = [["In", "In"], ["Out", "Out"], ["InOut", "In/Out"]];
const CE_COL = { "0": "#36c5ff", "1": "#ff5d73", "2": "#ff8ad8", "-1": "#ffd34d" };
const CE_STAGE = { player: [989.5, 885], opponent: [335, 885], girlfriend: [751.5, 787] }; // mainStage
const CE_STAGE_CAM = { player: [-100, -100], opponent: [150, -100], girlfriend: [0, 0] };
const CE_ROLES = [["player", "Jugador"], ["girlfriend", "Girlfriend"], ["opponent", "Oponente"]];
const CE_DIR_ANIM = ["singLEFT", "singDOWN", "singUP", "singRIGHT"];
const CE_NOTE_COL = ["#c24b99", "#00ffff", "#12fa05", "#f9393f"];
const CE_FOLLOW_LERP = 0.04, CE_BOP_DEF = 1.015, CE_FPS = 60;
const ce = { abierto: false, tema: null, t: 0, play: false, eventos: [], sel: null, notas: [], bpm: 100, dur: 30000, vel: 1, verGuias: true, silVoces: false,
    tlZoom: 0.06, seguir: true, bufs: [], srcs: [], tlScroll: 0, pj: {}, ids: {}, nombre: "", proyId: null, archivos: null, sim: null, audio: null, voces: [], hxc: [], speed: 1, raf: 0, dirty: true, _ptrLast: 0 };
const ceEsc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function ceToast(t) { const d = document.createElement("div"); d.className = "ce-toast"; d.textContent = t; (document.getElementById("cam-editor") && ce.abierto ? document.getElementById("cam-editor") : document.body).appendChild(d); setTimeout(() => d.remove(), 2600); }
const ceStepMs = () => 60000 / ce.bpm / 4, ceBeatMs = () => 60000 / ce.bpm;
const ceUid = () => Math.random().toString(36).slice(2, 9);
const ceJSON = async (f) => JSON.parse((await f.text()).replace(/^\uFEFF/, ""));
const CE_SPR_EXT = /\.(png|xml|json|txt|astc|ktx2?|jpe?g|webp)$/i;
const CE_SPR_ACCEPT = ".png,.xml,.json,.txt,.astc,.ktx,.ktx2,.jpg,.jpeg,.webp,image/*,application/json";
function cePickFiles(accept, multi, dir, cb) {
    const i = document.createElement("input"); i.type = "file"; if (accept) i.accept = accept; i.multiple = !!multi; if (dir) i.webkitdirectory = true; i.style.display = "none";
    document.body.appendChild(i); i.onchange = () => { const fs = [...i.files]; i.remove(); if (fs.length) cb(fs); }; i.click();
}
function ceFiltroSprites(fs) {
    const out = [...(fs || [])].filter((f) => CE_SPR_EXT.test(f.name));
    return typeof gcdPreferirPNG === "function" ? gcdPreferirPNG(out) : out;
}
function ceRutaRol(k, f) { return k + "/" + String(f.webkitRelativePath || f._ruta || f.name).replace(/\\/g, "/").replace(/^\/+/, ""); }
function ceFilasDeFuentes(fuentes, d) {
    const pref = typeof aePrefijos === "function" ? aePrefijos(fuentes) : [];
    let filas = aeFilasIniciales(pref, d || null);
    if (!filas.some((f) => f.prefijo)) {
        filas = pref.map((p, i) => ({ nombre: /idle|dance/i.test(p.prefijo) ? "idle" : (p.prefijo || ("anim" + i)), prefijo: p.prefijo, fuente: p.fuente, fps: 24, loop: /idle|dance/i.test(p.prefijo), off: [0, 0], indices: "", tipo: p.tipo || "" }));
        if (filas.length && !filas.some((f) => f.nombre === "idle")) filas[0].nombre = "idle";
    } else if (!filas.some((f) => f.prefijo && (f.nombre === "idle" || f.nombre === "danceLeft" || f.nombre === "danceRight"))) {
        const used = new Set(filas.map((f) => f.prefijo));
        pref.forEach((p) => { if (!used.has(p.prefijo)) filas.push({ nombre: /idle|dance/i.test(p.prefijo) ? "idle" : p.prefijo, prefijo: p.prefijo, fuente: p.fuente, fps: 24, loop: /idle|dance/i.test(p.prefijo), off: [0, 0], indices: "", tipo: p.tipo || "" }); });
    }
    return filas;
}
async function ceArmarPjDeArchivos(k, files, jsonFile) {
    let d = null, jsonUsado = jsonFile || null;
    if (jsonUsado) { try { d = aeNormalizarJson(await ceJSON(jsonUsado)); } catch (e) { d = null; jsonUsado = jsonFile; } }
    if (!d) {
        for (const f of files) {
            if (!/\.json$/i.test(f.name) || /animation\.json$/i.test(f.name) || /spritemap/i.test(f.name)) continue;
            try { d = aeNormalizarJson(await ceJSON(f)); jsonUsado = f; break; } catch (e) {}
        }
    }
    const fmtPrev = aeImp.formato; aeImp.formato = "auto";
    let r; try { r = await aeClasificar(files); } finally { aeImp.formato = fmtPrev; }
    if (!r.fuentes.length) {
        const msg = (r.log || []).filter((x) => x[0] === "mal").map((x) => x[1]).join(" · ");
        throw new Error(msg || "No se reconocieron sprites (Sparrow, MultiSparrow, Animate Atlas o ASTC).");
    }
    if (!d && r.charJson) { try { d = aeNormalizarJson(r.charJson); } catch (e) { d = r.charJson; } }
    const filas = ceFilasDeFuentes(r.fuentes, d);
    const nombre = (d && d.name) || (ce.ids && ce.ids[k]) || k;
    const pj = aeConstruir(r.fuentes, filas, nombre, (d && d.scale) || 1);
    if (d) { d = JSON.parse(JSON.stringify(d)); if (k === "player") d.flipX = !d.flipX; }
    else d = { name: nombre, scale: 1, flipX: false, animations: [], cameraOffsets: [0, 0], renderType: pj.renderType };
    return { d, pj, jsonFile: jsonUsado, fmt: pj.renderType };
}
async function ceAplicarSpritesRol(k, fs) {
    fs = ceFiltroSprites(fs);
    if (!fs.length) throw new Error("No se encontraron sprites en lo que elegiste.");
    const prevJson = ce.archivos && ce.archivos.chars && ce.archivos.chars[k] && ce.archivos.chars[k].json;
    const arm = await ceArmarPjDeArchivos(k, fs, prevJson || null);
    ce.pj[k] = { d: arm.d, pj: arm.pj };
    if (!ce.ids[k]) ce.ids[k] = arm.d.name || k;
    if (!ce.archivos) ce.archivos = { chars: {}, mod: [] };
    if (!ce.archivos.chars) ce.archivos.chars = {};
    if (!Array.isArray(ce.archivos.mod)) ce.archivos.mod = [];
    const pref = k + "/";
    ce.archivos.mod = ce.archivos.mod.filter((m) => !String(m.ruta || "").startsWith(pref));
    const sprites = fs.map((f) => { const r = ceRutaRol(k, f); ce.archivos.mod.push({ ruta: r, file: f }); return r; });
    ce.archivos.chars[k] = { json: arm.jsonFile || prevJson || null, sprites };
    ceMarcarSucio(); cePedirFrame();
    if (document.getElementById("ce-win-pj")) ceVentanaPintar("pj");
    return arm;
}
function ceQuitarSpritesRol(k) {
    if (ce.pj[k]) ce.pj[k] = { d: (ce.pj[k].d || {}), pj: null };
    if (ce.archivos && ce.archivos.chars) delete ce.archivos.chars[k];
    if (ce.archivos && Array.isArray(ce.archivos.mod)) ce.archivos.mod = ce.archivos.mod.filter((m) => !String(m.ruta || "").startsWith(k + "/"));
    ceMarcarSucio(); cePedirFrame();
    if (document.getElementById("ce-win-pj")) ceVentanaPintar("pj");
}

// ---------- Easing (FlxEase) ----------
const CE_BASE = { linear: (t) => t, sine: (t) => 1 - Math.cos(t * Math.PI / 2), quad: (t) => t * t, cube: (t) => t ** 3, quart: (t) => t ** 4, quint: (t) => t ** 5,
    expo: (t) => t === 0 ? 0 : Math.pow(2, 10 * t - 10), circ: (t) => 1 - Math.sqrt(1 - t * t), back: (t) => 2.70158 * t ** 3 - 1.70158 * t * t,
    elastic: (t) => t === 0 || t === 1 ? t : -Math.pow(2, 10 * t - 10) * Math.sin((t * 10 - 10.75) * (2 * Math.PI) / 3),
    bounce: (t) => 1 - ceBounceOut(1 - t) };
function ceBounceOut(t) { const n = 7.5625, d = 2.75; if (t < 1 / d) return n * t * t; if (t < 2 / d) return n * (t -= 1.5 / d) * t + .75; if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + .9375; return n * (t -= 2.625 / d) * t + .984375; }
function ceEase(ease, dir) {
    if (ease === "smoothStep" || ease === "smootherStep") { const io = ease === "smoothStep" ? (t) => t * t * (3 - 2 * t) : (t) => t ** 3 * (t * (t * 6 - 15) + 10);
        return dir === "In" ? (t) => 2 * io(t / 2) : dir === "Out" ? (t) => 2 * io(t / 2 + .5) - 1 : io; }
    const f = CE_BASE[ease] || CE_BASE.linear; if (ease === "linear") return f;
    if (dir === "Out") return (t) => 1 - f(1 - t);
    if (dir === "InOut") return (t) => t < .5 ? f(2 * t) / 2 : 1 - f(2 - 2 * t) / 2;
    return f;
}

// ---------- Proyectos (IndexedDB) ----------
function ceDB() { return new Promise((ok, bad) => { const r = indexedDB.open("gcd-camera", 1); r.onupgradeneeded = () => r.result.createObjectStore("proy", { keyPath: "id" }); r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error); }); }
async function ceDBop(modo, fn) { const db = await ceDB(); return new Promise((ok, bad) => { const tx = db.transaction("proy", modo), st = tx.objectStore("proy"); const r = fn(st); tx.oncomplete = () => ok(r && r.result); tx.onerror = () => bad(tx.error); }); }
async function ceRenderProyectos() {
    const g = document.getElementById("lista-cam-grid"); if (!g) return;
    let lista = []; try { lista = (await ceDBop("readonly", (s) => s.getAll())) || []; } catch (e) { lista = []; }
    g.querySelectorAll(".ce-proj").forEach((n) => n.remove());
    lista.sort((a, b) => b.fecha - a.fecha).forEach((p) => {
        const d = document.createElement("div"); d.className = "folder-card ce-proj"; d.tabIndex = 0; d.setAttribute("role", "button");
        const nCam = (p.eventos || []).filter((e) => e.e === "FocusCamera").length;
        d.innerHTML = `<button class="ce-del" title="Borrar archivado"><i class="fa-solid fa-trash"></i></button><i class="folder-icon fa-solid fa-video"></i><h3>${ceEsc(p.nombre)}</h3><small>${nCam} cámaras · ${new Date(p.fecha).toLocaleString()}</small>`;
        d.onclick = (e) => { if (e.target.closest(".ce-del")) return; ceAbrirArchivado(p.id); };
        d.querySelector(".ce-del").onclick = async () => { const ok = typeof gcdConfirmar === "function" ? await gcdConfirmar(`¿Borrar el proyecto archivado "${p.nombre}"?`) : confirm(`¿Borrar el proyecto archivado "${p.nombre}"?`); if (!ok) return; await ceDBop("readwrite", (s) => s.delete(p.id)); ceRenderProyectos(); };
        g.appendChild(d);
    });
}
async function ceArchivar() {
    if (!ce.archivos) return ceToast("No hay proyecto abierto.");
    const id = ce.proyId || "cam-" + Date.now(); ce.proyId = id;
    const rec = { id, nombre: ce.nombre || "Cámara", fecha: Date.now(), archivos: ce.archivos, dif: ce.dif, eventos: ce.eventos.map(({ _id, ...e }) => JSON.parse(JSON.stringify(e))) };
    try { await ceDBop("readwrite", (s) => s.put(rec)); ceToast("Proyecto archivado ✔"); ceRenderProyectos(); }
    catch (e) { ceToast("No se pudo archivar: " + (e.message || e)); }
}
async function ceAbrirArchivado(id) {
    const p = await ceDBop("readonly", (s) => s.get(id)); if (!p) return ceToast("No se encontró el proyecto.");
    try { await ceCargar(p.archivos, { eventos: p.eventos, id: p.id, dif: p.dif, nombre: p.nombre }); } catch (e) { ceToast("Error al abrir: " + (e.message || e)); }
}

// ---------- Ventana de datos (al crear) ----------
const ceSet = { inst: null, voces: [], metadata: null, chart: null, meta: null, chartD: null, hxc: [], chars: {}, mod: [], camImp: null, dif: null, scan: null, stage: null };
function ceNuevo(camImp) {
    Object.assign(ceSet, { inst: null, voces: [], metadata: null, chart: null, meta: null, chartD: null, hxc: [], chars: {}, mod: [], camImp: camImp || null, dif: null, scan: null, stage: null, stageFile: null, stageData: null, stageFiles: [] });
    if (camImp && camImp.d) { ceSet.chart = camImp.file; ceSet.chartD = camImp.d; }
    let bg = document.getElementById("ce-setup"); if (bg) bg.remove();
    bg = document.createElement("div"); bg.id = "ce-setup"; bg.className = "ce-modal-bg";
    if (document.documentElement.getAttribute("data-theme") !== "light") bg.classList.add("ce-oscuro");
    bg.innerHTML = `<div class="ce-modal" role="dialog" aria-label="Nuevo proyecto de cámara">
      <div class="ce-modal-h"><h2><i class="fa-solid fa-video"></i> ${camImp ? "Importar cámara" : "Nueva Cámara"}</h2><p>${camImp ? `Se encontraron <b>${camImp.n}</b> Focus Camera en <b>${ceEsc(camImp.file.name)}</b>. Ahora importa el resto de datos y el metadata por separado.` : "Antes de abrir el editor importa los datos de la canción. Los eventos son opcionales."}</p></div>
      <div class="ce-modal-b">
        <section class="ce-sec" id="ce-s-song"><h3><span class="ce-n">1</span> Importar song</h3>
          <div class="ce-btns"><button class="ce-btn" data-a="song"><i class="fa-solid fa-music"></i> Elegir .ogg</button><button class="ce-btn" data-a="songdir"><i class="fa-solid fa-folder-open"></i> Carpeta</button></div>
          <ul class="ce-list" id="ce-l-song"></ul><p class="ce-small">Inst.ogg + Voices-Player y Voices-Opponent (o Voices.ogg).</p></section>
        <section class="ce-sec" id="ce-s-chart"><h3><span class="ce-n">2</span> Importar chart</h3>
          <div class="ce-btns"><button class="ce-btn" data-a="meta"><i class="fa-solid fa-file-lines"></i> Metadata</button><button class="ce-btn" data-a="chart"><i class="fa-solid fa-file-code"></i> Chart</button></div>
          <ul class="ce-list" id="ce-l-chart"></ul></section>
        <section class="ce-sec" id="ce-s-ev"><h3><span class="ce-n">3</span> Importar events <span class="ce-opt">OPCIONAL</span></h3>
          <div class="ce-btns"><button class="ce-btn" data-a="hxc"><i class="fa-solid fa-plus"></i> Agregar .hxc</button><button class="ce-btn" data-a="hxcdir"><i class="fa-solid fa-folder-plus"></i> Carpeta de events</button></div>
          <ul class="ce-list ce-ev-list" id="ce-l-ev"></ul><p class="ce-small">Puedes agregar varios y quitar los que no uses.</p></section>
        <section class="ce-sec ce-full dis" id="ce-s-pj"><h3><span class="ce-n">4</span> Personajes <span class="ce-opt">OPCIONAL</span></h3>
          <div class="ce-btns"><button class="ce-btn" data-a="pjall"><i class="fa-solid fa-file-import"></i> Elegir .json</button></div>
          <ul class="ce-list" id="ce-l-pj"></ul>
          <p class="ce-small">Selecciona los sprites de cada personaje (Jugador/BF, Oponente/Dad y Girlfriend): Sparrow (png+xml), MultiSparrow, Animate Atlas (Animation.json + spritemap) o ASTC. El .json del personaje es opcional. Puedes quitarlos o reemplazarlos.</p></section>
        <section class="ce-sec ce-full" id="ce-s-stage"><h3><span class="ce-n">5</span> Importar stage <span class="ce-opt">OPCIONAL</span></h3>
          <div class="ce-btns"><button class="ce-btn" data-a="stagejson"><i class="fa-solid fa-file-code"></i> Elegir .json</button><button class="ce-btn" data-a="stageimgs"><i class="fa-solid fa-images"></i> Imágenes</button><button class="ce-btn" data-a="stagedir"><i class="fa-solid fa-folder-open"></i> Carpeta del stage</button></div>
          <ul class="ce-list" id="ce-l-stage"></ul>
          <p class="ce-small">Importa el .json e imágenes (o carpeta) del stage directamente.</p></section>
      </div>
      <div class="ce-modal-f"><span class="ce-warn" id="ce-warn"></span><button class="ce-btn" data-a="cancel">Cancelar</button><button class="ce-btn pri" data-a="ok" disabled><i class="fa-solid fa-film"></i> Abrir Camera Editor</button></div></div>`;
    document.body.appendChild(bg);
    const pick = cePickFiles;
    bg.addEventListener("click", (e) => { const b = e.target.closest("[data-a]"); if (!b) return; const a = b.dataset.a;
        if (a === "song") pick(".ogg,.mp3,.wav,audio/*", true, false, ceSetSong);
        else if (a === "songdir") pick("", true, true, ceSetSong);
        else if (a === "meta") pick(".json", false, false, (f) => ceSetJson(f[0], "meta"));
        else if (a === "chart") pick(".json", false, false, (f) => ceSetJson(f[0], "chart"));
        else if (a === "hxc") pick(".hxc,.hx", true, false, ceSetHxc);
        else if (a === "hxcdir") pick("", true, true, ceSetHxc);
        else if (a === "pjall") pick(".json", true, false, (f) => ceSetPjs(f));
        else if (a === "stagejson") pick(".json", false, false, (f) => ceSetStageJson(f[0]));
        else if (a === "stageimgs") pick(CE_SPR_ACCEPT, true, false, ceSetStageFiles);
        else if (a === "stagedir") pick("", true, true, ceSetStageFiles);
        else if (a === "cancel") bg.remove();
        else if (a === "ok") ceSetAbrir();
        else if (a.startsWith("pj:")) pick(".json", false, false, (f) => ceSetPjs(f, a.slice(3)));
        else if (a.startsWith("pjspr:")) pick(CE_SPR_ACCEPT, true, false, (f) => ceSetSprites(f, a.slice(6)));
        else if (a.startsWith("pjrm:")) { const k = a.slice(5); delete ceSet.chars[k]; ceSetPintar(); }
        else if (a.startsWith("rmev:")) { const li = b.closest("li"); li.classList.add("fuera"); setTimeout(() => { ceSet.hxc.splice(+a.slice(5), 1); ceSetPintar(); }, 240); }
    });
    ceSetPintar();
}
function ceSetSong(fs) {
    fs = fs.filter((f) => /\.(ogg|mp3|wav)$/i.test(f.name)); if (!fs.length) return ceToast("No hay audios en lo que elegiste.");
    fs.forEach((f) => { const n = f.name.toLowerCase(); if (/^inst/.test(n)) ceSet.inst = f; else if (/^voices/.test(n)) { ceSet.voces = ceSet.voces.filter((v) => v.name !== f.name); ceSet.voces.push(f); } });
    if (!ceSet.inst) ceToast("Falta Inst.ogg"); ceSetPintar();
}
async function ceSetJson(f, tipo) {
    let d; try { d = await ceJSON(f); } catch (e) { return ceToast("JSON inválido: " + f.name); }
    const esMeta = !!(d.playData || d.timeChanges), esChart = !!(d.notes && typeof d.notes === "object");
    if (tipo === "meta" && !esMeta) { if (esChart) { ceToast("Ese es el chart, lo coloco en Chart."); tipo = "chart"; } else return ceToast("Ese .json no es un metadata de V-Slice."); }
    else if (tipo === "chart" && !esChart) { if (esMeta) { ceToast("Ese es el metadata, lo coloco en Metadata."); tipo = "meta"; } else return ceToast("Ese .json no es un chart de V-Slice."); }
    if (tipo === "meta") { ceSet.metadata = f; ceSet.meta = d; if (!d.playData) d.playData = { characters: {} }; if (!d.playData.characters) d.playData.characters = {}; } else { ceSet.chart = f; ceSet.chartD = d; }
    ceSetPintar();
}
async function ceSetHxc(fs) {
    fs = fs.filter((f) => /\.hxc?$/i.test(f.name)); if (!fs.length) return ceToast("No se encontraron archivos .hxc.");
    for (const f of fs) { const t = await f.text(); const id = (t.match(/super\(\s*['"]([^'"]+)['"]/) || [])[1] || f.name.replace(/\.hxc?$/i, ""), tit = (t.match(/getTitle\(\)[^{]*\{\s*return\s*['"]([^'"]+)['"]/) || [])[1] || id;
        if (ceSet.hxc.some((h) => h.id === id)) continue; ceSet.hxc.push({ id, titulo: tit, file: f }); }
    ceSetPintar();
}
async function ceSetPjs(fs, rol) {
    const ids = ceSet.meta ? ceSet.meta.playData.characters : {}, keys = CE_ROLES.map((x) => x[0]);
    for (const f of fs) { let d; try { d = aeNormalizarJson(await ceJSON(f)); } catch (e) { ceToast(f.name + ": " + (e.message || e)); continue; }
        const base = f.name.replace(/\.json$/i, "").toLowerCase();
        const r = rol || keys.find((k) => String(ids[k] || "").toLowerCase() === base) || (fs.length === 1 ? keys.find((k) => ids[k] && !ceSet.chars[k]) : null);
        if (!r) { ceToast(f.name + " no coincide con ningún personaje del metadata."); continue; }
        keys.forEach((k) => { if (k !== r && ids[k] && ids[k] === ids[r]) ceSet.chars[k] = { file: f, d }; });
        ceSet.chars[r] = { file: f, d }; }
    ceSetPintar(); if (Object.keys(ceSet.chars).length) ceToast("Ahora selecciona los sprites de cada personaje.");
}
function ceRuta(f) { return (f.webkitRelativePath || f._ruta || f.name).replace(/\\/g, "/").toLowerCase(); }
function ceSpritesDe(d, mod) {
    const paths = new Set([d.assetPath, ...(d.animations || []).map((a) => a.assetPath)].filter(Boolean).map((p) => String(p).replace(/^[a-z0-9_-]+:/i, "").toLowerCase()));
    const out = new Set();
    paths.forEach((p) => { const base = p.split("/").pop(); let n0 = out.size;
        mod.forEach((f) => { const r = ceRuta(f), sin = r.replace(/\.[^./]+$/, "");
            if (sin.endsWith("/" + p) || sin === p || r.includes("/" + p + "/")) out.add(f); });
        if (out.size === n0) mod.forEach((f) => { const n = f.name.toLowerCase().replace(/\.[^.]+$/, ""); if (n === base) out.add(f); }); });
    const fs = [...out].filter((f) => /\.(png|astc|ktx2?|xml|json|jpe?g|webp)$/i.test(f.name));
    return typeof gcdPreferirPNG === "function" ? gcdPreferirPNG(fs) : fs;
}
function ceFormatoDe(files) {
    const xml = files.filter((f) => /\.xml$/i.test(f.name)).length;
    const astc = files.some((f) => /\.(astc|ktx2?)$/i.test(f.name));
    if (files.some((f) => /animation\.json$/i.test(f.name)) || files.some((f) => /spritemap/i.test(f.name) && /\.json$/i.test(f.name))) return astc ? "Animate Atlas · ASTC" : "Animate Atlas";
    if (xml > 1) return astc ? "MultiSparrow · ASTC" : "MultiSparrow";
    if (xml) return astc ? "Sparrow · ASTC" : "Sparrow";
    return astc ? "ASTC" : "";
}
async function ceSetSprites(fs, rol) {
    if (!rol) return;
    fs = ceFiltroSprites(fs);
    if (!fs.length) return ceToast("No se encontraron sprites en lo que elegiste.");
    const c = ceSet.chars[rol] || (ceSet.chars[rol] = {});
    for (const f of fs) {
        if (!/\.json$/i.test(f.name) || /animation\.json$/i.test(f.name) || /spritemap/i.test(f.name)) continue;
        try { c.d = aeNormalizarJson(await ceJSON(f)); c.file = f; break; } catch (e) {}
    }
    c.sprites = fs; c.fmt = ceFormatoDe(fs);
    const nom = (CE_ROLES.find((x) => x[0] === rol) || [rol, rol])[1];
    ceSetPintar();
    ceToast(c.fmt ? `Sprites de ${nom}: ${c.fmt} · ${fs.length} archivos.` : `Sprites de ${nom}: ${fs.length} archivos.`);
}
function ceEmparejarStage(d, fj, pool) {
    const imgs = {}, faltan = [], spr = {}, sprInfo = [];
    (d.props || []).forEach((pr) => {
        const ap = String(pr.assetPath || ""); if (!ap || ap.startsWith("#")) return;
        const lim = ap.replace(/^[a-z0-9_-]+:/i, "").toLowerCase(), base = lim.split("/").pop();
        const f = ["png|jpe?g|webp", "astc|ktx2?"].reduce((hall, ext) => hall ||
            pool.find((x) => new RegExp("\\.(" + ext + ")$", "i").test(x.name) && ceRuta(x).replace(/\.[^./]+$/, "").endsWith("images/" + lim)) ||
            pool.find((x) => new RegExp("\\.(" + ext + ")$", "i").test(x.name) && ceRuta(x).replace(/\.[^./]+$/, "").endsWith(lim)) ||
            pool.find((x) => new RegExp("\\.(" + ext + ")$", "i").test(x.name) && ceBase(x) === base), null);
        const carp = pool.filter((x) => /\.(png|astc|ktx2?|xml|json|jpe?g|webp)$/i.test(x.name) && (ceRuta(x).includes("images/" + lim + "/") || ceRuta(x).includes("/" + lim + "/") || ceRuta(x).startsWith(lim + "/")));
        const xmlHer = f && pool.find((x) => /\.xml$/i.test(x.name) && ceRuta(x).replace(/\.[^./]+$/, "") === ceRuta(f).replace(/\.[^./]+$/, ""));
        const fmtC = ceFormatoDe(carp) || (carp.some((x) => /spritemap/i.test(x.name)) ? "Spritemap" : "");
        if (fmtC && carp.some((x) => /\.(png|astc|ktx2?|jpe?g|webp)$/i.test(x.name))) { spr[ap] = carp; sprInfo.push(`${ap.split("/").pop()} (carpeta · ${fmtC} · ${(pr.animations || []).length} anim)`); }
        else if (f && xmlHer && (pr.animations || []).length) { spr[ap] = [f, xmlHer]; sprInfo.push(`${ap.split("/").pop()} (Sparrow · ${pr.animations.length} anim)`); }
        else if (f) imgs[ap] = f; else faltan.push(ap);
    });
    return { file: fj, d, imgs, spr, faltan, sprInfo };
}
function ceResolverStage() {
    if (!ceSet.stageData || !ceSet.stageFile) { ceSet.stage = null; return null; }
    const pool = (ceSet.stageFiles || []).concat(ceSet.mod || []);
    ceSet.stage = ceEmparejarStage(ceSet.stageData, ceSet.stageFile, pool);
    return ceSet.stage;
}
async function ceSetStageJson(f) {
    if (!f) return;
    let d; try { d = await ceJSON(f); } catch (e) { return ceToast("JSON inválido: " + f.name); }
    if (!d || (!Array.isArray(d.props) && !d.characters)) return ceToast("Ese .json no parece un stage de V-Slice.");
    ceSet.stageFile = f; ceSet.stageData = d;
    ceResolverStage(); ceSetPintar();
}
async function ceSetStageFiles(fs) {
    const valid = fs.filter((f) => /\.(png|astc|ktx2?|xml|txt|json|jpe?g|webp)$/i.test(f.name));
    if (!valid.length) return ceToast("No hay imágenes ni .json de stage en lo que elegiste.");
    const map = new Map((ceSet.stageFiles || []).map((f) => [ceRuta(f), f]));
    valid.forEach((f) => map.set(ceRuta(f), f));
    ceSet.stageFiles = [...map.values()];
    if (!ceSet.stageFile) {
        const stId = (ceSet.meta && ceSet.meta.playData && ceSet.meta.playData.stage || "").toLowerCase();
        const jsons = valid.filter((f) => /\.json$/i.test(f.name) && !/(spritemap|animation)\.json$/i.test(f.name) && !/\batlas/i.test(f.name));
        jsons.sort((a, b) => (ceBase(b) === stId ? 1 : 0) - (ceBase(a) === stId ? 1 : 0));
        for (const jf of jsons) {
            try { const d = await ceJSON(jf); if (d && (Array.isArray(d.props) || d.characters)) { ceSet.stageFile = jf; ceSet.stageData = d; break; } } catch (e) {}
        }
    }
    ceResolverStage(); ceSetPintar();
}
async function ceSetMod(fs) { ceSet.mod = fs; ceToast(`Carpeta del mod: ${fs.length} archivos. Revisando…`); ceSetPintar(); }
const ceBase = (f) => f.name.replace(/\.[^.]+$/, "").toLowerCase();
async function ceEscanearMod() {
    const mod = ceSet.mod, m = ceSet.meta, sc = { song: [], pj: [], stage: [] }; ceSet.scan = sc; if (!mod.length) return;
    const ids = m ? m.playData.characters : {};
    // --- song ---
    const songId = ((ceSet.metadata || ceSet.chart || { name: "" }).name.replace(/-(metadata|chart)(-[a-z0-9]+)?\.json$/i, "") || "").toLowerCase();
    const audios = mod.filter((f) => /\.(ogg|mp3|wav)$/i.test(f.name) && /(^|\/)songs\//.test(ceRuta(f)));
    const deSong = audios.filter((f) => songId && ceRuta(f).includes("/songs/" + songId + "/") || ceRuta(f).startsWith("songs/" + songId + "/"));
    const enMod = deSong.length ? deSong : audios.filter((f) => songId && ceRuta(f).includes(songId));
    const pv = (ids.playerVocals && ids.playerVocals[0]) || ids.player, ov = (ids.opponentVocals && ids.opponentVocals[0]) || ids.opponent;
    const esperados = [["Inst", (f) => /^inst/i.test(f.name), "inst"]];
    if (enMod.some((f) => /^voices\.(ogg|mp3|wav)$/i.test(f.name)) || ceSet.voces.some((f) => /^voices\.(ogg|mp3|wav)$/i.test(f.name))) esperados.push(["Voices", (f) => /^voices\.(ogg|mp3|wav)$/i.test(f.name), "v"]);
    else { if (pv) esperados.push(["Voices-" + pv, (f) => ceBase(f) === ("voices-" + pv).toLowerCase(), "v"]); if (ov) esperados.push(["Voices-" + ov, (f) => ceBase(f) === ("voices-" + ov).toLowerCase(), "v"]); }
    for (const [nom, test, tipo] of esperados) {
        const fm = enMod.find(test), fu = tipo === "inst" ? ceSet.inst : ceSet.voces.find(test);
        if (fm && !fu) { if (tipo === "inst") ceSet.inst = fm; else ceSet.voces.push(fm); sc.song.push([true, nom, "tomado del mod: " + ceRuta(fm)]); }
        else if (fm && fu) sc.song.push([fm.size === fu.size, nom, fm.size === fu.size ? "coincide con el mod ✔" : "¡distinto al del mod! (" + ceRuta(fm) + ")"]);
        else if (fu) sc.song.push([false, nom, `no está en el mod: añádelo a songs/${songId || "<song>"}/`]);
        else sc.song.push([false, nom, `falta: añádelo al mod en songs/${songId || "<song>"}/`]); }
    // --- personajes ---
    const jsons = mod.filter((f) => /\.json$/i.test(f.name) && /(^|\/)characters\//.test(ceRuta(f)) && !/(^|\/)images\//.test(ceRuta(f)));
    for (const [k, n] of CE_ROLES) { const id = ids[k]; if (!id) continue;
        let c = ceSet.chars[k]; const fj = jsons.find((f) => ceBase(f) === String(id).toLowerCase());
        if (!c && fj) { try { c = ceSet.chars[k] = { file: fj, d: aeNormalizarJson(await ceJSON(fj)), delMod: true }; } catch (e) {} }
        if (!c) { sc.pj.push([false, `${n}: ${id}`, `falta data/characters/${id}.json en el mod`]); continue; }
        const fs = ceSpritesDe(c.d, mod); c.sprites = fs; const fm = ceFormatoDe(fs);
        sc.pj.push([!!fm, `${n}: ${id}`, (c.delMod ? "json del mod · " : "") + (fm ? `${fm} · ${fs.length} archivos ✔` + (c.d.flipX ? " · flipX" : "") : `faltan los sprites de "${c.d.assetPath || "?"}" en images/`)]); }
    // --- stage ---
    const stId = m && m.playData.stage;
    if (ceSet.stageFile && ceSet.stageData) {
        const rSt = ceResolverStage();
        sc.stage.push([true, "Stage: " + (rSt.d.name || ceSet.stageFile.name), `${ceSet.stageFile.name} ✔ (elegido directo) · zoom ${rSt.d.cameraZoom ?? 1}`]);
        sc.stage.push([!rSt.faltan.length, "Imágenes del stage", `${Object.keys(rSt.imgs).length} encontradas` + (rSt.faltan.length ? ` · faltan: ${rSt.faltan.join(", ")}` : " ✔")]);
        if (rSt.sprInfo.length) sc.stage.push([true, "Props animados del stage", `${rSt.sprInfo.length} ✔ · ` + rSt.sprInfo.join(", ")]);
    } else {
        ceSet.stage = null;
        if (!stId) sc.stage.push([null, "Stage", "el metadata no indica stage (puedes elegir el .json arriba)"]);
        else { const fj = mod.find((f) => /\.json$/i.test(f.name) && /(^|\/)stages\//.test(ceRuta(f)) && !/(^|\/)images\//.test(ceRuta(f)) && ceBase(f) === stId.toLowerCase());
            if (!fj) sc.stage.push([false, "Stage: " + stId, `falta data/stages/${stId}.json en el mod (o elígelo directo arriba)`]);
            else { let d; try { d = await ceJSON(fj); } catch (e) { d = null; }
                if (!d) sc.stage.push([false, "Stage: " + stId, "json inválido"]);
                else { const rSt = ceEmparejarStage(d, fj, (ceSet.stageFiles || []).concat(mod)); ceSet.stage = rSt;
                    sc.stage.push([true, "Stage: " + (d.name || stId), `${stId}.json ✔ · zoom ${d.cameraZoom ?? 1} · posiciones de personajes del stage`]);
                    sc.stage.push([!rSt.faltan.length, "Imágenes del stage", `${Object.keys(rSt.imgs).length} encontradas` + (rSt.faltan.length ? ` · faltan en images/ (imagen o carpeta con spritemaps): ${rSt.faltan.join(", ")}` : " ✔")]);
                    if (rSt.sprInfo.length) sc.stage.push([true, "Props animados del stage", `${rSt.sprInfo.length} ✔ · ` + rSt.sprInfo.join(", ")]); } } }
    }
    // scripts del stage / la song dentro del mod (.hxc / .hx)
    const scrs = mod.filter((f) => /\.hxc?$/i.test(f.name) && f.size < 400000), hall = [];
    for (const f of scrs) { let t = ""; try { t = await f.text(); } catch (e) { continue; } const sup = ((t.match(/super\(\s*['"]([^'"]+)['"]/) || [])[1] || "").toLowerCase();
        const tipo = /extends\s+(?:[\w.]*\.)?Stage\b/.test(t) ? "stage" : /extends\s+(?:[\w.]*\.)?Song\b/.test(t) ? "song" : /extends\s+(?:[\w.]*\.)?Module\b/.test(t) ? "module" : "";
        if (!tipo || (tipo === "stage" && sup !== String(stId || "").toLowerCase()) || (tipo === "song" && sup !== songId)) continue;
        hall.push(`${f.name} (${tipo})`);
        if (!ceSet.hxc.some((h) => h.file === f || h.file.name === f.name)) ceSet.hxc.push({ id: sup || f.name, titulo: `${f.name} · script de ${tipo}`, file: f, delMod: true }); }
    sc.stage.push([hall.length ? true : null, "Scripts (.hxc/.hx)", hall.length ? `${hall.length} para la vista previa ✔ · ${hall.join(", ")}` : "no se encontraron scripts de este stage/song en el mod (los props usan solo su stage.json)"]);
}
function ceSetPintar() {
    const bg = document.getElementById("ce-setup"); if (!bg) return;
    const li = (ok, txt, r) => `<li class="${ok === true ? "si" : ok === false ? "no" : "na"}"><i class="st fa-solid ${ok === true ? "fa-circle-check" : ok === false ? "fa-circle-xmark" : "fa-circle-minus"}"></i> ${txt}${r ? `<span class="ce-r">${r}</span>` : ""}</li>`;
    const m = ceSet.meta, c = ceSet.chartD, ids = m ? m.playData.characters : {};
    const vp = ceSet.voces.find((v) => /player/i.test(v.name) || (ids.player && v.name.toLowerCase().includes("-" + String(ids.player).toLowerCase())));
    const vo = ceSet.voces.find((v) => v !== vp && (/opponent/i.test(v.name) || (ids.opponent && v.name.toLowerCase().includes("-" + String(ids.opponent).toLowerCase()))));
    const vu = ceSet.voces.find((v) => /^voices\.(ogg|mp3|wav)$/i.test(v.name));
    bg.querySelector("#ce-l-song").innerHTML = li(!!ceSet.inst, "Inst", ceSet.inst ? ceEsc(ceSet.inst.name) : "falta") +
        (vu && !vp && !vo ? li(true, "Voices (única)", ceEsc(vu.name)) : li(vp ? true : null, "Voices-Player", vp ? ceEsc(vp.name) : "opcional") + li(vo ? true : null, "Voices-Opponent", vo ? ceEsc(vo.name) : "opcional"));
    bg.querySelector("#ce-s-song").classList.toggle("ok", !!ceSet.inst);
    let h = li(!!m, "Metadata", m ? `${ceEsc(m.songName || ceSet.metadata.name)} · ${(m.timeChanges && m.timeChanges[0] && m.timeChanges[0].bpm) || "?"} BPM` : "falta");
    h += li(!!c, "Chart", c ? `${ceEsc(ceSet.chart.name)} · ${(c.events || []).length} eventos` : "falta");
    if (c) { const difs = Object.keys(c.notes || {}); if (!difs.includes(ceSet.dif)) ceSet.dif = difs.includes("normal") ? "normal" : difs[0];
        h += `<li class="na"><i class="st fa-solid fa-sliders"></i> Dificultad <span class="ce-r"><select class="ce-sel" id="ce-dif">${difs.map((d) => `<option ${d === ceSet.dif ? "selected" : ""}>${ceEsc(d)}</option>`).join("")}</select></span></li>`; }
    bg.querySelector("#ce-l-chart").innerHTML = h; bg.querySelector("#ce-s-chart").classList.toggle("ok", !!(m && c));
    const sd = bg.querySelector("#ce-dif"); if (sd) sd.onchange = () => ceSet.dif = sd.value;
    const usados = new Set(((c && c.events) || []).map((e) => e.e));
    bg.querySelector("#ce-l-ev").innerHTML = ceSet.hxc.length ? ceSet.hxc.map((e, i) => `<li><i class="fa-solid fa-bolt" style="color:var(--ce-accent)"></i> <b>${ceEsc(e.id)}</b> <span style="color:var(--ce-sub)">${ceEsc(e.titulo)}</span><span class="ce-r">${usados.has(e.id) ? "en el chart" : "sin usar"}</span><button data-a="rmev:${i}" title="Quitar evento"><i class="fa-solid fa-xmark"></i></button></li>`).join("") : `<li class="na"><i class="st fa-solid fa-circle-minus"></i> Sin eventos extra</li>`;
    bg.querySelector("#ce-s-ev").classList.toggle("ok", ceSet.hxc.length > 0);
    const sp = bg.querySelector("#ce-s-pj"); sp.classList.toggle("dis", !m);
    if (!m) bg.querySelector("#ce-l-pj").innerHTML = li(null, "Primero importa el metadata.");
    else {
        bg.querySelector("#ce-l-pj").innerHTML = CE_ROLES.map(([k, n]) => {
            const cj = ceSet.chars[k], sprs = (cj && cj.sprites) || [], fm = cj && (cj.fmt || (sprs.length ? ceFormatoDe(sprs) : ""));
            const ok = !!(sprs.length);
            const alias = { player: "BF", opponent: "Dad", girlfriend: "GF" }[k];
            const idn = ids[k] || alias || n;
            const jsonNom = cj && cj.file ? ceEsc(cj.file.name) : "";
            const det = ok ? `${sprs.length} archivo${sprs.length === 1 ? "" : "s"}` + (fm ? ` · ${ceEsc(fm)}` : "") + (jsonNom ? ` · ${jsonNom}` : "") : "sin sprites";
            return `<li class="ce-pj-li ${ok ? "si" : "na"}"><i class="st fa-solid ${ok ? "fa-circle-check" : "fa-circle-minus"}"></i> ${n}${alias && alias !== n ? ` (${alias})` : ""}: <b>${ceEsc(idn)}</b>
                <span class="ce-pj-acciones">
                    <button class="ce-btn mini" data-a="pj:${k}" title="JSON del personaje (opcional)"><i class="fa-solid fa-file-code"></i> .json</button>
                    <button class="ce-btn mini" data-a="pjspr:${k}"><i class="fa-solid fa-images"></i> ${ok ? "Reemplazar sprites" : "Seleccionar sprites"}</button>
                    ${ok || (cj && cj.file) ? `<button class="ce-btn mini peligro" data-a="pjrm:${k}" title="Quitar"><i class="fa-solid fa-xmark"></i> Quitar</button>` : ""}
                </span>
                <span class="ce-pj-estado">${det}</span></li>`;
        }).join("");
        sp.classList.toggle("ok", CE_ROLES.some(([k]) => ceSet.chars[k] && ceSet.chars[k].sprites && ceSet.chars[k].sprites.length));
    }
    const lstg = bg.querySelector("#ce-l-stage"), sstg = bg.querySelector("#ce-s-stage");
    if (lstg && sstg) {
        if (ceSet.stage) {
            const st = ceSet.stage, nProps = (st.d.props || []).filter((pr) => pr.assetPath && !String(pr.assetPath).startsWith("#")).length;
            let sh = li(true, "Stage .json", `${ceEsc(st.file.name)} (${ceEsc(st.d.name || "Stage")} · zoom ${st.d.cameraZoom ?? 1})`);
            if (nProps) sh += li(!st.faltan.length ? true : null, "Imágenes del stage", `${Object.keys(st.imgs).length + st.sprInfo.length}/${nProps} listas` + (st.faltan.length ? ` · faltan: ${ceEsc(st.faltan.slice(0, 4).join(", "))}${st.faltan.length > 4 ? "…" : ""}` : " ✔"));
            else sh += li(true, "Props", "sin imágenes externas (solo personajes/colores)");
            lstg.innerHTML = sh; sstg.classList.add("ok");
        } else {
            const nStFiles = (ceSet.stageFiles || []).length;
            lstg.innerHTML = li(null, "Stage .json", nStFiles ? `${nStFiles} archivos listos · elige el .json del stage (opcional)` : "opcional (sin .json se usa mainStage)");
            sstg.classList.remove("ok");
        }
    }
    const listo = !!(ceSet.inst && m && c);
    bg.querySelector('[data-a="ok"]').disabled = !listo;
    const falt = m ? CE_ROLES.filter(([k]) => ids[k] && !(ceSet.chars[k] && ceSet.chars[k].sprites && ceSet.chars[k].sprites.length)).map(([, n]) => n) : [];
    bg.querySelector("#ce-warn").textContent = !listo ? "Necesitas Inst, metadata y chart." : falt.length ? "Sin sprites: " + falt.join(", ") + " (se verán como silueta)." : "Todo listo ✔";
}
async function ceSetAbrir() {
    const chars = {}, mod = [];
    CE_ROLES.forEach(([k]) => { const c = ceSet.chars[k]; if (!c || (!(c.sprites || []).length && !c.file)) return;
        chars[k] = { json: c.file || null, sprites: (c.sprites || []).map((f) => { const r = ceRutaRol(k, f); if (!mod.some((x) => x.ruta === r)) mod.push({ ruta: r, file: f }); return r; }) }; });
    let stage = null; if (ceSet.stage) { stage = { json: ceSet.stage.file, imgs: {} }; Object.entries(ceSet.stage.imgs).forEach(([ap, f]) => { const r = f.webkitRelativePath || f.name; if (!mod.some((x) => x.ruta === r)) mod.push({ ruta: r, file: f }); stage.imgs[ap] = r; });
        stage.spr = {}; Object.entries(ceSet.stage.spr || {}).forEach(([ap, fs]) => { stage.spr[ap] = fs.map((f) => { const r = f.webkitRelativePath || f.name; if (!mod.some((x) => x.ruta === r)) mod.push({ ruta: r, file: f }); return r; }); }); }
    const arch = { inst: ceSet.inst, voces: ceSet.voces, metadata: ceSet.metadata, chart: ceSet.chart, hxc: ceSet.hxc.map((h) => h.file), chars, mod, stage };
    const b = document.querySelector('#ce-setup [data-a="ok"]'); b.disabled = true; b.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Cargando…';
    try { await ceCargar(arch, { dif: ceSet.dif, camExtra: ceSet.camImp ? ceSet.camImp.extra : null }); document.getElementById("ce-setup").remove(); }
    catch (e) { console.warn(e); ceToast("Error: " + (e.message || e)); b.disabled = false; b.innerHTML = '<i class="fa-solid fa-film"></i> Abrir Camera Editor'; }
}

// ---------- Importar cámara ----------
function ceImportarCamara() {
    const i = document.createElement("input"); i.type = "file"; i.accept = ".json"; i.style.display = "none"; document.body.appendChild(i);
    i.onchange = async () => { const f = i.files[0]; i.remove(); if (!f) return; let d; try { d = await ceJSON(f); } catch (e) { return ceToast("JSON inválido."); }
        const extra = (d.events || []).filter((e) => e && /^(FocusCamera|ZoomCamera|SetCameraBop)$/.test(e.e));
        const n = extra.filter((e) => e.e === "FocusCamera").length; if (!n) return ceToast("Ese .json no tiene eventos Focus Camera.");
        if (ce.abierto) ceSalir(true);
        ceNuevo({ file: f, d: d.notes ? d : null, n, extra }); };
    i.click();
}

// ---------- Carga del proyecto ----------
async function ceCargar(arch, op) {
    op = op || {};
    const meta = await ceJSON(arch.metadata), chart = await ceJSON(arch.chart);
    ce.archivos = arch; ce.proyId = op.id || null; ce.nombre = op.nombre || meta.songName || "Cámara";
    ce.bpm = (meta.timeChanges && meta.timeChanges[0] && meta.timeChanges[0].bpm) || 100; ce.ids = (meta.playData && meta.playData.characters) || {};
    const difs = Object.keys(chart.notes || {}); ce.dif = op.dif && difs.includes(op.dif) ? op.dif : (difs.includes("normal") ? "normal" : difs[0]);
    ce.notas = ((chart.notes || {})[ce.dif] || []).map((n) => ({ t: +n.t || 0, d: +n.d || 0, l: +n.l || 0 })).sort((a, b) => a.t - b.t);
    ce.speed = typeof chart.scrollSpeed === "object" ? (chart.scrollSpeed[ce.dif] || chart.scrollSpeed.default || 1) : (chart.scrollSpeed || 1);
    let evs = op.eventos || chart.events || [];
    if (op.camExtra) evs = evs.filter((e) => !/^(FocusCamera|ZoomCamera|SetCameraBop)$/.test(e.e)).concat(op.camExtra);
    ce.eventos = evs.map((e) => ({ t: +e.t || 0, e: e.e, v: (e.v && typeof e.v === "object") ? JSON.parse(JSON.stringify(e.v)) : (e.e === "FocusCamera" ? { char: +e.v || 0, ease: "CLASSIC" } : e.e === "ZoomCamera" ? { zoom: +e.v || 1 } : { valor: e.v }), _id: ceUid() }));
    ce.hxc = [];
    ce.scrTextos = []; ce.songId = ((arch.metadata && arch.metadata.name) || "").replace(/-metadata(-[a-z0-9]+)?\.json$/i, "").toLowerCase();
    for (const f of arch.hxc || []) { const t = await f.text(); ce.scrTextos.push({ name: f.name, text: t }); ce.hxc.push((t.match(/super\(\s*['"]([^'"]+)['"]/) || [])[1] || f.name.replace(/\.hxc?$/i, "")); }
    ce.pj = {}; const porRuta = new Map((arch.mod || []).map((m) => [m.ruta, m.file]));
    for (const [k] of CE_ROLES) { const c = arch.chars && arch.chars[k]; if (!c) continue;
        try {
            const files = (c.sprites || []).map((r) => porRuta.get(r)).filter(Boolean);
            if (!files.length) {
                let d = null; if (c.json) try { d = aeNormalizarJson(await ceJSON(c.json)); if (k === "player") d.flipX = !d.flipX; } catch (e) {}
                ce.pj[k] = { d: d || {}, pj: null }; continue;
            }
            const arm = await ceArmarPjDeArchivos(k, files, c.json || null);
            ce.pj[k] = { d: arm.d, pj: arm.pj };
            if (!ce.ids[k]) ce.ids[k] = (arm.d && arm.d.name) || k;
        } catch (e) { console.warn("Camera Editor personaje", k, e); ceToast(`No se pudo cargar ${ce.ids[k] || k}: ${e.message || e}`); }
    }
    // stage del mod (posiciones, zoom y props con imagen)
    ce.st = null;
    if (arch.stage && arch.stage.json) { try { const d = await ceJSON(arch.stage.json), props = [];
        for (const pr of (d.props || [])) { const r = arch.stage.imgs && arch.stage.imgs[pr.assetPath], f = r && porRuta.get(r); if (!f) continue;
            const img = await new Promise((ok) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); (async () => { try { im.src = URL.createObjectURL(typeof normalizarImagenGCD === "function" ? await normalizarImagenGCD(f) : f); } catch (e) { console.warn("ASTC", e); ok(null); } })(); }); if (img) props.push({ pr, img }); }
        for (const pr of (d.props || [])) { const rs = arch.stage.spr && arch.stage.spr[pr.assetPath]; if (!rs) continue; const files = rs.map((r) => porRuta.get(r)).filter(Boolean); if (!files.length) continue;
            try { const fmt0 = aeImp.formato; aeImp.formato = "auto"; const cl = await aeClasificar(files); aeImp.formato = fmt0; if (!cl.fuentes.length) continue;
                const pj = aeConstruir(cl.fuentes, aeFilasIniciales([], { animations: pr.animations || [] }), pr.name || pr.assetPath, 1);
                const an = pj.anims, a0 = an[pr.startingAnimation] || an.idle || an[(pr.animations || [{}])[0].name] || Object.values(an)[0]; if (a0) props.push({ pr, pj, a0 }); else console.warn("prop sin animación", pr.assetPath); } catch (e) { console.warn("prop animado", pr.assetPath, e); } }
        const ch = d.characters || {}, pos = {}, cam = {}, z = {}; [["player", "bf"], ["opponent", "dad"], ["girlfriend", "gf"]].forEach(([k, s2]) => { const c = ch[s2]; if (c && c.position) pos[k] = c.position; if (c && c.cameraOffsets) cam[k] = c.cameraOffsets; z[k] = (c && c.zIndex) ?? { player: 300, opponent: 200, girlfriend: 100 }[k]; });
        ce.st = { d, props, pos, cam, z, zoom: d.cameraZoom ?? 1, id: (meta.playData && meta.playData.stage) || "" }; } catch (e) { console.warn("stage", e); } }
    try { ce.scrInfo = typeof ceScr !== "undefined" ? ceScr.cargar(ce.scrTextos) : null; if (ce.scrTextos.length) { const inf = ceScr.info; ceToast(inf.ok ? `Scripts activos en la vista previa: ${inf.clases.join(", ")}` : "Los .hxc/.hx no tienen clases Stage/Song/Module para la vista previa (solo eventos)."); } } catch (e) { console.warn("scripts", e); }
    ceParar(); ceLiberarAudio();
    ce.dur = Math.max(0, ...ce.notas.map((n) => n.t + n.l), ...ce.eventos.map((e) => e.t)) + 3000;
    await ceAudioCargar(arch);
    if (ce.bufs[0]) ce.dur = ce.bufs[0].buf.duration * 1000;
    ce.t = 0; ce.sel = null; ce.tlScroll = 0; ce.vista = { z: 1, x: 0, y: 0 }; if (typeof ceVistaMarcar === "function") ceVistaMarcar();
    ceAbrirEditor(); ceRecalc(); ceVentanasRefrescar();
    ceToast(`${ce.nombre}: ${ce.eventos.filter((e) => e.e === "FocusCamera").length} cámaras · ${ce.notas.length} notas`);
}
// ---------- Audio: un solo AudioContext = reloj maestro (Inst + Voices bloqueadas, sin desfase) ----------
function ceActx() { if (!ce.actx) { const C = window.AudioContext || window.webkitAudioContext; ce.actx = new C({ latencyHint: "interactive" }); ce.master = ce.actx.createGain(); ce.master.connect(ce.actx.destination); } return ce.actx; }
async function ceAudioCargar(arch) {
    const ac = ceActx(), lista = [["Inst", arch.inst, false], ...(arch.voces || []).map((f) => [f.name.replace(/\.[^.]+$/, ""), f, true])];
    ce.bufs = []; const malos = [];
    for (const [nom, f, voz] of lista) { if (!f) continue;
        try { const buf = await new Promise((ok, bad) => { f.arrayBuffer().then((ab) => { const r = ac.decodeAudioData(ab, ok, bad); if (r && r.then) r.then(ok, bad); }, bad); });
            const g = ac.createGain(); g.gain.value = voz && ce.silVoces ? 0 : 1; g.connect(ce.master); ce.bufs.push({ nom, buf, voz, g }); }
        catch (e) { malos.push(nom); } }
    ce.audioInfo = ce.bufs.map((b) => `${b.nom} ${b.buf.duration.toFixed(1)}s`).join(" · ");
    if (malos.length) ceToast("No se pudo leer: " + malos.join(", "));
}
function ceLiberarAudio() { ceFuentesParar(); ce.bufs = []; }
function ceFuentesParar() { (ce.srcs || []).forEach((s) => { try { s.stop(); s.disconnect(); } catch (e) {} }); ce.srcs = []; }
function ceFuentesIniciar() {
    const ac = ceActx(); ceFuentesParar(); const when = ac.currentTime + 0.06, off = ce.t / 1000;
    ce.srcs = ce.bufs.filter((b) => off < b.buf.duration).map((b) => { const s = ac.createBufferSource(); s.buffer = b.buf; s.playbackRate.value = ce.vel; s.connect(b.g); s.start(when, off); return s; });
    ce.when = when; ce.ts = ce.t;
}
const ceReloj = () => ce.ts + Math.max(0, ce.actx.currentTime - ce.when) * 1000 * ce.vel;

// ---------- Personajes y simulación de cámara (como PlayState de V-Slice) ----------
function ceCharGeo(k) {
    const e = ce.pj[k], d = e && e.d, pj = e && e.pj, pos = (ce.st && ce.st.pos[k]) || CE_STAGE[k];
    const S = (d && d.scale) || 1, b = pj ? pj.bounds : { minX: 0, minY: 0, maxX: 300, maxY: 420 };
    const w = (b.maxX - b.minX) * S, h = (b.maxY - b.minY) * S, go = (d && d.offsets) || [0, 0];
    const x = pos[0] - w / 2 + go[0] * S, y = pos[1] - h + go[1] * S, co = (d && d.cameraOffsets) || [0, 0], so = (ce.st && ce.st.cam[k]) || CE_STAGE_CAM[k]; // V-Slice: globalOffsets * scale
    return { x, y, w, h, S, b, fx: x + w / 2 + co[0] + so[0], fy: y + h / 2 + co[1] + so[1] };
}
function ceFoco(v) { const c = +(v.char ?? 0), x = +v.x || 0, y = +v.y || 0;
    if (c === -1) return [x, y]; const g = ceCharGeo(c === 1 ? "opponent" : c === 2 ? "girlfriend" : "player"); return [g.fx + x, g.fy + y]; }
function ceRecalc() {
    const n = Math.ceil(ce.dur / 1000 * CE_FPS) + 2, X = new Float32Array(n), Y = new Float32Array(n), Z = new Float32Array(n);
    const evs = ce.eventos.filter((e) => /^(FocusCamera|ZoomCamera|SetCameraBop)$/.test(e.e)).sort((a, b) => a.t - b.t), step = ceStepMs(), beatMs = ceBeatMs();
    const g = ceCharGeo("girlfriend"); let cx = g.fx, cy = g.fy, fx = cx, fy = cy, tw = null, sz = (ce.st && ce.st.zoom) || 1, zoom = sz, zt = null, bop = 1, rate = 4, inten = CE_BOP_DEF, lastBeat = -1, i0 = 0;
    for (let i = 0; i < n; i++) { const t = i * 1000 / CE_FPS;
        while (i0 < evs.length && evs[i0].t <= t) { const e = evs[i0++], v = e.v || {};
            if (e.e === "FocusCamera") { const [tx, ty] = ceFoco(v), ease = v.ease || "CLASSIC";
                if (ease === "CLASSIC") { tw = null; fx = tx; fy = ty; } else if (ease === "INSTANT") { tw = null; cx = fx = tx; cy = fy = ty; }
                else { tw = { x0: cx, y0: cy, x1: tx, y1: ty, t0: e.t, d: Math.max(1, (v.duration ?? 4) * step), f: ceEase(ease, v.easeDir || "In") }; fx = tx; fy = ty; } }
            else if (e.e === "ZoomCamera") { const tz = (v.mode === "stage" ? sz : 1) * (v.zoom ?? 1), ease = v.ease || "linear";
                if (ease === "INSTANT") { zt = null; zoom = tz; } else zt = { z0: zoom, z1: tz, t0: e.t, d: Math.max(1, (v.duration ?? 4) * step), f: ceEase(ease, v.easeDir || "In") }; }
            else if (e.e === "SetCameraBop") { rate = Math.round(v.rate ?? 4); inten = (CE_BOP_DEF - 1) * (v.intensity ?? 1) + 1; } }
        if (tw) { const p = Math.min(1, (t - tw.t0) / tw.d), q = tw.f(p); cx = tw.x0 + (tw.x1 - tw.x0) * q; cy = tw.y0 + (tw.y1 - tw.y0) * q; if (p >= 1) tw = null; }
        else { cx += (fx - cx) * CE_FOLLOW_LERP; cy += (fy - cy) * CE_FOLLOW_LERP; }
        if (zt) { const p = Math.min(1, (t - zt.t0) / zt.d); zoom = zt.z0 + (zt.z1 - zt.z0) * zt.f(p); if (p >= 1) zt = null; }
        const beat = Math.floor(t / beatMs); if (beat !== lastBeat) { lastBeat = beat; if (rate > 0 && beat % rate === 0) bop = inten; }
        bop = 1 + (bop - 1) * 0.95;
        X[i] = cx; Y[i] = cy; Z[i] = zoom * bop; }
    ce.sim = { X, Y, Z, n };
 ceMarcarSucio(); cePedirFrame();
}
function ceCamEn(t) { const s = ce.sim; if (!s) return { x: 640, y: 360, z: 1 }; const i = Math.max(0, Math.min(s.n - 1, Math.round(t / 1000 * CE_FPS))); return { x: s.X[i], y: s.Y[i], z: s.Z[i] }; }

// ---------- Editor ----------
function ceAbrirEditor() {
    let ed = document.getElementById("cam-editor");
    if (!ed) {
        ed = document.createElement("div"); ed.id = "cam-editor"; ed.className = "cam-editor";
        ed.innerHTML = `<div class="ce-menubar">
            <span class="ce-logo"><i class="fa-solid fa-video"></i> CAMERA EDITOR</span>
            <div class="ce-menu"><button class="ce-menu-btn">Archivos</button><div class="ce-drop">
              <button data-c="nueva"><i class="fa-solid fa-file-circle-plus"></i> Nueva cámara</button>
              <button data-c="archivar"><i class="fa-solid fa-box-archive"></i> Archivar / guardar archivado <span class="k">Ctrl+S</span></button>
              <button data-c="descargar"><i class="fa-solid fa-download"></i> Descargar como…</button><hr>
              <button data-c="salir"><i class="fa-solid fa-right-from-bracket"></i> Salir</button></div></div>
            <div class="ce-menu"><button class="ce-menu-btn">Vista</button><div class="ce-drop">
              <button data-c="tema"><i class="fa-solid fa-circle-half-stroke"></i> Tema claro / oscuro</button>
              <button data-c="guias"><i class="fa-solid fa-crosshairs"></i> Guías de cámara</button>
              <button data-c="voces"><i class="fa-solid fa-volume-xmark"></i> Silenciar / activar voces</button>
              <button data-c="vel"><i class="fa-solid fa-gauge"></i> Velocidad 1x / 0.5x</button>
              <button data-c="movil"><i class="fa-solid fa-mobile-screen"></i> Vista móvil (vertical) <span class="k" id="ce-movil-k">auto</span></button>
              <button data-c="ajustar"><i class="fa-solid fa-arrows-left-right-to-line"></i> Ajustar línea de tiempo</button></div></div>
            <div class="ce-menu"><button class="ce-menu-btn">Windows</button><div class="ce-drop">
              <button data-c="w-cam"><i class="fa-solid fa-camera"></i> Selección de cámaras (Focus Camera)</button>
              <button data-c="w-zoom"><i class="fa-solid fa-magnifying-glass-plus"></i> Zoom Camera</button>
              <button data-c="w-bop"><i class="fa-solid fa-heart-pulse"></i> Camera Bop</button>
              <button data-c="w-ev"><i class="fa-solid fa-bolt"></i> Eventos del chart</button>
              <button data-c="w-pj"><i class="fa-solid fa-users"></i> Personajes</button></div></div>
            <div class="ce-menu"><button class="ce-menu-btn">Ayuda</button><div class="ce-drop">
              <button data-c="w-ayuda"><i class="fa-solid fa-circle-question"></i> Controles y atajos</button></div></div>
            <span class="ce-title" id="ce-title"></span></div>
          <div class="ce-preview" id="ce-preview"><canvas id="ce-cv"></canvas><button class="ce-vista-reset" id="ce-vista-reset" data-c="vista-reset" hidden title="Volver a la vista completa (doble toque)"><i class="fa-solid fa-expand"></i> 1:1</button></div>
          <div class="ce-transport">
            <button class="ce-btn mini" data-c="inicio" title="Al inicio"><i class="fa-solid fa-backward-step"></i></button>
            <button class="ce-btn pri ce-playbtn" data-c="play" id="ce-play" title="Reproducir / pausar la song (Espacio)"><i class="fa-solid fa-play"></i> Reproducir song</button>
            <button class="ce-btn mini on" data-c="seguir" id="ce-seguir" title="La línea de tiempo sigue al cabezal mientras suena"><i class="fa-solid fa-thumbtack"></i> Seguir cabezal</button>
            <span class="ce-time" id="ce-time">0:00.000</span><span class="ce-info" id="ce-info"></span><span class="sp"></span>
            <button class="ce-btn mini" data-c="add-cam" title="Agregar cámara en el cabezal (Clásica)"><i class="fa-solid fa-plus"></i> Cámara</button>
            <button class="ce-btn mini" data-c="add-zoom" title="Agregar zoom en el cabezal"><i class="fa-solid fa-plus"></i> Zoom</button>
            <button class="ce-btn mini" data-c="archivar" title="Archivar"><i class="fa-solid fa-box-archive"></i></button></div>
          <div class="ce-tl" id="ce-tl"><canvas id="ce-tlc"></canvas></div>`;
        document.body.appendChild(ed); setTimeout(ceMovilAplicar, 0);
        ed.addEventListener("click", (e) => { const mb = e.target.closest(".ce-menu-btn"); const cerrar = () => ed.querySelectorAll(".ce-menu").forEach((x) => x.classList.remove("open"));
            if (mb) { const m = mb.parentElement, ab = m.classList.contains("open"); cerrar(); if (!ab) m.classList.add("open"); return; }
            const c = e.target.closest("[data-c]"); cerrar(); if (c) ceCmd(c.dataset.c); });
        ed.querySelectorAll(".ce-menu").forEach((m) => m.addEventListener("pointerenter", (pe) => { if (pe.pointerType !== "mouse") return; /* en táctil el toque ya abre/cierra */ if (ed.querySelector(".ce-menu.open") && !m.classList.contains("open")) { ed.querySelectorAll(".ce-menu").forEach((x) => x.classList.remove("open")); m.classList.add("open"); } }));
        ceTimelineEventos(document.getElementById("ce-tlc"));
        ceGestosPreview(document.getElementById("ce-cv"));
        window.addEventListener("resize", () => { if (ce.abierto) ceAjustar(); });
        document.addEventListener("keydown", ceTeclas);
    }
    ed.hidden = false; ce.abierto = true; document.body.classList.add("ce-abierto");
    if (!ce.tema) ce.tema = document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
    ed.classList.toggle("ce-claro", ce.tema === "light");
    document.getElementById("ce-title").textContent = `${ce.nombre} · ${ce.bpm} BPM · ${ce.dif || ""}`;
    ceAjustar(); // pg31: el panel de datos ya no se abre solo (doble clic / doble toque en una cámara o menú Ventanas).
    ce.dirty = true; cancelAnimationFrame(ce.raf); ce.raf = 0; cePedirFrame();
    if (!ce._visHook) {
        ce._visHook = true;
        document.addEventListener("visibilitychange", () => {
            if (document.hidden) { cancelAnimationFrame(ce.raf); ce.raf = 0; }
            else if (ce.abierto) { ce.dirty = true; cePedirFrame(); }
        }, { passive: true });
    }
}
function ceEsMovilUI() { return !!(window.GCDAndroid || document.documentElement.classList.contains("gcd-apk") || (typeof ceEsMovil === "function" && ceEsMovil()) || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || "")); }
function ceMarcarSucio() { ce.dirty = true; }
function cePedirFrame() { if (!ce.abierto) return; if (ce.raf) return; ce.raf = requestAnimationFrame(ceBucle); }
function ceAjustar() {
    const cap = ceEsMovilUI() ? 1.5 : 2;
    const dpr = Math.min(window.devicePixelRatio || 1, cap);
    ["ce-cv", "ce-tlc"].forEach((id) => {
        const c = document.getElementById(id); if (!c) return;
        const r = c.parentElement.getBoundingClientRect();
        const w = Math.max(10, Math.round(r.width * dpr)), h = Math.max(10, Math.round(r.height * dpr));
        if (c.width === w && c.height === h && c._dpr === dpr) return;
        c.width = w; c.height = h; c._dpr = dpr;
    });
    ceMarcarSucio();
}
function ceSalir(silencio) { ceParar(); ce.abierto = false; cancelAnimationFrame(ce.raf); const ed = document.getElementById("cam-editor"); if (ed) ed.hidden = true; document.body.classList.remove("ce-abierto"); document.querySelectorAll(".ce-win").forEach((w) => w.remove()); if (!silencio) ceRenderProyectos(); }
function ceCmd(c) {
    if (c === "nueva") { ceSalir(); ceNuevo(); }
    else if (c === "archivar") ceArchivar();
    else if (c === "descargar") ceDescargarComo();
    else if (c === "vista-reset") ceVistaReset();
    else if (c === "salir") { const go = () => ceSalir(); if (typeof gcdConfirmar === "function") gcdConfirmar("¿Salir del Camera Editor? Lo que no archives se pierde.").then((ok) => { if (ok) go(); }); else if (confirm("¿Salir del Camera Editor? Lo que no archives se pierde.")) go(); }
    else if (c === "tema") { ce.tema = ce.tema === "light" ? "dark" : "light"; document.getElementById("cam-editor").classList.toggle("ce-claro", ce.tema === "light"); ce._bg2 = null; ce._accent = null; ce._tlCss = null; ceVentanasRefrescar(); ceMarcarSucio(); cePedirFrame(); }
    else if (c === "guias") { ce.verGuias = !ce.verGuias; ceMarcarSucio(); cePedirFrame(); }
    else if (c === "movil") { ce.movilModo = ce.movilModo === undefined || ce.movilModo === null ? !ceEsMovil() : (ce.movilModo ? false : null); ceMovilAplicar(); }
    else if (c === "voces") { ce.silVoces = !ce.silVoces; (ce.bufs || []).forEach((b) => { if (b.voz) b.g.gain.value = ce.silVoces ? 0 : 1; }); ceToast(ce.silVoces ? "Voces silenciadas" : "Voces activas"); }
    else if (c === "vel") { if (ce.play) ce.t = ceReloj(); ce.vel = ce.vel === 1 ? 0.5 : 1; if (ce.play) ceFuentesIniciar(); ceToast("Velocidad " + ce.vel + "x (todas las pistas juntas)"); }
    else if (c === "ajustar") { const c2 = document.getElementById("ce-tlc"); ce.tlZoom = (c2.width / (c2._dpr || 1) - CE_TL.cab - 10) / ce.dur; ce.tlScroll = 0; }
    else if (c === "play") ce.play ? ceParar() : ceReproducir();
    else if (c === "inicio") ceIr(0);
    else if (c === "seguir") { ce.seguir = !ce.seguir; document.getElementById("ce-seguir").classList.toggle("on", ce.seguir); ceToast(ce.seguir ? "Cabezal fijo: la línea de tiempo lo sigue" : "Cabezal libre"); }
    else if (c === "add-cam") ceAgregar("FocusCamera", ce.t);
    else if (c === "add-zoom") ceAgregar("ZoomCamera", ce.t);
    else if (c.startsWith("w-")) ceVentana(c.slice(2));
}
function ceTeclas(e) {
    if (!ce.abierto || document.getElementById("ce-setup")) return; const tag = (e.target.tagName || "").toLowerCase(); if (tag === "input" || tag === "select" || tag === "textarea") return;
    if (e.code === "Space") { e.preventDefault(); ceCmd("play"); }
    else if ((e.key === "Delete" || e.key === "Backspace") && ce.sel) { e.preventDefault(); ceBorrarSel(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); ceArchivar(); }
    else if (e.key === "ArrowRight") ceIr(ce.t + ceBeatMs()); else if (e.key === "ArrowLeft") ceIr(ce.t - ceBeatMs());
    else if (e.key.toLowerCase() === "c" && !e.ctrlKey && !e.metaKey) ceAgregar("FocusCamera", ce.t);
}
function ceReproducir() { if (!ce.bufs || !ce.bufs.length) return ceToast("No hay audio cargado."); if (ce.t >= ce.dur - 50) ce.t = 0;
    const ac = ceActx(); const go = () => { ce.play = true; ceFuentesIniciar(); cePlayBtn(); ceMarcarSucio(); cePedirFrame(); }; ac.state === "suspended" ? ac.resume().then(go, go) : go(); }
function ceParar() { if (ce.play && ce.actx) ce.t = Math.min(ce.dur, ceReloj()); ce.play = false; ceFuentesParar(); cePlayBtn(); ceMarcarSucio(); cePedirFrame(); }
function cePlayBtn() { try { if (window.gcdMusicaFondoAlReproducir) window.gcdMusicaFondoAlReproducir(); } catch (e) { } const b = document.getElementById("ce-play"); if (b) b.innerHTML = ce.play ? '<i class="fa-solid fa-pause"></i> Pausar song' : '<i class="fa-solid fa-play"></i> Reproducir song'; }
function ceIr(t) { ce.t = Math.max(0, Math.min(ce.dur, t)); if (ce.play) ceFuentesIniciar();  ceMarcarSucio(); cePedirFrame(); }
const ceSnap = (t, libre) => libre ? Math.max(0, t) : Math.max(0, Math.round(t / ceStepMs()) * ceStepMs());
function ceAgregar(tipo, t) {
    const v = tipo === "FocusCamera" ? { char: ceSiguienteChar(t), x: 0, y: 0, duration: 4, ease: "CLASSIC" } : tipo === "ZoomCamera" ? { zoom: 1.0, duration: 4, ease: "linear", easeDir: "In", mode: "stage" } : { rate: 4, intensity: 1 };
    const e = { t: ceSnap(t), e: tipo, v, _id: ceUid() }; ce.eventos.push(e); ce.sel = e._id; ceRecalc(); ceVentana(tipo === "FocusCamera" ? "cam" : tipo === "ZoomCamera" ? "zoom" : "bop"); ceVentanasRefrescar();
}
function ceSiguienteChar(t) { const prev = ce.eventos.filter((e) => e.e === "FocusCamera" && e.t <= t).sort((a, b) => b.t - a.t)[0]; return prev ? (+prev.v.char === 0 ? 1 : 0) : 0; }
function ceSelEv() { return ce.eventos.find((e) => e._id === ce.sel) || null; }
function ceBorrarSel() { const i = ce.eventos.findIndex((e) => e._id === ce.sel); if (i < 0) return; ce.eventos.splice(i, 1); ce.sel = null; ceRecalc(); ceVentanasRefrescar(); }

// ---------- Ventanas (Windows) ----------
const CE_WIN = { cam: ["fa-camera", "Selección de cámaras · Focus Camera"], zoom: ["fa-magnifying-glass-plus", "Zoom Camera"], bop: ["fa-heart-pulse", "Camera Bop"], ev: ["fa-bolt", "Eventos del chart"], pj: ["fa-users", "Personajes"], ayuda: ["fa-circle-question", "Ayuda · controles"] };
function ceVentana(tipo) {
    let w = document.getElementById("ce-win-" + tipo); const ed = document.getElementById("cam-editor");
    if (w) { w.classList.remove("min"); ed.appendChild(w); ceVentanaPintar(tipo); return w; }
    w = document.createElement("div"); w.id = "ce-win-" + tipo; w.className = "ce-win"; w.dataset.tipo = tipo;
    const n = document.querySelectorAll(".ce-win").length; const pr = document.getElementById("ce-preview").getBoundingClientRect(); w.style.left = Math.max(8, (tipo === "cam" ? 12 : pr.right - 312) - (tipo === "cam" ? 0 : (n - 1) * 24)) + "px"; w.style.top = (pr.top + 8 + (tipo === "cam" ? 0 : (n - 1) * 24)) + "px"; w.style.maxHeight = Math.max(160, pr.height - 16) + "px";
    w.innerHTML = `<div class="ce-win-h"><i class="fa-solid ${CE_WIN[tipo][0]}"></i><span>${CE_WIN[tipo][1]}</span><button data-w="min" title="Minimizar"><i class="fa-solid fa-window-minimize"></i></button><button data-w="x" title="Cerrar"><i class="fa-solid fa-xmark"></i></button></div><div class="ce-win-b"></div>`;
    ed.appendChild(w);
    const h = w.querySelector(".ce-win-h");
    h.addEventListener("pointerdown", (e) => { if (e.target.closest("button")) return; ed.appendChild(w); const r = w.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
        const mv = (ev) => { w.style.left = Math.max(0, Math.min(innerWidth - 60, ev.clientX - dx)) + "px"; w.style.top = Math.max(0, Math.min(innerHeight - 30, ev.clientY - dy)) + "px"; };
        const up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); }; addEventListener("pointermove", mv); addEventListener("pointerup", up); });
    h.addEventListener("dblclick", () => w.classList.toggle("min"));
    w.querySelector('[data-w="min"]').onclick = () => w.classList.toggle("min");
    w.querySelector('[data-w="x"]').onclick = () => w.remove();
    ceVentanaPintar(tipo); return w;
}
function ceVentanasRefrescar() { document.querySelectorAll(".ce-win").forEach((w) => ceVentanaPintar(w.dataset.tipo)); }
const ceFmt = (ms) => { ms = Math.max(0, ms); const m = Math.floor(ms / 60000), s = (ms % 60000) / 1000; return m + ":" + s.toFixed(3).padStart(6, "0"); };
function ceVentanaPintar(tipo) {
    const w = document.getElementById("ce-win-" + tipo); if (!w) return; const b = w.querySelector(".ce-win-b");
    const opt = (arr, v) => arr.map(([k, n]) => `<option value="${k}" ${String(k) === String(v) ? "selected" : ""}>${n}</option>`).join("");
    const lista = (nom) => ce.eventos.filter((e) => e.e === nom).sort((a, c) => a.t - c.t);
    const selector = (nom) => { const l = lista(nom); return `<div class="ce-f"><label>${nom}</label><select data-k="pick">${l.length ? l.map((e, i) => `<option value="${e._id}" ${e._id === ce.sel ? "selected" : ""}>#${i + 1} · ${ceFmt(e.t)}${nom === "FocusCamera" ? " · " + (CE_TARGETS.find((x) => x[0] === +e.v.char) || [0, "?"])[1] : nom === "ZoomCamera" ? " · x" + (+e.v.zoom || 1).toFixed(2) : ""}</option>`).join("") : "<option>(ninguno)</option>"}</select></div>`; };
    const comunes = (e) => `<div class="ce-f"><label>Tiempo (ms)</label><input type="number" data-k="t" step="1" value="${Math.round(e.t)}"><span class="ce-u">paso ${(e.t / ceStepMs()).toFixed(2)}</span></div>
        <div class="ce-wbtns"><button class="ce-btn mini" data-k="ir"><i class="fa-solid fa-location-crosshairs"></i> Ir</button><button class="ce-btn mini" data-k="dup"><i class="fa-solid fa-clone"></i> Duplicar</button><button class="ce-btn mini peligro" data-k="del"><i class="fa-solid fa-trash"></i> Eliminar</button></div>`;
    const sel = ceSelEv();
    if (tipo === "cam") { const e = sel && sel.e === "FocusCamera" ? sel : null;
        if (!e) b.innerHTML = selector("FocusCamera") + `<p class="ce-small">Selecciona una cámara en la línea de tiempo o crea una nueva.</p><div class="ce-wbtns"><button class="ce-btn mini pri" data-k="nueva"><i class="fa-solid fa-plus"></i> Nueva cámara (Clásica)</button></div>`;
        else { const v = e.v, ease = v.ease || "CLASSIC", sinDur = ease === "CLASSIC" || ease === "INSTANT";
            b.innerHTML = selector("FocusCamera") + `<div class="ce-f"><label>Objetivo</label><div class="ce-chars">${CE_TARGETS.map(([k, n]) => `<button data-k="char" data-v="${k}" class="${+v.char === k ? "on" : ""}" style="--c:${CE_COL[k]}">${n}</button>`).join("")}</div></div>
            <div class="ce-f"><label>${+v.char === -1 ? "Posición X" : "Offset X"}</label><input type="number" data-k="x" step="10" value="${+v.x || 0}"></div>
            <div class="ce-f"><label>${+v.char === -1 ? "Posición Y" : "Offset Y"}</label><input type="number" data-k="y" step="10" value="${+v.y || 0}"></div>
            <div class="ce-f"><label>Ease</label><select data-k="ease">${opt(CE_EASES, ease)}</select></div>
            <div class="ce-f ${sinDur ? "dis" : ""}"><label>Dirección</label><select data-k="easeDir" ${sinDur || ease === "linear" ? "disabled" : ""}>${opt(CE_DIRS, v.easeDir || "In")}</select></div>
            <div class="ce-f ${sinDur ? "dis" : ""}"><label>Duración (pasos)</label><input type="number" data-k="duration" step="1" min="0" value="${v.duration ?? 4}" ${sinDur ? "disabled" : ""}><span class="ce-u">${((v.duration ?? 4) * ceStepMs() / 1000).toFixed(2)}s</span></div>
            <canvas class="ce-curve" width="240" height="70"></canvas>
            <div class="ce-wbtns"><button class="ce-btn mini" data-k="aqui" title="Convierte en posición fija la cámara actual"><i class="fa-solid fa-thumbtack"></i> Posición = cámara actual</button><button class="ce-btn mini" data-k="off0"><i class="fa-solid fa-rotate-left"></i> Offset 0,0</button></div>` + comunes(e);
            ceCurva(b.querySelector(".ce-curve"), ease, v.easeDir || "In"); } }
    else if (tipo === "zoom") { const e = sel && sel.e === "ZoomCamera" ? sel : null;
        if (!e) b.innerHTML = selector("ZoomCamera") + `<p class="ce-small">El zoom se multiplica por el zoom del stage (modo stage) o se aplica directo.</p><div class="ce-wbtns"><button class="ce-btn mini pri" data-k="nuevaz"><i class="fa-solid fa-plus"></i> Nuevo zoom</button></div>`;
        else { const v = e.v, ease = v.ease || "linear", inst = ease === "INSTANT";
            b.innerHTML = selector("ZoomCamera") + `<div class="ce-f"><label>Zoom</label><input type="range" data-k="zoom" min="0.3" max="3" step="0.05" value="${v.zoom ?? 1}"><input type="number" data-k="zoom" step="0.05" value="${v.zoom ?? 1}" style="width:70px"></div>
            <div class="ce-f"><label>Modo</label><select data-k="mode">${opt([["stage", "Stage (relativo)"], ["direct", "Directo"]], v.mode || "direct")}</select></div>
            <div class="ce-f"><label>Ease</label><select data-k="ease">${opt(CE_EASES.filter(([k]) => k !== "CLASSIC"), ease)}</select></div>
            <div class="ce-f ${inst ? "dis" : ""}"><label>Dirección</label><select data-k="easeDir" ${inst || ease === "linear" ? "disabled" : ""}>${opt(CE_DIRS, v.easeDir || "In")}</select></div>
            <div class="ce-f ${inst ? "dis" : ""}"><label>Duración (pasos)</label><input type="number" data-k="duration" step="1" min="0" value="${v.duration ?? 4}" ${inst ? "disabled" : ""}></div>
            <canvas class="ce-curve" width="240" height="70"></canvas>` + comunes(e);
            ceCurva(b.querySelector(".ce-curve"), ease, v.easeDir || "In"); } }
    else if (tipo === "bop") { const e = sel && sel.e === "SetCameraBop" ? sel : null;
        b.innerHTML = selector("SetCameraBop") + (e ? `<div class="ce-f"><label>Cada (beats)</label><input type="number" data-k="rate" step="1" min="0" value="${e.v.rate ?? 4}"></div><div class="ce-f"><label>Intensidad</label><input type="number" data-k="intensity" step="0.1" value="${e.v.intensity ?? 1}"></div>` + comunes(e) : `<p class="ce-small">Por defecto la cámara hace bop cada 4 beats (x1.015).</p><div class="ce-wbtns"><button class="ce-btn mini pri" data-k="nuevab"><i class="fa-solid fa-plus"></i> Nuevo bop</button></div>`); }
    else if (tipo === "ev") { const otros = ce.eventos.filter((e) => !/^(FocusCamera|ZoomCamera|SetCameraBop)$/.test(e.e)).sort((a, c) => a.t - c.t);
        b.innerHTML = `<p class="ce-small">Solo lectura. Eventos .hxc importados: ${ce.hxc.length ? ce.hxc.map(ceEsc).join(", ") : "ninguno"}.</p><ul class="ce-list">${otros.map((e) => `<li class="${ce.hxc.includes(e.e) ? "si" : "na"}"><b>${ceEsc(e.e)}</b><span class="ce-r">${ceFmt(e.t)} <button class="ce-btn mini" data-k="irt" data-v="${e.t}"><i class="fa-solid fa-location-crosshairs"></i></button></span></li>`).join("") || '<li class="na">Sin otros eventos</li>'}</ul>`; }
    else if (tipo === "ayuda") b.innerHTML = `<ul class="ce-list ce-help"><li><b>Espacio</b> reproducir / pausar</li><li><b>← →</b> mover un beat</li><li><b>C</b> nueva cámara en el cabezal</li><li><b>Doble clic</b> en una pista: agregar evento</li><li><b>Arrastrar</b> evento: mover (Alt = sin ajustar)</li><li><b>Supr</b> borrar seleccionado</li><li><b>Rueda</b> desplazar · <b>Ctrl+rueda</b> zoom</li><li><b>Ctrl+S</b> archivar</li></ul><p class="ce-small">CLASSIC sigue al objetivo con el lerp de V-Slice (0.04 por frame) e ignora la duración.</p>`;
    else if (tipo === "pj") {
        const fmtNom = (f) => ({ sparrow: "Sparrow", multisparrow: "MultiSparrow", animateatlas: "Animate Atlas", multianimateatlas: "Multi Animate Atlas" }[f] || f || "");
        b.innerHTML = `<p class="ce-hint">Carga los sprites de cada personaje (Sparrow, MultiSparrow, Animate Atlas o ASTC). Puedes quitarlos o reemplazarlos.</p>` +
            CE_ROLES.map(([k, n]) => {
                const e = ce.pj[k], ok = !!(e && e.pj), alias = { player: "BF", opponent: "Dad", girlfriend: "GF" }[k];
                const det = ok ? ceEsc((e.d && e.d.name) || ce.ids[k] || "") + (e.pj.renderType ? " · " + fmtNom(e.pj.renderType) : "") : "sin sprites";
                return `<div class="ce-pj-card ${ok ? "si" : ""}"><b>${n}${alias ? " (" + alias + ")" : ""}</b> <span>${det}</span>
                    <div class="ce-pj-acciones">
                        <button type="button" class="ce-btn mini" data-k="pjspr" data-rol="${k}"><i class="fa-solid fa-images"></i> ${ok ? "Reemplazar sprites" : "Seleccionar sprites"}</button>
                        ${ok ? `<button type="button" class="ce-btn mini peligro" data-k="pjrm" data-rol="${k}"><i class="fa-solid fa-xmark"></i> Quitar</button>` : ""}
                    </div></div>`;
            }).join("");
        b.oninput = b.onchange = null;
        b.onclick = (ev) => {
            const btn = ev.target.closest("[data-k]"); if (!btn) return;
            if (btn.dataset.k === "pjspr") cePickFiles(CE_SPR_ACCEPT, true, false, (fs) => {
                ceAplicarSpritesRol(btn.dataset.rol, fs).then((arm) => ceToast("Sprites cargados (" + (arm.fmt || "") + ").")).catch((err) => ceToast(err.message || err));
            });
            else if (btn.dataset.k === "pjrm") { ceQuitarSpritesRol(btn.dataset.rol); ceToast("Sprites quitados."); }
        };
        return;
    }
    b.oninput = b.onchange = (ev) => ceVentanaCampo(ev, tipo);
    b.onclick = (ev) => ceVentanaBoton(ev, tipo);
}
function ceVentanaCampo(ev, tipo) {
    const el = ev.target, k = el.dataset && el.dataset.k; if (!k) return;
    if (k === "pick") { if (ev.type === "change") { ce.sel = el.value; ceVentanasRefrescar(); } return; }
    const e = ceSelEv(); if (!e) return;
    if (k === "t") { if (ev.type !== "change") return; e.t = Math.max(0, +el.value || 0); }
    else if (["x", "y", "duration", "zoom", "rate", "intensity"].includes(k)) { const n = parseFloat(el.value); if (!isFinite(n)) return; e.v[k] = n;
        if (k === "zoom") el.parentElement.querySelectorAll('[data-k="zoom"]').forEach((o) => { if (o !== el) o.value = n; }); }
    else if (k === "ease" || k === "easeDir" || k === "mode") { if (ev.type !== "change") return; e.v[k] = el.value; ceRecalc(); ceVentanaPintar(tipo); return; }
    ceRecalc(); if (ev.type === "change") ceVentanasRefrescar();
}
function ceVentanaBoton(ev, tipo) {
    const el = ev.target.closest("[data-k]"); if (!el || el.tagName === "SELECT" || el.tagName === "INPUT") return; const k = el.dataset.k, e = ceSelEv();
    if (k === "nueva") return ceAgregar("FocusCamera", ce.t); if (k === "nuevaz") return ceAgregar("ZoomCamera", ce.t); if (k === "nuevab") return ceAgregar("SetCameraBop", ce.t);
    if (k === "irt") return ceIr(+el.dataset.v);
    if (!e) return;
    if (k === "char") { e.v.char = +el.dataset.v; }
    else if (k === "ir") return ceIr(e.t);
    else if (k === "dup") { const n = { t: e.t + ceBeatMs() * 4, e: e.e, v: JSON.parse(JSON.stringify(e.v)), _id: ceUid() }; ce.eventos.push(n); ce.sel = n._id; }
    else if (k === "del") return ceBorrarSel();
    else if (k === "aqui") { const c = ceCamEn(ce.t); e.v.char = -1; e.v.x = Math.round(c.x); e.v.y = Math.round(c.y); }
    else if (k === "off0") { if (+e.v.char === -1) e.v.char = 0; e.v.x = 0; e.v.y = 0; }
    ceRecalc(); ceVentanasRefrescar();
}
function ceCurva(cv, ease, dir) {
    const g = cv.getContext("2d"), W = cv.width, H = cv.height, css = getComputedStyle(document.getElementById("cam-editor"));
    g.clearRect(0, 0, W, H); g.strokeStyle = css.getPropertyValue("--ce-border") || "#244"; g.strokeRect(.5, .5, W - 1, H - 1);
    g.strokeStyle = css.getPropertyValue("--ce-accent") || "#2ee07a"; g.lineWidth = 2; g.beginPath();
    if (ease === "CLASSIC") { let v = 0; for (let i = 0; i <= W; i++) { const y = H - 8 - v * (H - 16); i ? g.lineTo(i, y) : g.moveTo(i, y); v += (1 - v) * 0.04; } }
    else if (ease === "INSTANT") { g.moveTo(0, 8); g.lineTo(W, 8); }
    else { const f = ceEase(ease, dir); for (let i = 0; i <= W; i++) { const y = H - 8 - f(i / W) * (H - 16); i ? g.lineTo(i, y) : g.moveTo(i, y); } }
    g.stroke();
}

// ---------- Vista previa (gameplay) ----------
function ceAnimDe(k, t) {
    const e = ce.pj[k]; if (!e || !e.pj) return null; const an = e.pj.anims, jug = k === "player";
    let ult = null; for (const n of ce.notas) { if (n.t > t) break; if ((n.d < 4) === jug && k !== "girlfriend") ult = n; }
    if (ult && t - ult.t < Math.max(400, ult.l + 250)) { const nm = CE_DIR_ANIM[ult.d % 4]; if (an[nm]) return { a: an[nm], el: t - ult.t }; }
    const so = typeof ceScr !== "undefined" && ceScr.animPj(k, t); if (so && an[so.n]) { const a = an[so.n], durA = (a.frames ? a.frames.length : 1) / (a.fps || 24) * 1000; if (so.el >= 0 && (a.loop || so.el < durA + 150)) return { a, el: so.el }; }
    const id = an.idle || an.danceLeft || Object.values(an)[0]; const beat = ceBeatMs(); return { a: id, el: t % (beat * (an.idle ? 2 : 1)) };
}
function ceBucle(now) {
    ce.raf = 0;
    if (!ce.abierto) return;
    if (ce.play) { ce.t = ceReloj(); if (ce.t >= ce.dur) { ce.t = ce.dur; ceParar(); } }
    if (!ce.dirty && !ce.play) return;
    ce.dirty = false;
    try { cePintarPreview(); cePintarTimeline(); } catch (e) { console.warn(e); }
    const tm = document.getElementById("ce-time"); if (tm) tm.textContent = ceFmt(ce.t);
    const inf = document.getElementById("ce-info"); if (inf) { const c = ceCamEn(ce.t); inf.textContent = `beat ${(ce.t / ceBeatMs()).toFixed(2)} · cam ${Math.round(c.x)}, ${Math.round(c.y)} · zoom ${c.z.toFixed(3)}`; }
    if (ce.play) cePedirFrame();
}
function cePintarPreview() {
    if (typeof ceScr !== "undefined") try { ceScr.ir(ce.t); } catch (e) { console.warn("scripts", e); }
    const cv = document.getElementById("ce-cv"); if (!cv) return; const g = cv.getContext("2d"), W = cv.width, H = cv.height;
    if (!ce._bg2) { try { ce._bg2 = (getComputedStyle(document.getElementById("cam-editor")).getPropertyValue("--ce-bg2") || "#081018").trim(); } catch (e) { ce._bg2 = "#081018"; } }
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = ce._bg2; g.fillRect(0, 0, W, H);
    const vis = ce.vista || { z: 1, x: 0, y: 0 }, dprV = cv._dpr || 1; // zoom / desplazamiento de la vista (pellizco y arrastre)
    const k = Math.min(W / 1280, H / 720) * vis.z, vw = 1280 * k, vh = 720 * k, ox = (W - vw) / 2 + vis.x * dprV, oy = (H - vh) / 2 + vis.y * dprV;
    g.save(); g.beginPath(); g.rect(ox, oy, vw, vh); g.clip(); g.fillStyle = "#0d0d14"; g.fillRect(ox, oy, vw, vh);
    const c = ceCamEn(ce.t), z = c.z * k; const M = (a, b, cc, d, e, f) => g.setTransform(a * z, b * z, cc * z, d * z, ox + vw / 2 + (e - c.x) * z, oy + vh / 2 + (f - c.y) * z);
    // escenario
    M(1, 0, 0, 1, 0, 0); g.strokeStyle = "rgba(46,224,122,.10)"; g.lineWidth = 1 / z;
    for (let x = -1000; x <= 2600; x += 100) { g.beginPath(); g.moveTo(x, -800); g.lineTo(x, 1600); g.stroke(); }
    for (let y = -800; y <= 1600; y += 100) { g.beginPath(); g.moveTo(-1000, y); g.lineTo(2600, y); g.stroke(); }
    g.fillStyle = "rgba(46,224,122,.08)"; g.fillRect(-1000, 885, 3600, 715); g.strokeStyle = "rgba(46,224,122,.35)"; g.beginPath(); g.moveTo(-1000, 885); g.lineTo(2600, 885); g.stroke();
    // stage + personajes por zIndex
    const capas = [["girlfriend", "opponent", "player"].map((r) => ({ z: ce.st ? ce.st.z[r] : { girlfriend: 100, opponent: 200, player: 300 }[r], r }))].flat();
    if (ce.st) ce.st.props.forEach((p) => capas.push({ z: p.pr.zIndex ?? 0, p }));
    capas.sort((a, b) => a.z - b.z).forEach((cp) => { if (cp.p) { const pr = cp.p.pr, im = cp.p.img, rt = cp.p.rt, sc0 = Array.isArray(pr.scale) ? pr.scale : [pr.scale ?? 1, pr.scale ?? 1], sf = rt ? [rt.scrollFactor.x, rt.scrollFactor.y] : (pr.scroll || [1, 1]), po = rt ? [rt.x, rt.y] : (pr.position || [0, 0]);
            if (rt && (!rt.visible || !rt.alive || !rt.exists || rt.alpha <= 0)) return; const sc = rt ? [sc0[0] * rt.scale.x, sc0[1] * rt.scale.y] : sc0;
            const wx = po[0] + (c.x - 640) * (1 - sf[0]), wy = po[1] + (c.y - 360) * (1 - sf[1]); M(1, 0, 0, 1, 0, 0); g.globalAlpha = rt ? rt.alpha : (pr.alpha ?? 1);
            if (rt && rt.angle && im && !cp.p.pj) { const cx = wx + im.width * sc[0] / 2, cy = wy + im.height * sc[1] / 2, r = rt.angle * Math.PI / 180, co = Math.cos(r), si = Math.sin(r);
                M(co * sc[0], si * sc[0], -si * sc[1], co * sc[1], cx - (co * im.width * sc[0] - si * im.height * sc[1]) / 2, cy - (si * im.width * sc[0] + co * im.height * sc[1]) / 2); g.drawImage(im, 0, 0); g.globalAlpha = 1; return; }
            if (cp.p.pj) { const st = rt && rt.__st, a = (st && st.name && cp.p.pj.anims[st.name]) || cp.p.a0, n = a.frames ? a.frames.length : 1, fps = a.fps || 24, tt = st ? ((st.paused ? st.pt : ce.t) - st.t0) : ce.t; let i = Math.floor(Math.max(0, tt) / 1000 * fps); i = a.loop ? i % n : Math.min(n - 1, i); const off = a.offsets || [0, 0];
                const mm = [sc[0] * z, 0, 0, sc[1] * z, ox + vw / 2 + (wx - off[0] * sc[0] - c.x) * z, oy + vh / 2 + (wy - off[1] * sc[1] - c.y) * z];
                g.save(); try { aeDibujarFrame(g, cp.p.pj, a, i, mm); } catch (e) {} g.restore(); g.globalAlpha = 1; return; }
            if (pr.flipX) { M(-sc[0], 0, 0, sc[1], wx + im.width * sc[0], wy); } else M(sc[0], 0, 0, sc[1], wx, wy); g.drawImage(im, 0, 0); g.globalAlpha = 1; return; }
        cePintarPj(cp.r); });
    function cePintarPj(r) { if (!ce.ids[r] && !(ce.pj[r] && ce.pj[r].pj)) return; const geo = ceCharGeo(r), e = ce.pj[r], col = CE_COL[r === "player" ? 0 : r === "opponent" ? 1 : 2];
        if (e && e.pj) { const st = ceAnimDe(r, ce.t); if (st && st.a) { const a = st.a, fps = a.fps || 24, n = a.frames ? a.frames.length : 1; let i = Math.floor(st.el / 1000 * fps); i = a.loop ? i % n : Math.min(n - 1, i);
                const S = geo.S, fl = !!e.d.flipX, off = a.offsets || [0, 0], b = geo.b, Ox = geo.x - b.minX * S, Oy = geo.y - b.minY * S;
                const m = [fl ? -S : S, 0, 0, S, Ox - off[0] * S + (fl ? (b.minX + b.maxX) * S : 0), Oy - off[1] * S];
                const mm = [m[0] * z, 0, 0, m[3] * z, ox + vw / 2 + (m[4] - c.x) * z, oy + vh / 2 + (m[5] - c.y) * z];
                g.save(); aeDibujarFrame(g, e.pj, a, i, mm); g.restore(); } }
        else { M(1, 0, 0, 1, 0, 0); g.fillStyle = col + "33"; g.strokeStyle = col; g.lineWidth = 2 / z; const x = geo.x, y = geo.y, w = geo.w, h = geo.h;
            g.beginPath(); g.ellipse(x + w / 2, y + h * 0.18, w * 0.22, h * 0.16, 0, 0, Math.PI * 2); g.fill(); g.stroke();
            g.beginPath(); g.roundRect ? g.roundRect(x + w * 0.18, y + h * 0.36, w * 0.64, h * 0.64, 30) : g.rect(x + w * 0.18, y + h * 0.36, w * 0.64, h * 0.64); g.fill(); g.stroke();
            g.fillStyle = col; g.font = `bold ${28}px sans-serif`; g.textAlign = "center"; g.fillText(ce.ids[r] || r, x + w / 2, y + h * 0.72); }
        if (ce.verGuias) { M(1, 0, 0, 1, 0, 0); g.strokeStyle = col; g.lineWidth = 2 / z; g.beginPath(); g.arc(geo.fx, geo.fy, 14, 0, Math.PI * 2); g.moveTo(geo.fx - 24, geo.fy); g.lineTo(geo.fx + 24, geo.fy); g.moveTo(geo.fx, geo.fy - 24); g.lineTo(geo.fx, geo.fy + 24); g.stroke(); } }
    // objetivo actual
    if (ce.verGuias) { const ev = ce.eventos.filter((e) => e.e === "FocusCamera" && e.t <= ce.t).sort((a, b) => b.t - a.t)[0];
        if (ev) { const [tx, ty] = ceFoco(ev.v); M(1, 0, 0, 1, 0, 0); g.strokeStyle = CE_COL[+ev.v.char] || "#fff"; g.setLineDash([12 / z, 8 / z]); g.lineWidth = 2 / z; g.strokeRect(tx - 640, ty - 360, 1280, 720); g.setLineDash([]); } }
    // HUD (no se mueve con la cámara)
    g.setTransform(k, 0, 0, k, ox, oy);
    g.fillStyle = "rgba(0,0,0,.45)"; g.fillRect(0, 690, 1280, 30); g.fillStyle = "#cfe"; g.font = "16px monospace"; g.textAlign = "left";
    g.fillText(`${ce.nombre}  ·  ${ceFmt(ce.t)}  ·  zoom ${c.z.toFixed(3)}`, 12, 711);
    g.restore(); g.setTransform(1, 0, 0, 1, 0, 0); if (!ce._accent) { try { ce._accent = (getComputedStyle(document.getElementById("cam-editor")).getPropertyValue("--ce-accent") || "#2ee07a").trim(); } catch (e) { ce._accent = "#2ee07a"; } }
    g.strokeStyle = ce._accent; g.lineWidth = 1; g.strokeRect(ox + .5, oy + .5, vw - 1, vh - 1);
}

// ---------- Línea de tiempo ----------
const CE_TL = { cab: 140, regla: 24, alto: 38, pistas: [["FocusCamera", "Focus Camera", "fa-camera"], ["ZoomCamera", "Zoom Camera", "fa-magnifying-glass"], ["SetCameraBop", "Camera Bop", "fa-heart"]] };
const ceTlX = (t) => CE_TL.cab + (t - ce.tlScroll) * ce.tlZoom;
const ceTlT = (x) => (x - CE_TL.cab) / ce.tlZoom + ce.tlScroll;
const ceTlPista = (e) => CE_TL.pistas.findIndex((p) => p[0] === e.e);
const ceEsCam = (e) => ceTlPista(e) >= 0;
function ceTlCaja(e) { const p = ceTlPista(e), y = CE_TL.regla + p * CE_TL.alto + 6, x = ceTlX(e.t);
    const dur = e.e === "FocusCamera" ? ((e.v.ease || "CLASSIC") === "CLASSIC" || e.v.ease === "INSTANT" ? 0 : (e.v.duration ?? 4) * ceStepMs()) : e.e === "ZoomCamera" ? (e.v.ease === "INSTANT" ? 0 : (e.v.duration ?? 4) * ceStepMs()) : 0;
    return { x, y, w: Math.max(18, dur * ce.tlZoom), h: CE_TL.alto - 12 }; }
function cePintarTimeline() {
    const cv = document.getElementById("ce-tlc"); if (!cv) return; const g = cv.getContext("2d"), dpr = cv._dpr || 1, W = cv.width / dpr, H = cv.height / dpr;
    if (!ce._tlCss) {
        try { const css = getComputedStyle(document.getElementById("cam-editor"));
            ce._tlCss = { tl: (css.getPropertyValue("--ce-tl") || "#08170e").trim(), row: (css.getPropertyValue("--ce-row") || "#0c2216").trim(),
                border: (css.getPropertyValue("--ce-border") || "#123321").trim(), accent: (css.getPropertyValue("--ce-accent") || "#2ee07a").trim(),
                sub: (css.getPropertyValue("--ce-sub") || "#8fb").trim(), text: (css.getPropertyValue("--ce-text") || "#e6fff0").trim(),
                bg3: (css.getPropertyValue("--ce-bg3") || "#123321").trim() };
        } catch (e) { ce._tlCss = { tl: "#08170e", row: "#0c2216", border: "#123321", accent: "#2ee07a", sub: "#8fb", text: "#e6fff0", bg3: "#123321" }; }
    }
    const v = (n, d) => ({ "--ce-tl": ce._tlCss.tl, "--ce-row": ce._tlCss.row, "--ce-border": ce._tlCss.border, "--ce-accent": ce._tlCss.accent, "--ce-sub": ce._tlCss.sub, "--ce-text": ce._tlCss.text, "--ce-bg3": ce._tlCss.bg3 }[n] || d);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (ce.play && ce.seguir && !ce.scrub) { const x = ceTlX(ce.t); if (x > W - 60 || x < CE_TL.cab) ce.tlScroll = Math.max(0, ce.t - 200 / ce.tlZoom); }
    g.fillStyle = v("--ce-tl", "#08170e"); g.fillRect(0, 0, W, H);
    const beat = ceBeatMs(), t0 = ce.tlScroll, t1 = ceTlT(W), cada = ce.tlZoom * beat < 14 ? 4 : 1;
    CE_TL.pistas.forEach((p, i) => { const y = CE_TL.regla + i * CE_TL.alto; g.fillStyle = i % 2 ? v("--ce-row", "#0c2216") : v("--ce-tl", "#08170e"); g.fillRect(CE_TL.cab, y, W, CE_TL.alto);
        g.strokeStyle = v("--ce-border", "#123321"); g.beginPath(); g.moveTo(0, y + CE_TL.alto + .5); g.lineTo(W, y + CE_TL.alto + .5); g.stroke(); });
    g.save(); g.beginPath(); g.rect(CE_TL.cab, 0, W - CE_TL.cab, H); g.clip();
    for (let b = Math.floor(t0 / beat / cada) * cada; b * beat <= t1; b += cada) { const x = Math.round(ceTlX(b * beat)) + .5, comp = b % 4 === 0;
        g.strokeStyle = comp ? v("--ce-accent", "#2ee07a") + "55" : v("--ce-border", "#123321"); g.beginPath(); g.moveTo(x, comp ? 0 : CE_TL.regla - 6); g.lineTo(x, H); g.stroke();
        if (comp) { g.fillStyle = v("--ce-sub", "#8fb"); g.font = "11px sans-serif"; g.textAlign = "left"; g.fillText(`${b / 4 + 1} · ${ceFmt(b * beat).replace(/\.\d+$/, "")}`, x + 3, 14); } }
    // notas como referencia en la pista de otros
    g.globalAlpha = .35; for (const n of ce.notas) { if (n.t < t0 - 1000) continue; if (n.t > t1) break; g.fillStyle = CE_NOTE_COL[n.d % 4]; g.fillRect(ceTlX(n.t), H - 6 - (n.d >= 4 ? 4 : 0), Math.max(2, n.l * ce.tlZoom), 3); } g.globalAlpha = 1;
    // otros eventos: solo una marca visual en la regla (no editables)
    ce.eventos.forEach((e) => { if (ceEsCam(e)) return; const x = ceTlX(e.t); if (x < CE_TL.cab - 4 || x > W) return; g.fillStyle = ce.hxc.includes(e.e) ? "#8fd" : "#99a"; g.beginPath(); g.moveTo(x, CE_TL.regla - 9); g.lineTo(x + 4, CE_TL.regla - 5); g.lineTo(x, CE_TL.regla - 1); g.lineTo(x - 4, CE_TL.regla - 5); g.fill(); });
    ce.eventos.forEach((e) => { if (!ceEsCam(e)) return; const bx = ceTlCaja(e); if (bx.x + bx.w < CE_TL.cab - 4 || bx.x > W) return; const sel = e._id === ce.sel;
        const col = e.e === "FocusCamera" ? CE_COL[+e.v.char] || "#fff" : e.e === "ZoomCamera" ? "#b98cff" : e.e === "SetCameraBop" ? "#ff9f43" : (ce.hxc.includes(e.e) ? "#8fd" : "#778");
        g.fillStyle = col + (sel ? "ff" : "bb"); g.strokeStyle = sel ? v("--ce-text", "#fff") : "rgba(0,0,0,.4)"; g.lineWidth = sel ? 2 : 1;
        g.beginPath(); g.roundRect ? g.roundRect(bx.x, bx.y, bx.w, bx.h, 5) : g.rect(bx.x, bx.y, bx.w, bx.h); g.fill(); g.stroke();
        g.fillStyle = "#0b0f0d"; g.font = "bold 11px sans-serif"; g.textAlign = "left";
        const lab = e.e === "FocusCamera" ? (CE_TARGETS.find((x) => x[0] === +e.v.char) || [0, "?"])[1] + " · " + (e.v.ease === "CLASSIC" || !e.v.ease ? "Clásica" : e.v.ease) : e.e === "ZoomCamera" ? "x" + (+e.v.zoom || 1).toFixed(2) : e.e === "SetCameraBop" ? "bop " + (e.v.rate ?? 4) : e.e;
        const tw = g.measureText(lab).width; if (tw + 10 <= bx.w) g.fillText(lab, bx.x + 5, bx.y + bx.h / 2 + 4); else { g.fillStyle = v("--ce-text", "#e6fff0"); g.fillText(lab, bx.x + bx.w + 4, bx.y + bx.h / 2 + 4); } });
    g.restore();
    // cabecera
    g.fillStyle = v("--ce-bg3", "#123321"); g.fillRect(0, 0, CE_TL.cab, H); g.fillRect(0, 0, W, 0);
    CE_TL.pistas.forEach((p, i) => { g.fillStyle = v("--ce-text", "#e8fff1"); g.font = "12px sans-serif"; g.textAlign = "left"; g.fillText(p[1], 12, CE_TL.regla + i * CE_TL.alto + CE_TL.alto / 2 + 4); });
    g.fillStyle = v("--ce-sub", "#8fb"); g.font = "10px sans-serif"; g.fillText("Arrastra la regla o el cabezal", 8, 15);
    const px = ceTlX(ce.t); if (px >= CE_TL.cab) { g.strokeStyle = v("--ce-accent", "#2ee07a"); g.lineWidth = 2; g.beginPath(); g.moveTo(px, 0); g.lineTo(px, H); g.stroke(); g.fillStyle = v("--ce-accent", "#2ee07a"); g.beginPath(); g.roundRect ? g.roundRect(px - 7, 1, 14, 14, 3) : g.rect(px - 7, 1, 14, 14); g.fill(); g.beginPath(); g.moveTo(px - 7, 14); g.lineTo(px + 7, 14); g.lineTo(px, 22); g.fill(); }
}
function ceTimelineEventos(cv) {
    let _r=null,_rt=0; const pos = (e) => { const n=performance.now(); if(!_r||n-_rt>250){_r=cv.getBoundingClientRect();_rt=n;} return [e.clientX - _r.left, e.clientY - _r.top]; };
    const throttle = (fn) => { let last=0; return (ev) => { const n=performance.now(), gap=ceEsMovilUI()?32:12; if(n-last<gap) return; last=n; fn(ev); ceMarcarSucio(); cePedirFrame(); }; };
    const hit = (x, y, tol) => { tol = tol || 0; for (let i = ce.eventos.length - 1; i >= 0; i--) { const e = ce.eventos[i]; if (!ceEsCam(e)) continue; const b = ceTlCaja(e); if (x >= b.x - tol && x <= b.x + b.w + tol && y >= b.y - tol && y <= b.y + b.h + tol) return e; } return null; };
    let gesto = null; // gesto de un dedo / ratón en curso { cancelar() }
    const toques = new Map(); let pinch = null; // V0.8.3 t32: dos dedos = zoom + desplazar la línea de tiempo
    const fuera = () => { if (gesto && gesto.cancelar) gesto.cancelar(); gesto = null; };
    const scrub = (x0) => { const seguia = ce.play; if (seguia) ceParar(); ce.scrub = true; ceIr(ceTlT(x0));
        const mv = (m) => { if (pinch) return; const [mx] = pos(m); const W = cv.width / (cv._dpr || 1); if (mx > W - 30) ce.tlScroll += 40 / ce.tlZoom * 0.1; if (mx < CE_TL.cab + 10) ce.tlScroll = Math.max(0, ce.tlScroll - 40 / ce.tlZoom * 0.1); ceIr(ceTlT(Math.max(CE_TL.cab, mx))); };
        const up = () => { cv.removeEventListener("pointermove", mv); cv.removeEventListener("pointerup", up); cv.removeEventListener("pointercancel", up); ce.scrub = false; if (seguia) ceReproducir(); gesto = null; };
        cv.addEventListener("pointermove", mv); cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up); gesto = { cancelar: up }; };
    cv.addEventListener("pointerdown", (ev) => { const [x, y] = pos(ev);
        if (ev.pointerType === "touch") { toques.set(ev.pointerId, [x, y]);
            if (toques.size === 2) { fuera(); const [p1, p2] = [...toques.values()]; const mx = (p1[0] + p2[0]) / 2;
                pinch = { d: Math.max(20, Math.abs(p1[0] - p2[0])), z: ce.tlZoom, t: ceTlT(Math.max(CE_TL.cab, mx)), mx }; try { cv.setPointerCapture(ev.pointerId); } catch (e) {} return; }
            if (toques.size > 2) return; }
        if (x < CE_TL.cab) return; try { cv.setPointerCapture(ev.pointerId); } catch (e) {}
        const tactil = ev.pointerType === "touch", tol = tactil ? 16 : 7;
        if (y < CE_TL.regla || Math.abs(x - ceTlX(ce.t)) <= tol) return scrub(x);
        const e = hit(x, y, tactil ? 6 : 0);
        if (e) { ce.sel = e._id; ceVentanasRefrescar();
            // pg31: seleccionar NO abre el panel de datos; solo doble clic / doble toque sobre el mismo evento.
            const ahoraT = performance.now(), dobleT = ce._ultToque && ce._ultToque.id === e._id && (ahoraT - ce._ultToque.t) < 380;
            ce._ultToque = dobleT ? null : { id: e._id, t: ahoraT };
            if (dobleT) { if (e.e === "FocusCamera") ceVentana("cam"); else if (e.e === "ZoomCamera") ceVentana("zoom"); else if (e.e === "SetCameraBop") ceVentana("bop"); }
            const dx = ceTlT(x) - e.t, t0 = e.t, x0 = x; let movio = false, suelto = !tactil; // en el cel hay que mover un poco para que no se arrastre sin querer
            const mv = (m) => { if (pinch) return; const [mx] = pos(m); if (!suelto) { if (Math.abs(mx - x0) < 8) return; suelto = true; } const nt = ceSnap(ceTlT(mx) - dx, m.altKey); if (nt !== e.t) { e.t = nt; movio = true; ceRecalc(); } };
            const up = (m, cancelado) => { cv.removeEventListener("pointermove", mv); cv.removeEventListener("pointerup", up); cv.removeEventListener("pointercancel", up); if (cancelado === true && movio) { e.t = t0; ceRecalc(); } if (movio) ceVentanasRefrescar(); gesto = null; };
            cv.addEventListener("pointermove", mv); cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up); gesto = { cancelar: () => up(null, true) }; return; }
        ce.sel = null; ceVentanasRefrescar();
        if (!tactil) return scrub(x);
        // Dedo en zona vacía: arrastrar = desplazar la línea de tiempo · tocar = mover el cabezal · mantener = crear evento en esa pista
        const sc0 = ce.tlScroll; let movido = false, largo = null;
        const pista = Math.floor((y - CE_TL.regla) / CE_TL.alto);
        if (pista >= 0 && pista <= 2) largo = setTimeout(() => { largo = null; if (movido || pinch) return; ceAgregar(CE_TL.pistas[pista][0], ceTlT(x)); if (navigator.vibrate) try { navigator.vibrate(15); } catch (er) {} up(null, true); }, 550);
        const mv = (m) => { if (pinch) return; const [mx] = pos(m); if (!movido && Math.abs(mx - x) < 8) return; movido = true; if (largo) { clearTimeout(largo); largo = null; } ce.tlScroll = Math.max(0, Math.min(ce.dur, sc0 - (mx - x) / ce.tlZoom)); ceMarcarSucio(); cePedirFrame(); };
        const up = (m, sinTocar) => { cv.removeEventListener("pointermove", mv); cv.removeEventListener("pointerup", up); cv.removeEventListener("pointercancel", up); if (largo) { clearTimeout(largo); largo = null; }
            if (!movido && sinTocar !== true && !pinch && (!m || m.type === "pointerup")) ceIr(ceSnap(ceTlT(x), true)); gesto = null; };
        cv.addEventListener("pointermove", mv); cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up); gesto = { cancelar: () => up(null, true) }; });
    cv.addEventListener("pointermove", (ev) => { if (ev.pointerType !== "touch" || !toques.has(ev.pointerId)) return; toques.set(ev.pointerId, pos(ev));
        if (!pinch || toques.size < 2) return; const [p1, p2] = [...toques.values()]; const d = Math.max(20, Math.abs(p1[0] - p2[0])), mx = (p1[0] + p2[0]) / 2;
        ce.tlZoom = Math.max(0.005, Math.min(1.5, pinch.z * d / pinch.d)); ce.tlScroll = Math.max(0, Math.min(ce.dur, pinch.t - (Math.max(CE_TL.cab, mx) - CE_TL.cab) / ce.tlZoom)); ceMarcarSucio(); cePedirFrame(); });
    const finToque = (ev) => { if (!toques.has(ev.pointerId)) return; toques.delete(ev.pointerId); if (toques.size < 2 && pinch) { pinch = null; toques.clear(); } };
    cv.addEventListener("pointerup", finToque); cv.addEventListener("pointercancel", finToque);
    cv.addEventListener("dblclick", (ev) => { const [x, y] = pos(ev); if (x < CE_TL.cab || hit(x, y)) return; const p = Math.floor((y - CE_TL.regla) / CE_TL.alto); if (p < 0 || p > 2) return; ceAgregar(CE_TL.pistas[p][0], ceTlT(x)); });
    cv.addEventListener("contextmenu", (ev) => ev.preventDefault());
    cv.addEventListener("wheel", (ev) => { ev.preventDefault(); const [x] = pos(ev);
        if (ev.ctrlKey) { const t = ceTlT(x); ce.tlZoom = Math.max(0.005, Math.min(1.5, ce.tlZoom * (ev.deltaY < 0 ? 1.15 : 1 / 1.15))); ce.tlScroll = Math.max(0, t - (x - CE_TL.cab) / ce.tlZoom); }
        else ce.tlScroll = Math.max(0, Math.min(ce.dur, ce.tlScroll + (ev.deltaY + ev.deltaX) / ce.tlZoom * 0.6)); ceMarcarSucio(); cePedirFrame(); }, { passive: false });
}

// ---------- V0.8.3 t32: gestos en la vista previa (como el Stage Editor) ----------
// 1 dedo / ratón = mover la vista · 2 dedos = pellizcar para zoom · doble toque o «1:1» = vista completa · rueda = zoom
function ceVistaReset() { ce.vista = { z: 1, x: 0, y: 0 }; const b = document.getElementById("ce-vista-reset"); if (b) b.hidden = true; ceMarcarSucio(); cePedirFrame(); }
function ceVistaZoomEn(px, py, f) { const v = ce.vista || (ce.vista = { z: 1, x: 0, y: 0 }); const cv = document.getElementById("ce-cv"); if (!cv) return; const dpr = cv._dpr || 1, W = cv.width / dpr, H = cv.height / dpr;
    const nz = Math.max(0.25, Math.min(8, v.z * f)), r = nz / v.z; // mantiene fijo el punto bajo los dedos
    v.x = (px - W / 2) - ((px - W / 2) - v.x) * r; v.y = (py - H / 2) - ((py - H / 2) - v.y) * r; v.z = nz; ceVistaMarcar(); ceMarcarSucio(); cePedirFrame(); }
function ceVistaMarcar() { const v = ce.vista || { z: 1, x: 0, y: 0 }, b = document.getElementById("ce-vista-reset"); if (b) b.hidden = Math.abs(v.z - 1) < 0.01 && Math.abs(v.x) < 2 && Math.abs(v.y) < 2; }
function ceGestosPreview(cv) {
    if (!cv || cv._gestos) return; cv._gestos = true; ce.vista = ce.vista || { z: 1, x: 0, y: 0 };
    let _r=null,_rt=0; const pt = (e) => { const n=performance.now(); if(!_r||n-_rt>250){_r=cv.getBoundingClientRect();_rt=n;} return [e.clientX - _r.left, e.clientY - _r.top]; };
    const p = new Map(); let pinchD = 0, ultimoToque = 0;
    cv.addEventListener("pointerdown", (e) => { try { cv.setPointerCapture(e.pointerId); } catch (x) {} p.set(e.pointerId, pt(e));
        if (p.size === 2) { const [a, b] = [...p.values()]; pinchD = Math.hypot(a[0] - b[0], a[1] - b[1]); }
        if (e.pointerType === "touch" && p.size === 1) { const ahora = performance.now(); if (ahora - ultimoToque < 300) { ceVistaReset(); ultimoToque = 0; } else ultimoToque = ahora; } });
    cv.addEventListener("pointermove", (e) => {
        if (!p.has(e.pointerId)) return;
        const ahora = performance.now(), gap = ceEsMovilUI() ? 32 : 12;
        if (ce._ptrLast && ahora - ce._ptrLast < gap) return; ce._ptrLast = ahora;
        const prev = p.get(e.pointerId), cur = pt(e); p.set(e.pointerId, cur); const v = ce.vista;
        if (p.size === 1) { v.x += cur[0] - prev[0]; v.y += cur[1] - prev[1]; ceVistaMarcar(); ceMarcarSucio(); cePedirFrame(); }
        else if (p.size === 2) { const [a, b] = [...p.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]); const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
            v.x += (cur[0] - prev[0]) / 2; v.y += (cur[1] - prev[1]) / 2; if (pinchD > 0 && d > 0) ceVistaZoomEn(mx, my, d / pinchD); pinchD = d; }
    }, { passive: true });
    const fin = (e) => { p.delete(e.pointerId); if (p.size < 2) pinchD = 0; };
    cv.addEventListener("pointerup", fin); cv.addEventListener("pointercancel", fin);
    cv.addEventListener("dblclick", () => ceVistaReset());
    cv.addEventListener("contextmenu", (e) => e.preventDefault());
    cv.addEventListener("wheel", (e) => { e.preventDefault(); const [x, y] = pt(e); ceVistaZoomEn(x, y, e.deltaY < 0 ? 1.12 : 1 / 1.12); }, { passive: false });
}

// ---------- V0.8.3 t32: Archivos → Descargar como… (.json con Focus / Zoom Camera y Camera Bop) ----------
// Sale un chart.json de V-Slice: las notas y los demás eventos del chart original + las cámaras tal como están
// en el editor. El JSON sirve directo en el juego o se puede reabrir con Nueva Cámara.
async function ceDescargarComo() {
    if (!ce.abierto || !ce.archivos) return ceToast("No hay proyecto abierto.");
    const base = String(ce.songId || ce.nombre || "camara").replace(/[\\/:*?"<>|\s]+/g, "-").toLowerCase();
    let nom = await (typeof gcdPedirTexto === "function" ? gcdPedirTexto("Nombre del archivo (se guarda como .json):", base + "-chart", "Descargar como") : Promise.resolve(prompt("Nombre del archivo (.json):", base + "-chart")));
    if (nom == null) return;
    nom = String(nom).trim().replace(/\.json$/i, "").replace(/[\\/:*?"<>|]+/g, "_").replace(/^\.+/, "");
    if (!nom) return ceToast("Escribe un nombre para el archivo.");
    let orig = null; try { orig = ce.archivos.chart ? await ceJSON(ce.archivos.chart) : null; } catch (e) { orig = null; }
    const limpio = (e) => { const v = e.v && typeof e.v === "object" ? JSON.parse(JSON.stringify(e.v)) : e.v; return { t: Math.round((+e.t || 0) * 1000) / 1000, e: e.e, v }; };
    const camaras = ce.eventos.filter(ceEsCam).map(limpio);
    const otros = orig && Array.isArray(orig.events) ? orig.events.filter((e) => e && !/^(FocusCamera|ZoomCamera|SetCameraBop)$/.test(e.e)) : ce.eventos.filter((e) => !ceEsCam(e)).map((e) => { const x = limpio(e); if (x.v && typeof x.v === "object" && Object.keys(x.v).length === 1 && "valor" in x.v) x.v = x.v.valor; return x; });
    const eventos = otros.concat(camaras).sort((a, b) => a.t - b.t);
    const out = orig && typeof orig === "object" ? { ...orig } : { version: "2.0.0", scrollSpeed: { [ce.dif || "normal"]: ce.speed || 1 }, notes: { [ce.dif || "normal"]: ce.notas.map((n) => ({ t: n.t, d: n.d, ...(n.l ? { l: n.l } : {}) })) } };
    out.events = eventos;
    out.generatedBy = "Slice GCD · Camera Editor (V0.9.0 B2)";
    out.gcdCamera = { song: ce.nombre || "", songId: ce.songId || "", bpm: ce.bpm, difficulty: ce.dif || "", focusCamera: camaras.filter((e) => e.e === "FocusCamera").length, zoomCamera: camaras.filter((e) => e.e === "ZoomCamera").length, cameraBop: camaras.filter((e) => e.e === "SetCameraBop").length };
    const blob = new Blob([JSON.stringify(out, null, 2)], { type: "application/json" }), archivo = nom + ".json";
    if (typeof descargarBlobGCD === "function") descargarBlobGCD(blob, archivo);
    else { const u = URL.createObjectURL(blob), a = document.createElement("a"); a.href = u; a.download = archivo; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 1500); }
    ceToast(`${typeof gcdT === "function" ? gcdT("Descargado") : "Descargado"} ${archivo} · ${out.gcdCamera.focusCamera} Focus · ${out.gcdCamera.zoomCamera} Zoom · ${out.gcdCamera.cameraBop} Bop`);
}

// ---------- Init ----------
(function ceInit() {
    const sync = () => { const p = document.getElementById("panel-cam"); document.body.classList.toggle("cam-editor-mode", !!(p && p.classList.contains("active"))); };
    document.addEventListener("click", (e) => { if (e.target.closest(".tab-btn")) setTimeout(sync, 0); });
    if (typeof window.switchTab === "function" && !window.switchTab._ce) { const o = window.switchTab; window.switchTab = function () { const r = o.apply(this, arguments); setTimeout(sync, 0); return r; }; window.switchTab._ce = true; }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => { ceRenderProyectos(); sync(); }); else { ceRenderProyectos(); sync(); }
})();

// ---------- Vista móvil (vertical, estilo CapCut) ----------
function ceEsMovil() { const ed = document.getElementById("cam-editor"); return !!(ed && ed.classList.contains("ce-movil")); }
function ceMovilAplicar() {
    const ed = document.getElementById("cam-editor"); if (!ed) return;
    const auto = window.innerHeight > window.innerWidth; // en PC horizontal nunca
    const on = auto && ce.movilModo !== false;
    ed.classList.toggle("ce-movil", on);
    Object.assign(CE_TL, on ? { cab: 92, regla: 34, alto: 58 } : { cab: 140, regla: 24, alto: 38 });
    const k = document.getElementById("ce-movil-k"); if (k) k.textContent = ce.movilModo === true ? "sí" : ce.movilModo === false ? "no" : "auto";
    const pb = document.getElementById("ce-play"); if (pb) pb.title = "Reproducir / pausar";
    window.dispatchEvent(new Event("resize"));
}
window.addEventListener("orientationchange", () => setTimeout(ceMovilAplicar, 200));
window.addEventListener("resize", () => { const ed = document.getElementById("cam-editor"); if (ed && ed.classList.contains("ce-movil") !== (window.innerHeight > window.innerWidth && ce.movilModo !== false)) ceMovilAplicar(); });
if (window.matchMedia) try { window.matchMedia("(orientation: portrait)").addEventListener("change", ceMovilAplicar); } catch (e) {}
