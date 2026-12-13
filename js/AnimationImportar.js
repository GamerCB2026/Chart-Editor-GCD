// V0.8.3 R2 — Animation Editor: movimiento estilo Stage / Animation Editor de FNF, panel derecho como interfaz inicial,
// Importar Sprite (Sparrow PNG/ASTC + XML, MultiSparrow, Animate Atlas + spritemaps), asignar animaciones y exportar .json V-Slice.
// Reutiliza: leerAtlasSparrow / framesDeAnimacion / cargarImagenPersonaje (VisualizarPersonajes.js), normalizarImagenGCD (ImagenesASTC.js),
// atlasParsearAnimacion / atlasLeerSpritemap / atlasAgregarSpritemap / atlasBuscarAnimacion (AnimateAtlas.js).
Object.assign(ae, { cam: { x: 0, y: 0 }, pos: { x: 0, y: 0 }, bf: null, lado: false });
const AE_ANIMS_BASE = ["idle", "singLEFT", "singDOWN", "singUP", "singRIGHT", "singLEFTmiss", "singDOWNmiss", "singUPmiss", "singRIGHTmiss", "hey"];
const aeEsc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// ---------- Dibujo genérico (atlas o sparrow) ----------
function aeBoundsRef(pj) { return pj.bounds || { minX: 0, minY: 0, maxX: 100, maxY: 100 }; }
function aeMatriz(c, pj, a) {
    const Z = ae.zoom * (ae.dpr || 1), S = Z * (pj.escala || 1), b = aeBoundsRef(pj), off = (a && a.offsets) || [0, 0], fx = ae.flip ? -1 : 1;
    const ox = c.width / 2 + (ae.pos.x - ae.cam.x) * Z - (b.maxX - b.minX) * S / 2, oy = c.height / 2 + (ae.pos.y - ae.cam.y) * Z - (b.maxY - b.minY) * S / 2;
    return { m: [S * fx, 0, 0, S, ox + (fx === 1 ? -(b.minX + off[0]) * S : (b.maxX - off[0]) * S), oy - (b.minY + off[1]) * S],
        caja: { x: ox, y: oy, w: (b.maxX - b.minX) * S, h: (b.maxY - b.minY) * S } };
}
function aeDibujarFrame(ctx, pj, a, i, m) {
    if (!a || !a.frames.length) return;
    const f = a.frames[((i % a.frames.length) + a.frames.length) % a.frames.length];
    if (!pj.sparrow) return atlasDibujar(ctx, pj.modelo, a.timeline, f, m);
    ctx.setTransform(m[0], m[1], m[2], m[3], m[4], m[5]);
    if (f.rot) { ctx.translate(f.offX, f.offY + f.dh); ctx.rotate(-Math.PI / 2); ctx.drawImage(f.img, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h); }
    else ctx.drawImage(f.img, f.x, f.y, f.w, f.h, f.offX, f.offY, f.w, f.h);
}
aeEncuadrar = function () {
    const c = document.getElementById("ae-canvas"); if (!ae.pj) return;
    const b = aeBoundsRef(ae.pj), w = (b.maxX - b.minX) * (ae.pj.escala || 1), h = (b.maxY - b.minY) * (ae.pj.escala || 1);
    ae.cam = { x: 0, y: 0 }; ae.pos = { x: 0, y: 0 };
    const libre = c.width - (document.getElementById("ae-mini").offsetWidth + 40) * (ae.dpr || 1);
    ae.zoom = Math.max(0.1, Math.min(4, Math.min(Math.max(libre, c.width * 0.5) / (w * 1.4), c.height / (h * 1.4)) / (ae.dpr || 1)));
    ae.cam.x = (c.width - Math.max(libre, c.width * 0.5)) / 2 / ((ae.dpr || 1) * ae.zoom);
};
aeBucle = function (t) {
    if (!ae.abierto) return;
    const c = document.getElementById("ae-canvas"), ctx = c.getContext("2d"), a = aeAnimActual(), claro = ae.tema === "light", Z = ae.zoom * (ae.dpr || 1);
    if (a && ae.play && a.frames.length) { const n = Math.floor((t - ae.t0) / 1000 * (a.fps || 24)); ae.frame = a.loop === false ? Math.min(n, a.frames.length - 1) : n % a.frames.length; }
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = claro ? "#e9ebee" : "#1b1d21"; ctx.fillRect(0, 0, c.width, c.height);
    const g = 32 * Z; if (g > 4) { ctx.fillStyle = claro ? "#dcdfe3" : "#22252a";
        const x0 = ((c.width / 2 - ae.cam.x * Z) % (g * 2) + g * 2) % (g * 2) - g * 2, y0 = ((c.height / 2 - ae.cam.y * Z) % (g * 2) + g * 2) % (g * 2) - g * 2;
        for (let y = y0, r = 0; y < c.height; y += g, r++) for (let x = x0 + (r % 2 ? g : 0); x < c.width; x += g * 2) ctx.fillRect(x, y, g, g); }
    // ejes del mundo (como el Stage Editor)
    ctx.strokeStyle = claro ? "rgba(90,96,106,.25)" : "rgba(170,176,186,.18)"; ctx.beginPath();
    ctx.moveTo(c.width / 2 - ae.cam.x * Z, 0); ctx.lineTo(c.width / 2 - ae.cam.x * Z, c.height); ctx.moveTo(0, c.height / 2 - ae.cam.y * Z); ctx.lineTo(c.width, c.height / 2 - ae.cam.y * Z); ctx.stroke();
    if (a && ae.pj) {
        const { m, caja } = aeMatriz(c, ae.pj, a); ae.caja = caja;
        if (ae.fantasma && ae.tipo === "animacion") { const ia = ae.pj.anims.idle; if (ia && ia !== a) { ctx.globalAlpha = 0.3; aeDibujarFrame(ctx, ae.pj, ia, 0, aeMatriz(c, ae.pj, ia).m); ctx.globalAlpha = 1; } }
        aeDibujarFrame(ctx, ae.pj, a, ae.frame, m);
        ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.strokeStyle = claro ? "rgba(90,96,106,.6)" : "rgba(170,176,186,.5)"; ctx.setLineDash([6, 4]); ctx.strokeRect(caja.x, caja.y, caja.w, caja.h); ctx.setLineDash([]);
        ctx.fillStyle = claro ? "#3d4148" : "#e2e5ea"; ctx.font = `${12 * (ae.dpr || 1)}px sans-serif`;
        ctx.fillText(`${ae.anim} · offset [${(a.offsets || [0, 0]).join(", ")}] · ${Math.round(ae.zoom * 100)}%`, caja.x, caja.y - 6 * (ae.dpr || 1));
        const f = document.getElementById("ae-frame"); if (f) f.textContent = ae.frame + 1;
    }
    ae.raf = requestAnimationFrame(aeBucle);
};

