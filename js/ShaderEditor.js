/* V0.9.0 "Shader Editor X Style Editor" — Shader Editor (estilo Neón Rojo)
   Nuevo Shader: .json del stage → imágenes del stage (nombres exactos) → .json de personajes (opcional) → sprites → pantalla de carga → vista previa.
   Reutiliza el formato de V-Slice igual que el Camera Editor: aeNormalizarJson / aeClasificar / aeConstruir / aeFilasIniciales / aeDibujarFrame,
   normalizarImagenGCD (ASTC). Shaders oficiales de FNF V-Slice en Shaders/ (+ Shaders/shaders-bundle.js para abrir con doble clic / file://). */

const SHD_ROLES = [["bf", "player", "Player (bf)"], ["gf", "girlfriend", "Girlfriend (gf)"], ["dad", "opponent", "Oponente (dad)"]];
const SHD_POS = { bf: [989.5, 885], dad: [335, 885], gf: [751.5, 787] };
const SHD_Z = { bf: 300, dad: 200, gf: 100 };
const SHD_IMG_EXT = /\.(png|jpe?g|webp|astc|ktx2?|dds)$/i;
const SHD_SPR_EXT = /\.(png|xml|json|txt|astc|ktx2?|dds|jpe?g|webp)$/i;
const SHD_W = 1280, SHD_H = 720, SHD_BEAT = 600;
const shd = { abierto: false, raf: 0, t0: 0, arch: null, meta: null, st: null, pj: {}, hxc: null, shaders: [], gl: null, nombre: "", proyId: null };
let shdSet = null;

function shdEsc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
function shdToast(m) {
    let t = document.getElementById("shd-toast"); if (!t) { t = document.createElement("div"); t.id = "shd-toast"; document.body.appendChild(t); }
    t.textContent = m; t.classList.add("on"); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("on"), 3200);
}
function shdBase(n) { return String(n || "").replace(/\\/g, "/").split("/").pop().replace(/\.[^.]+$/, "").toLowerCase(); }
function shdRuta(ap) { return String(ap || "").replace(/^[a-z0-9_-]+:/i, "").replace(/\\/g, "/"); }
async function shdJSON(f) { return JSON.parse((await f.text()).replace(/^\uFEFF/, "")); }
function shdElegir(accept, multi, carpeta, cb) {
    const i = document.createElement("input"); i.type = "file"; if (accept) i.accept = accept; i.multiple = !!multi; if (carpeta) i.webkitdirectory = true; i.style.display = "none";
    document.body.appendChild(i); i.onchange = () => { const fs = [...i.files]; i.remove(); if (fs.length) cb(fs); }; i.click();
}
const shdFrame = () => new Promise((ok) => requestAnimationFrame(() => setTimeout(ok, 0)));

// ---------- Carpetas, subcarpetas y spritemaps (Animate Atlas / Sparrow / MultiSparrow) ----------
function shdRel(f) { return String(f._ruta || f.webkitRelativePath || f.name || "").replace(/\\/g, "/").replace(/^\/+/, ""); }
function shdRelSinExt(f) { return shdRel(f).replace(/\.[^./]+$/, "").toLowerCase(); }
function shdDir(f) { const r = shdRel(f); const i = r.lastIndexOf("/"); return i < 0 ? "" : r.slice(0, i); }
function shdEsImg(f) { return SHD_IMG_EXT.test(f.name); }
// "Si no hay imagen, hay ASTC": ordena para preferir .png/.jpg/.webp y dejar .astc/.ktx al final (mismo nombre base).
function shdPrefImg(fs) { return fs.slice().sort((a, b) => (/\.(astc|ktx2?|dds)$/i.test(a.name) ? 1 : 0) - (/\.(astc|ktx2?|dds)$/i.test(b.name) ? 1 : 0)); }
function shdEsAnimJson(f) { return /^animation\.json$/i.test(f.name); }
function shdEsSmapJson(f) { return /^spritemap.*\.json$/i.test(f.name); }
function shdEsAtlas(fs) { return fs.some(shdEsAnimJson) && fs.some((f) => shdEsSmapJson(f) || shdEsImg(f)); }
// Coincide el archivo (ruta relativa sin extensión) o alguna carpeta que lo contiene con el assetPath
function shdCoincide(rel, lim) {
    const r = rel.toLowerCase(), a = lim.toLowerCase();
    return r === a || r.endsWith("/" + a) || r.includes("/" + a + "/") || r.startsWith(a + "/");
}
// Archivos del atlas/spritemap dentro de la carpeta que corresponde al assetPath (o, si no hay ruta de carpetas, todos)
function shdCarpetaAtlas(fs, lim) {
    const grupos = new Map();
    fs.forEach((f) => { const d = shdDir(f); if (!grupos.has(d)) grupos.set(d, []); grupos.get(d).push(f); });
    const dirs = [...grupos.keys()];
    // carpetas que contienen Animation.json o spritemap
    const atlasDirs = dirs.filter((d) => shdEsAtlas(grupos.get(d)) || grupos.get(d).some((f) => /spritemap/i.test(f.name)));
    const base = lim.split("/").pop().toLowerCase();
    let d = atlasDirs.find((x) => shdCoincide(x.toLowerCase() + "/", lim)) || atlasDirs.find((x) => x.toLowerCase().split("/").pop() === base);
    if (d == null && atlasDirs.length === 1 && !dirs.some((x) => x)) d = atlasDirs[0];
    if (d == null && atlasDirs.length === 1 && fs.every((f) => !shdRel(f).includes("/") || shdDir(f) === atlasDirs[0] || shdDir(f).startsWith(atlasDirs[0] + "/"))) d = atlasDirs[0];
    if (d == null) return null;
    return fs.filter((f) => { const x = shdDir(f); return x === d || x.startsWith(d + "/"); });
}
function shdFormato(fs) {
    if (!fs || !fs.length) return "";
    if (shdEsAtlas(fs)) return "Animate Atlas / spritemap (" + fs.filter((f) => shdEsImg(f) && /spritemap/i.test(f.name)).length + " spritemap)";
    const xml = fs.filter((f) => /\.xml$/i.test(f.name)).length;
    if (xml > 1) return "MultiSparrow";
    if (xml) return "Sparrow";
    if (fs.some((f) => /\.txt$/i.test(f.name))) return "Packer";
    return fs.some(shdEsImg) ? "imagen" : "";
}
function shdAtlasFalta(fs) {
    const falta = [];
    if (!fs.some(shdEsAnimJson)) falta.push("Animation.json");
    if (!fs.some(shdEsSmapJson)) falta.push("spritemap.json");
    if (!fs.some((f) => shdEsImg(f) && /spritemap/i.test(f.name)) && !fs.some(shdEsImg)) falta.push("spritemap.png");
    return falta;
}
// Lee carpetas arrastradas (recursivo) y deja la ruta en _ruta
async function shdArchivosDeDrop(dt) {
    const out = [], items = [...(dt.items || [])];
    const entradas = items.map((it) => (it.webkitGetAsEntry ? it.webkitGetAsEntry() : null));
    if (!entradas.some((e) => e && e.isDirectory)) return [...(dt.files || [])];
    const leerArchivo = (en, ruta) => new Promise((ok) => en.file((f) => { try { Object.defineProperty(f, "_ruta", { value: ruta + f.name, configurable: true }); } catch (e) { f._ruta = ruta + f.name; } ok(f); }, () => ok(null)));
    const leerDir = async (en, ruta) => {
        const rd = en.createReader(); let lote;
        do { lote = await new Promise((ok) => rd.readEntries((x) => ok(x), () => ok([])));
            for (const e of lote) { if (e.isFile) { const f = await leerArchivo(e, ruta + en.name + "/"); if (f) out.push(f); } else if (e.isDirectory) await leerDir(e, ruta + en.name + "/"); } } while (lote.length);
    };
    for (let i = 0; i < entradas.length; i++) { const e = entradas[i];
        if (e && e.isDirectory) await leerDir(e, "");
        else { const f = items[i].getAsFile && items[i].getAsFile(); if (f) out.push(f); } }
    return out;
}

// ---------- Qué pide cada .json ----------
function shdEsperadasStage(d) {
    const out = [];
    (d.props || []).forEach((pr) => {
        const ap = String(pr.assetPath || ""); if (!ap || ap.charAt(0) === "#") return;
        const base = shdBase(shdRuta(ap)), anim = (pr.animations || []).length > 0, tipo = String(pr.animType || "sparrow").toLowerCase();
        const e = out.find((x) => x.base === base);
        if (e) { if (anim) { e.anim = true; e.tipo = tipo; } return; }
        out.push({ ap, base, anim, tipo, prop: pr.name || base });
    });
    return out;
}
function shdEstadoStage() {
    const fs = shdSet.stageImgs;
    return shdEsperadasStage(shdSet.stageData).map((e) => {
        const lim = shdRuta(e.ap), tipo = e.tipo;
        // 1) carpeta Animate Atlas / spritemap
        const carp = shdCarpetaAtlas(fs, lim);
        const quiereAtlas = tipo === "animateatlas" || (!e.anim ? false : false);
        if (carp && (quiereAtlas || !fs.some((f) => shdEsImg(f) && shdBase(f.name) === e.base && !/spritemap/i.test(f.name)))) {
            const falta = shdAtlasFalta(carp), carpeta = shdDir(carp.find(shdEsAnimJson) || carp[0]);
            return Object.assign({}, e, { atlas: carp, carpeta, formato: shdFormato(carp), falta, ok: !falta.length, usados: carp });
        }
        // 2) imagen (estática o Sparrow) por ruta relativa / carpeta / nombre
        const imgs = shdPrefImg(fs.filter(shdEsImg));
        const img = imgs.find((f) => shdCoincide(shdRelSinExt(f), lim)) || imgs.find((f) => shdBase(f.name) === e.base) ||
            imgs.find((f) => shdDir(f).toLowerCase().split("/").pop() === e.base && !/spritemap/i.test(f.name)) || null;
        const ext2 = e.anim && !quiereAtlas ? (tipo === "packer" ? "txt" : "xml") : null;
        let dat = null;
        if (ext2 && img) dat = fs.find((f) => f.name.toLowerCase().endsWith("." + ext2) && shdRelSinExt(f) === shdRelSinExt(img)) || null;
        if (ext2 && !dat) dat = fs.find((f) => f.name.toLowerCase().endsWith("." + ext2) && (shdCoincide(shdRelSinExt(f), lim) || shdBase(f.name) === e.base)) || null;
        const usados = [img, dat].filter(Boolean);
        return Object.assign({}, e, { img, dat, ext2, formato: img ? (dat ? (ext2 === "txt" ? "Packer" : "Sparrow") : "imagen") : "", usados, ok: !!img && (!ext2 || !!dat) });
    });
}
function shdRutasPj(d) { return [...new Set([d.assetPath].concat((d.animations || []).map((x) => x.assetPath)).filter(Boolean).map((p) => shdRuta(p)))]; }
function shdEstadoPj(k) {
    const c = shdSet.chars[k]; if (!c || !c.d) return null;
    const fs = c.sprites || [], d = c.d, rt = String(d.renderType || "sparrow").toLowerCase();
    let rutas = shdRutasPj(d); if (!rutas.length) rutas = [shdBase(c.file.name)];
    return rutas.map((p) => {
        const base = shdBase(p);
        if (rt === "animateatlas" || shdEsAtlas(fs)) {
            const carp = shdCarpetaAtlas(fs, p) || (shdEsAtlas(fs) && rutas.length === 1 ? fs : null);
            if (carp) { const falta = shdAtlasFalta(carp); return { nombre: p, atlas: true, formato: shdFormato(carp), carpeta: shdDir(carp.find(shdEsAnimJson) || carp[0]), archivos: carp, falta, ok: !falta.length }; }
            return { nombre: p, atlas: true, formato: "", carpeta: "", archivos: [], falta: ["carpeta con Animation.json + spritemap*.json + spritemap*.png"], ok: false };
        }
        const ext2 = rt === "packer" ? "txt" : "xml";
        const fp = shdPrefImg(fs);
        const img = fp.find((f) => shdEsImg(f) && shdBase(f.name) === base) || fp.find((f) => shdEsImg(f) && shdDir(f).toLowerCase().split("/").pop() === base) || null;
        const dat = fs.find((f) => f.name.toLowerCase().endsWith("." + ext2) && (shdBase(f.name) === base || shdDir(f).toLowerCase().split("/").pop() === base)) || null;
        const xmls = fs.filter((f) => /\.xml$/i.test(f.name)).length;
        const falta = [!img ? base + ".png" : "", !dat ? base + "." + ext2 : ""].filter(Boolean);
        return { nombre: p, atlas: false, formato: xmls > 1 ? "MultiSparrow" : (dat ? (ext2 === "txt" ? "Packer" : "Sparrow") : ""), archivos: fs, falta, ok: !falta.length };
    });
}
// ---------- Ventana "Nuevo Shader" ----------
function shdNuevo() {
    shdSet = { stageFile: null, stageData: null, stageImgs: [], chars: {} };
    let bg = document.getElementById("shd-setup"); if (bg) bg.remove();
    bg = document.createElement("div"); bg.id = "shd-setup"; bg.className = "shd-modal-bg";
    bg.innerHTML = '<div class="shd-modal" role="dialog" aria-label="Nuevo Shader">' +
        '<div class="shd-modal-h"><div><h2><i class="fa-solid fa-wand-magic-sparkles"></i> Nuevo Shader</h2><p>Asigna los archivos de tu stage de FNF V-Slice. Los pasos obligatorios no se pueden saltar.</p></div>' +
        '<button class="shd-x" data-a="cerrar" title="Cerrar"><i class="fa-solid fa-xmark"></i></button></div>' +
        '<div class="shd-modal-b" id="shd-setup-b"></div>' +
        '<div class="shd-modal-f"><span id="shd-setup-msg"></span><button class="sx-btn" data-a="cerrar">Cancelar</button>' +
        '<button class="sx-btn sx-pri" data-a="ok" disabled><i class="fa-solid fa-play"></i> Cargar Shader Editor</button></div></div>';
    document.body.appendChild(bg);
    bg.addEventListener("click", shdSetClick);
    bg.addEventListener("dragover", (e) => { const z = e.target.closest("[data-drop]"); if (!z) return; e.preventDefault(); z.classList.add("sobre"); });
    bg.addEventListener("dragleave", (e) => { const z = e.target.closest("[data-drop]"); if (z) z.classList.remove("sobre"); });
    bg.addEventListener("drop", async (e) => { const z = e.target.closest("[data-drop]"); if (!z) return; e.preventDefault(); e.stopPropagation(); z.classList.remove("sobre");
        const fs = await shdArchivosDeDrop(e.dataTransfer); if (!fs.length) return;
        if (z.dataset.drop === "stage") shdSetStageImgs(fs); else shdSetPjSprites(z.dataset.k, fs); });
    shdSetPintar();
}
function c0(k) { const c = shdSet.chars[k]; return String((c && c.d && c.d.renderType) || "sparrow").toLowerCase(); }
function shdLi(ok, txt) { return '<li class="' + (ok ? "ok" : "mal") + '"><i class="fa-solid ' + (ok ? "fa-circle-check" : "fa-circle-xmark") + '"></i> ' + txt + "</li>"; }
function shdSetPintar() {
    const b = document.getElementById("shd-setup-b"); if (!b) return;
    const S = shdSet, faltan = [];
    let h = '<section class="shd-sec' + (S.stageData ? " hecho" : "") + '"><h3><span class="shd-n">1</span> Agregar el .json de tu stage <span class="shd-obl">OBLIGATORIO</span></h3>' +
        '<div class="shd-btns"><button class="sx-btn" data-a="stage-json"><i class="fa-solid fa-file-code"></i> Elegir .json del stage</button></div>';
    if (S.stageData) h += '<ul class="shd-list">' + shdLi(true, "<b>" + shdEsc(S.stageFile.name) + "</b> · " + shdEsc(S.stageData.name || shdBase(S.stageFile.name)) + " · " + (S.stageData.props || []).length + " props") + "</ul>";
    else faltan.push("el .json del stage");
    h += "</section>";
    if (S.stageData) {
        const est = shdEstadoStage(), okAll = est.every((e) => e.ok);
        h += '<section class="shd-sec' + (okAll ? " hecho" : "") + '"><h3><span class="shd-n">2</span> Agregar las imágenes del stage <span class="shd-obl">OBLIGATORIO</span></h3>' +
            '<p class="shd-small">Los nombres deben coincidir exactamente con los que pide el .json (assetPath). También valen carpetas y subcarpetas con sprites Sparrow o spritemaps (Animate Atlas). Puedes arrastrar archivos o carpetas aquí.</p>' +
            '<div class="shd-drop" data-drop="stage"><div class="shd-btns"><button class="sx-btn" data-a="stage-img"><i class="fa-solid fa-images"></i> Elegir imágenes</button><button class="sx-btn" data-a="stage-dir"><i class="fa-solid fa-folder-open"></i> Carpeta (con subcarpetas)</button></div><p class="shd-drop-t"><i class="fa-solid fa-hand-pointer"></i> o arrastra aquí archivos o carpetas</p></div>' +
            '<ul class="shd-list">' + (est.length ? est.map((e) => shdLi(e.ok, e.atlas ? "<b>" + shdEsc(e.carpeta || e.base) + "/</b> <small>" + shdEsc(e.formato || "Animate Atlas / spritemap") + " · " + e.atlas.length + " archivos</small> <small>(" + shdEsc(e.ap) + ")</small>" + (e.ok ? "" : " <em>falta " + e.falta.map(shdEsc).join(", ") + "</em>") : "<b>" + shdEsc(e.base) + ".png</b>" + (e.ext2 ? " + <b>" + shdEsc(e.base) + "." + e.ext2 + "</b>" : "") + ' <small>(' + shdEsc(e.ap) + ")</small>" +
                (e.ok ? "" : ' <em>falta ' + [!e.img ? e.base + ".png" : "", e.ext2 && !e.dat ? e.base + "." + e.ext2 : ""].filter(Boolean).map(shdEsc).join(" y ") + "</em>"))).join("") : '<li class="ok">Este stage no pide imágenes.</li>') + "</ul>";
        const usados = new Set(); est.forEach((e) => (e.usados || []).forEach((f) => usados.add(f)));
        const sobran = S.stageImgs.filter((f) => !usados.has(f));
        if (sobran.length) h += '<p class="shd-aviso"><i class="fa-solid fa-triangle-exclamation"></i> No coinciden con el .json (se ignoran): ' + sobran.slice(0, 12).map((f) => shdEsc(f.name)).join(", ") + (sobran.length > 12 ? "…" : "") + "</p>";
        h += "</section>";
        if (!okAll) faltan.push("imágenes del stage (" + est.filter((e) => !e.ok).length + ")");
    }
    h += '<section class="shd-sec"><h3><span class="shd-n">3</span> Agregar .json de los personajes <span class="shd-opt">OPCIONAL</span></h3><div class="shd-pjs">';
    SHD_ROLES.forEach(([k, , nom]) => { const c = S.chars[k];
        h += '<div class="shd-pj"><b>' + nom + "</b>" + (c ? '<span class="shd-file"><i class="fa-solid fa-file-code"></i> ' + shdEsc(c.file.name) + ' <small>' + shdEsc(c.d.name || "") + " · " + shdEsc(c.d.renderType || "sparrow") + "</small></span>" : "") +
            '<div class="shd-btns"><button class="sx-btn mini" data-a="pj-json" data-k="' + k + '"><i class="fa-solid fa-file-code"></i> ' + (c ? "Cambiar" : "Elegir .json") + "</button>" +
            (c ? '<button class="sx-btn mini" data-a="pj-quitar" data-k="' + k + '" title="Quitar"><i class="fa-solid fa-trash"></i></button>' : "") + "</div></div>"; });
    h += "</div></section>";
    const conPj = SHD_ROLES.filter(([k]) => S.chars[k]);
    if (conPj.length) {
        h += '<section class="shd-sec"><h3><span class="shd-n">4</span> Agregar sprites de los personajes <span class="shd-obl">OBLIGATORIO</span></h3><p class="shd-small">Solo de los personajes cuyo .json agregaste. Los nombres deben coincidir con el assetPath del .json.</p><div class="shd-pjs">';
        conPj.forEach(([k, , nom]) => { const est = shdEstadoPj(k) || [], ok = est.length && est.every((e) => e.ok);
            if (!ok) faltan.push("sprites de " + k);
            h += '<div class="shd-pj"><b>' + nom + '</b><div class="shd-btns"><button class="sx-btn mini" data-a="pj-spr" data-k="' + k + '"><i class="fa-solid fa-images"></i> Elegir sprites</button><button class="sx-btn mini" data-a="pj-dir" data-k="' + k + '"><i class="fa-solid fa-folder-open"></i> Carpeta (con subcarpetas)</button></div><div class="shd-drop shd-drop-pj" data-drop="pj" data-k="' + k + '"><p class="shd-drop-t"><i class="fa-solid fa-hand-pointer"></i> o arrastra aquí archivos o carpetas</p></div>' +
                '<ul class="shd-list">' + est.map((e) => shdLi(e.ok, (e.atlas ? "<b>" + shdEsc(e.carpeta || e.nombre) + "/</b> <small>" + shdEsc(e.formato || "Animate Atlas / spritemap") + (e.archivos.length ? " · " + e.archivos.length + " archivos" : "") + "</small>" : (e.formato ? "<small>" + shdEsc(e.formato) + "</small> " : "") + shdEsc(shdBase(e.nombre)) + ".png + " + shdEsc(shdBase(e.nombre)) + (c0(k) === "packer" ? ".txt" : ".xml")) + ' <small>(' + shdEsc(e.nombre) + ")</small>" + (e.ok ? "" : " <em>falta " + e.falta.map(shdEsc).join(", ") + "</em>"))).join("") + "</ul></div>"; });
        h += "</div></section>";
    }
    b.innerHTML = h;
    const okB = document.querySelector('#shd-setup [data-a="ok"]'), msg = document.getElementById("shd-setup-msg");
    okB.disabled = faltan.length > 0; msg.textContent = faltan.length ? "Falta: " + faltan.join(", ") : "Todo listo.";
    msg.className = faltan.length ? "mal" : "ok";
}
function shdSetClick(e) {
    const b = e.target.closest("[data-a]"); if (!b) return; const a = b.dataset.a, k = b.dataset.k;
    if (a === "cerrar") return document.getElementById("shd-setup").remove();
    if (a === "stage-json") return shdElegir(".json,application/json", false, false, (fs) => shdSetStageJson(fs[0]));
    if (a === "stage-img" || a === "stage-dir") return shdElegir(".png,.jpg,.jpeg,.webp,.astc,.ktx,.ktx2,.dds,.xml,.txt,.json,image/*", true, a === "stage-dir", shdSetStageImgs);
    if (a === "pj-json") return shdElegir(".json,application/json", false, false, (fs) => shdSetPjJson(k, fs[0]));
    if (a === "pj-quitar") { delete shdSet.chars[k]; return shdSetPintar(); }
    if (a === "pj-spr" || a === "pj-dir") return shdElegir(a === "pj-spr" ? ".png,.xml,.json,.txt,.astc,.ktx,.ktx2,.dds,.jpg,.jpeg,.webp,image/*" : "", true, a === "pj-dir", (fs) => shdSetPjSprites(k, fs));
    if (a === "ok") return shdSetAbrir();
}
async function shdSetStageJson(f) {
    let d; try { d = await shdJSON(f); } catch (e) { return shdToast("JSON inválido: " + f.name); }
    if (!d || (!Array.isArray(d.props) && !d.characters)) return shdToast("Ese .json no parece un stage de FNF V-Slice.");
    shdSet.stageFile = f; shdSet.stageData = d; shdSetPintar();
}
function shdSetStageImgs(fs) {
    const val = fs.filter((f) => SHD_IMG_EXT.test(f.name) || /\.(xml|txt|json)$/i.test(f.name));
    if (!val.length) return shdToast("No hay imágenes, sprites ni spritemaps en lo que elegiste.");
    const m = new Map(shdSet.stageImgs.map((f) => [shdRel(f).toLowerCase(), f])); val.forEach((f) => m.set(shdRel(f).toLowerCase(), f));
    shdSet.stageImgs = [...m.values()]; shdSetPintar();
}
async function shdSetPjJson(k, f) {
    let d; try { d = aeNormalizarJson(await shdJSON(f)); } catch (e) { return shdToast(f.name + ": " + (e.message || "JSON inválido.")); }
    shdSet.chars[k] = { file: f, d, sprites: [] }; shdSetPintar();
}
function shdSetPjSprites(k, fs) {
    const c = shdSet.chars[k]; if (!c) return;
    const val = fs.filter((f) => SHD_SPR_EXT.test(f.name)); if (!val.length) return shdToast("No hay sprites en lo que elegiste.");
    const m = new Map(c.sprites.map((f) => [(f.webkitRelativePath || f.name).toLowerCase(), f])); val.forEach((f) => m.set((f.webkitRelativePath || f.name).toLowerCase(), f));
    c.sprites = [...m.values()]; shdSetPintar();
}
async function shdSetAbrir() {
    const S = shdSet, est = shdEstadoStage();
    const imgs = []; est.forEach((e) => (e.usados || []).forEach((f) => { if (!imgs.includes(f)) imgs.push(f); }));
    const chars = {}; SHD_ROLES.forEach(([k]) => { const c = S.chars[k]; if (c) chars[k] = { json: c.file, sprites: c.sprites.slice() }; });
    const arch = { stage: { json: S.stageFile, imgs }, chars, hxc: null };
    document.getElementById("shd-setup").remove();
    await shdCargarProyecto(arch, {});
}

