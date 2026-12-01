// =====================================================================
// V0.8.3 B1 (t32) — Ventana Dificultad: Importar Chart / Importar Metadata (.json)
// Mismo formato que "Descargar Chart" / "Descargar Metadata" (V-Slice: <id>-chart.json
// y <id>-metadata.json). Se importa SOLO en la variación activa y se reutiliza el
// mismo conversor del .fnfc (datosVariacionDesdeVSlice). Al importar un chart se
// pide también la song: "Omitir" deja la que ya está asignada.
// Si algo falla no se toca el proyecto (se valida antes y se restaura si hace falta).
// =====================================================================
(function () {
    "use strict";
    const gcdTx = (x) => (typeof window.gcdT === "function" ? window.gcdT(x) : x);
    const toast = (m) => { if (typeof mostrarToastGCD === "function") mostrarToastGCD(typeof gcdT === "function" ? gcdT(m) : m); else alert(m); };

    function elegirJson() {
        return new Promise((ok) => {
            const i = document.createElement("input"); i.type = "file"; i.accept = ".json,application/json"; i.style.display = "none";
            document.body.appendChild(i);
            i.addEventListener("change", () => { const f = i.files && i.files[0]; i.remove(); ok(f || null); }, { once: true });
            i.click();
        });
    }
    async function leerJson(f) {
        if (!f) return null;
        if (!/\.json$/i.test(f.name || "")) throw new Error("El archivo debe ser .json");
        const txt = (await f.text()).replace(/^\uFEFF/, "");
        try { return JSON.parse(txt); } catch (e) { throw new Error("No es un JSON válido."); }
    }
    const esObj = (v) => v && typeof v === "object" && !Array.isArray(v);
    function validarChart(j) {
        if (!esObj(j)) return "No es un chart V-Slice válido.";
        if (esObj(j.song) && !j.notes) return "Ese .json es de Psych / Kade (song.notes). Aquí va el chart.json de V-Slice (el de Descargar Chart).";
        if (j.playData || j.timeChanges) return "Ese .json es un metadata. Usa «Importar Metadata».";
        const n = j.notes;
        if (!(Array.isArray(n) || (esObj(n) && Object.values(n).every(Array.isArray)))) return "No es un chart V-Slice válido (falta \"notes\").";
        return "";
    }
    function validarMetadata(j) {
        if (!esObj(j)) return "No es un metadata V-Slice válido.";
        if (j.notes && !j.playData) return "Ese .json es un chart. Usa «Importar Chart».";
        if (!esObj(j.playData) && !Array.isArray(j.timeChanges)) return "No es un metadata V-Slice válido (falta \"playData\" / \"timeChanges\").";
        return "";
    }
    function jsonActual() {
        const { jsons } = construirContenidoFNFCGCD();
        const v = typeof variacionActivaGCD === "function" ? variacionActivaGCD() : "default";
        return { v, par: jsons[v] || jsons.default };
    }
    function clonar(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }

    // Refresca la mesa como cambiarVariacionGCD() (grilla, notas, eventos, ventanas).
    function refrescarEditor() {
        if (typeof deseleccionarNotaActual === "function") deseleccionarNotaActual();
        if (typeof deseleccionarEventoActual === "function") deseleccionarEventoActual();
        if (typeof limpiarSeleccionNotas === "function") limpiarSeleccionNotas();
        const dur = typeof getMasterDuration === "function" ? getMasterDuration() : 0;
        if (typeof calcularFilasDesdeDuracion === "function" && dur) currentChartData.totalRows = Math.max(currentChartData.totalRows || 0, calcularFilasDesdeDuracion(dur, currentChartData.bpm));
        generarEstructuraGrilla(currentChartData.totalRows);
        pintarNotasActuales();
        pintarEventosActuales();
        if (typeof cargarDatosEnMesa === "function") cargarDatosEnMesa(fileRawV1, fileRawV2, currentChartData.songName, currentChartData.bpm);
        const sp = document.getElementById("speed-dummy-input"); if (sp) sp.value = currentChartData.speed || 1;
        if (typeof actualizarPanelPersonajes === "function") actualizarPanelPersonajes();
        if (typeof resyncTrasCambioGrilla === "function") resyncTrasCambioGrilla();
        if (typeof refrescarWaveformsTrasCarga === "function") refrescarWaveformsTrasCarga();
        if (typeof actualizarListaDificultades === "function") actualizarListaDificultades();
        if (typeof actualizarIndicadorDificultad === "function") actualizarIndicadorDificultad();
        if (typeof actualizarMetadataEnInterfaz === "function") actualizarMetadataEnInterfaz();
        if (typeof actualizarEstadoMenuEditor === "function") actualizarEstadoMenuEditor();
        if (typeof programarAutoguardado === "function") programarAutoguardado();
    }
    function reiniciarHistorial() { try { if (typeof _historialEditor !== "undefined") _historialEditor = { chart: currentChartData, porDificultad: {} }; } catch (e) {} }

    // Aplica una foto de variación; si algo truena, vuelve a la anterior.
    function aplicarSeguro(foto, previa) {
        try { aplicarFotoVariacion(foto); refrescarEditor(); reiniciarHistorial(); return true; }
        catch (e) {
            console.error("[Importar JSON]", e);
            try { aplicarFotoVariacion(previa); refrescarEditor(); } catch (x) { console.error(x); }
            return false;
        }
    }

    // ---------- Song del chart importado (Omitir = la que ya está asignada) ----------
    function pedirSong() {
        const m = document.getElementById("modal-importar-song");
        if (!m) return Promise.resolve({ omitir: true });
        [["file-imp-inst", "label-imp-inst"], ["file-imp-voice1", "label-imp-voice1"], ["file-imp-voice2", "label-imp-voice2"]].forEach(([i, l]) => {
            const inp = document.getElementById(i), lab = document.getElementById(l); if (inp) inp.value = ""; if (lab) lab.textContent = "Ninguno"; });
        const actual = document.getElementById("imp-song-actual");
        if (actual) actual.textContent = (typeof fileRawInst !== "undefined" && fileRawInst && fileRawInst.name) ? fileRawInst.name : "—";
        const usar = document.getElementById("btn-imp-song-usar"); if (usar) usar.disabled = true;
        m.classList.add("active");
        return new Promise((ok) => {
            const fin = (r) => { m.classList.remove("active"); m._fin = null; ok(r); };
            m._fin = fin;
        });
    }
    window.gcdImpSongArchivo = function (inputId, labelId) {
        if (typeof actualizarNombreArchivo === "function") actualizarNombreArchivo(inputId, labelId);
        const inst = document.getElementById("file-imp-inst"), usar = document.getElementById("btn-imp-song-usar");
        if (usar) usar.disabled = !(inst && inst.files && inst.files[0]);
    };
    window.gcdImpSongResponder = function (modo) {
        const m = document.getElementById("modal-importar-song"); if (!m || !m._fin) return;
        if (modo === "cancelar") return m._fin({ cancelar: true });
        if (modo === "omitir") return m._fin({ omitir: true });
        const f = (id) => { const i = document.getElementById(id); return i && i.files && i.files[0] ? i.files[0] : null; };
        const inst = f("file-imp-inst"); if (!inst) return toast("Elige la canción (Inst) o pulsa Omitir.");
        m._fin({ inst, v1: f("file-imp-voice1"), v2: f("file-imp-voice2") });
    };

    async function ponerSong(r) {
        if (!r || !r.inst) return;
        if (typeof isPlaying !== "undefined" && isPlaying && typeof togglePlayPause === "function") togglePlayPause();
        const prev = { inst: fileRawInst, v1: fileRawV1, v2: fileRawV2, buffers: { inst: buffers.inst, v1: buffers.v1, v2: buffers.v2 } };
        try {
            await ponerAudiosVariacion({
                inst: r.inst, v1: r.v1 || prev.v1, v2: r.v2 || prev.v2,
                buffers: { inst: null, v1: r.v1 ? null : prev.buffers.v1, v2: r.v2 ? null : prev.buffers.v2 }
            }, 0);
            if (!buffers.inst) throw new Error("sin audio");
        } catch (e) {
            console.error("[Importar song]", e);
            toast("No se pudo leer la canción; se mantiene la anterior.");
            try { await ponerAudiosVariacion(prev, 0); } catch (x) {}
            return;
        }
        if (typeof autoAjustarSelectoresDeWaveform === "function") autoAjustarSelectoresDeWaveform(!!(fileRawV1 || fileRawV2));
    }

    window.importarChartJsonGCD = async function () {
        if (typeof currentChartData === "undefined" || !currentChartData) return toast("Abre un chart primero.");
        let j;
        try { j = await leerJson(await elegirJson()); } catch (e) { return toast(e.message); }
        if (!j) return;
        const err = validarChart(j); if (err) return toast(err);
        const r = await pedirSong();
        if (r.cancelar) return toast("Importación cancelada.");
        const wrap = window.gcdCarga; if (wrap) wrap.mostrar("chart");
        try {
            const { v, par } = jsonActual();
            const previa = fotoVariacionActiva();
            const respaldo = clonar(previa);
            const dificultad = previa.activeDifficulty;
            let foto;
            try { foto = datosVariacionDesdeVSlice(par.metadata, j, v); } catch (e) { console.error(e); return toast("No se pudo leer ese chart; el proyecto no se tocó."); }
            if (!foto || !foto.difficulties || !Object.keys(foto.difficulties).length) return toast("Ese chart no tiene dificultades; el proyecto no se tocó.");
            // Datos de la canción / personajes: los del proyecto (el chart.json no los trae)
            ["songName", "author", "charter", "player", "opponent", "girlfriend", "album", "stickerPack", "stage", "ratings", "difficulty"].forEach((k) => { if (previa[k] !== undefined) foto[k] = previa[k]; });
            foto.metaExtra = { ...(previa.metaExtra || {}), ...(foto.metaExtra || {}), instrumental: (previa.metaExtra && previa.metaExtra.instrumental) || "" };
            if (dificultad && foto.difficulties[dificultad]) foto.activeDifficulty = dificultad;
            foto.totalRows = Math.max(foto.totalRows || 16, previa.totalRows || 16);
            if (r.inst) await ponerSong(r);
            if (!aplicarSeguro(foto, respaldo)) return toast("No se pudo importar el chart; el proyecto se dejó como estaba.");
            const n = Object.values(foto.difficulties).reduce((a, d) => a + Object.keys(d.notes || {}).length, 0);
            toast(`${gcdTx("Chart importado en")} «${v === "default" ? "Default" : v}» · ${Object.keys(foto.difficulties).length} ${gcdTx("dificultades")} · ${n} ${gcdTx("notas")}` + (r.inst ? " · " + gcdTx("canción nueva") : ""));
        } finally { if (wrap) wrap.ocultar(); }
    };

    window.importarMetadataJsonGCD = async function () {
        if (typeof currentChartData === "undefined" || !currentChartData) return toast("Abre un chart primero.");
        let j;
        try { j = await leerJson(await elegirJson()); } catch (e) { return toast(e.message); }
        if (!j) return;
        const err = validarMetadata(j); if (err) return toast(err);
        const { v, par } = jsonActual();
        const previa = fotoVariacionActiva();
        const respaldo = clonar(previa);
        let nueva;
        try { nueva = datosVariacionDesdeVSlice(j, par.chart, v); } catch (e) { console.error(e); return toast("No se pudo leer ese metadata; el proyecto no se tocó."); }
        const bpmCambia = Math.abs((+nueva.bpm || 0) - (+previa.bpm || 0)) > 1e-6;
        let foto;
        if (bpmCambia) {
            // Otro BPM: las notas se recalculan desde sus tiempos en ms (igual que al abrir el .fnfc).
            foto = nueva;
            if (previa.activeDifficulty && foto.difficulties[previa.activeDifficulty]) foto.activeDifficulty = previa.activeDifficulty;
        } else {
            // Mismo BPM: solo cambian los datos del metadata; notas y eventos quedan intactos.
            foto = { ...previa };
            ["songName", "author", "charter", "bpm", "player", "opponent", "girlfriend", "album", "difficulty", "ratings", "stickerPack", "stage", "timeChanges"].forEach((k) => { if (nueva[k] !== undefined) foto[k] = nueva[k]; });
            foto.metaExtra = { ...(previa.metaExtra || {}), ...(nueva.metaExtra || {}) };
            // dificultades que lista el metadata y aún no existen → vacías (comparten eventos)
            const lista = j.playData && Array.isArray(j.playData.difficulties) ? j.playData.difficulties.map(String) : [];
            const difs = { ...(previa.difficulties || {}) };
            const ev = previa.events || {};
            lista.forEach((d) => { if (d && !difs[d]) difs[d] = { notes: {}, events: ev }; });
            foto.difficulties = difs;
        }
        if (!aplicarSeguro(foto, respaldo)) return toast("No se pudo importar el metadata; el proyecto se dejó como estaba.");
        toast(`${gcdTx("Metadata importado en")} «${v === "default" ? "Default" : v}»` + (bpmCambia ? ` · BPM ${foto.bpm}` : ""));
    };
})();
