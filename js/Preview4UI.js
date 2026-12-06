// V0.8.3 pg15 — Preview #4 UI helpers (View, variation modal, difficulty footer, visualizer).
(function () {
    function toast(m) { if (typeof mostrarToastGCD === "function") mostrarToastGCD(m); else console.log(m); }

    function marcarCheckVista(id, on) {
        document.getElementById(id)?.classList.toggle("checked", !!on);
        document.getElementById(id)?.classList.toggle("active", !!on);
    }
    // ---- View: downscroll / waveforms / zoom ----
    window.alternarDownscrollGCD = function () {
        document.documentElement.classList.toggle("gcd-downscroll");
        const on = document.documentElement.classList.contains("gcd-downscroll");
        marcarCheckVista("menu-item-downscroll", on);
        try { localStorage.setItem("gcd-downscroll", on ? "1" : "0"); } catch (e) {}
    };
    window.alternarWaveformsVistaGCD = function () {
        document.documentElement.classList.toggle("gcd-hide-waveforms");
        const hidden = document.documentElement.classList.contains("gcd-hide-waveforms");
        marcarCheckVista("menu-item-waveforms", !hidden);
        try { localStorage.setItem("gcd-waveforms", hidden ? "0" : "1"); } catch (e) {}
        if (typeof actualizarWaveforms === "function") actualizarWaveforms(null, true);
    };
    window.alternarWaveformInstGCD = function () {
        document.documentElement.classList.toggle("gcd-show-wave-inst");
        const on = document.documentElement.classList.contains("gcd-show-wave-inst");
        marcarCheckVista("menu-item-wave-inst", on);
        try { localStorage.setItem("gcd-wave-inst", on ? "1" : "0"); } catch (e) {}
        if (typeof actualizarWaveforms === "function") actualizarWaveforms(null, true);
    };
    window.zoomGrillaGCD = function (dir) {
        if (typeof globalZoomFactor !== "number") window.globalZoomFactor = 1;
        if (dir === 0) globalZoomFactor = 1;
        else globalZoomFactor = Math.max(0.4, Math.min(2.5, globalZoomFactor + (dir > 0 ? 0.1 : -0.1)));
        if (typeof actualizarAlturaScroll === "function") actualizarAlturaScroll();
        else if (typeof aplicarZoomGrilla === "function") aplicarZoomGrilla();
        if (typeof actualizarWaveforms === "function") actualizarWaveforms(null, true);
        toast(`Zoom ${Math.round(globalZoomFactor * 100)}%`);
    };

    try {
        // pg17: una sola vez, apaga Downscroll si quedó guardado en ON por el fallo anterior.
        if (localStorage.getItem("gcd-ds-mig-pg17") !== "1") {
            localStorage.setItem("gcd-downscroll", "0");
            localStorage.setItem("gcd-ds-mig-pg17", "1");
        }
        document.documentElement.classList.remove("gcd-downscroll");
        if (localStorage.getItem("gcd-downscroll") === "1") {
            document.documentElement.classList.add("gcd-downscroll");
        }
        marcarCheckVista("menu-item-downscroll", document.documentElement.classList.contains("gcd-downscroll"));
        // pg18: las ondas estaban dibujadas pero tapadas; se fuerza ON una vez.
        if (localStorage.getItem("gcd-wave-mig-pg18") !== "1") {
            localStorage.setItem("gcd-waveforms", "1");
            localStorage.setItem("gcd-wave-mig-pg18", "1");
        }
        if (localStorage.getItem("gcd-waveforms") === "0") {
            document.documentElement.classList.add("gcd-hide-waveforms");
        } else {
            document.documentElement.classList.remove("gcd-hide-waveforms");
        }
        marcarCheckVista("menu-item-waveforms", !document.documentElement.classList.contains("gcd-hide-waveforms"));
        document.documentElement.classList.remove("gcd-show-wave-inst");
        if (localStorage.getItem("gcd-wave-inst") === "1") {
            document.documentElement.classList.add("gcd-show-wave-inst");
        }
        marcarCheckVista("menu-item-wave-inst", document.documentElement.classList.contains("gcd-show-wave-inst"));
    } catch (e) {}

    // ---- Visualizer: solo "quitar fondo" (player y opponent por separado) ----
    window.alternarQuitarFondoPersonaje = function (lado) {
        const w = document.getElementById(`char-window-${lado}`);
        if (!w) return;
        w.classList.toggle("char-no-fondo");
        // pg28: al quitar/poner el fondo hay que forzar resize + redibujo (si no, el sprite puede desaparecer).
        try {
            const e = (typeof personajesGCD !== "undefined") ? personajesGCD[lado] : null;
            if (e) e.dibujoClave = null;
            if (typeof ajustarCanvasPersonaje === "function") ajustarCanvasPersonaje(lado);
            if (typeof calcularVistaPersonaje === "function") calcularVistaPersonaje(lado);
            if (typeof dibujarPersonaje === "function") dibujarPersonaje(lado);
            if (typeof iniciarBuclePersonajes === "function") iniciarBuclePersonajes();
        } catch (err) { console.warn("[char-fondo]", err); }
    };

    // ---- Difficulty footer ----
    window.refrescarFooterDificultadGCD = function () {
        if (!currentChartData) return;
        const name = document.getElementById("diff-footer-name");
        const speed = document.getElementById("diff-footer-speed");
        const rank = document.getElementById("diff-footer-rank");
        if (name) name.value = dificultadActiva || "";
        if (speed) {
            const mapa = currentChartData.scrollSpeeds || {};
            speed.value = Number(mapa[dificultadActiva]) > 0 ? mapa[dificultadActiva] : (currentChartData.speed || 1);
        }
        if (rank) {
            const ratings = currentChartData.ratings || {};
            rank.value = Number.isFinite(Number(ratings[dificultadActiva])) ? ratings[dificultadActiva]
                : (Number(currentChartData.difficulty) || 0);
        }
        // Show speed next to difficulty name in tree
        document.querySelectorAll(".difficulty-item.active small").forEach((el) => {
            const sp = document.getElementById("diff-footer-speed");
            if (sp && !/\d+(\.\d+)?x/.test(el.textContent)) {
                /* leave note count; speed is in footer */
            }
        });
    };
    window.aplicarScrollSpeedFooterGCD = function () {
        if (!currentChartData || !dificultadActiva) return;
        const v = parseFloat(document.getElementById("diff-footer-speed")?.value);
        if (!(v > 0)) return;
        currentChartData.speed = v;
        currentChartData.scrollSpeeds = currentChartData.scrollSpeeds || {};
        currentChartData.scrollSpeeds[dificultadActiva] = v;
        const inp = document.getElementById("speed-dummy-input");
        if (inp) inp.value = v;
        if (typeof programarAutoguardado === "function") programarAutoguardado();
        toast(`Scroll speed ${v}x`);
    };
    window.aplicarRankFooterGCD = function () {
        if (!currentChartData || !dificultadActiva) return;
        const v = parseInt(document.getElementById("diff-footer-rank")?.value, 10);
        if (!Number.isFinite(v)) return;
        currentChartData.ratings = currentChartData.ratings || {};
        currentChartData.ratings[dificultadActiva] = v;
        currentChartData.difficulty = v;
        const meta = document.getElementById("metadata-difficulty");
        if (meta) meta.value = v;
        if (typeof programarAutoguardado === "function") programarAutoguardado();
    };
    window.estimarDificultadGCD = function () {
        if (!currentChartData || !dificultadActiva) return toast("Sin chart");
        const notes = currentChartData.notes || {};
        const n = Object.keys(notes).length;
        let sustains = 0;
        Object.values(notes).forEach((arr) => {
            (Array.isArray(arr) ? arr : [arr]).forEach((note) => {
                if (note && Number(note.length || note.l || 0) > 0) sustains++;
            });
        });
        const speed = Number((currentChartData.scrollSpeeds || {})[dificultadActiva] || currentChartData.speed || 1);
        // Heurística simple estilo Estimate del editor oficial
        let rank = Math.round(Math.min(15, Math.max(0, (n / 180) * 6 + sustains / 40 + (speed - 1) * 2)));
        const rankEl = document.getElementById("diff-footer-rank");
        if (rankEl) rankEl.value = rank;
        aplicarRankFooterGCD();
        toast(`Estimate: ${rank} (${n} notas, ${sustains} sustains, ${speed}x)`);
    };

    const _upd = window.actualizarListaDificultades;
    if (typeof _upd === "function") {
        window.actualizarListaDificultades = function () {
            const r = _upd.apply(this, arguments);
            try { refrescarFooterDificultadGCD(); } catch (e) {}
            return r;
        };
    }

    // ---- Add Variation modal ----
    function val(id) { return (document.getElementById(id)?.value || "").trim(); }

    window.abrirModalAddVariationGCD = function () {
        if (!currentChartData) return toast("Abre un chart primero");
        const m = document.getElementById("modal-add-variation");
        if (!m) return;
        document.getElementById("add-var-song").value = currentChartData.songName || currentChartData.name || "";
        document.getElementById("add-var-artist").value = currentChartData.author || currentChartData.artist || "";
        document.getElementById("add-var-charter").value = currentChartData.charter || "";
        document.getElementById("add-var-stage").value = currentChartData.stage || "mainStage";
        document.getElementById("add-var-notestyle").value = currentChartData.noteStyle || "funkin";
        document.getElementById("add-var-album").value = currentChartData.album || "";
        document.getElementById("add-var-stickers").value = currentChartData.stickerPack || "";
        document.getElementById("add-var-player").value = currentChartData.player || "bf";
        document.getElementById("add-var-opponent").value = currentChartData.opponent || "dad";
        document.getElementById("add-var-gf").value = currentChartData.girlfriend || "gf";
        document.getElementById("add-var-bpm").value = currentChartData.bpm || 100;
        document.getElementById("add-var-id").value = "";
        m.hidden = false;
        m.classList.add("active");
    };
    window.cerrarModalAddVariationGCD = function () {
        const m = document.getElementById("modal-add-variation");
        if (m) { m.hidden = true; m.classList.remove("active"); }
    };
    window.confirmarModalAddVariationGCD = async function () {
        const idRaw = val("add-var-id").toLowerCase();
        const validacion = typeof validarNombreVariacion === "function" ? validarNombreVariacion(idRaw) : { nombre: idRaw };
        if (validacion.error) return toast(validacion.error);
        const id = validacion.nombre;
        const ok = await crearVariacionGCD(id);
        if (!ok) return toast("No se pudo crear la variación");
        // Aplicar metadata del modal a la variación activa (recién creada)
        currentChartData.songName = val("add-var-song") || currentChartData.songName;
        currentChartData.author = val("add-var-artist") || currentChartData.author;
        currentChartData.charter = val("add-var-charter") || currentChartData.charter;
        currentChartData.stage = val("add-var-stage") || currentChartData.stage;
        currentChartData.noteStyle = val("add-var-notestyle") || "funkin";
        currentChartData.album = val("add-var-album") || currentChartData.album;
        currentChartData.stickerPack = val("add-var-stickers") || currentChartData.stickerPack;
        currentChartData.player = val("add-var-player") || currentChartData.player;
        currentChartData.opponent = val("add-var-opponent") || currentChartData.opponent;
        currentChartData.girlfriend = val("add-var-gf") || currentChartData.girlfriend;
        const bpm = parseFloat(val("add-var-bpm"));
        if (bpm > 0) {
            currentChartData.bpm = bpm;
            if (!Array.isArray(currentChartData.timeChanges) || !currentChartData.timeChanges.length) {
                currentChartData.timeChanges = [{ t: 0, b: 0, bpm, n: 4, d: 4 }];
            } else {
                currentChartData.timeChanges[0].bpm = bpm;
            }
        }
        currentChartData.metaExtra = Object.assign({}, currentChartData.metaExtra || {}, {
            variacion: id,
            noteStyle: currentChartData.noteStyle,
            album: currentChartData.album,
            stickerPack: currentChartData.stickerPack
        });
        if (typeof sincronizarInterfazDesdeMetadata === "function") {
            try { sincronizarInterfazDesdeMetadata(); } catch (e) {}
        } else if (typeof actualizarMetadataDesdeInterfaz === "function") {
            // fill metadata fields then sync
            const map = {
                "metadata-song-name": "songName",
                "metadata-composer": "author",
                "metadata-charter": "charter",
                "metadata-bpm": "bpm",
                "metadata-album": "album",
                "metadata-stickers": "stickerPack",
                "metadata-player": "player",
                "metadata-opponent": "opponent",
                "metadata-girlfriend": "girlfriend",
                "metadata-stage": "stage"
            };
            Object.entries(map).forEach(([el, key]) => {
                const node = document.getElementById(el);
                if (node && currentChartData[key] != null) node.value = currentChartData[key];
            });
        }
        if (typeof fotoVariacionActiva === "function" && currentChartData.variaciones) {
            currentChartData.variaciones[id] = fotoVariacionActiva();
        }
        if (typeof actualizarListaDificultades === "function") actualizarListaDificultades();
        if (typeof programarAutoguardado === "function") programarAutoguardado();
        cerrarModalAddVariationGCD();
        toast(`Variación «${id}» lista (metadata + chart)`);
    };

    // Ensure noteStyle exported if present
    document.addEventListener("DOMContentLoaded", () => {
        try { refrescarFooterDificultadGCD(); } catch (e) {}
    });
})();
