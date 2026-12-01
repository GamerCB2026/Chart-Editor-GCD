// V0.8.3 pg15 — Timing (Preview #4): timeChanges + Song start + playhead + sync grilla.
(function () {
    function toast(m) { if (typeof mostrarToastGCD === "function") mostrarToastGCD(m); else console.log(m); }

    function chartActualGCD() {
        return (typeof currentChartData !== "undefined" && currentChartData) ? currentChartData : null;
    }

    function meta() {
        if (!chartActualGCD()) return null;
        if (!Array.isArray(currentChartData.timeChanges) || !currentChartData.timeChanges.length) {
            currentChartData.timeChanges = [{
                t: 0, b: 0, bpm: currentChartData.bpm || 100,
                n: currentChartData.beatsPerMeasure || 4,
                d: currentChartData.beatNote || 4, bt: 0
            }];
        }
        return currentChartData.timeChanges;
    }

    function fmtMs(ms) {
        const s = Math.max(0, Number(ms) || 0) / 1000;
        const m = Math.floor(s / 60);
        const r = s - m * 60;
        return `${m}:${r.toFixed(2).padStart(5, "0")}`;
    }

    /** BPM / n / d activos en un tiempo ms (lista timeChanges). */
    window.timingEnMsGCD = function (ms) {
        const list = (chartActualGCD() && currentChartData.timeChanges) || [];
        let best = list[0] || { bpm: (currentChartData && currentChartData.bpm) || 100, n: 4, d: 4, t: 0, b: 0 };
        const t = Math.max(0, Number(ms) || 0);
        for (let i = 0; i < list.length; i++) {
            if ((Number(list[i].t) || 0) <= t) best = list[i];
            else break;
        }
        return {
            bpm: Number(best.bpm) || 100,
            n: Number(best.n) || 4,
            d: Number(best.d) || 4,
            t: Number(best.t) || 0,
            b: Number(best.b) || Number(best.bt) || 0
        };
    };

    /** ms → beat usando timeChanges (acumulando por segmentos). */
    window.msABeatTimingGCD = function (ms) {
        const list = meta();
        if (!list || !list.length) {
            const bpm = (currentChartData && currentChartData.bpm) || 100;
            return (Math.max(0, ms) / 1000) * (bpm / 60);
        }
        const t = Math.max(0, Number(ms) || 0);
        let beat = 0;
        for (let i = 0; i < list.length; i++) {
            const cur = list[i];
            const t0 = Number(cur.t) || 0;
            const bpm = Number(cur.bpm) || 100;
            const t1 = i + 1 < list.length ? (Number(list[i + 1].t) || 0) : Infinity;
            if (t <= t0) break;
            const span = Math.min(t, t1) - t0;
            beat += (span / 1000) * (bpm / 60);
            if (t < t1) break;
        }
        return beat;
    };

    window.beatAMsTimingGCD = function (beat) {
        const list = meta();
        const bTarget = Math.max(0, Number(beat) || 0);
        if (!list || !list.length) {
            const bpm = (currentChartData && currentChartData.bpm) || 100;
            return (bTarget / (bpm / 60)) * 1000;
        }
        let beatAcc = 0;
        for (let i = 0; i < list.length; i++) {
            const cur = list[i];
            const t0 = Number(cur.t) || 0;
            const bpm = Number(cur.bpm) || 100;
            const t1 = i + 1 < list.length ? (Number(list[i + 1].t) || t0) : t0 + 1e12;
            const segBeats = ((t1 - t0) / 1000) * (bpm / 60);
            if (beatAcc + segBeats >= bTarget || i === list.length - 1) {
                const need = bTarget - beatAcc;
                return t0 + (need / (bpm / 60)) * 1000;
            }
            beatAcc += segBeats;
        }
        return 0;
    };

    function sincronizarDesdeSongStart() {
        const list = meta(); if (!list) return;
        const tc0 = list[0];
        currentChartData.bpm = Number(tc0.bpm) || 100;
        currentChartData.beatsPerMeasure = Number(tc0.n) || 4;
        currentChartData.beatNote = Number(tc0.d) || 4;
        const bpmInp = document.getElementById("metadata-bpm");
        if (bpmInp) bpmInp.value = currentChartData.bpm;
        if (typeof actualizarBPMUI === "function") try { actualizarBPMUI(); } catch (e) {}
        const bpmDisp = document.getElementById("display-song-bpm");
        if (bpmDisp) bpmDisp.textContent = `BPM: ${currentChartData.bpm}`;
        if (typeof recalcularLargoChartDesdeAudioGCD === "function") recalcularLargoChartDesdeAudioGCD();
        // Reaplicar líneas de beat/compás sin destruir notas si hay helper; si no, regenera.
        if (typeof aplicarLineasCompasGCD === "function") aplicarLineasCompasGCD();
        else if (typeof generarEstructuraGrilla === "function" && currentChartData.totalRows) {
            const notas = currentChartData.notes;
            const events = currentChartData.events;
            generarEstructuraGrilla(currentChartData.totalRows);
            if (typeof pintarNotasActuales === "function") pintarNotasActuales();
            if (typeof pintarEventosActuales === "function") pintarEventosActuales();
            currentChartData.notes = notas;
            currentChartData.events = events;
        }
        if (typeof programarAutoguardado === "function") programarAutoguardado();
    }

    window.aplicarLineasCompasGCD = function () {
        if (!chartActualGCD()) return;
        const n = Number((currentChartData.timeChanges && currentChartData.timeChanges[0] && currentChartData.timeChanges[0].n)
            || currentChartData.beatsPerMeasure || 4) || 4;
        const stepsPerBeat = 4;
        const stepsPerMeasure = Math.max(1, n * stepsPerBeat);
        document.querySelectorAll(".grid-cell").forEach((cell) => {
            const id = cell.id || "";
            let f = -1;
            const m1 = id.match(/^cell-(\d+)-/);
            const m2 = id.match(/^event-cell-(\d+)/);
            if (m1) f = +m1[1];
            else if (m2) f = +m2[1];
            if (f < 0) return;
            cell.classList.toggle("beat-line", f % stepsPerBeat === 0);
            cell.classList.toggle("measure-line", f % stepsPerMeasure === 0);
        });
    };

    function asegurarVentana() {
        let w = document.getElementById("timing-window");
        if (w) return w;
        w = document.createElement("div");
        w.id = "timing-window";
        w.className = "floating-editor-window timing-window-p4";
        w.innerHTML = `
          <div class="floating-window-header timing-header-pink" id="timing-window-header" data-drag-handle>
            <div class="floating-window-title"><i class="fa-solid fa-clock"></i> Timing</div>
            <button class="floating-window-minimize" type="button" aria-label="Minimizar"><i class="fa-solid fa-minus"></i></button>
            <button class="floating-window-close" type="button" aria-label="Cerrar"><i class="fa-solid fa-xmark"></i></button>
          </div>
          <div class="floating-window-body" style="padding:12px;max-height:420px;overflow:auto">
            <div id="timing-list" class="timing-list-p4"></div>
            <button type="button" class="difficulty-action-button" id="timing-add" style="width:100%;margin-top:8px">
              <i class="fa-solid fa-plus"></i> Añadir time change en el playhead
            </button>
            <div class="metadata-section-title" style="margin-top:14px">Song start</div>
            <div class="timing-song-start" style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px">
              <label class="events-field-label">BPM
                <input id="timing-start-bpm" class="events-field" type="number" min="1" step="0.001" value="100">
              </label>
              <label class="events-field-label">Beats / compás
                <input id="timing-start-n" class="events-field" type="number" min="1" max="32" step="1" value="4">
              </label>
              <label class="events-field-label">Beat note
                <select id="timing-start-d" class="events-field">
                  <option value="1">1</option><option value="2">2</option>
                  <option value="4" selected>4</option><option value="8">8</option>
                  <option value="16">16</option>
                </select>
              </label>
            </div>
          </div>`;
        document.body.appendChild(w);
        w.querySelector(".floating-window-close").onclick = () => { w.classList.remove("active"); };
        w.querySelector(".floating-window-minimize").onclick = () => w.classList.toggle("minimized");
        w.querySelector("#timing-add").onclick = () => {
            const list = meta(); if (!list) return toast("Abre un chart primero.");
            const tNow = (typeof getMasterSongTime === "function" ? getMasterSongTime() : 0) * 1000;
            const last = list[list.length - 1] || { bpm: 100, n: 4, d: 4 };
            // Evitar duplicar casi el mismo t
            if (list.some((tc) => Math.abs((Number(tc.t) || 0) - tNow) < 2)) {
                toast("Ya hay un time change cerca del playhead");
                return;
            }
            const beat = typeof msABeatTimingGCD === "function" ? msABeatTimingGCD(tNow) : 0;
            list.push({
                t: Math.max(0, Math.round(tNow)),
                b: Math.round(beat * 1000) / 1000,
                bpm: last.bpm || 100,
                n: last.n || 4,
                d: last.d || 4,
                bt: 0
            });
            list.sort((a, b) => (Number(a.t) || 0) - (Number(b.t) || 0));
            if (typeof ejecutarEdicionChart === "function") ejecutarEdicionChart("Timing +", () => {});
            if (typeof recalcularLargoChartDesdeAudioGCD === "function") recalcularLargoChartDesdeAudioGCD();
            pintar(); toast("Time change en " + fmtMs(tNow));
            if (typeof programarAutoguardado === "function") programarAutoguardado();
        };
        const bindStart = () => {
            const list = meta(); if (!list) return;
            const bpm = Math.max(1, +document.getElementById("timing-start-bpm").value || 100);
            const n = Math.max(1, Math.min(32, +document.getElementById("timing-start-n").value || 4));
            const d = Math.max(1, Math.min(32, +document.getElementById("timing-start-d").value || 4));
            list[0].bpm = bpm; list[0].n = n; list[0].d = d; list[0].t = 0; list[0].b = 0;
            sincronizarDesdeSongStart();
            pintar();
        };
        ["timing-start-bpm", "timing-start-n", "timing-start-d"].forEach((id) => {
            w.querySelector("#" + id).addEventListener("change", bindStart);
        });
        if (typeof hacerVentanaFlotanteMovible === "function") hacerVentanaFlotanteMovible(w, w.querySelector(".floating-window-header"));
        else if (typeof makeDraggable === "function") makeDraggable(w);
        return w;
    }

    function pintar() {
        const list = meta();
        const box = document.getElementById("timing-list");
        if (!box) return;
        if (!list) { box.innerHTML = "<p>Abre un chart primero.</p>"; return; }
        box.innerHTML = list.map((tc, i) => {
            const t = Number(tc.t) || 0;
            const bpm = Number(tc.bpm) || 100;
            const n = Number(tc.n) || 4;
            const d = Number(tc.d) || 4;
            const beat = Number(tc.b) || Number(tc.bt) || (typeof msABeatTimingGCD === "function" ? msABeatTimingGCD(t) : 0);
            return `<div class="timing-row-p4" data-i="${i}">
              <div class="timing-row-main"><strong>Beat ${beat.toFixed(3)}</strong> <span>${fmtMs(t)}</span> · ${bpm} BPM, ${n}/${d}</div>
              <div class="timing-row-edit" style="display:grid;grid-template-columns:1fr 1fr 1fr 1fr auto;gap:6px;margin-top:6px">
                <label class="events-field-label">t ms<input class="events-field tm-t" type="number" min="0" step="1" value="${t}" ${i===0?"disabled":""}></label>
                <label class="events-field-label">BPM<input class="events-field tm-bpm" type="number" min="1" step="0.001" value="${bpm}"></label>
                <label class="events-field-label">n<input class="events-field tm-n" type="number" min="1" max="32" value="${n}"></label>
                <label class="events-field-label">d<input class="events-field tm-d" type="number" min="1" max="32" value="${d}"></label>
                <button type="button" class="event-delete-button tm-del" ${i===0?"disabled":""} title="Quitar">×</button>
              </div>
            </div>`;
        }).join("");

        const sBpm = document.getElementById("timing-start-bpm");
        const sN = document.getElementById("timing-start-n");
        const sD = document.getElementById("timing-start-d");
        if (sBpm) sBpm.value = Number(list[0].bpm) || 100;
        if (sN) sN.value = Number(list[0].n) || 4;
        if (sD) sD.value = String(Number(list[0].d) || 4);

        box.querySelectorAll(".timing-row-p4").forEach((row) => {
            const i = +row.dataset.i;
            const apply = () => {
                const tc = list[i]; if (!tc) return;
                if (i > 0) tc.t = Math.max(0, +row.querySelector(".tm-t").value || 0);
                tc.bpm = Math.max(1, +row.querySelector(".tm-bpm").value || 100);
                tc.n = Math.max(1, Math.min(32, +row.querySelector(".tm-n").value || 4));
                tc.d = Math.max(1, Math.min(32, +row.querySelector(".tm-d").value || 4));
                tc.b = typeof msABeatTimingGCD === "function" ? msABeatTimingGCD(tc.t) : (tc.b || 0);
                if (i === 0) sincronizarDesdeSongStart();
                else {
                    if (typeof recalcularLargoChartDesdeAudioGCD === "function") recalcularLargoChartDesdeAudioGCD();
                    if (typeof programarAutoguardado === "function") programarAutoguardado();
                }
                pintar();
            };
            row.querySelectorAll("input").forEach((inp) => inp.addEventListener("change", apply));
            const del = row.querySelector(".tm-del");
            if (del) del.onclick = () => {
                if (i === 0) return;
                list.splice(i, 1);
                if (typeof recalcularLargoChartDesdeAudioGCD === "function") recalcularLargoChartDesdeAudioGCD();
                pintar();
                toast("Time change eliminado");
                if (typeof programarAutoguardado === "function") programarAutoguardado();
            };
        });
    }

    window.abrirVentanaTimingGCD = function () {
        const w = asegurarVentana();
        w.classList.add("active");
        w.classList.remove("minimized");
        pintar();
        if (!w.style.left) w.style.left = "72px";
        if (!w.style.top) w.style.top = "96px";
        if (typeof hacerVentanaFlotanteMovible === "function") hacerVentanaFlotanteMovible(w, w.querySelector(".floating-window-header"));
    };
})();