// ---------- Movimiento: arrastrar personaje, cámara, zoom, offsets ----------
(function aeMovimiento() {
    const ini = () => {
        const c = document.getElementById("ae-canvas"); if (!c) return;
        let drag = null;
        const pt = (e) => { const r = c.getBoundingClientRect(), d = ae.dpr || 1; return { x: (e.clientX - r.left) * d, y: (e.clientY - r.top) * d }; };
        const sobre = (p) => ae.caja && p.x >= ae.caja.x && p.x <= ae.caja.x + ae.caja.w && p.y >= ae.caja.y && p.y <= ae.caja.y + ae.caja.h;
        c.addEventListener("contextmenu", (e) => e.preventDefault());
        c.addEventListener("pointerdown", (e) => {
            const p = pt(e), a = aeAnimActual();
            const modo = e.button !== 0 ? "cam" : sobre(p) ? (e.shiftKey ? "off" : "pj") : "cam";
            drag = { modo, p, cam: { ...ae.cam }, pos: { ...ae.pos }, off: a ? [...(a.offsets || [0, 0])] : [0, 0] };
            c.setPointerCapture(e.pointerId); c.classList.add("arrastrando");
        });
        c.addEventListener("pointermove", (e) => {
            const p = pt(e); c.classList.toggle("sobre-pj", !drag && sobre(p)); if (!drag) return;
            const Z = ae.zoom * (ae.dpr || 1), dx = (p.x - drag.p.x) / Z, dy = (p.y - drag.p.y) / Z;
            if (drag.modo === "cam") { ae.cam.x = drag.cam.x - dx; ae.cam.y = drag.cam.y - dy; }
            else if (drag.modo === "pj") { ae.pos.x = Math.round(drag.pos.x + dx); ae.pos.y = Math.round(drag.pos.y + dy); }
            else { const a = aeAnimActual(), s = ae.pj.escala || 1; if (a) a.offsets = [Math.round(drag.off[0] - dx / s), Math.round(drag.off[1] - dy / s)]; }
        });
        const fin = () => { if (drag && drag.modo === "off") aePintarLado(); drag = null; c.classList.remove("arrastrando"); };
        c.addEventListener("pointerup", fin); c.addEventListener("pointercancel", fin);
        c.addEventListener("wheel", (e) => { e.preventDefault(); const p = pt(e), Z0 = ae.zoom * (ae.dpr || 1);
            const wx = ae.cam.x + (p.x - c.width / 2) / Z0, wy = ae.cam.y + (p.y - c.height / 2) / Z0;
            ae.zoom = Math.max(0.1, Math.min(6, ae.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1))); const Z1 = ae.zoom * (ae.dpr || 1);
            ae.cam.x = wx - (p.x - c.width / 2) / Z1; ae.cam.y = wy - (p.y - c.height / 2) / Z1; }, { passive: false });
        document.addEventListener("keydown", (e) => {
            if (!ae.abierto || /INPUT|SELECT|TEXTAREA/.test((e.target.tagName || "")) || (document.getElementById("ae-modal-imp") && !document.getElementById("ae-modal-imp").hidden)) return;
            const a = aeAnimActual(), k = e.shiftKey ? 10 : 1, mov = { ArrowLeft: [k, 0], ArrowRight: [-k, 0], ArrowUp: [0, k], ArrowDown: [0, -k] }[e.key];
            if (mov && a) { e.preventDefault(); const o = a.offsets || [0, 0]; a.offsets = [o[0] + mov[0], o[1] + mov[1]]; }
            else if (e.key === "r" || e.key === "R") aeEncuadrar();
            else if (e.key === " ") { e.preventDefault(); ae.play = !ae.play; ae.t0 = performance.now() - ae.frame * 1000 / ((a && a.fps) || 24); }
        });
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ini); else ini();
})();

