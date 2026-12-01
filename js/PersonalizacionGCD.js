/* V0.8.3 pg24 — Personalización persistente (música y fondo propios en IndexedDB)
   y el interruptor "Antiguo Chart Editor Interfaz". */
(function () {
  "use strict";
  var CLASSIC_KEY = "gcd-classic-grid";
  var DB_NAME = "gcd-personalizacion";
  var STORE = "assets";
  var MUSIC_KEY = "music";
  var BG_KEY = "bg";
  var MUSIC_DEFAULT = "Interfaz/Musica/GCDMenu.mp3";
  var MAX_MUSIC = 20 * 1024 * 1024;
  var MAX_BG = 8 * 1024 * 1024;
  var MUSIC_EXT = /\.(mp3|ogg|wav|m4a|flac|aac|opus|weba)$/i;
  var BG_EXT = /\.(png|jpe?g|webp|gif|bmp|svg)$/i;
  var urls = { music: null, bg: null };
  var meta = { music: null, bg: null };

  function toast(m) {
    if (typeof mostrarToastGCD === "function") mostrarToastGCD(m);
    else console.log(m);
  }
  function t(s) { return typeof window.gcdT === "function" ? window.gcdT(s) : s; }

  function classicOn() {
    try { return localStorage.getItem(CLASSIC_KEY) === "1"; } catch (e) { return false; }
  }
  function pintarClassic() {
    var on = classicOn();
    document.documentElement.classList.toggle("gcd-classic-grid", on);
    var a = document.getElementById("gcd-classic-grid-on");
    var b = document.getElementById("gcd-classic-grid-off");
    if (a) { a.classList.toggle("active-theme", on); a.setAttribute("aria-pressed", on ? "true" : "false"); }
    if (b) { b.classList.toggle("active-theme", !on); b.setAttribute("aria-pressed", on ? "false" : "true"); }
  }
  window.setClassicGridGCD = function (on) {
    try { localStorage.setItem(CLASSIC_KEY, on ? "1" : "0"); } catch (e) {}
    pintarClassic();
  };

  function openDB() {
    return new Promise(function (ok, bad) {
      if (!window.indexedDB) { bad(new Error("IndexedDB no disponible")); return; }
      var r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = function () { r.result.createObjectStore(STORE); };
      r.onsuccess = function () { ok(r.result); };
      r.onerror = function () { bad(r.error); };
    });
  }
  function idbGet(key) {
    return openDB().then(function (db) {
      return new Promise(function (ok, bad) {
        var q = db.transaction(STORE, "readonly").objectStore(STORE).get(key);
        q.onsuccess = function () { db.close(); ok(q.result || null); };
        q.onerror = function () { db.close(); bad(q.error); };
      });
    });
  }
  function idbPut(key, val) {
    return openDB().then(function (db) {
      return new Promise(function (ok, bad) {
        var q = db.transaction(STORE, "readwrite").objectStore(STORE).put(val, key);
        q.onsuccess = function () { db.close(); ok(); };
        q.onerror = function () { db.close(); bad(q.error); };
      });
    });
  }
  function idbDel(key) {
    return openDB().then(function (db) {
      return new Promise(function (ok, bad) {
        var q = db.transaction(STORE, "readwrite").objectStore(STORE).delete(key);
        q.onsuccess = function () { db.close(); ok(); };
        q.onerror = function () { db.close(); bad(q.error); };
      });
    });
  }

  function revoke(which) {
    if (urls[which]) { try { URL.revokeObjectURL(urls[which]); } catch (e) {} urls[which] = null; }
  }
  function blobUrl(which, blob) {
    revoke(which);
    urls[which] = URL.createObjectURL(blob);
    return urls[which];
  }

  function aplicarMusica(rec) {
    meta.music = rec || null;
    var src = MUSIC_DEFAULT;
    if (rec && rec.blob) src = blobUrl("music", rec.blob);
    else revoke("music");
    if (window.GCDAudio && typeof GCDAudio.setMusicaSrc === "function") GCDAudio.setMusicaSrc(src);
    pintarEstados();
  }
  function aplicarFondo(rec) {
    meta.bg = rec || null;
    var root = document.documentElement;
    if (rec && rec.blob) {
      root.style.setProperty("--gcd-menu-bg", 'url("' + blobUrl("bg", rec.blob) + '")');
    } else {
      revoke("bg");
      root.style.removeProperty("--gcd-menu-bg");
    }
    pintarEstados();
  }

  function pintarEstados() {
    var m = document.getElementById("gcd-custom-music-status");
    var b = document.getElementById("gcd-custom-bg-status");
    var rm = document.getElementById("gcd-custom-music-reset");
    var rb = document.getElementById("gcd-custom-bg-reset");
    if (m) m.textContent = meta.music && meta.music.name
      ? (t("Usando:") + " " + meta.music.name)
      : (t("Usando:") + " GCDMenu.mp3 (" + t("predeterminada") + ")");
    if (b) b.textContent = meta.bg && meta.bg.name
      ? (t("Usando:") + " " + meta.bg.name)
      : (t("Usando:") + " Menu.png (" + t("predeterminado") + ")");
    if (rm) rm.disabled = !meta.music;
    if (rb) rb.disabled = !meta.bg;
  }

  function tipoOk(file, kind) {
    var n = (file && file.name) || "";
    var typ = (file && file.type) || "";
    if (kind === "music") return typ.indexOf("audio/") === 0 || MUSIC_EXT.test(n);
    return typ.indexOf("image/") === 0 || BG_EXT.test(n);
  }

  function guardarArchivo(kind, file) {
    if (!file) return;
    var max = kind === "music" ? MAX_MUSIC : MAX_BG;
    if (file.size > max) {
      toast(kind === "music" ? "El audio es demasiado grande (máximo 20 MB)." : "La imagen es demasiado grande (máximo 8 MB).");
      return;
    }
    if (!tipoOk(file, kind)) {
      toast(kind === "music" ? "Ese archivo no es un audio compatible." : "Ese archivo no es una imagen compatible.");
      return;
    }
    var rec = { name: file.name, type: file.type || "", blob: file, t: Date.now() };
    idbPut(kind === "music" ? MUSIC_KEY : BG_KEY, rec).then(function () {
      if (kind === "music") aplicarMusica(rec);
      else aplicarFondo(rec);
      toast(kind === "music" ? "Música de fondo actualizada." : "Fondo de interfaz actualizado.");
    }).catch(function (e) {
      console.warn(e);
      toast("No se pudo guardar el archivo.");
    });
  }

  window.restaurarMusicaFondoGCD = function () {
    idbDel(MUSIC_KEY).catch(function () {}).then(function () {
      aplicarMusica(null);
      toast("Música predeterminada restaurada.");
    });
  };
  window.restaurarFondoInterfazGCD = function () {
    idbDel(BG_KEY).catch(function () {}).then(function () {
      aplicarFondo(null);
      toast("Fondo predeterminado restaurado.");
    });
  };

  function hookInputs() {
    var mi = document.getElementById("gcd-custom-music-input");
    var bi = document.getElementById("gcd-custom-bg-input");
    if (mi && !mi._gcdHook) {
      mi._gcdHook = true;
      mi.addEventListener("change", function () {
        var f = mi.files && mi.files[0];
        mi.value = "";
        if (f) guardarArchivo("music", f);
      });
    }
    if (bi && !bi._gcdHook) {
      bi._gcdHook = true;
      bi.addEventListener("change", function () {
        var f = bi.files && bi.files[0];
        bi.value = "";
        if (f) guardarArchivo("bg", f);
      });
    }
  }

  function cargarGuardados() {
    return Promise.all([
      idbGet(MUSIC_KEY).catch(function () { return null; }),
      idbGet(BG_KEY).catch(function () { return null; })
    ]).then(function (arr) {
      if (arr[0] && arr[0].blob) aplicarMusica(arr[0]);
      else pintarEstados();
      if (arr[1] && arr[1].blob) aplicarFondo(arr[1]);
      else pintarEstados();
    });
  }

  function init() {
    pintarClassic();
    hookInputs();
    pintarEstados();
    cargarGuardados();
    window.addEventListener("gcd-idioma", pintarEstados);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
