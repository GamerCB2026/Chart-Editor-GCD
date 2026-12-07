function inicializarWorkspace() {
    document.getElementById("main-menu").classList.add("hidden");
    document.getElementById("editor-workspace").classList.add("active");
    
    document.getElementById("editor-workspace").offsetHeight;

    let intentos = 0;
    let chequearAltura = setInterval(() => {
        if (document.getElementById("scroll-workspace").clientHeight > 0 || intentos > 15) {
            clearInterval(chequearAltura); 
            if (typeof recalcularLargoChartDesdeAudioGCD === "function") recalcularLargoChartDesdeAudioGCD({ sinResync: true });
            actualizarAlturaScroll();
            reposicionarScroll();
            aplicarMuteEstadosUI();
            if (typeof actualizarPanelPersonajes === "function") actualizarPanelPersonajes();
            if (typeof refrescarFooterDificultadGCD === "function") refrescarFooterDificultadGCD();
            
            // Empujoncito extra para forzar a la pantalla a dibujarse
            if (typeof refrescarWaveformsTrasCarga === "function") setTimeout(() => refrescarWaveformsTrasCarga(), 150);
            else setTimeout(() => actualizarWaveforms(null, true), 150);
        }
        intentos++;
    }, 20); 
}

// V0.8.2: panel "Personajes" (port de GCD Plus). Muestra el opponent/player del chart.
function actualizarPanelPersonajes() {
    const datos = typeof currentChartData !== "undefined" && currentChartData ? currentChartData : null;
    const fijar = (id, valor) => {
        const el = document.getElementById(id);
        if (el) { el.textContent = valor || "-"; el.title = valor || ""; }
    };
    fijar("sidebar-name-opponent", datos ? (datos.opponent || "dad") : "");
    fijar("sidebar-name-player", datos ? (datos.player || "bf") : "");
}

// Unifica events en una sola referencia compartida entre chart.events y todas las dificultades.
function asegurarEventosCompartidos(chart) {
    if (!chart || typeof chart !== "object") return;
    const shared = (chart.events && typeof chart.events === "object" && !Array.isArray(chart.events))
        ? chart.events
        : {};
    if (chart.difficulties && typeof chart.difficulties === "object" && !Array.isArray(chart.difficulties)) {
        Object.keys(chart.difficulties).forEach((nombre) => {
            const ev = chart.difficulties[nombre] && chart.difficulties[nombre].events;
            if (ev && typeof ev === "object" && !Array.isArray(ev) && ev !== shared) {
                Object.keys(ev).forEach((clave) => {
                    if (!(clave in shared)) shared[clave] = ev[clave];
                });
            }
        });
        Object.keys(chart.difficulties).forEach((nombre) => {
            if (!chart.difficulties[nombre] || typeof chart.difficulties[nombre] !== "object") {
                chart.difficulties[nombre] = { notes: {}, events: shared };
            } else {
                chart.difficulties[nombre].events = shared;
            }
        });
    }
    chart.events = shared;
}

function asegurarDificultadesChart(chart) {
    const tieneMapaDeDificultades = chart.difficulties && typeof chart.difficulties === "object" && !Array.isArray(chart.difficulties);
    if (!tieneMapaDeDificultades) {
        const sharedEvents = chart.events && typeof chart.events === "object" && !Array.isArray(chart.events)
            ? chart.events
            : {};
        chart.difficulties = {};
        chart.difficulties.normal = {
            notes: chart.notes && typeof chart.notes === "object" ? chart.notes : {},
            events: sharedEvents
        };
        chart.difficulties.hard = { notes: {}, events: sharedEvents };
        chart.difficulties.easy = { notes: {}, events: sharedEvents };
        chart.events = sharedEvents;
    }
    Object.keys(chart.difficulties).forEach((nombre) => {
        chart.difficulties[nombre].notes ||= {};
        chart.difficulties[nombre].events ||= {};
    });
    asegurarEventosCompartidos(chart);
    chart.activeDifficulty = chart.difficulties[chart.activeDifficulty] ? chart.activeDifficulty : (chart.difficulties.normal ? "normal" : Object.keys(chart.difficulties)[0]);
    dificultadActiva = chart.activeDifficulty;
    chart.notes = chart.difficulties[dificultadActiva].notes;
    chart.events = chart.events; // ya compartido
    actualizarIndicadorDificultad();
}

function guardarDificultadActiva() {
    if (!currentChartData || !dificultadActiva) return;
    if (!currentChartData.difficulties || typeof currentChartData.difficulties !== "object") currentChartData.difficulties = {};
    const sharedEvents = currentChartData.events && typeof currentChartData.events === "object"
        ? currentChartData.events
        : {};
    currentChartData.events = sharedEvents;
    currentChartData.difficulties[dificultadActiva] = {
        notes: currentChartData.notes || {},
        events: sharedEvents
    };
    Object.keys(currentChartData.difficulties).forEach((nombre) => {
        currentChartData.difficulties[nombre].events = sharedEvents;
    });
}

// ---------------------------------------------------------------------
// V0.8.2j: ventana Dificultad en carpetas (Default + variaciones).
// La carpeta "Default" muestra easy / normal / hard (y las añadidas);
// cada variación del .fnfc (songVariations) tiene su propia carpeta.
// Las variaciones viven en js/Variaciones.js.
// ---------------------------------------------------------------------
const DIFICULTADES_BASE_GCD = ["easy", "normal", "hard"];
let carpetasDificultadCerradas = {};      // id de variación -> true si está plegada
let carpetaDificultadSeleccionada = null; // carpeta destino de "Añadir dificultad"
let entradaNuevaDificultad = null;        // { carpeta, valor, error } mientras se escribe el nombre
let entradaNuevaVariacion = null;         // { valor, error } mientras se escribe el ID de variación

function variacionActivaGCD() {
    return (currentChartData && currentChartData.variacionActiva) || "default";
}

// Orden en que se muestran las dificultades de una carpeta.
function ordenDificultadesCarpeta(difs, carpeta) {
    const nombres = Object.keys(difs || {});
    if (carpeta !== "default") return nombres;
    return DIFICULTADES_BASE_GCD.concat(nombres.filter((n) => !DIFICULTADES_BASE_GCD.includes(n)));
}

