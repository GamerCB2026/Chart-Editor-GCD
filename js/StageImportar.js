// =====================================================================
// V0.8.3 Ronda 10 — Stage Editor:
//  · Import Center de stages (.fnfs, .json V-Slice, Psych Engine, Codename Engine, Kade Engine)
//    con imágenes elegidas a mano o por carpeta, convertido al formato V-Slice.
//  · Descargar / Importar Stage (.json) desde Ajustes del stage.
//  · Help al estilo del Chart Editor GCD.
//  · Soporte ASTC (.astc / .ktx / .ktx2, o ASTC renombrado) en todo lo que carga imágenes.
// =====================================================================
const STG_EXT_IMG = /\.(png|astc|ktx2?|jpe?g|webp)$/i;
const STG_ACCEPT_IMG = "image/png,.png,.astc,.ktx,.ktx2";

// ---------- ASTC ----------
function stgDataURLaBlob(url) {
    const [cab, b64] = String(url).split(",");
    const bin = atob(b64 || ""), u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return new Blob([u], { type: (cab.match(/data:([^;]+)/) || [])[1] || "application/octet-stream" });
}
const stgBlobADataURL = (b) => new Promise((ok, bad) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => bad(r.error); r.readAsDataURL(b); });
// Blob/File → dataURL PNG (decodifica ASTC si hace falta).
async function stgImagenADataURL(blob) {
    const n = typeof normalizarImagenGCD === "function" ? await normalizarImagenGCD(blob) : blob;
    return stgBlobADataURL(n);
}
// Revisa los archivos de un stage: claves .astc/.ktx pasan a .png y las texturas ASTC se convierten.
async function stgNormalizarArchivosASTC(files) {
    if (!files) return files;
    for (const k of Object.keys(files)) {
        const v = files[k];
        if (typeof v !== "string" || !v.startsWith("data:")) continue;
        const esExtAstc = /\.(astc|ktx2?)$/i.test(k);
        if (!esExtAstc && !/\.png$/i.test(k)) continue;
        try {
            const blob = stgDataURLaBlob(v);
            if (!(typeof esBlobASTC === "function" && await esBlobASTC(blob))) continue;
            const png = await stgImagenADataURL(blob);
            const destino = k.replace(/\.(astc|ktx2?)$/i, ".png");
            if (esExtAstc) delete files[k];
            files[destino] = png;
        } catch (e) { console.warn("ASTC", k, e); stgToast("No se pudo leer la textura ASTC: " + k); }
    }
    return files;
}
// Todo stage que se abre (nuevo, recientes, .fnfs, importado) pasa por aquí.
const _stgAbrirOriginal = abrirStageEditorCon;
abrirStageEditorCon = async function (stage) {
    stage.files = stage.files || {};
    Object.entries(stage.imagenes || {}).forEach(([k, url]) => { if (!stage.files[k + ".png"]) stage.files[k + ".png"] = url; });
    delete stage.imagenes;
    await stgNormalizarArchivosASTC(stage.files);
    return _stgAbrirOriginal(stage);
};
// Cargar imagen / frames de un objeto (acepta ASTC).
stgCargarGrafico = async function (pr, frames) {
    const f = await stgElegirArchivo(frames ? ".xml,.txt" : STG_ACCEPT_IMG); if (!f) return;
    const base = pr.assetPath.startsWith("#") ? f.name.replace(/\.[^.]+$/, "") : pr.assetPath;
    try {
        if (frames) {
            const txt = await stgLeerComo(f, "texto"); const ext = /\.txt$/i.test(f.name) ? ".txt" : ".xml";
            stgAccion(); pr.animType = ext === ".txt" ? "packer" : "sparrow"; stg.stage.files[base + ext] = txt;
        } else {
            const url = await stgImagenADataURL(f);
            stgAccion(); stg.stage.files[base + ".png"] = url; if (pr.assetPath.startsWith("#")) pr.scale = [1, 1];
        }
        pr.assetPath = base; stgRefrescarTodo();
    } catch (e) { console.warn(e); stgToast(e.message || String(e)); }
};
stgCargarDeURL = async function (pr) {
    const url = await gcdPedirTexto("URL de la imagen (.png o .astc):", "", "Cargar desde internet"); if (!url) return;
    try {
        const r = await fetch(url); if (!r.ok) throw new Error("HTTP " + r.status);
        const data = await stgImagenADataURL(await r.blob());
        const base = (url.split("/").pop() || "image").replace(/\?.*$/, "").replace(/\.[^.]+$/, "") || "image";
        stgAccion(); stg.stage.files[base + ".png"] = data; pr.assetPath = base; pr.scale = [1, 1]; stgRefrescarTodo();
    } catch (e) { stgToast("No se pudo descargar (el sitio debe permitir CORS): " + e.message); }
};

