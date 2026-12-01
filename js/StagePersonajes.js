// V0.8.3 B1 r12 — Stage Editor:
//  · Minimizar en todas las ventanas (como Help): ventanas flotantes, diálogos e Import Center.
//  · Personajes personalizados por slot (bf / dad / gf): V-Slice, Psych, Codename (.xml) y Kade,
//    con Sparrow (.png+.xml), Packer (.txt), multisparrow y Animate Atlas (Animation.json + spritemap).
//    Los archivos se guardan en stage.files bajo "gcd-pj/<slot>/" (Recientes, autoguardado y .fnfs).

// ---------- Minimizar ----------
function stgBotonMinimizar(cont, antesDe, alternar) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "stg-min"; b.title = "Minimizar"; b.setAttribute("aria-label", "Minimizar");
    b.innerHTML = '<i class="fa-solid fa-minus"></i>';
    b.addEventListener("pointerdown", (e) => e.stopPropagation());
    b.onclick = (e) => {
        e.stopPropagation();
        const min = alternar();
        b.querySelector("i").className = min ? "fa-solid fa-square-plus" : "fa-solid fa-minus";
        b.title = min ? "Restaurar" : "Minimizar"; b.setAttribute("aria-label", b.title);
    };
    if (antesDe) cont.insertBefore(b, antesDe); else cont.appendChild(b);
    return b;
}
function stgEnvolverBotones(head) {
    let g = head.querySelector(".stg-head-btns");
    if (!g) { g = document.createElement("span"); g.className = "stg-head-btns"; head.appendChild(g); }
    return g;
}
const _stgVentanaR12 = stgVentana;
stgVentana = function (w) {
    const el = _stgVentanaR12(w);
    if (!el.querySelector(".stg-min")) {
        const head = el.querySelector(".stg-win-head"), x = head.querySelector(".stg-x"), g = stgEnvolverBotones(head);
        g.appendChild(x);
        stgBotonMinimizar(g, x, () => el.classList.toggle("minimized"));
    }
    return el;
};
const _stgAbrirVentanaR12 = stgAbrirVentana;
stgAbrirVentana = function (w, alternar) {
    const el = stgVentana(w);
    const r = _stgAbrirVentanaR12(w, alternar);
    if (el.classList.contains("open") && el.classList.contains("minimized") && !alternar) stgRestaurarMin(el);
    return r;
};
function stgRestaurarMin(el) {
    el.classList.remove("minimized");
    const b = el.querySelector(".stg-min"); if (b) { b.querySelector("i").className = "fa-solid fa-minus"; b.title = "Minimizar"; }
}
const _stgDialogoR12 = stgDialogo;
stgDialogo = function (titulo, html, botones) {
    const f = _stgDialogoR12(titulo, html, botones);
    const head = f.querySelector(".stg-win-head"), x = head.querySelector(".stg-x"), g = stgEnvolverBotones(head);
    g.appendChild(x);
    stgBotonMinimizar(g, x, () => f.classList.toggle("minimized"));
    const fondo = f.onclick; f.onclick = (e) => { if (f.classList.contains("minimized")) return; fondo && fondo(e); };
    return f;
};
const _stgCrearICR12 = stgCrearImportCenter;
stgCrearImportCenter = function () {
    const ya = document.getElementById("stg-modal-importar");
    _stgCrearICR12();
    const o = document.getElementById("stg-modal-importar");
    if (ya || !o) return;
    const head = o.querySelector(".import-chart-header"), x = head.querySelector(".import-chart-close"), g = stgEnvolverBotones(head);
    g.appendChild(x);
    stgBotonMinimizar(g, x, () => o.classList.toggle("minimized"));
    o.addEventListener("click", (e) => { if (e.target === o && o.classList.contains("minimized")) e.stopImmediatePropagation(); }, true);
};
const _stgAbrirICR12 = abrirImportCenterStage;
abrirImportCenterStage = function () { _stgAbrirICR12(); const o = document.getElementById("stg-modal-importar"); if (o) stgRestaurarMin(o); };
pedirImportarFNFS = abrirImportCenterStage;