// ---------- Pantalla de carga ----------
function shdCarga(on, txt, p) {
    let c = document.getElementById("shd-carga");
    if (!on) { if (c) c.remove(); return; }
    if (!c) { c = document.createElement("div"); c.id = "shd-carga"; c.className = "shd-carga";
        c.innerHTML = '<div class="shd-carga-caja"><div class="shd-carga-ring"><i class="fa-solid fa-wand-magic-sparkles"></i></div><h2>CARGANDO SHADER EDITOR</h2>' +
            '<p>Espera un momento: se están procesando los .json, las imágenes, los sprites y sus posiciones.</p><div class="shd-carga-bar"><i id="shd-carga-bar"></i></div><small id="shd-carga-txt"></small></div>';
        document.body.appendChild(c); }
    document.getElementById("shd-carga-txt").textContent = txt || "";
    if (p != null) document.getElementById("shd-carga-bar").style.width = Math.round(Math.max(0, Math.min(1, p)) * 100) + "%";
}
async function shdCargarImagen(f) {
    try { const b = typeof normalizarImagenGCD === "function" ? await normalizarImagenGCD(f) : f;
        return await new Promise((ok) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = URL.createObjectURL(b); });
    } catch (e) { console.warn("Shader Editor imagen", f && f.name, e); return null; }
}
async function shdArmarPj(rol, files, jsonFile) {
    let d = aeNormalizarJson(await shdJSON(jsonFile));
    const fmt0 = aeImp.formato; aeImp.formato = "auto"; let r; try { r = await aeClasificar(files); } finally { aeImp.formato = fmt0; }
    if (!r.fuentes.length) throw new Error(((r.log || []).filter((x) => x[0] === "mal").map((x) => x[1]).join(" · ")) || "No se reconocieron los sprites.");
    const filas = typeof ceFilasDeFuentes === "function" ? ceFilasDeFuentes(r.fuentes, d) : aeFilasIniciales(aePrefijos(r.fuentes), d);
    const pj = aeConstruir(r.fuentes, filas, d.name || rol, d.scale || 1);
    d = JSON.parse(JSON.stringify(d)); if (rol === "player") d.flipX = !d.flipX;
    return { d, pj };
}
async function shdCargarProyecto(arch, op) {
    op = op || {};
    shdCarga(true, "Leyendo el .json del stage…", 0); await shdFrame();
    try {
        const d = await shdJSON(arch.stage.json), imgs = arch.stage.imgs || [];
        const props = [], metaProps = [], pasos = (d.props || []).length + SHD_ROLES.length + 1; let hecho = 0;
        for (const pr of (d.props || [])) {
            shdCarga(true, "Stage: " + (pr.name || pr.assetPath || "prop"), ++hecho / pasos); await shdFrame();
            const ap = String(pr.assetPath || ""); if (!ap) continue;
            const mp = { name: pr.name || "", assetPath: ap, position: pr.position || [0, 0], zIndex: pr.zIndex ?? 0, scale: pr.scale ?? 1, scroll: pr.scroll || [1, 1], animado: (pr.animations || []).length > 0, archivo: null, datos: null };
            metaProps.push(mp);
            if (ap.charAt(0) === "#") { props.push({ pr, color: ap }); mp.archivo = "(color " + ap + ")"; continue; }
            const lim = shdRuta(ap), base = shdBase(lim);
            const carp = shdCarpetaAtlas(imgs, lim);
            const imgsP = shdPrefImg(imgs);
            const imgSuelta = imgsP.find((f) => shdEsImg(f) && !/spritemap/i.test(f.name) && shdCoincide(shdRelSinExt(f), lim)) || imgsP.find((f) => shdEsImg(f) && !/spritemap/i.test(f.name) && shdBase(f.name) === base);
            if (carp && (String(pr.animType || "").toLowerCase() === "animateatlas" || !imgSuelta)) {
                mp.formato = shdFormato(carp); mp.carpeta = shdDir(carp.find(shdEsAnimJson) || carp[0]); mp.archivos = carp.map(shdRel);
                mp.archivo = (mp.carpeta || base) + "/";
                try { const fmt0 = aeImp.formato; aeImp.formato = "auto"; let cl; try { cl = await aeClasificar(carp); } finally { aeImp.formato = fmt0; }
                    if (cl.fuentes.length) { const prefA = aePrefijos(cl.fuentes); let filasA = aeFilasIniciales(prefA, { animations: pr.animations || [] });
                        // etiquetas de Animate distinguen mayúsculas: si el prefijo del .json no coincide, se busca sin distinguirlas
                        filasA = filasA.map((r) => { if (prefA.some((x) => x.prefijo === r.prefijo)) return r; const g = prefA.find((x) => x.prefijo.toLowerCase() === String(r.prefijo || "").toLowerCase()) || prefA.find((x) => x.prefijo.toLowerCase() === String(r.nombre || "").toLowerCase()); return g ? Object.assign({}, r, { prefijo: g.prefijo, fuente: g.fuente, tipo: g.tipo || r.tipo }) : r; });
                        if (!filasA.some((r) => r.prefijo && prefA.some((x) => x.prefijo === r.prefijo))) filasA = prefA.map((x, i) => ({ nombre: i === 0 ? "idle" : x.prefijo, prefijo: x.prefijo, fuente: x.fuente, fps: 24, loop: true, off: [0, 0], indices: "", tipo: x.tipo || "" }));
                        const pj = aeConstruir(cl.fuentes, filasA, pr.name || base, 1), an = pj.anims;
                        const a0 = an[pr.startingAnimation] || an.idle || an[((pr.animations || [])[0] || {}).name] || Object.values(an)[0];
                        if (a0) { const lista = (pr.animations || []).map((x) => an[x.name]).filter(Boolean); props.push({ pr, pj, a0, lista: lista.length ? lista : [a0] }); continue; } }
                    console.warn("Shader Editor atlas sin animación", ap);
                } catch (e) { console.warn("Shader Editor prop atlas", ap, e); }
                continue;
            }
            const fImg = imgSuelta || imgsP.find((f) => shdEsImg(f) && shdDir(f).toLowerCase().split("/").pop() === base); if (!fImg) continue;
            const fDat = imgs.find((f) => /\.(xml|txt)$/i.test(f.name) && shdRelSinExt(f) === shdRelSinExt(fImg)) || imgs.find((f) => /\.(xml|txt)$/i.test(f.name) && shdBase(f.name) === base);
            mp.archivo = shdRel(fImg); mp.datos = fDat ? shdRel(fDat) : null; mp.carpeta = shdDir(fImg); mp.formato = fDat ? (/\.txt$/i.test(fDat.name) ? "Packer" : "Sparrow") : "imagen";
            if (mp.animado && fDat && /\.xml$/i.test(fDat.name)) {
                try { const fmt0 = aeImp.formato; aeImp.formato = "auto"; let cl; try { cl = await aeClasificar([fImg, fDat]); } finally { aeImp.formato = fmt0; }
                    if (cl.fuentes.length) { const pj = aeConstruir(cl.fuentes, aeFilasIniciales([], { animations: pr.animations }), pr.name || base, 1), an = pj.anims;
                        const a0 = an[pr.startingAnimation] || an.idle || an[(pr.animations[0] || {}).name] || Object.values(an)[0]; if (a0) { props.push({ pr, pj, a0 }); continue; } }
                } catch (e) { console.warn("Shader Editor prop animado", ap, e); }
            }
            const img = await shdCargarImagen(fImg); if (img) props.push({ pr, img });
        }
        const pj = {}, metaPj = {};
        for (const [k, rol] of SHD_ROLES) {
            shdCarga(true, "Personaje: " + k, ++hecho / pasos); await shdFrame();
            const c = arch.chars && arch.chars[k];
            if (!c || !c.json) {
                // sin personaje cargado: dad / bf / gf por defecto (FNF V-Slice) en las posiciones del stage
                try { pj[k] = await shdPjDefecto(k, rol); const dd = pj[k].d;
                    metaPj[k] = { json: "(por defecto)", nombre: (dd.name || k) + " · FNF V-Slice", renderType: dd.renderType || "animateatlas", assetPath: dd.assetPath || "characters/" + k, scale: dd.scale ?? 1, sprites: [], formato: "Animate Atlas (incluido)", carpetas: [], defecto: true };
                } catch (e) { console.warn("Shader Editor personaje por defecto", k, e); pj[k] = { d: { name: k, scale: 1 }, pj: null, silueta: true };
                    metaPj[k] = { json: "(por defecto)", nombre: k + " (silueta)", renderType: "silueta", assetPath: "", scale: 1, sprites: [], formato: "", carpetas: [], defecto: true }; }
                continue;
            }
            try { pj[k] = await shdArmarPj(rol, c.sprites || [], c.json);
                metaPj[k] = { json: c.json.name, nombre: pj[k].d.name || "", renderType: pj[k].d.renderType || pj[k].pj.renderType || "sparrow", assetPath: pj[k].d.assetPath || "", scale: pj[k].d.scale ?? 1, sprites: (c.sprites || []).map(shdRel), formato: shdFormato(c.sprites || []), carpetas: [...new Set((c.sprites || []).map(shdDir).filter(Boolean))] };
            } catch (e) { console.warn("Shader Editor personaje", k, e); shdToast("No se pudo cargar " + k + ": " + (e.message || e)); }
        }
        shdCarga(true, "Posiciones de stage y personajes…", ++hecho / pasos); await shdFrame();
        const ch = d.characters || {}, pos = {}, z = {}, sc = {}, cam = {};
        SHD_ROLES.forEach(([k]) => { const c = ch[k] || {}; pos[k] = c.position || SHD_POS[k]; z[k] = c.zIndex ?? SHD_Z[k]; sc[k] = c.scale ?? 1; cam[k] = c.cameraOffsets || [0, 0]; });
        shd.st = { d, props, pos, z, sc, cam, zoom: d.cameraZoom ?? 1 };
        shd.pj = pj; shd.arch = arch; shd.proyId = op.id || null;
        shd.nombre = op.nombre || d.name || shdBase(arch.stage.json.name);
        shd.meta = { stage: { archivo: arch.stage.json.name, id: String(arch.stage.json.name || "").replace(/\\/g, "/").split("/").pop().replace(/\.[^.]+$/, ""), nombre: d.name || "", zoom: d.cameraZoom ?? 1, props: metaProps, characters: ch }, personajes: metaPj };
        shd.hxc = null; shd.shaders = []; shd.pal = Object.assign({}, SHD_PAL_DEF, arch.paleta || {}); shd.efx = arch.efectos ? JSON.parse(JSON.stringify(arch.efectos)) : null; shd.efxSh = null; shd.efxG = {}; shd.imp = []; shd.fnfSh = {}; shd.fnf = JSON.parse(JSON.stringify(arch.fnf || { sel: "AdjustColorShader", act: {} }));
        shdCarga(false);
        shdAbrir();
        shd.imp = (arch.frags || []).map((f) => shdNuevoFragImp(f.name, f.text, f));
        if (arch.hxc && arch.hxc.text != null) await shdAplicarHxc(arch.hxc.name, arch.hxc.text, true);
        for (const k of Object.keys(shdFnfEstado().act)) { if (SHD_FNF[k]) await shdFnfShader(k); else delete shd.fnf.act[k]; }
        if (shd.pal.on) shdPalCambio(); else shdEfxCambio();
        shdPanel(); shdPintarArchivos();
    } catch (e) {
        console.warn(e); shdCarga(false); shdToast("Error al cargar: " + (e.message || e));
    }
}

// ---------- Editor ----------
function shdPlantilla() {
    return '<div class="sx-menubar">' +
        '<span class="sx-logo-m"><i class="fa-solid fa-wand-magic-sparkles"></i> SHADER EDITOR</span>' +
        '<div class="sx-menu"><button class="sx-menu-btn">Archivo</button><div class="sx-drop">' +
        '<button data-c="guardar"><i class="fa-solid fa-floppy-disk"></i> Guardar <span class="k">Ctrl+S</span></button>' +
        '<button data-c="archivar"><i class="fa-solid fa-box-archive"></i> Archivar</button>' +
        '<button data-c="importar-hxc"><i class="fa-solid fa-file-import"></i> Importar .hxc</button>' +
        '<button data-c="importar-frag"><i class="fa-solid fa-file-code"></i> Importar .frag</button>' +
        '<button data-c="agregar-frag"><i class="fa-solid fa-plus"></i> Agregar otra ventana .frag</button><hr>' +
        '<button data-c="salir"><i class="fa-solid fa-right-from-bracket"></i> Salir</button></div></div>' +
        '<div class="sx-menu"><button class="sx-menu-btn">Vista</button><div class="sx-drop">' +
        '<button data-c="ver-hxc"><i class="fa-solid fa-file-lines"></i> Vista previa de .hxc</button>' +
        '<button data-c="ver-frag"><i class="fa-solid fa-file-code"></i> Vista previa de .frag</button></div></div>' +
        '<span class="sx-title" id="sx-title"></span>' +
        '<button class="sx-btn mini sx-back" data-c="salir" title="Volver al menú principal"><i class="fa-solid fa-arrow-left"></i> <span>Volver</span></button></div>' +
        '<div class="sx-main">' +
        '<section class="sx-panel sx-preview"><div class="sx-ph"><span><i class="fa-solid fa-display"></i> Vista previa del stage</span><span class="sx-res" id="sx-info"></span></div>' +
        '<div class="sx-stage" id="sx-stage"><canvas id="sx-cv" width="' + SHD_W + '" height="' + SHD_H + '"></canvas><canvas id="sx-gl" width="' + SHD_W + '" height="' + SHD_H + '" hidden></canvas></div></section>' +
        '<aside class="sx-panel sx-pal"><div class="sx-ph"><span><i class="fa-solid fa-palette"></i> Shader Editor</span></div><div class="sx-pal-b" id="sx-pal-b"></div></aside>' +
        '<aside class="sx-panel sx-files"><div class="sx-ph"><span><i class="fa-solid fa-folder-tree"></i> Archivos asignados</span></div><div class="sx-files-b" id="sx-files"></div></aside>' +
        "</div>";
}
function shdAbrir() {
    let ed = document.getElementById("shd-editor");
    if (!ed) { ed = document.createElement("div"); ed.id = "shd-editor"; ed.className = "shd-editor"; ed.innerHTML = shdPlantilla(); document.body.appendChild(ed); shdEventos(ed); }
    ed.querySelectorAll(".sx-win").forEach((w) => w.remove());
    ed.hidden = false; shd.abierto = true; document.body.classList.add("shd-abierto");
    document.getElementById("sx-title").textContent = shd.nombre || "";
    shdPintarArchivos(); shdPanel(); shd.t0 = performance.now();
    cancelAnimationFrame(shd.raf); shd.raf = requestAnimationFrame(shdBucle);
}
function shdCerrar() {
    const ed = document.getElementById("shd-editor"); if (ed) ed.hidden = true;
    shd.abierto = false; document.body.classList.remove("shd-abierto"); cancelAnimationFrame(shd.raf); shd.raf = 0;
    if (typeof window.switchTab === "function") window.switchTab("shd");
    shdRenderProyectos();
}
function shdCmd(c) {
    if (c === "guardar") return shdGuardarModal();
    if (c === "archivar") return shdArchivar();
    if (c === "importar-hxc") return shdElegir(".hxc,.hx,.txt", false, false, async (fs) => { const f = fs[0]; try { await shdAplicarHxc(f.name, await f.text()); } catch (e) { console.warn(e); shdToast("No se pudo importar: " + (e.message || e)); } });
    if (c === "importar-frag") return shdElegir(".frag,.glsl,.fs,.fsh,.txt", true, false, (fs) => shdImportarFrag(fs).catch((e) => { console.warn(e); shdToast("No se pudo importar el .frag: " + (e.message || e)); }));
    if (c === "agregar-frag") return shdVentana("frag", true);
    if (c === "salir") return shdCerrar();
    if (c === "ver-hxc") return shdVentana("hxc");
    if (c === "ver-frag") return shdVentana("frag");
}
function shdEventos(ed) {
    ed.addEventListener("click", (e) => {
        const mb = e.target.closest(".sx-menu-btn"), cerrar = () => ed.querySelectorAll(".sx-menu").forEach((x) => x.classList.remove("open"));
        if (mb) { const m = mb.parentElement, ab = m.classList.contains("open"); cerrar(); if (!ab) m.classList.add("open"); return; }
        const wc = e.target.closest("[data-w]"); if (wc) { const w = wc.closest(".sx-win"); if (wc.dataset.w === "cerrar") w.remove(); else if (wc.dataset.w === "min") shdMinToggle(w); else if (wc.dataset.w === "max") shdMaxToggle(w); return; }
        const c = e.target.closest("[data-c]"); cerrar(); if (c) shdCmd(c.dataset.c);
    });
    ed.addEventListener("change", (e) => { const s = e.target.closest(".sx-win select"); if (s) shdVentanaPintar(s.closest(".sx-win"), +s.value); });
    document.addEventListener("keydown", (e) => {
        if (!shd.abierto) return;
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); shdCmd("guardar"); }
        else if (e.key === "Escape") { ed.querySelectorAll(".sx-menu").forEach((x) => x.classList.remove("open")); const ws = [...ed.querySelectorAll(".sx-win")].sort((a, b) => (+b.style.zIndex || 0) - (+a.style.zIndex || 0)); if (ws[0]) ws[0].remove(); }
    });
    shdPalEventos(ed);
    shdPanelEventos(ed);
}

// ---------- Apartado "Archivos asignados" ----------
function shdPintarArchivos() {
    const b = document.getElementById("sx-files"), m = shd.meta; if (!b || !m) return;
    let h = '<div class="sx-fgrp"><h4><i class="fa-solid fa-file-code"></i> Stage</h4><ul><li><b>' + shdEsc(m.stage.archivo) + "</b><small>" + shdEsc(m.stage.nombre || m.stage.id) + " · zoom " + shdEsc(m.stage.zoom) + " · " + m.stage.props.length + " props</small></li></ul></div>";
    h += '<div class="sx-fgrp"><h4><i class="fa-solid fa-images"></i> Imágenes del stage</h4><ul>' + (m.stage.props.length ? m.stage.props.map((p) =>
        '<li class="' + (p.archivo ? "" : "falta") + '"><b>' + shdEsc(p.archivo || "sin imagen") + (p.datos ? " + " + shdEsc(p.datos) : "") + "</b>" + (p.formato ? "<small>" + shdEsc(p.formato) + (p.carpeta ? " · carpeta " + shdEsc(p.carpeta) + "/" : "") + "</small>" : "") + (p.archivos && p.archivos.length ? "<small>" + p.archivos.map(shdEsc).join(", ") + "</small>" : "") + "<small>" + shdEsc(p.name ? p.name + " · " : "") + shdEsc(p.assetPath) + " · pos [" + shdEsc((p.position || []).join(", ")) + "] · z " + shdEsc(p.zIndex) + "</small></li>").join("") : "<li><small>Sin props.</small></li>") + "</ul></div>";
    h += '<div class="sx-fgrp"><h4><i class="fa-solid fa-users"></i> Personajes</h4><ul>';
    const ks = Object.keys(m.personajes);
    h += ks.length ? ks.map((k) => { const p = m.personajes[k], pos = shd.st.pos[k] || [];
        return "<li><b>" + shdEsc(k) + ": " + shdEsc(p.json) + "</b><small>" + shdEsc(p.nombre) + " · " + shdEsc(p.renderType) + " · " + shdEsc(p.assetPath) + " · pos [" + shdEsc(pos.join(", ")) + "]</small><small>" + (p.formato ? shdEsc(p.formato) + " · " : "") + (p.carpetas && p.carpetas.length ? "carpetas: " + p.carpetas.map((x) => shdEsc(x) + "/").join(", ") : "") + "</small><small>" + p.sprites.map(shdEsc).join(", ") + "</small></li>"; }).join("") : "<li><small>Sin personajes (opcional).</small></li>";
    h += "</ul></div>";
    if (shd.hxc) {
        h += '<div class="sx-fgrp"><h4><i class="fa-solid fa-file-lines"></i> .hxc importado</h4><ul><li><b>' + shdEsc(shd.hxc.nombre) + "</b><small>" + (shd.shaders.length ? shd.shaders.length + " shader(s) detectado(s)" : "Sin shaders") + "</small></li>" +
            shd.shaders.map((s) => '<li class="' + (s.prog && !s.plano ? "" : "falta") + '"><b><i class="fa-solid ' + (s.prog && !s.plano ? "fa-circle-check" : "fa-circle-xmark") + '"></i> ' + shdEsc(s.clase) + (s.var ? " (" + shdEsc(s.var) + ")" : "") + ' <span class="sx-obj">' + shdObjetivo(s) + "</span></b><small>" + (s.fragNom ? shdEsc(s.fragNom) + ".frag" + (s.oficial ? " · FNF V-Slice" : "") : "sin .frag") + (s.error ? " · " + shdEsc(s.error.split("\n")[0]) : "") + "</small></li>").join("") + "</ul></div>";
    }
    const fa = shdFnfActivos(); if (fa.length) h += '<div class="sx-fgrp"><h4><i class="fa-solid fa-wand-magic-sparkles"></i> Shaders FNF V-Slice</h4><ul>' + fa.map((s) => { const et = shdEstadoTxt(s); return '<li class="' + (et[0] === "ok" ? "" : "falta") + '"><b>' + shdEsc(SHD_FNF[s.clase].nombre) + ' <span class="sx-obj">' + shdDestTxt(shdFnfDest(s.clase)) + "</span></b><small>" + shdEsc(s.fragNom) + ".frag · " + shdEsc(et[1]) + "</small></li>"; }).join("") + "</ul></div>";
    const imp = shd.imp;
    if (imp.length) h += '<div class="sx-fgrp"><h4><i class="fa-solid fa-file-code"></i> .frag importados</h4><ul>' + imp.map((s) => '<li class="' + (s.prog && !s.plano ? "" : "falta") + '"><b><i class="fa-solid ' + (s.prog && !s.plano ? "fa-circle-check" : "fa-circle-xmark") + '"></i> ' + shdEsc(s.fragNom) + '.frag <span class="sx-obj">' + shdDestTxt(shdImpDest(s)) + "</span></b><small>" + shdEsc(shdEstadoTxt(s)[1]) + "</small></li>").join("") + "</ul></div>";
    const efl = shdEfxLista(); if (efl.length) h += '<div class="sx-fgrp"><h4><i class="fa-solid fa-bolt"></i> Efectos .frag</h4><ul>' + efl.map((ef) => '<li class="' + (ef.prog ? "" : "falta") + '"><b>' + shdEsc(ef.fragNom) + '.frag <span class="sx-obj">' + shdDestTxt(ef.dest) + "</span></b><small>" + ef.ids.map((id) => shdEsc(shdEfxDef(id).nombre)).join(" + ") + "</small></li>").join("") + "</ul></div>";
    b.innerHTML = h;
    const inf = document.getElementById("sx-info"); if (inf) { const d = (shdActivos().some((s) => !s.plano) ? ["escena"] : []).concat(["bf", "gf", "dad"].filter((k) => shdPjFx(k).length)); inf.textContent = d.length ? "Shaders → " + shdDestTxt(d) : ""; }
}

// ---------- Vista previa del stage (mismo formato de coordenadas que V-Slice / Camera Editor) ----------
function shdGeo(k) {
    const st = shd.st, e = shd.pj[k], d = e && e.d, pj = e && e.pj, pos = st.pos[k] || SHD_POS[k];
    const S = ((d && d.scale) || 1) * (st.sc[k] || 1), b = pj ? pj.bounds : { minX: 0, minY: 0, maxX: 300, maxY: 420 };
    const w = (b.maxX - b.minX) * S, h = (b.maxY - b.minY) * S, go = (d && d.offsets) || [0, 0];
    const x = pos[0] - w / 2 + go[0] * S, y = pos[1] - h + go[1] * S, co = (d && d.cameraOffsets) || [0, 0], so = st.cam[k] || [0, 0]; // V-Slice: Bopper.getScreenPosition resta (animOffsets - globalOffsets) * scale
    return { x, y, w, h, S, b, fx: x + w / 2 + co[0] + so[0], fy: y + h / 2 + co[1] + so[1] };
}
function shdAnimPj(k, t) {
    const e = shd.pj[k]; if (!e || !e.pj) return null; const an = e.pj.anims;
    if (an.danceLeft && an.danceRight) { const n = Math.floor(t / SHD_BEAT); return { a: n % 2 ? an.danceRight : an.danceLeft, el: t % SHD_BEAT }; }
    const a = an.idle || Object.values(an)[0]; if (!a) return null;
    return { a, el: a.loop ? t : t % (SHD_BEAT * 2) };
}
function shdIndice(a, el) { const n = a.frames ? a.frames.length : 1, i = Math.floor(Math.max(0, el) / 1000 * (a.fps || 24)); return a.loop ? i % n : Math.min(n - 1, i); }
function shdColor(c) { const s = String(c).replace("#", ""); if (s.length === 8) return "rgba(" + parseInt(s.slice(2, 4), 16) + "," + parseInt(s.slice(4, 6), 16) + "," + parseInt(s.slice(6, 8), 16) + "," + (parseInt(s.slice(0, 2), 16) / 255) + ")"; return "#" + s; }
function shdPintarEscena(t) {
    const cv = document.getElementById("sx-cv"), st = shd.st; if (!cv) return; const g = cv.getContext("2d");
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.fillStyle = "#000"; g.fillRect(0, 0, SHD_W, SHD_H); if (!st) return;
    const gb = shdGeo("bf"), gd = shdGeo("dad"), cx = (gb.fx + gd.fx) / 2, cy = (gb.fy + gd.fy) / 2, z = st.zoom || 1;
    const M = (a, b, c, d, e, f) => g.setTransform(a * z, b * z, c * z, d * z, SHD_W / 2 + (e - cx) * z, SHD_H / 2 + (f - cy) * z);
    const capas = SHD_ROLES.map(([k]) => ({ z: st.z[k], k }));
    st.props.forEach((p) => capas.push({ z: p.pr.zIndex ?? 0, p }));
    capas.sort((a, b) => a.z - b.z).forEach((cp) => {
        if (cp.k) return shdPintarPj(g, cp.k, t, z, cx, cy);
        const pr = cp.p.pr, sc = Array.isArray(pr.scale) ? pr.scale : [pr.scale ?? 1, pr.scale ?? 1], sf = pr.scroll || [1, 1], po = pr.position || [0, 0];
        const wx = po[0] + (cx - SHD_W / 2) * (1 - sf[0]), wy = po[1] + (cy - SHD_H / 2) * (1 - sf[1]);
        g.save(); g.globalAlpha = pr.alpha ?? 1;
        try {
            if (cp.p.color) { M(1, 0, 0, 1, 0, 0); g.fillStyle = shdColor(cp.p.color); g.fillRect(wx, wy, sc[0], sc[1]); }
            else if (cp.p.pj) { let a = cp.p.a0; if (cp.p.lista && cp.p.lista.length > 1) { a = cp.p.lista[Math.floor(t / (SHD_BEAT * 4)) % cp.p.lista.length] || a; } const i = shdIndice(a, a.loop ? t : t % (SHD_BEAT * 2)), off = a.offsets || [0, 0];
                aeDibujarFrame(g, cp.p.pj, a, i, [sc[0] * z, 0, 0, sc[1] * z, SHD_W / 2 + (wx - off[0] * sc[0] - cx) * z, SHD_H / 2 + (wy - off[1] * sc[1] - cy) * z]); }
            else { const im = cp.p.img; if (pr.flipX) M(-sc[0], 0, 0, sc[1], wx + im.width * sc[0], wy); else M(sc[0], 0, 0, sc[1], wx, wy); g.drawImage(im, 0, 0); }
        } catch (e) { }
        g.restore();
    });
}
function shdPintarPj(g, k, t, z, cx, cy) {
    const e = shd.pj[k]; if (e && e.silueta) return shdPintarSilueta(g, k, t, z, cx, cy); if (!e || !e.pj) return; const an = shdAnimPj(k, t); if (!an || !an.a) return;
    const fx = shdPjFx(k); if (fx.length && shdPintarPjFx(g, k, t, z, cx, cy, fx)) return;
    const geo = shdGeo(k), a = an.a, i = shdIndice(a, an.el), S = geo.S, fl = !!e.d.flipX, off = a.offsets || [0, 0], b = geo.b, Ox = geo.x - b.minX * S, Oy = geo.y - b.minY * S;
    const m = [fl ? -S : S, 0, 0, S, Ox - off[0] * S + (fl ? (b.minX + b.maxX) * S : 0), Oy - off[1] * S];
    g.save(); try { aeDibujarFrame(g, e.pj, a, i, [m[0] * z, 0, 0, m[3] * z, SHD_W / 2 + (m[4] - cx) * z, SHD_H / 2 + (m[5] - cy) * z]); } catch (er) { } g.restore();
}
function shdBucle() {
    shd.raf = 0; if (!shd.abierto) return;
    const t = performance.now() - shd.t0;
    try { shdPintarEscena(t); shdPresentar(t / 1000); } catch (e) { console.warn(e); }
    shd.raf = requestAnimationFrame(shdBucle);
}
// ---------- WebGL: el canvas del stage es la textura "bitmap" y se corren los .frag en cadena ----------
const SHD_VS = ["attribute vec2 aUV;", "uniform float uFbo;", "varying vec2 openfl_TextureCoordv;", "varying float openfl_Alphav;", "varying vec4 openfl_ColorMultiplierv;", "varying vec4 openfl_ColorOffsetv;", "varying vec2 screenCoord;",
    "void main() {", "  openfl_TextureCoordv = aUV; screenCoord = aUV; openfl_Alphav = 1.0; openfl_ColorMultiplierv = vec4(1.0); openfl_ColorOffsetv = vec4(0.0);",
    "  gl_Position = vec4(aUV.x * 2.0 - 1.0, uFbo > 0.5 ? aUV.y * 2.0 - 1.0 : 1.0 - aUV.y * 2.0, 0.0, 1.0);", "}"].join("\n");
const SHD_FRAG_HEADER = ["varying float openfl_Alphav;", "varying vec4 openfl_ColorMultiplierv;", "varying vec4 openfl_ColorOffsetv;", "varying vec2 openfl_TextureCoordv;",
    "uniform bool openfl_HasColorTransform;", "uniform vec2 openfl_TextureSize;", "uniform sampler2D bitmap;", "uniform bool hasTransform;", "uniform bool hasColorTransform;",
    "vec4 flixel_texture2D(sampler2D bitmap, vec2 coord) { return texture2D(bitmap, coord); }"].join("\n");
function shdGL() {
    if (shd.gl) return shd.gl; const cv = document.getElementById("sx-gl"); if (!cv) return null;
    const op = { premultipliedAlpha: false, alpha: false, preserveDrawingBuffer: true };
    const gl = cv.getContext("webgl", op) || cv.getContext("experimental-webgl", op); if (!gl) return null;
    gl.getExtension("OES_standard_derivatives");
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1]), gl.STATIC_DRAW);
    const tex = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
    const escena = tex(), vacio = tex(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
    const fbs = [0, 1].map(() => { const t = tex(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, SHD_W, SHD_H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f }; });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    shd.gl = { gl, buf, escena, vacio, fbs }; return shd.gl;
}
function shdNum(x) {
    if (x == null) return undefined; let s = String(x).trim().replace(/;$/, "");
    if (/^(true|false)$/i.test(s)) return /^true$/i.test(s) ? 1 : 0;
    let m = s.match(/^FlxColor\.fromRGB\(([^)]*)\)$/); if (m) { const p = m[1].split(",").map((v) => (+v || 0) / 255); return [p[0] || 0, p[1] || 0, p[2] || 0]; }
    m = s.match(/^vec[234]\s*\(([^()]*)\)$/); if (m) return m[1].split(",").map((v) => +v || 0);
    s = s.replace(/Math\.PI/g, String(Math.PI));
    if (/^[0-9a-fA-FxX\s.+\-*/()eE,\[\]]+$/.test(s)) { try { const v = Function('"use strict";return (' + s + ");")(); if (typeof v === "number" || Array.isArray(v)) return v; } catch (e) { } }
    const n = parseFloat(s); return Number.isFinite(n) ? n : undefined;
}
function shdPrepararFrag(src, post) {
    let s = String(src || "").replace(/\r/g, ""); const defs = {};
    s = s.replace(/^[ \t]*#version[^\n]*$/gm, "");
    const der = /GL_OES_standard_derivatives|fwidth|dFdx|dFdy/.test(s);
    s = s.replace(/^[ \t]*#extension[^\n]*$/gm, "");
    s = s.replace(/uniform\s+(\w+)\s+(\w+)\s*=\s*([^;]+);/g, (m0, ty, nm, v) => { defs[nm] = shdNum(v); return "uniform " + ty + " " + nm + ";"; });
    const cab = SHD_FRAG_HEADER + (post ? "\n" + post + "\n" : "\n");
    s = /#pragma\s+header/.test(s) ? s.replace(/#pragma\s+header/, cab) : cab + s;
    s = s.replace(/#pragma\s+body/g, "gl_FragColor = texture2D(bitmap, openfl_TextureCoordv) * openfl_Alphav;");
    s = (der ? "#extension GL_OES_standard_derivatives : enable\n" : "") + "#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n" + s;
    return { s, defs };
}
// Compatibilidad GLSL ES (WebGL): OpenFL de escritorio acepta int/float mezclados y palabras como "output".
function shdCompat(s) {
    s = s.replace(/\b(output|input)\b/g, "gcd_$1");
    const ints = new Set(); s.replace(/\bint\s+(\w+)\s*[=;]/g, (m, n) => { ints.add(n); return m; }); s.replace(/for\s*\(\s*int\s+(\w+)/g, (m, n) => { ints.add(n); return m; });
    if (!ints.size) return s; const alt = [...ints].join("|");
    s = s.replace(new RegExp("([^\\w.])(" + alt + ")(\\s*\\/(?!=)\\s*)(?=[A-Za-z_(])", "g"), "$1float($2)$3");
    s = s.replace(new RegExp("(\\/=\\s*|\\*=\\s*)(" + alt + ")\\b", "g"), "$1float($2)");
    return s;
}
function shdCompilar(sh) {
    const G = shdGL(); if (!G) { sh.error = "WebGL no está disponible en este navegador."; return false; }
    if (shdCompilar1(sh, false)) return true; const err = sh.error;
    if (shdCompilar1(sh, true)) return true; sh.error = err; return false;
}
function shdCompilar1(sh, compat) {
    const G = shd.gl, gl = G.gl, B = window.GCD_SHADERS_VSLICE || {}, src0 = compat ? shdCompat(String(sh.frag || "")) : sh.frag;
    const post = sh.post || /\bscreenCoord\b|screenToWorld|uScreenResolution|uCameraBounds/.test(String(sh.frag || ""));
    const p = shdPrepararFrag(src0, post ? B.postEffectHeader : "");
    const mk = (tipo, src) => { const o = gl.createShader(tipo); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o) || "error de compilación"); return o; };
    try {
        const pr = gl.createProgram(); gl.attachShader(pr, mk(gl.VERTEX_SHADER, SHD_VS)); gl.attachShader(pr, mk(gl.FRAGMENT_SHADER, p.s)); gl.bindAttribLocation(pr, 0, "aUV"); gl.linkProgram(pr);
        if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr) || "error al enlazar");
        const unis = [], n = gl.getProgramParameter(pr, gl.ACTIVE_UNIFORMS);
        for (let i = 0; i < n; i++) { const u = gl.getActiveUniform(pr, i); unis.push({ name: u.name.replace(/\[0\]$/, ""), type: u.type, size: u.size, loc: gl.getUniformLocation(pr, u.name) }); }
        sh.prog = pr; sh.unis = unis; sh.defs = p.defs; sh.error = ""; return true;
    } catch (e) { sh.prog = null; sh.error = String(e.message || e).trim(); if (compat) console.warn("Shader Editor .frag", sh.fragNom, sh.error); return false; }
}
function shdValor(sh, n, seg) {
    const V = sh.vals;
    if (V && typeof V.ang === "number" && (n === "angCos" || n === "angSin")) return n === "angCos" ? Math.cos(V.ang) : Math.sin(V.ang);
    if (V && typeof V.hue === "number" && /^(hueMatrix|saturationMatrix|contrast|brightness)$/.test(n) && sh.unis && sh.unis.some((u) => u.name === "hueMatrix")) return shdAdjust({ hue: V.hue, saturation: +V.saturation || 0, contrast: +V.contrast || 0, brightness: +V.brightness || 0 })[n];
    if (V && n in V) return V[n];
    if (sh.defs && sh.defs[n] !== undefined) return sh.defs[n];
    if (/^(uTime|iTime|u_time|time|uTimer|_time|elapsed|iGlobalTime)$/i.test(n)) return seg;
    if (n === "openfl_TextureSize") return shd.texTam || [SHD_W, SHD_H, 1];
    if (n === "uScreenResolution" || n === "iResolution") return [SHD_W, SHD_H, 1];
    if (n === "uCameraBounds") return [0, 0, SHD_W, SHD_H];
    if (n === "uFrameBounds") return [0, 0, 1, 1];
    return null;
}
function shdArr(v, n, def) { const a = Array.isArray(v) ? v.slice() : (typeof v === "number" ? [v] : []); while (a.length < n) a.push(def[a.length] ?? 0); return new Float32Array(a.slice(0, n)); }
// ---------- Shaders oficiales de FNF V-Slice (carpeta Shaders/) ----------
function shdBundle() {
    if (window.GCD_SHADERS_VSLICE) return Promise.resolve(window.GCD_SHADERS_VSLICE);
    if (shd._bundle) return shd._bundle;
    shd._bundle = new Promise((ok) => { const s = document.createElement("script"); s.src = "Shaders/shaders-bundle.js?v=090sx2"; s.onload = () => ok(window.GCD_SHADERS_VSLICE || null); s.onerror = () => { shd._bundle = null; ok(null); }; document.head.appendChild(s); });
    return shd._bundle;
}
async function shdFragOficial(nombre) {
    const B = (await shdBundle()) || null; if (!B || !B.shaders || !nombre) return null;
    const key = Object.keys(B.shaders).find((k) => k.toLowerCase() === String(nombre).toLowerCase()); if (!key) return null;
    if (location.protocol !== "file:") { try { const r = await fetch("Shaders/" + encodeURIComponent(key) + ".frag", { cache: "no-cache" }); if (r.ok) return { key, src: await r.text() }; } catch (e) { } }
    return { key, src: B.shaders[key] };
}

