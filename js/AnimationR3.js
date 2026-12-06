// V0.8.3 R3 — Animation Editor: Sprite = sprites literales / Animación = poses organizadas, sin panel izquierdo
// (todo a la derecha + Flip X), offset propio por pose, Transparencia (último frame del idle al 40%),
// asignación de animaciones organizada, flujo de importación con detección + carpeta obligatoria, y Archivos > Guardar .json.
Object.assign(ae, { transp: false, spr: 0, zoomSpr: 1 });

// ---------- Sprites literales ----------
function aeSpritesLiterales() {
    const pj = ae.pj; if (!pj) return [];
    if (pj._lit) return pj._lit;
    const out = [];
    if (pj.sparrow && pj.fuentes) pj.fuentes.forEach((f) => { if (f.tipo !== "sparrow") return; const vistos = new Set();
        f.atlas.frames.forEach((fr) => { const k = fr.x + "," + fr.y + "," + fr.w + "," + fr.h; if (vistos.has(k)) return; vistos.add(k);
            out.push({ nombre: fr.nombre.replace(/\.(png|astc)$/i, ""), fuente: f.clave, tipo: "sparrow", f: Object.assign({ img: f.img }, fr) }); }); });
    else if (pj.modelo) pj.modelo.sprites.forEach((s, k) => out.push({ nombre: k, tipo: "pieza", f: s }));
    pj._lit = out; return out;
}
function aeSpriteActual() { const l = aeSpritesLiterales(); return l[Math.min(ae.spr, l.length - 1)] || null; }
function aeTamSprite(s) { if (s.tipo === "sparrow") return { w: s.f.fw, h: s.f.fh }; return s.f.rot ? { w: s.f.h, h: s.f.w } : { w: s.f.w, h: s.f.h }; }
function aeDibujarSprite(ctx, c, s) {
    const t = aeTamSprite(s), fx = ae.flip ? -1 : 1, O = aeOrigen(c), S = ae.zoom * (ae.dpr || 1) * (ae.pj.escala || 1);
    const x = O.x, y = O.y;
    ctx.setTransform(S * fx, 0, 0, S, x, y);
    const f = s.f;
    if (s.tipo === "sparrow") { if (f.rot) { ctx.translate(f.offX, f.offY + f.dh); ctx.rotate(-Math.PI / 2); ctx.drawImage(f.img, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h); } else ctx.drawImage(f.img, f.x, f.y, f.w, f.h, f.offX, f.offY, f.w, f.h); }
    else if (f.rot) { ctx.translate(0, f.w); ctx.rotate(-Math.PI / 2); ctx.drawImage(f.img, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h); }
    else ctx.drawImage(f.img, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h);
    return { x: fx === 1 ? x : x - t.w * S, y, w: t.w * S, h: t.h * S };
}
// Origen fijo (0,0) como el Animation Editor de V-Slice: frame + offset de la pose, sin ajustarse a ninguna caja
function aeOrigen(c) { const Z = ae.zoom * (ae.dpr || 1); return { x: c.width / 2 + (ae.pos.x - ae.cam.x) * Z, y: c.height / 2 + (ae.pos.y - ae.cam.y) * Z }; }
aeMatriz = function (c, pj, a) {
    const S = ae.zoom * (ae.dpr || 1) * (pj.escala || 1), off = (a && a.offsets) || [0, 0], fx = ae.flip ? -1 : 1, O = aeOrigen(c), b = aeBoundsRef(pj);
    const x0 = O.x - off[0] * S * fx, y0 = O.y - off[1] * S;
    const xa = x0 + fx * b.minX * S, xb = x0 + fx * b.maxX * S;
    return { m: [S * fx, 0, 0, S, x0, y0], caja: { x: Math.min(xa, xb), y: y0 + b.minY * S, w: Math.abs(xb - xa), h: (b.maxY - b.minY) * S } };
};