// ---------- Personajes personalizados ----------
const STG_PJ_PREF = (slot) => `gcd-pj/${slot}/`;
const STG_PJ_NOMBRES = { bf: "Jugador (bf)", dad: "Oponente (dad)", gf: "GF (gf)" };
const stgBase = (n) => String(n || "").split(/[\\/]/).pop();
const stgSinExt = (n) => stgBase(n).replace(/\.[^.]+$/, "").toLowerCase();

function stgLeerDefPersonaje(texto, nombre) {
    const limpio = String(texto || "").replace(/^\uFEFF/, "");
    if (/\.xml$/i.test(nombre)) {
        const raw = leerXmlPersonajeCodename(limpio, nombre);
        if (!raw) throw new Error("El XML no es un personaje de Codename (<character>).");
        const raiz = new DOMParser().parseFromString(limpio, "text/xml").documentElement;
        const n = (k) => parseFloat(raiz.getAttribute(k)) || 0;
        const desc = normalizarJsonPersonaje(raw, nombre);
        return { desc, global: [n("x"), n("y")], cam: [n("camx"), n("camy")], raw };
    }
    const data = JSON.parse(limpio);
    const desc = normalizarJsonPersonaje(data, nombre);
    const par = (v) => (Array.isArray(v) ? [Number(v[0]) || 0, Number(v[1]) || 0] : [0, 0]);
    let global = [0, 0], cam = [0, 0];
    if (desc.formato === "vslice") { global = par(data.offsets); cam = par(data.cameraOffsets); }
    else if (desc.formato === "psych") { global = par(data.position); cam = par(data.camera_position); }
    else if (desc.formato === "kade") { global = par(data.charPos || data.position); cam = par(data.camPos); }
    return { desc, global, cam, raw: data };
}
function stgEsDefPersonaje(nombre, texto) {
    try {
        if (/\.xml$/i.test(nombre)) return /<\s*character[\s>]/i.test(texto);
        if (!/\.json$/i.test(nombre)) return false;
        const d = JSON.parse(String(texto).replace(/^\uFEFF/, ""));
        return d && Array.isArray(d.animations) && !atlasEsAnimationJson(d) && !atlasEsSpritemapJson(d);
    } catch (e) { return false; }
}
function stgFramesPjAnim(lista, a) {
    const pre = a.prefijo || "";
    const num = (f) => { const m = /(\d+)(?:\.(?:png|astc))?$/i.exec(f.name); return m ? parseInt(m[1], 10) : -1; };
    const coinciden = lista.filter((f) => f.name.startsWith(pre)).sort((x, y) => (num(x) - num(y)) || (x.orden - y.orden));
    if (!a.indices || !a.indices.length) return coinciden;
    return a.indices.map((i) => coinciden.find((f) => num(f) === i) || coinciden[i]).filter(Boolean);
}