// ---------- Descargar / Importar Stage (.json) ----------
function stgDatosVSlice() {
    const d = stg.stage.data;
    const end = { version: d.version || "1.0.0", name: d.name, cameraZoom: d.cameraZoom, directory: d.directory, props: [], characters: {} };
    d.props.forEach((p) => {
        const color = p.assetPath.startsWith("#");
        const o = { name: p.name, assetPath: p.assetPath, position: p.position.slice(), zIndex: p.zIndex, isPixel: !!p.isPixel, scale: Array.isArray(p.scale) ? p.scale.slice() : p.scale,
            alpha: p.alpha, danceEvery: p.danceEvery, scroll: p.scroll.slice(), animations: stgClon(p.animations || []), startingAnimation: p.startingAnimation,
            animType: p.animType, flipX: !!p.flipX, flipY: !!p.flipY, angle: p.angle, blend: p.blend || "", color: color ? "#FFFFFF" : (p.color || "#FFFFFF") };
        if (p.atlasSettings) o.atlasSettings = p.atlasSettings;
        end.props.push(o);
    });
    ["bf", "dad", "gf"].forEach((k) => { end.characters[k] = stgClon(d.characters[k]); });
    return end;
}
function stgDescargarJSON() {
    if (!stg.stage) return;
    const nombre = stgFormatStageId(stg.stage.data.name) + ".json";
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(stgDatosVSlice(), null, 2)], { type: "application/json" }));
    a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    stgToast("Stage descargado: " + nombre);
}
async function stgImportarJSONAjustes() {
    const f = await stgElegirArchivo(".json,application/json"); if (!f) return;
    try {
        const texto = await stgLeerComo(f, "texto");
        const data = stgConvertirPorContenido(texto, f.name);
        if (stg.ultimoGuardado === false && !(await gcdConfirmar("El stage actual se reemplaza por el del .json (las imágenes ya cargadas se conservan). ¿Continuar?", "Importar Stage (.json)", "Importar"))) return;
        const files = Object.assign({}, (stg.stage && stg.stage.files) || {});
        await abrirStageEditorCon({ id: "stg_" + Date.now(), data, files });
        stgAutoguardar("import");
        stgToast("Stage importado: " + data.name);
    } catch (e) { console.warn(e); gcdAlerta("No se pudo importar el .json: " + e.message, "Importar Stage"); }
}
function stgConvertirPorContenido(texto, nombre) {
    const t = String(texto).replace(/^\uFEFF/, "").trim();
    if (t.startsWith("<")) return stgDesdeCodename(t, nombre);
    const j = JSON.parse(t);
    if (j && (Array.isArray(j.props) || (j.characters && !j.boyfriend))) { if (!j.name) j.name = nombre.replace(/\.json$/i, ""); return j; }
    if (j && (j.defaultZoom !== undefined || j.boyfriend || j.objects)) return stgDesdePsych(j, "", nombre);
    if (j && j.song) return stgDesdeKade(STG_KADE_DE_CANCION(j), nombre);
    throw new Error("No se reconoce el formato del .json.");
}