// ---------- Panel derecho: Sprite → sprites, Animación → animaciones ----------
function aeListaSprites() {
    const out = []; if (!ae.pj) return out;
    Object.entries(ae.pj.anims).forEach(([k, a]) => a.frames.forEach((f, i) => out.push({ anim: k, i, nombre: ae.pj.sparrow ? f.nombre : `${k} · ${String(i + 1).padStart(2, "0")}` })));
    return out;
}
aePintarMini = function () {
    const tb = document.getElementById("ae-tipo"), lista = document.getElementById("ae-lista-mini"), nota = document.getElementById("ae-sprites-nota"), tit = document.getElementById("ae-lista-tit");
    const anim = ae.tipo === "animacion";
    tb.innerHTML = anim ? `<i class="fa-solid fa-person-running"></i> Animación` : `<i class="fa-solid fa-image"></i> Sprite`; tb.classList.toggle("on", anim);
    tit.textContent = anim ? "Animaciones:" : "Sprites:"; lista.innerHTML = ""; if (!ae.pj) return;
    if (anim) Object.keys(ae.pj.anims).forEach((k) => { const a = ae.pj.anims[k], b = document.createElement("button");
        b.className = "ae-item" + (k === ae.anim ? " on" : ""); b.textContent = `${k}  (${a.frames.length})`;
        b.onclick = () => { ae.anim = k; ae.frame = 0; ae.play = true; ae.t0 = performance.now(); aePintarMini(); aePintarLado(); }; lista.appendChild(b); });
    else aeListaSprites().forEach((s) => { const b = document.createElement("button");
        b.className = "ae-item" + (s.anim === ae.anim && s.i === ae.frame && !ae.play ? " on" : ""); b.textContent = s.nombre;
        b.onclick = () => { ae.anim = s.anim; ae.frame = s.i; ae.play = false; ae.sprite = s.anim + ":" + s.i; aePintarMini(); aePintarLado(); }; lista.appendChild(b); });
    nota.textContent = anim ? "Toca una animación para reproducirla. Flechas / Shift+arrastrar: ajustar su offset." : "Toca un sprite para verlo quieto en el lienzo.";
    document.getElementById("ae-mini").classList.remove("ae-off");
    const on = lista.querySelector(".on"); if (on) on.scrollIntoView({ block: "nearest" });
};

// ---------- Abrir (BF o personaje archivado/importado) ----------
aeAbrir = async function (reg) {
    const ed = document.getElementById("anim-editor"); if (!ed) return;
    ed.classList.remove("hidden"); document.body.classList.add("anim-editor-abierto");
    ae.abierto = true; ae.reg = reg || null; ae.id = reg ? reg.id : "anim_" + Date.now();
    ae.tema = localStorage.getItem(AE_TEMA_KEY) || (document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark");
    Object.assign(ae, { anim: (reg && reg.anim) || "idle", tipo: (reg && reg.tipo) || "sprite", flip: !!(reg && reg.flip), sprite: (reg && reg.sprite) || "", frame: 0, play: true, lado: false });
    ed.classList.remove("ae-con-lado"); aeAplicarTema(); aeAjustar();
    const carg = document.getElementById("ae-cargando"); carg.hidden = false; carg.textContent = "Cargando sprites…";
    try {
        if (reg && reg.crudo) ae.pj = await aeConstruirDesdeCrudo(reg.crudo);
        else { if (!ae.bf) ae.bf = await stgCargarPersonaje("bf"); ae.pj = ae.bf; ae.pj.nombre = "bf"; }
    } catch (e) { console.warn(e); carg.textContent = "No se pudieron cargar los sprites: " + (e.message || e); return; }
    carg.hidden = true;
    if (reg && reg.offsets) Object.entries(reg.offsets).forEach(([k, o]) => { if (ae.pj.anims[k]) ae.pj.anims[k].offsets = o; });
    if (!ae.pj.anims[ae.anim]) ae.anim = Object.keys(ae.pj.anims)[0];
    document.getElementById("ae-nombre").textContent = "Animation Editor · " + (reg ? reg.nombre : "BF");
    aePintarLado(); aePintarMini(); aeEncuadrar();
    if (reg && reg.pos) ae.pos = reg.pos;
    cancelAnimationFrame(ae.raf); ae.t0 = performance.now(); ae.raf = requestAnimationFrame(aeBucle);
};
aeArchivar = async function () {
    if (!ae.pj) return aeToast("Espera a que carguen los sprites.");
    const nom = ae.pj.crudo ? ae.pj.crudo.nombre : "BF";
    const reg = { id: ae.id, nombre: nom + " · " + (ae.tipo === "animacion" ? "Animación" : "Sprite") + " (" + ae.anim + ")", fecha: Date.now(),
        personaje: ae.pj.crudo ? ae.pj.crudo.nombre : "bf", tipo: ae.tipo, anim: ae.anim, sprite: ae.sprite, flip: ae.flip, zoom: ae.zoom, pos: ae.pos,
        offsets: Object.fromEntries(Object.entries(ae.pj.anims).map(([k, a]) => [k, a.offsets || [0, 0]])), animaciones: Object.keys(ae.pj.anims),
        crudo: ae.pj.crudo || null, json: aeJsonVSlice() };
    if (!ae.pj.crudo) { const emb = (window.GCD_STAGE_DEFAULTS || {}).bf || {}; Object.assign(reg, { datos: ae.pj.datos, animacion: emb.anim || null, spritemap: emb.smap || null, imagenRuta: "Assets/characters/bf/spritemap1.png" }); }
    try { await aeDBop("readwrite", (s) => s.put(reg)); } catch (e) { return aeToast("No se pudo archivar: " + (e.message || e)); }
    ae.reg = reg; document.getElementById("ae-nombre").textContent = "Animation Editor · " + reg.nombre;
    aeToast("Archivado en el navegador: " + reg.nombre); aeRenderProyectos();
};

// ---------- Importar Sprite ----------
const aeImp = { archivos: [], fuentes: [], json: null, formato: "auto", filas: [] };
const aeBase = (n) => String(n || "").split(/[\\/]/).pop().replace(/\.[^.]+$/, "").toLowerCase();
function aeLeerTexto(f) { return f.text().then((t) => t.replace(/^\uFEFF/, "")); }
async function aeCargarImg(f) { const b = typeof normalizarImagenGCD === "function" ? await normalizarImagenGCD(f) : f; return (await cargarImagenPersonaje(b)).img; }
function aeImgDataURL(img) { const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext("2d").drawImage(img, 0, 0); return c.toDataURL("image/png"); }
function aeImgDeURL(u) { return new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error("Imagen archivada dañada.")); i.src = u; }); }