// Construye el objeto de personaje del Stage Editor desde stage.files.
async function stgCargarPjCustom(slot, meta) {
    const files = stg.stage.files || {}, pref = STG_PJ_PREF(slot);
    const texto = files[meta.def];
    if (!texto) throw new Error("Faltan los archivos del personaje.");
    const { desc, global, cam } = stgLeerDefPersonaje(texto, stgBase(meta.def));
    const propios = Object.keys(files).filter((k) => k.startsWith(pref));
    const imgDe = (base) => propios.find((k) => /\.png$/i.test(k) && stgSinExt(k) === base);
    const anims = {};
    const factor = desc.offsetsEscalados ? 1 : 1 / desc.escala;
    const animJson = propios.find((k) => /(^|\/)animation\.json$/i.test(k));
    let modelo = null, bounds = null, tipo = "sparrow";
    if (animJson) {
        tipo = "atlas";
        let animData;
        try { animData = (typeof atlasParseJson === "function") ? atlasParseJson(files[animJson], "Animation.json") : JSON.parse(files[animJson].replace(/^\uFEFF/, "")); }
        catch (e) { throw new Error("Animation.json inválido: " + (e.message || e)); }
        try { modelo = atlasParsearAnimacion(animData); }
        catch (e) { throw new Error("No se pudo leer Animation.json: " + (e.message || e)); }
        const smaps = propios.filter((k) => /\.json$/i.test(k) && k !== animJson && k !== meta.def);
        let n = 0, avisos = [];
        for (const k of smaps) {
            let sm; try { sm = (typeof atlasParseJson === "function") ? atlasParseJson(files[k], k) : JSON.parse(files[k].replace(/^\uFEFF/, "")); } catch (e) { avisos.push(stgBase(k) + " JSON roto"); continue; }
            if (!atlasEsSpritemapJson(sm)) continue;
            let leido; try { leido = atlasLeerSpritemap(sm); } catch (e) { avisos.push(stgBase(k) + ": " + e.message); continue; }
            const pedido = leido.imagen ? stgSinExt(leido.imagen) : stgSinExt(k);
            const key = imgDe(pedido) || imgDe(stgSinExt(k))
                || propios.find((x) => /\.png$/i.test(x) && /spritemap/i.test(stgSinExt(x)));
            if (!key) { avisos.push(stgBase(k) + " sin PNG (" + (leido.imagen || "spritemap1.png") + ")"); continue; }
            atlasAgregarSpritemap(modelo, leido, await stgCargarImg(files[key])); n++;
        }
        if (!n) throw new Error("Falta el spritemap (json + png) del Animate Atlas." + (avisos.length ? " " + avisos.join("; ") : " Busca spritemap1.json + spritemap1.png junto a Animation.json."));
        desc.animaciones.forEach((a) => {
            const r = atlasBuscarAnimacion(modelo, a);
            if (r && r.frames.length) anims[a.nombre] = Object.assign({ fps: a.fps || 24, offsets: [a.offsets[0] * factor, a.offsets[1] * factor], animType: a.animType || "framelabel", prefijo: a.prefijo }, r);
        });
    } else {
        const hojas = propios.filter((k) => /\.(xml|txt)$/i.test(k) && k !== meta.def);
        const todos = [];
        for (const k of hojas) {
            const key = imgDe(stgSinExt(k)); if (!key) continue;
            const t = files[k];
            let fr; try { fr = /<\s*TextureAtlas/i.test(t) ? stgParsearSparrow(t) : stgParsearPacker(t); } catch (e) { continue; }
            if (!/<\s*TextureAtlas/i.test(t)) tipo = "packer";
            const img = await stgCargarImg(files[key]);
            fr.forEach((f) => { f.img = img; f.orden = todos.length; todos.push(f); });
        }
        if (!todos.length) throw new Error("Faltan la imagen y su .xml/.txt del personaje.");
        desc.animaciones.forEach((a) => {
            const frames = stgFramesPjAnim(todos, a);
            if (frames.length) anims[a.nombre] = { fps: a.fps || 24, offsets: [a.offsets[0] * factor, a.offsets[1] * factor], frames, sparrow: true };
        });
    }
    const idle = anims.idle || anims.danceRight || anims.danceLeft || anims[desc.animInicial] || Object.values(anims)[0];
    if (!idle) throw new Error("Ninguna animación del personaje coincide con su imagen.");
    let w, h;
    if (tipo === "atlas") {
        bounds = atlasBounds(modelo, idle.timeline, idle.frames[0]) || { minX: 0, minY: 0, maxX: 100, maxY: 100 };
        w = bounds.maxX - bounds.minX; h = bounds.maxY - bounds.minY;
    } else { const f0 = idle.frames[0]; bounds = { minX: 0, minY: 0 }; w = f0.fw; h = f0.fh; }
    const esJugador = slot === "bf";
    const flip = desc.formato === "vslice" ? (tipo === "atlas" ? false : desc.flipX) : (esJugador ? !desc.flipX : desc.flipX);
    return { id: slot, custom: true, nombre: desc.nombre, formato: desc.formato, tipo, datos: { cameraOffsets: cam }, modelo, anims, bounds,
        escala: desc.escala, w: w * desc.escala, h: h * desc.escala, flipX: flip, flipXJson: !!desc.flipX,
        offsets: [global[0] * factor, global[1] * factor], danza: !!(anims.danceLeft && anims.danceRight),
        faltantes: desc.animaciones.filter((a) => !anims[a.nombre]).map((a) => a.nombre) };
}
function stgDibujarPjCustom(ctx, p, a, f, e, sx, sy) {
    const wl = p.w / p.escala, b = p.bounds;
    if (p.tipo === "atlas" && !a.sparrow) {
        const m = p.flipX ? [-e, 0, 0, e, sx + (b.minX + wl) * e, sy - b.minY * e] : [e, 0, 0, e, sx - b.minX * e, sy - b.minY * e];
        atlasDibujar(ctx, p.modelo, a.timeline, a.frames[f], m);
        return;
    }
    const fr = a.frames[f]; if (!fr || !fr.img) return;
    ctx.save();
    ctx.translate(p.flipX ? sx + wl * e : sx, sy); if (p.flipX) ctx.scale(-1, 1);
    if (fr.rot) { ctx.translate(-fr.fx * e, -fr.fy * e + fr.w * e); ctx.rotate(-Math.PI / 2); ctx.drawImage(fr.img, fr.x, fr.y, fr.h, fr.w, 0, 0, fr.h * e, fr.w * e); }
    else ctx.drawImage(fr.img, fr.x, fr.y, fr.w, fr.h, -fr.fx * e, -fr.fy * e, fr.w * e, fr.h * e);
    ctx.restore();
}