// ---------- Conversión de posiciones (Psych/Codename/Kade → V-Slice) ----------
// Psych/Codename/Kade ubican al personaje por su esquina superior izquierda (BF 770,100 · Dad 100,100 · GF 400,130 en el Main Stage);
// V-Slice usa el punto de los pies (989.5,885 · 335,885 · 751.5,787). Se aplica esa diferencia (aproximado, depende del personaje).
const STG_DIF_PJ = { bf: [219.5, 785], dad: [235, 785], gf: [351.5, 657] };
const STG_CAM_PJ = { bf: [-100, -100], dad: [150, -100], gf: [0, 0] };
function stgPjDesdeLegacy(id, xy, cam, z, extra) {
    const d = STG_DIF_PJ[id], c = STG_CAM_PJ[id];
    return Object.assign({ zIndex: z, position: [Number(xy[0]) + d[0], Number(xy[1]) + d[1]], cameraOffsets: [c[0] + Number((cam || [])[0] || 0), c[1] + Number((cam || [])[1] || 0)] }, extra || {});
}
const stgNum = (v, d) => { const n = parseFloat(v); return isFinite(n) ? n : d; };
const stgColorHex = (c) => { if (c == null || c === "") return "#FFFFFF"; let s = String(c).trim().replace(/^0x/i, "#"); if (/^[0-9a-f]{6,8}$/i.test(s)) s = "#" + s; if (/^#[0-9a-f]{8}$/i.test(s)) s = "#" + s.slice(3); return /^#[0-9a-f]{6}$/i.test(s) ? s.toUpperCase() : "#FFFFFF"; };
const stgLimpiarRuta = (p) => String(p || "").replace(/\\/g, "/").replace(/^[A-Za-z0-9_\-]+:/, "").replace(/^(assets\/)?([a-z0-9_\-]+\/)?images\//i, "").replace(/\.(png|astc|ktx2?|xml|txt)$/i, "").replace(/^\/+/, "");
const stgIndices = (v) => { if (Array.isArray(v)) return v.map(Number).filter(isFinite); const s = String(v || "").trim(); if (!s) return []; const m = s.match(/^(\d+)\.\.(\d+)$/); if (m) { const a = +m[1], b = +m[2], r = []; for (let i = a; i <= b; i++) r.push(i); return r; } return s.split(/[,\s]+/).map((x) => parseInt(x, 10)).filter(isFinite); };

// Psych Engine: stages/<id>.json (+ objetos del Stage Editor de Psych 1.0) y opcional stages/<id>.lua
function stgDesdePsych(j, lua, nombre) {
    const data = { version: "1.0.0", name: String(nombre || "Stage Psych").replace(/\.(json|lua)$/i, ""), cameraZoom: stgNum(j.defaultZoom, 1), directory: j.directory || "shared", props: [], characters: {} };
    const pix = !!j.isPixelStage;
    const camB = j.camera_boyfriend, camD = j.camera_opponent, camG = j.camera_girlfriend;
    let z = { gf: 100, dad: 200, bf: 300 };
    const objs = Array.isArray(j.objects) ? j.objects : [];
    if (objs.length) {
        objs.forEach((o, i) => {
            const zi = (i + 1) * 10;
            const t = String(o.type || "").toLowerCase();
            if (t === "gf" || t === "girlfriend") { z.gf = zi; return; }
            if (t === "dad" || t === "opponent") { z.dad = zi; return; }
            if (t === "boyfriend" || t === "bf") { z.bf = zi; return; }
            const sq = t === "square";
            const sc = Array.isArray(o.scale) ? o.scale : [stgNum(o.scale, 1), stgNum(o.scale, 1)];
            const p = { name: o.name || ("objeto" + i), assetPath: sq ? stgColorHex(o.color) : stgLimpiarRuta(o.image), position: [stgNum(o.x, 0), stgNum(o.y, 0)], zIndex: zi,
                isPixel: o.antialiasing === false || pix, scale: sq ? [stgNum(sc[0], 1), stgNum(sc[1], 1)] : sc.map((v) => stgNum(v, 1)), alpha: stgNum(o.alpha, 1),
                scroll: Array.isArray(o.scroll) ? o.scroll.map((v) => stgNum(v, 1)) : [1, 1], angle: stgNum(o.angle, 0), flipX: !!o.flipX, flipY: !!o.flipY,
                color: sq ? "#FFFFFF" : stgColorHex(o.color), blend: String(o.blend || "").toUpperCase() === "NORMAL" ? "" : String(o.blend || "").toUpperCase(), danceEvery: 0, animType: "sparrow", animations: [] };
            (o.animations || []).forEach((a) => {
                const an = { name: a.anim, prefix: a.name, frameRate: stgNum(a.fps, 24), looped: !!a.loop, offsets: Array.isArray(a.offsets) ? a.offsets : [0, 0], flipX: false, flipY: false };
                const idx = stgIndices(a.indices); if (idx.length) an.frameIndices = idx; p.animations.push(an);
            });
            if (o.firstAnimation) p.startingAnimation = o.firstAnimation; else if (p.animations[0]) p.startingAnimation = p.animations[0].name;
            data.props.push(p);
        });
    }
    if (lua) data.props.push(...stgPropsDesdeLua(lua, pix, data.props.length));
    const pos = (v, d) => (Array.isArray(v) ? v : d);
    data.characters.bf = stgPjDesdeLegacy("bf", pos(j.boyfriend, [770, 100]), camB, z.bf);
    data.characters.dad = stgPjDesdeLegacy("dad", pos(j.opponent, [100, 100]), camD, z.dad);
    data.characters.gf = stgPjDesdeLegacy("gf", pos(j.girlfriend, [400, 130]), camG, z.gf, j.hide_girlfriend ? { alpha: 0 } : null);
    return data;
}
// Lectura parcial de un .lua de Psych: makeLuaSprite / makeAnimatedLuaSprite / makeLuaGraphic, scaleObject, setScrollFactor,
// setProperty(x.alpha/angle/flipX/antialiasing), addAnimationByPrefix/ByIndices, addLuaSprite(nombre, delante).
function stgPropsDesdeLua(lua, pix, base) {
    const s = String(lua).replace(/--\[\[[\s\S]*?\]\]/g, "").replace(/--[^\n]*/g, "");
    const arg = (t) => t.split(",").map((x) => x.trim().replace(/^['"]|['"]$/g, ""));
    const m = {}, orden = [];
    const get = (n) => m[n];
    const re = /\b(makeLuaSprite|makeAnimatedLuaSprite|makeLuaGraphic|scaleObject|setScrollFactor|setProperty|addAnimationByPrefix|addAnimationByIndices|addLuaSprite|setObjectCamera|setGraphicSize)\s*\(([^()]*)\)/g;
    let r;
    while ((r = re.exec(s))) {
        const f = r[1], a = arg(r[2]);
        if (f === "makeLuaSprite" || f === "makeAnimatedLuaSprite") {
            m[a[0]] = { name: a[0], assetPath: a[1] ? stgLimpiarRuta(a[1]) : "#FFFFFF", position: [stgNum(a[2], 0), stgNum(a[3], 0)], isPixel: pix, scale: [1, 1], alpha: 1, scroll: [1, 1], angle: 0, danceEvery: 0, animType: "sparrow", animations: [] };
        } else if (f === "makeLuaGraphic" && get(a[0])) { const p = get(a[0]); p.assetPath = stgColorHex(a[3]); p.scale = [stgNum(a[1], 1), stgNum(a[2], 1)]; }
        else if (f === "setGraphicSize" && get(a[0])) { const p = get(a[0]); if (p.assetPath.startsWith("#")) p.scale = [stgNum(a[1], 1), stgNum(a[2] || a[1], 1)]; }
        else if (f === "scaleObject" && get(a[0])) { const p = get(a[0]); p.scale = [stgNum(a[1], 1) * (p.assetPath.startsWith("#") ? p.scale[0] : 1), stgNum(a[2], 1) * (p.assetPath.startsWith("#") ? p.scale[1] : 1)]; }
        else if (f === "setScrollFactor" && get(a[0])) get(a[0]).scroll = [stgNum(a[1], 1), stgNum(a[2], 1)];
        else if (f === "setProperty") {
            const [n, prop] = String(a[0]).split("."); const p = get(n); if (!p || !prop) continue;
            const v = a[1];
            if (prop === "alpha") p.alpha = stgNum(v, 1); else if (prop === "angle") p.angle = stgNum(v, 0);
            else if (prop === "flipX") p.flipX = v === "true"; else if (prop === "flipY") p.flipY = v === "true";
            else if (prop === "antialiasing") p.isPixel = v === "false";
            else if (prop === "x") p.position[0] = stgNum(v, p.position[0]); else if (prop === "y") p.position[1] = stgNum(v, p.position[1]);
        } else if ((f === "addAnimationByPrefix" || f === "addAnimationByIndices") && get(a[0])) {
            const p = get(a[0]); const ix = f === "addAnimationByIndices";
            const an = { name: a[1], prefix: a[2], frameRate: stgNum(ix ? a[4] : a[3], 24), looped: ix ? false : a[4] !== "false", offsets: [0, 0], flipX: false, flipY: false };
            if (ix) an.frameIndices = stgIndices(String(a[3]).replace(/^['"]|['"]$/g, ""));
            p.animations.push(an); if (!p.startingAnimation) p.startingAnimation = an.name;
        } else if (f === "addLuaSprite" && get(a[0]) && !orden.find((o) => o.p === get(a[0]))) orden.push({ p: get(a[0]), delante: a[1] === "true" });
    }
    let atras = 10, delante = 400;
    return orden.map((o, i) => { o.p.zIndex = o.delante ? delante + i * 10 : atras + i; return o.p; });
}

// Codename Engine: data/stages/<id>.xml
function stgDesdeCodename(xml, nombre) {
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    if (doc.querySelector("parsererror")) throw new Error("El .xml del stage no es válido.");
    const raiz = doc.querySelector("stage"); if (!raiz) throw new Error("El .xml no tiene la etiqueta <stage>.");
    const at = (e, ...n) => { for (const k of n) { const v = e.getAttribute(k); if (v !== null) return v; } return null; };
    const carpeta = String(at(raiz, "folder") || "").replace(/\\/g, "/");
    const data = { version: "1.0.0", name: at(raiz, "name") || String(nombre || "Stage Codename").replace(/\.xml$/i, ""), cameraZoom: stgNum(at(raiz, "zoom"), 1), directory: "shared", props: [], characters: {} };
    const pix = at(raiz, "pixel") === "true";
    const pj = {}; let z = 0;
    const visitar = (padre) => {
        for (const e of padre.children) {
            const t = e.tagName.toLowerCase();
            if (t === "high-memory" || t === "low-memory" || t === "group") { visitar(e); continue; }
            z += 10;
            const id = { boyfriend: "bf", bf: "bf", player: "bf", dad: "dad", opponent: "dad", girlfriend: "gf", gf: "gf" }[t];
            if (id || t === "character") {
                const k = id || ({ boyfriend: "bf", bf: "bf", dad: "dad", girlfriend: "gf", gf: "gf" }[(at(e, "name") || "").toLowerCase()]);
                if (!k) continue;
                const def = { bf: [770, 100], dad: [100, 100], gf: [400, 130] }[k];
                const sc = at(e, "scroll");
                pj[k] = stgPjDesdeLegacy(k, [stgNum(at(e, "x"), def[0]), stgNum(at(e, "y"), def[1])], [stgNum(at(e, "camxoffset"), 0), stgNum(at(e, "camyoffset"), 0)], z,
                    Object.assign(sc !== null ? { scroll: [stgNum(sc, 1), stgNum(sc, 1)] } : {}, at(e, "scale") !== null ? { scale: stgNum(at(e, "scale"), 1) } : {}, at(e, "alpha") !== null ? { alpha: stgNum(at(e, "alpha"), 1) } : {}));
                continue;
            }
            if (t !== "sprite" && t !== "spr" && t !== "box" && t !== "solid") continue;
            const caja = t === "box" || t === "solid";
            const s = at(e, "scroll"), sx = at(e, "scrollx"), sy = at(e, "scrolly"), k = at(e, "scale"), kx = at(e, "scalex"), ky = at(e, "scaley");
            const p = { name: at(e, "name") || (t + z), position: [stgNum(at(e, "x"), 0), stgNum(at(e, "y"), 0)], zIndex: z, isPixel: at(e, "antialiasing") === "false" || pix,
                alpha: stgNum(at(e, "alpha"), 1), scroll: [stgNum(sx ?? s, 1), stgNum(sy ?? s, 1)], angle: stgNum(at(e, "angle"), 0), flipX: at(e, "flipX", "flipx") === "true", flipY: at(e, "flipY", "flipy") === "true",
                danceEvery: /beat/i.test(at(e, "type") || "") ? 1 : 0, animType: "sparrow", animations: [], blend: "" };
            if (caja) { p.assetPath = stgColorHex(at(e, "color")); p.scale = [stgNum(at(e, "width"), 100), stgNum(at(e, "height"), 100)]; p.color = "#FFFFFF"; }
            else { p.assetPath = stgLimpiarRuta(carpeta + (at(e, "sprite") || at(e, "name") || "")); p.scale = [stgNum(kx ?? k, 1), stgNum(ky ?? k, 1)]; p.color = stgColorHex(at(e, "color")); }
            for (const a of e.children) {
                if (a.tagName.toLowerCase() !== "anim") continue;
                const an = { name: at(a, "name"), prefix: at(a, "anim") || at(a, "name"), frameRate: stgNum(at(a, "fps", "framerate"), 24), looped: at(a, "loop") !== "false", offsets: [stgNum(at(a, "x"), 0), stgNum(at(a, "y"), 0)], flipX: false, flipY: false };
                const ix = stgIndices(at(a, "indices")); if (ix.length) an.frameIndices = ix;
                p.animations.push(an);
            }
            if (p.animations[0]) p.startingAnimation = p.animations[0].name;
            data.props.push(p);
        }
    };
    visitar(raiz);
    data.characters.gf = pj.gf || stgPjDesdeLegacy("gf", [400, 130], null, 100);
    data.characters.dad = pj.dad || stgPjDesdeLegacy("dad", [100, 100], null, 200);
    data.characters.bf = pj.bf || stgPjDesdeLegacy("bf", [770, 100], null, 300);
    return data;
}

// Kade Engine: los stages están escritos en código (PlayState.hx / Stage.hx), no hay archivo de stage.
// Se reconstruyen los stages base por nombre (el campo "stage" del chart .json de Kade o el que elijas).
const STG_KADE = {
    stage: { zoom: 0.9, props: [["stageBack", "stageback", -600, -200, 1, 0.9], ["stageFront", "stagefront", -650, 600, 1.1, 0.9], ["stageCurtains", "stagecurtains", -500, -300, 0.9, 1.3, true]] },
    spooky: { zoom: 1.05, props: [["halloweenBG", "halloween_bg", -200, -100, 1, 1, false, [["idle", "halloweem bg0", 24, false], ["lightning", "halloweem bg lightning strike", 24, false]]]] },
    philly: { zoom: 1.05, props: [["sky", "philly/sky", -100, 0, 1, 0.1], ["city", "philly/city", -10, 0, 0.85, 0.3], ["window", "philly/win0", -10, 0, 0.85, 0.3], ["behindTrain", "philly/behindTrain", -40, 50, 1, 1], ["train", "philly/train", 2000, 360, 1, 1], ["street", "philly/street", -40, 50, 1, 1]] },
    limo: { zoom: 0.9, props: [["skyBG", "limo/limoSunset", -120, -50, 1, 0.1], ["bgLimo", "limo/bgLimo", -200, 480, 1, 0.4, false, [["drive", "background limo pink", 24, true]]], ["limo", "limo/limoDrive", -120, 550, 1, 1, true, [["drive", "Limo stage", 24, true]]]], bf: [1030, -120] },
    mall: { zoom: 0.8, props: [["bg", "christmas/bgWalls", -1000, -500, 0.8, 0.2], ["upperBoppers", "christmas/upperBop", -240, -90, 0.85, 0.33, false, [["bop", "Upper Crowd Bob", 24, false]]], ["bgEscalator", "christmas/bgEscalator", -1100, -600, 0.9, 0.3], ["tree", "christmas/christmasTree", 370, -250, 1, 0.4], ["bottomBoppers", "christmas/bottomBop", -300, 140, 1, 0.9, false, [["bop", "Bottom Level Boppers", 24, false]]], ["fgSnow", "christmas/fgSnow", -600, 700, 1, 1], ["santa", "christmas/santa", -840, 150, 1, 1, false, [["idle", "santa idle in fear", 24, false]]]], bf: [970, 100] },
    mallEvil: { zoom: 1.05, props: [["bg", "christmas/evilBG", -400, -500, 0.8, 0.2], ["evilTree", "christmas/evilTree", 300, -300, 1, 0.2], ["evilSnow", "christmas/evilSnow", -200, 700, 1, 1]], bf: [1090, 100], dad: [-400, 100] },
    school: { zoom: 1.05, pixel: true, props: [["bgSky", "weeb/weebSky", 0, 0, 6, 0.1], ["bgSchool", "weeb/weebSchool", -200, 0, 6, 0.6], ["bgStreet", "weeb/weebStreet", -200, 0, 6, 0.95], ["fgTrees", "weeb/weebTreesBack", -30, 130, 4.8, 0.9], ["bgTrees", "weeb/weebTrees", -580, -800, 8.4, 0.85, false, [["treeLoop", "trees_", 12, true]]], ["treeLeaves", "weeb/petals", -200, -40, 6, 0.85, false, [["leaves", "PETALS ALL", 24, true]]]], bf: [970, 320], gf: [580, 430] },
    schoolEvil: { zoom: 1.05, pixel: true, props: [["bg", "weeb/animatedEvilSchool", 400, 200, 6, 0.8, false, [["idle", "background 2", 24, true]]]], bf: [970, 320], gf: [580, 430], dad: [-50, 100] }
};
const STG_KADE_DE_CANCION = (j) => { const s = j.song || j; const st = s.stage || ({ spookeez: "spooky", south: "spooky", monster: "spooky", pico: "philly", "philly-nice": "philly", philly: "philly", blammed: "philly", "satin-panties": "limo", high: "limo", milf: "limo", cocoa: "mall", eggnog: "mall", "winter-horrorland": "mallEvil", senpai: "school", roses: "school", thorns: "schoolEvil" }[String(s.song || "").toLowerCase()]) || "stage"; return STG_KADE[st] ? st : "stage"; };
function stgDesdeKade(id, nombre) {
    const k = STG_KADE[id] || STG_KADE.stage;
    const data = { version: "1.0.0", name: nombre && !/\.json$/i.test(nombre) ? nombre : id, cameraZoom: k.zoom, directory: "shared", props: [], characters: {} };
    k.props.forEach(([n, ruta, x, y, sc, scr, delante, anims], i) => {
        const p = { name: n, assetPath: ruta, position: [x, y], zIndex: delante ? 400 + i : 10 + i * 10, isPixel: !!k.pixel, scale: [sc, sc], alpha: 1, scroll: [scr, scr], angle: 0, danceEvery: 0, animType: "sparrow", animations: [] };
        (anims || []).forEach(([an, pre, fps, loop]) => p.animations.push({ name: an, prefix: pre, frameRate: fps, looped: loop, offsets: [0, 0] }));
        if (p.animations[0]) { p.startingAnimation = p.animations[0].name; if (!p.animations[0].looped) p.danceEvery = 1; }
        data.props.push(p);
    });
    data.characters.gf = stgPjDesdeLegacy("gf", k.gf || [400, 130], null, 100);
    data.characters.dad = stgPjDesdeLegacy("dad", k.dad || [100, 100], null, 200);
    data.characters.bf = stgPjDesdeLegacy("bf", k.bf || [770, 100], null, 300);
    return data;
}

// ---------- Emparejar imágenes con los objetos ----------
async function stgEmparejarImagenes(data, archivos, files) {
    const lista = (archivos || []).map((f) => {
        const rel = String(f.webkitRelativePath || f.name).replace(/\\/g, "/").toLowerCase();
        return { f, rel: rel.replace(/\.[^./]+$/, ""), base: rel.split("/").pop().replace(/\.[^.]+$/, ""), ext: (rel.match(/\.([^./]+)$/) || [])[1] || "" };
    });
    const buscar = (ap, exts) => {
        const a = ap.toLowerCase(), b = a.split("/").pop();
        const c = lista.filter((x) => exts.includes(x.ext));
        const orden = (arr) => arr.sort((p, q) => exts.indexOf(p.ext) - exts.indexOf(q.ext))[0];
        return orden(c.filter((x) => x.rel === a || x.rel.endsWith("/" + a))) || orden(c.filter((x) => x.base === b)) || null;
    };
    const faltan = [], hechos = new Set();
    for (const p of data.props) {
        if (!p.assetPath || p.assetPath.startsWith("#") || hechos.has(p.assetPath)) continue;
        hechos.add(p.assetPath);
        const img = buscar(p.assetPath, ["png", "astc", "ktx2", "ktx", "jpg", "jpeg", "webp"]);
        if (img) {
            try { files[p.assetPath + ".png"] = await stgImagenADataURL(img.f); } catch (e) { faltan.push(p.assetPath + " (" + e.message + ")"); continue; }
        } else if (!files[p.assetPath + ".png"]) faltan.push(p.assetPath);
        const fr = buscar(p.assetPath, ["xml", "txt"]);
        if (fr) {
            const txt = await stgLeerComo(fr.f, "texto");
            files[p.assetPath + "." + fr.ext] = txt;
            data.props.filter((q) => q.assetPath === p.assetPath).forEach((q) => { q.animType = fr.ext === "txt" ? "packer" : "sparrow"; });
        }
    }
    return faltan;
}

// ---------- Import Center de stages ----------
const STG_IC_FORMATOS = {
    fnfs: { t: "Stage .fnfs", d: "Stage V-Slice con imágenes incluidas", acc: ".fnfs,.zip", img: false },
    json: { t: "Stage .json (V-Slice)", d: "Solo el .json de V-Slice; elige las imágenes o su carpeta", acc: ".json", img: true },
    psych: { t: "Psych Engine", d: "stages/<stage>.json (+ .lua opcional) y sus imágenes", acc: ".json,.lua", img: true, multi: true },
    codename: { t: "Codename Engine", d: "data/stages/<stage>.xml y sus imágenes", acc: ".xml", img: true },
    kade: { t: "Kade Engine", d: "Stages base de Kade (elige el stage o su chart .json) y sus imágenes", acc: ".json", img: true, kade: true }
};
const stgIC = { fmt: null, stageFiles: [], imagenes: [] };
function stgCrearImportCenter() {
    if (document.getElementById("stg-modal-importar")) return;
    const o = document.createElement("div");
    o.className = "import-chart-overlay stg-import-center"; o.id = "stg-modal-importar";
    o.setAttribute("role", "dialog"); o.setAttribute("aria-modal", "true");
    const op = (k, ic, cls) => `<button class="import-chart-option ${cls}" type="button" data-fmt="${k}"><span class="import-chart-icon"><i class="fa-solid ${ic}"></i></span><span class="import-chart-option-copy"><strong>${STG_IC_FORMATOS[k].t}</strong><small>${STG_IC_FORMATOS[k].d.replace(/</g, "&lt;")}</small></span><i class="fa-solid fa-arrow-right import-chart-arrow"></i></button>`;
    o.innerHTML = `<div class="import-chart-panel">
        <div class="import-chart-header"><div><span class="import-chart-kicker">IMPORT CENTER</span><h2>Importar stage</h2><p class="stg-ic-sub">Elige el formato de tu stage para abrirlo en el Stage Editor.</p></div>
        <button class="import-chart-close" type="button" data-ic="cerrar" aria-label="Cerrar"><i class="fa-solid fa-xmark"></i></button></div>
        <div class="import-chart-options stg-ic-paso1">
            <span class="import-chart-group">Proyecto del editor</span>${op("fnfs", "fa-file-zipper", "fnfc")}${op("json", "fa-file-code", "json")}
            <span class="import-chart-group">Otros engines</span>${op("psych", "fa-file-code", "json")}${op("codename", "fa-file-code", "json")}${op("kade", "fa-file-code", "json")}
        </div>
        <div class="stg-ic-paso2" hidden>
            <div class="stg-ic-fila"><div><b>1. Archivo del stage</b><small class="stg-ic-ayuda"></small></div><button type="button" class="stg-ic-btn" data-ic="stage"><i class="fa-solid fa-file-import"></i> Elegir archivo</button></div>
            <div class="stg-ic-fila stg-ic-kade" hidden><div><b>Stage de Kade</b><small>Si eliges el chart .json se detecta solo</small></div><select class="stg-ic-sel">${Object.keys(STG_KADE).map((k) => `<option value="${k}">${k}</option>`).join("")}</select></div>
            <p class="stg-ic-lista stg-ic-lista-stage">Ningún archivo</p>
            <div class="stg-ic-fila stg-ic-img"><div><b>2. Imágenes</b><small>.png + .xml (Sparrow) o .txt (Packer). También .astc</small></div><span class="stg-ic-btns"><button type="button" class="stg-ic-btn" data-ic="imgs"><i class="fa-solid fa-images"></i> Elegir imágenes</button><button type="button" class="stg-ic-btn" data-ic="carpeta"><i class="fa-solid fa-folder-open"></i> Elegir carpeta</button></span></div>
            <p class="stg-ic-lista stg-ic-lista-img stg-ic-img">Ninguna imagen</p>
            <div class="stg-ic-acciones"><button type="button" class="import-chart-cancel" data-ic="atras"><i class="fa-solid fa-arrow-left"></i> Atrás</button><button type="button" class="stg-ic-btn stg-ic-main" data-ic="importar"><i class="fa-solid fa-check"></i> Importar stage</button></div>
        </div>
        <button class="import-chart-cancel stg-ic-cancelar" type="button" data-ic="cerrar">Cancelar</button>
        <input type="file" class="stg-ic-in-stage" hidden><input type="file" class="stg-ic-in-imgs" multiple accept="${STG_ACCEPT_IMG},.xml,.txt,.json" hidden><input type="file" class="stg-ic-in-carpeta" webkitdirectory directory multiple hidden>
    </div>`;
    document.body.appendChild(o);
    const q = (s) => o.querySelector(s);
    o.addEventListener("click", (e) => {
        if (e.target === o) return stgCerrarImportCenter();
        const b = e.target.closest("[data-fmt],[data-ic]"); if (!b) return;
        if (b.dataset.fmt) return stgICElegirFormato(b.dataset.fmt);
        const a = b.dataset.ic;
        if (a === "cerrar") stgCerrarImportCenter();
        else if (a === "atras") stgICPaso(1);
        else if (a === "stage") { const i = q(".stg-ic-in-stage"); i.value = ""; i.click(); }
        else if (a === "imgs") { const i = q(".stg-ic-in-imgs"); i.value = ""; i.click(); }
        else if (a === "carpeta") { const i = q(".stg-ic-in-carpeta"); i.value = ""; i.click(); }
        else if (a === "importar") stgICImportar();
    });
    q(".stg-ic-in-stage").onchange = (e) => {
        stgIC.stageFiles = [...e.target.files];
        if (stgIC.fmt === "fnfs" && stgIC.stageFiles.length) return stgICImportar();
        stgICPintar();
    };
    q(".stg-ic-in-imgs").onchange = (e) => {
        const fs = [...e.target.files];
        if (!stgIC.stageFiles.length && (stgIC.fmt === "json" || stgIC.fmt === "psych")) {
            const j = fs.find((f) => /\.json$/i.test(f.name) && !/(spritemap|animation)\.json$/i.test(f.name)); if (j) stgIC.stageFiles = [j];
        }
        stgIC.imagenes = stgIC.imagenes.concat(fs); stgICPintar();
    };
    q(".stg-ic-in-carpeta").onchange = (e) => {
        const fs = [...e.target.files].filter((f) => STG_EXT_IMG.test(f.name) || /\.(xml|txt|json|lua)$/i.test(f.name));
        if (!stgIC.stageFiles.length && (stgIC.fmt === "json" || stgIC.fmt === "psych")) {
            const j = fs.find((f) => /\.json$/i.test(f.name) && !/(spritemap|animation)\.json$/i.test(f.name)); if (j) stgIC.stageFiles = [j];
        }
        stgIC.imagenes = stgIC.imagenes.concat(fs); stgICPintar();
    };
}
function abrirImportCenterStage() {
    stgCrearImportCenter(); stgMenuCerrar && stgMenuCerrar();
    stgIC.fmt = null; stgIC.stageFiles = []; stgIC.imagenes = [];
    stgICPaso(1);
    document.getElementById("stg-modal-importar").classList.add("active");
}
function stgCerrarImportCenter() { document.getElementById("stg-modal-importar")?.classList.remove("active"); }
function stgICPaso(n) {
    const o = document.getElementById("stg-modal-importar");
    o.querySelector(".stg-ic-paso1").hidden = n !== 1; o.querySelector(".stg-ic-paso2").hidden = n !== 2;
    o.querySelector(".stg-ic-cancelar").hidden = n !== 1;
    o.querySelector("h2").textContent = n === 1 ? "Importar stage" : STG_IC_FORMATOS[stgIC.fmt].t;
    o.querySelector(".stg-ic-sub").textContent = n === 1 ? "Elige el formato de tu stage para abrirlo en el Stage Editor." : STG_IC_FORMATOS[stgIC.fmt].d;
}
function stgICElegirFormato(fmt) {
    const o = document.getElementById("stg-modal-importar"), F = STG_IC_FORMATOS[fmt];
    stgIC.fmt = fmt; stgIC.stageFiles = []; stgIC.imagenes = [];
    const inp = o.querySelector(".stg-ic-in-stage"); inp.accept = F.acc; inp.multiple = !!F.multi;
    if (fmt === "fnfs") { inp.value = ""; inp.click(); return; }
    o.querySelector(".stg-ic-ayuda").textContent = { json: "El .json de V-Slice (data/stages)", psych: "El .json del stage; puedes elegir también el .lua del mismo stage", codename: "El .xml del stage", kade: "Opcional: el chart .json de la canción" }[fmt];
    o.querySelector(".stg-ic-kade").hidden = !F.kade;
    stgICPaso(2); stgICPintar();
}
function stgICPintar() {
    const o = document.getElementById("stg-modal-importar");
    o.querySelector(".stg-ic-lista-stage").textContent = stgIC.stageFiles.length ? stgIC.stageFiles.map((f) => f.name).join(" · ") : (stgIC.fmt === "kade" ? "Sin chart: se usa el stage elegido" : "Ningún archivo");
    const imgs = stgIC.imagenes.filter((f) => STG_EXT_IMG.test(f.name)).length, fr = stgIC.imagenes.filter((f) => /\.(xml|txt)$/i.test(f.name)).length;
    o.querySelector(".stg-ic-lista-img").textContent = stgIC.imagenes.length ? `${imgs} imágenes · ${fr} archivos de frames` : "Ninguna imagen";
    if (stgIC.fmt === "kade" && stgIC.stageFiles[0]) {
        stgLeerComo(stgIC.stageFiles[0], "texto").then((t) => { try { o.querySelector(".stg-ic-sel").value = STG_KADE_DE_CANCION(JSON.parse(t)); } catch (e) {} });
    }
}
async function stgICImportar() {
    const fmt = stgIC.fmt, o = document.getElementById("stg-modal-importar");
    try {
        if (fmt === "fnfs") {
            const f = stgIC.stageFiles[0]; if (!f) return;
            const { data, files } = await stgLeerFNFS(f, f.name);
            stgCerrarImportCenter(); cerrarModalNuevoStage();
            await abrirStageEditorCon({ id: "stg_" + Date.now(), data, files });
            stgAutoguardar("import"); stgToast(`Stage importado: ${data.name}`); return;
        }
        const todos = stgIC.stageFiles.concat(stgIC.imagenes);
        const principal = (re) => todos.find((f) => re.test(f.name));
        let data;
        if (fmt === "json") {
            const f = principal(/\.json$/i); if (!f) throw new Error("Elige el .json del stage.");
            data = JSON.parse((await stgLeerComo(f, "texto")).replace(/^\uFEFF/, ""));
            if (!data || (!data.props && !data.characters)) throw new Error("El .json no es un stage de V-Slice (no tiene props ni characters).");
            if (!data.name) data.name = f.name.replace(/\.json$/i, "");
        } else if (fmt === "psych") {
            const f = stgIC.stageFiles.find((x) => /\.json$/i.test(x.name)) || principal(/\.json$/i);
            const l = stgIC.stageFiles.find((x) => /\.lua$/i.test(x.name)) || (f && todos.find((x) => /\.lua$/i.test(x.name) && x.name.replace(/\.lua$/i, "") === f.name.replace(/\.json$/i, "")));
            if (!f && !l) throw new Error("Elige el .json (o el .lua) del stage de Psych.");
            const j = f ? JSON.parse((await stgLeerComo(f, "texto")).replace(/^\uFEFF/, "")) : {};
            data = stgDesdePsych(j, l ? await stgLeerComo(l, "texto") : "", (f || l).name);
        } else if (fmt === "codename") {
            const f = stgIC.stageFiles.find((x) => /\.xml$/i.test(x.name)); if (!f) throw new Error("Elige el .xml del stage de Codename.");
            data = stgDesdeCodename(await stgLeerComo(f, "texto"), f.name);
        } else if (fmt === "kade") {
            data = stgDesdeKade(o.querySelector(".stg-ic-sel").value);
        }
        const files = {};
        const faltan = await stgEmparejarImagenes(data, stgIC.imagenes, files);
        stgCerrarImportCenter(); cerrarModalNuevoStage();
        await abrirStageEditorCon({ id: "stg_" + Date.now(), data, files });
        stgAutoguardar("import");
        const n = data.props.length;
        if (faltan.length) gcdAlerta(`Stage "${data.name}" importado con ${n} objetos.\n\nFaltan estas imágenes (cárgalas desde Gráfico del objeto):\n· ${faltan.slice(0, 15).join("\n· ")}${faltan.length > 15 ? `\n… y ${faltan.length - 15} más` : ""}`, "Import Center");
        else stgToast(`Stage importado: ${data.name} (${n} objetos)`);
    } catch (e) { console.warn(e); gcdAlerta("No se pudo importar: " + (e.message || e), "Import Center"); }
}
// Abrir stage / Importar Stage usan el Import Center
pedirImportarFNFS = abrirImportCenterStage;

// ---------- Help al estilo del Chart Editor GCD ----------
function stgCrearHelp() {
    if (document.getElementById("stg-help-window")) return;
    const w = document.createElement("div");
    w.className = "floating-editor-window help-window stg-help-window"; w.id = "stg-help-window";
    w.setAttribute("role", "dialog"); w.setAttribute("aria-hidden", "true");
    w.innerHTML = `<div class="floating-window-header stg-help-head">
        <div class="floating-window-title"><i class="fa-solid fa-circle-question"></i> Ayuda</div>
        <button class="floating-window-minimize" type="button" data-h="min" aria-label="Minimizar Ayuda"><i class="fa-solid fa-minus"></i></button>
        <button class="floating-window-close" type="button" data-h="cerrar" aria-label="Cerrar Ayuda"><i class="fa-solid fa-xmark"></i></button></div>
    <div class="floating-window-body help-content">
        <div class="events-window-toolbar"><span class="events-window-kicker">STAGE EDITOR GUIDE</span><span class="events-window-status">AYUDA</span></div>
        <section><h3>Inicio y archivos</h3>
            <p><strong>Nuevo stage</strong> (Ctrl+N): empieza vacío, solo con BF, Dad y GF.</p>
            <p><strong>Abrir stage</strong> (Ctrl+O): abre el <strong>Import Center</strong>. Importa un <code>.fnfs</code> (V-Slice, con imágenes), un <code>.json</code> de V-Slice o stages de <strong>Psych Engine</strong> (<code>.json</code> + <code>.lua</code> opcional), <strong>Codename Engine</strong> (<code>.xml</code>) y <strong>Kade Engine</strong> (stages base). Después elige las imágenes o la carpeta donde están: se emparejan solas por nombre.</p>
            <p><strong>Guardar stage</strong> (Ctrl+S) descarga el <code>.fnfs</code>. En <strong>Ajustes del stage</strong> están <strong>Descargar Stage (.json)</strong> (solo el .json) e <strong>Importar Stage (.json)</strong>.</p>
            <p>Los stages se guardan solos en <strong>Recientes</strong> cada 20 minutos y al salir.</p></section>
        <section><h3>Editar objetos</h3>
            <p><strong>TAB</strong> cambia entre modo Objetos y Personajes. <strong>Clic</strong> selecciona, <strong>arrastrar</strong> mueve (o mueve la cámara si no hay nada), <strong>rueda / pellizco</strong> hace zoom.</p>
            <p><strong>Flechas</strong> mueven según el Paso (clic en la barra de abajo para cambiarlo), <strong>Shift+Flechas</strong> x10, <strong>R + ←/→</strong> rota, <strong>WASD</strong> mueve la cámara.</p>
            <p><strong>Menú Editor:</strong> Deshacer (Ctrl+Z), Rehacer (Ctrl+Y), Copiar (Ctrl+C), Cortar (Ctrl+X), Pegar (Ctrl+V), Borrar objeto (Supr), Nuevo objeto, Buscar objeto (Ctrl+F) y No seleccionar nada (Ctrl+D).</p></section>
        <section><h3>Ventanas (Windows)</h3>
            <p><strong>Gráfico del objeto:</strong> carga la imagen (.png o <strong>.astc</strong>), desde internet, o sus frames (.xml Sparrow / .txt Packer).</p>
            <p><strong>Animaciones del objeto:</strong> agrega animaciones por prefijo, índices, FPS y desfase; elige la animación inicial.</p>
            <p><strong>Propiedades del objeto / del personaje:</strong> posición, escala, opacidad, ángulo, desplazamiento, modo de fusión, tinte, etc.</p>
            <p><strong>Ajustes del stage:</strong> nombre, zoom de cámara, librería y descargar/importar el .json.</p></section>
        <section><h3>Probar Stage</h3>
            <p><strong>ENTER</strong> o <strong>Probar Stage</strong> inicia/detiene la prueba con los personajes bailando; TAB cambia de personaje.</p></section>
        <section><h3>Acerca de</h3>
            <p>Stage Editor · FNF Chart Editor GCD V0.8.4. Basado en el Stage Editor de Friday Night Funkin' V-Slice. Formato .fnfs compatible.</p></section>
    </div>`;
    document.body.appendChild(w);
    w.addEventListener("click", (e) => {
        const b = e.target.closest("[data-h]"); if (!b) return;
        if (b.dataset.h === "cerrar") { w.classList.remove("active"); w.setAttribute("aria-hidden", "true"); }
        else { w.classList.toggle("minimized"); b.querySelector("i").className = w.classList.contains("minimized") ? "fa-solid fa-square-plus" : "fa-solid fa-minus"; }
    });
    const cab = w.querySelector(".stg-help-head"); let arr = null;
    cab.addEventListener("pointerdown", (e) => { if (e.target.closest("button")) return; const r = w.getBoundingClientRect(); arr = [e.clientX - r.left, e.clientY - r.top]; cab.setPointerCapture(e.pointerId); });
    cab.addEventListener("pointermove", (e) => { if (!arr) return; w.style.left = Math.min(innerWidth - w.offsetWidth, Math.max(0, e.clientX - arr[0])) + "px"; w.style.top = Math.min(innerHeight - 38, Math.max(0, e.clientY - arr[1])) + "px"; w.style.transform = "none"; });
    cab.addEventListener("pointerup", () => { arr = null; });
}
function abrirHelpStage(seccion) {
    stgCrearHelp(); if (typeof stgMenuCerrar === "function") stgMenuCerrar();
    const w = document.getElementById("stg-help-window");
    w.classList.add("active"); w.classList.remove("minimized"); w.setAttribute("aria-hidden", "false");
    if (seccion) w.querySelectorAll("h3").forEach((h) => { if (h.textContent === seccion) h.scrollIntoView(); });
}
stgDlgGuia = () => abrirHelpStage();
stgDlgAbout = () => abrirHelpStage("Acerca de");
