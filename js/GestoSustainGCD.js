// =====================================================================
// V0.8.4 BugFix (pg27) — Flechas largas por gesto (nuevo Chart Editor y Antiguo Chart Editor).
//  · Colocar + mantener/arrastrar: genera o ajusta el sustain en vivo (snap al step, animación suave).
//  · Hitbox de una nota larga = cabeza + cola. Se modifica tocando la PUNTA de la cola y arrastrando.
//  · Una flecha normal: mantener presionado ~350 ms entra en modo alargar y luego se arrastra.
//  · Clic / toque corto = comportamiento de siempre. Todo entra en undo/redo (un solo paso).
//  · Clic derecho sobre flechas o eventos los borra (sin ventanas de confirmación).
// =====================================================================
(function () {
    "use strict";
    const HOLD_CABEZA_MS = 350;   // flecha normal / cuerpo de la cola
    const HOLD_PUNTA_MS = 200;    // punta de una cola (táctil)
    const HOLD_VACIA_MS = 260;    // casilla vacía (táctil): colocar y alargar
    const MOVE_SLOP_PX = 7;
    const CAP_FILAS = 0.36;       // remate de la cola (16px sobre 45px)
    const G = { fase: "idle", timer: 0, sup: 0, touchTs: 0, raf: 0 };

    function chart() { return (typeof currentChartData !== "undefined" && currentChartData) ? currentChartData : null; }
    function ws() { return document.getElementById("scroll-workspace"); }
    function esAbajo() { return document.documentElement.classList.contains("gcd-downscroll"); }
    function zoom() { return (typeof globalZoomFactor === "number" && globalZoomFactor > 0) ? globalZoomFactor : 1; }
    function ahora() { return (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now(); }

    function gestoPermitido(e) {
        const c = chart();
        if (!c) return false;
        const w = document.getElementById("editor-workspace");
        if (!w || !w.classList.contains("active")) return false;
        if (typeof isPlaying !== "undefined" && isPlaying) return false;
        if (e && (e.shiftKey || e.ctrlKey || e.metaKey || e.altKey)) return false;
        if (typeof modoMultiSeleccion !== "undefined" && modoMultiSeleccion) return false;
        if (typeof modoSeleccionDistancia !== "undefined" && modoSeleccionDistancia) return false;
        if (document.body.classList.contains("cr-touch")) return false;
        return true;
    }

    function celdaDeNota(el) {
        const cell = el && el.closest ? el.closest(".grid-cell") : null;
        if (!cell || !cell.id) return null;
        const m = /^cell-(\d+)-(\d+)$/.exec(cell.id);
        if (!m) return null;
        return { cell, f: +m[1], c: +m[2] };
    }

    function partes(k) {
        return (typeof partesClaveNotaGCD === "function") ? partesClaveNotaGCD(k) : (typeof partesClaveNota === "function" ? partesClaveNota(k) : { f: parseInt(k, 10), c: parseInt(String(k).split("-")[1], 10) });
    }

    // Fila continua (en casillas) bajo el puntero, a partir de la casilla tocada.
    function filaContinua(info, clientY) {
        const r = info.cell.getBoundingClientRect();
        const h = r.height || (alturaCelda * zoom());
        const centro = (r.top + r.bottom) / 2;
        const sign = esAbajo() ? -1 : 1;
        return { y: info.f + 0.5 + sign * (clientY - centro) / h, h };
    }

    function offDe(nota) { return (typeof offNotaGCD === "function") ? offNotaGCD(nota) : (Number(nota && nota.off) || 0); }

    // Qué hay bajo (columna c, fila continua y): cabeza, cola o punta de una flecha.
    function localizar(c, y) {
        const notes = (typeof notasActualesGCD === "function") ? notasActualesGCD() : (chart().notes || {});
        let maxLen = 0;
        for (const k in notes) {
            const n = notes[k];
            if (!n) continue;
            const l = parseInt(n.len, 10) || 0;
            if (l > maxLen && partes(k).c === c) maxLen = l;
        }
        const base = Math.floor(y);
        let cabeza = null, punta = null, cola = null;
        for (let fr = base + 1; fr >= Math.max(0, base - maxLen - 1); fr--) {
            const claves = (typeof clavesNotasCelda === "function") ? clavesNotasCelda(fr, c, notes) : (notes[`${fr}-${c}`] ? [`${fr}-${c}`] : []);
            if (!claves.length) continue;
            const grupos = (typeof gruposVisualesNotas === "function") ? gruposVisualesNotas(claves, notes) : [{ claves, top: claves[claves.length - 1], off: 0 }];
            for (const g of grupos) {
                const nota = notes[g.top];
                if (!nota || !notes[g.top]) continue;
                const len = Math.max(0, parseInt(nota.len, 10) || 0);
                const centro = fr + offDe(nota) + 0.5;
                const d = Math.abs(y - centro);
                if (d <= 0.5 && (!cabeza || d < cabeza.d)) cabeza = { zona: "cabeza", key: g.top, f: fr, c, len, d, off: offDe(nota), claves: g.claves };
                if (len > 0 && y > centro + 0.5 && y <= centro + len + CAP_FILAS + 0.3) {
                    const esPunta = y >= centro + len - 0.35;
                    const hit = { zona: esPunta ? "punta" : "cola", key: g.top, f: fr, c, len, off: offDe(nota), claves: g.claves };
                    if (esPunta) { if (!punta || fr > punta.f) punta = hit; }
                    else if (!cola || fr > cola.f) cola = hit;
                }
            }
        }
        return cabeza || punta || cola || null;
    }

    function limpiarTimer() { if (G.timer) { clearTimeout(G.timer); G.timer = 0; } }
    function vibrar() { try { if (navigator.vibrate) navigator.vibrate(12); } catch (e) { } }

    function lineaDeNota(key) {
        const p = partes(key);
        const cell = document.getElementById(`cell-${p.f}-${p.c}`);
        if (!cell) return null;
        const extra = cell.querySelector(`.nota-extra[data-nota-key="${key}"]`);
        if (extra) return extra.querySelector(".sustain-line");
        return cell.querySelector(":scope > .sustain-line");
    }

    // Escribe el largo en vivo (sin historial) y anima el alargar / encoger.
    function aplicarLargo(len) {
        const s = G.sesion;
        if (!s || len === s.lenActual) return;
        const viejo = lineaDeNota(s.key);
        const hPrev = viejo ? parseFloat(getComputedStyle(viejo).height) || 0 : (s.lenActual * alturaCelda);
        const c = chart();
        const base = Object.assign({}, c.notes[s.key] || s.notaBase, { len });
        escribirNotaChart(s.key, base);
        s.lenActual = len;
        if (typeof marcarIndiceNotasSucioGCD === "function") marcarIndiceNotasSucioGCD();
        const nueva = lineaDeNota(s.key);
        if (nueva) {
            nueva.style.height = hPrev + "px";
            nueva.classList.add("gcd-sus-live");
            void nueva.offsetHeight;
            nueva.style.height = (len * alturaCelda) + "px";
        } else if (typeof pintarSustainsHuerfanosGCD === "function") {
            pintarSustainsHuerfanosGCD();
        }
    }

    function deltaFilas(clientY) {
        const s = G.sesion;
        const w = ws();
        const sign = esAbajo() ? -1 : 1;
        const dScroll = w ? (w.scrollTop - s.scrollIni) : 0;
        return (sign * (clientY - s.yIni) + dScroll) / s.h;
    }

    function actualizarDesdePuntero(clientY) {
        const s = G.sesion;
        if (!s) return;
        const c = chart();
        const maxLen = Math.max(0, (parseInt(c.totalRows, 10) || 1) - 1 - s.f);
        const len = Math.max(0, Math.min(maxLen, Math.round(s.len0 + deltaFilas(clientY))));
        aplicarLargo(len);
    }

    function iniciarSesion(modo, hit, info, clientY, nuevaNota) {
        const c = chart();
        const w = ws();
        const fc = filaContinua(info, clientY);
        const nota = c.notes[hit.key] ? clonar(c.notes[hit.key]) : null;
        G.sesion = {
            modo, key: hit.key, f: hit.f, c: hit.c,
            antes: nota, notaBase: nota || nuevaNota,
            len0: nota ? Math.max(0, parseInt(nota.len, 10) || 0) : 0,
            lenActual: nota ? Math.max(0, parseInt(nota.len, 10) || 0) : 0,
            yIni: clientY, h: fc.h, scrollIni: w ? w.scrollTop : 0, yUlt: clientY
        };
        if (!nota) {
            escribirNotaChart(hit.key, nuevaNota);
            if (typeof marcarIndiceNotasSucioGCD === "function") marcarIndiceNotasSucioGCD();
        }
        if (typeof limpiarSeleccionNotas === "function") limpiarSeleccionNotas();
        if (typeof deseleccionarEventoActual === "function") deseleccionarEventoActual();
        if (typeof agregarNotaASeleccion === "function") agregarNotaASeleccion(hit.key);
        document.body.classList.add("gcd-sus-editando");
        G.fase = "ext";
        vibrar();
        G.bucle = true;
        autoScroll();
    }

    function clonar(v) { return (typeof clonarDatoEditor === "function") ? clonarDatoEditor(v) : JSON.parse(JSON.stringify(v)); }

    function terminarSesion(cancelar) {
        const s = G.sesion;
        G.bucle = false;
        document.body.classList.remove("gcd-sus-editando");
        limpiarTimer();
        if (!s) { G.fase = "idle"; return; }
        const c = chart();
        document.querySelectorAll(".gcd-sus-live").forEach((el) => { el.classList.remove("gcd-sus-live"); el.style.height = ""; });
        if (c) {
            if (cancelar) {
                // pg28: cancelar no deja rastro (datos, hitbox, canvas ni historial).
                if (s.antes) escribirNotaChart(s.key, clonar(s.antes));
                else {
                    if (c.notes) delete c.notes[s.key];
                    if (typeof repintarCeldaNota === "function") repintarCeldaNota(s.key);
                    else escribirNotaChart(s.key, null);
                }
            } else {
                const despues = c.notes[s.key] ? clonar(c.notes[s.key]) : null;
                // Repinta limpio (altura final desde datos).
                if (despues) escribirNotaChart(s.key, despues);
                else if (typeof repintarCeldaNota === "function") repintarCeldaNota(s.key);
                const igual = JSON.stringify(s.antes) === JSON.stringify(despues);
                if (!igual && typeof empujarEntradaHistorial === "function") {
                    empujarEntradaHistorial({
                        etiqueta: s.antes ? (s.lenActual > s.len0 ? "Extender sustain" : "Recortar sustain") : (s.lenActual > 0 ? "Colocar flecha larga" : "Colocar flecha"),
                        notas: [{ key: s.key, antes: s.antes, despues }],
                        eventos: [],
                        ts: Date.now()
                    });
                }
            }
            if (typeof marcarIndiceNotasSucioGCD === "function") marcarIndiceNotasSucioGCD();
            if (typeof pintarSustainsHuerfanosGCD === "function") pintarSustainsHuerfanosGCD();
            if (typeof actualizarEstadoMenuEditor === "function") actualizarEstadoMenuEditor();
        }
        G.sesion = null;
        G.fase = "idle";
        G.sup = ahora() + 150; // evita que el "click" posterior al gesto coloque / borre algo
    }

    // Auto-scroll al arrastrar cerca del borde superior / inferior del área.
    function autoScroll() {
        if (!G.bucle) return;
        const w = ws();
        const s = G.sesion;
        if (w && s && !(G.ini && G.ini.touch)) {
            const r = w.getBoundingClientRect();
            const y = s.yUlt;
            const margen = 46;
            let v = 0;
            if (y > r.bottom - margen) v = Math.min(14, (y - (r.bottom - margen)) / 4 + 2);
            else if (y < r.top + margen) v = -Math.min(14, ((r.top + margen) - y) / 4 + 2);
            if (v) {
                w.scrollTop += v;
                actualizarDesdePuntero(s.yUlt);
            }
        }
        G.raf = requestAnimationFrame(autoScroll);
    }

    // ---------------- entrada ----------------
    function alBajar(e) {
        if (G.fase !== "idle") return;
        G.sup = 0;
        const esTouch = e.pointerType === "touch";
        if (!esTouch && e.button !== 0) return;
        if (!gestoPermitido(e)) return;
        const info = celdaDeNota(e.target);
        if (!info) return;
        const fc = filaContinua(info, e.clientY);
        const hit = localizar(info.c, fc.y);
        const libre = typeof modoLibreActivo !== "undefined" && modoLibreActivo;
        G.ini = { x: e.clientX, y: e.clientY, id: e.pointerId, touch: esTouch, info, hit, yFila: fc.y };
        G.fase = "espera";
        limpiarTimer();
        let ms;
        if (hit) ms = hit.zona === "punta" ? (esTouch ? HOLD_PUNTA_MS : 0) : HOLD_CABEZA_MS;
        else ms = esTouch ? HOLD_VACIA_MS : 0; // mouse en vacío: arrastrar directamente
        G.modoEspera = hit ? (hit.zona === "punta" ? "punta" : "cabeza") : "vacia";
        if (ms > 0) G.timer = setTimeout(() => entrarPorHold(libre), ms);
    }

    function entrarPorHold(libre) {
        G.timer = 0;
        if (G.fase !== "espera" || !G.ini) return;
        const { info, hit } = G.ini;
        const yClient = G.ini.y;
        if (hit) { iniciarSesion("ext", hit, info, yClient, null); return; }
        crearNuevaYEmpezar(libre);
    }

    function crearNuevaYEmpezar(libre) {
        const { info, y } = G.ini;
        const c = chart();
        const total = parseInt(c.totalRows, 10) || 0;
        const fr = G.ini.yFila;
        let filaNueva = info.f, pLibre = null;
        if (libre) {
            filaNueva = Math.max(0, Math.min(Math.max(0, total - 1), Math.floor(fr)));
            pLibre = Math.min(0.5, Math.max(-0.5, fr - filaNueva - 0.5));
        }
        if (filaNueva < 0 || filaNueva >= total) { G.fase = "idle"; return; }
        const nota = (typeof nuevaNotaGCD === "function") ? nuevaNotaGCD() : { len: 0 };
        delete nota.off;
        if (libre && pLibre !== null && typeof prepararNotaLibreNueva === "function") prepararNotaLibreNueva(nota, pLibre);
        const key = (typeof claveLibreNota === "function") ? claveLibreNota(filaNueva, info.c) : `${filaNueva}-${info.c}`;
        const info2 = { cell: info.cell, f: info.f, c: info.c };
        iniciarSesion("nueva", { key, f: filaNueva, c: info.c }, info2, G.ini.y, nota);
        // Referencia de la sesión: la casilla donde se tocó.
        if (G.sesion) G.sesion.f = filaNueva;
    }

    function alMover(e) {
        if (G.fase === "idle") return;
        if (G.ini && e.pointerId !== G.ini.id) return;
        if (G.fase === "espera") {
            const dx = e.clientX - G.ini.x, dy = e.clientY - G.ini.y;
            const mueve = Math.hypot(dx, dy) > MOVE_SLOP_PX;
            if (!mueve) return;
            if (G.ini.touch) { limpiarTimer(); G.fase = "idle"; return; } // fue un scroll
            if (G.modoEspera === "punta") { limpiarTimer(); iniciarSesion("ext", G.ini.hit, G.ini.info, G.ini.y, null); }
            else if (G.modoEspera === "vacia") {
                limpiarTimer();
                crearNuevaYEmpezar(typeof modoLibreActivo !== "undefined" && modoLibreActivo);
            } else { limpiarTimer(); G.fase = "idle"; return; } // movió antes del hold: no es gesto
        }
        if (G.fase === "ext" && G.sesion) {
            G.sesion.yUlt = e.clientY;
            actualizarDesdePuntero(e.clientY);
            if (e.cancelable) e.preventDefault();
        }
    }

    function alSoltar(e) {
        if (G.fase === "idle") return;
        if (G.fase === "espera") { limpiarTimer(); G.fase = "idle"; return; }
        if (G.fase === "ext") terminarSesion(false);
    }

    function alCancelar() {
        if (G.fase === "ext") terminarSesion(true);
        else { limpiarTimer(); G.fase = "idle"; }
    }

    // El navegador no debe hacer scroll táctil mientras se alarga una flecha.
    function alMoverTouch(e) {
        if (G.fase === "ext" && e.cancelable) e.preventDefault();
    }

    // ---------------- hitbox cabeza + cola en clics ----------------
    function alClick(e) {
        if (ahora() < G.sup) { e.stopPropagation(); e.preventDefault(); return; }
        if (G.fase !== "idle") return;
        if (!gestoPermitido(null)) return;
        const info = celdaDeNota(e.target);
        if (!info) return;
        const fc = filaContinua(info, e.clientY);
        const hit = localizar(info.c, fc.y);
        if (!hit || hit.zona === "cabeza") return;
        // Toque sobre la cola / punta: selecciona la flecha (hitbox = cabeza + cola).
        e.stopPropagation();
        e.preventDefault();
        const aditivo = e.shiftKey || e.ctrlKey || e.metaKey;
        if (typeof deseleccionarEventoActual === "function" && !aditivo) deseleccionarEventoActual();
        if (aditivo) { if (typeof alternarSeleccionNota === "function") alternarSeleccionNota(hit.key); }
        else if (typeof seleccionarSoloNota === "function") seleccionarSoloNota(hit.key);
    }

    // ---------------- clic derecho: borrar flechas / eventos ----------------
    function alMenuContextual(e) {
        const w = ws();
        if (!w || !w.contains(e.target)) return;
        const c = chart();
        if (!c) return;
        const enGrid = e.target.closest && e.target.closest("#grilla-dinamica-container");
        if (!enGrid) return;
        e.preventDefault();
        if (ahora() - G.touchTs < 900) return; // pulsación larga táctil: es el gesto de alargar
        if (typeof isPlaying !== "undefined" && isPlaying) return;
        // Evento
        const ev = e.target.closest(".events-column, .events-side, #cols-events");
        if (ev) {
            const item = e.target.closest(".event-stack-item");
            let clave = item && item.dataset ? item.dataset.evkey : null;
            if (clave == null) {
                const cell = e.target.closest(".grid-cell");
                const m = cell && /^event-cell-(\d+)$/.exec(cell.id || "");
                if (m && typeof clavesEventosFila === "function") {
                    const claves = clavesEventosFila(+m[1]);
                    if (claves.length) clave = claves[claves.length - 1];
                }
            }
            if (clave != null && typeof eliminarEventoClaveGCD === "function") eliminarEventoClaveGCD(clave);
            return;
        }
        const info = celdaDeNota(e.target);
        if (!info) return;
        const fc = filaContinua(info, e.clientY);
        const hit = localizar(info.c, fc.y);
        if (!hit) return;
        if (typeof ejecutarEdicionChart === "function") {
            ejecutarEdicionChart("Quitar flecha", () => escribirNotaChart(hit.key, null));
            if (typeof marcarIndiceNotasSucioGCD === "function") marcarIndiceNotasSucioGCD();
            if (typeof pintarSustainsHuerfanosGCD === "function") pintarSustainsHuerfanosGCD();
        }
    }

    function instalar() {
        const w = ws();
        if (!w || w.dataset.gcdSus === "1") return;
        w.dataset.gcdSus = "1";
        w.addEventListener("pointerdown", alBajar, true);
        w.addEventListener("click", alClick, true);
        w.addEventListener("touchstart", () => { G.touchTs = ahora(); }, { capture: true, passive: true });
        w.addEventListener("touchmove", alMoverTouch, { capture: true, passive: false });
        window.addEventListener("pointermove", alMover, true);
        window.addEventListener("pointerup", alSoltar, true);
        window.addEventListener("pointercancel", alCancelar, true);
        window.addEventListener("contextmenu", alMenuContextual, true);
        window.addEventListener("keydown", (e) => { if (e.key === "Escape" && G.fase === "ext") { e.preventDefault(); terminarSesion(true); } }, true);
        w.addEventListener("selectstart", (e) => { if (G.fase !== "idle") e.preventDefault(); });
    }

    // API para pruebas / otros módulos
    window.gcdSustainGesto = {
        estado: () => G.fase,
        localizar, filaContinua, celdaDeNota,
        _sesion: () => G.sesion
    };

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", instalar);
    else instalar();
})();