// Aplica a stg.personajes el personaje de cada slot (custom o por defecto).
async function stgAplicarPersonajes() {
    if (!stg.stage) return;
    const chars = stg.stage.data.characters || {};
    for (const slot of ["bf", "dad", "gf"]) {
        const meta = chars[slot] && chars[slot].gcdPersonaje;
        if (!meta) { if (stg.pjBase && stg.pjBase[slot]) stg.personajes[slot] = stg.pjBase[slot]; continue; }
        const clave = stg.stage.id + "|" + JSON.stringify(meta);
        if (stg.personajes[slot] && stg.personajes[slot].clave === clave) continue;
        try { const p = await stgCargarPjCustom(slot, meta); p.clave = clave; stg.personajes[slot] = p; }
        catch (e) { console.warn("Personaje personalizado", slot, e); stgToast(`No se pudo cargar el personaje de ${slot}: ${e.message}`); if (stg.pjBase && stg.pjBase[slot]) stg.personajes[slot] = stg.pjBase[slot]; }
    }
}
const _stgCargarPjsR12 = stgCargarPersonajes;
stgCargarPersonajes = async function () {
    await _stgCargarPjsR12();
    if (!stg.pjBase) { stg.pjBase = {}; ["bf", "dad", "gf"].forEach((k) => { if (stg.personajes[k] && !stg.personajes[k].custom) stg.pjBase[k] = stg.personajes[k]; }); }
    await stgAplicarPersonajes();
};
const _stgAplicarFotoR12 = stgAplicarFoto;
stgAplicarFoto = function (f) { _stgAplicarFotoR12(f); stgAplicarPersonajes().then(stgRefrescarTodo); };