// ---------- Dibujo ----------
aeBucle = function (t) {
    if (!ae.abierto) return;
    const c = document.getElementById("ae-canvas"), ctx = c.getContext("2d"), claro = ae.tema === "light", Z = ae.zoom * (ae.dpr || 1), d = ae.dpr || 1;
    const modoAnim = ae.tipo === "animacion", a = aeAnimActual();
    if (modoAnim && a && ae.play && a.frames.length) { const n = Math.floor((t - ae.t0) / 1000 * (a.fps || 24)); ae.frame = a.loop === false ? n % a.frames.length : n % a.frames.length; }
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
    const tmA = window.GCDTemasEd ? GCDTemasEd.canvas("anim") : null; // pg30: tema / checkerboard personalizados
    if (tmA) GCDTemasEd.fondoAnim(ctx, c, tmA, 32 * Z, c.width / 2 - ae.cam.x * Z, c.height / 2 - ae.cam.y * Z);
    else { ctx.fillStyle = claro ? "#e9ebee" : "#1b1d21"; ctx.fillRect(0, 0, c.width, c.height); }
    const g = 32 * Z; if (!tmA && g > 4) { ctx.fillStyle = claro ? "#dcdfe3" : "#22252a";
        const x0 = ((c.width / 2 - ae.cam.x * Z) % (g * 2) + g * 2) % (g * 2) - g * 2, y0 = ((c.height / 2 - ae.cam.y * Z) % (g * 2) + g * 2) % (g * 2) - g * 2;
        for (let y = y0, r = 0; y < c.height; y += g, r++) for (let x = x0 + (r % 2 ? g : 0); x < c.width; x += g * 2) ctx.fillRect(x, y, g, g); }
    ctx.strokeStyle = claro ? "rgba(90,96,106,.25)" : "rgba(170,176,186,.18)"; ctx.beginPath();
    ctx.moveTo(c.width / 2 - ae.cam.x * Z, 0); ctx.lineTo(c.width / 2 - ae.cam.x * Z, c.height); ctx.moveTo(0, c.height / 2 - ae.cam.y * Z); ctx.lineTo(c.width, c.height / 2 - ae.cam.y * Z); ctx.stroke();
    let etiqueta = "";
    if (ae.pj && !modoAnim) { const s = aeSpriteActual(); if (s) { ae.caja = aeDibujarSprite(ctx, c, s); etiqueta = `${s.nombre} · ${ae.spr + 1}/${aeSpritesLiterales().length}`; } }
    else if (ae.pj && a) {
        const idle = ae.pj.anims.idle;
        if (ae.transp && idle && idle !== a && idle.frames.length) { ctx.globalAlpha = 0.4; aeDibujarFrame(ctx, ae.pj, idle, idle.frames.length - 1, aeMatriz(c, ae.pj, idle).m); ctx.globalAlpha = 1; }
        const { m, caja } = aeMatriz(c, ae.pj, a); ae.caja = caja; aeDibujarFrame(ctx, ae.pj, a, ae.frame, m);
        etiqueta = `${ae.anim} · frame ${ae.frame + 1}/${a.frames.length} · offset [${(a.offsets || [0, 0]).join(", ")}]`;
    }
    if (ae.caja && etiqueta) { const k = ae.caja; ctx.setTransform(1, 0, 0, 1, 0, 0);
        const O = aeOrigen(c); ctx.strokeStyle = "#e05a5a"; ctx.lineWidth = 2 * d; ctx.beginPath(); ctx.moveTo(O.x - 9 * d, O.y); ctx.lineTo(O.x + 9 * d, O.y); ctx.moveTo(O.x, O.y - 9 * d); ctx.lineTo(O.x, O.y + 9 * d); ctx.stroke(); ctx.lineWidth = 1;
        ctx.fillStyle = claro ? "#3d4148" : "#e2e5ea"; ctx.font = `${12 * d}px sans-serif`; ctx.fillText(etiqueta + "  ·  origen 0,0", 12 * d, 22 * d); }
    aeSyncControles();
    ae.raf = requestAnimationFrame(aeBucle);
};

