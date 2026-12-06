/* V0.8.4 BugFix pg30 — Modo Wallpaper + "Anular color del fondo de interfaz".
   · Galería: agregar / elegir / borrar fondos .mp4 (video), .gif o imagen (OPFS / IndexedDB vía AlmacenGCD).
   · Dos asignaciones: interfaz (inicio / menú) y Chart Editor.
   · Video: loop, muted por defecto, playsinline, bajo la grilla, pausado si la pestaña está oculta
     o si su pantalla no está visible. Audio opcional por asignación: se silencia si suena la playlist
     o al reproducir el chart.
   · Anular color: quita los tintes. Con un .mp4 asignado se activa y queda bloqueado; con gif/imagen
     se activa por defecto pero se puede quitar. */
(function () {
  "use strict";
  var NS = "wp", META = "wallpapers_v1", SIN_TINTE = "gcd-sin-tinte";
  var VID_EXT = /\.(mp4|m4v|webm|mov)$/i, GIF_EXT = /\.gif$/i, IMG_EXT = /\.(png|jpe?g|webp|bmp|avif|svg)$/i;
  var st = { items: [], menu: null, chart: null, audio: { menu: false, chart: false } };
  var urls = {}; // id → blob URL (solo de los asignados)
  var capas = { menu: null, chart: null }; // { tipo, el }
  var modal = null;
  // pg31: el Modo Wallpaper (y "Anular color") es solo del APK.
  var APK = !!(window.GCDAndroid || window.GCDDesktop || document.documentElement.classList.contains("gcd-apk"));
  var listoRes, listo = new Promise(function (r) { listoRes = r; });

  function t(s) { return typeof window.gcdT === "function" ? window.gcdT(s) : s; }
  function toast(m) { if (typeof mostrarToastGCD === "function") mostrarToastGCD(t(m)); else console.log(m); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function item(id) { for (var i = 0; i < st.items.length; i++) if (st.items[i].id === id) return st.items[i]; return null; }
  function guardar() { return AlmacenGCD.metaSet(META, st).catch(function (e) { console.warn(e); }); }
  function tipoDe(f) {
    var n = f.name || "", ty = f.type || "";
    if (ty.indexOf("video/") === 0 || VID_EXT.test(n)) return "video";
    if (ty === "image/gif" || GIF_EXT.test(n)) return "gif";
    if (ty.indexOf("image/") === 0 || IMG_EXT.test(n)) return "imagen";
    return "";
  }

  // ---------- Anular color ----------
  function sinTinteGuardado() { try { return localStorage.getItem(SIN_TINTE) === "1"; } catch (e) { return false; } }
  function hayVideo() { var a = item(st.menu), b = item(st.chart); return !!((a && a.tipo === "video") || (b && b.tipo === "video")); }
  function pintarSinTinte() {
    var bloq = hayVideo(), on = bloq || sinTinteGuardado();
    document.documentElement.classList.toggle("gcd-sin-tinte", on);
    var a = document.getElementById("gcd-sintinte-on"), b = document.getElementById("gcd-sintinte-off"), d = document.getElementById("gcd-sintinte-desc");
    if (a) { a.classList.toggle("active-theme", on); a.setAttribute("aria-pressed", on ? "true" : "false"); }
    if (b) { b.classList.toggle("active-theme", !on); b.setAttribute("aria-pressed", on ? "false" : "true"); b.classList.toggle("gcd-bloqueado", bloq); b.setAttribute("aria-disabled", bloq ? "true" : "false"); }
    if (d) d.textContent = bloq ? t("Bloqueado: hay un wallpaper .mp4 asignado.") : t("Quita el tinte de color sobre el wallpaper (los paneles no cambian).");
  }
  window.setSinTinteGCD = function (on) {
    if (!on && hayVideo()) { toast("No se puede desactivar mientras haya un wallpaper .mp4."); pintarSinTinte(); return; }
    try { localStorage.setItem(SIN_TINTE, on ? "1" : "0"); } catch (e) {}
    pintarSinTinte();
  };

  // ---------- Capas ----------
  function host(cual) { return cual === "menu" ? document.getElementById("main-menu") : document.getElementById("gcd-chart-bg"); }
  function quitarCapa(cual) {
    var c = capas[cual]; if (!c) return;
    if (c.el) { try { c.el.pause && c.el.pause(); } catch (e) {} if (c.el.tagName === "VIDEO") { c.el.removeAttribute("src"); try { c.el.load(); } catch (e) {} } c.el.remove(); }
    capas[cual] = null;
  }
  function liberarUrls() {
    Object.keys(urls).forEach(function (id) { if (id !== st.menu && id !== st.chart) { try { URL.revokeObjectURL(urls[id]); } catch (e) {} delete urls[id]; } });
  }
  function urlDe(id) {
    if (urls[id]) return Promise.resolve(urls[id]);
    return AlmacenGCD.get(NS, id).then(function (b) { if (!b) return null; urls[id] = URL.createObjectURL(b); return urls[id]; });
  }
  function aplicar(cual) {
    var it = item(st[cual]);
    var root = document.documentElement;
    if (!it) {
      quitarCapa(cual);
      root.classList.remove(cual === "menu" ? "gcd-wp-menu" : "gcd-wp-chart");
      if (typeof window.gcdPersonalizacionReaplicar === "function") window.gcdPersonalizacionReaplicar();
      return Promise.resolve();
    }
    return urlDe(it.id).then(function (u) {
      if (!u) { toast("No se encontró el wallpaper."); return; }
      var h = host(cual); if (!h) return;
      quitarCapa(cual);
      var el;
      if (it.tipo === "video") {
        el = document.createElement("video");
        el.muted = true; el.defaultMuted = true; el.loop = true; el.autoplay = false; el.preload = "auto";
        el.setAttribute("muted", ""); el.setAttribute("playsinline", ""); el.setAttribute("webkit-playsinline", ""); el.setAttribute("disablepictureinpicture", "");
        el.disableRemotePlayback = true;
        el.src = u;
      } else {
        el = document.createElement("img"); el.decoding = "async"; el.alt = ""; el.src = u;
      }
      el.className = "gcd-wp-capa gcd-wp-" + cual;
      el.setAttribute("aria-hidden", "true");
      if (cual === "menu") h.insertBefore(el, h.firstChild); else h.appendChild(el);
      capas[cual] = { tipo: it.tipo, el: el };
      if (cual === "menu") {
        root.classList.add("gcd-wp-menu");
        var mimg = document.getElementById("gcd-menu-bg-img"); if (mimg) mimg.hidden = true;
        h.classList.add("gcd-menu-bg-custom");
      } else {
        root.classList.add("gcd-wp-chart");
        var antes = root.classList.contains("gcd-chart-bg-on");
        h.style.backgroundImage = "";
        root.classList.add("gcd-chart-bg-on");
        if (!antes && typeof window.gcdReiniciarCanvasWave === "function") window.gcdReiniciarCanvasWave();
      }
      sync();
    });
  }
  function aplicarTodo() { return Promise.all([aplicar("menu"), aplicar("chart")]).then(function () { liberarUrls(); pintarSinTinte(); sync(); }); }

  // ---------- Reproducción / audio ----------
  function ctxVisible() { return window.GCDAudio && GCDAudio.contexto ? GCDAudio.contexto() : ""; }
  function hayVideoCapa() { return !!((capas.menu && capas.menu.tipo === "video") || (capas.chart && capas.chart.tipo === "video")); }
  var audioWpOn = false;
  function sync() {
    if (!APK) return;
    // pg31: sin video no hay nada que reproducir: evita trabajo (getComputedStyle) cada 1.5 s.
    if (!hayVideoCapa()) {
      if (audioWpOn && window.GCDAudio && GCDAudio.setWallpaperAudio) { GCDAudio.setWallpaperAudio("menu", false); GCDAudio.setWallpaperAudio("chart", false); }
      audioWpOn = false; return;
    }
    audioWpOn = true;
    var c = ctxVisible(), oculto = document.hidden;
    var plSuena = !!(window.GCDAudio && GCDAudio.playlistAplica && GCDAudio.playlistAplica());
    var cancion = !!(window.GCDAudio && GCDAudio.cancionSonando && GCDAudio.cancionSonando());
    var vol = window.GCDAudio && GCDAudio.volumenMusica ? GCDAudio.volumenMusica() : 1;
    ["menu", "chart"].forEach(function (cual) {
      var cp = capas[cual];
      var visible = cual === "menu" ? (c === "shell") : (c === "chart");
      var audioPedido = !!st.audio[cual] && !!cp && cp.tipo === "video";
      if (window.GCDAudio && GCDAudio.setWallpaperAudio) GCDAudio.setWallpaperAudio(cual, audioPedido && visible && !plSuena);
      if (!cp || cp.tipo !== "video") return;
      var v = cp.el;
      var debeSonar = audioPedido && visible && !oculto && !plSuena && !cancion;
      v.muted = !debeSonar; v.volume = Math.max(0, Math.min(1, vol));
      if (visible && !oculto) { if (v.paused) { var r = v.play(); if (r && r.catch) r.catch(function () { v.muted = true; v.play().catch(function () {}); }); } }
      else if (!v.paused) v.pause();
    });
  }
  document.addEventListener("visibilitychange", sync);
  window.addEventListener("gcd-audio-estado", sync);

  // ---------- Galería ----------
  function agregar(files) {
    var arr = Array.prototype.slice.call(files || []), q = Promise.resolve(), n = 0;
    arr.forEach(function (f) {
      var tipo = tipoDe(f);
      if (!tipo) { toast("Formato no compatible: " + f.name); return; }
      q = q.then(function () {
        var id = AlmacenGCD.uid();
        progreso(t("Guardando") + " " + f.name + "…");
        return AlmacenGCD.put(NS, id, f).then(function () {
          st.items.push({ id: id, nombre: f.name, tipo: tipo, size: f.size || 0, t: Date.now() }); n++;
        });
      });
    });
    return q.then(function () { progreso(""); guardar(); pintar(); if (n) toast(n + " wallpaper(s) agregado(s)."); })
      .catch(function (e) { progreso(""); console.warn(e); toast("No se pudo guardar (¿sin espacio?)."); guardar(); pintar(); });
  }
  // pg31: migra el viejo "Fondo de interfaz propio" / "Fondo del Chart Editor" a la galería.
  function migrar(rec, cual) {
    if (!APK || !rec || !rec.blob || !window.AlmacenGCD) return Promise.resolve(false);
    return listo.then(function () {
      var nombre = rec.name || (cual === "menu" ? "Fondo interfaz" : "Fondo chart");
      var tipo = tipoDe({ name: nombre, type: rec.type || rec.blob.type || "" }) || "imagen";
      var id = AlmacenGCD.uid();
      return AlmacenGCD.put(NS, id, rec.blob).then(function () {
        st.items.push({ id: id, nombre: nombre, tipo: tipo, size: rec.blob.size || 0, t: Date.now() });
        if (!st[cual]) st[cual] = id;
        return guardar().then(function () { return aplicar(cual); }).then(function () { pintarSinTinte(); pintar(); return true; });
      });
    }).catch(function (e) { console.warn(e); return false; });
  }
  function asignar(cual, id) {
    var it = item(id);
    st[cual] = id || null;
    // gif / imagen: "Anular color" se activa por defecto (se puede quitar). mp4: bloqueado (pintarSinTinte).
    if (it && it.tipo !== "video") { try { localStorage.setItem(SIN_TINTE, "1"); } catch (e) {} }
    guardar();
    aplicar(cual).then(function () { liberarUrls(); pintarSinTinte(); pintar(); });
  }
  function borrar(id) {
    var it = item(id); if (!it) return;
    var msg = t("¿Borrar el wallpaper") + " «" + it.nombre + "»?";
    var okp = (typeof window.gcdConfirmar === "function")
      ? window.gcdConfirmar(msg, t("Confirmar"), t("Aceptar"), t("Cancelar"))
      : Promise.resolve(window.confirm(msg));
    okp.then(function (ok) { if (ok) borrarHecho(it, id); });
  }
  function borrarHecho(it, id) {
    var pend = [];
    if (st.menu === id) { st.menu = null; pend.push("menu"); }
    if (st.chart === id) { st.chart = null; pend.push("chart"); }
    st.items = st.items.filter(function (x) { return x.id !== id; });
    if (urls[id]) { try { URL.revokeObjectURL(urls[id]); } catch (e) {} delete urls[id]; }
    AlmacenGCD.del(NS, id);
    guardar();
    Promise.all(pend.map(aplicar)).then(function () { pintarSinTinte(); pintar(); });
  }
  function progreso(txt) { var p = modal && modal.querySelector(".gcd-wp-prog"); if (p) { p.textContent = txt; p.hidden = !txt; } }
  var miniUrls = [];
  function crearModal() {
    if (modal) return modal;
    modal = document.createElement("div");
    modal.className = "gcd-pl-modal gcd-wp-modal"; modal.hidden = true;
    modal.innerHTML = '<div class="gcd-pl-caja" role="dialog" aria-label="Wallpapers">' +
      '<div class="gcd-pl-head"><b><i class="fa-solid fa-image"></i> ' + t("Wallpapers") + '</b><button type="button" class="gcd-pl-x" data-w="cerrar" aria-label="Cerrar">×</button></div>' +
      '<div class="gcd-wp-asig"></div><div class="gcd-wp-prog gcd-pl-prog" hidden></div><div class="gcd-wp-grid"></div>' +
      '<div class="gcd-pl-acc"><button type="button" data-w="agregar"><i class="fa-solid fa-plus"></i> ' + t("Agregar .mp4 / .gif / imagen") + '</button></div>' +
      '<input type="file" class="gcd-wp-in" accept="video/mp4,video/webm,.mp4,.m4v,.webm,image/*,.gif,.png,.jpg,.jpeg,.webp" multiple hidden></div>';
    document.body.appendChild(modal);
    var inp = modal.querySelector(".gcd-wp-in");
    inp.addEventListener("change", function () { var f = Array.prototype.slice.call(inp.files || []); inp.value = ""; if (f.length) agregar(f); });
    modal.addEventListener("click", function (e) {
      if (e.target === modal) { cerrar(); return; }
      var b = e.target.closest("[data-w]"); if (!b || b.tagName === "INPUT") return;
      var a = b.getAttribute("data-w"), id = b.getAttribute("data-id");
      if (a === "cerrar") cerrar();
      else if (a === "agregar") inp.click();
      else if (a === "menu" || a === "chart") asignar(a, (st[a] === id) ? null : id);
      else if (a === "borrar") borrar(id);
      else if (a === "quitar") asignar(b.getAttribute("data-c"), null);
    });
    modal.addEventListener("change", function (e) {
      var c = e.target.getAttribute && e.target.getAttribute("data-aud");
      if (c) { st.audio[c] = !!e.target.checked; guardar(); sync(); }
    });
    return modal;
  }
  function etiquetaTipo(tp) { return tp === "video" ? "MP4" : tp === "gif" ? "GIF" : "IMG"; }
  function pintar() {
    pintarEstado();
    if (!modal || modal.hidden) return;
    var asig = modal.querySelector(".gcd-wp-asig"), grid = modal.querySelector(".gcd-wp-grid");
    asig.innerHTML = ["menu", "chart"].map(function (c) {
      var it = item(st[c]);
      return '<div class="gcd-wp-slot"><b>' + (c === "menu" ? t("Interfaz (inicio / menú)") : t("Chart Editor")) + ':</b> <span>' + (it ? esc(it.nombre) + " · " + etiquetaTipo(it.tipo) : t("ninguno")) + '</span>' +
        (it ? ' <button type="button" data-w="quitar" data-c="' + c + '">' + t("Quitar") + '</button>' : "") +
        (it && it.tipo === "video" ? ' <label class="gcd-pl-chk"><input type="checkbox" data-aud="' + c + '"' + (st.audio[c] ? " checked" : "") + '> ' + t("Audio del video activo") + '</label>' : "") + '</div>';
    }).join("");
    miniUrls.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) {} }); miniUrls = [];
    grid.innerHTML = st.items.length ? st.items.map(function (it) {
      return '<div class="gcd-wp-card" data-id="' + it.id + '"><div class="gcd-wp-mini" data-mini="' + it.id + '"><span class="gcd-wp-tag">' + etiquetaTipo(it.tipo) + '</span></div>' +
        '<div class="gcd-wp-nom" title="' + esc(it.nombre) + '">' + esc(it.nombre) + '</div>' +
        '<div class="gcd-wp-btns"><button type="button" data-w="menu" data-id="' + it.id + '" class="' + (st.menu === it.id ? "on" : "") + '">' + t("Interfaz") + '</button>' +
        '<button type="button" data-w="chart" data-id="' + it.id + '" class="' + (st.chart === it.id ? "on" : "") + '">' + t("Chart") + '</button>' +
        '<button type="button" data-w="borrar" data-id="' + it.id + '" class="gcd-pl-peligro" title="Borrar">×</button></div></div>';
    }).join("") : '<div class="gcd-pl-vacio">' + t("Galería vacía. Agrega un .mp4, .gif o una imagen.") + '</div>';
    // Miniaturas perezosas (solo imágenes / gif; el video muestra un fotograma con preload=metadata).
    st.items.forEach(function (it) {
      var box = grid.querySelector('[data-mini="' + it.id + '"]'); if (!box) return;
      AlmacenGCD.get(NS, it.id).then(function (b) {
        if (!b || !modal || modal.hidden) return;
        var u = URL.createObjectURL(b); miniUrls.push(u);
        var m = document.createElement(it.tipo === "video" ? "video" : "img");
        if (it.tipo === "video") { m.muted = true; m.preload = "metadata"; m.setAttribute("playsinline", ""); m.src = u + "#t=0.5"; } else { m.loading = "lazy"; m.src = u; }
        box.insertBefore(m, box.firstChild);
      });
    });
  }
  function pintarEstado() {
    var s = document.getElementById("gcd-wallpaper-status"); if (!s) return;
    var a = item(st.menu), b = item(st.chart);
    s.textContent = t("Interfaz:") + " " + (a ? a.nombre : t("ninguno")) + " · " + t("Chart:") + " " + (b ? b.nombre : t("ninguno")) + " · " + st.items.length + " " + t("en galería");
  }
  function abrir() { crearModal(); modal.hidden = false; pintar(); }
  function cerrar() { if (!modal) return; modal.hidden = true; miniUrls.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) {} }); miniUrls = []; modal.querySelector(".gcd-wp-grid").innerHTML = ""; }

  function quitarAjustesWeb() {
    ["gcd-wallpaper-status", "gcd-sintinte-on"].forEach(function (id) {
      var el = document.getElementById(id), it = el && el.closest(".setting-item");
      if (it) it.remove();
    });
    document.documentElement.classList.remove("gcd-sin-tinte", "gcd-wp-menu", "gcd-wp-chart");
  }
  window.abrirWallpapersGCD = APK ? abrir : function () { toast("El Modo Wallpaper solo está en el APK."); };
  window.GCDWallpaper = {
    apk: APK,
    abrir: window.abrirWallpapersGCD, cerrar: cerrar, sync: sync,
    _agregar: agregar, _asignar: asignar, migrar: migrar,
    ocupa: function (cual) { return APK && !!item(st[cual]); },
    estado: function () { return JSON.parse(JSON.stringify(st)); }
  };
  function init() {
    if (!APK) { quitarAjustesWeb(); listoRes(); return; }
    pintarSinTinte();
    if (!window.AlmacenGCD) { listoRes(); return; }
    AlmacenGCD.metaGet(META, null).then(function (c) {
      if (c && Array.isArray(c.items)) {
        st.items = c.items; st.menu = c.menu || null; st.chart = c.chart || null;
        st.audio = { menu: !!(c.audio && c.audio.menu), chart: !!(c.audio && c.audio.chart) };
      }
      return aplicarTodo();
    }).catch(function (e) { console.warn(e); }).then(function () { listoRes(); pintar(); });
    setInterval(sync, 1500);
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && modal && !modal.hidden) { if (typeof window.gcdModalAbierto === "function" && window.gcdModalAbierto()) return; cerrar(); } });
    window.addEventListener("gcd-idioma", function () { pintarSinTinte(); pintar(); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