// Elegir archivos / carpeta → detecta el personaje y empareja sus imágenes.
async function stgImportarPersonaje(slot, lista) {
    const archivos = (typeof gcdPreferirPNG === "function" ? gcdPreferirPNG(lista) : [...lista]).filter((f) => /\.(json|xml|txt|png|astc|ktx2?)$/i.test(f.name));
    const ruta = (f) => (f.webkitRelativePath || f.name).replace(/\\/g, "/");
    const defs = [];
    for (const f of archivos.filter((f) => /\.(json|xml)$/i.test(f.name))) {
        const t = await f.text(); if (stgEsDefPersonaje(f.name, t)) defs.push({ f, t });
    }
    if (!defs.length) return stgToast("No encontré el .json (o .xml de Codename) del personaje.");
    let def = defs[0];
    if (defs.length > 1) {
        def = await new Promise((ok) => {
            const dlg = stgDialogo("¿Qué personaje?", `<div class="stg-lista-buscar">${defs.map((d, i) => `<button class="stg-btn" data-i="${i}">${escaparHTMLPersonaje(ruta(d.f))}</button>`).join("")}</div>`, [{ t: "Cancelar", fn: () => { ok(null); } }]);
            dlg.querySelectorAll("[data-i]").forEach((b) => (b.onclick = () => { dlg.remove(); ok(defs[+b.dataset.i]); }));
            dlg.querySelector(".stg-x").addEventListener("click", () => ok(null));
        });
        if (!def) return;
    }
    let info;
    try { info = stgLeerDefPersonaje(def.t, def.f.name); } catch (e) { return stgToast("Personaje inválido: " + e.message); }
    const { desc } = info;
    const atlas = /animateatlas/.test(desc.renderType);
    const resto = archivos.filter((f) => f !== def.f);
    const elegidos = [];
    const pedidos = [...new Set([...(desc.imagenes || []), ...desc.animaciones.map((a) => a.assetPath).filter(Boolean)].map((r) => stgSinExt(String(r).replace(/[\\/]+$/, ""))))];
    if (atlas) {
        const anims = resto.filter((f) => /^animation\.json$/i.test(f.name));
        const carpeta = (f) => (ruta(f).split("/").slice(-2, -1)[0] || "").toLowerCase();
        let anim = anims.find((f) => pedidos.includes(carpeta(f))) || anims[0];
        if (!anim) {
            // a veces eligen solo spritemap + png; localizar Animation.json en la misma carpeta si llegó
            const sm = resto.find((f) => /spritemap.*\.json$/i.test(f.name));
            if (sm) {
                const dir0 = ruta(sm).split("/").slice(0, -1).join("/");
                anim = resto.find((f) => /^animation\.json$/i.test(f.name) && ruta(f).split("/").slice(0, -1).join("/") === dir0);
            }
        }
        if (!anim) return stgToast("Este personaje es Animate Atlas: falta su Animation.json (junto a spritemap1.json / spritemap1.png).");
        const dir = ruta(anim).split("/").slice(0, -1).join("/");
        const mismos = resto.filter((f) => ruta(f).split("/").slice(0, -1).join("/") === dir);
        elegidos.push(anim, ...mismos.filter((f) => f !== anim && /\.(json|png|astc|ktx2?)$/i.test(f.name)));
    } else {
        let hojas = resto.filter((f) => /\.(xml|txt)$/i.test(f.name) && pedidos.includes(stgSinExt(f.name)));
        if (!hojas.length) { const todas = resto.filter((f) => /\.(xml|txt)$/i.test(f.name)); hojas = todas.length === 1 || archivos.length < 6 ? todas : []; }
        if (!hojas.length) return stgToast(`Falta el .xml/.txt de ${pedidos.join(", ") || desc.nombre}.`);
        hojas.forEach((h) => {
            const img = resto.find((f) => STG_EXT_IMG.test(f.name) && stgSinExt(f.name) === stgSinExt(h.name));
            if (img) elegidos.push(h, img);
        });
        if (!elegidos.length) return stgToast("Falta la imagen (.png/.astc) del personaje.");
    }
    const pref = STG_PJ_PREF(slot), nuevos = {};
    try {
        nuevos[pref + def.f.name] = def.t;
        for (const f of elegidos) {
            if (STG_EXT_IMG.test(f.name)) nuevos[pref + f.name.replace(/\.[^.]+$/, ".png")] = await stgImagenADataURL(f);
            else nuevos[pref + f.name] = await f.text();
        }
    } catch (e) { return stgToast("No se pudo leer una imagen: " + e.message); }
    const meta = { def: pref + def.f.name, nombre: desc.nombre, formato: desc.formato, fecha: Date.now() };
    const files = stg.stage.files;
    const viejo = stgClon(stg.stage.data.characters[slot].gcdPersonaje || null);
    stgAccion();
    Object.keys(files).filter((k) => k.startsWith(pref)).forEach((k) => delete files[k]);
    Object.assign(files, nuevos);
    stg.stage.data.characters[slot].gcdPersonaje = meta;
    await stgAplicarPersonajes();
    const p = stg.personajes[slot];
    if (!p || !p.custom) {
        Object.keys(files).filter((k) => k.startsWith(pref)).forEach((k) => delete files[k]);
        if (viejo) stg.stage.data.characters[slot].gcdPersonaje = viejo; else delete stg.stage.data.characters[slot].gcdPersonaje;
        await stgAplicarPersonajes(); stgRefrescarTodo(); return;
    }
    stg.ultimoGuardado = false; stgAutoguardar("auto"); stgRefrescarTodo();
    const falt = p.faltantes.length ? ` · sin imagen: ${p.faltantes.slice(0, 4).join(", ")}${p.faltantes.length > 4 ? "…" : ""}` : "";
    stgToast(`${STG_PJ_NOMBRES[slot]}: ${desc.nombre} (${stgNombreFormatoPj(desc.formato)})${falt}`);
}
function stgNombreFormatoPj(f) { return { vslice: "V-Slice", psych: "Psych Engine", codename: "Codename Engine", kade: "Kade Engine" }[f] || f; }
async function stgRestaurarPersonaje(slot) {
    const c = stg.stage.data.characters[slot]; if (!c.gcdPersonaje) return;
    stgAccion();
    const pref = STG_PJ_PREF(slot);
    Object.keys(stg.stage.files).filter((k) => k.startsWith(pref)).forEach((k) => delete stg.stage.files[k]);
    delete c.gcdPersonaje;
    await stgAplicarPersonajes(); stg.ultimoGuardado = false; stgAutoguardar("auto"); stgRefrescarTodo();
    stgToast(`${STG_PJ_NOMBRES[slot]}: personaje por defecto restaurado`);
}
const _stgPintarVentanaR12 = stgPintarVentana;
stgPintarVentana = function (w) {
    _stgPintarVentanaR12(w);
    if (w !== "char" || !stg.sel || !stg.stage) return;
    const body = document.querySelector('.stg-win[data-w="char"] .stg-win-body'); if (!body) return;
    const slot = stg.sel, meta = stg.stage.data.characters[slot].gcdPersonaje, p = stg.personajes[slot];
    const box = document.createElement("div"); box.className = "stg-pj-custom";
    const nombre = meta ? `${meta.nombre} · ${stgNombreFormatoPj(meta.formato)}${p && p.custom ? " · " + (p.tipo === "atlas" ? "Animate Atlas" : p.tipo === "packer" ? "Packer" : "Sparrow") : ""}` : "Por defecto (" + ({ bf: "Boyfriend", dad: "Daddy Dearest", gf: "Girlfriend" }[slot]) + ")";
    box.innerHTML = `<div class="stg-seccion">Personaje de ${STG_PJ_NOMBRES[slot]}</div>
        <p class="stg-pj-actual"><i class="fa-solid fa-user"></i> <span></span></p>
        <small class="stg-pj-ayuda">.json (V-Slice, Psych, Kade) o .xml (Codename) + .png/.astc con .xml (Sparrow), .txt (Packer) o Animation.json + spritemap (Animate Atlas).</small>
        <div class="stg-pj-btns"><button type="button" class="stg-btn" data-pj="archivos"><i class="fa-solid fa-file-import"></i> Elegir archivos</button>
        <button type="button" class="stg-btn" data-pj="carpeta"><i class="fa-solid fa-folder-open"></i> Elegir carpeta</button>
        <button type="button" class="stg-btn" data-pj="restaurar" ${meta ? "" : "disabled"}><i class="fa-solid fa-rotate-left"></i> Restaurar por defecto</button></div>
        <input type="file" class="stg-pj-in-archivos" multiple accept=".json,.xml,.txt,${STG_ACCEPT_IMG}" hidden><input type="file" class="stg-pj-in-carpeta" webkitdirectory directory multiple hidden>`;
    box.querySelector(".stg-pj-actual span").textContent = nombre;
    box.addEventListener("click", (e) => {
        const b = e.target.closest("[data-pj]"); if (!b) return;
        if (b.dataset.pj === "restaurar") return stgRestaurarPersonaje(slot);
        const i = box.querySelector(b.dataset.pj === "carpeta" ? ".stg-pj-in-carpeta" : ".stg-pj-in-archivos"); i.value = ""; i.click();
    });
    box.querySelectorAll("input[type=file]").forEach((i) => (i.onchange = () => { if (i.files.length) stgImportarPersonaje(slot, i.files); }));
    body.appendChild(box);
};