// Clasifica los archivos elegidos → fuentes { tipo: "sparrow", clave, atlas, img, xml } | { tipo: "atlas", modelo, ... }
async function aeClasificar(files) {
    const imgs = [], xmls = [], anims = [], smaps = [], log = []; let charJson = null;
    for (const f of (typeof gcdPreferirPNG === "function" ? gcdPreferirPNG(files) : files)) {
        const ext = (f.name.split(".").pop() || "").toLowerCase();
        try {
            if (["png", "astc", "ktx", "ktx2", "dds", "jpg", "jpeg", "webp"].includes(ext)) imgs.push({ f, base: aeBase(f.name), img: await aeCargarImg(f) });
            else if (ext === "xml") { const t = await aeLeerTexto(f); if (/<SubTexture/i.test(t)) xmls.push({ f, base: aeBase(f.name), t, atlas: leerAtlasSparrow(t) }); else { log.push(["mal", f.name + " — XML sin SubTexture (no es Sparrow), ignorado"]); continue; } }
            else if (ext === "json") {
                let d; try { d = (typeof atlasParseJson === "function") ? atlasParseJson(await aeLeerTexto(f), f.name) : JSON.parse(await aeLeerTexto(f)); }
                catch (je) { log.push(["mal", f.name + " — " + (je.message || je)]); continue; }
                try {
                    if (atlasEsAnimationJson(d)) anims.push({ f, d });
                    else if (atlasEsSpritemapJson(d)) smaps.push({ f, d, sm: atlasLeerSpritemap(d) });
                    else if (Array.isArray(d.animations)) charJson = d;
                    else { log.push(["mal", f.name + " — JSON no reconocido (ni Animation, ni spritemap, ni personaje)"]); continue; }
                } catch (je) { log.push(["mal", f.name + " — " + (je.message || je)]); continue; } }
            else { log.push(["mal", f.name + " — formato no soportado"]); continue; }
            log.push(["ok", f.name]);
        } catch (e) { log.push(["mal", f.name + " — " + (e.message || e)]); }
    }
    const fuentes = [], usadas = new Set();
    if (anims.length && aeImp.formato !== "sparrow" && aeImp.formato !== "multisparrow") {
        const modelo = atlasParsearAnimacion(anims[0].d), crudoS = [];
        smaps.forEach((s) => {
            const nom = aeBase(s.sm.imagen || s.f.name);
            const sameJson = aeBase(s.f.name);
            let im = imgs.find((x) => !usadas.has(x) && x.base === nom)
                || imgs.find((x) => !usadas.has(x) && x.base === sameJson)
                || imgs.find((x) => !usadas.has(x) && /spritemap\d*$/i.test(x.base))
                || imgs.find((x) => !usadas.has(x) && /spritemap/i.test(x.base))
                || (smaps.length === 1 ? imgs.find((x) => !usadas.has(x)) : null);
            if (!im) return log.push(["mal", `${s.f.name} — falta su imagen (${s.sm.imagen || "spritemap1.png"}; mayúsculas/minúsculas da igual)`]);
            usadas.add(im); atlasAgregarSpritemap(modelo, s.sm, im.img); crudoS.push({ json: s.d, img: im.img });
        });
        if (!crudoS.length) { log.push(["mal", "Animate Atlas: falta spritemap (.json + .png). Elige Animation.json, spritemap1.json y spritemap1.png (o la carpeta)."]); }
        else {
            const faltan = typeof atlasSpritesFaltantes === "function" ? atlasSpritesFaltantes(modelo, new Set(modelo.sprites.keys())) : [];
            if (faltan.length) log.push(["mal", `Animate Atlas: faltan ${faltan.length} piezas del spritemap (¿falta spritemap2?)`]);
            fuentes.push({ tipo: "atlas", clave: "atlas", modelo, anim: anims[0].d, smaps: crudoS });
        }
    }
    xmls.forEach((x) => { const ip = aeBase(x.atlas.imagePath);
        let im = imgs.find((i) => !usadas.has(i) && i.base === x.base) || imgs.find((i) => !usadas.has(i) && ip && i.base === ip) || (xmls.length === 1 ? imgs.find((i) => !usadas.has(i)) : null);
        if (!im) return log.push(["mal", `${x.f.name} — falta su imagen (.png/.astc con el mismo nombre)`]); usadas.add(im);
        fuentes.push({ tipo: "sparrow", clave: x.f.name.replace(/\.xml$/i, ""), atlas: x.atlas, img: im.img, xml: x.t }); });
    if (aeImp.formato === "sparrow" && fuentes.filter((f) => f.tipo === "sparrow").length > 1) log.push(["mal", "Elegiste Sparrow pero hay varios XML: se usará como MultiSparrow."]);
    return { fuentes, log, charJson };
}
// Prefijos disponibles: Sparrow = nombres sin número final; Atlas = etiquetas de frame + símbolos.
function aePrefijos(fuentes) {
    const out = [];
    fuentes.forEach((f) => {
        if (f.tipo === "sparrow") { const vistos = new Set(); f.atlas.frames.forEach((fr) => { const p = fr.nombre.replace(/\.(png|astc)$/i, "").replace(/\d+$/, ""); if (!vistos.has(p)) { vistos.add(p); out.push({ fuente: f.clave, prefijo: p, tipo: "sparrow", n: f.atlas.frames.filter((z) => z.nombre.startsWith(p)).length }); } }); }
        else { atlasEtiquetas(f.modelo).forEach((l) => out.push({ fuente: f.clave, prefijo: l, tipo: "framelabel" })); f.modelo.simbolos.forEach((_, k) => out.push({ fuente: f.clave, prefijo: k, tipo: "symbol" })); }
    });
    return out;
}
function aeAdivinar(nombre, pref) {
    const N = nombre.toLowerCase(), miss = /miss/.test(N), dir = (N.match(/left|down|up|right/) || [])[0];
    const ok = (p) => { const P = p.prefijo.toLowerCase(); if (/miss/.test(P) !== miss) return false;
        if (N === "idle") return /idle|dance/.test(P); if (N === "hey") return /hey/.test(P); if (dir) return P.includes(dir) && !/left|down|up|right/.test(P.replace(dir, "")); return P === N; };
    return pref.find((p) => p.prefijo.toLowerCase() === N) || pref.find(ok) || null;
}
function aeFilasIniciales(pref, cj) {
    if (cj && Array.isArray(cj.animations)) return cj.animations.map((a) => ({ nombre: a.name || a.anim || "anim", prefijo: a.prefix || a.name || "", fuente: (a.assetPath ? String(a.assetPath).split("/").pop() : (pref.find((p) => p.prefijo === (a.prefix || a.name)) || {}).fuente) || "",
        fps: a.frameRate || a.fps || 24, loop: !!(a.looped ?? a.loop), off: [...(a.offsets || [0, 0])], indices: (a.frameIndices || a.indices || []).join(","), tipo: a.animType || "" }));
    return AE_ANIMS_BASE.map((n) => { const g = aeAdivinar(n, pref); return { nombre: n, prefijo: g ? g.prefijo : "", fuente: g ? g.fuente : "", fps: 24, loop: n === "idle" ? false : false, off: [0, 0], indices: "", tipo: g ? g.tipo : "" }; });
}
function aeAbrirImportar() {
    let m = document.getElementById("ae-modal-imp");
    if (!m) {
        m = document.createElement("div"); m.id = "ae-modal-imp"; m.className = "ae-modal"; m.hidden = true;
        m.innerHTML = `<div class="ae-modal-caja"><div class="ae-modal-head"><span><i class="fa-solid fa-file-import"></i> Importar Sprite</span><button class="ae-mini-min" data-i="cerrar" title="Cerrar"><i class="fa-solid fa-xmark"></i></button></div>
          <div class="ae-modal-body">
            <div class="ae-campo"><b>1. Formato</b><div class="ae-formatos">
              ${[["auto", "Detectar"], ["sparrow", "Sparrow (.png/.astc + .xml)"], ["multisparrow", "MultiSparrow"], ["atlas", "Animate Atlas / Spritemaps"]].map(([v, t]) => `<button class="ae-btn" data-f="${v}">${t}</button>`).join("")}</div>
              <small id="ae-imp-ayuda"></small></div>
            <div class="ae-campo"><b>2. Archivos</b><div class="ae-fila"><button class="ae-btn" data-i="archivos"><i class="fa-solid fa-file"></i> Elegir archivos</button><button class="ae-btn" data-i="carpeta"><i class="fa-solid fa-folder-open"></i> Elegir carpeta</button></div>
              <input type="file" id="ae-imp-archivos" multiple accept=".png,.astc,.ktx,.ktx2,.xml,.json,.jpg,.jpeg,.webp" hidden><input type="file" id="ae-imp-carpeta" webkitdirectory multiple hidden>
              <div class="ae-archivos-lista" id="ae-imp-log"><span>Todavía no elegiste archivos.</span></div></div>
            <div class="ae-campo"><b>3. Personaje</b><div class="ae-fila"><label>Nombre <input type="text" id="ae-imp-nombre" value="mi-personaje"></label><label>Escala <input type="number" id="ae-imp-escala" value="1" step="0.05" min="0.05"></label></div></div>
            <div class="ae-campo"><b>4. Asignar animaciones</b><small>Elige qué prefijo (Sparrow) o etiqueta/símbolo (Animate Atlas) usa cada animación de V-Slice. Índices opcionales: 0,1,2…</small>
              <table class="ae-asig"><thead><tr><th>Animación</th><th>Prefijo / etiqueta</th><th>FPS</th><th>Loop</th><th>Offset X</th><th>Offset Y</th><th>Índices</th><th></th></tr></thead><tbody id="ae-imp-filas"></tbody></table>
              <button class="ae-btn" data-i="agregar"><i class="fa-solid fa-plus"></i> Agregar animación</button></div>
          </div>
          <div class="ae-modal-pie"><button class="ae-btn" data-i="cerrar">Cancelar</button><button class="ae-btn" data-i="exportar"><i class="fa-solid fa-file-export"></i> Exportar .json</button><button class="ae-btn ae-main" data-i="aplicar"><i class="fa-solid fa-check"></i> Aplicar</button></div></div>`;
        document.getElementById("anim-editor").appendChild(m);
        m.querySelectorAll("[data-f]").forEach((b) => b.onclick = () => { aeImp.formato = b.dataset.f; aeImpPintar(); if (aeImp.archivos.length) aeImpProcesar(aeImp.archivos); });
        const elegir = (id) => () => { const i = document.getElementById(id); i.value = ""; i.click(); };
        m.querySelector('[data-i="archivos"]').onclick = elegir("ae-imp-archivos"); m.querySelector('[data-i="carpeta"]').onclick = elegir("ae-imp-carpeta");
        ["ae-imp-archivos", "ae-imp-carpeta"].forEach((id) => document.getElementById(id).onchange = (e) => aeImpProcesar([...e.target.files]));
        m.querySelectorAll('[data-i="cerrar"]').forEach((b) => b.onclick = () => { m.hidden = true; });
        m.querySelector('[data-i="agregar"]').onclick = () => { aeImpLeerFilas(); aeImp.filas.push({ nombre: "anim" + (aeImp.filas.length + 1), prefijo: "", fuente: "", fps: 24, loop: false, off: [0, 0], indices: "" }); aeImpPintarFilas(); };
        m.querySelector('[data-i="aplicar"]').onclick = aeImpAplicar;
        m.querySelector('[data-i="exportar"]').onclick = async () => { if (await aeImpAplicar()) aeExportarJson(); };
    }
    m.hidden = false; aeImpPintar();
}
function aeImpPintar() {
    const m = document.getElementById("ae-modal-imp"); m.querySelectorAll("[data-f]").forEach((b) => b.classList.toggle("on", b.dataset.f === aeImp.formato));
    m.querySelector("#ae-imp-ayuda").textContent = { auto: "Se detecta solo por los archivos que elijas.", sparrow: "Elige la imagen (.png o .astc/.ktx) y su .xml con el mismo nombre.",
        multisparrow: "Elige varias parejas imagen + .xml; cada animación puede venir de un atlas distinto.", atlas: "Elige Animation.json, spritemap1.json, spritemap1.png (y spritemap2… si hay). Mejor: elige la carpeta." }[aeImp.formato];
}
async function aeImpProcesar(files) {
    aeImp.archivos = files; const log = document.getElementById("ae-imp-log"); log.innerHTML = "<span>Leyendo archivos…</span>";
    const r = await aeClasificar(files); aeImp.fuentes = r.fuentes; aeImp.json = r.charJson; aeImp.pref = aePrefijos(r.fuentes);
    const desc = r.fuentes.map((f) => f.tipo === "atlas" ? `Animate Atlas (${f.smaps.length} spritemap)` : `Sparrow: ${f.clave} (${f.atlas.frames.length} frames)`).join(" · ");
    log.innerHTML = r.log.map(([c, t]) => `<span class="${c}">${c === "ok" ? "✔" : "✖"} ${aeEsc(t)}</span>`).join("") + `<span class="ok"><b>${aeEsc(desc || "No se encontró ningún atlas válido.")}</b>${r.charJson ? " · se usará el .json de personaje para asignar" : ""}</span>`;
    const carpeta = files[0] && files[0].webkitRelativePath ? files[0].webkitRelativePath.split("/")[0] : (r.fuentes[0] ? r.fuentes[0].clave : "mi-personaje");
    document.getElementById("ae-imp-nombre").value = (r.charJson && r.charJson.name) || carpeta.toLowerCase().replace(/\s+/g, "-");
    if (r.charJson && r.charJson.scale) document.getElementById("ae-imp-escala").value = r.charJson.scale;
    aeImp.filas = aeFilasIniciales(aeImp.pref, r.charJson); aeImpPintarFilas();
}
function aeImpPintarFilas() {
    const tb = document.getElementById("ae-imp-filas"), pref = aeImp.pref || [];
    const ops = (f) => `<option value="">— sin asignar —</option>` + pref.map((p, i) => `<option value="${i}" ${p.prefijo === f.prefijo && (!f.fuente || p.fuente === f.fuente) ? "selected" : ""}>${aeEsc(p.prefijo)}${p.n ? ` (${p.n})` : ""}${p.tipo === "symbol" ? " [símbolo]" : p.tipo === "framelabel" ? " [etiqueta]" : ""}${aeImp.fuentes.length > 1 ? " · " + aeEsc(p.fuente) : ""}</option>`).join("");
    tb.innerHTML = aeImp.filas.map((f, i) => `<tr class="${f.prefijo ? "" : "vacia"}" data-r="${i}"><td><input class="nom" type="text" value="${aeEsc(f.nombre)}"></td><td><select>${ops(f)}</select></td>
      <td><input type="number" class="fps" value="${f.fps}" min="1" max="120"></td><td><input type="checkbox" class="loop" ${f.loop ? "checked" : ""}></td>
      <td><input type="number" class="ox" value="${f.off[0]}"></td><td><input type="number" class="oy" value="${f.off[1]}"></td><td><input type="text" class="ind" value="${aeEsc(f.indices)}" placeholder="todos" style="width:70px"></td>
      <td><button class="ae-btn" title="Quitar"><i class="fa-solid fa-trash"></i></button></td></tr>`).join("");
    tb.querySelectorAll("tr").forEach((tr) => { tr.querySelector("button").onclick = () => { aeImpLeerFilas(); aeImp.filas.splice(+tr.dataset.r, 1); aeImpPintarFilas(); };
        tr.querySelector("select").onchange = () => tr.classList.toggle("vacia", !tr.querySelector("select").value); });
}
function aeImpLeerFilas() {
    const pref = aeImp.pref || [];
    aeImp.filas = [...document.querySelectorAll("#ae-imp-filas tr")].map((tr) => { const p = pref[tr.querySelector("select").value];
        return { nombre: tr.querySelector(".nom").value.trim(), prefijo: p ? p.prefijo : "", fuente: p ? p.fuente : "", tipo: p ? p.tipo : "", fps: +tr.querySelector(".fps").value || 24,
            loop: tr.querySelector(".loop").checked, off: [+tr.querySelector(".ox").value || 0, +tr.querySelector(".oy").value || 0], indices: tr.querySelector(".ind").value.trim() }; });
}
// Construye el personaje dibujable a partir de fuentes + asignación.
function aeConstruir(fuentes, filas, nombre, escala) {
    const anims = {}, porClave = Object.fromEntries(fuentes.map((f) => [f.clave, f])), atlasF = fuentes.find((f) => f.tipo === "atlas");
    filas.forEach((r) => {
        if (!r.nombre || !r.prefijo) return; const ind = String(r.indices || "").split(",").map((x) => parseInt(x, 10)).filter((x) => Number.isFinite(x));
        const f = porClave[r.fuente] || (atlasF && !fuentes.some((z) => z.tipo === "sparrow") ? atlasF : fuentes[0]); if (!f) return;
        if (f.tipo === "sparrow") { const frs = framesDeAnimacion(f.atlas, { prefijo: r.prefijo, indices: ind }).map((fr) => Object.assign({ img: f.img }, fr));
            if (frs.length) anims[r.nombre] = { fps: r.fps, loop: r.loop, offsets: [...r.off], frames: frs, prefijo: r.prefijo, fuente: f.clave, indices: ind }; }
        else { const b = atlasBuscarAnimacion(f.modelo, { prefijo: r.prefijo, indices: ind, animType: r.tipo === "symbol" ? "symbol" : "framelabel" });
            if (b) anims[r.nombre] = Object.assign({ fps: r.fps, loop: r.loop, offsets: [...r.off], prefijo: r.prefijo, fuente: f.clave, indices: ind, animType: r.tipo === "symbol" ? "symbol" : "framelabel" }, b); }
    });
    if (!Object.keys(anims).length) throw new Error("Asigna al menos una animación con prefijo válido.");
    const sparrow = !atlasF, idle = anims.idle || Object.values(anims)[0];
    const bounds = sparrow ? { minX: 0, minY: 0, maxX: idle.frames[0].fw, maxY: idle.frames[0].fh } : (atlasBounds(atlasF.modelo, idle.timeline, idle.frames[0]) || { minX: 0, minY: 0, maxX: 100, maxY: 100 });
    const renderType = sparrow ? (fuentes.filter((f) => f.tipo === "sparrow").length > 1 ? "multisparrow" : "sparrow") : "animateatlas";
    return { sparrow, modelo: atlasF ? atlasF.modelo : null, anims, bounds, escala, nombre, renderType, fuentes,
        w: (bounds.maxX - bounds.minX) * escala, h: (bounds.maxY - bounds.minY) * escala };
}
async function aeImpAplicar() {
    aeImpLeerFilas();
    if (!aeImp.fuentes.length) { aeToast("Primero elige los archivos del sprite."); return false; }
    const nombre = document.getElementById("ae-imp-nombre").value.trim() || "mi-personaje", escala = +document.getElementById("ae-imp-escala").value || 1;
    if (!aeImp.fuentes.some((f) => f.tipo === "atlas" ? (f.smaps && f.smaps.length) : true)) {
        aeToast("Animate Atlas incompleto: falta el spritemap (.json + .png)."); return false;
    }
    let pj; try { pj = aeConstruir(aeImp.fuentes, aeImp.filas, nombre, escala); } catch (e) { aeToast("Error al armar el sprite: " + (e.message || e)); return false; }
    pj.crudo = { nombre, escala, filas: aeImp.filas, fuentes: aeImp.fuentes.map((f) => f.tipo === "sparrow" ? { tipo: "sparrow", clave: f.clave, xml: f.xml, img: aeImgDataURL(f.img) }
        : { tipo: "atlas", clave: f.clave, anim: f.anim, smaps: f.smaps.map((s) => ({ json: s.json, img: aeImgDataURL(s.img) })) }) };
    ae.pj = pj; ae.id = "anim_" + Date.now(); ae.reg = null; ae.anim = pj.anims.idle ? "idle" : Object.keys(pj.anims)[0]; ae.frame = 0; ae.play = true; ae.t0 = performance.now();
    document.getElementById("ae-modal-imp").hidden = true; document.getElementById("ae-nombre").textContent = "Animation Editor · " + nombre;
    aePintarLado(); aePintarMini(); aeEncuadrar();
    aeToast(`Sprite importado: ${Object.keys(pj.anims).length} animaciones (${pj.renderType}).`); return true;
}
async function aeConstruirDesdeCrudo(c) {
    const fuentes = [];
    for (const f of c.fuentes) {
        if (f.tipo === "sparrow") fuentes.push({ tipo: "sparrow", clave: f.clave, xml: f.xml, atlas: leerAtlasSparrow(f.xml), img: await aeImgDeURL(f.img) });
        else { const modelo = atlasParsearAnimacion(f.anim), smaps = [];
            for (const s of f.smaps) { const img = await aeImgDeURL(s.img); atlasAgregarSpritemap(modelo, atlasLeerSpritemap(s.json), img); smaps.push({ json: s.json, img }); }
            fuentes.push({ tipo: "atlas", clave: f.clave, anim: f.anim, smaps, modelo }); }
    }
    const pj = aeConstruir(fuentes, c.filas, c.nombre, c.escala); pj.crudo = c; return pj;
}