// ---------- Panel derecho: lista + controles (sin panel izquierdo) ----------
aePintarLado = function () { aePintarControles(); };
aePintarMini = function () {
    const tb = document.getElementById("ae-tipo"), lista = document.getElementById("ae-lista-mini"), nota = document.getElementById("ae-sprites-nota"), tit = document.getElementById("ae-lista-tit");
    const anim = ae.tipo === "animacion";
    tb.innerHTML = anim ? `<i class="fa-solid fa-person-running"></i> Animación` : `<i class="fa-solid fa-image"></i> Sprite`; tb.classList.toggle("on", anim);
    lista.innerHTML = ""; if (!ae.pj) return;
    if (anim) { tit.textContent = `Animaciones (${Object.keys(ae.pj.anims).length}):`;
        Object.keys(ae.pj.anims).forEach((k) => { const a = ae.pj.anims[k], b = document.createElement("button"), o = a.offsets || [0, 0];
            b.className = "ae-item" + (k === ae.anim ? " on" : ""); b.innerHTML = `<span>${aeEsc(k)}</span><small>${a.frames.length} fr · [${o[0]}, ${o[1]}]</small>`;
            b.onclick = () => { ae.anim = k; ae.frame = 0; ae.play = true; ae.t0 = performance.now(); aePintarMini(); aePintarControles(); }; lista.appendChild(b); }); }
    else { const l = aeSpritesLiterales(); tit.textContent = `Sprites (${l.length}):`;
        const frag = document.createDocumentFragment();
        l.forEach((s, i) => { const b = document.createElement("button"); b.className = "ae-item" + (i === ae.spr ? " on" : ""); b.textContent = s.nombre;
            b.onclick = () => { ae.spr = i; ae.sprite = s.nombre; lista.querySelectorAll(".on").forEach((x) => x.classList.remove("on")); b.classList.add("on"); aePintarControles(); }; frag.appendChild(b); });
        lista.appendChild(frag); }
    nota.textContent = anim ? "Cada pose tiene su propio offset: arrástrala o usa las flechas. Shift = moverse en el entorno, Ctrl = cámara." : "Sprites sueltos tal como están en el atlas (sin organizar en animaciones).";
    document.getElementById("ae-mini").classList.remove("ae-off");
    const on = lista.querySelector(".on"); if (on) on.scrollIntoView({ block: "nearest" });
};
function aePintarControles() {
    const cont = document.getElementById("ae-controles"); if (!cont) return;
    const anim = ae.tipo === "animacion", a = aeAnimActual();
    cont.innerHTML = `<b>Opciones:</b>
      ${anim ? `<div class="ae-fila"><button class="ae-btn" data-c="prev" title="Frame anterior"><i class="fa-solid fa-backward-step"></i></button><button class="ae-btn ae-main" data-c="play"><i class="fa-solid ${ae.play ? "fa-pause" : "fa-play"}"></i> ${ae.play ? "Pausar" : "Reproducir"}</button><button class="ae-btn" data-c="next" title="Frame siguiente"><i class="fa-solid fa-forward-step"></i></button></div>
      <div class="ae-off-pose"><span>Offset de <b>${aeEsc(ae.anim)}</b></span><label>X <input type="number" id="ae-ox" value="${a ? (a.offsets || [0, 0])[0] : 0}"></label><label>Y <input type="number" id="ae-oy" value="${a ? (a.offsets || [0, 0])[1] : 0}"></label><button class="ae-btn" data-c="off0" title="Offset a 0"><i class="fa-solid fa-rotate-left"></i></button></div>
      <button class="ae-btn ae-ancho ${ae.transp ? "on" : ""}" data-c="transp" title="Muestra el último frame del idle al 40% debajo de las otras poses"><i class="fa-solid fa-clone"></i> Transparencia ${ae.transp ? "(activada)" : ""}</button>` :
      `<div class="ae-fila"><button class="ae-btn" data-c="sprev"><i class="fa-solid fa-chevron-left"></i></button><span class="ae-info">Sprite ${ae.spr + 1} / ${aeSpritesLiterales().length}</span><button class="ae-btn" data-c="snext"><i class="fa-solid fa-chevron-right"></i></button></div>`}
      <div class="ae-fila"><button class="ae-btn ${ae.flip ? "on" : ""}" data-c="flip" style="flex:1"><i class="fa-solid fa-left-right"></i> Flip X</button><button class="ae-btn" data-c="zmenos"><i class="fa-solid fa-magnifying-glass-minus"></i></button><span class="ae-info" id="ae-zoom" style="flex:none;min-width:44px">${Math.round(ae.zoom * 100)}%</span><button class="ae-btn" data-c="zmas"><i class="fa-solid fa-magnifying-glass-plus"></i></button><button class="ae-btn" data-c="centrar" title="Centrar (R)"><i class="fa-solid fa-expand"></i></button></div>`;
    cont.querySelectorAll("[data-c]").forEach((b) => b.onclick = () => {
        const o = b.dataset.c, a2 = aeAnimActual(), m = a2 ? a2.frames.length : 1, nl = aeSpritesLiterales().length || 1;
        if (o === "play") { ae.play = !ae.play; ae.t0 = performance.now() - ae.frame * 1000 / ((a2 && a2.fps) || 24); }
        if (o === "prev") { ae.play = false; ae.frame = (ae.frame - 1 + m) % m; }
        if (o === "next") { ae.play = false; ae.frame = (ae.frame + 1) % m; }
        if (o === "sprev" || o === "snext") { ae.spr = (ae.spr + (o === "snext" ? 1 : -1) + nl) % nl; aePintarMini(); }
        if (o === "off0" && a2) { a2.offsets = [0, 0]; aePintarMini(); }
        if (o === "transp") ae.transp = !ae.transp;
        if (o === "flip") ae.flip = !ae.flip;
        const zk = "zoom";
        if (o === "zmas") ae[zk] = Math.min(6, ae[zk] * 1.2);
        if (o === "zmenos") ae[zk] = Math.max(0.1, ae[zk] / 1.2);
        if (o === "centrar") aeEncuadrar();
        aePintarControles();
    });
    const ox = document.getElementById("ae-ox"), oy = document.getElementById("ae-oy");
    if (ox) [ox, oy].forEach((inp) => inp.oninput = () => { const a3 = aeAnimActual(); if (a3) a3.offsets = [+ox.value || 0, +oy.value || 0]; });
    if (ox) [ox, oy].forEach((inp) => inp.onchange = () => aePintarMini());
}
function aeSyncControles() {
    const z = document.getElementById("ae-zoom"); if (z) z.textContent = Math.round(ae.zoom * 100) + "%";
    const a = aeAnimActual(), ox = document.getElementById("ae-ox"), oy = document.getElementById("ae-oy");
    if (a && ox && document.activeElement !== ox && document.activeElement !== oy) { const o = a.offsets || [0, 0]; if (+ox.value !== o[0]) ox.value = o[0]; if (+oy.value !== o[1]) oy.value = o[1]; }
}
// Encuadre en modo Sprite
const _aeEncuadrarR2 = aeEncuadrar;
aeEncuadrar = function () { _aeEncuadrarR2(); ae.zoomSpr = 1; if (!ae.pj) return; const b = aeBoundsRef(ae.pj), e = ae.pj.escala || 1;
    ae.cam = { x: ae.pos.x + (b.minX + b.maxX) / 2 * e + 150 / ae.zoom, y: ae.pos.y + (b.minY + b.maxY) / 2 * e }; };

