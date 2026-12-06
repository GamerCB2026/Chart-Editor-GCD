/* V0.8.4 BugFix pg32 — Playlists de música de fondo (solo APK desde pg32).
   · Canciones sueltas (mp3, ogg, wav, m4a…) en varias playlists con nombre.
   · Orden o aleatorio, siguiente / anterior.
   · Guardado persistente (AlmacenGCD: OPFS o IndexedDB, nunca localStorage).
   · "Guardar en archivador": .zip con el nombre de la playlist → Descargas (APK: MediaStore vía el puente).
   · Importar .zip → nueva playlist.
   · pg31: suena en todos los paneles (inicio, Chart, Camera, Stage, Animation); se pausa al reproducir el chart.
   · pg31: mini control plegable en todos los paneles. */
(function () {
  "use strict";
  var NS = "pl", META = "playlists_v1";
  var AUDIO_EXT = /\.(mp3|ogg|oga|wav|m4a|aac|opus|flac|weba)$/i;
  var est = { listas: [], activa: null, sel: null, modo: "orden", enMenu: false, sonando: false, idx: 0, orden: [] };
  // pg32: Playlist solo en el APK (mismo flag que Wallpaper).
  var APK = !!(window.GCDAndroid || window.GCDDesktop || document.documentElement.classList.contains("gcd-apk"));
  var el = new Audio(); el.preload = "auto"; el.loop = false;
  var urlActual = null, nombreActual = "", cargado = false, modalAbierto = false;

  function t(s) { return typeof window.gcdT === "function" ? window.gcdT(s) : s; }
  function toast(m) { if (typeof mostrarToastGCD === "function") mostrarToastGCD(t(m)); else console.log(m); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function guardar() {
    var c = { listas: est.listas, activa: est.activa, sel: est.sel, modo: est.modo, enMenu: est.enMenu, sonando: est.sonando, idx: est.idx };
    return AlmacenGCD.metaSet(META, c).catch(function (e) { console.warn(e); });
  }
  function lista(id) { for (var i = 0; i < est.listas.length; i++) if (est.listas[i].id === id) return est.listas[i]; return null; }
  function nombreUnico(base) {
    base = (base || "Playlist").trim() || "Playlist";
    var n = base, k = 2;
    while (est.listas.some(function (l) { return l.nombre.toLowerCase() === n.toLowerCase(); })) n = base + " (" + (k++) + ")";
    return n;
  }
  function esAudio(f) { return (f.type && f.type.indexOf("audio/") === 0) || AUDIO_EXT.test(f.name || ""); }

  // ---------- Reproducción ----------
  function rehacerOrden() {
    var l = lista(est.activa), n = l ? l.canciones.length : 0, o = [];
    for (var i = 0; i < n; i++) o.push(i);
    if (est.modo === "aleatorio") for (var j = n - 1; j > 0; j--) { var r = Math.floor(Math.random() * (j + 1)); var tmp = o[j]; o[j] = o[r]; o[r] = tmp; }
    est.orden = o;
  }
  function cancionEn(pos) {
    var l = lista(est.activa); if (!l || !l.canciones.length) return null;
    if (est.orden.length !== l.canciones.length) rehacerOrden();
    pos = ((pos % est.orden.length) + est.orden.length) % est.orden.length;
    est.idx = pos;
    return l.canciones[est.orden[pos]];
  }
  function cargar(pos) {
    var c = cancionEn(pos);
    if (!c) { el.removeAttribute("src"); try { el.load(); } catch (e) {} nombreActual = ""; pintar(); return Promise.resolve(); }
    return AlmacenGCD.get(NS, c.id).then(function (b) {
      if (!b) { toast("No se encontró el audio: " + c.nombre); return; }
      if (urlActual) { try { URL.revokeObjectURL(urlActual); } catch (e) {} }
      urlActual = URL.createObjectURL(b);
      var seguir = est.sonando;
      el.src = urlActual; nombreActual = c.nombre;
      try { el.load(); } catch (e) {}
      aplicarAudio(seguir);
      guardar(); pintar();
    });
  }
  function aplicarAudio() {
    if (window.GCDAudio && GCDAudio.setPlaylistActiva) GCDAudio.setPlaylistActiva(est.sonando && !!el.getAttribute("src"), true);
  }
  el.addEventListener("ended", function () { siguiente(); });
  el.addEventListener("error", function () { if (el.getAttribute("src")) { console.warn("playlist: audio con error"); } });
  el.addEventListener("play", function () { pintarBarra(); pintarMini(); }); el.addEventListener("pause", function () { pintarBarra(); pintarMini(); });

  function siguiente() { if (!lista(est.activa)) return; cargar(est.idx + 1); }
  function anterior() {
    if (!lista(est.activa)) return;
    if (el.currentTime > 3) { el.currentTime = 0; return; }
    cargar(est.idx - 1);
  }
  function reproducir(idLista, posCancion) {
    if (idLista) { if (est.activa !== idLista) { est.activa = idLista; rehacerOrden(); } }
    if (!est.activa) est.activa = est.sel;
    var l = lista(est.activa);
    if (!l || !l.canciones.length) { toast("La playlist está vacía. Agrega canciones."); return; }
    est.sonando = true;
    var pos = est.idx;
    if (typeof posCancion === "number") { var k = est.orden.indexOf(posCancion); pos = k >= 0 ? k : 0; }
    if (!el.getAttribute("src") || typeof posCancion === "number" || idLista) cargar(pos); else { aplicarAudio(); guardar(); pintar(); }
  }
  function pausar() { est.sonando = false; aplicarAudio(); guardar(); pintar(); }
  function detener() { est.sonando = false; est.activa = null; el.removeAttribute("src"); nombreActual = ""; aplicarAudio(); guardar(); pintar(); }

  // ---------- Gestión ----------
  function nueva(nombre) {
    var l = { id: AlmacenGCD.uid(), nombre: nombreUnico(nombre || "Mi playlist"), canciones: [] };
    est.listas.push(l); est.sel = l.id; guardar(); pintar(); return l;
  }
  function agregarArchivos(idLista, files) {
    var l = lista(idLista) || nueva();
    var arr = Array.prototype.filter.call(files || [], esAudio);
    if (!arr.length) { toast("Ningún archivo de audio compatible (mp3, ogg, wav, m4a)."); return Promise.resolve(0); }
    var hechos = 0, q = Promise.resolve();
    arr.forEach(function (f) {
      q = q.then(function () {
        var id = AlmacenGCD.uid();
        return AlmacenGCD.put(NS, id, f).then(function () {
          l.canciones.push({ id: id, nombre: f.name, tipo: f.type || "", size: f.size || 0 });
          hechos++; progreso("Guardando canciones… " + hechos + " / " + arr.length);
        });
      });
    });
    return q.then(function () { progreso(""); if (est.activa === l.id) rehacerOrden(); guardar(); pintar(); toast(hechos + " canción(es) agregada(s) a «" + l.nombre + "»."); return hechos; })
      .catch(function (e) { progreso(""); console.warn(e); toast("No se pudo guardar el audio (¿sin espacio?)."); guardar(); pintar(); });
  }
  function quitarCancion(idLista, idC) {
    var l = lista(idLista); if (!l) return;
    l.canciones = l.canciones.filter(function (c) { return c.id !== idC; });
    AlmacenGCD.del(NS, idC);
    if (est.activa === l.id) { rehacerOrden(); if (!l.canciones.length) detener(); }
    guardar(); pintar();
  }
  function moverCancion(idLista, idC, d) {
    var l = lista(idLista); if (!l) return;
    var i = l.canciones.findIndex(function (c) { return c.id === idC; }), j = i + d;
    if (i < 0 || j < 0 || j >= l.canciones.length) return;
    var tmp = l.canciones[i]; l.canciones[i] = l.canciones[j]; l.canciones[j] = tmp;
    if (est.activa === l.id) rehacerOrden();
    guardar(); pintar();
  }
  function pedirNombre(def, titulo) {
    var msg = t("Nombre de la playlist");
    if (typeof window.gcdPedirTexto === "function") return window.gcdPedirTexto(msg, def, titulo || msg);
    return Promise.resolve(window.prompt(msg, def));
  }
  function confirmar(msg) {
    if (typeof window.gcdConfirmar === "function") return window.gcdConfirmar(msg, t("Confirmar"), t("Aceptar"), t("Cancelar"));
    return Promise.resolve(window.confirm(msg));
  }
  function borrarLista(idLista) {
    var l = lista(idLista); if (!l) return Promise.resolve();
    return confirmar(t("¿Borrar la playlist") + " «" + l.nombre + "» " + t("y sus canciones?")).then(function (ok) {
      if (!ok) return;
      l.canciones.forEach(function (c) { AlmacenGCD.del(NS, c.id); });
      est.listas = est.listas.filter(function (x) { return x.id !== idLista; });
      if (est.activa === idLista) detener();
      if (est.sel === idLista) est.sel = est.listas[0] ? est.listas[0].id : null;
      guardar(); pintar();
    });
  }
  function renombrar(idLista) {
    var l = lista(idLista); if (!l) return Promise.resolve();
    return pedirNombre(l.nombre, t("Renombrar")).then(function (n) {
      if (n == null) return; n = String(n).trim(); if (!n) return;
      l.nombre = n; guardar(); pintar();
    });
  }
  function exportar(idLista) {
    var l = lista(idLista); if (!l || !l.canciones.length) { toast("La playlist está vacía."); return; }
    var usados = {}, archivos = [], q = Promise.resolve();
    l.canciones.forEach(function (c) {
      q = q.then(function () {
        return AlmacenGCD.get(NS, c.id).then(function (b) {
          if (!b) return;
          var n = c.nombre || (c.id + ".mp3"), base = n, k = 2;
          while (usados[n.toLowerCase()]) { var dot = base.lastIndexOf("."); n = dot > 0 ? base.slice(0, dot) + " (" + (k++) + ")" + base.slice(dot) : base + " (" + (k++) + ")"; }
          usados[n.toLowerCase()] = 1;
          archivos.push({ name: n, blob: b });
        });
      });
    });
    progreso("Preparando .zip…");
    q.then(function () {
      return ZipGCD.crear(archivos, function (i, n) { progreso("Empaquetando " + i + " / " + n + "…"); });
    }).then(function (zip) {
      progreso("");
      var nombre = (l.nombre.replace(/[\\/:*?"<>|]+/g, "_").trim() || "Playlist") + ".zip";
      var u = URL.createObjectURL(zip), a = document.createElement("a");
      a.href = u; a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { try { URL.revokeObjectURL(u); } catch (e) {} }, 120000);
      if (!window.GCDAndroid) toast("Descargando «" + nombre + "»…");
    }).catch(function (e) { progreso(""); console.warn(e); toast("No se pudo crear el .zip."); });
  }
  function importarZip(file) {
    if (!file) return;
    progreso("Leyendo .zip…");
    ZipGCD.leer(file).then(function (items) {
      var aud = items.filter(function (it) { return AUDIO_EXT.test(it.name); });
      if (!aud.length) { progreso(""); toast("El .zip no tiene canciones compatibles."); return; }
      var l = nueva((file.name || "Playlist").replace(/\.zip$/i, ""));
      var files = aud.map(function (it) {
        var n = it.name.split("/").pop();
        try { return new File([it.blob], n, { type: "" }); } catch (e) { var b = it.blob; b.name = n; return b; }
      });
      return agregarArchivos(l.id, files);
    }).catch(function (e) { progreso(""); console.warn(e); toast("No se pudo leer el .zip: " + (e && e.message ? e.message : "")); });
  }

  // ---------- Interfaz ----------
  var modal = null;
  function progreso(txt) { var p = modal && modal.querySelector(".gcd-pl-prog"); if (p) { p.textContent = t(txt); p.hidden = !txt; } }
  function crearModal() {
    if (modal) return modal;
    modal = document.createElement("div");
    modal.className = "gcd-pl-modal"; modal.hidden = true;
    modal.innerHTML =
      '<div class="gcd-pl-caja" role="dialog" aria-label="Playlists">' +
      '<div class="gcd-pl-head"><b><i class="fa-solid fa-list-ul"></i> ' + t("Playlists de música de fondo") + '</b><button type="button" class="gcd-pl-x" data-a="cerrar" aria-label="Cerrar">×</button></div>' +
      '<div class="gcd-pl-cuerpo"><div class="gcd-pl-col gcd-pl-listas"><div class="gcd-pl-tit">' + t("Playlists") + '</div><div class="gcd-pl-ls"></div>' +
      '<div class="gcd-pl-acc"><button type="button" data-a="nueva"><i class="fa-solid fa-plus"></i> ' + t("Nueva") + '</button>' +
      '<button type="button" data-a="importar"><i class="fa-solid fa-file-zipper"></i> ' + t("Importar .zip") + '</button></div></div>' +
      '<div class="gcd-pl-col gcd-pl-canc"><div class="gcd-pl-tit gcd-pl-nom"></div><div class="gcd-pl-cs"></div>' +
      '<div class="gcd-pl-acc"><button type="button" data-a="agregar"><i class="fa-solid fa-music"></i> ' + t("Agregar canciones") + '</button>' +
      '<button type="button" data-a="renombrar"><i class="fa-solid fa-pen"></i> ' + t("Renombrar") + '</button>' +
      '<button type="button" data-a="exportar"><i class="fa-solid fa-box-archive"></i> ' + t("Guardar en archivador") + '</button>' +
      '<button type="button" data-a="borrar" class="gcd-pl-peligro"><i class="fa-solid fa-trash"></i> ' + t("Borrar") + '</button></div></div></div>' +
      '<div class="gcd-pl-prog" hidden></div>' +
      '<div class="gcd-pl-barra"><button type="button" data-a="ant" title="Anterior"><i class="fa-solid fa-backward-step"></i></button>' +
      '<button type="button" data-a="play" class="gcd-pl-play" title="Reproducir / pausar"><i class="fa-solid fa-play"></i></button>' +
      '<button type="button" data-a="sig" title="Siguiente"><i class="fa-solid fa-forward-step"></i></button>' +
      '<button type="button" data-a="modo" class="gcd-pl-modo"></button>' +
      '<span class="gcd-pl-ahora"></span><button type="button" data-a="detener" title="Quitar playlist (vuelve la música de inicio)"><i class="fa-solid fa-stop"></i></button></div>' +
      '<input type="file" class="gcd-pl-in-aud" accept="audio/*,.mp3,.ogg,.wav,.m4a,.aac,.opus,.flac" multiple hidden>' +
      '<input type="file" class="gcd-pl-in-zip" accept=".zip,application/zip,application/x-zip-compressed" hidden></div>';
    document.body.appendChild(modal);
    var inA = modal.querySelector(".gcd-pl-in-aud"), inZ = modal.querySelector(".gcd-pl-in-zip");
    inA.addEventListener("change", function () { var f = Array.prototype.slice.call(inA.files || []); inA.value = ""; if (f.length) agregarArchivos(est.sel, f); });
    inZ.addEventListener("change", function () { var f = inZ.files && inZ.files[0]; inZ.value = ""; if (f) importarZip(f); });
    modal.addEventListener("click", function (e) {
      if (e.target === modal) { cerrar(); return; }
      var b = e.target.closest("[data-a]"); if (!b || b.tagName === "INPUT") return;
      var a = b.getAttribute("data-a");
      if (a === "cerrar") cerrar();
      else if (a === "nueva") { pedirNombre(nombreUnico("Mi playlist"), t("Nueva playlist")).then(function (n) { if (n != null && String(n).trim()) nueva(n); }); }
      else if (a === "importar") inZ.click();
      else if (a === "agregar") { if (!est.sel) nueva(); inA.click(); }
      else if (a === "renombrar") renombrar(est.sel);
      else if (a === "exportar") exportar(est.sel);
      else if (a === "borrar") borrarLista(est.sel);
      else if (a === "ant") anterior();
      else if (a === "sig") siguiente();
      else if (a === "play") { if (est.sonando && est.activa === est.sel) pausar(); else reproducir(est.sel); }
      else if (a === "modo") { est.modo = est.modo === "orden" ? "aleatorio" : "orden"; var cur = lista(est.activa) && est.orden[est.idx]; rehacerOrden(); if (typeof cur === "number") { var k = est.orden.indexOf(cur); if (k >= 0) est.idx = k; } guardar(); pintar(); }
      else if (a === "detener") detener();
      else if (a === "sel") { est.sel = b.getAttribute("data-id"); guardar(); pintar(); }
      else if (a === "tocar") reproducir(est.sel, +b.getAttribute("data-i"));
      else if (a === "quitar") quitarCancion(est.sel, b.getAttribute("data-id"));
      else if (a === "subir") moverCancion(est.sel, b.getAttribute("data-id"), -1);
      else if (a === "bajar") moverCancion(est.sel, b.getAttribute("data-id"), 1);
    });
    return modal;
  }
  function fmtMB(n) { return n ? (n / 1048576).toFixed(1) + " MB" : ""; }
  function pintarBarra() {
    if (!modal) return;
    var p = modal.querySelector(".gcd-pl-play i");
    var sonandoSel = est.sonando && est.activa === est.sel;
    if (p) p.className = "fa-solid " + (sonandoSel ? "fa-pause" : "fa-play");
    var m = modal.querySelector(".gcd-pl-modo");
    if (m) m.innerHTML = est.modo === "aleatorio" ? '<i class="fa-solid fa-shuffle"></i> ' + t("Aleatorio") : '<i class="fa-solid fa-arrow-down-1-9"></i> ' + t("En orden");
    var ah = modal.querySelector(".gcd-pl-ahora");
    var la = lista(est.activa);
    if (ah) ah.textContent = la && nombreActual ? ((est.sonando ? "♪ " : "❚❚ ") + nombreActual + " · " + la.nombre) : t("Sin playlist activa (suena la música de inicio)");
  }
  function pintar() {
    pintarEstado();
    pintarMini();
    if (!modal || modal.hidden) return;
    var ls = modal.querySelector(".gcd-pl-ls"), cs = modal.querySelector(".gcd-pl-cs"), nom = modal.querySelector(".gcd-pl-nom");
    ls.innerHTML = est.listas.length ? est.listas.map(function (l) {
      return '<button type="button" data-a="sel" data-id="' + l.id + '" class="gcd-pl-item' + (l.id === est.sel ? " on" : "") + '">' +
        (l.id === est.activa ? '<i class="fa-solid fa-volume-high"></i> ' : '<i class="fa-solid fa-list"></i> ') + esc(l.nombre) + ' <small>' + l.canciones.length + '</small></button>';
    }).join("") : '<div class="gcd-pl-vacio">' + t("Aún no hay playlists. Crea una o importa un .zip.") + '</div>';
    var l = lista(est.sel);
    nom.textContent = l ? l.nombre : t("Canciones");
    var actual = lista(est.activa) === l ? est.orden[est.idx] : -1;
    cs.innerHTML = l ? (l.canciones.length ? l.canciones.map(function (c, i) {
      return '<div class="gcd-pl-c' + (i === actual && nombreActual ? " on" : "") + '"><button type="button" data-a="tocar" data-i="' + i + '" class="gcd-pl-cn" title="Reproducir">' +
        '<span>' + (i + 1) + '.</span> ' + esc(c.nombre) + ' <small>' + fmtMB(c.size) + '</small></button>' +
        '<button type="button" data-a="subir" data-id="' + c.id + '" title="Subir">▲</button><button type="button" data-a="bajar" data-id="' + c.id + '" title="Bajar">▼</button>' +
        '<button type="button" data-a="quitar" data-id="' + c.id + '" title="Quitar">×</button></div>';
    }).join("") : '<div class="gcd-pl-vacio">' + t("Playlist vacía: toca «Agregar canciones».") + '</div>') : '<div class="gcd-pl-vacio">' + t("Selecciona o crea una playlist.") + '</div>';
    pintarBarra();
  }
  function pintarEstado() {
    var s = document.getElementById("gcd-playlist-status");
    if (!s) return;
    var la = lista(est.activa);
    s.textContent = la ? (t("Activa:") + " " + la.nombre + " (" + la.canciones.length + ") · " + (est.modo === "aleatorio" ? t("Aleatorio") : t("En orden")) + (est.sonando ? "" : " · " + t("en pausa")))
      : (est.listas.length ? est.listas.length + " " + t("playlist(s) guardada(s) · ninguna activa") : t("Sin playlists"));
  }
  function abrir() {
    if (!APK) { toast("Las playlists solo están en el APK."); return; }
    crearModal(); modal.hidden = false; modalAbierto = true; document.documentElement.classList.add("gcd-pl-abierto"); aplicarAudio(); pintar();
  }
  function cerrar() { if (!modal) return; modal.hidden = true; modalAbierto = false; document.documentElement.classList.remove("gcd-pl-abierto"); aplicarAudio(); pintarMini(); }

  // ---------- pg31: mini control (en todos los paneles) ----------
  // Burbuja plegable y arrastrable: anterior / reproducir-pausar / siguiente, elegir playlist y canción,
  // quitar (vuelve la música de inicio) y abrir el gestor. Se pinta solo cuando cambia el estado.
  var mini = null, MINI_POS = "gcd-pl-mini-pos", MINI_OPEN = "gcd-pl-mini-open";
  function crearMini() {
    if (!APK) return null;
    if (mini) return mini;
    mini = document.createElement("div");
    mini.id = "gcd-pl-mini"; mini.className = "gcd-pl-mini"; mini.hidden = true;
    mini.innerHTML =
      '<button type="button" class="gcd-plm-burbuja" data-m="toggle" title="' + t("Playlist") + '" aria-label="Playlist"><i class="fa-solid fa-music"></i></button>' +
      '<div class="gcd-plm-panel">' +
      '<div class="gcd-plm-fila"><button type="button" data-m="ant" title="' + t("Anterior") + '"><i class="fa-solid fa-backward-step"></i></button>' +
      '<button type="button" data-m="play" class="gcd-plm-play" title="' + t("Reproducir / pausar") + '"><i class="fa-solid fa-play"></i></button>' +
      '<button type="button" data-m="sig" title="' + t("Siguiente") + '"><i class="fa-solid fa-forward-step"></i></button>' +
      '<button type="button" data-m="detener" title="' + t("Quitar playlist (vuelve la música de inicio)") + '"><i class="fa-solid fa-stop"></i></button>' +
      '<button type="button" data-m="abrir" title="' + t("Abrir playlists") + '"><i class="fa-solid fa-list-ul"></i></button></div>' +
      '<select class="gcd-plm-lista" aria-label="Playlist"></select>' +
      '<select class="gcd-plm-cancion" aria-label="' + t("Canción") + '"></select></div>';
    document.body.appendChild(mini);
    try { var pos = JSON.parse(localStorage.getItem(MINI_POS) || "null"); if (pos) { mini.style.left = pos.x + "px"; mini.style.top = pos.y + "px"; mini.style.bottom = "auto"; } } catch (e) {}
    try { mini.classList.toggle("abierto", localStorage.getItem(MINI_OPEN) === "1"); } catch (e) {}
    var selL = mini.querySelector(".gcd-plm-lista"), selC = mini.querySelector(".gcd-plm-cancion");
    selL.addEventListener("change", function () { est.sel = selL.value; reproducir(selL.value, 0); });
    selC.addEventListener("change", function () { var l = lista(est.activa || est.sel); if (l) reproducir(l.id, +selC.value); });
    // Arrastre de la burbuja (tap = plegar / desplegar).
    var bur = mini.querySelector(".gcd-plm-burbuja"), drag = null;
    bur.addEventListener("pointerdown", function (e) {
      var r = mini.getBoundingClientRect();
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, l: r.left, t: r.top, mov: false };
      try { bur.setPointerCapture(e.pointerId); } catch (er) {}
    });
    bur.addEventListener("pointermove", function (e) {
      if (!drag || drag.id !== e.pointerId) return;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.mov && Math.abs(dx) + Math.abs(dy) < 8) return;
      drag.mov = true;
      var x = Math.max(0, Math.min(window.innerWidth - 44, drag.l + dx)), y = Math.max(0, Math.min(window.innerHeight - 44, drag.t + dy));
      mini.style.left = x + "px"; mini.style.top = y + "px"; mini.style.bottom = "auto";
    });
    var fin = function (e) {
      if (!drag || drag.id !== e.pointerId) return;
      var d = drag; drag = null;
      if (d.mov) { var r = mini.getBoundingClientRect(); try { localStorage.setItem(MINI_POS, JSON.stringify({ x: Math.round(r.left), y: Math.round(r.top) })); } catch (er) {} mini._sinClick = true; }
    };
    bur.addEventListener("pointerup", fin); bur.addEventListener("pointercancel", fin);
    mini.addEventListener("click", function (e) {
      var b = e.target.closest("[data-m]"); if (!b) return;
      var a = b.getAttribute("data-m");
      if (a === "toggle") {
        if (mini._sinClick) { mini._sinClick = false; return; }
        var ab = !mini.classList.contains("abierto"); mini.classList.toggle("abierto", ab);
        try { localStorage.setItem(MINI_OPEN, ab ? "1" : "0"); } catch (er) {}
        if (ab) llenarSelects();
      }
      else if (a === "ant") anterior();
      else if (a === "sig") siguiente();
      else if (a === "play") { if (est.sonando && lista(est.activa)) pausar(); else reproducir(est.activa || est.sel); }
      else if (a === "detener") detener();
      else if (a === "abrir") abrir();
    });
    return mini;
  }
  var firmaSel = "";
  function llenarSelects() {
    if (!mini || !mini.classList.contains("abierto")) return;
    var la = lista(est.activa) || lista(est.sel);
    var actual = la && lista(est.activa) === la ? est.orden[est.idx] : -1;
    var firma = est.listas.map(function (l) { return l.id + ":" + l.nombre + ":" + l.canciones.length; }).join("|") + "#" + (la ? la.id : "") + "#" + actual + "#" + (nombreActual ? 1 : 0);
    if (firma === firmaSel) return;
    firmaSel = firma;
    var selL = mini.querySelector(".gcd-plm-lista"), selC = mini.querySelector(".gcd-plm-cancion");
    selL.innerHTML = est.listas.map(function (l) { return '<option value="' + l.id + '"' + (la && l.id === la.id ? " selected" : "") + '>' + esc(l.nombre) + '</option>'; }).join("");
    selC.innerHTML = la && la.canciones.length ? ((actual < 0 || !nombreActual ? '<option value="" selected disabled>' + esc(t("Elegir canción…")) + '</option>' : "") +
      la.canciones.map(function (c, i) { return '<option value="' + i + '"' + (i === actual && nombreActual ? " selected" : "") + '>' + (i + 1) + ". " + esc(c.nombre) + '</option>'; }).join(""))
      : '<option value="" disabled selected>' + esc(t("Playlist vacía")) + '</option>';
  }
  function pintarMini() {
    if (!APK || !cargado) return;
    if (!est.listas.length) { if (mini) mini.hidden = true; return; }
    crearMini();
    mini.hidden = false;
    var suena = est.sonando && !!lista(est.activa);
    mini.classList.toggle("sonando", suena);
    var i = mini.querySelector(".gcd-plm-play i"); if (i) i.className = "fa-solid " + (suena ? "fa-pause" : "fa-play");
    mini.querySelector(".gcd-plm-burbuja").title = nombreActual ? ((suena ? "♪ " : "❚❚ ") + nombreActual) : t("Playlist");
    llenarSelects();
  }

  function quitarAjustesWeb() {
    var s = document.getElementById("gcd-playlist-status");
    var it = s && s.closest(".setting-item");
    if (it) it.remove();
    if (mini) { mini.hidden = true; mini.remove(); mini = null; }
    document.documentElement.classList.remove("gcd-pl-abierto");
  }
  function noop() {}
  function init() {
    if (!APK) {
      quitarAjustesWeb();
      cargado = true;
      window.abrirPlaylistGCD = function () { toast("Las playlists solo están en el APK."); };
      window.PlaylistGCD = { apk: false, abrir: window.abrirPlaylistGCD, cerrar: noop, siguiente: noop, anterior: noop, reproducir: noop, pausar: noop, detener: noop,
        _nueva: function () { return null; }, _agregar: function () { return Promise.resolve(0); }, _exportar: noop,
        estado: function () { return { listas: 0, activa: null, sonando: false, modo: "orden", cargado: true, pista: "" }; }, _el: null };
      return;
    }
    if (!window.AlmacenGCD) return;
    if (window.GCDAudio && GCDAudio.registrarPlaylist) GCDAudio.registrarPlaylist(el);
    AlmacenGCD.metaGet(META, null).then(function (c) {
      if (c && Array.isArray(c.listas)) {
        est.listas = c.listas; est.activa = c.activa || null; est.sel = c.sel || (c.listas[0] && c.listas[0].id) || null;
        est.modo = c.modo === "aleatorio" ? "aleatorio" : "orden"; est.enMenu = !!c.enMenu; est.sonando = !!c.sonando; est.idx = +c.idx || 0;
      }
      cargado = true;
      if (lista(est.activa)) { rehacerOrden(); cargar(est.idx); } else { est.activa = null; aplicarAudio(); }
      pintar();
    }).catch(function (e) { console.warn(e); cargado = true; pintar(); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && modal && !modal.hidden) { if (typeof window.gcdModalAbierto === "function" && window.gcdModalAbierto()) return; cerrar(); } });
    window.addEventListener("gcd-idioma", pintar);
  }
  window.abrirPlaylistGCD = abrir;
  window.PlaylistGCD = { apk: true, abrir: abrir, cerrar: cerrar, siguiente: siguiente, anterior: anterior, reproducir: reproducir, pausar: pausar, detener: detener,
    _nueva: nueva, _agregar: agregarArchivos, _exportar: exportar, _renombrar: renombrar, _borrar: borrarLista,
    estado: function () { return { listas: est.listas.length, activa: est.activa, sonando: est.sonando, modo: est.modo, cargado: cargado, pista: nombreActual }; }, _el: el };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