// ---------- Importar .hxc: detectar shaders y aplicarlos ----------
const SHD_PROPS = {
    WiggleEffectRuntime: { waveSpeed: "uSpeed", waveFrequency: "uFrequency", waveAmplitude: "uWaveAmplitude", effectType: "effectType" },
    RuntimeRainShader: { scale: "uScale", intensity: "uIntensity", puddleY: "uPuddleY", puddleScaleY: "uPuddleScaleY", rainColor: "uRainColor", spriteMode: "uSpriteMode", numLightsSwag: "numLights", time: "uTime" },
    Grayscale: { amount: "_amount" }, GaussianBlurShader: { amount: "_amount" }, InverseDotsShader: { amount: "_amount" },
    HSVShader: { hue: "_hue", saturation: "_sat", value: "_val" }
};
const SHD_WIGGLE = ["DREAMY", "WAVY", "HEAT_WAVE_HORIZONTAL", "HEAT_WAVE_VERTICAL", "FLAG"];
function shdWiggleTipo(x) { const s = String(x || "").split(".").pop().trim().toUpperCase(), i = SHD_WIGGLE.indexOf(s); return i >= 0 ? i : (shdNum(x) ?? 0); }
function shdAdjust(p) {
    const h = (p.hue || 0) * Math.PI / 180, c = Math.cos(h), s = Math.sin(h), wR = 0.299, wG = 0.587, wB = 0.114;
    const hue = [wR + (1 - wR) * c - wR * s, wG - wG * c - wG * s, wB - wB * c + (1 - wB) * s, wR - wR * c + 0.143 * s, wG + (1 - wG) * c + 0.140 * s, wB - wB * c - 0.283 * s, wR - wR * c - (1 - wR) * s, wG - wG * c + wG * s, wB + (1 - wB) * c + wB * s];
    let sv = p.saturation || 0; if (sv > 0) sv *= 3; sv = 1 + sv / 100; const lr = 0.2126, lg = 0.7152, lb = 0.0722, inv = 1 - sv;
    const sat = [lr * inv + sv, lg * inv, lb * inv, lr * inv, lg * inv + sv, lb * inv, lr * inv, lg * inv, lb * inv + sv];
    let ct = 1 + (p.contrast || 0) / 100; if (ct > 1) ct = ((0.00852259 * Math.pow(Math.E, 4.76454 * (ct - 1))) * 1.01 - 0.0086078159) * 10 + 1;
    return { hueMatrix: hue, saturationMatrix: sat, brightness: (p.brightness || 0) / 255, contrast: ct };
}
function shdArgs(s) { const out = []; let n = 0, cur = ""; for (const ch of s) { if ("([{".includes(ch)) n++; if (")]}".includes(ch)) n--; if (ch === "," && !n) { out.push(cur.trim()); cur = ""; } else cur += ch; } if (cur.trim()) out.push(cur.trim()); return out; }
function shdDefClase(clase, args) {
    const A = args.map(shdNum);
    if (clase === "AdjustColorShader") return shdAdjust({});
    if (clase === "Grayscale" || clase === "GaussianBlurShader" || clase === "InverseDotsShader") return { _amount: A[0] ?? 1 };
    if (clase === "HSVShader") return { _hue: A[0] ?? 1, _sat: A[1] ?? 1, _val: A[2] ?? 1 };
    if (clase === "WiggleEffectRuntime") return { uSpeed: A[0] ?? 0, uFrequency: A[1] ?? 0, uWaveAmplitude: A[2] ?? 0, effectType: args[3] ? shdWiggleTipo(args[3]) : 0 };
    if (clase === "RuntimeRainShader") return { uScale: 1, uIntensity: 0.5, uRainColor: [0x66 / 255, 0x80 / 255, 0xcc / 255] };
    if (clase === "MosaicEffect") return { uBlocksize: [1, 1] };
    return {};
}
function shdAnalizarHxc(txt) {
    const B = window.GCD_SHADERS_VSLICE || { shaders: {}, clases: {} }, clases = B.clases || {};
    const src = String(txt || "").replace(/\r/g, "").replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, "");
    const out = [], re = /new\s+([A-Za-z_][\w.]*)\s*\(/g; let m;
    const fragDe = (a) => (a.match(/Paths\.frag\(\s*['"]([^'"]+)['"]/) || a.match(/['"]([^'"]+?)\.frag['"]/) || [])[1];
    while ((m = re.exec(src))) {
        const clase = m[1].split(".").pop(); let i = re.lastIndex, nivel = 1;
        while (i < src.length && nivel) { const ch = src[i]; if (ch === "(") nivel++; else if (ch === ")") nivel--; i++; }
        const args = src.slice(re.lastIndex, i - 1);
        let fragRef = fragDe(args);
        if (!fragRef && /^\s*\w+\s*$/.test(args)) { const id = args.trim(), am = src.match(new RegExp("\\b" + id + "\\s*(?::\\s*[\\w.<>]+)?\\s*=\\s*([^;]+);")); if (am) fragRef = fragDe(am[1]); }
        if (clase === "ShaderFilter") continue;
        if (!fragRef && !clases[clase] && !/Shader|Effect|Blend/.test(clase)) continue;
        const antes = src.slice(Math.max(0, m.index - 160), m.index), vm = antes.match(/([A-Za-z_][\w.]*)\s*(?::\s*[\w.<>]+)?\s*=\s*$/);
        out.push({ clase, var: vm ? vm[1].replace(/^this\./, "") : null, fragNom: fragRef ? shdBase(fragRef) : (clases[clase] || null), args: shdArgs(args) });
    }
    const usados = new Set(out.map((s) => String(s.fragNom || "").toLowerCase()));
    const rf = /Paths\.frag\(\s*['"]([^'"]+)['"]/g; while ((m = rf.exec(src))) { const n = shdBase(m[1]); if (!usados.has(n.toLowerCase())) { usados.add(n.toLowerCase()); out.push({ clase: "FlxRuntimeShader", var: null, fragNom: n, args: [] }); } }
    out.forEach((s) => {
        s.vals = shdDefClase(s.clase, s.args); s.props = {}; if (!s.var) return;
        const vb = "(?:this\\.)?" + s.var.replace(/[.$]/g, "\\$&"); let r, x;
        r = new RegExp(vb + "\\.set(?:Float|Int|Bool|FloatArray|IntArray|BoolArray)\\(\\s*['\"](\\w+)['\"]\\s*,\\s*([^;]+?)\\)\\s*;", "g");
        while ((x = r.exec(src))) { const v = shdNum(x[2]); if (v !== undefined) s.vals[x[1]] = v; }
        r = new RegExp(vb + "\\.(?:data\\.)?(\\w+)\\.value\\s*=\\s*([^;]+);", "g");
        while ((x = r.exec(src))) { const v = shdNum(x[2]); if (v !== undefined) s.vals[x[1]] = Array.isArray(v) && v.length === 1 ? v[0] : v; }
        r = new RegExp(vb + "\\.(\\w+)\\s*=\\s*([^;=][^;]*);", "g");
        while ((x = r.exec(src))) { if (x[1] !== "shader") s.props[x[1]] = x[2].trim(); }
        if (s.clase === "AdjustColorShader") { const p = {}; ["hue", "saturation", "brightness", "contrast"].forEach((k) => { if (k in s.props) { const v = shdNum(s.props[k]); if (typeof v === "number") p[k] = v; } }); Object.assign(s.vals, shdAdjust(p)); return; }
        const mapa = SHD_PROPS[s.clase] || {};
        Object.entries(s.props).forEach(([k, raw]) => {
            let v = k === "effectType" ? shdWiggleTipo(raw) : shdNum(raw); if (v === undefined) return;
            if (k === "rainColor" && typeof v === "number") v = [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
            s.vals[mapa[k] || k] = v;
        });
    });
    return out;
}
async function shdAplicarHxc(nombre, texto, silencio) {
    const B = (await shdBundle()) || { info: {} };
    if (!shd.abierto) shdAbrir();
    const PJ = await shdAplicarPj(texto), det = shdAnalizarHxc(texto).filter((s) => !(s.var && PJ.vars.has(s.var)) && !(!s.var && s.fragNom && PJ.frags.has(String(s.fragNom).toLowerCase()))), lista = PJ.lista.slice();
    for (const s of det) {
        const of = await shdFragOficial(s.fragNom), info = of && B.info ? B.info[of.key] : null;
        const im = !of && s.fragNom ? (shd.imp || []).find((x) => x.fragNom.toLowerCase() === String(s.fragNom).toLowerCase()) : null;
        const sh = { uid: shdUid(), origen: "hxc", clase: s.clase, var: s.var, fragNom: of ? of.key : s.fragNom, frag: of ? of.src : im ? im.frag : "", oficial: !!of, vals: shdValsHxc(s, texto), post: !!(info && info.postEffect) || s.clase === "RuntimeRainShader" || s.clase === "RuntimeCustomBlendShader", on: true, error: "", prog: null };
        if (sh.frag) shdCompilar(sh); else sh.error = s.fragNom ? "\"" + s.fragNom + ".frag\" no es de FNF V-Slice original: impórtalo con Archivo → Importar .frag" : "no se encontró su .frag";
        lista.push(sh);
    }
    shd.shaders = lista;
    shd.hxc = { nombre, texto, shaders: lista.map((x) => ({ objetivo: shdObjetivo(x), clase: x.clase, var: x.var, frag: x.fragNom, oficial: x.oficial, valores: x.vals })) };
    if (shd.arch) shd.arch.hxc = { name: nombre, text: texto };
    shdPintarArchivos();
    document.querySelectorAll("#shd-editor .sx-win").forEach((w) => shdVentanaPintar(w)); shdPanel();
    if (!silencio) { const ok = lista.filter((x) => x.prog).length; shdToast(lista.length ? "Shaders detectados: " + lista.length + " · aplicados en la vista previa: " + ok : "El .hxc no tiene shaders: se usa como base y los shaders del editor se complementan dentro de él (Vista previa de .hxc)."); }
}

// ---------- Vista → Vista previa de .hxc / .frag ----------
function shdVentanaPintar(w, sel) {
    const b = w.querySelector(".sx-win-b"); if (!b) return;
    const pos = [b.scrollTop, ...[...b.querySelectorAll(".sx-code")].map((x) => [x.scrollTop, x.scrollLeft])];
    shdVentanaPintar0(w, sel, b);
    b.scrollTop = pos[0]; b.querySelectorAll(".sx-code").forEach((x, i) => { const p = pos[i + 1]; if (p) { x.scrollTop = p[0]; x.scrollLeft = p[1]; } });
}
// ---------- V0.9.0: personajes por defecto (dad, bf, gf de FNF V-Slice) ----------
// Si el usuario no carga un personaje en los pasos 3-4, se usa el de FNF V-Slice incluido (js/StageDefaults.js + js/ShaderPjDefecto.js)
// en la posición / zIndex / scale que indica characters.{bf,dad,gf} del .json del stage.
function shdCargarScript(src) { return new Promise((ok) => { const s = document.createElement("script"); s.src = src; s.onload = () => ok(true); s.onerror = () => ok(false); document.head.appendChild(s); }); }
async function shdImgDefecto(k) {
    if (!window.GCD_SHD_PJ_IMG) await shdCargarScript("js/ShaderPjDefecto.js?v=090sx6");
    const src = (window.GCD_SHD_PJ_IMG || {})[k] || encodeURI("Stage Editor/Assets/characters/" + k + "/spritemap1.png");
    return new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error("No se pudo cargar el spritemap de " + k)); i.src = src; });
}
async function shdPjDefecto(k, rol) {
    const E = (window.GCD_STAGE_DEFAULTS || {})[k];
    if (!E || !E.anim || !E.smap || typeof atlasParsearAnimacion !== "function") throw new Error("sin datos de " + k);
    const img = await shdImgDefecto(k), modelo = atlasParsearAnimacion(E.anim);
    atlasAgregarSpritemap(modelo, atlasLeerSpritemap(E.smap), img);
    const fuentes = [{ tipo: "atlas", clave: "atlas", modelo, anim: E.anim, smaps: [{ json: E.smap, img }] }];
    let d = aeNormalizarJson(JSON.parse(JSON.stringify(E.datos)));
    const filas = typeof ceFilasDeFuentes === "function" ? ceFilasDeFuentes(fuentes, d) : aeFilasIniciales(aePrefijos(fuentes), d);
    const pj = aeConstruir(fuentes, filas, d.name || k, d.scale || 1);
    d = JSON.parse(JSON.stringify(d)); if (rol === "player") d.flipX = !d.flipX;
    return { d, pj, defecto: true };
}
// Respaldo si no se pudieran cargar los sprites incluidos: silueta con etiqueta que hace "bop" al ritmo.
function shdPintarSilueta(g, k, t, z, cx, cy) {
    const geo = shdGeo(k), beat = (t % SHD_BEAT) / SHD_BEAT, bop = 1 - 0.06 * Math.max(0, 1 - beat * 3);
    const col = { bf: "#31b0d1", gf: "#a5004d", dad: "#af66ce" }[k] || "#ff2a55", w = geo.w, h = geo.h, hb = h * bop, top = h - hb;
    g.save(); g.setTransform(z, 0, 0, z, SHD_W / 2 + (geo.x - cx) * z, SHD_H / 2 + (geo.y - cy) * z);
    g.fillStyle = col; g.globalAlpha = 0.9;
    g.beginPath(); g.ellipse(w / 2, top + hb * 0.16, w * 0.2, hb * 0.14, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); if (g.roundRect) g.roundRect(w * 0.22, top + hb * 0.3, w * 0.56, hb * 0.7, 26); else g.rect(w * 0.22, top + hb * 0.3, w * 0.56, hb * 0.7); g.fill();
    g.globalAlpha = 1; g.fillStyle = "#fff"; g.font = "bold 40px sans-serif"; g.textAlign = "center"; g.fillText(k, w / 2, top + hb * 0.65);
    g.restore();
}

// ---------- V0.9.0: Archivo → Importar .frag ----------
// ---------- V0.9.0: Paleta de colores → sombras / rim-light por color (estilo DropShadowShader de FNF V-Slice) ----------
const SHD_PAL_DEF = { on: false, h: 18, s: 0.82, v: 1, ang: 45, dist: 10, str: 1, thr: 0.1, tab: "comodo", modoSl: "rgb" };
const SHD_MUESTRAS = [["Cálidos", ["#FF3B30", "#FF6A00", "#FF9F1C", "#FFC93C", "#FFE66D", "#FF7A8C", "#E85D75", "#C0392B"]],
    ["Fríos", ["#00B4D8", "#0077FF", "#3A86FF", "#4361EE", "#4CC9F0", "#2EC4B6", "#06D6A0", "#7B2FF7"]],
    ["Neón", ["#FF1744", "#FF00E5", "#B300FF", "#00E5FF", "#39FF14", "#FAFF00", "#FF6EC7", "#00FFA3"]],
    ["Sombras oscuras", ["#1B0A2A", "#14213D", "#2B2D42", "#3D0C11", "#0B3D2E", "#3A2618", "#22223B", "#000000"]]];
function shdPal() { if (!shd.pal) shd.pal = Object.assign({}, SHD_PAL_DEF); return shd.pal; }
function shdHsv2Rgb(h, s, v) { const f = (n) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); }; return [Math.round(f(5) * 255), Math.round(f(3) * 255), Math.round(f(1) * 255)]; }
function shdRgb2Hsv(r, g, b) { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let h = 0;
    if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [(h * 60 + 360) % 360, mx ? d / mx : 0, mx]; }
function shdRgb2Hsl(r, g, b) { const [h, s, v] = shdRgb2Hsv(r, g, b), l = v * (1 - s / 2); return [h, (l <= 0 || l >= 1) ? 0 : (v - l) / Math.min(l, 1 - l), l]; }
function shdHsl2Rgb(h, s, l) { const v = l + s * Math.min(l, 1 - l); return shdHsv2Rgb(h, v ? 2 * (1 - l / v) : 0, v); }
function shdHex(rgb) { return "#" + rgb.map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, "0")).join("").toUpperCase(); }
function shdHexRgb(s) { const m = String(s || "").trim().replace(/^#|^0x/i, "").match(/^([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i); if (!m) return null;
    let x = m[1]; if (x.length === 3) x = x.split("").map((c) => c + c).join(""); if (x.length === 8) x = x.slice(2); return [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16)); }
function shdPalRgb() { const p = shdPal(); return shdHsv2Rgb(p.h, p.s, p.v); }
function shdPalFrag() {
    const p = shdPal(), c = shdPalRgb().map((x) => (x / 255).toFixed(3));
    return ["#pragma header", "",
        "// Shader Editor GCD · Paleta de colores → sombras / rim-light (estilo DropShadowShader de FNF V-Slice)",
        "// El borde que mira hacia la luz se ilumina con el color elegido, y las sombras se tiñen y proyectan con ese color.", "",
        "uniform vec3 dropColor = vec3(" + c.join(", ") + ");   // " + shdHex(shdPalRgb()),
        "uniform float ang = " + (+p.ang).toFixed(1) + ";   // ángulo de la luz (grados)",
        "uniform float dist = " + (+p.dist).toFixed(1) + ";  // distancia de la sombra (px)",
        "uniform float str = " + (+p.str).toFixed(2) + ";   // fuerza", "",
        "float gcdLuma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }", "",
        "void main()", "{",
        "    vec2 uv = openfl_TextureCoordv;",
        "    vec4 col = flixel_texture2D(bitmap, uv);",
        "    vec2 px = 1.0 / openfl_TextureSize.xy;",
        "    float a = radians(ang);",
        "    vec2 dir = vec2(cos(a), -sin(a)) * dist * px;",
        "    float l = gcdLuma(col.rgb);",
        "    float hacia = gcdLuma(flixel_texture2D(bitmap, uv + dir).rgb);",
        "    float lejos = gcdLuma(flixel_texture2D(bitmap, uv - dir).rgb);",
        "    // rim-light: borde iluminado del lado de la luz",
        "    float rim = clamp((l - hacia) * 3.0, 0.0, 1.0) * str;",
        "    // sombra proyectada del lado contrario + sombras teñidas con el color",
        "    float somb = clamp((lejos - l) * 3.0, 0.0, 1.0) * str;",
        "    float oscuro = (1.0 - smoothstep(0.0, 0.55, l)) * 0.55 * str;",
        "    vec3 tinte = col.rgb * mix(vec3(1.0), dropColor * 1.25, clamp(oscuro + somb * 0.6, 0.0, 1.0));",
        "    tinte = mix(tinte, tinte * 0.55 + dropColor * 0.25, clamp(somb * 0.5, 0.0, 1.0));",
        "    vec3 res = mix(tinte, max(tinte, dropColor * (0.55 + l)), clamp(rim, 0.0, 1.0));",
        "    gl_FragColor = vec4(res, col.a);",
        "}", ""].join("\n");
}
function shdPalShader() {
    return null; const p = shdPal(); if (!p.on) return null;
    if (!shd.palSh) { shd.palSh = { clase: "Paleta de colores (sombras por color)", var: "paletaSombras", fragNom: "gcdPaletaSombras", frag: "", oficial: false, paleta: true, vals: {}, post: false, on: true, error: "", prog: null }; shdPalActualizar(); shdCompilar(shd.palSh); }
    return shd.palSh;
}
function shdPalActualizar() { const s = shd.palSh, p = shdPal(); if (!s) return; s.frag = shdPalFrag(); s.vals = { dropColor: shdPalRgb().map((x) => x / 255), ang: +p.ang, dist: +p.dist, str: +p.str }; }
function shdPalFmt(k) { const v = +shdPal()[k]; return k === "ang" ? Math.round(v) + "°" : k === "dist" ? v.toFixed(1).replace(/\.0$/, "") + " px" : v.toFixed(2); }
function shdPalRango(k, nom, mn, mx, st) { return '<label class="sx-rg"><span>' + nom + '</span><input type="range" data-aj="' + k + '" min="' + mn + '" max="' + mx + '" step="' + st + '" value="' + shdPal()[k] + '"><output data-ajo="' + k + '"></output></label>'; }
function shdPalPanel() {
    const b = document.getElementById("sx-pal-c"); if (!b) return; const p = shdPal();
    const tabs = [["comodo", "Predeterminado", "fa-sliders"], ["rueda", "Rueda", "fa-circle-half-stroke"], ["muestras", "Muestras", "fa-table-cells"], ["sliders", "RGB / HSL", "fa-bars-progress"]];
    b.innerHTML = '<div class="sx-pal-top"><span class="sx-pal-sw" id="sx-pal-sw"></span><div class="sx-pal-hexw"><small>Color asignado</small><input id="sx-pal-hex" class="sx-pal-hex" maxlength="9" spellcheck="false" autocomplete="off"></div>' +
        '<label class="sx-tg" title="Activar / desactivar las sombras por color"><input type="checkbox" id="sx-pal-on"' + (p.on ? " checked" : "") + "><span></span></label></div>" +
        '<p class="sx-pal-est" id="sx-pal-est"></p>' +
        '<div class="sx-pal-tabs">' + tabs.map((t) => '<button data-pt="' + t[0] + '" title="' + t[1] + '"><i class="fa-solid ' + t[2] + '"></i><span>' + t[1] + "</span></button>").join("") + "</div>" +
        '<div class="sx-pal-body" id="sx-pal-body"></div>' +
        '<div class="sx-pal-aj"><h4><i class="fa-solid fa-lightbulb"></i> Sombras</h4>' + shdPalRango("ang", "Ángulo", 0, 360, 1) + shdPalRango("dist", "Distancia", 0, 40, 0.5) + shdPalRango("str", "Fuerza", 0, 2, 0.05) + shdPalRango("thr", "Umbral", 0, 1, 0.01) + "</div>";
    shdPalCuerpo(); shdPalSync();
}
function shdPalCuerpo() {
    const c = document.getElementById("sx-pal-body"); if (!c) return; const p = shdPal();
    if (p.tab === "comodo") {
        c.innerHTML = '<canvas class="sx-sv" id="sx-sv" width="240" height="150"></canvas><canvas class="sx-hue" id="sx-hue" width="240" height="14"></canvas>';
        shdPalArrastre(c.querySelector("#sx-sv"), (x, y) => shdPalSet({ s: x, v: 1 - y }));
        shdPalArrastre(c.querySelector("#sx-hue"), (x) => shdPalSet({ h: Math.min(359.9, x * 360) }));
    } else if (p.tab === "rueda") {
        c.innerHTML = '<canvas class="sx-wheel" id="sx-wheel" width="200" height="200"></canvas><label class="sx-rg"><span>Brillo</span><input type="range" id="sx-wv" min="0" max="100" step="1"><output id="sx-wvo"></output></label>';
        shdPalArrastre(c.querySelector("#sx-wheel"), (x, y) => { const dx = x * 2 - 1, dy = y * 2 - 1; shdPalSet({ h: (Math.atan2(-dy, dx) * 180 / Math.PI + 360) % 360, s: Math.min(1, Math.hypot(dx, dy)) }); });
    } else if (p.tab === "muestras") {
        c.innerHTML = SHD_MUESTRAS.map((g) => '<div class="sx-sw-g"><small>' + g[0] + '</small><div class="sx-sw-row">' + g[1].map((x) => '<button class="sx-sw" data-sw="' + x + '" style="background:' + x + '" title="' + x + '"></button>').join("") + "</div></div>").join("");
    } else {
        const m = p.modoSl === "hsl";
        c.innerHTML = '<div class="sx-seg"><button data-sl="rgb" class="' + (m ? "" : "on") + '">RGB</button><button data-sl="hsl" class="' + (m ? "on" : "") + '">HSL</button></div>' +
            (m ? [["H", 360], ["S", 100], ["L", 100]] : [["R", 255], ["G", 255], ["B", 255]]).map((x, i) => '<label class="sx-rg sx-rg-c"><span>' + x[0] + '</span><input type="range" data-ch="' + i + '" min="0" max="' + x[1] + '" step="1"><input type="number" class="sx-num" data-chn="' + i + '" min="0" max="' + x[1] + '" step="1"></label>').join("");
    }
}
function shdPalArrastre(c, fn) {
    if (!c) return; let act = false;
    const mover = (e) => { const r = c.getBoundingClientRect(); fn(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))); };
    const fin = () => { act = false; };
    c.addEventListener("pointerdown", (e) => { e.preventDefault(); act = true; try { c.setPointerCapture(e.pointerId); } catch (er) { } mover(e); });
    c.addEventListener("pointermove", (e) => { if (!act) return; if (e.buttons === 0) return fin(); mover(e); });
    c.addEventListener("pointerup", fin); c.addEventListener("pointercancel", fin); c.addEventListener("lostpointercapture", fin);
}
function shdPalMarca(g, x, y) { g.lineWidth = 2; g.strokeStyle = "#000"; g.beginPath(); g.arc(x, y, 7, 0, Math.PI * 2); g.stroke(); g.strokeStyle = "#fff"; g.beginPath(); g.arc(x, y, 5.5, 0, Math.PI * 2); g.stroke(); }
function shdPalDibujar() {
    const p = shdPal(), sv = document.getElementById("sx-sv"), hu = document.getElementById("sx-hue"), wh = document.getElementById("sx-wheel");
    if (sv) { const g = sv.getContext("2d"), W = sv.width, H = sv.height; g.fillStyle = shdHex(shdHsv2Rgb(p.h, 1, 1)); g.fillRect(0, 0, W, H);
        let gr = g.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, "#fff"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, W, H);
        gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(1, "#000"); g.fillStyle = gr; g.fillRect(0, 0, W, H);
        shdPalMarca(g, p.s * W, (1 - p.v) * H); }
    if (hu) { const g = hu.getContext("2d"), W = hu.width, H = hu.height, gr = g.createLinearGradient(0, 0, W, 0);
        for (let i = 0; i <= 6; i++) gr.addColorStop(i / 6, shdHex(shdHsv2Rgb(i * 60 % 360, 1, 1))); g.fillStyle = gr; g.fillRect(0, 0, W, H);
        const x = p.h / 360 * W; g.fillStyle = "#fff"; g.strokeStyle = "#000"; g.lineWidth = 1.5; g.fillRect(x - 2, 0, 4, H); g.strokeRect(x - 2, 0.5, 4, H - 1); }
    if (wh) { const g = wh.getContext("2d"), W = wh.width, R = W / 2;
        if (!wh._img || wh._v !== p.v) { const im = g.createImageData(W, W);
            for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const dx = x - R + 0.5, dy = y - R + 0.5, r = Math.hypot(dx, dy) / R, o = (y * W + x) * 4; if (r > 1) continue;
                const c = shdHsv2Rgb((Math.atan2(-dy, dx) * 180 / Math.PI + 360) % 360, r, p.v); im.data[o] = c[0]; im.data[o + 1] = c[1]; im.data[o + 2] = c[2]; im.data[o + 3] = r > 0.985 ? Math.round((1 - r) / 0.015 * 255) : 255; }
            wh._img = im; wh._v = p.v; }
        g.clearRect(0, 0, W, W); g.putImageData(wh._img, 0, 0); const a = p.h * Math.PI / 180; shdPalMarca(g, R + Math.cos(a) * p.s * R, R - Math.sin(a) * p.s * R); }
}
function shdPalSync(desde) {
    const p = shdPal(), rgb = shdPalRgb(), hex = shdHex(rgb), q = (id) => document.getElementById(id), sw = q("sx-pal-sw"); if (!sw) return;
    sw.style.background = hex; sw.classList.toggle("off", !p.on);
    const hx = q("sx-pal-hex"); if (hx && desde !== "hex") hx.value = hex;
    const on = q("sx-pal-on"); if (on) on.checked = !!p.on;
    const est = q("sx-pal-est");
    if (est) { const ps = p.on ? shdEfxLista().find((x) => x.ids.indexOf("rim") >= 0) : null; est.innerHTML = !p.on ? "Luz de borde: <b>apagada</b> · elige un color para activarla." : ps && ps.prog ? 'Luz de borde: <b class="ok">activa</b> → ' + shdDestTxt(shdEfxDestDe("rim")) + '.' : '<b class="mal">' + shdEsc(String((ps && ps.error) || "WebGL no está disponible.").split("\n")[0]) + "</b>"; }
    document.querySelectorAll("#sx-pal-b .sx-pal-tabs button").forEach((b) => b.classList.toggle("on", b.dataset.pt === p.tab));
    shdPalDibujar();
    const wv = q("sx-wv"); if (wv) { if (desde !== "wv") wv.value = Math.round(p.v * 100); const o = q("sx-wvo"); if (o) o.textContent = Math.round(p.v * 100) + "%"; }
    document.querySelectorAll("#sx-pal-body .sx-sw").forEach((b) => b.classList.toggle("on", p.on && b.dataset.sw.toUpperCase() === hex));
    if (desde !== "sl" && p.tab === "sliders") {
        let vals = rgb; if (p.modoSl === "hsl") { const [h, s, l] = shdRgb2Hsl(rgb[0], rgb[1], rgb[2]); vals = [Math.round(s ? h : p.h), Math.round(s * 100), Math.round(l * 100)]; }
        document.querySelectorAll("#sx-pal-body [data-ch], #sx-pal-body [data-chn]").forEach((el) => { el.value = vals[+(el.dataset.ch != null ? el.dataset.ch : el.dataset.chn)]; });
    }
    document.querySelectorAll("#sx-pal-b [data-aj]").forEach((el) => { if (document.activeElement !== el) el.value = p[el.dataset.aj]; });
    document.querySelectorAll("#sx-pal-b [data-ajo]").forEach((o) => { o.textContent = shdPalFmt(o.dataset.ajo); });
}
function shdPalCambio(desde) {
    const p = shdPal(); if (shd.arch) shd.arch.paleta = Object.assign({}, p);
    shdPalActualizar(); shdEfxCambio(); shdPalSync(desde);
    clearTimeout(shd.palT);
    shd.palT = setTimeout(() => { shdPintarArchivos(); document.querySelectorAll("#shd-editor .sx-win").forEach((w) => shdVentanaPintar(w)); }, 150);
}
function shdPalSet(o, desde) { Object.assign(shdPal(), o); shdPal().on = true; shdPalCambio(desde); }
function shdPalSetRgb(rgb, desde, hFijo) { if (!rgb) return; let [h, s, v] = shdRgb2Hsv(rgb[0], rgb[1], rgb[2]); if (hFijo != null) h = hFijo; else if (!s || !v) h = shdPal().h; shdPalSet({ h, s, v }, desde); }
function shdPalEventos(ed) {
    const pb = ed.querySelector("#sx-pal-b"); if (!pb) return;
    pb.addEventListener("click", (e) => {
        const t = e.target.closest("[data-pt]"); if (t) { shdPal().tab = t.dataset.pt; shdPalCuerpo(); shdPalSync(); if (shd.arch) shd.arch.paleta = Object.assign({}, shdPal()); return; }
        const s = e.target.closest("[data-sw]"); if (s) return shdPalSetRgb(shdHexRgb(s.dataset.sw));
        const m = e.target.closest("[data-sl]"); if (m) { shdPal().modoSl = m.dataset.sl; shdPalCuerpo(); shdPalSync(); }
    });
    pb.addEventListener("input", (e) => {
        const el = e.target;
        if (el.dataset.aj) { shdPal()[el.dataset.aj] = +el.value; return shdPalCambio("aj"); }
        if (el.id === "sx-wv") return shdPalSet({ v: +el.value / 100 }, "wv");
        if (el.dataset.ch != null || el.dataset.chn != null) {
            const i = +(el.dataset.ch != null ? el.dataset.ch : el.dataset.chn), otro = pb.querySelector((el.dataset.ch != null ? '[data-chn="' : '[data-ch="') + i + '"]'); if (otro) otro.value = el.value;
            const vals = [0, 1, 2].map((k) => { const x = pb.querySelector('[data-ch="' + k + '"]'); return Math.max(0, +x.value || 0); });
            if (shdPal().modoSl === "hsl") return shdPalSetRgb(shdHsl2Rgb(vals[0] % 360, Math.min(1, vals[1] / 100), Math.min(1, vals[2] / 100)), "sl", vals[0] % 360);
            return shdPalSetRgb(vals.map((v) => Math.min(255, v)), "sl");
        }
        if (el.id === "sx-pal-hex") { const rgb = shdHexRgb(el.value); if (rgb) shdPalSetRgb(rgb, "hex"); }
    });
    pb.addEventListener("change", (e) => { if (e.target.id === "sx-pal-on") { shdPal().on = e.target.checked; shdPalCambio(); } else if (e.target.id === "sx-pal-hex") shdPalSync(); });
}