// ---------- Exportar .json (formato de personaje V-Slice) ----------
function aeCarpetaAsset(n) {
    return String(n || "personaje").trim().replace(/\\/g, "/").replace(/\.json$/i, "").split("/").filter(Boolean).pop() || "personaje";
}
function aeJsonVSlice() {
    const pj = ae.pj; if (!pj) return null;
    if (!pj.crudo && pj.datos) { const d = JSON.parse(JSON.stringify(pj.datos)); (d.animations || []).forEach((a) => { if (pj.anims[a.name]) a.offsets = pj.anims[a.name].offsets; }); return d; }
    const carpeta = aeCarpetaAsset(pj.nombre), multi = pj.renderType === "multisparrow", primera = aeCarpetaAsset((pj.fuentes.find((f) => f.tipo === "sparrow") || {}).clave || carpeta);
    const atlas = pj.renderType === "animateatlas" || pj.renderType === "multianimateatlas";
    // V-Slice: animateatlas → assetPath = carpeta (no el archivo); prefix = etiqueta/símbolo; animType obligatorio
    return { version: "1.0.0", name: carpeta, renderType: pj.renderType, assetPath: atlas ? `characters/${carpeta}` : `characters/${primera}`,
        scale: pj.escala, healthIcon: { id: carpeta, scale: 1, flipX: false, isPixel: false, offsets: [0, 0] }, offsets: [0, 0], cameraOffsets: Array.isArray(ae.camOff) ? [...ae.camOff] : [0, 0], isPixel: false,
        danceEvery: 1, singTime: 8, flipX: !!ae.flip, startingAnimation: pj.anims.idle ? "idle" : Object.keys(pj.anims)[0],
        animations: Object.entries(pj.anims).map(([k, a]) => { const o = { name: k, prefix: a.prefijo, offsets: a.offsets || [0, 0], looped: !!a.loop, frameRate: a.fps || 24 };
            if (a.indices && a.indices.length) o.frameIndices = a.indices;
            if (multi && a.fuente && aeCarpetaAsset(a.fuente) !== primera) o.assetPath = `characters/${aeCarpetaAsset(a.fuente)}`;
            if (atlas) o.animType = (a.animType === "symbol" ? "symbol" : "framelabel");
            else if (a.animType) o.animType = a.animType;
            return o; }) };
}
function aeExportarJson() {
    let j; try { j = aeJsonVSlice(); } catch (e) { return aeToast("No se pudo exportar: " + (e.message || e)); }
    if (!j) return aeToast("No hay personaje cargado.");
    if (j.renderType === "animateatlas" || j.renderType === "multianimateatlas") {
        if (!(j.animations || []).length) return aeToast("Exportación V-Slice: no hay animaciones asignadas.");
        const mal = (j.animations || []).filter((a) => !a.prefix);
        if (mal.length) return aeToast("Exportación V-Slice: faltan prefijos/etiquetas en: " + mal.map((a) => a.name).join(", "));
    }
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(j, null, 2)], { type: "application/json" }));
    a.download = (j.name || "personaje") + ".json"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    aeToast("Exportado " + a.download + (j.renderType === "animateatlas" ? " (V-Slice animateatlas → carpeta characters/" + j.name + ")" : " (formato V-Slice)."));
}

// ---------- Cableado ----------
(function aeR2Init() {
    const ini = () => {
        const ed = document.getElementById("anim-editor"); if (!ed) return;
        const acc = { guardar: () => aeToast("Guardar todavía no está disponible (próximamente)."), archivar: () => aeArchivar(), salir: () => aeSalir(), importar: aeAbrirImportar, exportar: aeExportarJson };
        ed.querySelectorAll("[data-ae]").forEach((b) => b.onclick = () => { ed.querySelectorAll(".ae-menu.open").forEach((x) => x.classList.remove("open")); acc[b.dataset.ae](); });
        document.getElementById("ae-btn-importar").onclick = aeAbrirImportar;
        document.getElementById("ae-tipo").onclick = () => { ae.tipo = ae.tipo === "sprite" ? "animacion" : "sprite"; ae.play = ae.tipo === "animacion"; ae.t0 = performance.now(); aePintarMini(); aePintarLado(); };
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ini); else ini();
})();