// ---------- Importación: detección, elegir sprites, carpeta obligatoria ----------
const AE_FMT_NOMBRE = { sparrow: "Sparrow", multisparrow: "MultiSparrow", atlas: "Animate Atlas (spritemaps)" };
function aeDetectarFormato(r) {
    const nsp = r.fuentes.filter((f) => f.tipo === "sparrow").length, nat = r.fuentes.filter((f) => f.tipo === "atlas").length;
    if (nat) return "atlas"; if (nsp > 1 || (r.charJson && /multi/i.test(r.charJson.renderType || ""))) return "multisparrow"; if (nsp === 1) return "sparrow"; return null;
}
aeImpProcesar = async function (files, opts) {
    opts = opts || {};
    if (opts.agregar && aeImp.archivos.length) { const ya = new Set(aeImp.archivos.map((f) => f.name + f.size)); files = aeImp.archivos.concat(files.filter((f) => !ya.has(f.name + f.size))); }
    aeImp.archivos = files; aeImp.desdeCarpeta = !!opts.carpeta || (files[0] && !!files[0].webkitRelativePath);
    const log = document.getElementById("ae-imp-log"); log.innerHTML = "<span>Leyendo archivos…</span>";
    const r = await aeClasificar(files);
    aeImp.todas = r.fuentes; aeImp.json = r.charJson; aeImp.log = r.log;
    aeImp.detectado = aeDetectarFormato(r);
    if (aeImp.formato !== "auto" && aeImp.detectado && aeImp.formato !== aeImp.detectado) r.log.push(["mal", `Elegiste ${AE_FMT_NOMBRE[aeImp.formato]}, pero los archivos parecen ${AE_FMT_NOMBRE[aeImp.detectado]}.`]);
    aeImp.requiereCarpeta = (aeImp.detectado === "atlas" || aeImp.detectado === "multisparrow" || aeImp.formato === "atlas" || aeImp.formato === "multisparrow") && !aeImp.desdeCarpeta;
    aeImp.usar = Object.fromEntries(r.fuentes.map((f) => [f.clave, true]));
    const carpeta = files[0] && files[0].webkitRelativePath ? files[0].webkitRelativePath.split("/")[0] : (r.fuentes[0] ? r.fuentes[0].clave : "mi-personaje");
    document.getElementById("ae-imp-nombre").value = (r.charJson && r.charJson.name) || carpeta.toLowerCase().replace(/\s+/g, "-");
    if (r.charJson && r.charJson.scale) document.getElementById("ae-imp-escala").value = r.charJson.scale;
    aeImpRefrescarFuentes(true);
};
function aeImpRefrescarFuentes(reasignar) {
    aeImp.fuentes = (aeImp.todas || []).filter((f) => aeImp.usar[f.clave]); aeImp.pref = aePrefijos(aeImp.fuentes);
    const log = document.getElementById("ae-imp-log"), det = aeImp.detectado;
    log.innerHTML = (aeImp.log || []).map(([c, t]) => `<span class="${c}">${c === "ok" ? "✔" : "✖"} ${aeEsc(t)}</span>`).join("");
    const est = document.getElementById("ae-imp-estado");
    est.className = "ae-imp-estado " + (!det ? "mal" : aeImp.requiereCarpeta ? "aviso" : "ok");
    est.innerHTML = !det ? `<i class="fa-solid fa-circle-xmark"></i> No se detectó ningún sprite válido. Elige la imagen (.png/.astc) y su .xml, o los .json de Animate.`
        : aeImp.requiereCarpeta ? `<i class="fa-solid fa-folder-open"></i> Detectado: <b>${AE_FMT_NOMBRE[det]}</b>. Este formato usa varios archivos: <b>selecciona la carpeta</b> donde están esos sprites. <button class="ae-btn ae-main" data-i2="carpeta"><i class="fa-solid fa-folder-open"></i> Seleccionar carpeta</button>`
        : `<i class="fa-solid fa-circle-check"></i> Detectado: <b>${AE_FMT_NOMBRE[det]}</b>${aeImp.desdeCarpeta ? " (desde carpeta)" : ""}. ${det === "sparrow" ? "¿Es MultiSparrow o Animate Atlas? Agrega más sprites y se vuelve a detectar." : ""}`;
    const b2 = est.querySelector('[data-i2="carpeta"]'); if (b2) b2.onclick = () => { const i = document.getElementById("ae-imp-carpeta"); i.value = ""; i.click(); };
    const fl = document.getElementById("ae-imp-fuentes");
    fl.innerHTML = (aeImp.todas || []).map((f) => `<label class="ae-fuente"><input type="checkbox" data-k="${aeEsc(f.clave)}" ${aeImp.usar[f.clave] ? "checked" : ""}>
        <i class="fa-solid ${f.tipo === "atlas" ? "fa-shapes" : "fa-image"}"></i> <b>${aeEsc(f.clave)}</b> <small>${f.tipo === "atlas" ? `Animate Atlas · ${f.smaps.length} spritemap · ${f.modelo.sprites.size} piezas` : `Sparrow · ${f.atlas.frames.length} sprites`}</small></label>`).join("") || "<small>Sin sprites todavía.</small>";
    fl.querySelectorAll("input").forEach((i) => i.onchange = () => { aeImp.usar[i.dataset.k] = i.checked; aeImpRefrescarFuentes(true); });
    if (reasignar) aeImp.filas = aeFilasIniciales(aeImp.pref, aeImp.json);
    aeImpPintarFilas();
    const ap = document.querySelectorAll('#ae-modal-imp [data-i="aplicar"], #ae-modal-imp [data-i="exportar"]'); ap.forEach((b) => b.disabled = !det || aeImp.requiereCarpeta || !aeImp.fuentes.length);
}
const _aeAbrirImportarR2 = aeAbrirImportar;
aeAbrirImportar = function () {
    _aeAbrirImportarR2();
    const m = document.getElementById("ae-modal-imp"); if (m.dataset.r3) return; m.dataset.r3 = "1";
    const body = m.querySelector(".ae-modal-body"), campos = body.querySelectorAll(":scope > .ae-campo");
    // Paso 2: archivos sueltos / agregar más / carpeta + estado de detección + elegir sprites
    campos[1].innerHTML = `<b>2. Archivos</b><small>Elige la imagen y su .xml (o los .json de Animate). Si se detecta MultiSparrow o Animate Atlas se pedirá la carpeta.</small>
      <div class="ae-fila"><button class="ae-btn" data-i="archivos"><i class="fa-solid fa-file"></i> Elegir archivos</button><button class="ae-btn" data-i="mas"><i class="fa-solid fa-plus"></i> Agregar más sprites</button><button class="ae-btn" data-i="carpeta"><i class="fa-solid fa-folder-open"></i> Elegir carpeta</button></div>
      <input type="file" id="ae-imp-archivos" multiple accept=".png,.astc,.ktx,.ktx2,.xml,.json,.jpg,.jpeg,.webp" hidden><input type="file" id="ae-imp-mas" multiple accept=".png,.astc,.ktx,.ktx2,.xml,.json" hidden><input type="file" id="ae-imp-carpeta" webkitdirectory multiple hidden>
      <div class="ae-imp-estado" id="ae-imp-estado"><i class="fa-solid fa-circle-info"></i> Todavía no elegiste archivos.</div>
      <details class="ae-detalle"><summary>Archivos leídos</summary><div class="ae-archivos-lista" id="ae-imp-log"></div></details>
      <div class="ae-campo"><b>Sprites detectados</b><small>Marca los que quieres usar.</small><div class="ae-imp-fuentes" id="ae-imp-fuentes"><small>Sin sprites todavía.</small></div></div>`;
    const elegir = (id) => () => { const i = document.getElementById(id); i.value = ""; i.click(); };
    campos[1].querySelector('[data-i="archivos"]').onclick = elegir("ae-imp-archivos"); campos[1].querySelector('[data-i="mas"]').onclick = elegir("ae-imp-mas"); campos[1].querySelector('[data-i="carpeta"]').onclick = elegir("ae-imp-carpeta");
    document.getElementById("ae-imp-archivos").onchange = (e) => aeImpProcesar([...e.target.files]);
    document.getElementById("ae-imp-mas").onchange = (e) => aeImpProcesar([...e.target.files], { agregar: true });
    document.getElementById("ae-imp-carpeta").onchange = (e) => aeImpProcesar([...e.target.files], { carpeta: true });
    campos[0].querySelector("b").textContent = "1. Formato (opcional, se detecta solo)";
    campos[3].querySelector("small").textContent = "Cada fila es una pose de V-Slice: escribe su prefijo (Sparrow) o etiqueta/símbolo (Animate Atlas); cuenta los frames cuyo nombre empieza con lo que escribas. La lista es solo una ayuda.";
    m.querySelectorAll("[data-f]").forEach((b) => b.onclick = () => { aeImp.formato = b.dataset.f; aeImpPintar(); if (aeImp.archivos.length) aeImpProcesar(aeImp.archivos, { carpeta: aeImp.desdeCarpeta }); });
    m.querySelector('[data-i="exportar"]').onclick = async () => { if (await aeImpAplicar()) aeGuardarJson(); };
    m.querySelector('[data-i="exportar"]').innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Aplicar y guardar .json';
    m.querySelector(".ae-asig thead").innerHTML = "<tr><th>Pose</th><th>Prefijo / etiqueta</th><th>Estado</th><th>FPS</th><th>Loop</th><th>Offset X</th><th>Offset Y</th><th>Índices</th><th></th></tr>";
    aeImpPintarFilas();
};
function aeFramesFila(f) {
    const fu = (aeImp.fuentes || []).find((z) => z.clave === f.fuente) || (aeImp.fuentes || [])[0]; if (!fu || !f.prefijo) return 0;
    if (fu.tipo === "sparrow") return fu.atlas.frames.filter((z) => z.nombre.startsWith(f.prefijo)).length;
    const b = atlasBuscarAnimacion(fu.modelo, { prefijo: f.prefijo, indices: [], animType: f.tipo === "symbol" ? "symbol" : "framelabel" }); return b ? b.frames.length : 0;
}
aeImpPintarFilas = function () {
    const tb = document.getElementById("ae-imp-filas"); if (!tb) return; const pref = aeImp.pref || [];
    const ops = (f) => `<option value="">— sin asignar —</option>` + pref.map((p, i) => `<option value="${i}" ${p.prefijo === f.prefijo && (!f.fuente || p.fuente === f.fuente) ? "selected" : ""}>${aeEsc(p.prefijo)}${p.tipo === "symbol" ? " [símbolo]" : p.tipo === "framelabel" ? " [etiqueta]" : ""}${(aeImp.fuentes || []).length > 1 ? " · " + aeEsc(p.fuente) : ""}</option>`).join("");
    const grupo = (n) => /miss/i.test(n) ? "Fallos (miss)" : /^(idle|dance(left|right)|sing(left|down|up|right))$/i.test(n) ? "Básicas" : "Extras";
    const orden = ["Básicas", "Fallos (miss)", "Extras"]; let html = "";
    orden.forEach((g) => { const idx = aeImp.filas.map((f, i) => [f, i]).filter(([f]) => grupo(f.nombre) === g); if (!idx.length) return;
        html += `<tr class="ae-grupo"><td colspan="9">${g} <small>${idx.filter(([f]) => f.prefijo).length}/${idx.length} asignadas</small></td></tr>`;
        idx.forEach(([f, i]) => { const n = aeFramesFila(f);
            html += `<tr class="${f.prefijo ? "" : "vacia"}" data-r="${i}"><td><input class="nom" type="text" value="${aeEsc(f.nombre)}"></td><td><select>${ops(f)}</select></td>
              <td class="estado">${f.prefijo ? (n ? `<span class="ok">✔ ${n} frames</span>` : `<span class="mal">✖ 0 frames</span>`) : "—"}</td>
              <td><input type="number" class="fps" value="${f.fps}" min="1" max="120"></td><td><input type="checkbox" class="loop" ${f.loop ? "checked" : ""}></td>
              <td><input type="number" class="ox" value="${f.off[0]}"></td><td><input type="number" class="oy" value="${f.off[1]}"></td><td><input type="text" class="ind" value="${aeEsc(f.indices)}" placeholder="todos" style="width:64px"></td>
              <td><button class="ae-btn" title="Quitar"><i class="fa-solid fa-trash"></i></button></td></tr>`; }); });
    tb.innerHTML = html || `<tr><td colspan="9"><small>Elige archivos para ver las poses.</small></td></tr>`;
    tb.querySelectorAll("tr[data-r]").forEach((tr) => { tr.querySelector("button").onclick = () => { aeImpLeerFilas(); aeImp.filas.splice(+tr.dataset.r, 1); aeImpPintarFilas(); };
        tr.querySelector("select").onchange = () => { aeImpLeerFilas(); aeImpPintarFilas(); }; tr.querySelector(".nom").onchange = () => { aeImpLeerFilas(); aeImpPintarFilas(); }; });
};
aeImpLeerFilas = function () {
    const pref = aeImp.pref || [];
    aeImp.filas = [...document.querySelectorAll("#ae-imp-filas tr[data-r]")].sort((x, y) => x.dataset.r - y.dataset.r).map((tr) => { const p = pref[tr.querySelector("select").value];
        return { nombre: tr.querySelector(".nom").value.trim(), prefijo: p ? p.prefijo : "", fuente: p ? p.fuente : "", tipo: p ? p.tipo : "", fps: +tr.querySelector(".fps").value || 24,
            loop: tr.querySelector(".loop").checked, off: [+tr.querySelector(".ox").value || 0, +tr.querySelector(".oy").value || 0], indices: tr.querySelector(".ind").value.trim() }; });
};
const _aeImpAplicarR2 = aeImpAplicar;
aeImpAplicar = async function () {
    if (aeImp.requiereCarpeta) { aeToast("Este formato necesita que selecciones la carpeta de los sprites."); return false; }
    const ok = await _aeImpAplicarR2(); if (ok) { ae.pj._lit = null; ae.spr = 0; aePintarMini(); aePintarControles(); } return ok;
};