// .fnfs: incluye los archivos de los personajes personalizados.
const _stgEmpaquetarR12 = stgEmpaquetarFNFS;
stgEmpaquetarFNFS = async function () {
    const blob = await _stgEmpaquetarR12();
    const files = stg.stage.files || {}, claves = Object.keys(files).filter((k) => k.startsWith("gcd-pj/"));
    if (!claves.length) return blob;
    const zip = await JSZip.loadAsync(blob);
    claves.forEach((n) => { const v = files[n]; if (v.startsWith("data:")) zip.file(n, v.split(",")[1], { base64: true }); else zip.file(n, v); });
    return zip.generateAsync({ type: "blob", compression: "STORE" });
};

// ---------- Probar Stage a pantalla completa (r12) ----------
const _stgAlternarPruebaR12 = stgAlternarPrueba;
stgAlternarPrueba = function () {
    _stgAlternarPruebaR12();
    const on = !!stg.probando, cont = stgCanvas() && stgCanvas().parentElement;
    document.body.classList.toggle("stg-test-full", on);
    if (cont) cont.classList.toggle("stg-test-lienzo", on);
    let b = document.getElementById("stg-test-stop");
    if (on && !b) {
        b = document.createElement("button"); b.id = "stg-test-stop"; b.type = "button"; b.title = "Detener prueba (Esc)";
        b.innerHTML = '<i class="fa-solid fa-stop"></i> Detener';
        b.onclick = () => { if (stg.probando) stgAlternarPrueba(); };
        document.body.appendChild(b);
    }
    if (b) b.hidden = !on;
    try {
        if (on && !document.fullscreenElement && document.documentElement.requestFullscreen) { stg.fsPrueba = true; document.documentElement.requestFullscreen().catch(() => { stg.fsPrueba = false; }); }
        else if (!on && stg.fsPrueba) { stg.fsPrueba = false; if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); }
    } catch (e) {}
    requestAnimationFrame(() => { stgAjustarCanvas(); stgRefrescarTodo(); });
};
const _stgCamaraTestR12 = stgCamaraTest;
stgCamaraTest = function (t) {
    _stgCamaraTestR12(t);
    const c = stgCanvas();
    stg.cam.zoom = (stg.stage.data.cameraZoom || 1) * Math.max(c.width / 1280, c.height / 720);
};
stgLetterbox = function () {};
window.addEventListener("keydown", (e) => { if (e.key === "Escape" && stg.probando) { e.preventDefault(); stgAlternarPrueba(); } }, true);
window.addEventListener("resize", () => { if (stg.probando) stgAjustarCanvas(); });
document.addEventListener("fullscreenchange", () => { if (stg.probando) requestAnimationFrame(stgAjustarCanvas); });