// ---------- V0.9.0: ventanas de vista previa (arrastre sólido, minimizar, maximizar y redimensionar) ----------
function shdAlFrente(w) { shd.zTop = Math.max(shd.zTop || 30, 30) + 1; w.style.zIndex = shd.zTop; }
function shdBotonesWin(w) {
    const mn = w.querySelector('[data-w="min"]'), mx = w.querySelector('[data-w="max"]'), m = w.classList.contains("sx-min"), M = w.classList.contains("sx-max");
    if (mn) { mn.textContent = m ? "▢" : "—"; mn.title = m ? "Restaurar" : "Minimizar"; }
    if (mx) { mx.textContent = M ? "❐" : "□"; mx.title = M ? "Restaurar tamaño" : "Agrandar"; }
}
function shdMinToggle(w) { if (w.classList.contains("sx-max")) shdMaxToggle(w); w.classList.toggle("sx-min"); shdBotonesWin(w); }
function shdMaxToggle(w, e) {
    if (w.classList.contains("sx-max")) {
        w.classList.remove("sx-max"); Object.assign(w.style, w._prev || {});
        if (e) { const ww = w.offsetWidth; w.style.left = Math.max(0, e.clientX - ww / 2) + "px"; w.style.top = Math.max(42, e.clientY - 16) + "px"; }
    } else { w.classList.remove("sx-min"); w._prev = { left: w.style.left, top: w.style.top, width: w.style.width, height: w.style.height }; w.classList.add("sx-max"); }
    shdBotonesWin(w);
}
function shdArrastrable(w) {
    const ed = w.parentElement, h = w.querySelector(".sx-win-h"), MW = 280, MH = 140; let d = null;
    const fin = () => { if (!d) return; const x = d; d = null; try { x.el.releasePointerCapture(x.id); } catch (e) { } ed.classList.remove("sx-arrastrando"); };
    const inicio = (e, modo, el) => {
        if (e.pointerType === "mouse" && e.button !== 0) return; e.preventDefault(); shdAlFrente(w);
        if (modo !== "mover" && (w.classList.contains("sx-min") || w.classList.contains("sx-max"))) return;
        if (modo === "mover" && w.classList.contains("sx-max")) shdMaxToggle(w, e);
        d = { modo, el, id: e.pointerId, x: e.clientX, y: e.clientY, l: w.offsetLeft, t: w.offsetTop, w: w.offsetWidth, h: w.offsetHeight };
        try { el.setPointerCapture(e.pointerId); } catch (er) { } ed.classList.add("sx-arrastrando");
    };
    const mover = (e) => {
        if (!d || e.pointerId !== d.id) return; if (e.buttons === 0) return fin(); e.preventDefault();
        const W = ed.clientWidth, H = ed.clientHeight, dx = e.clientX - d.x, dy = e.clientY - d.y, m = d.modo;
        if (m === "mover") { w.style.left = Math.max(0, Math.min(W - 90, d.l + dx)) + "px"; w.style.top = Math.max(42, Math.min(H - 38, d.t + dy)) + "px"; return; }
        let l = d.l, t = d.t, ww = d.w, hh = d.h;
        if (m.indexOf("e") >= 0) ww = Math.max(MW, Math.min(W - l, d.w + dx));
        if (m.indexOf("s") >= 0) hh = Math.max(MH, Math.min(H - t, d.h + dy));
        if (m.indexOf("w") >= 0) { l = Math.max(0, Math.min(d.l + d.w - MW, d.l + dx)); ww = d.w + (d.l - l); }
        if (m.indexOf("n") >= 0) { t = Math.max(42, Math.min(d.t + d.h - MH, d.t + dy)); hh = d.h + (d.t - t); }
        Object.assign(w.style, { left: l + "px", top: t + "px", width: ww + "px", height: hh + "px" });
    };
    h.addEventListener("pointerdown", (e) => { if (e.target.closest("button")) return; inicio(e, "mover", h); });
    h.addEventListener("dblclick", (e) => { if (!e.target.closest("button")) shdMaxToggle(w); });
    w.querySelectorAll(".sx-rz").forEach((r) => r.addEventListener("pointerdown", (e) => inicio(e, r.dataset.rz, r)));
    w.addEventListener("pointerdown", () => shdAlFrente(w));
    w.addEventListener("pointermove", mover);
    ["pointerup", "pointercancel", "lostpointercapture"].forEach((n) => w.addEventListener(n, fin));
    window.addEventListener("blur", fin); document.addEventListener("pointerup", fin);
}

// =====================================================================
// V0.9.0 sx7: Shaders de FNF V-Slice con opciones propias, .frag adaptativo, .hxc complementado,
// varias ventanas de .frag y protección contra shaders que tapan la escena.
// =====================================================================
shd.imp = shd.imp || []; shd.fnfSh = shd.fnfSh || {};
let shdUidN = 0; function shdUid() { return "s" + (++shdUidN); }
const SHD_P = (k, label, tipo, def, o) => Object.assign({ k, label, tipo, def }, o || {});
const SHD_R = (k, label, def, min, max, step, o) => SHD_P(k, label, "range", def, Object.assign({ min, max, step }, o || {}));
function shdHexF(h, a) { const c = (shdHexRgb(h) || [255, 255, 255]).map((x) => x / 255); if (a != null) c.push(a); return c; }
function shdAdjP(p, base) { const g = (k) => +p[base ? "base" + k.charAt(0).toUpperCase() + k.slice(1) : k] || 0; return shdAdjust({ hue: g("hue"), saturation: g("saturation"), brightness: g("brightness"), contrast: g("contrast") }); }
function shdN4(n) { return String(+(+n || 0).toFixed(4)); }
function shdHxColor(h) { return "0xFF" + String(h || "#FFFFFF").replace("#", "").toUpperCase(); }
function shdVarDe(n) { let s = String(n || "shader").replace(/[^A-Za-z0-9_]/g, "_"); s = s.charAt(0).toLowerCase() + s.slice(1); if (/^\d/.test(s)) s = "s" + s; return /shader$/i.test(s) ? s : s + "Shader"; }
const SHD_ADJ4 = (lim) => [SHD_R("baseHue", "baseHue (tono)", 0, -180, 180, 1, { via: "adj" }), SHD_R("baseSaturation", "baseSaturation", 0, -100, 100, 1, { via: "adj" }), SHD_R("baseBrightness", "baseBrightness", 0, -lim, lim, 1, { via: "adj" }), SHD_R("baseContrast", "baseContrast", 0, -100, 100, 1, { via: "adj" })];
const SHD_BLEND = ["ADD (sin efecto)", "ALPHA (sin efecto)", "DARKEN", "DIFFERENCE", "ERASE (sin efecto)", "HARDLIGHT", "INVERT", "LAYER (sin efecto)", "LIGHTEN", "MULTIPLY (sin efecto)", "NORMAL (sin efecto)", "OVERLAY", "SCREEN (sin efecto)", "SHADER (sin efecto)", "SUBTRACT (sin efecto)", "COLORDODGE", "COLORBURN", "SOFTLIGHT", "EXCLUSION", "HUE", "SATURATION", "COLOR", "LUMINOSITY"];
// Catálogo: cada shader oficial con sus opciones predeterminadas (valores del constructor de FNF V-Slice o seguros para la cámara completa).
const SHD_FNF = {
    AdjustColorShader: { frag: "adjustColor", nombre: "Adjust Color", params: [SHD_R("hue", "hue (tono)", 0, -180, 180, 1), SHD_R("saturation", "saturation", 0, -100, 100, 1), SHD_R("brightness", "brightness", 0, -255, 255, 1), SHD_R("contrast", "contrast", 0, -100, 100, 1)], uni: (p) => shdAdjP(p) },
    DropShadowShader: { frag: "DropShadowShader", nombre: "Drop Shadow (rim-light)", porPj: true, nota: "En FNF se aplica a sprites (rim-light por transparencia). En la cámara completa se nota sobre todo el ajuste de color.",
        params: [SHD_P("color", "color", "color", "#FFFFFF"), SHD_R("angle", "angle (ángulo)", 0, 0, 360, 1), SHD_R("distance", "distance", 15, 0, 50, 0.5), SHD_R("strength", "strength", 1, 0, 1, 0.01), SHD_R("threshold", "threshold", 0.1, 0, 1, 0.01)].concat(SHD_ADJ4(255)),
        uni: (p) => Object.assign(shdAdjP(p, true), { dropColor: shdHexF(p.color), angCos: Math.cos(p.angle * Math.PI / 180), angSin: Math.sin(p.angle * Math.PI / 180), dist: +p.distance, str: +p.strength, thr: +p.threshold, useMask: 0, thr2: 0, uFrameBounds: [0, 0, 1, 1] }),
        extra: (v, p) => [v + ".setAdjustColor(" + [p.baseBrightness, p.baseHue, p.baseContrast, p.baseSaturation].map(shdN4).join(", ") + ");"] },
    RuntimeRainShader: { frag: "rain", nombre: "Rain (lluvia)", post: true, params: [SHD_R("intensity", "intensity (uIntensity)", 0.5, 0, 1, 0.01, { u: "uIntensity" }), SHD_R("scale", "scale (uScale)", 1, 0.1, 3, 0.05, { u: "uScale" }), SHD_P("rainColor", "rainColor (uRainColor)", "color", "#6680CC", { u: "uRainColor" }), SHD_R("puddleY", "puddleY (uPuddleY)", 0, 0, 2000, 1, { u: "uPuddleY" }), SHD_R("puddleScaleY", "puddleScaleY (uPuddleScaleY)", 0, 0, 1, 0.01, { u: "uPuddleScaleY" })],
        fijos: { numLights: 0, uSpriteMode: 0 }, upd: (v) => [v + ".updateViewInfo(FlxG.width, FlxG.height, FlxG.camera);", v + ".update(event.elapsed);"] },
    WiggleEffectRuntime: { frag: "wiggle", nombre: "Wiggle", imps: ["funkin.graphics.shaders.WiggleEffectType"], ctorArgs: ["waveSpeed", "waveFrequency", "waveAmplitude", "effectType"],
        params: [SHD_P("effectType", "effectType", "select", 0, { u: "effectType", ops: SHD_WIGGLE, enumN: "WiggleEffectType", via: "ctor" }), SHD_R("waveSpeed", "waveSpeed (uSpeed)", 2, 0, 10, 0.1, { u: "uSpeed", via: "ctor" }), SHD_R("waveFrequency", "waveFrequency (uFrequency)", 5, 0, 20, 0.1, { u: "uFrequency", via: "ctor" }), SHD_R("waveAmplitude", "waveAmplitude (uWaveAmplitude)", 0.02, 0, 0.1, 0.001, { u: "uWaveAmplitude", via: "ctor" })],
        nuevo: (p) => "new WiggleEffectRuntime(" + [p.waveSpeed, p.waveFrequency, p.waveAmplitude].map(shdN4).join(", ") + ", WiggleEffectType." + SHD_WIGGLE[p.effectType | 0] + ")", upd: (v) => [v + ".update(event.elapsed);"] },
    ColorSwap: { frag: "ColorSwap", nombre: "Color Swap", ref: (v) => v + ".shader", dataPath: ".shader",
        params: [SHD_R("hueShift", "uTime (desplaza el tono)", 0, 0, 1, 0.01, { u: "uTime", via: "data" }), SHD_R("money", "money", 0, 0, 1, 0.01, { u: "money", via: "data" }), SHD_P("hasOutline", "hasOutline (awesomeOutline)", "bool", false, { u: "awesomeOutline" })] },
    GaussianBlurShader: { frag: "gaussianBlur", nombre: "Gaussian Blur", ctorArgs: ["amount"], params: [SHD_R("amount", "amount (_amount)", 1, 0, 10, 0.1, { u: "_amount", via: "ctor" })], nuevo: (p) => "new GaussianBlurShader(" + shdN4(p.amount) + ")" },
    Grayscale: { frag: "grayscale", nombre: "Grayscale", ctorArgs: ["amount"], params: [SHD_R("amount", "amount (intensidad)", 1, 0, 1, 0.01, { u: "_amount", via: "ctor" })], nuevo: (p) => "new Grayscale(" + shdN4(p.amount) + ")" },
    HSVShader: { frag: "hsv", nombre: "HSV", ctorArgs: ["hue", "saturation", "value"], params: [SHD_R("hue", "hue (_hue)", 1, 0, 2, 0.01, { u: "_hue", via: "ctor" }), SHD_R("saturation", "saturation (_sat)", 1, 0, 2, 0.01, { u: "_sat", via: "ctor" }), SHD_R("value", "value (_val)", 1, 0, 2, 0.01, { u: "_val", via: "ctor" })], nuevo: (p) => "new HSVShader(" + [p.hue, p.saturation, p.value].map(shdN4).join(", ") + ")" },
    InverseDotsShader: { frag: "InverseDots", nombre: "Inverse Dots", ctorArgs: ["amount"], params: [SHD_R("amount", "amount (_amount)", 1, 0, 1, 0.01, { u: "_amount", via: "ctor" })], nuevo: (p) => "new InverseDotsShader(" + shdN4(p.amount) + ")" },
    MosaicEffect: { frag: "mosaic", nombre: "Mosaic", params: [SHD_R("blockSize", "uBlocksize (tamaño de bloque)", 8, 1, 64, 1, { u: "uBlocksize", vec2: true, via: "none" })], extra: (v, p) => [v + ".setBlockSize(" + shdN4(p.blockSize) + ", " + shdN4(p.blockSize) + ");"] },
    pixel: { frag: "pixel", nombre: "Pixel (pixel.frag)", clase: false, params: [], nota: "pixel.frag no tiene uniforms: el tamaño de píxel está fijo en el .frag." },
    WaveShader: { frag: "WaveShader", nombre: "Wave", params: [], nota: "WaveShader no tiene uniforms: amplitud, frecuencia y velocidad están fijas en su .frag." },
    OverlayBlend: { frag: "OverlayBlend", nombre: "Overlay Blend", nota: "funnyShit (textura extra) usa la escena para no tapar la imagen.", params: [SHD_R("funnyX", "funnyX (xPos)", 0, -1, 1, 0.01, { u: "xPos" }), SHD_R("funnyY", "funnyY (yPos)", 0, -1, 1, 0.01, { u: "yPos" }), SHD_R("alphaShit", "alphaShit", 0, 0, 1, 0.01, { u: "alphaShit", via: "data" })] },
    MultiplyShader: { frag: "MultiplyShader", nombre: "Multiply", params: [SHD_P("blendColor", "uBlendColor", "color", "#FFFFFF", { u: "uBlendColor", rgba: true, alphaK: "blendAlpha", via: "data" }), SHD_R("blendAlpha", "uBlendColor (alfa)", 1, 0, 1, 0.01, { via: "none" })] },
    BlueFade: { frag: "BlueFade", nombre: "Blue Fade", params: [SHD_R("fadeVal", "fadeVal (fadeAmt)", 1, 0, 1, 0.01, { u: "fadeAmt" })] },
    PureColor: { frag: "PureColor", nombre: "Pure Color", ctorArgs: ["col"], nota: "colorSet = true pinta TODO de un solo color (es su función); por defecto está apagado.", params: [SHD_P("col", "col (funnyColor)", "color", "#FFFFFF", { u: "funnyColor", rgba: true, via: "ctor" }), SHD_P("colorSet", "colorSet (colSet)", "bool", false, { u: "colSet" })], nuevo: (p) => "new PureColor(" + shdHxColor(p.col) + ")" },
    StrokeShader: { frag: "StrokeShader", nombre: "Stroke", ctorArgs: ["col", "width", "height"], params: [SHD_P("col", "col (color)", "color", "#FFFFFF", { u: "color", rgba: true, via: "ctor" }), SHD_R("width", "width (size.x)", 1, 0, 20, 0.5, { u: "size", idx: 0, via: "ctor" }), SHD_R("height", "height (size.y)", 1, 0, 20, 0.5, { u: "size", idx: 1, via: "ctor" })], nuevo: (p) => "new StrokeShader(" + shdHxColor(p.col) + ", " + shdN4(p.width) + ", " + shdN4(p.height) + ")" },
    ScreenWipeShader: { frag: "ScreenWipeShader", nombre: "Screen Wipe", nota: "funnyShit (textura extra) usa la escena.", params: [SHD_R("daAlphaShit", "daAlphaShit (alphaShit)", 0, 0, 1, 0.01, { u: "alphaShit" })] },
    AngleMask: { frag: "AngleMask", nombre: "Angle Mask", params: [SHD_P("extraColor", "extraColor (extraTint)", "color", "#FFFFFF", { u: "extraTint" }), SHD_R("endX", "endPosition.x", 90, 0, 1280, 1, { u: "endPosition", idx: 0, via: "data" }), SHD_R("endY", "endPosition.y", 100, 0, 720, 1, { u: "endPosition", idx: 1, via: "data" })] },
    LeftMaskShader: { frag: "LeftMaskShader", nombre: "Left Mask", params: [SHD_R("swagMaskX", "swagMaskX (maskX)", 0, 0, 1280, 1, { u: "maskX" }), SHD_R("swagSprX", "swagSprX (sprX)", 0, 0, 1280, 1, { u: "sprX" })], fijos: { uvFrameX: 0, uvFrameY: 0 } },
    TextureSwap: { frag: "TextureSwap", nombre: "Texture Swap", nota: "image (textura a cambiar) usa la escena; en el juego usa loadSwapImage().", params: [SHD_R("amount", "amount (fadeAmount)", 1, 0, 1, 0.01, { u: "fadeAmount" })], extra: (v) => ["// " + v + ".loadSwapImage(Paths.image('tu/imagen'));"] },
    SserafimShader: { frag: "SserafimShader", nombre: "Sserafim", ctorArgs: ["isCharacter"], params: [SHD_R("darkenAmount", "darkenAmount (darkAmt)", 0, 0, 1, 0.01, { u: "darkAmt" }), SHD_P("pulseLightColor", "pulseLightColor (lightColor)", "color", "#FFFFFF", { u: "lightColor" }), SHD_R("pulseLightStrength", "pulseLightStrength", 0, 0, 1, 0.01, { u: "pulseStrength" }), SHD_R("truckLightStrength", "truckLightStrength", 0, 0, 1, 0.01, { u: "truckStrength" }), SHD_P("isCharacter", "isCharacter (isChar)", "bool", false, { u: "isChar", via: "ctor" })]
        .concat([SHD_R("baseHue", "baseHue (hue)", 0, -180, 180, 1, { u: "hue", via: "adj" }), SHD_R("baseSaturation", "baseSaturation", 0, -100, 100, 1, { u: "saturation", via: "adj" }), SHD_R("baseBrightness", "baseBrightness", 0, -100, 100, 1, { u: "brightness", via: "adj" }), SHD_R("baseContrast", "baseContrast", 0, -100, 100, 1, { u: "contrast", via: "adj" })]),
        nuevo: (p) => "new SserafimShader(" + (p.isCharacter ? "true" : "false") + ")", extra: (v, p) => [v + ".setAdjustColor(" + [p.baseBrightness, p.baseHue, p.baseContrast, p.baseSaturation].map(shdN4).join(", ") + ");"] },
    PuddleShader: { frag: "puddle", nombre: "Puddle", params: [], nota: "puddle.frag no tiene uniforms: crea una máscara (pinta la transparencia en blanco), por eso sobre la cámara completa se ve de un solo color." },
    building: { frag: "building", nombre: "Building (building.frag)", clase: false, params: [SHD_R("alphaShit", "alphaShit", 0, 0, 1, 0.01, { u: "alphaShit", via: "set" })] },
    RuntimeCustomBlendShader: { frag: "customBlend", nombre: "Custom Blend", post: true, upd: (v) => [v + ".updateViewInfo(FlxG.width, FlxG.height, FlxG.camera);"], nota: "sourceSwag / backgroundSwag usan la escena.", params: [SHD_P("blendMode", "blendMode", "select", 11, { u: "blendMode", ops: SHD_BLEND, via: "set", int: true })] }
};
function shdFnfDef(clase) { const p = {}; ((SHD_FNF[clase] || {}).params || []).forEach((c) => { p[c.k] = c.def; }); return p; }
function shdUniGen(def, p) {
    const o = {};
    (def.params || []).forEach((c) => {
        if (!c.u) return; let v = p[c.k];
        if (c.tipo === "color") v = shdHexF(v, c.rgba ? (c.alphaK ? +p[c.alphaK] : 1) : null);
        else if (c.tipo === "bool") v = v ? 1 : 0; else v = +v || 0;
        if (c.vec2) v = [v, v];
        if (c.idx != null) { if (!Array.isArray(o[c.u])) o[c.u] = []; o[c.u][c.idx] = v; } else o[c.u] = v;
    });
    return Object.assign(o, def.fijos || {});
}
function shdFnfVals(clase, p) { const d = SHD_FNF[clase]; if (!d) return {}; return Object.assign(shdUniGen(d, p), d.uni ? d.uni(p) : {}); }
function shdSetHx(v, params, vals) {
    const L = [], hechos = new Set();
    params.forEach((c) => {
        if (!c.u || hechos.has(c.u) || c.via === "ctor" || c.via === "none" || c.via === "adj" || c.via === "data" || c.via === "prop") return; hechos.add(c.u); const x = vals[c.u];
        if (c.tipo === "bool") L.push(v + ".setBool('" + c.u + "', " + (x ? "true" : "false") + ");");
        else if (Array.isArray(x)) L.push(v + ".setFloatArray('" + c.u + "', [" + x.map(shdN4).join(", ") + "]);");
        else if (c.int) L.push(v + ".setInt('" + c.u + "', " + Math.round(x) + ");");
        else L.push(v + ".setFloat('" + c.u + "', " + shdN4(x) + ");");
    });
    return L;
}
function shdHxVal(c, v) { if (c.tipo === "color") return shdHxColor(v); if (c.tipo === "bool") return v ? "true" : "false"; if (c.tipo === "select" && c.enumN) return c.enumN + "." + c.ops[v | 0]; return shdN4(v); }
function shdFnfHx(clase, v, p) {
    const d = SHD_FNF[clase], L = [], vals = shdFnfVals(clase, p);
    L.push(v + " = " + (d.nuevo ? d.nuevo(p) : d.clase === false ? "new FlxRuntimeShader(Assets.getText(Paths.frag('" + d.frag + "')))" : "new " + clase + "()") + ";");
    const datos = [];
    d.params.forEach((c) => {
        const via = c.via || (d.clase === false ? "set" : "prop");
        if (via === "prop") L.push(v + "." + c.k + " = " + shdHxVal(c, p[c.k]) + ";");
        else if (via === "data" && c.u && datos.indexOf(c.u) < 0) datos.push(c.u);
    });
    datos.forEach((u) => { const x = vals[u]; L.push(v + (d.dataPath || ".data") + "." + u + ".value = [" + (Array.isArray(x) ? x.map(shdN4).join(", ") : shdN4(x)) + "];"); });
    shdSetHx(v, d.params.map((c) => (c.via || (d.clase === false ? "set" : "prop")) === "set" ? Object.assign({}, c, { via: "set" }) : Object.assign({}, c, { via: "none" })), vals).forEach((x) => L.push(x));
    if (d.extra) d.extra(v, p).forEach((x) => L.push(x));
    return L;
}

// ---------- Selector de shaders FNF V-Slice (panel) ----------
function shdFnfEstado() { if (!shd.fnf) shd.fnf = { sel: "AdjustColorShader", act: {} }; if (!SHD_FNF[shd.fnf.sel]) shd.fnf.sel = "AdjustColorShader"; return shd.fnf; }
function shdFnfGuardar() { if (shd.arch) shd.arch.fnf = JSON.parse(JSON.stringify(shdFnfEstado())); }
async function shdFnfShader(clase) {
    const F = shdFnfEstado(), d = SHD_FNF[clase]; let s = shd.fnfSh[clase];
    if (!s) {
        const of = await shdFragOficial(d.frag);
        s = { uid: shdUid(), origen: "fnf", clase, var: shdVarDe(clase), fragNom: of ? of.key : d.frag, frag: of ? of.src : "", oficial: true, post: !!d.post, vals: {}, on: true, error: "", prog: null };
        if (s.frag) shdCompilar(s); else s.error = "No se encontró " + d.frag + ".frag en Shaders/.";
        shd.fnfSh[clase] = s;
    }
    s.vals = shdFnfVals(clase, F.act[clase] ? F.act[clase].p : shdFnfDef(clase)); s.probado = false; s.intentos = 0;
    return s;
}
function shdFnfActivos() { const F = shdFnfEstado(); return Object.keys(F.act).map((k) => shd.fnfSh[k]).filter(Boolean); }
async function shdFnfActivar(clase, on) {
    const F = shdFnfEstado();
    if (on) { if (!F.act[clase]) F.act[clase] = { p: shdFnfDef(clase) }; await shdFnfShader(clase); } else delete F.act[clase];
    shdFnfGuardar(); shdPanel(); shdRefrescar();
}