// ---------- Archivos > Guardar .json (pide el nombre) ----------
function aeGuardarJson() {
    if (!ae.pj) return aeToast("No hay personaje cargado.");
    let m = document.getElementById("ae-modal-json");
    if (!m) { m = document.createElement("div"); m.id = "ae-modal-json"; m.className = "ae-modal"; m.hidden = true;
        m.innerHTML = `<div class="ae-modal-caja" style="width:min(420px,calc(100% - 24px))"><div class="ae-modal-head"><span><i class="fa-solid fa-floppy-disk"></i> Guardar .json</span><button class="ae-mini-min" data-j="no"><i class="fa-solid fa-xmark"></i></button></div>
          <div class="ae-modal-body"><label class="ae-campo"><b>¿Cómo quieres que se llame el .json?</b><div class="ae-fila"><input type="text" id="ae-json-nombre" style="flex:1"><span>.json</span></div>
          <small>Se guarda en formato <b>characters</b> de V-Slice (data/characters/), listo para tu mod de FNF.</small></label></div>
          <div class="ae-modal-pie"><button class="ae-btn" data-j="no">Cancelar</button><button class="ae-btn ae-main" data-j="si"><i class="fa-solid fa-download"></i> Guardar</button></div></div>`;
        document.getElementById("anim-editor").appendChild(m);
        m.querySelectorAll('[data-j="no"]').forEach((b) => b.onclick = () => { m.hidden = true; });
        const go = () => { const n = document.getElementById("ae-json-nombre").value.trim().replace(/\.json$/i, "").replace(/[\\/:*?"<>|]+/g, "-");
            if (!n) return aeToast("Escribe un nombre para el .json."); m.hidden = true;
            const j = aeJsonVSlice(); j.name = j.name || n;
            const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(j, null, 2)], { type: "application/json" })); a.download = n + ".json";
            document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); aeToast("Guardado " + n + ".json (V-Slice characters)."); };
        m.querySelector('[data-j="si"]').onclick = go; document.getElementById("ae-json-nombre").onkeydown = (e) => { if (e.key === "Enter") go(); };
    }
    document.getElementById("ae-json-nombre").value = (ae.pj.crudo ? ae.pj.crudo.nombre : ae.pj.nombre) || "personaje";
    m.hidden = false; setTimeout(() => document.getElementById("ae-json-nombre").select(), 0);
}
aeExportarJson = aeGuardarJson;