function escaparHTMLDificultad(texto) {
    return String(texto ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function actualizarListaDificultades() {
    const lista = document.getElementById("difficulty-list");
    if (!lista || !currentChartData) return;
    const activa = variacionActivaGCD();
    const carpetas = typeof listaVariacionesGCD === "function" ? listaVariacionesGCD() : ["default"];
    if (!carpetaDificultadSeleccionada || !carpetas.includes(carpetaDificultadSeleccionada)) carpetaDificultadSeleccionada = activa;
    lista.innerHTML = carpetas.map((carpeta) => {
        const datos = typeof datosVariacionGCD === "function" ? datosVariacionGCD(carpeta) : currentChartData;
        const difs = (datos && datos.difficulties) || {};
        const abierta = !carpetasDificultadCerradas[carpeta];
        const esActiva = carpeta === activa;
        const nombreCarpeta = carpeta === "default" ? "Default" : carpeta;
        const filas = ordenDificultadesCarpeta(difs, carpeta).map((nombre) => {
            const existe = Boolean(difs[nombre]);
            const activo = esActiva && nombre === dificultadActiva;
            const notas = existe ? Object.keys((activo ? currentChartData.notes : difs[nombre].notes) || {}).length : 0;
            const spMap = (activo ? currentChartData.scrollSpeeds : (datos && datos.scrollSpeeds)) || {};
            const sp = Number(spMap[nombre]) > 0 ? Number(spMap[nombre]) : (Number(datos && datos.speed) > 0 ? Number(datos.speed) : 1);
            const detalle = existe ? (notas ? `${notas} notas, ${sp}x` : `Vacía, ${sp}x`) : "Faltante";
            return `<button class="difficulty-item ${activo ? "active" : ""} ${existe ? "" : "missing"}" type="button" data-variacion="${escaparHTMLDificultad(carpeta)}" data-dificultad="${escaparHTMLDificultad(nombre)}" ${existe ? `onclick="seleccionarDificultadGCD('${carpeta}', '${nombre}')"` : "disabled"}>
                <span class="difficulty-item-branch"></span><span class="difficulty-item-name">${escaparHTMLDificultad(nombre)}</span><small>${detalle}</small>
            </button>`;
        }).join("");
        let entrada = "";
        if (entradaNuevaDificultad && entradaNuevaDificultad.carpeta === carpeta) {
            entrada = `<form class="difficulty-new-row" onsubmit="event.preventDefault(); confirmarNuevaDificultad();">
                <span class="difficulty-item-branch"></span>
                <input type="text" id="difficulty-new-name" maxlength="24" autocomplete="off" spellcheck="false" placeholder="Nombre de la dificultad" value="${escaparHTMLDificultad(entradaNuevaDificultad.valor || "")}" oninput="entradaNuevaDificultad && (entradaNuevaDificultad.valor = this.value)" onkeydown="if (event.key === 'Escape') { event.preventDefault(); cancelarNuevaDificultad(); }">
                <button type="submit" class="difficulty-new-ok" title="Añadir" aria-label="Añadir"><i class="fa-solid fa-check"></i></button>
                <button type="button" class="difficulty-new-cancel" title="Cancelar" aria-label="Cancelar" onclick="cancelarNuevaDificultad()"><i class="fa-solid fa-xmark"></i></button>
            </form>
            <div class="difficulty-new-hint ${entradaNuevaDificultad.error ? "error" : ""}">${escaparHTMLDificultad(entradaNuevaDificultad.error || `Se añadirá en «${nombreCarpeta}» debajo de la última.`)}</div>`;
        }
        const cuenta = Object.keys(difs).length;
        return `<div class="difficulty-folder ${abierta ? "open" : ""} ${esActiva ? "current" : ""} ${carpeta === carpetaDificultadSeleccionada ? "selected" : ""}" data-variacion="${escaparHTMLDificultad(carpeta)}">
            <button class="difficulty-folder-row" type="button" onclick="alternarCarpetaDificultad('${carpeta}')" title="${carpeta === "default" ? "Dificultades predeterminadas" : `Variación «${escaparHTMLDificultad(carpeta)}»`}">
                <i class="fa-solid fa-caret-right difficulty-folder-caret"></i>
                <span class="difficulty-folder-icon"><i class="fa-solid ${abierta ? "fa-folder-open" : "fa-folder"}"></i></span>
                <span class="difficulty-folder-name">${escaparHTMLDificultad(nombreCarpeta)}</span>
                ${carpeta === "default" ? "" : '<span class="difficulty-folder-tag">VARIACIÓN</span>'}
                <small class="difficulty-folder-count">${cuenta}</small>
            </button>
            <div class="difficulty-folder-items">${filas}${entrada}</div>
        </div>`;
    }).join("") + (entradaNuevaVariacion ? `<form class="difficulty-variation-new-row" onsubmit="event.preventDefault(); confirmarNuevaVariacion();">
        <input type="text" id="difficulty-variation-new-name" maxlength="32" autocomplete="off" spellcheck="false" placeholder="ID de variación (ej. player)" value="${escaparHTMLDificultad(entradaNuevaVariacion.valor || "")}" oninput="entradaNuevaVariacion && (entradaNuevaVariacion.valor = this.value)" onkeydown="if (event.key === 'Escape') { event.preventDefault(); cancelarNuevaVariacion(); }">
        <button type="submit" class="difficulty-new-ok" title="Crear variación" aria-label="Crear variación"><i class="fa-solid fa-check"></i></button>
        <button type="button" class="difficulty-new-cancel" title="Cancelar" aria-label="Cancelar" onclick="cancelarNuevaVariacion()"><i class="fa-solid fa-xmark"></i></button>
    </form><div class="difficulty-new-hint ${entradaNuevaVariacion.error ? "error" : ""}">${escaparHTMLDificultad(entradaNuevaVariacion.error || "ID V-Slice: empieza con letra minúscula y usa solo letras o números (mínimo 2).")}</div>` : "");
    const estado = document.querySelector("#difficulty-window .events-window-status");
    if (estado) estado.textContent = carpetas.length > 1 ? `MULTI · ${carpetas.length}` : "MULTI";
    const inputNuevo = entradaNuevaDificultad
        ? document.getElementById("difficulty-new-name")
        : document.getElementById("difficulty-variation-new-name");
    if (inputNuevo && document.activeElement !== inputNuevo) {
        inputNuevo.focus();
        try { inputNuevo.setSelectionRange(inputNuevo.value.length, inputNuevo.value.length); } catch (e) { }
    }
}

function alternarCarpetaDificultad(carpeta) {
    if (carpetaDificultadSeleccionada === carpeta || carpetasDificultadCerradas[carpeta]) {
        carpetasDificultadCerradas[carpeta] = !carpetasDificultadCerradas[carpeta];
    }
    carpetaDificultadSeleccionada = carpeta;
    actualizarListaDificultades();
}

// Click en una dificultad de cualquier carpeta.
async function seleccionarDificultadGCD(carpeta, nombre) {
    if (!currentChartData) return false;
    carpetaDificultadSeleccionada = carpeta;
    if (carpeta === variacionActivaGCD()) {
        cambiarDificultad(nombre);
        actualizarListaDificultades();
        return true;
    }
    if (typeof cambiarVariacionGCD === "function") return cambiarVariacionGCD(carpeta, nombre);
    return false;
}

// Velocidad por dificultad (scrollSpeed de V-Slice).
function guardarVelocidadDificultad() {
    if (!currentChartData || !dificultadActiva) return;
    const input = document.getElementById("speed-dummy-input");
    const v = parseFloat(input ? input.value : currentChartData.speed);
    if (Number.isFinite(v) && v > 0) currentChartData.speed = v;
    if (!currentChartData.scrollSpeeds || typeof currentChartData.scrollSpeeds !== "object") currentChartData.scrollSpeeds = {};
    currentChartData.scrollSpeeds[dificultadActiva] = currentChartData.speed || 1;
}

function cargarVelocidadDificultad() {
    if (!currentChartData) return;
    const mapa = currentChartData.scrollSpeeds || {};
    const v = parseFloat(mapa[dificultadActiva]);
    if (Number.isFinite(v) && v > 0) currentChartData.speed = v;
    const input = document.getElementById("speed-dummy-input");
    if (input) input.value = currentChartData.speed || 1;
}

function cambiarDificultad(nombre) {
    if (!currentChartData) return;
    if (!currentChartData.difficulties[nombre] || nombre === dificultadActiva) return;
    guardarVelocidadDificultad();
    guardarDificultadActiva();
    dificultadActiva = nombre;
    currentChartData.activeDifficulty = nombre;
    currentChartData.notes = currentChartData.difficulties[nombre].notes;
    cargarVelocidadDificultad();
    // Events compartidos: no apuntar a otro objeto vacío por dificultad
    asegurarEventosCompartidos(currentChartData);
    deseleccionarNotaActual();
    deseleccionarEventoActual();
    generarEstructuraGrilla(currentChartData.totalRows);
    pintarNotasActuales();
    pintarEventosActuales();
    actualizarListaDificultades();
    actualizarIndicadorDificultad();
    if (typeof actualizarEstadoMenuEditor === "function") actualizarEstadoMenuEditor();
}

function cambiarDificultadSiguiente() {
    if (!currentChartData) return;
    const carpeta = variacionActivaGCD();
    let orden = carpeta === "default"
        ? ["normal", "hard", "easy"].concat(Object.keys(currentChartData.difficulties).filter((n) => !DIFICULTADES_BASE_GCD.includes(n)))
        : Object.keys(currentChartData.difficulties);
    orden = orden.filter((n) => currentChartData.difficulties[n]);
    if (!orden.length) return;
    const indice = orden.indexOf(dificultadActiva);
    cambiarDificultad(orden[(indice + 1) % orden.length]);
}

function actualizarIndicadorDificultad() {
    const indicador = document.getElementById("display-song-difficulty");
    if (!indicador) return;
    const carpeta = variacionActivaGCD();
    indicador.innerText = carpeta === "default"
        ? dificultadActiva.toUpperCase()
        : `${carpeta.toUpperCase()} · ${dificultadActiva.toUpperCase()}`;
}

function abrirVentanaDificultad() {
    const ventana = document.getElementById("difficulty-window");
    const wrapper = document.getElementById("menu-windows-wrapper");
    if (!ventana) return;
    ventana.classList.add("active");
    ventana.classList.remove("minimized");
    ventana.setAttribute("aria-hidden", "false");
    carpetaDificultadSeleccionada = variacionActivaGCD();
    actualizarListaDificultades();
    if (wrapper) wrapper.classList.remove("open");
}

function cerrarVentanaDificultad() {
    const ventana = document.getElementById("difficulty-window");
    if (!ventana) return;
    entradaNuevaDificultad = null;
    entradaNuevaVariacion = null;
    ventana.classList.remove("active");
    ventana.setAttribute("aria-hidden", "true");
}

function alternarMinimizarDificultad() {
    const ventana = document.getElementById("difficulty-window");
    const boton = ventana?.querySelector(".floating-window-minimize i");
    if (!ventana) return;
    ventana.classList.toggle("minimized");
    if (boton) boton.className = ventana.classList.contains("minimized") ? "fa-solid fa-square-plus" : "fa-solid fa-minus";
}

// ---------- Añadir dificultad (con nombre) ----------
function mostrarEntradaNuevaDificultad() {
    if (!currentChartData) return;
    entradaNuevaVariacion = null;
    const carpeta = carpetaDificultadSeleccionada || variacionActivaGCD();
    carpetasDificultadCerradas[carpeta] = false;
    entradaNuevaDificultad = { carpeta, valor: "", error: "" };
    actualizarListaDificultades();
}

function cancelarNuevaDificultad() {
    entradaNuevaDificultad = null;
    actualizarListaDificultades();
}

// "Hard Plus" -> "hard-plus". Devuelve { nombre } o { error }.
function validarNombreDificultad(texto, carpeta) {
    const nombre = String(texto || "").trim().toLowerCase().replace(/\s+/g, "-");
    if (!nombre) return { error: "Escribe el nombre de la dificultad." };
    if (!/^[a-z0-9][a-z0-9_-]*$/.test(nombre)) return { error: "Usa solo letras, números, - o _ (sin acentos)." };
    if (/^\d+$/.test(nombre)) return { error: "El nombre no puede ser solo números." };
    const datos = typeof datosVariacionGCD === "function" ? datosVariacionGCD(carpeta) : currentChartData;
    if (datos && datos.difficulties && datos.difficulties[nombre]) {
        return { error: `«${nombre}» ya existe en ${carpeta === "default" ? "Default" : carpeta}.` };
    }
    return { nombre };
}

async function confirmarNuevaDificultad() {
    if (!entradaNuevaDificultad) return false;
    const input = document.getElementById("difficulty-new-name");
    if (input) entradaNuevaDificultad.valor = input.value;
    const carpeta = entradaNuevaDificultad.carpeta;
    const r = validarNombreDificultad(entradaNuevaDificultad.valor, carpeta);
    if (r.error) {
        entradaNuevaDificultad.error = r.error;
        actualizarListaDificultades();
        return false;
    }
    entradaNuevaDificultad = null;
    return añadirDificultadGCD(carpeta, r.nombre);
}

// Inserta la dificultad (vacía o con notas guardadas) en la carpeta y la selecciona.
async function añadirDificultadGCD(carpeta, nombre, opciones = {}) {
    if (!currentChartData) return false;
    const previa = { variacion: variacionActivaGCD(), dificultad: dificultadActiva };
    if (carpeta === variacionActivaGCD()) guardarDificultadActiva();
    const datos = typeof datosVariacionGCD === "function" ? datosVariacionGCD(carpeta) : currentChartData;
    if (!datos || !datos.difficulties || datos.difficulties[nombre]) return false;
    const eventos = datos.events && typeof datos.events === "object" ? datos.events : (datos.events = {});
    insertarDificultadEnMapa(datos, nombre, { notes: opciones.notas ? JSON.parse(JSON.stringify(opciones.notas)) : {}, events: eventos }, opciones.indice);
    if (opciones.velocidad !== undefined) {
        datos.scrollSpeeds = datos.scrollSpeeds || {};
        datos.scrollSpeeds[nombre] = opciones.velocidad;
    }
    await seleccionarDificultadGCD(carpeta, nombre);
    if (!opciones.sinHistorial && typeof registrarCambioDificultad === "function") {
        registrarCambioDificultad({ accion: "añadir", variacion: carpeta, dificultad: nombre, previa });
    }
    if (!opciones.silencioso && typeof mostrarToastGCD === "function") {
        mostrarToastGCD(`Dificultad «${nombre}» añadida en ${carpeta === "default" ? "Default" : carpeta}`);
    }
    if (typeof programarAutoguardado === "function") programarAutoguardado();
    return true;
}

// Inserta una clave en el mapa difficulties respetando el orden (índice opcional).
function insertarDificultadEnMapa(datos, nombre, valor, indice) {
    const entradas = Object.entries(datos.difficulties).filter(([n]) => n !== nombre);
    const i = Number.isInteger(indice) && indice >= 0 && indice <= entradas.length ? indice : entradas.length;
    entradas.splice(i, 0, [nombre, valor]);
    const nuevo = {};
    entradas.forEach(([n, v]) => { nuevo[n] = v; });
    datos.difficulties = nuevo;
}

// ---------- Añadir variación de canción ----------
function mostrarEntradaNuevaVariacion() {
    if (!currentChartData) return;
    entradaNuevaDificultad = null;
    entradaNuevaVariacion = { valor: "", error: "" };
    actualizarListaDificultades();
}

function cancelarNuevaVariacion() {
    entradaNuevaVariacion = null;
    actualizarListaDificultades();
}

function validarNombreVariacion(texto) {
    const id = String(texto || "").trim().toLowerCase();
    if (!id) return { error: "Escribe el ID de la variación." };
    // Song.validateVariationId() en Funkin acepta IDs no predeterminados con /^[a-z][a-z0-9]+$/.
    if (!/^[a-z][a-z0-9]+$/.test(id)) return { error: "Usa 2 o más caracteres: empieza con letra minúscula y continúa con letras o números." };
    if (typeof listaVariacionesGCD === "function" && listaVariacionesGCD().includes(id)) {
        return { error: `La variación «${id}» ya existe.` };
    }
    return { nombre: id };
}

async function confirmarNuevaVariacion() {
    if (!entradaNuevaVariacion) return false;
    const input = document.getElementById("difficulty-variation-new-name");
    if (input) entradaNuevaVariacion.valor = input.value;
    const validacion = validarNombreVariacion(entradaNuevaVariacion.valor);
    if (validacion.error) {
        entradaNuevaVariacion.error = validacion.error;
        actualizarListaDificultades();
        return false;
    }
    entradaNuevaVariacion = null;
    const creada = await crearVariacionGCD(validacion.nombre);
    if (!creada) actualizarListaDificultades();
    return creada;
}

// ---------- Quitar dificultad ----------
function quitarDificultadActiva(opciones = {}) {
    if (!currentChartData) return false;
    const carpeta = variacionActivaGCD();
    const orden = ordenDificultadesCarpeta(currentChartData.difficulties, carpeta).filter((n) => currentChartData.difficulties[n]);
    if (orden.length <= 1) {
        if (typeof mostrarToastGCD === "function") mostrarToastGCD("La carpeta necesita al menos una dificultad");
        return false;
    }
    guardarVelocidadDificultad();
    guardarDificultadActiva();
    const nombre = dificultadActiva;
    const indiceOrden = orden.indexOf(nombre);
    const indiceMapa = Object.keys(currentChartData.difficulties).indexOf(nombre);
    const guardada = {
        notas: JSON.parse(JSON.stringify(currentChartData.difficulties[nombre].notes || {})),
        velocidad: currentChartData.scrollSpeeds ? currentChartData.scrollSpeeds[nombre] : undefined,
        indice: indiceMapa
    };
    const siguiente = orden[indiceOrden > 0 ? indiceOrden - 1 : 1];
    delete currentChartData.difficulties[nombre];
    if (currentChartData.scrollSpeeds) delete currentChartData.scrollSpeeds[nombre];
    dificultadActiva = siguiente;
    currentChartData.activeDifficulty = siguiente;
    currentChartData.notes = currentChartData.difficulties[siguiente].notes;
    cargarVelocidadDificultad();
    asegurarEventosCompartidos(currentChartData);
    deseleccionarNotaActual();
    deseleccionarEventoActual();
    generarEstructuraGrilla(currentChartData.totalRows);
    pintarNotasActuales();
    pintarEventosActuales();
    actualizarListaDificultades();
    actualizarIndicadorDificultad();
    if (!opciones.sinHistorial && typeof registrarCambioDificultad === "function") {
        registrarCambioDificultad({ accion: "quitar", variacion: carpeta, dificultad: nombre, guardada, siguiente });
    }
    if (!opciones.silencioso && typeof mostrarToastGCD === "function") mostrarToastGCD(`Dificultad «${nombre}» quitada`);
    if (typeof programarAutoguardado === "function") programarAutoguardado();
    if (typeof actualizarEstadoMenuEditor === "function") actualizarEstadoMenuEditor();
    return true;
}

function restaurarDificultadesFaltantes() {
    if (!currentChartData) return;
    if (!currentChartData.difficulties || typeof currentChartData.difficulties !== "object") currentChartData.difficulties = {};
    asegurarEventosCompartidos(currentChartData);
    const sharedEvents = currentChartData.events || {};
    const carpeta = variacionActivaGCD();
    const esperadas = carpeta === "default"
        ? DIFICULTADES_BASE_GCD
        : (Array.isArray(currentChartData.dificultadesOriginales) && currentChartData.dificultadesOriginales.length ? currentChartData.dificultadesOriginales : DIFICULTADES_BASE_GCD);
    const añadidas = [];
    esperadas.forEach((nombre) => {
        if (!currentChartData.difficulties[nombre]) {
            currentChartData.difficulties[nombre] = { notes: {}, events: sharedEvents };
            añadidas.push(nombre);
        } else {
            currentChartData.difficulties[nombre].events = sharedEvents;
        }
    });
    if (carpeta !== "default" && añadidas.length) {
        // Mantener el orden original de la variación.
        const nuevo = {};
        esperadas.forEach((n) => { if (currentChartData.difficulties[n]) nuevo[n] = currentChartData.difficulties[n]; });
        Object.keys(currentChartData.difficulties).forEach((n) => { if (!nuevo[n]) nuevo[n] = currentChartData.difficulties[n]; });
        currentChartData.difficulties = nuevo;
    }
    actualizarListaDificultades();
    if (añadidas.length && typeof mostrarToastGCD === "function") mostrarToastGCD(`Añadidas: ${añadidas.join(", ")}`);
}
 
function pinCapasViewportGCD(workspace) {
    const ws = workspace || document.getElementById("scroll-workspace");
    if (!ws) return;
    const top = (ws.scrollTop || 0) + "px";
    const canvas = document.getElementById("wave-canvas");
    if (canvas && canvas.style.top !== top) canvas.style.top = top;
    const fills = document.getElementById("lane-fills");
    if (fills && typeof currentChartData !== "undefined" && currentChartData) {
        const filasGuia = (typeof FILAS_GUIA_INICIO_GCD === "number") ? FILAS_GUIA_INICIO_GCD : 2;
        const z = (typeof globalZoomFactor === "number" && globalZoomFactor > 0) ? globalZoomFactor : 1;
        const H = ws.clientHeight;
        const scroll = (typeof scrollLogicoGCD === "function") ? scrollLogicoGCD() : (ws.scrollTop || 0);
        const scaled = (currentChartData.totalRows + filasGuia) * alturaCelda * z;
        const gridYTop = (H / 2 - filasGuia * alturaCelda * z) - scroll;
        const y0 = Math.max(0, gridYTop);
        const y1 = Math.min(H, gridYTop + scaled);
        const fTop = ((ws.scrollTop || 0) + y0) + "px";
        const fH = Math.max(0, y1 - y0) + "px";
        if (fills.style.top !== fTop) fills.style.top = fTop;
        if (fills.style.height !== fH) fills.style.height = fH;
    } else if (fills && fills.style.top !== top) {
        fills.style.top = top;
    }
    if (typeof aplicarOffsetScrollGrillaGCD === "function") aplicarOffsetScrollGrillaGCD(ws);
}

function actualizarAlturaScroll() {
    const workspace = document.getElementById("scroll-workspace");
    if (!currentChartData || workspace.clientHeight === 0) return;
    const filasGuia = (typeof FILAS_GUIA_INICIO_GCD === "number") ? FILAS_GUIA_INICIO_GCD : 2;
    const totalHeightPx = (currentChartData.totalRows + filasGuia) * alturaCelda;
    const scaledGridHeight = totalHeightPx * globalZoomFactor;
    const H = workspace.clientHeight;
    
    let inner = document.getElementById("scroll-inner");
    let sizer = document.getElementById("scroll-sizer");
    if (!sizer && workspace) {
        sizer = document.createElement("div");
        sizer.id = "scroll-sizer";
        sizer.setAttribute("aria-hidden", "true");
        workspace.insertBefore(sizer, inner);
    }
    if (sizer) sizer.style.height = (scaledGridHeight + H) + "px";
    if (inner) {
        inner.style.top = "0px";
        inner.style.height = (scaledGridHeight + H) + "px";
        inner.style.transform = "";
    }
    
    const grilla = document.getElementById("grilla-dinamica-container");
    grilla.style.position = "absolute";
    // Time 0 queda en el playhead; las 2 filas guía quedan justo encima (no se puede ir más atrás).
    // Centrar el bloque de 8 carriles (oponente+jugador, anchos iguales).
    // La columna de eventos queda colgando a la derecha; origin en 4 celdas (180px).
    const laneBlock = 8 * alturaCelda;
    grilla.style.top = (H / 2 - filasGuia * alturaCelda * globalZoomFactor) + "px";
    grilla.style.left = "50%";
    grilla.style.transformOrigin = (laneBlock / 2) + "px top";
    grilla.style.transform = `translateX(${-laneBlock / 2}px) scale(${globalZoomFactor})`;
    
    const labels = document.getElementById("lane-labels-wrapper");
    if (labels) labels.style.width = laneBlock * globalZoomFactor + "px";
    
    const laneW = (laneBlock * globalZoomFactor) + "px";
    const canvas = document.getElementById("wave-canvas");
    if (canvas) {
        canvas.style.width = laneW;
        canvas.style.height = H + "px";
    }
    const fills = document.getElementById("lane-fills");
    if (fills) {
        fills.style.width = laneW;
        fills.style.height = H + "px";
    }
    pinCapasViewportGCD(workspace);
    if (typeof sincronizarVentanaGrillaGCD === "function") sincronizarVentanaGrillaGCD(true);
}

const GRID_OVERSCAN_GCD = 8;
let _gridColsGCD = {};
let _gridColOutersGCD = {};
let _gridEventColGCD = null;
let _gridEventOuterGCD = null;
let _gridWinGCD = { f0: 1e9, f1: -1, filas: 0 };
let _gridWinRafGCD = 0;

function yStartVentanaActualGCD() {
    const filasGuia = (typeof FILAS_GUIA_INICIO_GCD === "number") ? FILAS_GUIA_INICIO_GCD : 2;
    const f0 = (_gridWinGCD && Number.isFinite(_gridWinGCD.f0)) ? _gridWinGCD.f0 : 0;
    if (f0 > 1e8 || f0 <= 0) return 0;
    return (f0 + filasGuia) * alturaCelda;
}

// Desplazamiento continuo (pg17): la ventana virtual recicla filas, pero el
// bloque de la grilla debe moverse con el scroll/tiempo, no quedarse fijo
// entre cambios de f0/f1. scroll-inner está anclado al viewport, así que
// restamos el scroll lógico al top.
function aplicarOffsetScrollGrillaGCD(workspace) {
    const ws = workspace || document.getElementById("scroll-workspace");
    const grilla = document.getElementById("grilla-dinamica-container");
    if (!ws || !grilla || ws.clientHeight === 0) return;
    const z = (typeof globalZoomFactor === "number" && globalZoomFactor > 0) ? globalZoomFactor : 1;
    const filasGuia = (typeof FILAS_GUIA_INICIO_GCD === "number") ? FILAS_GUIA_INICIO_GCD : 2;
    const H = ws.clientHeight;
    const baseTop = H / 2 - filasGuia * alturaCelda * z;
    const yStart = yStartVentanaActualGCD();
    // El scroll nativo de #scroll-workspace mueve la grilla (pg17).
    // Solo compensamos la ventana virtual (yStart) para recortar filas.
    const top = (baseTop + yStart * z) + "px";
    if (grilla.style.top !== top) grilla.style.top = top;
    const laneBlock = 8 * alturaCelda;
    const gf = "translateX(" + (-laneBlock / 2) + "px) scale(" + z + ")";
    if (grilla.style.transform !== gf) grilla.style.transform = gf;
    const inner = document.getElementById("scroll-inner");
    if (inner && inner.style.transform) inner.style.transform = "";
}

function peekFilasVentanaGCD() {
    if (!currentChartData) return null;
    const workspace = document.getElementById("scroll-workspace");
    if (!workspace || !workspace.clientHeight) return null;
    const z = (typeof globalZoomFactor === "number" && globalZoomFactor > 0) ? globalZoomFactor : 1;
    const filasGuia = (typeof FILAS_GUIA_INICIO_GCD === "number") ? FILAS_GUIA_INICIO_GCD : 2;
    const H = workspace.clientHeight;
    const scroll = (typeof scrollLogicoGCD === "function") ? scrollLogicoGCD() : (workspace.scrollTop || 0);
    const gridTop = H / 2 - filasGuia * alturaCelda * z;
    const y0 = (scroll - gridTop) / z;
    const y1 = (scroll + H - gridTop) / z;
    const filas = currentChartData.totalRows || 0;
    const f0 = Math.max(0, Math.floor(y0 / alturaCelda) - filasGuia - GRID_OVERSCAN_GCD);
    const f1 = Math.min(filas - 1, Math.ceil(y1 / alturaCelda) - filasGuia + GRID_OVERSCAN_GCD);
    return [f0, f1];
}

function programarVentanaGrillaGCD() {
    // Siempre aplicar el offset continuo este frame; el reciclo de filas puede esperar al rAF.
    pinCapasViewportGCD();
    const peek = peekFilasVentanaGCD();
    if (peek && peek[0] === _gridWinGCD.f0 && peek[1] === _gridWinGCD.f1 && _gridWinGCD.filas === (currentChartData && currentChartData.totalRows)) {
        return;
    }
    if (_gridWinRafGCD) return;
    _gridWinRafGCD = requestAnimationFrame(() => {
        _gridWinRafGCD = 0;
        pinCapasViewportGCD();
        sincronizarVentanaGrillaGCD(false);
    });
}

function pasosCompasGrillaGCD() {
    const beatsPerMeasure = Number((currentChartData && currentChartData.timeChanges && currentChartData.timeChanges[0] && currentChartData.timeChanges[0].n)
        || (currentChartData && currentChartData.beatsPerMeasure) || 4) || 4;
    const stepsPerBeat = 4;
    return { stepsPerBeat, stepsPerMeasure: Math.max(1, beatsPerMeasure * stepsPerBeat) };
}

function crearCeldaVirtualGCD(col, f, c, esEvento, stepsPerBeat, stepsPerMeasure) {
    const filasGuia = (typeof FILAS_GUIA_INICIO_GCD === "number") ? FILAS_GUIA_INICIO_GCD : 2;
    const cell = document.createElement("div");
    cell.className = "grid-cell";
    cell.style.position = "absolute";
    cell.style.top = ((f + filasGuia) * alturaCelda) + "px";
    cell.style.left = "0";
    cell.style.width = "45px";
    cell.style.height = alturaCelda + "px";
    if (typeof window.compasEnStepGCD === "function") {
        const comp = window.compasEnStepGCD(f);
        if (comp.beat) cell.classList.add("beat-line");
        if (comp.measure) cell.classList.add("measure-line");
    } else {
        if (f % stepsPerBeat === 0) cell.classList.add("beat-line");
        if (f % stepsPerMeasure === 0) cell.classList.add("measure-line");
    }
    if (esEvento) {
        cell.id = "event-cell-" + f;
        cell.onclick = (e) => manejarClickCeldaEvento(e, f, cell);
    } else {
        cell.id = "cell-" + f + "-" + c;
        cell.onclick = (e) => manejarClickCelda(e, f, c, cell);
    }
    col.appendChild(cell);
    return cell;
}

function sincronizarVentanaGrillaGCD(force) {
    if (!currentChartData) return;
    const filas = currentChartData.totalRows || 0;
    if (!filas || !_gridEventColGCD) return;
    const workspace = document.getElementById("scroll-workspace");
    if (!workspace || workspace.clientHeight === 0) return;
    const z = (typeof globalZoomFactor === "number" && globalZoomFactor > 0) ? globalZoomFactor : 1;
    const filasGuia = (typeof FILAS_GUIA_INICIO_GCD === "number") ? FILAS_GUIA_INICIO_GCD : 2;
    const H = workspace.clientHeight;
    const scroll = (typeof scrollLogicoGCD === "function") ? scrollLogicoGCD() : (workspace.scrollTop || 0);
    const gridTop = H / 2 - filasGuia * alturaCelda * z;
    const y0 = (scroll - gridTop) / z;
    const y1 = (scroll + H - gridTop) / z;
    let f0 = Math.floor(y0 / alturaCelda) - filasGuia - GRID_OVERSCAN_GCD;
    let f1 = Math.ceil(y1 / alturaCelda) - filasGuia + GRID_OVERSCAN_GCD;
    f0 = Math.max(0, f0);
    f1 = Math.min(filas - 1, f1);
    if (currentChartData.events && typeof duracionEventoStepsGCD === "function") {
        const evs = currentChartData.events;
        for (const k in evs) {
            const f = parseInt(k, 10);
            if (!Number.isFinite(f) || f >= f0 || f > f1) continue;
            const d = Math.max(0, Number(duracionEventoStepsGCD(evs[k])) || 0);
            if (f + d >= f0) f0 = Math.max(0, f);
        }
    }
    if (!force && _gridWinGCD.f0 === f0 && _gridWinGCD.f1 === f1 && _gridWinGCD.filas === filas) {
        aplicarOffsetScrollGrillaGCD(workspace);
        return;
    }

    const yStart = (f0 <= 0) ? 0 : (f0 + filasGuia) * alturaCelda;
    const yEnd = (f1 + filasGuia + 1) * alturaCelda;
    const clipH = Math.max(alturaCelda, yEnd - yStart);
    _gridWinGCD = { f0, f1, filas };
    aplicarOffsetScrollGrillaGCD(workspace);
    const recortar = (outer, inner) => {
        if (!outer || !inner) return;
        outer.style.height = clipH + "px";
        outer.style.overflow = "hidden";
        inner.style.transform = "translateY(" + (-yStart) + "px)";
    };
    for (const c of CARRILES_JUGADOR.concat(CARRILES_OPONENTE)) {
        recortar(_gridColOutersGCD[c], _gridColsGCD[c]);
    }
    recortar(_gridEventOuterGCD, _gridEventColGCD);

    const { stepsPerBeat, stepsPerMeasure } = pasosCompasGrillaGCD();
    const keep = new Set();
    for (let f = f0; f <= f1; f++) keep.add(f);

    const syncCol = (col, c, esEvento) => {
        const created = [];
        if (!col) return created;
        const have = new Set();
        const kids = col.children;
        for (let i = kids.length - 1; i >= 0; i--) {
            const el = kids[i];
            if (el.classList.contains("grid-cell-lead")) continue;
            const id = el.id || "";
            let f = -1;
            if (esEvento) {
                if (id.indexOf("event-cell-") === 0) f = parseInt(id.slice(11), 10);
            } else {
                const dash = id.indexOf("-", 5);
                if (id.indexOf("cell-") === 0 && dash > 5) f = parseInt(id.slice(5, dash), 10);
            }
            if (!Number.isFinite(f) || f < 0 || !keep.has(f)) el.remove();
            else have.add(f);
        }
        for (let f = f0; f <= f1; f++) {
            if (have.has(f)) continue;
            crearCeldaVirtualGCD(col, f, c, esEvento, stepsPerBeat, stepsPerMeasure);
            created.push(f);
        }
        return created;
    };

    const nuevasNotas = [];
    for (const c of CARRILES_JUGADOR.concat(CARRILES_OPONENTE)) {
        const created = syncCol(_gridColsGCD[c], c, false);
        for (let i = 0; i < created.length; i++) nuevasNotas.push([created[i], c]);
    }
    const nuevosEv = syncCol(_gridEventColGCD, 0, true);

    let indice = null;
    if (nuevasNotas.length && typeof pintarCeldaNotasGCD === "function") {
        const notes = (typeof notasActualesGCD === "function") ? notasActualesGCD() : (currentChartData.notes || {});
        if (typeof indiceCeldasNotas === "function") indice = indiceCeldasNotas(notes);
        for (let i = 0; i < nuevasNotas.length; i++) pintarCeldaNotasGCD(nuevasNotas[i][0], nuevasNotas[i][1], indice);
    }
    if (nuevosEv.length && typeof pintarFilaEventosGCD === "function") {
        for (let i = 0; i < nuevosEv.length; i++) pintarFilaEventosGCD(nuevosEv[i]);
    }
    pintarSustainsHuerfanosGCD(f0, f1);
}

// Colas de sustain cuya cabeza ya salió por arriba del viewport:
// se pintan en el inner de la columna (no en la celda) para que el recorte
// de la ventana deje ver el tramo visible, con la longitud y el color correctos.
function pintarSustainsHuerfanosGCD(f0, f1) {
    const cols = (typeof _gridColsGCD !== "undefined") ? _gridColsGCD : {};
    for (const c in cols) {
        const inner = cols[c];
        if (!inner) continue;
        const olds = inner.querySelectorAll(".sustain-orphan");
        for (let i = 0; i < olds.length; i++) olds[i].remove();
    }
    if (!currentChartData) return;
    const notes = (typeof notasActualesGCD === "function") ? notasActualesGCD() : (currentChartData.notes || {});
    if (!notes) return;
    const filasGuia = (typeof FILAS_GUIA_INICIO_GCD === "number") ? FILAS_GUIA_INICIO_GCD : 2;
    const winF0 = (typeof f0 === "number") ? f0 : (_gridWinGCD && _gridWinGCD.f0);
    const winF1 = (typeof f1 === "number") ? f1 : (_gridWinGCD && _gridWinGCD.f1);
    if (!Number.isFinite(winF0) || !Number.isFinite(winF1) || winF0 > 1e8) return;
    for (const key in notes) {
        const nota = notes[key];
        const len = Math.max(0, parseInt(nota && nota.len, 10) || 0);
        if (len <= 0) continue;
        let f, c;
        if (typeof partesClaveNotaGCD === "function") {
            const p = partesClaveNotaGCD(key);
            f = p.f; c = p.c;
        } else {
            const parts = String(key).split("-");
            f = parseInt(parts[0], 10);
            c = parseInt(parts[1], 10);
        }
        if (!Number.isFinite(f) || !Number.isFinite(c)) continue;
        // Solo las que empezaron antes de la ventana y todavía cruzan filas visibles.
        if (f >= winF0) continue;
        if (f + len < winF0) continue;
        const inner = cols[c];
        if (!inner) continue;
        const line = document.createElement("div");
        line.className = "sustain-line sustain-orphan sustain-col-" + (c % 4);
        line.style.top = ((f + filasGuia) * alturaCelda + 22) + "px";
        line.style.height = (len * alturaCelda) + "px";
        inner.appendChild(line);
    }
}

function generarEstructuraGrilla(filas) {
    // V0.8.2 Event Update: la grilla se reconstruye sin clases de selección.
    // pg19: solo se materializan las filas visibles (más overscan), no las 2000+.
    if (typeof notasSeleccionadas !== "undefined") notasSeleccionadas.clear();
    notaSeleccionada = null;
    const jugador = document.getElementById("cols-jugador");
    const oponente = document.getElementById("cols-oponente");
    const events = document.getElementById("cols-events");
    jugador.innerHTML = "";
    oponente.innerHTML = "";
    events.innerHTML = "";
    _gridColsGCD = {};
    _gridColOutersGCD = {};
    _gridEventColGCD = null;
    _gridEventOuterGCD = null;
    _gridWinGCD = { f0: 1e9, f1: -1, filas: 0 };

    const filasGuia = (typeof FILAS_GUIA_INICIO_GCD === "number") ? FILAS_GUIA_INICIO_GCD : 2;
    const colH = (filas + filasGuia) * alturaCelda;
    const agregarGuiaInicio = (col) => {
        for (let i = 0; i < filasGuia; i++) {
            const guia = document.createElement("div");
            guia.className = "grid-cell grid-cell-lead";
            guia.style.position = "absolute";
            guia.style.top = (i * alturaCelda) + "px";
            guia.style.left = "0";
            guia.style.width = "45px";
            guia.style.height = alturaCelda + "px";
            guia.title = "Inicio del chart (no se pueden colocar flechas)";
            col.appendChild(guia);
        }
    };
    const makeCol = (parent, extraClass) => {
        const col = document.createElement("div");
        col.className = extraClass ? ("grid-column " + extraClass) : "grid-column";
        col.style.position = "relative";
        col.style.height = colH + "px";
        col.style.overflow = "hidden";
        col.style.flex = "0 0 45px";
        const inner = document.createElement("div");
        inner.className = "grid-column-inner";
        inner.style.position = "relative";
        inner.style.width = "45px";
        inner.style.height = colH + "px";
        agregarGuiaInicio(inner);
        col.appendChild(inner);
        parent.appendChild(col);
        return { outer: col, inner: inner };
    };

    for (const c of CARRILES_JUGADOR) {
        const made = makeCol(jugador);
        _gridColOutersGCD[c] = made.outer;
        _gridColsGCD[c] = made.inner;
    }
    for (const c of CARRILES_OPONENTE) {
        const made = makeCol(oponente);
        _gridColOutersGCD[c] = made.outer;
        _gridColsGCD[c] = made.inner;
    }
    const evMade = makeCol(events, "events-column");
    _gridEventOuterGCD = evMade.outer;
    _gridEventColGCD = evMade.inner;
    sincronizarVentanaGrillaGCD(true);
}

function manejarClickCeldaEvento(e, f, cell) {
    e.stopPropagation();
    if (!currentChartData.events) {
        currentChartData.events = {};
        asegurarEventosCompartidos(currentChartData);
    }
    const aditivo = (typeof modoMultiSeleccion !== "undefined" && modoMultiSeleccion) || e.shiftKey || e.ctrlKey || e.metaKey;
    const claves = typeof clavesEventosFila === "function" ? clavesEventosFila(f) : (currentChartData.events[f] ? [String(f)] : []);

    // V0.8.2k: Alt + clic en una casilla con eventos añade otro pegado.
    if (claves.length && e.altKey && typeof apilarEventoEnCasillaGCD === "function") {
        seleccionarEvento(claves[claves.length - 1]);
        apilarEventoEnCasillaGCD(typeof tipoEventoNuevoGCD !== "undefined" ? tipoEventoNuevoGCD : undefined);
        return;
    }
    if (claves.length) {
        if (aditivo) alternarSeleccionEvento(claves[0]);
        else if (claves.length === 1 && eventoEsUnicaSeleccionGCD(claves[0])) eliminarEventoClaveGCD(claves[0]);
        else seleccionarEvento(claves[0]);
        return;
    }
    // V0.8.2 Event Update: crea el tipo elegido en "Tipo de evento" (js/EventosGCD.js).
    const nuevoEvento = typeof crearEventoPorTipoGCD === "function"
        ? crearEventoPorTipoGCD(typeof tipoEventoNuevoGCD !== "undefined" ? tipoEventoNuevoGCD : "Focus Camera")
        : { type: "Focus Camera", target: "opponent", duration: 4, offsetX: 0, offsetY: 0, effect: "CLASSIC" };
    const clave = String(f);
    // V0.8.2 Event Update: crear un evento entra al historial (Atrasar/Adelantar).
    if (typeof ejecutarEdicionChart === "function") {
        ejecutarEdicionChart("Colocar evento", () => escribirEventoChart(clave, nuevoEvento));
    } else {
        currentChartData.events[clave] = nuevoEvento;
    }
    if (aditivo) alternarSeleccionEvento(clave, true);
    else seleccionarEvento(clave);
}

// V0.8.2k: clic sobre un evento concreto de la casilla (también si hay varios pegados).
function manejarClickEventoApilado(e, clave) {
    if (!currentChartData || !currentChartData.events || !currentChartData.events[clave]) return;
    if (e.altKey && typeof apilarEventoEnCasillaGCD === "function") {
        seleccionarEvento(clave);
        apilarEventoEnCasillaGCD(typeof tipoEventoNuevoGCD !== "undefined" ? tipoEventoNuevoGCD : undefined);
        return;
    }
    const aditivo = (typeof modoMultiSeleccion !== "undefined" && modoMultiSeleccion) || e.shiftKey || e.ctrlKey || e.metaKey;
    if (aditivo) alternarSeleccionEvento(clave);
    else if (eventoEsUnicaSeleccionGCD(clave)) eliminarEventoClaveGCD(clave);
    else seleccionarEvento(clave);
}

// pg27: los eventos se quitan igual que las flechas (segundo toque sobre el único seleccionado
// o clic derecho), sin ventanas de confirmación y con undo/redo.
function eventoEsUnicaSeleccionGCD(clave) {
    const k = String(clave);
    const sel = obtenerClavesEventosSeleccionados();
    return sel.length === 1 && sel[0] === k;
}

function eliminarEventoClaveGCD(clave) {
    const k = String(clave);
    if (!currentChartData || !currentChartData.events || !currentChartData.events[k]) return false;
    eventosSeleccionados.delete(k);
    if (eventoSeleccionado !== null && String(eventoSeleccionado) === k) eventoSeleccionado = null;
    if (typeof ejecutarEdicionChart === "function") {
        ejecutarEdicionChart("Eliminar evento", () => escribirEventoChart(k, null));
    } else {
        delete currentChartData.events[k];
        if (typeof pintarFilaEventosGCD === "function") pintarFilaEventosGCD(k);
    }
    refrescarMarcasEventos([k]);
    actualizarVentanaEvento();
    if (typeof actualizarEstadoMenuEditor === "function") actualizarEstadoMenuEditor();
    return true;
}

function seleccionarTodosLosEventosGCD() {
    if (!currentChartData) return;
    const ev = currentChartData.events || {};
    const claves = Object.keys(ev).filter((k) => ev[k]);
    if (typeof deseleccionarNotaActual === "function") deseleccionarNotaActual();
    const antes = Array.from(eventosSeleccionados);
    eventosSeleccionados.clear();
    eventoSeleccionado = null;
    claves.forEach((k) => eventosSeleccionados.add(String(k)));
    if (claves.length) eventoSeleccionado = String(claves[claves.length - 1]);
    refrescarMarcasEventos(antes.concat(claves));
    actualizarVentanaEvento();
    if (typeof actualizarEstadoMenuEditor === "function") actualizarEstadoMenuEditor();
    if (typeof mostrarToastGCD === "function") mostrarToastGCD(claves.length ? `${claves.length} evento${claves.length === 1 ? "" : "s"} seleccionado${claves.length === 1 ? "" : "s"}` : "No hay eventos en este chart");
}

function refrescarMarcasEventos(claves) {
    const filas = new Set();
    claves.forEach((k) => { if (k !== null && k !== undefined) filas.add(parseInt(k, 10)); });
    filas.forEach((f) => {
        if (!Number.isFinite(f)) return;
        if (typeof marcarSeleccionFilaEventosGCD === "function") marcarSeleccionFilaEventosGCD(f);
    });
}

// Selección simple: deja solo este evento (clave "fila" o "fila~n").
function seleccionarEvento(clave) {
    const antes = Array.from(eventosSeleccionados);
    if (eventoSeleccionado !== null) antes.push(String(eventoSeleccionado));
    eventosSeleccionados.clear();
    eventoSeleccionado = clave === null || clave === undefined ? null : String(clave);
    if (eventoSeleccionado !== null) eventosSeleccionados.add(eventoSeleccionado);
    refrescarMarcasEventos(antes.concat(eventoSeleccionado === null ? [] : [eventoSeleccionado]));
    actualizarVentanaEvento();
    if (typeof actualizarEstadoMenuEditor === "function") actualizarEstadoMenuEditor();
}

// Multi-selección de eventos (modo Multi o Shift/Ctrl + clic).
function alternarSeleccionEvento(clave, forzarAgregar) {
    const k = String(clave);
    if (eventosSeleccionados.has(k) && !forzarAgregar) {
        eventosSeleccionados.delete(k);
        if (eventoSeleccionado === k) {
            let ultimo = null;
            eventosSeleccionados.forEach((x) => { ultimo = x; });
            eventoSeleccionado = ultimo;
        }
    } else {
        if (eventoSeleccionado !== null) eventosSeleccionados.add(String(eventoSeleccionado));
        eventosSeleccionados.add(k);
        eventoSeleccionado = k;
    }
    refrescarMarcasEventos([k].concat(Array.from(eventosSeleccionados)));
    actualizarVentanaEvento();
    if (typeof actualizarEstadoMenuEditor === "function") actualizarEstadoMenuEditor();
}

// Claves de los eventos seleccionados que siguen existiendo.
function obtenerClavesEventosSeleccionados() {
    const ev = (currentChartData && currentChartData.events) || {};
    const set = new Set(Array.from(eventosSeleccionados).filter((k) => ev[k]));
    if (eventoSeleccionado !== null && ev[eventoSeleccionado]) set.add(String(eventoSeleccionado));
    return Array.from(set);
}

function deseleccionarEventoActual() {
    const antes = Array.from(eventosSeleccionados);
    if (eventoSeleccionado !== null) antes.push(String(eventoSeleccionado));
    eventosSeleccionados.clear();
    eventoSeleccionado = null;
    refrescarMarcasEventos(antes);
    document.querySelectorAll(".events-column .grid-cell.event-selected").forEach((c) => c.classList.remove("event-selected"));
    actualizarVentanaEvento();
    if (typeof actualizarEstadoMenuEditor === "function") actualizarEstadoMenuEditor();
}

function eliminarEventoSeleccionado() {
    if (eventoSeleccionado === null || !currentChartData?.events?.[eventoSeleccionado]) return;
    // V0.8.2k: con varios eventos seleccionados se eliminan todos.
    const claves = obtenerClavesEventosSeleccionados();
    eventosSeleccionados.clear();
    eventoSeleccionado = null;
    const etiqueta = claves.length === 1 ? "Eliminar evento" : `Eliminar ${claves.length} eventos`;
    if (typeof ejecutarEdicionChart === "function") {
        ejecutarEdicionChart(etiqueta, () => claves.forEach((k) => escribirEventoChart(k, null)));
    } else {
        claves.forEach((k) => { delete currentChartData.events[k]; });
        claves.forEach((k) => typeof pintarFilaEventosGCD === "function" && pintarFilaEventosGCD(k));
    }
    refrescarMarcasEventos(claves);
    actualizarVentanaEvento();
    if (typeof actualizarEstadoMenuEditor === "function") actualizarEstadoMenuEditor();
}

function actualizarVentanaEvento() {
    const evento = eventoSeleccionado === null || !currentChartData?.events
        ? null
        : currentChartData.events[eventoSeleccionado];
    const target = document.getElementById("event-target-select");
    const duration = document.getElementById("event-duration-input");
    const effect = document.getElementById("event-effect-select");
    const offsetX = document.getElementById("event-offset-x");
    const offsetY = document.getElementById("event-offset-y");
    const deleteButton = document.getElementById("event-delete-button");
    const positionFields = document.getElementById("events-position-fields");
    const controls = [target, duration, effect, offsetX, offsetY, deleteButton];

    controls.forEach((control) => { if (control) control.disabled = !evento; });
    // V0.8.2 Event Update: Scroll Speed, Camera Bop, Health Icon, Zoom y Play Animation
    // usan el formulario "Event Data" de js/EventosGCD.js.
    if (typeof actualizarFormularioEventoGCD === "function" && actualizarFormularioEventoGCD(evento)) return;
    if (!evento) {
        if (positionFields) positionFields.hidden = true;
        return;
    }

    evento.target = evento.target || "opponent";
    evento.duration = Number.isFinite(Number(evento.duration)) ? Number(evento.duration) : 0;
    evento.offsetX = Number.isFinite(Number(evento.offsetX)) ? Number(evento.offsetX) : 0;
    evento.offsetY = Number.isFinite(Number(evento.offsetY)) ? Number(evento.offsetY) : 0;
    evento.effect = evento.effect || "CLASSIC";
    if (target) target.value = evento.target;
    if (duration) duration.value = evento.duration;
    // V0.8.2m: lista oficial de eases (Classic solo en Focus Camera) + valor importado si no está.
    if (effect) {
        if (typeof prepararSelectEaseFocusGCD === "function") prepararSelectEaseFocusGCD(effect, evento);
        else effect.value = evento.effect;
    }
    if (offsetX) offsetX.value = evento.offsetX;
    if (offsetY) offsetY.value = evento.offsetY;
    if (positionFields) positionFields.hidden = evento.target !== "position";
}

function actualizarConfiguracionEvento() {
    if (eventoSeleccionado === null || !currentChartData?.events?.[eventoSeleccionado]) return;
    const evento = currentChartData.events[eventoSeleccionado];
    if (typeof esEventoFocusCamera === "function" && !esEventoFocusCamera(evento)) return;
    const eventoAntes = JSON.parse(JSON.stringify(evento));
    evento.target = document.getElementById("event-target-select")?.value || "opponent";
    evento.duration = Math.max(0, parseFloat(document.getElementById("event-duration-input")?.value) || 0);
    const effectSelect = document.getElementById("event-effect-select");
    if (typeof aplicarEaseFocusDesdeSelectGCD === "function") aplicarEaseFocusDesdeSelectGCD(evento, effectSelect);
    else evento.effect = effectSelect?.value || "CLASSIC";
    evento.offsetX = parseFloat(document.getElementById("event-offset-x")?.value) || 0;
    evento.offsetY = parseFloat(document.getElementById("event-offset-y")?.value) || 0;
    const positionFields = document.getElementById("events-position-fields");
    if (positionFields) positionFields.hidden = evento.target !== "position";
    // V0.8.2 Event Update: los cambios de configuración también se pueden atrasar.
    if (typeof registrarCambioConfigEvento === "function") registrarCambioConfigEvento(eventoSeleccionado, eventoAntes, evento);
    if (typeof pintarFilaEventosGCD === "function") pintarFilaEventosGCD(eventoSeleccionado);
}

function deseleccionarNotaActual() {
    // V0.8.2 Event Update: limpia toda la selección (simple o múltiple).
    if (typeof limpiarSeleccionNotas === "function") {
        limpiarSeleccionNotas();
        return;
    }
    if (notaSeleccionada) {
        const prevCell = document.getElementById(notaSeleccionada);
        if (prevCell) prevCell.classList.remove("selected-note");
        notaSeleccionada = null;
    }
}

function manejarClickCelda(e, f, c, cell) {
    e.stopPropagation();
    // Multi-selección: modo activado desde EDITOR (táctil) o Shift/Ctrl + clic (PC).
    const aditivo = (typeof modoMultiSeleccion !== "undefined" && modoMultiSeleccion) || e.shiftKey || e.ctrlKey || e.metaKey;
    // V0.8.2k: en multi-selección se pueden juntar flechas y eventos (para Mover Notas).
    if (!aditivo) deseleccionarEventoActual();
    const libre = typeof modoLibreActivo !== "undefined" && modoLibreActivo;
    let grupo = null;      // claves de la flecha tocada (una o una pila)
    let top = null;        // la flecha que se ve encima (la que se selecciona)
    let filaNueva = f;
    let pLibre = null;     // Modo Libre: punto tocado dentro de la casilla (-0.5 … 0.5)
    if (libre && typeof notaEnPuntoLibreGCD === "function") {
        // V0.8.2l Modo Libre: la hitbox es la FLECHA (tamaño de una casilla, centrada en
        // donde está dibujada), no la casilla. El espacio vacío lo definen las flechas.
        const y = posicionClickCeldaGCD(e, f, cell);
        if (y !== null) {
            const hit = notaEnPuntoLibreGCD(c, y);
            if (hit) { grupo = hit.grupo.claves; top = hit.grupo.top; }
            else {
                const total = parseInt(currentChartData.totalRows, 10) || 0;
                filaNueva = Math.max(0, Math.min(Math.max(0, total - 1), Math.floor(y)));
                pLibre = Math.min(0.5, Math.max(-0.5, y - filaNueva - 0.5));
            }
        }
    } else if (typeof clavesNotasCelda === "function") {
        // Sin Modo Libre la casilla es la hitbox (con todas sus flechas).
        const claves = clavesNotasCelda(f, c);
        if (claves.length) {
            grupo = claves;
            const principal = grupoPrincipalCelda(gruposVisualesNotas(claves));
            top = principal ? principal.top : claves[claves.length - 1];
        }
    } else if (currentChartData.notes[`${f}-${c}`]) {
        grupo = [`${f}-${c}`];
        top = grupo[0];
    }
    if (grupo && grupo.length) {
        if (aditivo) {
            // Shift/Ctrl/Multi sobre una pila: entra (o sale) toda la pila.
            const todas = grupo.every((k) => notasSeleccionadas.has(k));
            if (todas) grupo.forEach((k) => quitarNotaDeSeleccion(k));
            else {
                grupo.filter((k) => k !== top).forEach((k) => agregarNotaASeleccion(k));
                agregarNotaASeleccion(top);
            }
        } else if (notasSeleccionadas.size === 1 && notasSeleccionadas.has(top)) {
            // Segundo toque sobre la única nota seleccionada: se elimina (comportamiento original).
            // En una pila solo se quita la de encima; las demás siguen ahí.
            ejecutarEdicionChart("Quitar flecha", () => escribirNotaChart(top, null));
        } else {
            seleccionarSoloNota(top);
        }
        return;
    }
    if (!aditivo) limpiarSeleccionNotas();
    // Note Events: con un kind activo, la flecha nueva lo lleva (js/NoteEvents.js).
    const notaNueva = typeof nuevaNotaGCD === "function" ? nuevaNotaGCD() : { len: 0 };
    delete notaNueva.off;
    // V0.8.2k/l Modo Libre: la flecha queda donde se toca (según el imán a la casilla).
    if (libre && pLibre !== null && typeof prepararNotaLibreNueva === "function") prepararNotaLibreNueva(notaNueva, pLibre);
    const key = typeof claveLibreNota === "function" ? claveLibreNota(filaNueva, c) : `${filaNueva}-${c}`;
    ejecutarEdicionChart("Colocar flecha", () => escribirNotaChart(key, notaNueva));
    agregarNotaASeleccion(key);
}

function ajustarLongitudNota(dir) {
    // V0.8.2 Event Update: ajusta el sustain de todas las notas seleccionadas.
    const claves = obtenerClavesSeleccionadas();
    if (!claves.length) return;
    ejecutarEdicionChart(dir > 0 ? "Extender sustain" : "Recortar sustain", () => {
        claves.forEach((key) => {
            const nota = currentChartData.notes[key];
            if (!nota) return;
            const lenActual = Math.max(0, parseInt(nota.len, 10) || 0);
            const len = Math.max(0, lenActual + dir);
            if (len === lenActual) return;
            escribirNotaChart(key, Object.assign({}, nota, { len }));
        });
    });
}

// Reloj maestro HTMLAudio: audioInst.currentTime + hard-sync voces (js/audio.js v097)

function syncPlayPauseButtons(playing) {
    const btnMobile = document.getElementById("btn-play-pause-mobile");
    const flotante = document.getElementById("btn-play-float");
    if (flotante) {
        flotante.innerHTML = playing ? '<i class="fa-solid fa-pause"></i>' : '<i class="fa-solid fa-play"></i>';
        flotante.classList.toggle("playing", !!playing);
        flotante.setAttribute("aria-label", playing ? "Pausar" : "Reproducir");
    }
    if (btnMobile) {
        btnMobile.innerHTML = playing ? '<i class="fa-solid fa-pause"></i> Pause' : '<i class="fa-solid fa-play"></i> Play';
        btnMobile.classList.toggle("playing", !!playing);
    }
    // pg27: la música de la interfaz se pausa al reproducir el chart y vuelve al pausar.
    if (typeof window.gcdMusicaFondoAlReproducir === "function") {
        try { window.gcdMusicaFondoAlReproducir(!!playing); } catch (e) { }
    }
}

function togglePlayPause() {
    if (typeof hayAudioCargado === 'function' ? !hayAudioCargado() : !audioInst) return;
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
    fijarVolumenPistas();

    if (isPlaying) {
        const t = (typeof pauseWaPlayback === 'function')
            ? pauseWaPlayback()
            : ((typeof getMasterSongTime === 'function') ? getMasterSongTime() : 0);
        isPlaying = false;
        syncPlayPauseButtons(false);
        cancelAnimationFrame(animationFrameId);
        const inner = document.getElementById("scroll-inner");
        if (inner) inner.style.transform = "";
        if (currentChartData) {
            const ws = document.getElementById("scroll-workspace");
            if (ws) {
                ignorarSiguienteScroll = true;
                const pasoPausa = (typeof tiempoAStepGCD === "function") ? tiempoAStepGCD(t) : (t / ((60 / currentChartData.bpm) / 4));
                ws.scrollTop = pasoPausa * alturaCelda * globalZoomFactor;
                if (typeof programarVentanaGrillaGCD === "function") programarVentanaGrillaGCD();
                else if (typeof pinCapasViewportGCD === "function") pinCapasViewportGCD(ws);
            }
        }
        if (typeof actualizarWaveforms === 'function') actualizarWaveforms(t, true);
        if (typeof actualizarContadorDeTiempo === 'function') actualizarContadorDeTiempo(t, true);
        if (typeof iniciarBuclePersonajes === 'function') iniciarBuclePersonajes();
    } else {
        const t = (typeof getMasterSongTime === 'function') ? getMasterSongTime() : (audioInst ? audioInst.currentTime : 0);
        lastHitTime = t - 0.001;
        lastVoiceResyncMs = 0;
        if (typeof startWaPlayback === 'function') {
            startWaPlayback(t);
        } else {
            sincronizarPistasAudio(t);
            const tracks = [audioInst, audioVoice1, audioVoice2].filter(Boolean);
            tracks.forEach((a) => { try { a.volume = 1; a.playbackRate = 1; } catch (e) { } });
            if (typeof aplicarMuteEstadosUI === 'function') aplicarMuteEstadosUI();
            Promise.allSettled(tracks.map((audio) => audio.play()));
        }
        isPlaying = true;
        syncPlayPauseButtons(true);
        animationFrameId = requestAnimationFrame(actualizarPlaybackFiel);
        if (typeof iniciarBuclePersonajes === 'function') iniciarBuclePersonajes();
    }
}

function scrollLogicoGCD() {
    if (typeof isPlaying !== "undefined" && isPlaying && currentChartData && typeof getMasterSongTime === "function") {
        const currentStep = (typeof tiempoAStepGCD === "function")
            ? tiempoAStepGCD(getMasterSongTime())
            : (getMasterSongTime() / ((60 / currentChartData.bpm) / 4));
        return currentStep * alturaCelda * globalZoomFactor;
    }
    const ws = document.getElementById("scroll-workspace");
    return ws ? (ws.scrollTop || 0) : 0;
}

function reposicionarScroll(forceWave = false) {
    if (!currentChartData) return;
    if (typeof hayAudioCargado === 'function' ? !hayAudioCargado() : !audioInst) return;
    const tiempoActual = (typeof getMasterSongTime === 'function') ? getMasterSongTime() : audioInst.currentTime;
    const currentStep = (typeof tiempoAStepGCD === "function")
        ? tiempoAStepGCD(tiempoActual)
        : (tiempoActual / ((60 / currentChartData.bpm) / 4));

    const workspace = document.getElementById('scroll-workspace');
    // Stronger ignore so programmatic scroll during play does NOT pause
    ignorarSiguienteScroll = true;
    if (typeof performance !== 'undefined' && performance.now) {
        ignorarScrollHasta = performance.now() + 80;
    } else {
        ignorarScrollHasta = Date.now() + 80;
    }
    const y = currentStep * alturaCelda * globalZoomFactor;
    if (workspace.scrollTop !== y) workspace.scrollTop = y;
    if (typeof programarVentanaGrillaGCD === "function") programarVentanaGrillaGCD();

    if (typeof actualizarWaveforms === 'function') actualizarWaveforms(tiempoActual, forceWave);
}

let lastVoiceResyncMs = 0;

function actualizarPlaybackFiel() {
    if (typeof hayAudioCargado === 'function' ? !hayAudioCargado() : !audioInst) return;
    const tiempoActual = (typeof getMasterSongTime === 'function') ? getMasterSongTime() : audioInst.currentTime;
    if (isPlaying) {
        // v098: no per-rAF hard-seek when WA clock is active.
        // HTML-only / hybrid fallback tracks: sync ≤ every 300ms inside sincronizarVocesAlMaster.
        if (typeof sincronizarVocesAlMaster === 'function') sincronizarVocesAlMaster(tiempoActual);
        reposicionarScroll(false);
        if (lastHitTime >= 0 && currentChartData) {
            const hitPEl = document.getElementById("hit-player");
            const hitEEl = document.getElementById("hit-enemy");
            const wantP = hitPEl && hitPEl.checked;
            const wantE = hitEEl && hitEEl.checked;
            if (wantP || wantE) {
                const stepDuration = 60 / currentChartData.bpm / 4;
                let sonarHitsoundFrame = false;
                const tiempoConLatencia = tiempoActual;
                const lastHitConLatencia = lastHitTime;
                const rango = (typeof notasEnRangoTiempoGCD === "function")
                    ? notasEnRangoTiempoGCD(lastHitConLatencia, tiempoConLatencia)
                    : null;
                if (rango) {
                    for (let i = 0; i < rango.length; i++) {
                        const c = rango[i].c;
                        if ((wantP && c < 4) || (wantE && c >= 4)) { sonarHitsoundFrame = true; break; }
                    }
                } else {
                    for (let key in currentChartData.notes) {
                        const parts = key.split("-");
                        const f = parseInt(parts[0], 10);
                        const c = parseInt(parts[1], 10);
                        const off = Number(currentChartData.notes[key] && currentChartData.notes[key].off) || 0;
                        let noteTime = (f + off) * stepDuration;
                        if (Array.isArray(currentChartData.timeChanges) && currentChartData.timeChanges.length > 1 && typeof stepAMsListaGCD === "function") {
                            const ms = stepAMsListaGCD(f + off, currentChartData.timeChanges, currentChartData.bpm);
                            if (Number.isFinite(ms)) noteTime = ms / 1000;
                        }
                        if (noteTime > lastHitConLatencia && noteTime <= tiempoConLatencia) {
                            if ((wantP && c < 4) || (wantE && c >= 4)) { sonarHitsoundFrame = true; break; }
                        }
                    }
                }
                if (sonarHitsoundFrame) playHitsound();
            }
            // V0.8.2 Event Update: los personajes cantan con las notas de su lado
            // (mismo intervalo que los hitsounds, aunque estén desactivados).
            if (typeof notificarNotasPersonajes === 'function') {
                try { notificarNotasPersonajes(lastHitTime, tiempoActual); } catch (e) { }
            }
        }
        lastHitTime = tiempoActual;
    }
    actualizarContadorDeTiempo(tiempoActual);
    if (isPlaying) {
        const dur = (typeof getMasterDuration === 'function') ? getMasterDuration() : (audioInst && audioInst.duration);
        if (dur && tiempoActual >= dur - 0.02) {
            togglePlayPause();
            sincronizarPistasAudio(0);
            reposicionarScroll(true);
        } else {
            animationFrameId = requestAnimationFrame(actualizarPlaybackFiel);
        }
    }
}

function manejarScrollManual() {
    if (!currentChartData) return;
    if (typeof hayAudioCargado === 'function' ? !hayAudioCargado() : !audioInst) return;
    const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    if (ignorarSiguienteScroll || now < ignorarScrollHasta) {
        ignorarSiguienteScroll = false;
        return;
    }
    if (isPlaying) togglePlayPause();

    const workspace = document.getElementById('scroll-workspace');
    if (typeof programarVentanaGrillaGCD === "function") programarVentanaGrillaGCD();
    const stepFromScroll = (workspace.scrollTop / globalZoomFactor) / alturaCelda;
    let nuevoTiempo = (typeof stepATiempoGCD === "function")
        ? stepATiempoGCD(stepFromScroll)
        : (stepFromScroll * ((60 / currentChartData.bpm) / 4));
    if (nuevoTiempo < 0) nuevoTiempo = 0;
    const dur = (typeof getMasterDuration === 'function') ? getMasterDuration() : (audioInst && audioInst.duration);
    if (dur && nuevoTiempo > dur) nuevoTiempo = dur;

    // Seek all three HTMLAudio tracks to same time
    sincronizarPistasAudio(nuevoTiempo);

    lastHitTime = nuevoTiempo;
    actualizarContadorDeTiempo(nuevoTiempo, true);
    if (typeof actualizarWaveforms === 'function') actualizarWaveforms(nuevoTiempo, false);
}

let _lastTimeUiMs = 0;
function actualizarContadorDeTiempo(tiempo, force) {
    const ahoraUi = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
    if (!force && (ahoraUi - _lastTimeUiMs) < 100) return;
    _lastTimeUiMs = ahoraUi;
    let mins = Math.floor(tiempo / 60);
    let secs = Math.floor(tiempo % 60);
    let ms = Math.floor((tiempo % 1) * 100);
    const msAbs = (Number(tiempo) || 0) * 1000;
    let currentBeat;
    if (typeof msABeatTimingGCD === "function" && currentChartData && Array.isArray(currentChartData.timeChanges) && currentChartData.timeChanges.length > 1) {
        currentBeat = msABeatTimingGCD(msAbs);
    } else {
        const bpm = (currentChartData && currentChartData.bpm) || 100;
        const stepDuration = 60 / bpm / 4;
        currentBeat = tiempo / stepDuration / 4;
    }
    const currentStep = currentBeat * 4;
    const tEl = document.getElementById("txt-time");
    if (tEl) tEl.innerHTML = `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}.${ms.toString().padStart(2, "0")}`;
    const bEl = document.getElementById("txt-beat");
    if (bEl) bEl.innerText = `Beat: ${currentBeat.toFixed(2)}`;
    else {
        const spans = document.querySelectorAll(".bottom-playback-bar .playback-info-left span");
        if (spans[1]) spans[1].innerText = `Beat: ${currentBeat.toFixed(2)}`;
    }
    const sEl = document.getElementById("txt-step");
    if (sEl) sEl.innerText = `Step: ${Math.floor(currentStep)}`;
    const bpmEl = document.getElementById("display-song-bpm");
    if (bpmEl && typeof timingEnMsGCD === "function") {
        const tc = timingEnMsGCD(msAbs);
        bpmEl.textContent = `BPM: ${tc.bpm}`;
    }
}

// SPACEBAR PLAY/PAUSE EVENT
window.addEventListener("keydown", function (e) {
    if (e.code === "Space") {
        if (typeof esCampoDeTexto === "function" && esCampoDeTexto(e.target)) return;
        e.preventDefault();
        togglePlayPause();
    }
});

// --- Viewport / orientación: reajustar scroll y sync de audio ---
function reajustarTrasCambioViewport() {
    if (!currentChartData) return;
    const t = (typeof getMasterSongTime === 'function') ? getMasterSongTime() : (audioInst ? audioInst.currentTime : 0);
    if (typeof actualizarAlturaScroll === 'function') actualizarAlturaScroll();
    if ((typeof hayAudioCargado === 'function' ? hayAudioCargado() : audioInst) && typeof sincronizarPistasAudio === 'function') {
        sincronizarPistasAudio(t);
    }
    if (typeof reposicionarScroll === 'function') reposicionarScroll(true);
    else if (typeof actualizarWaveforms === 'function') actualizarWaveforms(t, true);
    // Limpiar left/top/width/height inline en portrait para que el CSS de hoja aplique
    if (typeof esPortraitPermitidoActivo === 'function' && esPortraitPermitidoActivo()) {
        document.querySelectorAll('.floating-editor-window').forEach((w) => {
            w.style.left = '';
            w.style.top = '';
            w.style.width = '';
            w.style.height = '';
        });
    }
}

let _viewportAjusteTimer = null;
function programarReajusteViewport() {
    if (_viewportAjusteTimer) clearTimeout(_viewportAjusteTimer);
    _viewportAjusteTimer = setTimeout(() => {
        _viewportAjusteTimer = null;
        reajustarTrasCambioViewport();
    }, 120);
}

window.addEventListener('orientationchange', programarReajusteViewport);
window.addEventListener('resize', programarReajusteViewport);

document.addEventListener('visibilitychange', function () {
    if (document.visibilityState !== 'visible') return;
    if (typeof hayAudioCargado === 'function' ? !hayAudioCargado() : !audioInst) return;
    if (audioCtx && audioCtx.state === 'suspended') {
        try { audioCtx.resume(); } catch (e) { }
    }
    const t = (typeof getMasterSongTime === 'function') ? getMasterSongTime() : audioInst.currentTime;
    if (isPlaying) {
        sincronizarVocesAlMaster(t, 0);
    } else {
        sincronizarPistasAudio(t);
    }
});

// Preview #4: doble clic en flecha → Note Events; en evento → Events (y selecciona esa cadena).
(function gcdDobleClicPreview4() {
    if (window.__gcdDblPreview4) return;
    window.__gcdDblPreview4 = true;
    document.addEventListener("dblclick", (e) => {
        const cell = e.target.closest && e.target.closest(".grid-cell");
        if (!cell || !window.currentChartData) return;
        if (typeof esCampoDeTexto === "function" && esCampoDeTexto(e.target)) return;
        const esEvento = cell.classList.contains("event-cell") || cell.closest(".events-column");
        if (esEvento) {
            const item = e.target.closest(".event-stack-item");
            const clave = item && item.dataset.evkey;
            if (clave && currentChartData.events && currentChartData.events[clave]) {
                if (typeof seleccionarEvento === "function") try { seleccionarEvento(clave); } catch (err) {}
            }
            if (typeof abrirVentanaEvents === "function") abrirVentanaEvents();
            else if (typeof abrirVentana === "function") abrirVentana("events");
            return;
        }
        const key = cell.dataset && (cell.dataset.key || cell.dataset.noteKey);
        const notaKey = key || (cell.parentElement && [...cell.parentElement.children].indexOf(cell));
        // Prefer data-row/col
        const fila = cell.dataset.row, col = cell.dataset.col;
        const nk = (fila != null && col != null) ? (fila + "-" + col) : null;
        const hay = nk && currentChartData.notes && currentChartData.notes[nk];
        if (hay && typeof abrirVentanaNoteEvents === "function") {
            if (typeof seleccionarNota === "function") try { seleccionarNota(nk); } catch (err) {}
            abrirVentanaNoteEvents();
        }
    }, true);
})();


// Índice de notas ordenado por tiempo: hitsounds y canto de personajes en O(log n).
let _gcdNotasIndice = [];
let _gcdNotasIndiceSucio = true;
let _gcdNotasIndiceRef = null;
let _gcdNotasIndiceCount = -1;
let _gcdNotasIndiceBpm = 0;
let _gcdNotasIndiceTC = "";

function marcarIndiceNotasSucioGCD() {
    _gcdNotasIndiceSucio = true;
}

function asegurarIndiceNotasTiempoGCD() {
    const notes = (typeof currentChartData !== "undefined" && currentChartData) ? currentChartData.notes : null;
    if (!notes) { _gcdNotasIndice = []; _gcdNotasIndiceCount = 0; return; }
    const bpm = currentChartData.bpm || 0;
    let n = 0;
    for (const k in notes) n++;
    const tcFirma = (Array.isArray(currentChartData.timeChanges) && currentChartData.timeChanges.length > 1)
        ? currentChartData.timeChanges.map((tc) => (Number(tc.t) || 0) + ":" + (Number(tc.bpm) || 0)).join("|")
        : "";
    if (!_gcdNotasIndiceSucio && notes === _gcdNotasIndiceRef && n === _gcdNotasIndiceCount && bpm === _gcdNotasIndiceBpm && tcFirma === _gcdNotasIndiceTC) return;
    const stepDuration = 60 / (bpm || 100) / 4;
    const arr = [];
    for (const key in notes) {
        const parts = key.split("-");
        const f = parseInt(parts[0], 10);
        const c = parseInt(parts[1], 10);
        if (!Number.isFinite(f) || !Number.isFinite(c)) continue;
        const off = Number(notes[key] && notes[key].off) || 0;
        const len = Math.max(0, parseFloat(notes[key] && notes[key].len) || 0);
        let tNota = (f + off) * stepDuration;
        if (Array.isArray(currentChartData.timeChanges) && currentChartData.timeChanges.length > 1 && typeof stepAMsListaGCD === "function") {
            const ms = stepAMsListaGCD(f + off, currentChartData.timeChanges, bpm);
            if (Number.isFinite(ms)) tNota = ms / 1000;
        }
        arr.push({ t: tNota, c, len, key });
    }
    arr.sort((a, b) => a.t - b.t || a.c - b.c);
    _gcdNotasIndice = arr;
    _gcdNotasIndiceSucio = false;
    _gcdNotasIndiceRef = notes;
    _gcdNotasIndiceCount = n;
    _gcdNotasIndiceBpm = bpm;
    _gcdNotasIndiceTC = tcFirma;
}

/** Notas con tiempo en (desde, hasta]. */
function notasEnRangoTiempoGCD(desde, hasta) {
    asegurarIndiceNotasTiempoGCD();
    const a = _gcdNotasIndice;
    let lo = 0, hi = a.length;
    while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (a[mid].t <= desde) lo = mid + 1;
        else hi = mid;
    }
    const out = [];
    for (let i = lo; i < a.length && a[i].t <= hasta; i++) out.push(a[i]);
    return out;
}

(function bindScrollPasivoGCD() {
    const bind = () => {
        const ws = document.getElementById("scroll-workspace");
        if (!ws || ws.__gcdScrollBound) return;
        ws.__gcdScrollBound = true;
        ws.addEventListener("scroll", manejarScrollManual, { passive: true });
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind);
    else bind();
})();