// ---------- .frag importados (modo .frag ↔ .hxc) ----------
const SHD_AUTO_U = /^(bitmap|openfl_\w+|hasTransform|hasColorTransform|uScreenResolution|uCameraBounds|uFrameBounds|iResolution|uTime|iTime|u_time|time|uTimer|_time|elapsed|iGlobalTime)$/i;
function shdFragParams(src) {
    const out = [], re = /uniform\s+(?:(?:lowp|mediump|highp)\s+)?(float|int|bool|vec2|vec3|vec4)\s+(\w+)\s*(\[[^\]]*\])?\s*(?:=\s*([^;]+))?;/g; let m;
    const s = String(src || "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
    while ((m = re.exec(s))) {
        const ty = m[1], n = m[2], arr = m[3], ini = m[4]; if (arr || SHD_AUTO_U.test(n)) continue;
        const d = ini != null ? shdNum(ini) : undefined;
        if (ty === "bool") { out.push(SHD_P(n, n, "bool", !!d, { u: n, via: "set" })); continue; }
        if ((ty === "vec3" || ty === "vec4") && /col|colou?r|tint|light|rgb|shadow|glow|fog|tone/i.test(n)) {
            const a = Array.isArray(d) ? d : [1, 1, 1, 1];
            out.push(SHD_P(n, n, "color", shdHex(a.slice(0, 3).map((x) => x * 255)), { u: n, via: "set", rgba: ty === "vec4", alphaK: ty === "vec4" ? n + ".a" : null }));
            if (ty === "vec4") out.push(SHD_R(n + ".a", n + " (alfa)", a[3] ?? 1, 0, 1, 0.01, { via: "none" }));
            continue;
        }
        const nc = ty === "float" || ty === "int" ? 1 : +ty.slice(3), arrD = Array.isArray(d) ? d : (typeof d === "number" ? [d] : []);
        for (let i = 0; i < nc; i++) {
            let v = arrD[i] ?? arrD[0];
            if (v == null) v = /scale|size|zoom|mult|speed|freq|amount|intensity|strength|alpha|opacity|bright|contrast|sat|val/i.test(n) ? 1 : 0;
            const neg = /hue|angle|offset|shift|x$|y$|pos|dir|bend|tilt/i.test(n) || v < 0;
            let mx = Math.abs(v) > 1 ? Math.ceil(Math.abs(v) * 4) : (/angle|deg/i.test(n) ? 360 : (/size|radius|dist|pix|block|count|num|steps|samples/i.test(n) ? 32 : 1));
            if (ty === "int") mx = Math.max(mx, 10);
            const nm = nc > 1 ? n + "." + "xyzw"[i] : n;
            out.push(SHD_R(nm, nm, v, neg ? -mx : 0, mx, ty === "int" ? 1 : +(mx / 200).toPrecision(2), { u: n, via: "set", int: ty === "int", idx: nc > 1 ? i : null }));
        }
    }
    return out;
}
function shdNuevoFragImp(nombre, texto, guardado) {
    const params = shdFragParams(texto), p = {}; params.forEach((c) => { p[c.k] = c.def; });
    if (guardado && guardado.p) Object.assign(p, guardado.p);
    const n = shdBase(nombre) || "importado";
    const sh = { uid: shdUid(), origen: "frag", clase: "FlxRuntimeShader", var: shdVarDe(n), fragNom: n, nombreArchivo: nombre, frag: String(texto || ""), oficial: false, importado: true, params, p, implementado: !!(guardado && guardado.impl), dest: (guardado && guardado.dest) || null, quitar: (guardado && guardado.quitar) || [], extra: (guardado && guardado.extra) || [], on: !(guardado && guardado.on === false), vals: {}, post: false, error: "", prog: null };
    sh.post = /\bscreenCoord\b|screenToWorld|uCameraBounds/.test(sh.frag);
    sh.vals = shdUniGen({ params }, p); shdCompilar(sh); return sh;
}
function shdHxcRefiere(n) {
    if (!shd.hxc || !n) return false; const e = String(n).replace(/[^\w-]/g, (c) => "\\" + c);
    return new RegExp("Paths\\.frag\\(\\s*['\"]" + e + "['\"]|['\"/]" + e + "\\.frag['\"]", "i").test(String(shd.hxc.texto || ""));
}
function shdFragEstado(s) { if (!s.prog) return "error"; if (shd.hxc && shdHxcRefiere(s.fragNom)) return "hxc"; if (shd.hxc && !s.implementado) return "espera"; return "aplicado"; }
async function shdImportarFrag(fs, w) {
    if (!shd.abierto) return; const res = [];
    for (const f of fs) {
        let t; try { t = await f.text(); } catch (e) { continue; }
        const n = shdBase(f.name); shd.imp = shd.imp.filter((s) => s.fragNom !== n);
        const sh = shdNuevoFragImp(f.name, t); shd.imp.push(sh); res.push(sh);
    }
    if (!res.length) return shdToast("No se pudo leer el .frag.");
    shdGuardarFrags();
    if (shd.hxc && res.some((s) => shdHxcRefiere(s.fragNom))) await shdAplicarHxc(shd.hxc.nombre, shd.hxc.texto, true);
    shd.panelTab = "frag"; shdPanel(); shdRefrescar();
    const last = res[res.length - 1];
    if (w && w.dataset.extra) { w.dataset.uid = last.uid; shdVentanaPintar(w); }
    else { const v = shdVentana("frag"); if (v) { v.dataset.sel = Math.max(0, shdListaFrag().indexOf(last)); shdVentanaPintar(v); } }
    const e = shdFragEstado(last);
    shdToast(e === "error" ? "El .frag tiene errores de compilación: revísalos en la Vista previa de .frag." : e === "espera" ? "\"" + last.fragNom + ".frag\" espera ser implementado en el .hxc (o usa «Implementar en el .hxc»)." : e === "hxc" ? "\"" + last.fragNom + ".frag\" aplicado con los valores del .hxc ✔" : "\"" + last.fragNom + ".frag\" aplicado: ajusta sus opciones en el panel .frag ✔");
}

// ---------- Lista de shaders que se dibujan (orden: .hxc → FNF → .frag → Paleta) ----------
function shdListaFrag() { return shd.shaders.filter((s) => s.frag).concat(shdFnfActivos(), shd.imp, shdEfxLista()); }
function shdRefrescar() {
    clearTimeout(shd.refT);
    shd.refT = setTimeout(() => { shdPintarArchivos(); document.querySelectorAll("#shd-editor .sx-win").forEach((w) => shdVentanaPintar(w)); }, 120);
}

// ---------- WebGL multipaso (ping-pong de FBOs) ----------
function shdGLSubir() {
    const G = shd.gl, gl = G.gl; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, G.escena);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, document.getElementById("sx-cv"));
}
// Texturas extra: las máscaras quedan vacías; cualquier otra textura que el shader pida (funnyShit, image, sourceSwag…) usa la escena,
// así un shader que necesita una imagen externa no deja la pantalla negra o de un solo color.
const SHD_MASCARAS = /^(altMask|uMask|uLightMap)$/;
function shdGLPase(sh, src, fb, seg, G0, W0, H0) {
    const G = G0 || shd.gl, gl = G.gl, VW = W0 || SHD_W, VH = H0 || SHD_H, ID3 = [1, 0, 0, 0, 1, 0, 0, 0, 1], ID4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb ? fb.f : null); gl.viewport(0, 0, VW, VH);
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.clearColor(0, 0, 0, G0 ? 0 : 1); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(sh.prog); gl.bindBuffer(gl.ARRAY_BUFFER, G.buf); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    let unidad = 0;
    sh.unis.forEach((u) => {
        if (u.name === "uFbo") return gl.uniform1f(u.loc, fb ? 1 : 0);
        if (u.type === gl.SAMPLER_2D) { gl.activeTexture(gl.TEXTURE0 + unidad); gl.bindTexture(gl.TEXTURE_2D, SHD_MASCARAS.test(u.name) ? G.vacio : src); gl.uniform1i(u.loc, unidad); unidad++; return; }
        const v = shdValor(sh, u.name, seg);
        switch (u.type) {
            case gl.FLOAT: if (u.size > 1) gl.uniform1fv(u.loc, shdArr(v, u.size, [])); else gl.uniform1f(u.loc, +(Array.isArray(v) ? v[0] : v) || 0); break;
            case gl.FLOAT_VEC2: gl.uniform2fv(u.loc, shdArr(v, 2, [])); break;
            case gl.FLOAT_VEC3: gl.uniform3fv(u.loc, shdArr(v, 3, [])); break;
            case gl.FLOAT_VEC4: gl.uniform4fv(u.loc, shdArr(v, 4, [])); break;
            case gl.INT: case gl.BOOL: gl.uniform1i(u.loc, Math.round(+(Array.isArray(v) ? v[0] : v) || 0)); break;
            case gl.FLOAT_MAT3: gl.uniformMatrix3fv(u.loc, false, shdArr(v == null ? ID3 : v, 9, ID3)); break;
            case gl.FLOAT_MAT4: gl.uniformMatrix4fv(u.loc, false, shdArr(v == null ? ID4 : v, 16, ID4)); break;
            case gl.FLOAT_MAT2: gl.uniformMatrix2fv(u.loc, false, shdArr(v == null ? [1, 0, 0, 1] : v, 4, [1, 0, 0, 1])); break;
        }
    });
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    for (let i = unidad - 1; i >= 0; i--) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, null); }
    gl.activeTexture(gl.TEXTURE0);
}
function shdGLRender(lista, seg) {
    const G = shd.gl; shdGLSubir(); let src = G.escena;
    lista.forEach((sh, idx) => { const fb = idx === lista.length - 1 ? null : G.fbs[idx % 2]; shdGLPase(sh, src, fb, seg); if (fb) src = fb.t; });
    G.gl.bindFramebuffer(G.gl.FRAMEBUFFER, null);
}
// Protección: si un shader deja la escena de un solo color (p. ej. contrast = 0 o una textura que falta), se detecta.
function shdLumaDesv(d, paso) { let n = 0, s = 0, s2 = 0; for (let i = 0; i < d.length; i += 4 * paso) { const l = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; s += l; s2 += l * l; n++; } const m = s / Math.max(1, n); return Math.sqrt(Math.max(0, s2 / Math.max(1, n) - m * m)); }
function shdProbar(sh, seg) {
    sh.probado = true; sh.planoAviso = false;
    const G = shd.gl; if (!G || !sh.prog) return; const gl = G.gl;
    let dIn; try { dIn = shdLumaDesv(document.getElementById("sx-cv").getContext("2d").getImageData(0, 0, SHD_W, SHD_H).data, 97); } catch (e) { return; }
    if (dIn < 6) { sh.probado = false; return; }
    shdGLSubir(); shdGLPase(sh, G.escena, G.fbs[0], seg);
    const px = new Uint8Array(SHD_W * SHD_H * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, G.fbs[0].f); gl.readPixels(0, 0, SHD_W, SHD_H, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    sh.desv = shdLumaDesv(px, 97);
    if (sh.desv < 1.5) {
        if (sh.origen === "hxc") { sh.plano = true; sh.error = "Dejaba la vista previa de un solo color: no se aplica en la vista previa (revisa sus valores en el .hxc)."; }
        else sh.planoAviso = true;
        shdRefrescar(); if (sh.origen !== "hxc") shdPanelSuave();
    }
}
function shdPanelSuave() { clearTimeout(shd.panT); shd.panT = setTimeout(() => { const a = document.activeElement; if (a && a.closest && a.closest("#sx-pal-b") && /INPUT|SELECT/.test(a.tagName)) return; shdPanel(); }, 400); }
function shdPresentar(seg) {
    const cg = document.getElementById("sx-gl"), c2 = document.getElementById("sx-cv");
    let act = shdActivos();
    if (act.length && !shd.gl) shdGL();
    if (act.length && shd.gl) {
        act.forEach((s) => { if (!s.probado && (s.intentos = (s.intentos || 0) + 1) < 120) shdProbar(s, seg); });
        act = act.filter((s) => !s.plano);
    }
    if (act.length && shd.gl) { cg.hidden = false; cg.style.display = ""; shd.glMostrado = true; c2.classList.add("sx-oculto"); try { shdGLRender(act, seg); } catch (e) { console.warn("WebGL", e); } }
    else { cg.hidden = true; cg.style.display = "none"; c2.classList.remove("sx-oculto"); if (shd.gl && shd.glMostrado) { const gl = shd.gl.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); } shd.glMostrado = false; }
}

// ---------- Valores de un shader del .hxc usando el catálogo (props, argumentos del constructor y setAdjustColor) ----------
function shdColorDe(raw) { const v = shdNum(raw); if (typeof v === "number") return shdHex([(v >> 16) & 255, (v >> 8) & 255, v & 255]); const m = String(raw || "").match(/FlxColor\.(\w+)/); const t = { WHITE: "#FFFFFF", BLACK: "#000000", RED: "#FF0000", GREEN: "#008000", BLUE: "#0000FF", YELLOW: "#FFFF00", PURPLE: "#800080", CYAN: "#00FFFF", MAGENTA: "#FF00FF", ORANGE: "#FFA500", PINK: "#FFC0CB", GRAY: "#808080", LIME: "#00FF00" }; return m && t[m[1].toUpperCase()] || null; }
function shdValsHxc(s, texto) {
    const d = SHD_FNF[s.clase]; if (!d) return s.vals;
    const p = shdFnfDef(s.clase), pon = (c, raw) => {
        if (c.tipo === "color") { const h = shdColorDe(raw); if (h) p[c.k] = h; }
        else if (c.tipo === "bool") p[c.k] = /true|1/i.test(String(raw));
        else if (c.tipo === "select") p[c.k] = c.k === "effectType" ? shdWiggleTipo(raw) : (+shdNum(raw) || 0);
        else { const v = shdNum(raw); if (typeof v === "number") p[c.k] = v; }
    };
    (d.ctorArgs || []).forEach((k, i) => { const a = s.args && s.args[i]; const c = d.params.find((x) => x.k === k); if (c && a != null && a !== "") pon(c, a); });
    d.params.forEach((c) => { if (s.props && c.k in s.props) pon(c, s.props[c.k]); });
    if (s.var) { const m = String(texto || "").match(new RegExp("\\b" + s.var.replace(/\./g, "\\.") + "\\.setAdjustColor\\(([^)]*)\\)")); if (m) { const a = shdArgs(m[1]).map(shdNum); ["baseBrightness", "baseHue", "baseContrast", "baseSaturation"].forEach((k, i) => { if (typeof a[i] === "number" && k in p) p[k] = a[i]; }); } }
    const expl = {}; Object.keys(s.vals || {}).forEach((k) => { if (!(k in p)) expl[k] = s.vals[k]; });
    return Object.assign(shdFnfVals(s.clase, p), expl);
}

// ---------- .hxc: base o importado + shaders del editor inyectados (sin borrar sus funciones) ----------
function shdPalHxc() {
    const p = shdPal(); if (!p.on) return []; const c = shdPalRgb().map((x) => +(x / 255).toFixed(3));
    return ["// Paleta de colores " + shdHex(shdPalRgb()) + ": guarda «gcdPaletaSombras» (Vista previa de .frag) como assets/shaders/gcdPaletaSombras.frag",
        "paletaSombras = new FlxRuntimeShader(Assets.getText(Paths.frag('gcdPaletaSombras')));", "paletaSombras.setFloatArray('dropColor', [" + c.join(", ") + "]);",
        "paletaSombras.setFloat('ang', " + p.ang + ");", "paletaSombras.setFloat('dist', " + p.dist + ");", "paletaSombras.setFloat('str', " + p.str + ");"];
}
function shdCierre(T, a) {
    let n = 1, q = null;
    for (let k = a; k < T.length; k++) { const ch = T[k];
        if (q) { if (ch === "\\") k++; else if (ch === q) q = null; continue; }
        if (ch === '"' || ch === "'") { q = ch; continue; }
        if (ch === "/" && T[k + 1] === "/") { const e = T.indexOf("\n", k); k = e < 0 ? T.length : e; continue; }
        if (ch === "/" && T[k + 1] === "*") { const e = T.indexOf("*/", k + 2); k = e < 0 ? T.length : e + 1; continue; }
        if (ch === "{") n++; else if (ch === "}" && --n === 0) return k; }
    return -1;
}
function shdEnFuncion(T, reF, reSuper, lineas, cab) {
    const m = reF.exec(T), bloque = lineas.join("\n");
    if (m) { const a = m.index + m[0].length, z = shdCierre(T, a), cuerpo = T.slice(a, z < 0 ? T.length : z), s = reSuper.exec(cuerpo); const k = s ? a + s.index + s[0].length : a; return T.slice(0, k) + "\n" + bloque + T.slice(k); }
    const cm = /\bclass\s+\w+[^{]*\{/.exec(T); const a = cm.index + cm[0].length, z = shdCierre(T, a), nueva = "\n" + cab + bloque + "\n  }\n";
    return z < 0 ? T + nueva : T.slice(0, z).replace(/\s*$/, "") + "\n" + nueva + T.slice(z);
}
function shdHxcBase() {
    const m = shd.meta; if (!m) return "";
    const id = m.stage.id || "stage", cls = id.replace(/(^|[^a-z0-9])([a-z0-9])/gi, (a, b, c) => c.toUpperCase()).replace(/^[^A-Za-z]+/, "") + "Stage";
    const L = ["// Base generada por Shader Editor GCD · V0.9.0 Shader Editor X Style Editor", "// Stage: " + m.stage.archivo + (m.stage.nombre ? " (" + m.stage.nombre + ")" : "") + " · cameraZoom " + m.stage.zoom, "//", "// Imágenes del stage (assetPath → archivo asignado):"];
    m.stage.props.forEach((p) => L.push("//   " + (p.name || "prop") + ": " + p.assetPath + " → " + (p.archivo || "sin imagen") + (p.datos ? " + " + p.datos : "") + " · position [" + p.position.join(", ") + "] · zIndex " + p.zIndex + " · scale " + JSON.stringify(p.scale) + " · scroll [" + p.scroll.join(", ") + "]"));
    L.push("//", "// Personajes:");
    const ks = Object.keys(m.personajes); if (!ks.length) L.push("//   (ninguno asignado)");
    ks.forEach((k) => { const p = m.personajes[k], pos = (shd.st && shd.st.pos[k]) || []; L.push("//   " + k + ": " + p.json + " (" + (p.nombre || "") + " · " + p.renderType + " · " + p.assetPath + ") · position [" + pos.join(", ") + "]" + (p.sprites && p.sprites.length ? " · sprites: " + p.sprites.join(", ") : "")); });
    L.push("", "import flixel.FlxG;", "import funkin.play.PlayState;", "import funkin.play.stage.Stage;", "import funkin.play.character.BaseCharacter;", "import funkin.play.character.CharacterType;", "",
        "class " + cls + " extends Stage", "{", "  function new()", "  {", "    super('" + id + "');", "  }", "", "  override function buildStage()", "  {", "    super.buildStage();", "  }", "}", "");
    return L.join("\n");
}
function shdHxcTexto() { return shdHxcFormato(shdInyectar(shd.hxc ? shd.hxc.texto : shdHxcBase(), shdExtrasHx()), shd.hxc ? shd.hxc.texto : ""); }

// ---------- Ventanas de vista previa (.hxc y varias de .frag) ----------
function shdVentana(tipo, extra) {
    const ed = document.getElementById("shd-editor"); if (!ed) return null;
    let w = extra ? null : ed.querySelector('.sx-win[data-tipo="' + tipo + '"]:not([data-extra])');
    if (!w) {
        w = document.createElement("div"); w.className = "sx-win"; w.dataset.tipo = tipo;
        let tit = tipo === "hxc" ? "Vista previa de .hxc" : "Vista previa de .frag";
        if (extra) { w.dataset.extra = "1"; shd.nWin = (shd.nWin || 1) + 1; tit += " #" + shd.nWin; }
        w.innerHTML = '<div class="sx-win-h"><i class="fa-solid ' + (tipo === "hxc" ? "fa-file-lines" : "fa-file-code") + '"></i><span>' + tit + '</span>' +
            '<button data-w="min" class="sx-wb">—</button><button data-w="max" class="sx-wb">□</button><button data-w="cerrar" title="Cerrar"><i class="fa-solid fa-xmark"></i></button></div><div class="sx-win-b"></div>' +
            ["n", "s", "e", "w", "ne", "nw", "se", "sw"].map((r) => '<span class="sx-rz sx-rz-' + r + '" data-rz="' + r + '"></span>').join("");
        ed.appendChild(w); shdArrastrable(w); shdBotonesWin(w);
        if (extra && tipo === "frag") { const L = shdListaFrag(), us = new Set([...ed.querySelectorAll('.sx-win[data-tipo="frag"]')].filter((x) => x !== w).map((x) => x.dataset.uid)); const f = L.find((x) => !us.has(x.uid)) || L[0]; if (f) w.dataset.uid = f.uid; }
        const n = ed.querySelectorAll(".sx-win").length, W = ed.clientWidth, H = ed.clientHeight;
        w.style.width = Math.max(280, Math.min(560, W - 24)) + "px"; w.style.height = Math.max(160, Math.min(460, H - 90)) + "px";
        w.style.left = Math.min(Math.max(0, W - 300), 60 + n * 30) + "px"; w.style.top = Math.min(Math.max(42, H - 180), 70 + n * 30) + "px";
    }
    if (w.classList.contains("sx-min")) shdMinToggle(w);
    shdAlFrente(w); shdVentanaPintar(w); return w;
}
function shdEstadoTxt(s) {
    if (s.efectos) return s.prog ? ["ok", "aplicado · Efectos .frag → " + shdDestTxt(s.dest)] : ["mal", "error de compilación"];
    if (s.importado) { const e = shdFragEstado(s); return e === "error" ? ["mal", "error de compilación"] : e === "espera" ? ["esp", "espera ser implementado en el .hxc"] : e === "hxc" ? ["ok", "aplicado con los valores del .hxc"] : s.on === false ? ["esp", "desactivado"] : ["ok", shd.hxc ? "implementado en el .hxc" : "aplicado (modo .frag → genera el .hxc)"]; }
    if (s.plano) return ["mal", "no aplicado: dejaba la vista previa de un solo color"];
    if (!s.prog) return ["mal", "error"];
    return ["ok", s.origen === "fnf" ? "aplicado · selector FNF V-Slice" : "aplicado · del .hxc"];
}
function shdVentanaPintar0(w, sel, b) {
    if (w.dataset.tipo === "hxc") {
        const xs = shdExtrasHx().length;
        b.innerHTML = '<p class="sx-win-info">' + (shd.hxc ? "Importado: <b>" + shdEsc(shd.hxc.nombre) + "</b> (se conservan todas sus funciones)" : "Base del .hxc con los datos de los archivos asignados.") + (xs ? " · " + xs + " shader(s) del editor complementados (entre <b>// >>> Shader Editor GCD</b>)." : "") + '</p><pre class="sx-code">' + shdEsc(shdHxcTexto()) + "</pre>";
        return;
    }
    const barra = '<div class="sx-win-bar"><button class="sx-btn mini" data-c="agregar-frag"><i class="fa-solid fa-plus"></i> Agregar otro .frag</button>' + (w.dataset.extra ? '<button class="sx-btn mini" data-fw="importar"><i class="fa-solid fa-file-import"></i> Importar .frag en esta ventana</button>' : "") + "</div>";
    const L = shdListaFrag();
    if (!L.length) { b.innerHTML = '<p class="sx-win-info">Todavía no hay .frag. Usa <b>Archivo → Importar .frag</b>, elige un shader de <b>FNF V-Slice</b> en el panel, importa un <b>.hxc</b> o activa un <b>Efecto .frag</b>.</p>' + barra; return; }
    let s = null; const si = w.dataset.sel;
    if (sel != null) s = L[sel]; else if (si != null && si !== w.dataset.selUsado) s = L[+si];
    if (!s) s = L.find((x) => x.uid === w.dataset.uid) || L[Math.max(0, Math.min(L.length - 1, +si || 0))] || L[0];
    const i = L.indexOf(s); w.dataset.uid = s.uid; w.dataset.sel = w.dataset.selUsado = String(i); const et = shdEstadoTxt(s);
    const etq = (x) => x.origen === "fnf" ? "FNF " + x.clase : x.importado ? "importado" : x.efectos ? "Efectos .frag → " + shdDestTxt(x.dest) : x.origen === "hxc" ? "del .hxc" + (x.target ? " → " + SHD_PJ_NOM[x.target] : "") : x.clase;
    b.innerHTML = barra + '<select class="sx-win-sel sx-fsel" title="Elige un .frag ya creado">' + L.map((x, k) => '<option value="' + k + '"' + (k === i ? " selected" : "") + ">" + shdEsc(x.fragNom) + ".frag · " + shdEsc(etq(x)) + "</option>").join("") + "</select>" +
        '<p class="sx-win-info"><b>' + shdEsc(s.fragNom) + ".frag</b> · " + shdEsc(s.clase) + ' · <span class="' + (et[0] === "ok" ? "ok" : et[0] === "mal" ? "mal" : "esp") + '">' + shdEsc(et[1]) + "</span>" + (s.planoAviso ? ' · <span class="mal">⚠ con estos valores queda de un solo color</span>' : "") + "</p>" +
        (s.importado && shdFragEstado(s) === "espera" ? '<div class="sx-win-bar"><button class="sx-btn mini sx-pri" data-iimpl="' + s.uid + '"><i class="fa-solid fa-code-merge"></i> Implementar en el .hxc</button></div>' : "") +
        (s.error ? '<pre class="sx-code sx-err">' + shdEsc(s.error) + "</pre>" : "") + shdHxcValsTxt(s) + '<pre class="sx-code">' + shdEsc(s.frag) + "</pre>";
}

// ---------- Panel Shader Editor: pestañas Shaders FNF / .frag / Paleta ----------
function shdCtrlFmt(c, v) { if (c.tipo === "color") return String(v).toUpperCase(); if (c.tipo === "bool") return ""; if (c.tipo === "select") return c.ops[v | 0] || ""; const dec = Math.min(4, Math.max(0, -Math.floor(Math.log10(c.step || 1)))); return (+v).toFixed(dec); }
function shdCtrlHtml(sid, params, p) {
    return params.map((c) => {
        const at = 'data-sid="' + sid + '" data-pk="' + shdEsc(c.k) + '"', v = p[c.k];
        if (c.tipo === "bool") return '<label class="sx-ck"><input type="checkbox" ' + at + (v ? " checked" : "") + "><span>" + shdEsc(c.label) + "</span></label>";
        if (c.tipo === "color") return '<label class="sx-rg sx-rg2 sx-rgc"><span>' + shdEsc(c.label) + '</span><input type="color" ' + at + ' value="' + shdEsc(String(v).toLowerCase()) + '"><output>' + shdEsc(shdCtrlFmt(c, v)) + "</output></label>";
        if (c.tipo === "select") return '<label class="sx-rg sx-rg2"><span>' + shdEsc(c.label) + '</span><select class="sx-win-sel" ' + at + ">" + c.ops.map((o, i) => '<option value="' + i + '"' + (i === (v | 0) ? " selected" : "") + ">" + shdEsc(o) + "</option>").join("") + "</select><output></output></label>";
        return '<label class="sx-rg sx-rg2"><span>' + shdEsc(c.label) + '</span><input type="range" ' + at + ' min="' + c.min + '" max="' + c.max + '" step="' + c.step + '" value="' + v + '"><output>' + shdCtrlFmt(c, v) + "</output></label>";
    }).join("");
}
function shdPanel() {
    const b = document.getElementById("sx-pal-b"); if (!b) return; const t = shd.panelTab || "fnf";
    b.innerHTML = '<div class="sx-pp-tabs">' + [["fnf", "Shaders FNF", "fa-wand-magic-sparkles"], ["frag", ".frag", "fa-file-code"], ["pal", "Efectos .frag", "fa-bolt"]].map((x) => '<button data-pp="' + x[0] + '" class="' + (t === x[0] ? "on" : "") + '"><i class="fa-solid ' + x[2] + '"></i> ' + x[1] + (x[0] === "frag" && shd.imp.length ? " <b>" + shd.imp.length + "</b>" : x[0] === "fnf" && Object.keys(shdFnfEstado().act).length ? " <b>" + Object.keys(shdFnfEstado().act).length + "</b>" : x[0] === "pal" && shdPal().on ? " <b>●</b>" : "") + "</button>").join("") + '</div><div class="sx-pp" id="sx-pp"></div>';
    const c = document.getElementById("sx-pp");
    if (t === "pal") shdEfxPanel(c);
    else if (t === "fnf") shdFnfPanel(c); else shdFragPanel(c);
}
function shdFnfPanel(c) {
    const F = shdFnfEstado(), sel = F.sel, d = SHD_FNF[sel], a = F.act[sel], p = a ? a.p : shdFnfDef(sel), sh = shd.fnfSh[sel], act = Object.keys(F.act);
    let h = '<label class="sx-lbl">Shader de FNF V-Slice (Shaders/)</label><select class="sx-win-sel" id="sx-fnf-sel">' + Object.keys(SHD_FNF).map((k) => '<option value="' + k + '"' + (k === sel ? " selected" : "") + ">" + (F.act[k] ? "✓ " : "") + shdEsc(SHD_FNF[k].nombre) + "</option>").join("") + "</select>";
    if (act.length) h += '<div class="sx-chips">' + act.map((k) => '<span class="sx-chip' + (k === sel ? " on" : "") + '"><button data-fsel="' + k + '">' + shdEsc(SHD_FNF[k].nombre) + '</button><button data-fquitar="' + k + '" title="Quitar">✕</button></span>').join("") + "</div>";
    h += '<div class="sx-card"><div class="sx-card-h"><div><b>' + shdEsc(d.nombre) + "</b><small>" + shdEsc(d.frag) + ".frag" + (d.clase === false ? " · FlxRuntimeShader" : " · " + sel) + '</small></div><label class="sx-tg" title="Aplicar en la vista previa"><input type="checkbox" data-fon="' + sel + '"' + (a ? " checked" : "") + "><span></span></label></div>";
    h += shdDestHtml("fnf:" + sel, shdFnfDest(sel));
    if (d.nota) h += '<p class="sx-nota">' + shdEsc(d.nota) + "</p>";
    if (sh && a && sh.error) h += '<p class="sx-nota mal">' + shdEsc(String(sh.error).split("\n")[0]) + "</p>";
    if (sh && a && sh.planoAviso) h += '<p class="sx-nota mal">⚠ Con estos valores deja la vista previa de un solo color.</p>';
    h += d.params.length ? '<div class="sx-ctrls">' + shdCtrlHtml("fnf:" + sel, d.params, p) + "</div>" : '<p class="sx-nota">Sin opciones configurables.</p>';
    h += '<div class="sx-win-bar"><button class="sx-btn mini" data-freset="' + sel + '"><i class="fa-solid fa-rotate-left"></i> Predeterminados</button>' + (d.params.some((x) => x.tipo === "color") ? '<button class="sx-btn mini" data-fpal="' + sel + '"><i class="fa-solid fa-palette"></i> Color de la Paleta</button>' : "") + '<button class="sx-btn mini" data-fver="' + sel + '"><i class="fa-solid fa-eye"></i> .frag</button></div></div>';
    c.innerHTML = h;
}
function shdFragPanel(c) {
    let h = '<div class="sx-win-bar"><button class="sx-btn mini sx-pri" data-c="importar-frag"><i class="fa-solid fa-file-import"></i> Importar .frag</button><button class="sx-btn mini" data-c="agregar-frag"><i class="fa-solid fa-plus"></i> Agregar otro .frag</button></div>';
    h += '<p class="sx-nota">' + (shd.hxc ? "Con .hxc importado: el .frag se aplica si el .hxc lo usa (Paths.frag) o si lo implementas aquí." : "Sin .hxc: el editor se adapta al .frag, muestra sus opciones (uniforms) y genera el .hxc.") + "</p>";
    shd.imp.forEach((s) => {
        const e = shdFragEstado(s), et = shdEstadoTxt(s);
        h += '<div class="sx-card"><div class="sx-card-h"><div><b>' + shdEsc(s.fragNom) + '.frag</b><small class="sx-est ' + et[0] + '">' + shdEsc(et[1]) + "</small></div>" + (e === "aplicado" ? '<label class="sx-tg" title="Aplicar en la vista previa"><input type="checkbox" data-ion="' + s.uid + '"' + (s.on !== false ? " checked" : "") + "><span></span></label>" : "") + "</div>";
        if (e === "aplicado" || e === "hxc") h += shdDestHtml("imp:" + s.uid, shdImpDest(s));
        if (e === "error") h += '<pre class="sx-code sx-err">' + shdEsc(String(s.error).split("\n").slice(0, 3).join("\n")) + "</pre>";
        if (e === "espera") h += '<p class="sx-nota">No hace efecto en la vista previa hasta que el .hxc lo use.</p>';
        if (e === "hxc") h += shdHxcCtrlHtml(s);
        if (e === "aplicado") h += (s.planoAviso ? '<p class="sx-nota mal">⚠ Con estos valores deja la vista previa de un solo color.</p>' : "") + (s.params.length ? '<div class="sx-ctrls">' + shdCtrlHtml("frag:" + s.uid, s.params, s.p) + "</div>" : '<p class="sx-nota">Este .frag no pide opciones (uniforms).</p>');
        h += '<div class="sx-win-bar">' + (e === "espera" ? '<button class="sx-btn mini sx-pri" data-iimpl="' + s.uid + '"><i class="fa-solid fa-code-merge"></i> Implementar en el .hxc</button>' : "") + (s.implementado && shd.hxc && e === "aplicado" ? '<button class="sx-btn mini" data-iimpl="' + s.uid + '">Quitar del .hxc</button>' : "") + '<button class="sx-btn mini" data-iver="' + s.uid + '"><i class="fa-solid fa-eye"></i> Ver</button><button class="sx-btn mini" data-iquitar="' + s.uid + '"><i class="fa-solid fa-trash"></i></button></div></div>';
    });
    c.innerHTML = h;
}
async function shdCtrlCambio(el, fin) {
    const sid = el.dataset.sid, k = el.dataset.pk; let tgt, params, sh, cl = null, nuevo = false;
    if (sid.indexOf("hxcf:") === 0) return shdHxcCtrlCambio(el, sid, k);
    if (sid.indexOf("efx:") === 0) return shdEfxCtrlCambio(el, sid.slice(4), k);
    if (sid.indexOf("fnf:") === 0) { cl = sid.slice(4); const F = shdFnfEstado(); if (!F.act[cl]) { F.act[cl] = { p: shdFnfDef(cl) }; nuevo = true; } tgt = F.act[cl].p; params = SHD_FNF[cl].params; }
    else { sh = shd.imp.find((s) => "frag:" + s.uid === sid); if (!sh) return; tgt = sh.p; params = sh.params; }
    const c = params.find((x) => x.k === k); if (!c) return;
    tgt[k] = c.tipo === "bool" ? el.checked : c.tipo === "color" ? el.value.toUpperCase() : +el.value;
    const o = el.parentElement && el.parentElement.querySelector("output"); if (o) o.textContent = shdCtrlFmt(c, tgt[k]);
    if (cl) { await shdFnfShader(cl); shdFnfGuardar(); if (nuevo) shdPanel(); }
    else { sh.vals = shdUniGen({ params: sh.params }, sh.p); sh.probado = false; sh.intentos = 0; shdGuardarFrags(); }
    shdRefrescar();
}
function shdPanelEventos(ed) {
    const pb = ed.querySelector("#sx-pal-b");
    ed.addEventListener("click", async (e) => {
        const q = (a) => e.target.closest("[" + a + "]"), F = shdFnfEstado(); let x;
        if ((x = q("data-pp"))) { shd.panelTab = x.dataset.pp; return shdPanel(); }
        if ((x = q("data-hsel"))) { const [u, k] = x.dataset.hsel.split(":"); (shd.hxcSel = shd.hxcSel || {})[u] = k; return shdPanel(); }
        if ((x = q("data-dest"))) { const pr = x.dataset.dest.split("|"); return shdDestToggle(pr[0], pr[1]); }
        if ((x = q("data-dest-todos"))) return shdDestSet(x.dataset.destTodos, SHD_DEST.slice());
        if ((x = q("data-efx-abrir"))) { const E = shdEfxEst(), id = x.dataset.efxAbrir; E.abierto[id] = !E.abierto[id]; shdEfxGuardar(); return shdPanel(); }
        if ((x = q("data-efx-reset"))) { shdEfxReset(); return shdPanel(); }
        if ((x = q("data-efx-ver"))) { shdEfxCambio(); const ef = shdEfxLista()[0], w = shdVentana("frag"); if (w && ef) { w.dataset.uid = ef.uid; w.dataset.sel = String(shdListaFrag().indexOf(ef)); shdVentanaPintar(w); } return; }
        if ((x = q("data-fsel"))) { F.sel = x.dataset.fsel; shdFnfGuardar(); return shdPanel(); }
        if ((x = q("data-fquitar"))) return shdFnfActivar(x.dataset.fquitar, false);
        if ((x = q("data-freset"))) { const k = x.dataset.freset; if (F.act[k]) { F.act[k].p = shdFnfDef(k); await shdFnfShader(k); shdFnfGuardar(); shdRefrescar(); } return shdPanel(); }
        if ((x = q("data-fpal"))) { const k = x.dataset.fpal; if (!F.act[k]) F.act[k] = { p: shdFnfDef(k) }; SHD_FNF[k].params.filter((c) => c.tipo === "color").slice(0, 1).forEach((c) => { F.act[k].p[c.k] = shdHex(shdPalRgb()); }); await shdFnfShader(k); shdFnfGuardar(); shdPanel(); return shdRefrescar(); }
        if ((x = q("data-fver"))) { const k = x.dataset.fver; if (!F.act[k]) await shdFnfActivar(k, true); const w = shdVentana("frag"); if (w) { w.dataset.sel = Math.max(0, shdListaFrag().indexOf(shd.fnfSh[k])); shdVentanaPintar(w); } return; }
        if ((x = q("data-iimpl"))) { const s = shd.imp.find((y) => y.uid === x.dataset.iimpl); if (s) { s.implementado = !s.implementado; shdGuardarFrags(); shdPanel(); shdRefrescar(); shdToast(s.implementado ? "\"" + s.fragNom + ".frag\" implementado en el .hxc ✔" : "\"" + s.fragNom + ".frag\" quitado del .hxc."); } return; }
        if ((x = q("data-iver"))) { const s = shd.imp.find((y) => y.uid === x.dataset.iver); const w = shdVentana("frag"); if (w && s) { w.dataset.sel = Math.max(0, shdListaFrag().indexOf(s)); shdVentanaPintar(w); } return; }
        if ((x = q("data-iquitar"))) return shdQuitarImp(x.dataset.iquitar);
        if ((x = q("data-fw"))) { const w = x.closest(".sx-win"); return shdElegir(".frag,.glsl,.fs,.fsh,.txt", false, false, (fs) => shdImportarFrag(fs, w).catch((er) => shdToast("No se pudo importar el .frag: " + (er.message || er)))); }
    });
    if (!pb) return;
    pb.addEventListener("input", (e) => { const el = e.target; if (el.dataset && el.dataset.sid && el.type !== "checkbox" && el.tagName !== "SELECT") shdCtrlCambio(el); });
    pb.addEventListener("change", async (e) => {
        const el = e.target, F = shdFnfEstado();
        if (el.id === "sx-fnf-sel") { F.sel = el.value; shdFnfGuardar(); return shdPanel(); }
        if (el.dataset.fon) return shdFnfActivar(el.dataset.fon, el.checked);
        if (el.dataset.efxOn) { const id = el.dataset.efxOn, E = shdEfxEst(); if (id === "rim") { shdPal().on = el.checked; shdPalCambio(); } else { E.on[id] = el.checked; if (el.checked) E.abierto[id] = true; shdEfxCambio(); } return shdPanel(); }
        if (el.dataset.ion) { const s = shd.imp.find((y) => y.uid === el.dataset.ion); if (s) { s.on = el.checked; shdGuardarFrags(); shdRefrescar(); } return; }
        if (el.dataset.sid && (el.type === "checkbox" || el.tagName === "SELECT" || el.type === "color")) return shdCtrlCambio(el, true);
    });
}

// ---------- Archivar (IndexedDB, como los demás editores) ----------
function shdDB() { return new Promise((ok, bad) => { const r = indexedDB.open("gcd-shader", 1); r.onupgradeneeded = () => r.result.createObjectStore("proy", { keyPath: "id" }); r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error); }); }
async function shdDBop(modo, fn) { const db = await shdDB(); return new Promise((ok, bad) => { const tx = db.transaction("proy", modo), st = tx.objectStore("proy"); const r = fn(st); tx.oncomplete = () => ok(r && r.result); tx.onerror = () => bad(tx.error); }); }
async function shdArchivar() {
    if (!shd.arch) return shdToast("No hay proyecto abierto.");
    const id = shd.proyId || "shd-" + Date.now(); shd.proyId = id;
    const rec = { id, nombre: shd.nombre || "Shader", fecha: Date.now(), archivos: shd.arch, meta: shd.meta, hxc: shd.hxc ? { nombre: shd.hxc.nombre, shaders: shd.hxc.shaders } : null };
    try { await shdDBop("readwrite", (s) => s.put(rec)); shdToast("Proyecto archivado ✔"); shdRenderProyectos(); }
    catch (e) { shdToast("No se pudo archivar: " + (e.message || e)); }
}
async function shdRenderProyectos() {
    const g = document.getElementById("lista-shd-grid"); if (!g) return;
    let lista = []; try { lista = (await shdDBop("readonly", (s) => s.getAll())) || []; } catch (e) { lista = []; }
    g.querySelectorAll(".shd-proj").forEach((n) => n.remove());
    lista.sort((a, b) => b.fecha - a.fecha).forEach((p) => {
        const d = document.createElement("div"); d.className = "folder-card shd-proj"; d.tabIndex = 0; d.setAttribute("role", "button");
        d.innerHTML = '<button class="shd-del" title="Borrar archivado"><i class="fa-solid fa-trash"></i></button><i class="folder-icon fa-solid fa-wand-magic-sparkles"></i><h3>' + shdEsc(p.nombre) + "</h3><small>" + (p.hxc ? shdEsc(p.hxc.nombre) + " · " : "") + new Date(p.fecha).toLocaleString() + "</small>";
        d.onclick = (e) => { if (e.target.closest(".shd-del")) return; shdAbrirArchivado(p.id); };
        d.querySelector(".shd-del").onclick = async () => { const ok = typeof gcdConfirmar === "function" ? await gcdConfirmar('¿Borrar el proyecto archivado "' + p.nombre + '"?') : confirm('¿Borrar el proyecto archivado "' + p.nombre + '"?'); if (!ok) return; await shdDBop("readwrite", (s) => s.delete(p.id)); shdRenderProyectos(); };
        g.appendChild(d);
    });
}
async function shdAbrirArchivado(id) {
    let p; try { p = await shdDBop("readonly", (s) => s.get(id)); } catch (e) { p = null; }
    if (!p) return shdToast("No se encontró el proyecto.");
    await shdCargarProyecto(p.archivos, { id: p.id, nombre: p.nombre });
}

// ---------- Modo Shader Editor en el menú (tema rojo de la barra lateral) ----------
(function shdInit() {
    const sync = () => { const p = document.getElementById("panel-shd"); document.body.classList.toggle("shd-editor-mode", !!(p && p.classList.contains("active"))); };
    document.addEventListener("click", (e) => { if (e.target.closest(".tab-btn")) setTimeout(sync, 0); });
    if (typeof window.switchTab === "function" && !window.switchTab._shd) { const o = window.switchTab; window.switchTab = function () { const r = o.apply(this, arguments); setTimeout(sync, 0); return r; }; window.switchTab._shd = true; }
    const ini = () => { sync(); shdRenderProyectos(); };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ini); else ini();
    document.addEventListener("keydown", (e) => { const c = e.target.closest && e.target.closest(".new-shd"); if (c && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); shdNuevo(); } });
})();

