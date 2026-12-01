// V0.8.3 — Pantalla de carga al entrar a los editores (Chart / Stage / Animation / Camera).
// Se muestra al instante, cubre el montaje del editor (sin parpadeos) y se oculta cuando ya está listo.
(function () {
    const T = {
        chart: ["Chart Editor", "fa-music", "#ff4fa3", "#8a2be2", "Cargando el chart…"],
        stage: ["Stage Editor", "fa-mountain-sun", "#ffb547", "#e2552b", "Montando el escenario…"],
        anim: ["Animation Editor", "fa-person-running", "#c9ced6", "#5d636d", "Preparando el personaje…"],
        cam: ["Camera Editor", "fa-video", "#2fe08a", "#0b8f6a", "Preparando las cámaras…"],
    };
    const css = document.createElement("style");
    css.textContent = `
#gcd-carga{position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;
 background:radial-gradient(circle at 50% 40%,color-mix(in srgb,var(--gc1) 22%,#0d0f14) 0%,#07080b 70%);color:#fff;font-family:inherit;
 opacity:0;pointer-events:none;transition:opacity .3s ease}
#gcd-carga.on{opacity:1;pointer-events:all;transition:none}
#gcd-carga .gc-logo{position:relative;width:110px;height:110px;display:flex;align-items:center;justify-content:center}
#gcd-carga .gc-logo i{font-size:42px;color:var(--gc1);filter:drop-shadow(0 0 14px var(--gc1));animation:gcPulso 1.2s ease-in-out infinite}
#gcd-carga .gc-logo img{width:64px;height:64px;object-fit:contain;filter:drop-shadow(0 0 12px var(--gc1));animation:gcPulso 1.2s ease-in-out infinite}
#gcd-carga .gc-ring{position:absolute;inset:0;border-radius:50%!important;box-sizing:border-box;border:5px solid color-mix(in srgb,var(--gc1) 18%,transparent);border-top-color:var(--gc1);border-right-color:var(--gc2);animation:gcGiro .9s linear infinite}
#gcd-carga .gc-tit{font-size:26px;letter-spacing:2px;text-transform:uppercase;background:linear-gradient(90deg,var(--gc1),var(--gc2));-webkit-background-clip:text;background-clip:text;color:transparent}
#gcd-carga .gc-sub{font-size:14px;opacity:.75}
#gcd-carga .gc-bar{width:min(260px,70vw);height:5px;border-radius:3px;background:rgba(255,255,255,.08);overflow:hidden}
#gcd-carga .gc-bar b{display:block;width:40%;height:100%;border-radius:3px;background:linear-gradient(90deg,var(--gc2),var(--gc1));animation:gcBarra 1.1s ease-in-out infinite}
#gcd-carga .gc-ver{position:absolute;bottom:14px;font-size:11px;opacity:.4;letter-spacing:1px}
#gcd-carga .gc-marca{width:min(220px,46vw);max-height:22vh;height:auto;object-fit:contain;filter:drop-shadow(0 6px 0 rgba(0,0,0,.45)) drop-shadow(0 0 18px var(--gc1));animation:gcPulso 1.2s ease-in-out infinite}
@media (max-height:480px){#gcd-carga{gap:10px}#gcd-carga .gc-marca{max-height:20vh}#gcd-carga .gc-logo{width:74px;height:74px}#gcd-carga .gc-tit{font-size:20px}}
@keyframes gcGiro{to{transform:rotate(360deg)}}@keyframes gcPulso{50%{transform:scale(.88);opacity:.75}}
@keyframes gcBarra{0%{transform:translateX(-100%)}100%{transform:translateX(260%)}}
@media (prefers-reduced-motion:reduce){#gcd-carga *{animation-duration:3s!important}}`;
    document.head.appendChild(css);
    let el, cuenta = 0, desde = 0, tSeg;
    const MIN_MS = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches ? 350 : 850;
    function mostrar(tipo) {
        const t = T[tipo] || T.chart;
        if (!el) { el = document.createElement("div"); el.id = "gcd-carga"; el.setAttribute("role", "status"); el.setAttribute("aria-live", "polite"); document.body.appendChild(el); }
        el.style.setProperty("--gc1", t[2]); el.style.setProperty("--gc2", t[3]);
        el.innerHTML = `<img class="gc-marca" src="Interfaz/Iconos/GCD.png?v=083t32" alt="GCD" draggable="false" onerror="this.remove()"><div class="gc-logo"><div class="gc-ring"></div>${(window.gcdIconos && gcdIconos.ya("load-" + tipo)) ? `<img src="${encodeURI(gcdIconos.ya("load-" + tipo))}" alt="">` : `<i class="fa-solid ${t[1]}"></i>`}</div><div class="gc-tit">${t[0]}</div><div class="gc-sub">${t[4]}</div><div class="gc-bar"><b></b></div><div class="gc-ver">CHART EDITOR GCD · V0.8.3</div>`;
        if (!cuenta) desde = performance.now();
        cuenta++; el.offsetWidth; el.classList.add("on");
        clearTimeout(tSeg); tSeg = setTimeout(() => { cuenta = 0; ocultar(true); }, 20000); // seguridad
    }
    function ocultar(forzar) {
        if (!forzar && --cuenta > 0) return; cuenta = 0;
        const resto = Math.max(0, MIN_MS - (performance.now() - desde)); // siempre visible un momento (se nota la espera)
        // espera 2 frames para que el editor ya esté pintado antes de desvanecer
        setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(() => { if (!cuenta && el) el.classList.remove("on"); })), resto);
    }
    window.gcdCarga = { mostrar, ocultar };
    function envolver(nombre, tipo, cond) {
        const f = window[nombre]; if (typeof f !== "function" || f._gcdCarga) return;
        const w = function () {
            if (cond && !cond.apply(this, arguments)) return f.apply(this, arguments);
            mostrar(tipo); let r;
            try { r = f.apply(this, arguments); } catch (e) { ocultar(); throw e; }
            if (r && typeof r.then === "function") r.then(() => ocultar(), () => ocultar()); else ocultar();
            return r;
        };
        w._gcdCarga = true; window[nombre] = w;
    }
    function instalar() {
        envolver("crearProyectoFinalFiel", "chart", () => {
            // solo si el asistente está completo (si falta algo, el aviso sale sin la pantalla de carga encima)
            const inst = document.getElementById("file-inst"), n = document.getElementById("song-name"), b = parseFloat((document.getElementById("song-bpm") || {}).value);
            return !!(inst && inst.files && inst.files[0] && n && n.value.trim() && b >= 20 && b <= 400);
        });
        envolver("cargarProyectoDesdeArchivo", "chart");
        const conArchivo = (inp) => !!(inp && inp.files && inp.files.length);
        envolver("procesarArchivoFNFC", "chart", conArchivo);   // Import .fnfc del asistente
        envolver("importarArchivoFNFS", "stage", conArchivo);   // Importar stage .fnfs
        envolver("abrirStageEditorCon", "stage");
        envolver("aeAbrir", "anim");
        envolver("ceAbrirArchivado", "cam");
        envolver("ceCargar", "cam"); // abrir desde la ventana de datos / importar cámara (la parte que tarda)
        envolver("ceAbrirEditor", "cam", () => { const ed = document.getElementById("cam-editor"); return !ed || ed.hidden; });
    }
    if (document.readyState === "complete") instalar(); else window.addEventListener("load", instalar);
})();
