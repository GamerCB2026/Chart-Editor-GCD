// V0.8.3 — Animation Editor (primera UI). Interfaz gris propia, tema claro/oscuro.
// Muestra los sprites de BF (atlas embebido de StageDefaults), opciones al lado y una mini ventana fija (solo minimizar).
const ae = { abierto: false, pj: null, anim: "idle", frame: 0, play: true, zoom: 1, flip: false, tipo: "sprite", sprite: "", t0: 0, ultimo: 0, tema: null, raf: 0 };
const AE_TEMA_KEY = "gcd_anim_tema";

// ---------- IndexedDB (archivados) ----------
function aeDB() {
    return new Promise((res, rej) => { const r = indexedDB.open("GCDAnimEditor", 1);
        r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains("archivados")) r.result.createObjectStore("archivados", { keyPath: "id" }); };
        r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}
async function aeDBop(modo, fn) {
    const db = await aeDB();
    return new Promise((res, rej) => { const tx = db.transaction("archivados", modo); const q = fn(tx.objectStore("archivados")); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
}
const aeListar = () => aeDBop("readonly", (s) => s.getAll());

function aeToast(t) { if (typeof stgToast === "function") return stgToast(t); alert(t); }

// ---------- Abrir / cerrar ----------
async function aeAbrir(reg) {
    const ed = document.getElementById("anim-editor"); if (!ed) return;
    ed.classList.remove("hidden"); document.body.classList.add("anim-editor-abierto");
    ae.abierto = true; ae.reg = reg || null; ae.id = reg ? reg.id : "anim_" + Date.now();
    ae.tema = localStorage.getItem(AE_TEMA_KEY) || (document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark");
    if (reg) Object.assign(ae, { anim: reg.anim || "idle", tipo: reg.tipo || "sprite", flip: !!reg.flip, zoom: reg.zoom || 1, sprite: reg.sprite || "" });
    else Object.assign(ae, { anim: "idle", tipo: "sprite", flip: false, zoom: 1, sprite: "" });
    ae.frame = 0; ae.play = true;
    document.getElementById("ae-nombre").textContent = reg ? "Animation Editor · " + reg.nombre : "Animation Editor · BF";
    aeAplicarTema(); aeAjustar();
    const carg = document.getElementById("ae-cargando"); carg.hidden = !!ae.pj;
    if (!ae.pj) {
        try { ae.pj = await stgCargarPersonaje("bf"); } catch (e) { console.warn(e); carg.textContent = "No se pudieron cargar los sprites de BF."; return; }
        carg.hidden = true;
    }
    aePintarLado(); aePintarMini(); aeEncuadrar();
    cancelAnimationFrame(ae.raf); ae.t0 = performance.now(); ae.raf = requestAnimationFrame(aeBucle);
}
function aeSalir() {
    ae.abierto = false; cancelAnimationFrame(ae.raf);
    document.getElementById("anim-editor").classList.add("hidden"); document.body.classList.remove("anim-editor-abierto");
    if (typeof switchTab === "function") switchTab("anim");
    aeRenderProyectos();
}

// ---------- Archivar ----------
async function aeImagenDataURL() {
    const sp = ae.pj && ae.pj.modelo && ae.pj.modelo.sprites && ae.pj.modelo.sprites.values().next().value, img = sp && sp.img;
    try {
        const src = img && img.src; if (!src) return null;
        const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight;
        c.getContext("2d").drawImage(img, 0, 0); return c.toDataURL("image/png");
    } catch (e) { return null; } // file:// bloquea leer el PNG: queda como referencia al asset de BF
}
async function aeArchivar() {
    if (!ae.pj) return aeToast("Espera a que carguen los sprites.");
    const emb = (window.GCD_STAGE_DEFAULTS || {}).bf || {};
    const reg = { id: ae.id, nombre: "BF · " + (ae.tipo === "animacion" ? "Animación" : "Sprite") + " (" + ae.anim + ")", fecha: Date.now(),
        personaje: "bf", tipo: ae.tipo, anim: ae.anim, sprite: ae.sprite, flip: ae.flip, zoom: ae.zoom,
        datos: ae.pj.datos, animacion: emb.anim || null, spritemap: emb.smap || null,
        imagen: await aeImagenDataURL(), imagenRuta: "Assets/characters/bf/spritemap1.png",
        animaciones: Object.keys(ae.pj.anims) };
    try { await aeDBop("readwrite", (s) => s.put(reg)); } catch (e) { return aeToast("No se pudo archivar: " + (e.message || e)); }
    ae.reg = reg; document.getElementById("ae-nombre").textContent = "Animation Editor · " + reg.nombre;
    aeToast("Archivado en el navegador: " + reg.nombre); aeRenderProyectos();
}
async function aeRenderProyectos() {
    const grid = document.getElementById("lista-anim-grid"); if (!grid) return;
    let lista = []; try { lista = await aeListar(); } catch (e) { return; }
    grid.querySelectorAll(".ae-proj").forEach((n) => n.remove());
    lista.sort((a, b) => b.fecha - a.fecha).forEach((r) => {
        const c = document.createElement("div"); c.className = "folder-card ae-proj";
        c.innerHTML = `<button class="delete-project-btn" title="Eliminar"><i class="fa-solid fa-trash"></i></button><i class="fa-solid fa-person-running folder-icon"></i><h3></h3><small></small>`;
        c.querySelector("h3").textContent = r.nombre; c.querySelector("small").textContent = new Date(r.fecha).toLocaleString();
        c.onclick = () => aeAbrir(r);
        c.querySelector(".delete-project-btn").onclick = async (e) => { e.stopPropagation();
            const ok = typeof gcdConfirmar === "function" ? await gcdConfirmar(`¿Eliminar "${r.nombre}"?`, "Eliminar", "Eliminar") : confirm("¿Eliminar?");
            if (ok) { await aeDBop("readwrite", (s) => s.delete(r.id)); aeRenderProyectos(); } };
        grid.appendChild(c);
    });
    const h = document.querySelector(".ae-empty-hint"); if (h) h.hidden = lista.length > 0;
}

// ---------- Tema ----------
function aeAplicarTema() {
    const ed = document.getElementById("anim-editor"); ed.classList.toggle("ae-claro", ae.tema === "light");
    ed.querySelectorAll("[data-ae-tema]").forEach((b) => b.classList.toggle("on", b.dataset.aeTema === ae.tema));
}

// ---------- Panel lateral ----------
function aeAnimActual() { return ae.pj && (ae.pj.anims[ae.anim] || ae.pj.anims.idle || Object.values(ae.pj.anims)[0]); }
function aePintarLado() {
    const lado = document.getElementById("ae-lado"); if (!ae.pj) return;
    const a = aeAnimActual(), n = a ? a.frames.length : 0;
    lado.innerHTML = `<div class="ae-sec"><div class="ae-tit"><i class="fa-solid fa-film"></i> Animaciones</div><div class="ae-lista"></div></div>
      <div class="ae-sec"><div class="ae-tit"><i class="fa-solid fa-sliders"></i> Opciones del sprite</div>
        <div class="ae-fila"><button class="ae-btn" data-o="prev" title="Frame anterior"><i class="fa-solid fa-backward-step"></i></button><button class="ae-btn ae-main" data-o="play"><i class="fa-solid ${ae.play ? "fa-pause" : "fa-play"}"></i> ${ae.play ? "Pausar" : "Reproducir"}</button><button class="ae-btn" data-o="next" title="Frame siguiente"><i class="fa-solid fa-forward-step"></i></button></div>
        <div class="ae-info">Frame <b id="ae-frame">${ae.frame + 1}</b> / ${n} · ${a ? a.fps : 24} FPS</div>
        <div class="ae-fila"><button class="ae-btn" data-o="zmenos"><i class="fa-solid fa-magnifying-glass-minus"></i></button><span class="ae-info" id="ae-zoom">${Math.round(ae.zoom * 100)}%</span><button class="ae-btn" data-o="zmas"><i class="fa-solid fa-magnifying-glass-plus"></i></button></div>
        <button class="ae-btn ae-ancho ${ae.flip ? "on" : ""}" data-o="flip"><i class="fa-solid fa-left-right"></i> Voltear (flipX)</button>
        <button class="ae-btn ae-ancho" data-o="centrar"><i class="fa-solid fa-expand"></i> Centrar</button></div>`;
    const lista = lado.querySelector(".ae-lista");
    Object.keys(ae.pj.anims).forEach((k) => { const b = document.createElement("button"); b.className = "ae-item" + (k === ae.anim ? " on" : ""); b.textContent = k;
        b.onclick = () => { ae.anim = k; ae.frame = 0; ae.t0 = performance.now(); aePintarLado(); aePintarMini(); }; lista.appendChild(b); });
    lado.querySelectorAll("[data-o]").forEach((b) => b.onclick = () => {
        const o = b.dataset.o, a2 = aeAnimActual(), m = a2 ? a2.frames.length : 1;
        if (o === "play") { ae.play = !ae.play; ae.t0 = performance.now() - ae.frame * 1000 / (a2.fps || 24); }
        if (o === "prev") { ae.play = false; ae.frame = (ae.frame - 1 + m) % m; }
        if (o === "next") { ae.play = false; ae.frame = (ae.frame + 1) % m; }
        if (o === "zmas") ae.zoom = Math.min(4, ae.zoom * 1.2);
        if (o === "zmenos") ae.zoom = Math.max(0.2, ae.zoom / 1.2);
        if (o === "flip") ae.flip = !ae.flip;
        if (o === "centrar") aeEncuadrar();
        aePintarLado();
    });
}

// ---------- Mini ventana (fija, solo minimizar) ----------
function aePintarMini() {
    const tb = document.getElementById("ae-tipo"), sel = document.getElementById("ae-sprites"), nota = document.getElementById("ae-sprites-nota");
    const anim = ae.tipo === "animacion";
    tb.innerHTML = anim ? `<i class="fa-solid fa-person-running"></i> Animación` : `<i class="fa-solid fa-image"></i> Sprite`;
    tb.classList.toggle("on", anim);
    sel.disabled = !anim; sel.innerHTML = "";
    const a = aeAnimActual();
    if (a) a.frames.forEach((f, i) => { const o = document.createElement("option"); o.value = i; o.textContent = `${ae.anim} — sprite ${String(i + 1).padStart(2, "0")}`; sel.appendChild(o); });
    sel.value = anim ? String(ae.frame) : "0";
    nota.textContent = anim ? "Elige un sprite de la animación para verlo quieto." : "Solo se activa si el tipo de personaje es Animación.";
    document.getElementById("ae-mini").classList.toggle("ae-off", !anim);
}

// ---------- Dibujo ----------
function aeAjustar() {
    const c = document.getElementById("ae-canvas"), r = c.parentElement.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2);
    c.width = Math.max(1, r.width * d); c.height = Math.max(1, r.height * d); c.style.width = r.width + "px"; c.style.height = r.height + "px"; ae.dpr = d;
}
function aeEncuadrar() {
    const c = document.getElementById("ae-canvas"); if (!ae.pj) return;
    ae.zoom = Math.min(c.width / (ae.pj.w * 1.5), c.height / (ae.pj.h * 1.5)) / (ae.dpr || 1); ae.zoom = Math.max(0.2, Math.min(4, ae.zoom));
}
function aeBucle(t) {
    if (!ae.abierto) return;
    const c = document.getElementById("ae-canvas"), ctx = c.getContext("2d"), a = aeAnimActual();
    if (a && ae.play) { ae.frame = Math.floor((t - ae.t0) / 1000 * (a.fps || 24)) % a.frames.length; }
    const claro = ae.tema === "light";
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const tmA = window.GCDTemasEd ? GCDTemasEd.canvas("anim") : null; // pg30: tema / checkerboard personalizados
    if (tmA) GCDTemasEd.fondoAnim(ctx, c, tmA, 32 * (ae.dpr || 1), 0, 0);
    else {
        ctx.fillStyle = claro ? "#e9ebee" : "#1b1d21"; ctx.fillRect(0, 0, c.width, c.height);
        const g = 32 * (ae.dpr || 1); ctx.fillStyle = claro ? "#dcdfe3" : "#22252a";
        for (let y = 0; y < c.height; y += g) for (let x = (y / g) % 2 ? g : 0; x < c.width; x += g * 2) ctx.fillRect(x, y, g, g);
    }
    if (a && ae.pj) {
        const b = atlasBounds(ae.pj.modelo, a.timeline, a.frames[0]) || ae.pj.bounds, e = ae.zoom * (ae.dpr || 1) * (ae.pj.escala || 1);
        const w = (b.maxX - b.minX) * e, h = (b.maxY - b.minY) * e, sx = (c.width - w) / 2, sy = (c.height - h) / 2;
        const off = a.offsets || [0, 0], fx = ae.flip ? -1 : 1;
        ctx.save(); ctx.translate(c.width / 2, 0); ctx.scale(fx, 1); ctx.translate(-c.width / 2, 0);
        atlasDibujar(ctx, ae.pj.modelo, a.timeline, a.frames[ae.frame % a.frames.length], [e, 0, 0, e, sx - (b.minX + off[0]) * e, sy - (b.minY + off[1]) * e]);
        ctx.restore();
        ctx.strokeStyle = claro ? "rgba(90,96,106,.6)" : "rgba(170,176,186,.5)"; ctx.setLineDash([6, 4]); ctx.strokeRect(sx, sy, w, h); ctx.setLineDash([]);
        const f = document.getElementById("ae-frame"); if (f && ae.play) f.textContent = ae.frame + 1;
    }
    ae.raf = requestAnimationFrame(aeBucle);
}

// ---------- Init ----------
(function aeInit() {
    const ini = () => {
        const ed = document.getElementById("anim-editor"); if (!ed) return;
        ed.querySelectorAll(".ae-menu-btn").forEach((b) => b.onclick = (e) => { e.stopPropagation(); const m = b.parentElement, ya = m.classList.contains("open");
            ed.querySelectorAll(".ae-menu.open").forEach((x) => x.classList.remove("open")); if (!ya) m.classList.add("open"); });
        document.addEventListener("click", () => ed.querySelectorAll(".ae-menu.open").forEach((x) => x.classList.remove("open")));
        ed.querySelectorAll("[data-ae]").forEach((b) => b.onclick = () => {
            ed.querySelectorAll(".ae-menu.open").forEach((x) => x.classList.remove("open"));
            ({ guardar: () => aeToast("Guardar todavía no está disponible (próximamente)."), archivar: aeArchivar, salir: aeSalir })[b.dataset.ae]();
        });
        ed.querySelectorAll("[data-ae-tema]").forEach((b) => b.onclick = () => { ae.tema = b.dataset.aeTema; localStorage.setItem(AE_TEMA_KEY, ae.tema); aeAplicarTema(); });
        document.getElementById("ae-mini-min").onclick = () => { const m = document.getElementById("ae-mini"); m.classList.toggle("min");
            document.getElementById("ae-mini-min").innerHTML = m.classList.contains("min") ? '<i class="fa-solid fa-window-maximize"></i>' : '<i class="fa-solid fa-minus"></i>'; };
        document.getElementById("ae-tipo").onclick = () => { ae.tipo = ae.tipo === "sprite" ? "animacion" : "sprite"; if (ae.tipo === "animacion") ae.play = false; aePintarMini(); aePintarLado(); };
        document.getElementById("ae-sprites").onchange = (e) => { ae.play = false; ae.frame = +e.target.value; ae.sprite = ae.anim + ":" + ae.frame; aePintarLado(); };
        window.addEventListener("resize", () => { if (ae.abierto) aeAjustar(); });
        aeRenderProyectos();
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ini); else ini();
    const sw = window.switchTab;
    if (typeof sw === "function") window.switchTab = function (id) { sw(id); document.body.classList.toggle("anim-editor-mode", id === "anim"); };
})();

// Modo gris de la barra lateral (independiente del orden de carga de menu.js)
(function () {
    const sync = () => { const t = document.getElementById("tab-anim"); document.body.classList.toggle("anim-editor-mode", !!(t && t.classList.contains("active"))); };
    document.addEventListener("click", (e) => { if (e.target.closest && e.target.closest(".tab-btn")) setTimeout(sync, 0); }, true);
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", sync); else sync();
})();