// ---------- V0.9.0 sx10: shaders por personaje (bf / dad / gf) como en el juego ----------
// En FNF, char.shader se aplica al sprite del personaje (con su transparencia), no a toda la pantalla.
// Por eso DropShadowShader solo da el borde de luz sobre el contorno del personaje.
const SHD_PJ_NOM = { bf: "BF", dad: "DAD", gf: "GF" };
const SHD_PJ_REF = [[/^(getBoyfriend\(\)|boyfriend|bf|player|PlayState\.instance\.(currentStage\.getBoyfriend\(\)|boyfriend))$/i, "bf"],
    [/^(getDad\(\)|dad|opponent|PlayState\.instance\.(currentStage\.getDad\(\)|dad))$/i, "dad"],
    [/^(getGirlfriend\(\)|gf|girlfriend|PlayState\.instance\.(currentStage\.getGirlfriend\(\)|gf|girlfriend))$/i, "gf"]];
function shdPjDeRef(x) { x = String(x || "").trim().replace(/^this\./, ""); for (const [re, k] of SHD_PJ_REF) if (re.test(x)) return k; return null; }
function shdPjDeCaso(x) { const s = String(x || "").toUpperCase(); if (/\b(BF|BOYFRIEND|PLAYER)\b/.test(s)) return "bf"; if (/\b(DAD|OPPONENT)\b/.test(s)) return "dad"; if (/\b(GF|GIRLFRIEND)\b/.test(s)) return "gf"; return null; }
function shdEval(expr, env) {
    let s = String(expr == null ? "" : expr).trim().replace(/;$/, "").trim(); if (!s) return undefined;
    while (/^\(([\s\S]*)\)$/.test(s) && shdArgs(s.slice(1, -1)).length === 1 && s.indexOf(")") === s.length - 1) s = s.slice(1, -1).trim();
    let m = s.match(/^(?:Assets\.getText\(\s*)?Paths\.frag\(\s*['"]([^'"]+)['"]\s*\)\s*\)?$/); if (m) return { frag: m[1] };
    m = s.match(/^Assets\.getText\(\s*([\s\S]+)\)$/); if (m) return shdEval(m[1], env);
    m = s.match(/^new\s+FlxRuntimeShader\s*\(([\s\S]*)\)$/); if (m) { const v = shdEval(shdArgs(m[1])[0], env); return { shader: true, frag: v && v.frag ? v.frag : (typeof v === "string" && /^\w+$/.test(v) ? v : null) }; }
    m = s.match(/^new\s+([A-Za-z_][\w.]*)\s*\(([\s\S]*)\)$/); if (m) { const cl = m[1].split(".").pop(); if (/Shader|Effect|Runtime/i.test(cl)) return { shader: true, clase: cl, args: shdArgs(m[2]).map((a) => shdEval(a, env)) }; return undefined; }
    if (/^(['"])[^'"]*\1$/.test(s)) return s.slice(1, -1);
    if (/^0x[0-9a-f]+$/i.test(s)) return parseInt(s, 16);
    if (s === "true" || s === "false") return s === "true";
    const pj = shdPjDeRef(s); if (pj && !(s in env)) return { pj };
    if (/^[A-Za-z_]\w*$/.test(s)) return s in env ? env[s] : undefined;
    if (/^\[[\s\S]*\]$/.test(s)) { const a = shdArgs(s.slice(1, -1)).map((x) => shdEval(x, env)); return a.every((x) => typeof x === "number") ? a : undefined; }
    let t = s.replace(/\bMath\.PI\b/g, "(" + Math.PI + ")").replace(/\b([A-Za-z_]\w*)\s*\[\s*(\d+)\s*\]/g, (a, n, i) => { const v = env[n]; return Array.isArray(v) && typeof v[+i] === "number" ? "(" + v[+i] + ")" : a; });
    t = t.replace(/(^|[^.\w])([A-Za-z_]\w*)\b(?!\s*\()/g, (a, p, n) => { const v = env[n]; return typeof v === "number" ? p + "(" + v + ")" : typeof v === "boolean" ? p + v : a; });
    t = t.replace(/\bMath\.(sin|cos|tan|abs|floor|round|min|max|sqrt|pow)\b/g, "Math.$1").replace(/\bStd\.(int|parseFloat|parseInt)\b/g, "Math.floor");
    if (/[A-Za-z_'"]/.test(t.replace(/Math\.\w+|\btrue\b|\bfalse\b|0x[0-9a-fA-F]+|\d[eE][+-]?\d/g, ""))) return undefined;
    try { const v = Function("return (" + t + ");")(); return typeof v === "number" && !isFinite(v) ? undefined : v; } catch (e) { return undefined; }
}
function shdBloque(T, a) { // a = índice de "{"; devuelve índice de la "}" que cierra
    let n = 0, q = null;
    for (let k = a; k < T.length; k++) { const ch = T[k];
        if (q) { if (ch === "\\") k++; else if (ch === q) q = null; continue; }
        if (ch === "'" || ch === '"') { q = ch; continue; }
        if (ch === "/" && T[k + 1] === "/") { const e = T.indexOf("\n", k); k = e < 0 ? T.length : e; continue; }
        if (ch === "{") n++; else if (ch === "}") { n--; if (!n) return k; } }
    return T.length - 1;
}
function shdSentencias(T) {
    const out = []; let cur = "", n = 0, q = null;
    for (let k = 0; k < T.length; k++) { const ch = T[k];
        if (q) { cur += ch; if (ch === "\\") { cur += T[++k] || ""; } else if (ch === q) q = null; continue; }
        if (ch === "'" || ch === '"') { q = ch; cur += ch; continue; }
        if ("([".includes(ch)) n++; if (")]".includes(ch)) n--;
        if (!n && (ch === ";" || ch === "{" || ch === "}")) { if (cur.trim()) out.push(cur.trim()); cur = ""; continue; }
        cur += ch; }
    if (cur.trim()) out.push(cur.trim()); return out;
}
function shdAnalizarPj(texto) {
    let orden = 0; const T = String(texto || "").replace(/\r\n?/g, "\n").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, ""), G = {}, F = {}, recs = [];
    // variables de clase (y constantes): var x:Type = valor;
    const reV = /(?:^|[;{}\s])(?:(?:public|private|static|final|inline)\s+)*(?:var|final)\s+(\w+)\s*(?::\s*[\w<>.,\s]+?)?\s*=\s*([^;]+);/g; let m;
    const Gdecl = new Set();
    while ((m = reV.exec(T))) { Gdecl.add(m[1]); const v = shdEval(m[2], G); if (v !== undefined && !(v && v.shader) && !(m[1] in G)) G[m[1]] = v; }
    const reF = /function\s+(\w+)\s*\(([^)]*)\)[^{;]*\{/g;
    while ((m = reF.exec(T))) { const a = m.index + m[0].length - 1, b = shdBloque(T, a);
        F[m[1]] = { params: m[2].split(",").map((p) => p.trim().replace(/^\?/, "").split(/[:=]/)[0].trim()).filter(Boolean), cuerpo: T.slice(a + 1, b), nombre: m[1] }; }
    const llamadas = new Set(); Object.values(F).forEach((f) => Object.keys(F).forEach((n) => { if (n !== f.nombre && new RegExp("(^|[^.\\w])" + n + "\\s*\\(").test(f.cuerpo)) llamadas.add(n); }));
    const orgDe = (expr, E, fn) => {
        const t = String(expr).trim(), al = E.__al || {}, res = (n) => al[n] || (Gdecl.has(n) && !(n in al) ? n : null); let q;
        if ((q = t.match(/^(\w+)$/)) && res(q[1])) return { cv: res(q[1]) };
        if ((q = t.match(/^(\w+)\s*\[\s*(\d+)\s*\]$/)) && res(q[1])) return { cv: res(q[1]), idx: +q[2] };
        if ((q = t.match(/^(\w+)\s*\*\s*Math\.PI\s*\/\s*180(?:\.0)?$/)) && res(q[1])) return { cv: res(q[1]), deg: true };
        return { lit: true, fn, expr: t };
    };
    const ejec = (f, E, prof) => {
        if (prof > 5) return; let C = f.cuerpo;
        // switch (charType) { case CharacterType.BF: ... }
        const reS = /switch\s*\(([^)]*)\)\s*\{/g; let s; const sw = [];
        while ((s = reS.exec(C))) { const a = s.index + s[0].length - 1, b = shdBloque(C, a); sw.push([s.index, b + 1, C.slice(a + 1, b)]); reS.lastIndex = b + 1; }
        for (let i = sw.length - 1; i >= 0; i--) C = C.slice(0, sw[i][0]) + ";" + C.slice(sw[i][1]);
        corre(C, E, prof, f);
        sw.forEach(([, , cu]) => { const partes = cu.split(/\b(case\s+[^:]+:|default\s*:)/); let pjs = [];
            for (let i = 1; i < partes.length; i += 2) { const etq = partes[i], cuerpo = partes[i + 1] || "";
                const k = /^default/.test(etq) ? null : etq.replace(/^case\s+/, "").split(",").map(shdPjDeCaso).filter(Boolean);
                if (!cuerpo.trim()) { pjs = []; continue; } // Haxe: un case vacío no hace nada (no hay fall-through); usa case A, B: para agrupar
                if (k) pjs = pjs.concat(k);
                const lista = k ? pjs : []; pjs = [];
                lista.forEach((pk) => { const E2 = Object.assign({}, E); Object.keys(E2).forEach((n) => { if (E2[n] && E2[n].pjParam) E2[n] = { pj: pk }; }); corre(cuerpo, E2, prof, f); }); } });
    };
    const corre = (C, E, prof, f) => {
        for (const st0 of shdSentencias(C)) { let x; const st = shdSinControl(st0); if (!st || /^(return|break|continue|throw|trace)\b/.test(st)) continue;
            if ((x = st.match(/^(?:var\s+|final\s+)?(\w+)\s*(?::\s*[\w<>.,\s]+?)?\s*=(?!=)\s*([\s\S]+)$/))) { const v = shdEval(x[2], E);
                if (v && v.shader) { const r = Object.assign({ vals: {}, props: {}, var: x[1], pjs: new Set() }, v); recs.push(r); E[x[1]] = r; } else { E[x[1]] = v; if (!/^(var|final)\s/.test(st) && Gdecl.has(x[1]) && v !== undefined) G[x[1]] = v; } continue; }
            if ((x = st.match(/^([\w.()]+?)\.shader\s*=\s*([\s\S]+)$/))) { let r = E[x[2].trim()]; if (!r) { const v = shdEval(x[2], E); if (v && v.shader) { r = Object.assign({ vals: {}, props: {}, var: null, pjs: new Set() }, v); recs.push(r); } }
                const o = shdEval(x[1], E); if (r && r.shader) { r.orden = ++orden; if (o && o.pj) r.pjs.add(o.pj); else if (o && o.pjParam && /addCharacter/i.test(f.nombre)) ["bf", "dad", "gf"].forEach((k) => r.pjs.add(k)); } continue; }
            if ((x = st.match(/^(\w+)\.set(Float|FloatArray|Int|Bool)\s*\(\s*['"](\w+)['"]\s*,\s*([\s\S]+)\)$/))) { const r = E[x[1]]; if (r && r.shader) { const v = shdEval(x[4], E); if (v !== undefined) { r.vals[x[3]] = v; (r.org = r.org || {})[x[3]] = orgDe(x[4], E, f.nombre); } } continue; }
            if ((x = st.match(/^(\w+)\.setAdjustColor\s*\(([\s\S]*)\)$/))) { const r = E[x[1]]; if (r && r.shader) r.adj = shdArgs(x[2]).map((a) => shdEval(a, E)); continue; }
            if ((x = st.match(/^(\w+)\.(\w+)\s*=(?!=)\s*([\s\S]+)$/))) { const r = E[x[1]]; if (r && r.shader) { const v = shdEval(x[3], E); r.props[x[2]] = v !== undefined ? v : x[3].trim(); } continue; }
            if ((x = st.match(/^(\w+)\s*\(([\s\S]*)\)$/)) && F[x[1]] && x[1] !== f.nombre) { const g = F[x[1]], crud = shdArgs(x[2]), args = crud.map((a) => shdEval(a, E)), E2 = Object.assign({}, G), al = {};
                g.params.forEach((p, i) => { E2[p] = args[i]; const a = String(crud[i] || "").trim(); al[p] = /^\w+$/.test(a) ? ((E.__al || {})[a] || (Gdecl.has(a) ? a : null)) : null; }); E2.__al = al; ejec(g, E2, prof + 1); }
        }
    };
    Object.values(F).forEach((f) => { if (llamadas.has(f.nombre)) return; const E = Object.assign({}, G); f.params.forEach((p) => { E[p] = { pjParam: p }; }); ejec(f, E, 0); });
    const ult = {}; recs.forEach((r) => r.pjs.forEach((k) => { if (!ult[k] || r.orden >= ult[k].orden) ult[k] = r; }));
    const out = []; recs.slice().sort((a, b) => a.orden - b.orden).forEach((r) => r.pjs.forEach((k) => ult[k] === r && out.push({ target: k, frag: r.frag || null, clase: r.clase || "FlxRuntimeShader", var: r.var, vals: r.vals, props: r.props, adj: r.adj, args: r.args, org: r.org || {} })));
    return { specs: out, vars: new Set(recs.filter((r) => r.pjs.size).map((r) => r.var).filter(Boolean)), frags: new Set(recs.filter((r) => r.pjs.size && r.frag).map((r) => String(r.frag).toLowerCase())) };
}
function shdValsPj(sp) {
    if (sp.clase && SHD_FNF[sp.clase]) { const s = { clase: sp.clase, var: null, args: (sp.args || []).map((a) => Array.isArray(a) ? "[" + a + "]" : String(a)), props: {}, vals: sp.vals || {} };
        Object.keys(sp.props || {}).forEach((k) => { const v = sp.props[k]; s.props[k] = Array.isArray(v) ? "[" + v + "]" : String(v); });
        const v = shdValsHxc(s, "");
        if (sp.adj) { const p = { brightness: +sp.adj[0] || 0, hue: +sp.adj[1] || 0, contrast: +sp.adj[2] || 0, saturation: +sp.adj[3] || 0 }; Object.assign(v, shdAdjust(p)); }
        if (sp.props && typeof sp.props.angle === "number") { v.angCos = Math.cos(sp.props.angle * Math.PI / 180); v.angSin = Math.sin(sp.props.angle * Math.PI / 180); }
        return v; }
    const v = {}; Object.keys(sp.vals || {}).forEach((k) => { const x = sp.vals[k]; v[k] = typeof x === "boolean" ? x : x; }); return v;
}
async function shdFragPj(nombre) {
    if (!nombre) return null; const lo = String(nombre).toLowerCase();
    const im = (shd.imp || []).find((x) => String(x.fragNom || "").toLowerCase() === lo); if (im && im.frag) return { key: im.fragNom, src: im.frag, oficial: false };
    let of = await shdFragOficial(nombre);
    if (!of) { const B = (await shdBundle()) || {}; const k = Object.keys(B.shaders || {}).find((x) => x.toLowerCase().startsWith(lo) || x.toLowerCase().replace(/shader$/, "") === lo); if (k) of = await shdFragOficial(k); }
    return of ? { key: of.key, src: of.src, oficial: true } : null;
}
function shdGLPj() {
    if (shd.glPj) return shd.glPj; const cv = document.createElement("canvas"); cv.width = 64; cv.height = 64;
    const op = { premultipliedAlpha: true, alpha: true, preserveDrawingBuffer: true };
    const gl = cv.getContext("webgl", op) || cv.getContext("experimental-webgl", op); if (!gl) return null;
    gl.getExtension("OES_standard_derivatives");
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1]), gl.STATIC_DRAW);
    const tex = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
    const escena = tex(), vacio = tex(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
    shd.glPj = { gl, buf, escena, vacio, fbs: [], cv, tex, fbK: {} }; return shd.glPj;
}
function shdCompilarPj(sh) {
    const Gp = shdGLPj(); if (!Gp) { sh.error = "WebGL no está disponible en este navegador."; return false; }
    const g0 = shd.gl; shd.gl = Gp; try { return shdCompilar(sh); } finally { shd.gl = g0; }
}
function shdGLPjRender(oc, W, H, lista, seg, k) {
    const G = shdGLPj(); if (!G) return null; const gl = G.gl;
    if (G.cv.width < W) G.cv.width = W; if (G.cv.height < H) G.cv.height = H;
    gl.bindTexture(gl.TEXTURE_2D, G.escena); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, oc);
    let F = G.fbK[k]; if (lista.length > 1 && (!F || F.w !== W || F.h !== H)) {
        F = { w: W, h: H, fbs: [0, 1].map(() => { const t = G.tex(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
            const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f }; }) };
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); G.fbK[k] = F; }
    shd.texTam = [W, H, 1];
    try { let src = G.escena; lista.forEach((sh, i) => { const fb = i === lista.length - 1 ? null : F.fbs[i % 2]; shdGLPase(sh, src, fb, seg, G, W, H); if (fb) src = fb.t; }); }
    finally { shd.texTam = null; }
    return { cv: G.cv, sy: G.cv.height - H };
}
function shdPintarPjFx(g, k, t, z, cx, cy, lista) {
    const e = shd.pj[k]; if (!e || !e.pj) return false; const an = shdAnimPj(k, t); if (!an || !an.a) return false;
    const geo = shdGeo(k), a = an.a, i = shdIndice(a, an.el), S = geo.S, fl = !!e.d.flipX, off = a.offsets || [0, 0], b = geo.b, Ox = geo.x - b.minX * S, Oy = geo.y - b.minY * S;
    const m = [fl ? -S : S, 0, 0, S, Ox - off[0] * S + (fl ? (b.minX + b.maxX) * S : 0), Oy - off[1] * S];
    const P = 60, x0 = Math.floor(geo.x - P), y0 = Math.floor(geo.y - P), W = Math.min(4096, Math.ceil(geo.w + 2 * P)), H = Math.min(4096, Math.ceil(geo.h + 2 * P));
    shd.pjOff = shd.pjOff || {}; const oc = shd.pjOff[k] || (shd.pjOff[k] = document.createElement("canvas")); if (oc.width !== W) oc.width = W; if (oc.height !== H) oc.height = H;
    const og = oc.getContext("2d"); og.setTransform(1, 0, 0, 1, 0, 0); og.clearRect(0, 0, W, H);
    try { aeDibujarFrame(og, e.pj, a, i, [m[0], 0, 0, m[3], m[4] - x0, m[5] - y0]); } catch (er) { return false; }
    let r; try { r = shdGLPjRender(oc, W, H, lista, t / 1000, k); } catch (er) { console.warn("shader de " + k, er); return false; } if (!r) return false;
    g.save(); g.setTransform(z, 0, 0, z, SHD_W / 2 + (x0 - cx) * z, SHD_H / 2 + (y0 - cy) * z); g.drawImage(r.cv, 0, r.sy, W, H, 0, 0, W, H); g.restore(); return true;
}
async function shdAplicarPj(texto) {
    const A = shdAnalizarPj(texto), out = [];
    for (const sp of A.specs) {
        const fr = sp.frag ? await shdFragPj(sp.frag) : (SHD_FNF[sp.clase] ? await shdFragPj(sp.clase) : null);
        const sh = { uid: shdUid(), origen: "hxc", target: sp.target, org: sp.org, clase: sp.clase, var: sp.var, fragNom: fr ? fr.key : sp.frag, frag: fr ? fr.src : "", oficial: !!(fr && fr.oficial), vals: shdValsPj(sp), post: false, on: true, error: "", prog: null };
        if (sh.frag) shdCompilarPj(sh); else sh.error = "\"" + (sp.frag || sp.clase) + ".frag\" no es de FNF V-Slice original: impórtalo con Archivo → Importar .frag";
        out.push(sh);
    }
    return { lista: out, vars: A.vars, frags: A.frags };
}
function shdObjetivo(s) { return s && s.target ? SHD_PJ_NOM[s.target] || s.target.toUpperCase() : "Escena"; }

function shdSinControl(st) {
    let s = String(st || "").trim(), x;
    for (let g = 0; g < 8; g++) {
        if ((x = s.match(/^(else|try|do)\b\s*/))) { s = s.slice(x[0].length).trim(); continue; }
        if ((x = s.match(/^(if|for|while|catch|switch)\s*\(/))) { let n = 0, k = x[0].length - 1; for (; k < s.length; k++) { if (s[k] === "(") n++; else if (s[k] === ")") { n--; if (!n) break; } } s = s.slice(k + 1).trim(); continue; }
        break;
    }
    return s;
}

// ---------- V0.9.0 sx12: valores del .hxc en las tarjetas .frag (por personaje) con edición en vivo ----------
const SHD_HXC_RANGO = { ang: [0, 360, 1, 1], angOffset: [-180, 180, 1, 1], hue: [-180, 180, 1], saturation: [-100, 100, 1], contrast: [-100, 100, 1], brightness: [-255, 255, 1], dist: [0, 60, 0.5], str: [0, 2, 0.01], thr: [0, 1, 0.01], thr2: [0, 1, 0.01], AA_STAGES: [1, 8, 1] };
function shdHxcTargets(s) { const n = String((s && s.fragNom) || "").toLowerCase(); return (shd.shaders || []).filter((x) => x.target && String(x.fragNom || "").toLowerCase() === n); }
function shdParamsHxc(s) { return (s.params || []).map((c) => { const r = SHD_HXC_RANGO[c.u]; if (!r || c.tipo !== "range" || c.idx != null) return c; return Object.assign({}, c, { min: r[0], max: r[1], step: r[2], deg: !!r[3], label: r[3] ? c.label + " (°)" : c.label }); }); }
function shdHxcP(sh, params) {
    const p = {};
    params.forEach((c) => { let v = c.u ? sh.vals[c.u] : undefined; if (v === undefined) { p[c.k] = c.def; return; }
        if (c.tipo === "color") { const a = Array.isArray(v) ? v : [v, v, v]; p[c.k] = shdHex(a.slice(0, 3).map((x) => x * 255)); }
        else if (c.tipo === "bool") p[c.k] = !!v && v !== 0;
        else { if (Array.isArray(v)) v = v[c.idx != null ? c.idx : 0]; p[c.k] = c.deg ? +(v * 180 / Math.PI).toFixed(2) : +v; } });
    return p;
}
function shdHxcCtrlHtml(s) {
    const T = shdHxcTargets(s);
    if (!T.length) return '<p class="sx-nota">El .hxc lo usa en una rama que no está activa en la vista previa (p. ej. GF «nene» con adjustColor).</p>';
    const sel0 = (shd.hxcSel || {})[s.uid] || "todos", ks = T.map((x) => x.target), sel = sel0 === "todos" || ks.indexOf(sel0) >= 0 ? sel0 : "todos";
    const ref = sel === "todos" ? T[0] : T.find((x) => x.target === sel), params = shdParamsHxc(s);
    let h = '<div class="sx-seg sx-hsel">' + ["todos"].concat(ks).map((k) => '<button data-hsel="' + s.uid + ":" + k + '" class="' + (k === sel ? "on" : "") + '">' + (k === "todos" ? "Todos" : SHD_PJ_NOM[k]) + "</button>").join("") + "</div>";
    h += '<p class="sx-nota">Valores del .hxc' + (sel === "todos" ? " (se ven los de " + SHD_PJ_NOM[ref.target] + "; al mover un control cambia en todos)" : " de " + SHD_PJ_NOM[sel]) + ". Al moverlos se actualizan el .hxc y la vista previa.</p>";
    return h + '<div class="sx-ctrls">' + shdCtrlHtml("hxcf:" + s.uid + ":" + sel, params, shdHxcP(ref, params)) + "</div>";
}
function shdHxcLit(x) { return typeof x === "boolean" ? String(x) : Array.isArray(x) ? "[" + x.map(shdN4).join(", ") + "]" : shdN4(x); }
function shdHxcEscribir(T, sh, u, v, deg) {
    const o = sh.org && sh.org[u]; if (!o || !T) return T;
    if (o.cv) {
        const val = o.deg ? (deg != null ? deg : v * 180 / Math.PI) : v;
        const re = new RegExp("((?:var|final)\\s+" + o.cv + "\\s*(?::[^=;]+)?=\\s*)([^;]+)(;)");
        return T.replace(re, (a, p1, x, p3) => { if (o.idx != null) { const it = shdArgs(x.trim().replace(/^\[|\]$/g, "")); it[o.idx] = shdHxcLit(val); return p1 + "[" + it.join(", ") + "]" + p3; } return p1 + shdHxcLit(val) + p3; });
    }
    if (o.lit) {
        const fm = new RegExp("function\\s+" + o.fn + "\\s*\\([^)]*\\)[^{]*\\{").exec(T); if (!fm) return T;
        const a = fm.index + fm[0].length, z = shdCierre(T, a); if (z < 0) return T;
        const esc = o.expr.replace(/[.*+?^$|()[\]{}\\]/g, "\\$&"), nuevo = shdHxcLit(v);
        const re = new RegExp("(\\.set(?:Float|FloatArray|Int|Bool)\\(\\s*['\"]" + u + "['\"]\\s*,\\s*)" + esc + "(\\s*\\))", "g");
        const body = T.slice(a, z).replace(re, (m0, p1, p2) => p1 + nuevo + p2);
        (shd.shaders || []).forEach((x) => { const q = x.org && x.org[u]; if (q && q.lit && q.fn === o.fn && q.expr === o.expr) q.expr = nuevo; });
        return T.slice(0, a) + body + T.slice(z);
    }
    return T;
}
function shdHxcCtrlCambio(el, sid, k) {
    const partes = sid.split(":"), uid = partes[1], sel = partes[2], s = shd.imp.find((x) => x.uid === uid); if (!s) return;
    const params = shdParamsHxc(s), c = params.find((x) => x.k === k); if (!c || !c.u) return;
    const raw = c.tipo === "bool" ? el.checked : c.tipo === "color" ? el.value.toUpperCase() : +el.value;
    const o = el.parentElement && el.parentElement.querySelector("output"); if (o) o.textContent = shdCtrlFmt(c, raw);
    let T = shd.hxc ? shd.hxc.texto : "";
    shdHxcTargets(s).filter((x) => sel === "todos" || x.target === sel).forEach((sh) => {
        let v = c.tipo === "color" ? shdHexF(raw) : c.tipo === "bool" ? !!raw : c.deg ? raw * Math.PI / 180 : raw;
        if (c.idx != null) { const a = Array.isArray(sh.vals[c.u]) ? sh.vals[c.u].slice() : []; a[c.idx] = v; v = a; }
        sh.vals[c.u] = v; T = shdHxcEscribir(T, sh, c.u, v, c.deg ? raw : null);
    });
    if (shd.hxc) { shd.hxc.texto = T; if (shd.arch && shd.arch.hxc) shd.arch.hxc.text = T; }
    shdRefrescar();
}
function shdHxcValsTxt(s) {
    if (!s || !s.importado) return ""; const T = shdHxcTargets(s); if (!T.length) return "";
    const f = (k, v) => k === "ang" || k === "angOffset" ? (+(v * 180 / Math.PI).toFixed(2)) + "°" : Array.isArray(v) ? (/col/i.test(k) ? shdHex(v.slice(0, 3).map((x) => x * 255)) : "[" + v.map(shdN4).join(", ") + "]") : typeof v === "boolean" ? String(v) : shdN4(v);
    return '<pre class="sx-code sx-vals">' + shdEsc("// Valores que aplica el .hxc (se actualizan al mover los controles)\n" + T.map((sh) => "// " + SHD_PJ_NOM[sh.target] + ": " + Object.keys(sh.vals).filter((k) => k !== "uFrameBounds").map((k) => k + " = " + f(k, sh.vals[k])).join(", ")).join("\n")) + "</pre>";
}

// ---------- V0.9.0 sx12: pestaña «Efectos .frag» (creador visual sin código, compatible con FNF V-Slice) ----------
const SHD_EFX = [
    { id: "rim", nombre: "Sombra / Luz de borde (Paleta)", icono: "fa-lightbulb", params: [SHD_P("color", "Color", "color", "#FF5A2E", { u: "rimColor" }), SHD_R("ang", "Ángulo", 45, 0, 360, 1, { u: "rimAng" }), SHD_R("dist", "Distancia", 10, 0, 40, 0.5, { u: "rimDist" }), SHD_R("str", "Fuerza", 1, 0, 2, 0.05, { u: "rimStr" }), SHD_R("thr", "Umbral", 0.1, 0, 1, 0.01, { u: "rimThr" })] },
    { id: "adj", nombre: "Ajuste de Color (HSBC + Tinte)", icono: "fa-sliders", params: [SHD_R("hue", "Tono", 0, -180, 180, 1, { u: "adjHue" }), SHD_R("sat", "Saturación", 0, -100, 100, 1, { u: "adjSat" }), SHD_R("bri", "Brillo", 0, -100, 100, 1, { u: "adjBri" }), SHD_R("con", "Contraste", 0, -100, 100, 1, { u: "adjCon" }), SHD_P("tint", "Color de tinte", "color", "#FF2A55", { u: "adjTint" }), SHD_R("mix", "Mezcla del tinte", 0, 0, 1, 0.01, { u: "adjTintMix" })] },
    { id: "dist", nombre: "Distorsión / Ondas", icono: "fa-water", anim: true, params: [SHD_P("modo", "Modo", "select", 0, { u: "distMode", ops: ["Ondas horizontales", "Ondas verticales", "Calor / Agua", "Ojo de pez / Barril"] }), SHD_R("amp", "Amplitud", 2, 0, 10, 0.1, { u: "distAmp" }), SHD_R("freq", "Frecuencia", 12, 0, 60, 0.5, { u: "distFreq" }), SHD_R("vel", "Velocidad", 2, 0, 10, 0.1, { u: "distSpeed" })] },
    { id: "glitch", nombre: "Pantalla Fallida / Glitch VHS", icono: "fa-tv", anim: true, params: [SHD_R("int", "Intensidad", 0.5, 0, 1, 0.01, { u: "glInt" }), SHD_R("shift", "Desplazamiento de franjas", 0.3, 0, 1, 0.01, { u: "glShift" }), SHD_R("rgb", "Separación RGB", 4, 0, 20, 0.5, { u: "glRGB" }), SHD_R("ruido", "Ruido estático", 0.15, 0, 1, 0.01, { u: "glNoise" }), SHD_R("vel", "Velocidad", 1, 0, 5, 0.05, { u: "glSpeed" })] },
    { id: "vig", nombre: "Bordes Oscuros (Viñeta)", icono: "fa-circle-dot", params: [SHD_R("int", "Intensidad", 0.8, 0, 1, 0.01, { u: "vigInt" }), SHD_R("rad", "Radio", 0.75, 0.1, 1.5, 0.01, { u: "vigRad" }), SHD_R("suave", "Suavizado", 0.45, 0.01, 1, 0.01, { u: "vigSoft" }), SHD_P("color", "Color del borde", "color", "#000000", { u: "vigColor" })] },
    { id: "crt", nombre: "CRT / Monitor Retro", icono: "fa-desktop", anim: true, params: [SHD_R("lineas", "Líneas de escaneo", 240, 0, 720, 1, { u: "crtLines" }), SHD_R("curva", "Curvatura de pantalla", 0.15, 0, 1, 0.01, { u: "crtCurve" }), SHD_R("brillo", "Brillo de líneas (oscuridad)", 0.35, 0, 1, 0.01, { u: "crtLineDark" }), SHD_R("parpadeo", "Parpadeo", 0.2, 0, 1, 0.01, { u: "crtFlicker" })] },
    { id: "chr", nombre: "Aberración Cromática", icono: "fa-layer-group", params: [SHD_R("off", "Desplazamiento", 4, 0, 20, 0.5, { u: "chrOffset" }), SHD_R("ang", "Ángulo", 0, 0, 360, 1, { u: "chrAngle" }), SHD_P("radial", "Modo radial (más fuerte en los bordes)", "bool", false, { u: "chrRadial" })] },
    { id: "bloom", nombre: "Bloom / Resplandor Neón", icono: "fa-sun", params: [SHD_R("thr", "Umbral", 0.6, 0, 1, 0.01, { u: "blmThr" }), SHD_R("int", "Intensidad", 0.8, 0, 3, 0.01, { u: "blmInt" }), SHD_R("rad", "Radio", 6, 1, 20, 0.5, { u: "blmRad" })] },
    { id: "pix", nombre: "Pixelado / Mosaico", icono: "fa-chess-board", params: [SHD_R("size", "Tamaño de píxel", 6, 1, 32, 1, { u: "pixSize" })] },
    { id: "sty", nombre: "Desenfoque y Estilo", icono: "fa-droplet", params: [SHD_R("blur", "Desenfoque", 0, 0, 8, 0.1, { u: "styBlur" }), SHD_P("radial", "Desenfoque radial", "bool", false, { u: "styRadial" }), SHD_R("gris", "Escala de grises (B&N)", 0, 0, 1, 0.01, { u: "styGray" }), SHD_R("sepia", "Sepia", 0, 0, 1, 0.01, { u: "stySepia" }), SHD_P("inv", "Invertir colores", "bool", false, { u: "styInvert" }), SHD_R("poster", "Posterizar (niveles, 0 = no)", 0, 0, 16, 1, { u: "styPoster" })] }
];
function shdEfxDef(id) { return SHD_EFX.find((d) => d.id === id) || SHD_EFX[0]; }
function shdEfxEst() {
    if (!shd.efx) shd.efx = { dest: "escena", on: {}, p: {}, abierto: { rim: true } };
    const E = shd.efx; E.on = E.on || {}; E.p = E.p || {}; E.abierto = E.abierto || {}; if (!Array.isArray(E.dest)) E.dest = E.dest && E.dest !== "escena" ? [E.dest] : ["escena"];
    SHD_EFX.forEach((d) => { if (d.id === "rim") return; const p = E.p[d.id] = E.p[d.id] || {}; d.params.forEach((c) => { if (p[c.k] === undefined) p[c.k] = c.def; }); });
    return E;
}
function shdEfxGuardar() { if (shd.arch) shd.arch.efectos = JSON.parse(JSON.stringify(shdEfxEst())); }
function shdEfxOn() { const E = shdEfxEst(); return SHD_EFX.map((d) => d.id).filter((id) => id === "rim" ? !!shdPal().on : !!E.on[id]); }
function shdEfxP(id) { if (id === "rim") { const p = shdPal(); return { color: shdHex(shdPalRgb()), ang: +p.ang, dist: +p.dist, str: +p.str, thr: p.thr != null ? +p.thr : 0.1 }; } return shdEfxEst().p[id]; }
function shdEfxVals(ids) { return Object.assign({}, ...ids.map((id) => shdUniGen({ params: shdEfxDef(id).params }, shdEfxP(id)))); }
function shdEfxFrag(ids, dest, nom) {
    dest = dest || ["escena"]; nom = nom || shdEfxNombre(dest);
    const on = (id) => ids.indexOf(id) >= 0, anim = ids.some((id) => shdEfxDef(id).anim);
    const L = ["#pragma header", "", "// " + nom + ".frag · Shader Editor GCD (Efectos .frag) · compatible con FNF V-Slice (FlxRuntimeShader)",
        "// Destino: " + shdDestTxt(dest) + " (Escena = camGame.filters · personajes = character.shader)", "// Efectos: " + ids.map((id) => shdEfxDef(id).nombre).join(" + "), ""];
    if (anim) L.push("uniform float uTime;   // lo actualiza onUpdate(event) del .hxc");
    ids.forEach((id) => { const d = shdEfxDef(id), p = shdEfxP(id); L.push("// " + d.nombre);
        d.params.forEach((c) => L.push("uniform " + (c.tipo === "color" ? "vec3" : c.tipo === "bool" ? "bool" : "float") + " " + c.u + ";   // " + c.label + " = " + (c.tipo === "select" ? c.ops[p[c.k] | 0] : String(p[c.k])))); });
    L.push("", "float gcdHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }", "float gcdLuma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }", "vec4 gcdTex(vec2 p) { return flixel_texture2D(bitmap, p); }");
    if (on("sty")) L.push("vec4 gcdBase(vec2 p)", "{", "    vec2 px = 1.0 / openfl_TextureSize.xy;", "    if (styBlur <= 0.0) return gcdTex(p);", "    vec4 s = vec4(0.0);",
        "    if (styRadial)", "    {", "        vec2 d = (p - 0.5) * styBlur * 0.02;", "        for (int i = 0; i < 9; i++) s += gcdTex(p - d * float(i) / 8.0);", "        return s / 9.0;", "    }",
        "    for (int x = -2; x <= 2; x++)", "        for (int y = -2; y <= 2; y++) s += gcdTex(p + vec2(float(x), float(y)) * px * styBlur * 0.5);", "    return s / 25.0;", "}");
    else L.push("vec4 gcdBase(vec2 p) { return gcdTex(p); }");
    if (on("adj")) L.push("vec3 gcdHueRot(vec3 c, float h)", "{", "    float a = radians(h);", "    mat3 m1 = mat3(0.213, 0.213, 0.213, 0.715, 0.715, 0.715, 0.072, 0.072, 0.072);",
        "    mat3 m2 = mat3(0.787, -0.213, -0.213, -0.715, 0.285, -0.715, -0.072, -0.072, 0.928);", "    mat3 m3 = mat3(-0.213, 0.143, -0.787, -0.715, 0.140, 0.715, 0.928, -0.283, 0.072);",
        "    return (m1 + cos(a) * m2 + sin(a) * m3) * c;", "}", "vec3 gcdHSBC(vec3 c)", "{", "    c += adjBri / 100.0;", "    c = gcdHueRot(c, adjHue);",
        "    c = clamp((c - 0.25) * (1.0 + adjCon / 100.0) + 0.25, 0.0, 1.0);", "    float s = adjSat > 0.0 ? 1.0 + adjSat * 3.0 / 100.0 : 1.0 + adjSat / 100.0;",
        "    return clamp(mix(vec3(dot(c, vec3(0.3098, 0.6078, 0.0823))), c, s), 0.0, 1.0);", "}");
    L.push("", "void main()", "{", "    vec2 uv = openfl_TextureCoordv;", "    vec2 px = 1.0 / openfl_TextureSize.xy;", "    float fuera = 0.0;");
    if (on("crt")) L.push("    // CRT: curvatura", "    vec2 cd = uv - 0.5;", "    uv = 0.5 + cd * (1.0 + crtCurve * dot(cd, cd) * 1.6);", "    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) fuera = 1.0;");
    if (on("dist")) L.push("    // Distorsión / Ondas", "    float dt = uTime * distSpeed;", "    if (distMode < 0.5) uv.x += sin(uv.y * distFreq + dt) * distAmp * 0.002;",
        "    else if (distMode < 1.5) uv.y += sin(uv.x * distFreq + dt) * distAmp * 0.002;",
        "    else if (distMode < 2.5) uv += vec2(sin(uv.y * distFreq * 1.7 + dt), cos(uv.x * distFreq * 1.3 + dt * 1.1)) * distAmp * 0.001;",
        "    else { vec2 bd = uv - 0.5; uv = 0.5 + bd * (1.0 + distAmp * 0.06 * (dot(bd, bd) - 0.25)); }");
    if (on("glitch")) L.push("    // Glitch VHS: franjas", "    float gt = floor(uTime * glSpeed * 12.0);", "    float banda = floor(uv.y * 28.0);",
        "    float gOn = step(1.0 - glInt * 0.6, gcdHash(vec2(banda, gt)));", "    uv.x += (gcdHash(vec2(gt, banda * 1.3)) - 0.5) * glShift * 0.15 * gOn;");
    if (on("pix")) L.push("    // Pixelado", "    if (pixSize > 1.0) { vec2 pb = pixSize * px; uv = (floor(uv / pb) + 0.5) * pb; }");
    const sep = on("chr") || on("glitch");
    if (sep) { L.push("    vec2 off = vec2(0.0);");
        if (on("chr")) L.push("    // Aberración cromática", "    float ca = radians(chrAngle);", "    off += (chrRadial ? (uv - 0.5) * 2.0 : vec2(cos(ca), -sin(ca))) * chrOffset * px;");
        if (on("glitch")) L.push("    off += vec2(glRGB * px.x * (0.35 + gOn), 0.0);");
        L.push("    vec4 cr = gcdBase(uv + off), cgc = gcdBase(uv), cb = gcdBase(uv - off);", "    vec4 col = vec4(cr.r, cgc.g, cb.b, max(cgc.a, max(cr.a, cb.a)));"); }
    else L.push("    vec4 col = gcdBase(uv);");
    L.push("    vec3 c = col.a > 0.0 ? col.rgb / col.a : col.rgb;");
    if (on("adj")) L.push("    // Ajuste de color + tinte", "    c = gcdHSBC(c);", "    c = mix(c, adjTint * (0.35 + gcdLuma(c)), adjTintMix);");
    if (on("rim")) L.push("    // Sombra / luz de borde (estilo DropShadowShader)", "    float ra = radians(rimAng);", "    vec4 rs = gcdTex(uv + vec2(cos(ra), -sin(ra)) * rimDist * px);",
        "    float rl = gcdLuma(c);", "    float rlo = gcdLuma(rs.a > 0.0 ? rs.rgb / rs.a : rs.rgb);", "    float borde = max(1.0 - rs.a, clamp((rl - rlo) * 3.0, 0.0, 1.0));",
        "    c += rimColor * borde * smoothstep(rimThr - 0.05, rimThr + 0.05, rl) * rimStr * step(0.001, col.a);");
    if (on("bloom")) L.push("    // Bloom / resplandor", "    vec3 bl = vec3(0.0);", "    for (int i = 0; i < 12; i++)", "    {", "        float ba = float(i) * 0.5236;", "        vec2 bo = vec2(cos(ba), sin(ba)) * blmRad * px;",
        "        bl += max(gcdTex(uv + bo).rgb - blmThr, 0.0) + max(gcdTex(uv + bo * 2.0).rgb - blmThr, 0.0) * 0.6;", "    }", "    c += bl / 12.0 * blmInt;");
    if (on("sty")) L.push("    // Estilo", "    c = mix(c, vec3(gcdLuma(c)), styGray);", "    vec3 sp = vec3(dot(c, vec3(0.393, 0.769, 0.189)), dot(c, vec3(0.349, 0.686, 0.168)), dot(c, vec3(0.272, 0.534, 0.131)));",
        "    c = mix(c, sp, stySepia);", "    if (styInvert) c = 1.0 - c;", "    if (styPoster >= 2.0) c = floor(c * styPoster + 0.5) / styPoster;");
    if (on("glitch")) L.push("    c += (gcdHash(uv * openfl_TextureSize.xy + gt) - 0.5) * glNoise;");
    if (on("crt")) L.push("    // CRT: líneas y parpadeo", "    float sl = sin(uv.y * crtLines * 3.14159) * 0.5 + 0.5;", "    c *= 1.0 - crtLineDark * (1.0 - sl);", "    c *= 1.0 - crtFlicker * 0.12 * (sin(uTime * 50.0) * 0.5 + 0.5);");
    if (on("vig")) L.push("    // Viñeta", "    float vd = length(uv - 0.5) * 1.4142;", "    float vm = 1.0 - smoothstep(vigRad - vigSoft, vigRad, vd);", "    c = mix(c, mix(vigColor, c, vm), vigInt);");
    L.push("    c = clamp(c, 0.0, 1.0);", "    if (fuera > 0.5) c = vec3(0.0);", "    gl_FragColor = vec4(c * col.a, col.a);", "}", "");
    return L.join("\n");
}
function shdEfxReset() { shd.efx = null; shdPal().on = false; if (shd.arch) shd.arch.paleta = Object.assign({}, shdPal()); shd.efxSh = null; shd.efxG = {}; shdEfxCambio(); shdToast("Efectos restablecidos: todo apagado."); }
function shdEfxPanel(c) {
    const E = shdEfxEst();
    let h = '<div class="sx-efx">' +
        '<p class="sx-nota" id="sx-efx-est">' + shdEfxEstado() + "</p>" +
        '<div class="sx-win-bar"><button class="sx-btn mini" data-efx-ver="1"><i class="fa-solid fa-file-code"></i> Ver .frag de efectos</button><button class="sx-btn mini" data-efx-reset="1"><i class="fa-solid fa-rotate-left"></i> Restablecer efectos</button></div>';
    SHD_EFX.forEach((d, i) => {
        const on = d.id === "rim" ? !!shdPal().on : !!E.on[d.id], ab = !!E.abierto[d.id];
        h += '<div class="sx-card sx-efx-card' + (on ? " on" : "") + '"><div class="sx-card-h"><button class="sx-efx-h" data-efx-abrir="' + d.id + '"><i class="fa-solid ' + d.icono + '"></i><b>' + (i + 1) + ". " + shdEsc(d.nombre) + "</b>" + (on ? '<small class="sx-efx-d">' + shdEsc(shdDestTxt(shdEfxDestDe(d.id))) + "</small>" : "") + (d.anim ? '<small class="sx-efx-t">uTime</small>' : "") + '<i class="fa-solid fa-chevron-' + (ab ? "up" : "down") + ' sx-efx-car"></i></button>' +
            '<label class="sx-tg" title="Activar / desactivar"><input type="checkbox" data-efx-on="' + d.id + '"' + (on ? " checked" : "") + "><span></span></label></div>";
        if (ab) h += '<div class="sx-efx-b">' + shdDestHtml("efx:" + d.id, shdEfxDestDe(d.id)) + (d.id === "rim" ? '<div id="sx-pal-c" class="sx-pal-c"></div>' : '<div class="sx-ctrls">' + shdCtrlHtml("efx:" + d.id, d.params, E.p[d.id]) + "</div>") + "</div>";
        h += "</div>";
    });
    c.innerHTML = h + "</div>"; if (document.getElementById("sx-pal-c")) shdPalPanel();
}
function shdEfxCtrlCambio(el, id, k) {
    const E = shdEfxEst(), d = shdEfxDef(id), c = d.params.find((x) => x.k === k); if (!c) return;
    E.p[id][k] = c.tipo === "bool" ? el.checked : c.tipo === "color" ? el.value.toUpperCase() : +el.value;
    const o = el.parentElement && el.parentElement.querySelector("output"); if (o) o.textContent = shdCtrlFmt(c, E.p[id][k]);
    if (!E.on[id]) { E.on[id] = true; const t = document.querySelector('[data-efx-on="' + id + '"]'); if (t) { t.checked = true; const cd = t.closest(".sx-efx-card"); if (cd) cd.classList.add("on"); } }
    shdEfxCambio();
}

// ---------- V0.9.0 sx13: Destino múltiple combinable (Escena / BF / GF / DAD) ----------
const SHD_DEST = ["escena", "bf", "gf", "dad"];
function shdDestOrden(a) { return SHD_DEST.filter((k) => a.indexOf(k) >= 0); }
function shdDestTxt(d) { d = d || []; const e = d.indexOf("escena") >= 0, c = d.filter((k) => k !== "escena").map((k) => SHD_PJ_NOM[k]); const t = (e ? "Escena" : "") + (e && c.length ? " · " : "") + c.join(", "); return t || "ninguno"; }
function shdDestHtml(key, d) {
    return '<div class="sx-dest"><span class="sx-dest-l"><i class="fa-solid fa-crosshairs"></i> Destino</span>' + SHD_DEST.map((k) => '<button class="sx-dchip' + (d.indexOf(k) >= 0 ? " on" : "") + '" data-dest="' + key + "|" + k + '" title="' + (k === "escena" ? "Escena (camGame.filters)" : SHD_PJ_NOM[k] + " (character.shader)") + '">' + (k === "escena" ? '<i class="fa-solid fa-image"></i> Escena' : SHD_PJ_NOM[k]) + "</button>").join("") +
        '<button class="sx-dchip sx-dtodos" data-dest-todos="' + key + '" title="Escena + BF + GF + DAD">Todos</button>' + (d.length ? "" : '<small class="mal">ninguno activo</small>') + "</div>";
}
function shdFnfDest(cl) { const F = shdFnfEstado(), d = F.dest && F.dest[cl]; return d && d.length ? d : (cl === "DropShadowShader" ? ["bf", "gf", "dad"] : ["escena"]); }
function shdImpVals(s) { const T = shdHxcTargets(s); return T.length ? T[0].vals : s.vals; }
function shdImpDest(s) {
    const T = shdHxcTargets(s).map((x) => x.target);
    if (T.length || shdFragEstado(s) === "hxc") { const q = s.quitar || [], ex = s.extra || []; return SHD_DEST.filter((k) => (T.indexOf(k) >= 0 && q.indexOf(k) < 0) || ex.indexOf(k) >= 0); }
    return s.dest && s.dest.length ? shdDestOrden(s.dest) : ["escena"];
}
function shdHxcQuitado(sh, k) { const n = String(sh.fragNom || "").toLowerCase(), s = (shd.imp || []).find((x) => String(x.fragNom).toLowerCase() === n); return !!(s && (s.quitar || []).indexOf(k) >= 0); }
function shdImpEsc(s) { const o = s._esc || (s._esc = Object.create(s)); o.vals = shdImpVals(s); return o; }
function shdTwin(sh, vals) {
    let t = sh._pj; const key = sh.clave || sh.frag;
    if (!t || t.key !== key) { t = sh._pj = { uid: shdUid(), origen: sh.origen, clase: sh.clase, fragNom: sh.fragNom, frag: sh.frag, key, post: false, vals: {}, on: true, error: "", prog: null }; shdCompilarPj(t); }
    t.vals = vals || sh.vals; return t.prog ? t : null;
}
function shdDestGet(key) {
    if (key.indexOf("efx:") === 0) return shdEfxDestDe(key.slice(4));
    if (key === "efx") return shdEfxEst().dest.slice();
    if (key.indexOf("fnf:") === 0) return shdFnfDest(key.slice(4)).slice();
    if (key.indexOf("imp:") === 0) { const s = shd.imp.find((x) => x.uid === key.slice(4)); return s ? shdImpDest(s) : []; }
    return [];
}
function shdDestSet(key, arr) {
    arr = shdDestOrden(arr);
    if (key.indexOf("efx:") === 0) { const E = shdEfxEst(); E.destE = E.destE || {}; E.destE[key.slice(4)] = arr; shdEfxCambio(); }
    else if (key === "efx") { shdEfxEst().dest = arr; shdEfxCambio(); }
    else if (key.indexOf("fnf:") === 0) { const F = shdFnfEstado(); F.dest = F.dest || {}; F.dest[key.slice(4)] = arr; shdFnfGuardar(); }
    else if (key.indexOf("imp:") === 0) { const s = shd.imp.find((x) => x.uid === key.slice(4)); if (!s) return;
        const T = shdHxcTargets(s).map((x) => x.target);
        if (T.length || shdFragEstado(s) === "hxc") { s.quitar = T.filter((k) => arr.indexOf(k) < 0); s.extra = arr.filter((k) => T.indexOf(k) < 0); } else s.dest = arr;
        shdGuardarFrags(); }
    shdPanel(); shdRefrescar();
}
function shdDestToggle(key, k) {
    const cur = shdDestGet(key), nx = cur.indexOf(k) >= 0 ? cur.filter((x) => x !== k) : cur.concat(k);
    if (!nx.length) return shdToast("Deja al menos un destino activo: Escena, BF, GF o DAD.");
    shdDestSet(key, nx);
}
function shdActivos() {
    const L = [];
    shd.shaders.forEach((s) => { if (s.prog && s.on !== false && !s.plano && !s.target) L.push(s); });
    shdFnfActivos().forEach((s) => { if (s.prog && s.on !== false && shdFnfDest(s.clase).indexOf("escena") >= 0) L.push(s); });
    shd.imp.forEach((s) => { if (s.on === false || !s.prog || shdImpDest(s).indexOf("escena") < 0) return; const e = shdFragEstado(s); if (e === "aplicado") L.push(s); else if (e === "hxc") L.push(shdImpEsc(s)); });
    shdEfxLista().forEach((ef) => { if (ef.prog && ef.on !== false && ef.dest.indexOf("escena") >= 0) L.push(ef); });
    return L;
}
// En el juego cada sprite usa 1 shader: gana el último que se asigna (orden: .hxc → FNF → .frag → Efectos). La vista previa hace lo mismo.
function shdPjFx(k) {
    const L = [];
    (shd.shaders || []).forEach((s) => { if (s.target === k && s.on !== false && s.prog && !shdHxcQuitado(s, k)) L.push(s); });
    shdFnfActivos().forEach((s) => { if (s.prog && s.on !== false && shdFnfDest(s.clase).indexOf(k) >= 0) { const t = shdTwin(s, s.vals); if (t) L.push(t); } });
    (shd.imp || []).forEach((s) => { if (s.on === false || !s.prog || shdImpDest(s).indexOf(k) < 0) return; const e = shdFragEstado(s);
        if (e === "aplicado" || (e === "hxc" && !shdHxcTargets(s).some((x) => x.target === k))) { const t = shdTwin(s, shdImpVals(s)); if (t) L.push(t); } });
    shdEfxLista().forEach((ef) => { if (ef.prog && ef.on !== false && ef.dest.indexOf(k) >= 0) { const t = shdTwin(ef, ef.vals); if (t) L.push(t); } });
    return L.length ? [L[L.length - 1]] : [];
}
function shdFrameHx(s, v) { return /uniform\s+vec4\s+uFrameBounds\b/.test(String(s.frag || "")) ? [v + ".setFloatArray('uFrameBounds', [0, 0, 1, 1]);"] : []; }
function shdFragHx(s, v, vals) { return [v + " = new FlxRuntimeShader(Assets.getText(Paths.frag('" + s.fragNom + "')));"].concat(shdSetHx(v, s.params, vals || s.vals), shdFrameHx(s, v)); }
function shdGuardarFrags() { if (shd.arch) shd.arch.frags = shd.imp.map((s) => ({ name: s.nombreArchivo || s.fragNom + ".frag", text: s.frag, impl: !!s.implementado, on: s.on !== false, p: s.p, dest: s.dest || null, quitar: s.quitar || [], extra: s.extra || [] })); }
function shdExtrasHx() {
    const out = [], RT = ["flixel.addons.display.FlxRuntimeShader", "openfl.utils.Assets", "funkin.Paths"], F = shdFnfEstado(), ch = (d) => d.filter((k) => k !== "escena");
    Object.keys(F.act).forEach((cl) => { const d = SHD_FNF[cl], v = shdVarDe(cl), p = F.act[cl].p, ds = shdFnfDest(cl), ref = d.ref ? d.ref(v) : v;
        const esc = ds.indexOf("escena") >= 0, imp = (d.clase === false ? RT : ["funkin.graphics.shaders." + cl]).concat(d.imps || []);
        if (d.porPj && ch(ds).length) { // DropShadowShader: una instancia por personaje + attachedSprite + updateFrameInfo (tankmanBattlefieldErect.hxc)
            const pv = "gcd" + cl.replace(/Shader$/, "") + "Pj", L0 = shdFnfHx(cl, pv, p); L0[0] = "var " + L0[0];
            out.push({ imp, decl: [], build: [], upd: [], filtro: null, pjs: [], ref: pv, pjBloque: { ks: ch(ds), lineas: (cv) => L0.concat([cv + ".shader = " + pv + ";", pv + ".attachedSprite = " + cv + ";", "var " + pv + "Spr:BaseCharacter = " + cv + ";",
                cv + ".animation.onFrameChange.add(function() { if (" + pv + "Spr != null) " + pv + ".updateFrameInfo(" + pv + "Spr.frame); });"]) } });
            if (!esc) return;
            out.push({ imp, decl: "var " + v + ":" + cl + ";", build: shdFnfHx(cl, v, p), upd: d.upd ? d.upd(v) : [], filtro: ref, pjs: [], ref }); return;
        }
        out.push({ imp, decl: "var " + v + ":" + (d.clase === false ? "FlxRuntimeShader" : cl) + ";", build: shdFnfHx(cl, v, p), upd: d.upd ? d.upd(v) : [], filtro: esc ? ref : null, pjs: ch(ds), ref }); });
    shd.imp.forEach((s) => { if (s.on === false) return; const e = shdFragEstado(s);
        if (e === "aplicado") { const ds = shdImpDest(s); out.push({ imp: RT, decl: "var " + s.var + ":FlxRuntimeShader;", build: shdFragHx(s, s.var), upd: [], filtro: ds.indexOf("escena") >= 0 ? s.var : null, pjs: ch(ds), ref: s.var }); }
        else if (e === "hxc") { const T = shdHxcTargets(s).map((x) => x.target), ex = s.extra || [], q = (s.quitar || []).filter((k) => T.indexOf(k) >= 0);
            if (ex.length) out.push({ imp: RT, decl: "var " + s.var + ":FlxRuntimeShader;", build: shdFragHx(s, s.var, shdImpVals(s)), upd: [], filtro: ex.indexOf("escena") >= 0 ? s.var : null, pjs: ch(ex), ref: s.var });
            if (q.length) out.push({ imp: [], decl: [], build: [], upd: [], filtro: null, pjs: [], quitar: q, nota: s.fragNom }); } });
    shdEfxHx().forEach((ef) => out.push(ef));
    return out;
}
function shdInyectar(T, xs) {
    T = String(T || ""); if (!xs.length) return T;
    const M0 = "// >>> Shader Editor GCD", M1 = "// <<< Shader Editor GCD", upd = xs.flatMap((x) => x.upd || []), fil = xs.filter((x) => x.filtro), bl = xs.flatMap((x) => x.build || []);
    const pjE = xs.filter((x) => (x.pjs && x.pjs.length) || (x.quitar && x.quitar.length) || x.pjBloque);
    const imps = [...new Set(xs.flatMap((x) => x.imp || []).concat(fil.length ? ["openfl.filters.ShaderFilter"] : [], pjE.length ? ["funkin.play.character.BaseCharacter", "funkin.play.character.CharacterType"] : [], upd.length || fil.length ? ["flixel.FlxG"] : []))].filter((i) => !new RegExp("import\\s+" + i.replace(/\./g, "\\.") + "\\s*;").test(T));
    if (imps.length) { const txt = imps.map((i) => "import " + i + ";").join("\n"), re = /^[ \t]*import[^\n]*$/gm; let last = null, m; while ((m = re.exec(T))) last = m;
        if (last) { const k = last.index + last[0].length; T = T.slice(0, k) + "\n" + txt + T.slice(k); } else { const pk = /^[ \t]*package[^\n]*\n/m.exec(T), k = pk ? pk.index + pk[0].length : 0; T = T.slice(0, k) + txt + "\n" + T.slice(k); } }
    const build = bl.length || fil.length ? ["    " + M0 + " (shaders agregados en el editor)"].concat(bl.map((l) => "    " + l),
        fil.length ? ["    // Filtros de cámara (como phillyStreets.hxc: FlxG.camera.filters = [rainShaderFilter];)", "    gcdCamFiltros = FlxG.camera.filters != null ? FlxG.camera.filters.copy() : [];"].concat(fil.map((x) => "    gcdCamFiltros.push(new ShaderFilter(" + x.filtro + "));"), ["    FlxG.camera.filters = gcdCamFiltros;"]) : [], ["    " + M1]) : [];
    const pjL = (cv, tv) => { const cond = (ks) => ks.map((k) => tv + " == CharacterType." + SHD_PJ_NOM[k]).join(" || "), L = ["    " + M0 + " (personajes · en el juego cada sprite usa 1 shader: gana el último)"];
        pjE.forEach((x) => { if (x.quitar && x.quitar.length) L.push("    if (" + cond(x.quitar) + ") " + cv + ".shader = null; // " + x.nota + ".frag quitado de este personaje en el editor"); });
        pjE.forEach((x) => { if (x.pjs && x.pjs.length) L.push("    if (" + cond(x.pjs) + ") " + cv + ".shader = " + x.ref + ";");
            if (x.pjBloque) L.push(...["    if (" + cond(x.pjBloque.ks) + ")", "    {"].concat(x.pjBloque.lineas(cv).map((l) => "      " + l), ["    }"])); });
        return L.concat(["    " + M1]); };
    const decls = xs.flatMap((x) => [].concat(x.decl || [])).concat(fil.length ? ["var gcdCamFiltros:Array<Dynamic>;"] : []);
    const cm = /\bclass\s+\w+[^{]*\{/.exec(T);
    if (!cm) return T.replace(/\s*$/, "") + "\n\n" + M0 + "\n" + decls.join("\n") + (build.length ? "\nfunction onCreate()\n{\n" + build.join("\n") + "\n}\n" : "\n") + (upd.length ? "function onUpdate(elapsed:Float)\n{\n" + upd.map((l) => "    " + l.replace(/event\.elapsed/g, "elapsed")).join("\n") + "\n}\n" : "") + M1 + "\n";
    const nd = decls.filter((dl) => !new RegExp("var\\s+" + dl.split(/[\s:]/)[1] + "\\b").test(T));
    if (nd.length) { const ci = cm.index + cm[0].length; T = T.slice(0, ci) + "\n  " + M0 + "\n" + nd.map((d) => "  " + d).join("\n") + "\n  " + M1 + T.slice(ci); }
    if (build.length) T = shdEnFuncion(T, /function\s+onCreate\s*\([^)]*\)[^{]*\{/, /super\.onCreate\s*\([^)]*\)\s*;/, build, "  override function onCreate(event:ScriptEvent)\n  {\n    super.onCreate(event);\n");
    if (fil.length) { // como phillyStreets.hxc: sin filtros en Game Over y de vuelta al reintentar
        T = shdEnFuncion(T, /function\s+onGameOver\s*\([^)]*\)[^{]*\{/, /super\.onGameOver\s*\([^)]*\)\s*;/, ["    " + M0, "    FlxG.camera.filters = [];", "    " + M1], "  override function onGameOver(event:ScriptEvent)\n  {\n    super.onGameOver(event);\n");
        T = shdEnFuncion(T, /function\s+onSongRetry\s*\([^)]*\)[^{]*\{/, /super\.onSongRetry\s*\([^)]*\)\s*;/, ["    " + M0, "    if (gcdCamFiltros != null) FlxG.camera.filters = gcdCamFiltros;", "    " + M1], "  override function onSongRetry(event:ScriptEvent)\n  {\n    super.onSongRetry(event);\n");
    }
    if (pjE.length) {
        const fa = /function\s+addCharacter\s*\(\s*(\w+)[^,]*,\s*(\w+)[^)]*\)[^{]*\{/.exec(T);
        if (fa) { const a = fa.index + fa[0].length, z = shdCierre(T, a); if (z > 0) T = T.slice(0, z).replace(/\s*$/, "") + "\n" + pjL(fa[1], fa[2]).join("\n") + "\n  " + T.slice(z); }
        else T = shdEnFuncion(T, /function\s+addCharacter__no\s*\(/, /x^/, pjL("character", "charType"), "  override function addCharacter(character:BaseCharacter, charType:CharacterType)\n  {\n    super.addCharacter(character, charType);\n");
    }
    if (upd.length) T = shdEnFuncion(T, /function\s+onUpdate\s*\([^)]*\)[^{]*\{/, /super\.onUpdate\s*\([^)]*\)\s*;/, ["    " + M0].concat(upd.map((l) => "    " + l), ["    " + M1]), "  override function onUpdate(event:UpdateScriptEvent)\n  {\n    super.onUpdate(event);\n");
    return T;
}
function shdEfxEstado() {
    const ids = shdEfxOn(), L = shdEfxLista();
    if (!ids.length) return "Activa uno o varios efectos y elige el <b>destino dentro de cada uno</b>: se crea un .frag por grupo de destino (FNF V-Slice) y se adapta el .hxc al instante.";
    const er = L.find((x) => x.error); if (er) return '<b class="mal">Error: ' + shdEsc(String(er.error).split("\n")[0]) + "</b>";
    return '<b class="ok">✔ ' + ids.length + " efecto(s)</b> · " + L.map((x) => "<b>" + shdEsc(x.fragNom) + ".frag</b> → " + shdDestTxt(x.dest)).join(" · ") + (L.some((x) => x.dest.some((k) => k !== "escena")) ? " · en personajes reemplaza su shader (en el juego cada sprite usa 1 shader)" : "");
}
function shdEfxCambio() {
    shdEfxEst(); shdEfxGuardar();
    const prev = shd.efxG || {}, nuevo = {};
    shdEfxGrupos().forEach((g) => {
        const n = shdEfxNombre(g.dest);
        const sh = prev[n] || { uid: shdUid(), origen: "efx", efectos: true, clase: "Efectos .frag", oficial: false, vals: {}, post: false, on: true, error: "", prog: null };
        sh.var = sh.fragNom = n; sh.dest = g.dest; sh.ids = g.ids; sh.frag = shdEfxFrag(g.ids, g.dest, n); sh.vals = shdEfxVals(g.ids); sh.target = null;
        const clave = n + ":" + g.ids.join(",");
        if (sh.clave !== clave) { sh.clave = clave; sh.prog = null; sh.error = ""; sh.probado = false; sh.intentos = 0; sh.plano = false; sh.planoAviso = false; shdCompilar(sh); }
        nuevo[n] = sh;
    });
    shd.efxG = nuevo; shd.efxSh = shdEfxLista()[0] || null;
    const est = document.getElementById("sx-efx-est"); if (est) est.innerHTML = shdEfxEstado();
    document.querySelectorAll('[data-efx-on="rim"]').forEach((x) => { x.checked = !!shdPal().on; });
    shdRefrescar();
}
function shdEfxHx() {
    let td = false;
    return shdEfxLista().map((sh) => {
        const ids = sh.ids, anim = ids.some((id) => shdEfxDef(id).anim), v = sh.var, params = ids.flatMap((id) => shdEfxDef(id).params);
        const build = ["// Efectos .frag (" + ids.map((id) => shdEfxDef(id).nombre).join(" + ") + ") → " + shdDestTxt(sh.dest) + ": guarda «" + v + "» como assets/shaders/" + v + ".frag",
            v + " = new FlxRuntimeShader(Assets.getText(Paths.frag('" + v + "')));"].concat(shdSetHx(v, params, sh.vals));
        if (anim) build.push(v + ".setFloat('uTime', 0);");
        const decl = ["var " + v + ":FlxRuntimeShader;"], upd = [];
        if (anim) { if (!td) { td = true; decl.push("var gcdEfectosTiempo:Float = 0;"); upd.push("gcdEfectosTiempo += event.elapsed;"); } upd.push(v + ".setFloat('uTime', gcdEfectosTiempo);"); }
        return { imp: ["flixel.addons.display.FlxRuntimeShader", "openfl.utils.Assets", "funkin.Paths"], decl, build, upd, filtro: sh.dest.indexOf("escena") >= 0 ? v : null, pjs: sh.dest.filter((k) => k !== "escena"), ref: v };
    });
}


// ---------- V0.9.0 sx14: destino por efecto, Guardar (.hxc / .frag), borrar .frag importado de verdad ----------
const SHD_EFX_DEST_DEF = { rim: ["bf", "gf", "dad"] };
function shdEfxDestDe(id) { const E = shdEfxEst(); E.destE = E.destE || {}; const d = E.destE[id]; return d && d.length ? shdDestOrden(d) : (SHD_EFX_DEST_DEF[id] || ["escena"]).slice(); }
function shdEfxNombre(dest) {
    const e = dest.indexOf("escena") >= 0, c = dest.filter((k) => k !== "escena");
    if (e && !c.length) return "gcdEfectosEscena";
    if (c.length === 3) return e ? "gcdEfectosTodos" : "gcdEfectosPersonajes";
    return "gcdEfectos" + (e ? "Escena_" : "") + c.map((k) => SHD_PJ_NOM[k]).join("_");
}
// Cada destino recibe UN shader con todos los efectos que lo apuntan; destinos con el mismo conjunto comparten .frag.
function shdEfxGrupos() {
    const ids = shdEfxOn(), G = {};
    SHD_DEST.forEach((t) => { const set = ids.filter((id) => shdEfxDestDe(id).indexOf(t) >= 0); if (!set.length) return; const k = set.join(","); (G[k] = G[k] || { ids: set, dest: [] }).dest.push(t); });
    return Object.values(G);
}
function shdEfxLista() { return Object.values(shd.efxG || {}); }

function shdHxcFormato(T, ref) {
    const crlf = /\r\n/.test(ref || "");
    let L = String(T || "").replace(/\r\n?/g, "\n").split("\n").map((l) => l.replace(/[ \t]+$/, ""));
    const tabs = L.filter((l) => /^\t/.test(l)).length > L.filter((l) => /^ {2}/.test(l)).length;
    if (tabs) L = L.map((l) => l.replace(/^(?: {2})+/, (x) => "\t".repeat(x.length / 2)));
    const out = []; L.forEach((l) => { if (l === "" && (!out.length || out[out.length - 1] === "")) return; out.push(l); });
    const t = out.join("\n").replace(/\n*$/, "\n");
    return crlf ? t.replace(/\n/g, "\r\n") : t;
}
function shdNombreHxc() {
    const st = (shd.meta && shd.meta.stage) || {}, a = String(st.archivo || "").split(/[\\/]/).pop();
    return a ? a.replace(/\.[^.]*$/, "") + ".hxc" : (st.id || "stage") + ".hxc";
}
function shdDescargar(nombre, texto) {
    const u = URL.createObjectURL(new Blob([texto], { type: "text/plain;charset=utf-8" })), a = document.createElement("a");
    a.href = u; a.download = nombre; a.style.display = "none"; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(u); a.remove(); }, 2000);
    shd.descargas = (shd.descargas || []).concat(nombre);
}
function shdFragsProyecto() {
    const L = [], ya = new Set(), add = (nom, src, base, origen) => { const k = String(nom || "").toLowerCase(); if (!k || !src || ya.has(k)) return; ya.add(k); L.push({ nom, src, base, origen }); };
    (shd.imp || []).forEach((s) => add(s.fragNom, s.frag, false, "importado"));
    shdEfxLista().forEach((s) => add(s.fragNom, s.frag, false, "Efectos .frag → " + shdDestTxt(s.dest)));
    (shd.shaders || []).forEach((s) => { if (s.frag) add(s.fragNom, s.frag, !!s.oficial, s.oficial ? "del .hxc · Shaders FNF" : "del .hxc"); });
    shdFnfActivos().forEach((s) => add(s.fragNom, s.frag, true, "Shaders FNF · " + s.clase));
    return L;
}
function shdGuardarModal() {
    const ed = document.getElementById("shd-editor"); if (!ed) return;
    const v = document.getElementById("sx-guardar"); if (v) v.remove();
    const nh = shdNombreHxc(), F = shdFragsProyecto(), nec = F.filter((f) => !f.base), nl = shdHxcTexto().split(/\r?\n/).length;
    const m = document.createElement("div"); m.id = "sx-guardar"; m.className = "sx-modal";
    m.innerHTML = '<div class="sx-modal-c"><div class="sx-modal-h"><i class="fa-solid fa-floppy-disk"></i><b>Guardar</b><button class="sx-modal-x" data-g="cerrar" title="Cerrar"><i class="fa-solid fa-xmark"></i></button></div><div class="sx-modal-b">' +
        '<section class="sx-gsec"><h4><i class="fa-solid fa-file-lines"></i> Guardar .hxc</h4><div class="sx-gfile"><b>' + shdEsc(nh) + "</b><small>" + nl + " líneas · script del stage (scripts/stages/)</small></div>" +
        '<button class="sx-btn sx-pri" data-g="hxc"><i class="fa-solid fa-download"></i> Descargar ' + shdEsc(nh) + "</button></section>" +
        '<section class="sx-gsec"><h4><i class="fa-solid fa-file-code"></i> Guardar .frag</h4><div class="sx-gaviso"><i class="fa-solid fa-circle-info"></i><span>Si el .frag es del <b>juego base de FNF</b>, no es necesario descargarlo porque el juego ya lo trae incluido. En caso de <b>no ser del juego base</b> (importado o creado en Efectos .frag), sí debes descargarlo y colocarlo en tu carpeta <b>shaders/</b>.</span></div>' +
        (F.length ? '<ul class="sx-glist">' + F.map((f, i) => '<li class="' + (f.base ? "base" : "nec") + '"><div class="sx-gn"><b>' + shdEsc(f.nom) + ".frag</b><small>" + shdEsc(f.origen) + '</small></div><span class="sx-gbadge">' + (f.base ? "Juego base · no requiere descarga" : "Personalizado · necesario descargar") + "</span>" +
            '<button class="sx-btn mini' + (f.base ? " sx-gdisc" : " sx-pri") + '" data-gf="' + i + '"><i class="fa-solid fa-download"></i> ' + (f.base ? "Descargar" : "Descargar .frag") + "</button></li>").join("") + "</ul>" : '<p class="sx-win-info">Este proyecto no usa ningún .frag.</p>') +
        (nec.length > 1 ? '<button class="sx-btn sx-pri sx-gtodos" data-g="todos"><i class="fa-solid fa-file-zipper"></i> Descargar todos los .frag necesarios (' + nec.length + ")</button>" : "") + "</section></div></div>";
    ed.appendChild(m);
    m.addEventListener("click", (e) => {
        if (e.target === m) return m.remove();
        const b = e.target.closest("[data-g],[data-gf]"); if (!b) return;
        if (b.dataset.g === "cerrar") return m.remove();
        if (b.dataset.g === "hxc") { shdDescargar(nh, shdHxcTexto()); return shdToast("Descargado: " + nh); }
        if (b.dataset.g === "todos") { nec.forEach((f, k) => setTimeout(() => shdDescargar(f.nom + ".frag", f.src), k * 400)); return shdToast("Descargando " + nec.length + " .frag necesarios: colócalos en tu carpeta shaders/."); }
        if (b.dataset.gf != null) { const f = F[+b.dataset.gf]; if (f) { shdDescargar(f.nom + ".frag", f.src); shdToast("Descargado: " + f.nom + ".frag"); } }
    });
}

// Corta del .hxc todo lo que pertenece a un .frag: Paths.frag('x'), sus variables, sus funciones (p. ej. applyDropShadow) y sus llamadas.
function shdHxcCortar(T0, nom) {
    const esc = (x) => x.replace(/[.*+?^$\{}()|[\]\\]/g, "\\$&"), q = "['\"]";
    let T = String(T0 || "").replace(/\r\n?/g, "\n"); const eol = /\r\n/.test(T0) ? "\r\n" : "\n";
    const reF = new RegExp("Paths\\.frag\\(\\s*" + q + esc(nom) + q + "\\s*\\)", "i");
    if (!reF.test(T)) return { texto: T0, n: 0, funciones: [] };
    const vars = new Set(), otros = new Set(); let m;
    const reV = /(\w+)\s*=\s*[^;\n]*Paths\.frag\(\s*['"]([^'"]+)['"]/g;
    while ((m = reV.exec(T))) (m[2].toLowerCase() === nom.toLowerCase() ? vars : otros).add(m[1]);
    [...vars].forEach((v) => { const r = new RegExp("(\\w+)\\s*=\\s*new\\s+FlxRuntimeShader\\s*\\(\\s*" + esc(v) + "\\b", "g"); let k; while ((k = r.exec(T))) if (!/\bvar\s+$/.test(T.slice(Math.max(0, k.index - 6), k.index))) vars.add(k[1]); });
    otros.forEach((v) => vars.delete(v));
    const usa = (txt, set) => [...set].some((v) => new RegExp("\\b" + esc(v) + "\\b").test(txt));
    const NUCLEO = /^(new|create|buildStage|onCreate|onUpdate|update|addCharacter|onDestroy|destroy|onBeatHit|onStepHit|onSongStart|onCountdownStart)$/;
    const quitadas = [], rangos = []; let n = 0;
    const reFn = /^([ \t]*)((?:(?:public|private|static|inline|override|dynamic)\s+)*)function\s+(\w+)\s*\([^)]*\)[^{;]*\{/gm;
    while ((m = reFn.exec(T))) {
        const a = m.index + m[0].length, z = shdCierre(T, a); if (z < 0) continue;
        const cuerpo = T.slice(a, z), nm = m[3];
        if (/override/.test(m[2]) || NUCLEO.test(nm)) continue;
        if (!(reF.test(cuerpo) || usa(cuerpo, vars))) continue;
        if (/Paths\.frag\(\s*['"]([^'"]+)['"]/.test(cuerpo.replace(new RegExp(reF.source, "gi"), "")) || usa(cuerpo, otros)) continue;
        let ini = m.index; const ant = T.slice(0, ini).split("\n"); ant.pop();
        while (ant.length && /^\s*\/\//.test(ant[ant.length - 1])) { const l = ant.pop(); ini -= l.length + 1; }
        let fin = T.indexOf("\n", z); if (fin < 0) fin = T.length;
        rangos.push([ini, fin]); quitadas.push(nm); reFn.lastIndex = z;
    }
    for (let k = rangos.length - 1; k >= 0; k--) { T = T.slice(0, rangos[k][0]) + T.slice(rangos[k][1]); n++; }
    const reCall = quitadas.length ? new RegExp("\\b(?:" + quitadas.map(esc).join("|") + ")\\s*\\(") : null;
    const reVar = vars.size ? new RegExp("\\b(?:" + [...vars].map(esc).join("|") + ")\\b") : null;
    const L = T.split("\n"), out = [];
    const CTRL = /^\s*(?:\}?\s*else(?:\s+if\s*\(.*\))?|if\s*\(.*\)|for\s*\(.*\)|while\s*\(.*\))\s*$/;
    for (let i = 0; i < L.length; i++) {
        const l = L[i]; let mm = null;
        for (const re of [reF, reCall, reVar]) { if (!re) continue; const r = re.exec(l); if (r && (mm == null || r.index < mm)) mm = r.index; }
        if (mm == null || /^\s*\/\//.test(l)) { out.push(l); continue; }
        n++;
        const pre = l.slice(0, mm), ini = /^\s*/.exec(l)[0].length;
        if (mm > ini && CTRL.test(pre)) { out.push(pre.replace(/\s*$/, "") + " {}"); continue; }
        let p = out.length - 1; while (p >= 0 && (/^\s*$/.test(out[p]) || /^\s*\/\//.test(out[p]))) p--;
        if (p >= 0 && CTRL.test(out[p]) && !/\{\s*$/.test(out[p])) { out.push(l.slice(0, ini) + "{}"); continue; }
        let bal = 0; const cuenta = (x) => { for (const ch of x) { if (ch === "(" || ch === "{" || ch === "[") bal++; else if (ch === ")" || ch === "}" || ch === "]") bal--; } };
        cuenta(l.slice(ini)); while (bal > 0 && i + 1 < L.length) cuenta(L[++i]);
    }
    T = out.join("\n").replace(/\n{3,}/g, "\n\n");
    return { texto: eol === "\r\n" ? T.replace(/\n/g, "\r\n") : T, n, funciones: quitadas };
}
async function shdQuitarImp(uid) {
    const s = (shd.imp || []).find((y) => y.uid === uid); if (!s) return;
    const n = String(s.fragNom), nl = n.toLowerCase(); let cort = null;
    shd.imp = shd.imp.filter((y) => y !== s); shdGuardarFrags();
    if (shd.hxc) { cort = shdHxcCortar(shd.hxc.texto, n); if (cort.n) await shdAplicarHxc(shd.hxc.nombre, cort.texto, true); }
    shd.shaders = (shd.shaders || []).filter((x) => String(x.fragNom || "").toLowerCase() !== nl);
    if (shd.hxc) shd.hxc.shaders = (shd.hxc.shaders || []).filter((x) => String(x.frag || "").toLowerCase() !== nl);
    shdPintarArchivos(); shdPanel(); document.querySelectorAll("#shd-editor .sx-win").forEach((w) => shdVentanaPintar(w)); shdRefrescar();
    shdToast("«" + n + ".frag» eliminado de la vista previa" + (cort && cort.n ? " y del .hxc (" + cort.n + " parte(s) cortadas" + (cort.funciones.length ? ": " + cort.funciones.join(", ") : "") + ")" : "") + ".");
}
