/* V0.8.4 BugFix pg32 — Personalización: música + (WEB) fondos imagen/GIF; (APK) wallpaper manda. */
(function () {
  "use strict";
  var CLASSIC_KEY = "gcd-classic-grid";
  var DB_NAME = "gcd-personalizacion";
  var STORE = "assets";
  var MUSIC_KEY = "music";
  var BG_KEY = "bg";
  var CHARTBG_KEY = "chartbg";
  var MUSIC_DEFAULT = "Interfaz/Musica/GCDMenu.mp3";
  var MAX_MUSIC = 20 * 1024 * 1024;
  var MAX_BG = 8 * 1024 * 1024;
  var MAX_CHARTBG = 16 * 1024 * 1024;
  var MUSIC_EXT = /\.(mp3|ogg|wav|m4a|flac|aac|opus|weba)$/i;
  var BG_EXT = /\.(png|jpe?g|webp|gif|bmp|svg)$/i;
  var urls = { music: null, bg: null, chartbg: null };
  var meta = { music: null, bg: null, chartbg: null };
  // Mismo flag que WallpaperGCD: fondos propios solo en la web; en el APK está el Modo Wallpaper.
  var APK = !!(window.GCDAndroid || document.documentElement.classList.contains("gcd-apk"));

  function toast(m) {
    if (typeof mostrarToastGCD === "function") mostrarToastGCD(m);
    else console.log(m);
  }
  function t(s) { return typeof window.gcdT === "function" ? window.gcdT(s) : s; }

  function classicOn() {
    try { return localStorage.getItem(CLASSIC_KEY) !== "0"; } catch (e) { return true; }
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

  // pg32 WEB: imagen/GIF como fondo CSS fijo. En APK no se aplica (Wallpaper manda).
  function aplicarFondo(rec) {
    meta.bg = rec || null;
    if (APK) { pintarEstados(); return; }
    if (window.GCDWallpaper && GCDWallpaper.ocupa("menu")) { pintarEstados(); return; }
    var root = document.documentElement;
    var menu = document.getElementById("main-menu");
    var img = document.getElementById("gcd-menu-bg-img");
    if (rec && rec.blob) {
      var url = blobUrl("bg", rec.blob);
      root.style.setProperty("--gcd-menu-bg", 'url("' + url + '")');
      if (img) { img.src = url; img.hidden = false; }
      if (menu) menu.classList.add("gcd-menu-bg-custom");
    } else {
      revoke("bg");
      root.style.removeProperty("--gcd-menu-bg");
      if (img) { img.removeAttribute("src"); img.hidden = true; }
      if (menu) menu.classList.remove("gcd-menu-bg-custom");
    }
    pintarEstados();
  }

  function aplicarFondoChart(rec) {
    meta.chartbg = rec || null;
    if (APK) { pintarEstados(); return; }
    if (window.GCDWallpaper && GCDWallpaper.ocupa("chart")) { pintarEstados(); return; }
    var capa = document.getElementById("gcd-chart-bg");
    var root = document.documentElement;
    var antes = root.classList.contains("gcd-chart-bg-on");
    if (rec && rec.blob) {
      var u = blobUrl("chartbg", rec.blob);
      if (capa) capa.style.backgroundImage = 'url("' + u + '")';
      root.classList.add("gcd-chart-bg-on");
    } else {
      revoke("chartbg");
      if (capa) capa.style.backgroundImage = "";
      root.classList.remove("gcd-chart-bg-on");
    }
    var ahora = root.classList.contains("gcd-chart-bg-on");
    if (antes !== ahora && typeof window.gcdReiniciarCanvasWave === "function") window.gcdReiniciarCanvasWave();
    pintarEstados();
  }

  window.gcdPersonalizacionReaplicar = function () {
    if (APK) { aplicarFondo(null); aplicarFondoChart(null); return; }
    aplicarFondo(meta.bg); aplicarFondoChart(meta.chartbg);
  };

  // APK: datos viejos de fondo pasan a la galería Wallpaper y se borran del IDB de personalización.
  function migrarFondoViejo(key, rec, cual) {
    if (!rec) return;
    var W = window.GCDWallpaper;
    if (!(W && W.apk && rec.blob && typeof W.migrar === "function")) return;
    W.migrar(rec, cual).then(function (ok) { if (ok !== false) return idbDel(key); }).catch(function () {});
  }

  function pintarEstados() {
    var m = document.getElementById("gcd-custom-music-status");
    var rm = document.getElementById("gcd-custom-music-reset");
    if (m) m.textContent = meta.music && meta.music.name
      ? (t("Usando:") + " " + meta.music.name)
      : (t("Usando:") + " GCDMenu.mp3 (" + t("predeterminada") + ")");
    if (rm) rm.disabled = !meta.music;
    if (APK) return;
    var b = document.getElementById("gcd-custom-bg-status");
    var rb = document.getElementById("gcd-custom-bg-reset");
    var cb = document.getElementById("gcd-custom-chartbg-status");
    var rcb = document.getElementById("gcd-custom-chartbg-reset");
    if (b) b.textContent = meta.bg && meta.bg.name
      ? (t("Usando:") + " " + meta.bg.name)
      : (t("Usando:") + " Menu.png (" + t("predeterminado") + ")");
    if (cb) cb.textContent = meta.chartbg && meta.chartbg.name
      ? (t("Usando:") + " " + meta.chartbg.name)
      : (t("Usando:") + " " + t("color predeterminado"));
    if (rb) rb.disabled = !meta.bg;
    if (rcb) rcb.disabled = !meta.chartbg;
  }

  function tipoOk(file, kind) {
    var n = (file && file.name) || "";
    var typ = (file && file.type) || "";
    if (kind === "music") return typ.indexOf("audio/") === 0 || MUSIC_EXT.test(n);
    return typ.indexOf("image/") === 0 || BG_EXT.test(n);
  }

  function guardarArchivo(kind, file) {
    if (!file) return;
    if (kind !== "music" && APK) return;
    var max = kind === "music" ? MAX_MUSIC : (kind === "chartbg" ? MAX_CHARTBG : MAX_BG);
    if (file.size > max) {
      toast(kind === "music" ? "El audio es demasiado grande (máximo 20 MB)." : (kind === "chartbg" ? "El fondo es demasiado grande (máximo 16 MB)." : "La imagen es demasiado grande (máximo 8 MB)."));
      return;
    }
    if (!tipoOk(file, kind)) {
      toast(kind === "music" ? "Ese archivo no es un audio compatible." : "Ese archivo no es una imagen compatible.");
      return;
    }
    var rec = { name: file.name, type: file.type || "", blob: file, t: Date.now() };
    idbPut(kind === "music" ? MUSIC_KEY : (kind === "chartbg" ? CHARTBG_KEY : BG_KEY), rec).then(function () {
      if (kind === "music") aplicarMusica(rec);
      else if (kind === "chartbg") aplicarFondoChart(rec);
      else aplicarFondo(rec);
      toast(kind === "music" ? "Música de fondo actualizada." : (kind === "chartbg" ? "Fondo del Chart Editor actualizado." : "Fondo de interfaz actualizado."));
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
    if (APK) return;
    idbDel(BG_KEY).catch(function () {}).then(function () {
      aplicarFondo(null);
      toast("Fondo predeterminado restaurado.");
    });
  };
  window.restaurarFondoChartGCD = function () {
    if (APK) return;
    idbDel(CHARTBG_KEY).catch(function () {}).then(function () {
      aplicarFondoChart(null);
      toast("Fondo del Chart Editor restaurado (color predeterminado).");
    });
  };

  function hookInputs() {
    var mi = document.getElementById("gcd-custom-music-input");
    if (mi && !mi._gcdHook) {
      mi._gcdHook = true;
      mi.addEventListener("change", function () {
        var f = mi.files && mi.files[0];
        mi.value = "";
        if (f) guardarArchivo("music", f);
      });
    }
    if (APK) return;
    var ci = document.getElementById("gcd-custom-chartbg-input");
    if (ci && !ci._gcdHook) {
      ci._gcdHook = true;
      ci.addEventListener("change", function () {
        var f = ci.files && ci.files[0];
        ci.value = "";
        if (f) guardarArchivo("chartbg", f);
      });
    }
    var bi = document.getElementById("gcd-custom-bg-input");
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
      idbGet(BG_KEY).catch(function () { return null; }),
      idbGet(CHARTBG_KEY).catch(function () { return null; })
    ]).then(function (arr) {
      if (arr[0] && arr[0].blob) aplicarMusica(arr[0]);
      else pintarEstados();
      if (APK) {
        migrarFondoViejo(BG_KEY, arr[1], "menu");
        migrarFondoViejo(CHARTBG_KEY, arr[2], "chart");
      } else {
        if (arr[2] && arr[2].blob) aplicarFondoChart(arr[2]);
        if (arr[1] && arr[1].blob) aplicarFondo(arr[1]);
        else pintarEstados();
      }
    });
  }

  function init() {
    try { localStorage.removeItem("gcd_viz_fondo_v1"); } catch (e) {}
    if (APK) {
      var a = document.getElementById("gcd-web-fondo-chart"); if (a) a.remove();
      var b = document.getElementById("gcd-web-fondo-menu"); if (b) b.remove();
    }
    pintarClassic();
    hookInputs();
    pintarEstados();
    cargarGuardados();
    window.addEventListener("gcd-idioma", pintarEstados);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