// ---------- Cableado ----------
(function aeR3Init() {
    const ini = () => {
        const ed = document.getElementById("anim-editor"); if (!ed) return;
        const acc = { guardar: aeGuardarJson, archivar: () => aeArchivar(), salir: () => aeSalir(), importar: () => aeAbrirImportar() };
        ed.querySelectorAll("[data-ae]").forEach((b) => b.onclick = () => { ed.querySelectorAll(".ae-menu.open").forEach((x) => x.classList.remove("open")); acc[b.dataset.ae](); });
        document.getElementById("ae-btn-importar").onclick = () => aeAbrirImportar();
        document.getElementById("ae-tipo").onclick = () => { ae.tipo = ae.tipo === "sprite" ? "animacion" : "sprite"; ae.play = ae.tipo === "animacion"; ae.t0 = performance.now(); aePintarMini(); aePintarControles(); aeEncuadrar(); };
        ed.classList.remove("ae-con-lado");
        // Escape cierra los modales del editor
        document.addEventListener("keydown", (e) => { if (e.key === "Escape") ed.querySelectorAll(".ae-modal").forEach((x) => x.hidden = true); });
        // Flechas en modo Sprite cambian de sprite
        document.addEventListener("keydown", (e) => { if (!ae.abierto || ae.tipo === "animacion" || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName || "") || [...ed.querySelectorAll(".ae-modal")].some((x) => !x.hidden)) return;
            const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); e.stopImmediatePropagation();
            const n = aeSpritesLiterales().length || 1; ae.spr = (ae.spr + d + n) % n; aePintarMini(); aePintarControles(); }, true);
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ini); else ini();
})();
