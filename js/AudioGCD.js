/* V0.8.3 t33 — Audio de la interfaz GCD (un solo módulo para todo):
   · ClickGCD.mp3  → cada clic del mouse / toque del dedo (1 por gesto, solo al pulsar).
   · EnterGCD.mp3  → botón de inicio y entrar a un apartado del menú (clic, toque o Enter).
   · Pump.mp3      → cambio de selección del menú (ya existía; solo usa el volumen de sonidos).
   · GCDMenu.mp3   → música de fondo en bucle: interfaz de inicio/menú, Stage, Animation, Chart y Camera Editor.
                     pg27: en Chart y Camera Editor suena mientras NO se reproduce la canción / el chart
                     (al reproducir se baja con fade y se pausa; al pausar vuelve).
   Ajustes en localStorage "gcd_audio_v2". */
(function () {
  "use strict";
  var KEY = "gcd_audio_v2";
  var DEF = { click: true, stageMusic: true, animMusic: true, chartMusic: true, camMusic: true, music: 1, sfx: 0.5 };
  var cfg = {};
  try { var raw = JSON.parse(localStorage.getItem(KEY) || "{}"); for (var k in DEF) cfg[k] = (raw && typeof raw[k] === typeof DEF[k]) ? raw[k] : DEF[k]; }
  catch (e) { for (var k2 in DEF) cfg[k2] = DEF[k2]; }
  function clamp(v) { v = +v; return isFinite(v) ? Math.max(0, Math.min(1, v)) : 0; }
  cfg.music = clamp(cfg.music); cfg.sfx = clamp(cfg.sfx);
  function save() { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) {} }

  // ---------- Efectos (pequeño "pool" para que los clics rápidos no se corten) ----------
  // Ganancia base por sonido (los mp3 vienen con niveles distintos; el clic es corto y frecuente).
  var SFX = { click: { src: "sounds/ClickGCD.mp3", gain: 0.7, n: 4 }, enter: { src: "sounds/EnterGCD.mp3", gain: 0.9, n: 2 }, pump: { src: "sounds/Pump.mp3", gain: 1, n: 3 } };
  var pools = {};
  function pool(name) {
    if (pools[name]) return pools[name];
    var d = SFX[name], arr = [];
    for (var i = 0; i < d.n; i++) { var a = new Audio(d.src); a.preload = "auto"; arr.push(a); }
    return (pools[name] = { arr: arr, i: 0 });
  }
  var ultimoEnter = 0;
  function sfx(name) {
    var d = SFX[name]; if (!d) return;
    var vol = clamp(cfg.sfx * d.gain); if (vol <= 0) return;
    if (name === "enter") ultimoEnter = Date.now();
    try {
      var p = pool(name), a = p.arr[p.i]; p.i = (p.i + 1) % p.arr.length;
      a.volume = vol; a.currentTime = 0;
      var r = a.play(); if (r && r.catch) r.catch(function () {});
    } catch (e) {}
  }

  // ---------- Música de fondo ----------
  var BGM_DEFAULT = "Interfaz/Musica/GCDMenu.mp3";
  var bgm = null;
  var bgmSrc = BGM_DEFAULT;
  function engancharBgm(a) {
    if (!a || a._gcdBgmHook) return a;
    a._gcdBgmHook = 1;
    a.addEventListener("error", function () {
      // pg35: si 404/caché rota, fuerza recrear el <audio> en el próximo sync/gesto.
      bloqueado = true;
      try { a.removeAttribute("src"); a.load(); } catch (e) {}
      if (bgm === a) bgm = null;
    });
    return a;
  }
  function musica() {
    if (!bgm) { bgm = engancharBgm(new Audio(bgmSrc)); bgm.loop = true; bgm.preload = "auto"; }
    return bgm;
  }
  function setMusicaSrc(url) {
    var next = url || BGM_DEFAULT;
    var playing = !!(bgm && !bgm.paused);
    if (bgm && bgmSrc === next && bgm.getAttribute && bgm.src && !bgm.error) { sync(); return; }
    if (bgm) { try { bgm.pause(); } catch (e) {} }
    bgmSrc = next;
    bgm = engancharBgm(new Audio(bgmSrc));
    bgm.loop = true;
    bgm.preload = "auto";
    if (playing) sync();
  }
  function vis(el) { return !!el && !el.hidden && !el.classList.contains("hidden") && getComputedStyle(el).display !== "none"; }
  // Dónde está el usuario: "shell" (inicio/menú/ventanas), "stage", "anim" o "" (Chart / Camera / nada).
  function contexto() {
    var g = function (id) { return document.getElementById(id); };
    if (vis(g("cam-editor"))) return "camera";
    if (vis(g("stage-editor"))) return "stage";
    if (vis(g("anim-editor"))) return "anim";
    var ws = g("editor-workspace"); if (ws && ws.classList.contains("active")) return "chart";
    if (vis(g("main-menu"))) return "shell";
    return "";
  }
  function quiereMusica(c, usePl) {
    if (cfg.music <= 0 || document.hidden) return false;
    if (c === "shell") return true;
    if (c === "stage") return usePl || cfg.stageMusic;
    if (c === "anim") return usePl || cfg.animMusic;
    if (c === "chart") return (usePl || cfg.chartMusic) && !chartSuena();
    if (c === "camera") return (usePl || cfg.camMusic) && !camaraSuena();
    return false;
  }
  // pg30: Playlist de música de fondo (PlaylistGCD.js). Suena en Chart y Camera Editor
  // (y opcionalmente en el menú); la música de inicio sigue en las demás pantallas.
  var plEl = null, plOn = false, plMenu = false;
  // pg30: audio de un wallpaper .mp4 (WallpaperGCD.js): tapa la música de inicio, nunca la playlist.
  var wpAud = { menu: false, chart: false };
  function plAplica(c) {
    if (!plOn || !plEl || !plEl.getAttribute("src")) return false;
    // pg31: la playlist activa suena en todos los paneles (control mini en cada uno).
    return c === "chart" || c === "camera" || c === "shell" || c === "stage" || c === "anim";
  }
  // pg27: ¿se está reproduciendo la canción / el chart? (la música de la interfaz cede el paso)
  function chartSuena() { try { return typeof isPlaying !== "undefined" && !!isPlaying; } catch (e) { return false; } }
  function camaraSuena() { try { return typeof ce !== "undefined" && !!ce && !!ce.play; } catch (e) { return false; } }
  var fadeT = 0;
  function cancelarFade() { if (fadeT) { cancelAnimationFrame(fadeT); fadeT = 0; } }
  function fadeA(m, destino, ms, alFinal) {
    cancelarFade();
    if (!m) return;
    if (!(ms > 0)) { m.volume = destino; if (alFinal) alFinal(); return; }
    var ini = m.volume, t0 = Date.now();
    (function paso() {
      var k = Math.min(1, (Date.now() - t0) / ms);
      try { m.volume = clamp(ini + (destino - ini) * k); } catch (e) {}
      if (k < 1) fadeT = requestAnimationFrame(paso);
      else { fadeT = 0; if (alFinal) alFinal(); }
    })();
  }
  var bloqueado = false; // el navegador no dejó arrancar sin gesto
  var cedida = false;    // la música de la interfaz se hizo a un lado porque suena la canción
  function sync() {
    var c = contexto(), usePl = plAplica(c);
    var m = usePl ? plEl : musica();
    var otro = usePl ? bgm : plEl;
    if (otro && !otro.paused) { try { otro.pause(); } catch (e) {} }
    var enEditorConCancion = (c === "chart" && chartSuena()) || (c === "camera" && camaraSuena());
    var wpTapa = !usePl && ((c === "shell" && wpAud.menu) || (c === "chart" && wpAud.chart));
    if (!wpTapa && quiereMusica(c, usePl)) {
      if (m.paused) {
        var desdeSilencio = (c === "chart" || c === "camera") && cedida;
        if (desdeSilencio) m.volume = 0; else m.volume = clamp(cfg.music);
        var r = m.play(); if (r && r.then) r.then(function () { bloqueado = false; }, function () { bloqueado = true; });
        if (desdeSilencio) fadeA(m, clamp(cfg.music), 450);
      } else if (cedida && (c === "chart" || c === "camera")) {
        fadeA(m, clamp(cfg.music), 450);
      } else if (!fadeT) m.volume = clamp(cfg.music);
      cedida = false;
    } else if (m && !m.paused) {
      if (wpTapa) { cancelarFade(); cedida = false; m.pause(); }
      else if (enEditorConCancion && !cedida) {
        cedida = true;
        var mm = m;
        fadeA(mm, 0, 400, function () { if (cedida) { try { mm.pause(); } catch (e) {} } });
      } else if (!enEditorConCancion) { cancelarFade(); cedida = false; m.pause(); }
    }
    emitir();
  }
  var _ultEst = "";
  function emitir() {
    var e = (plEl && !plEl.paused ? "p" : "-") + (bgm && !bgm.paused ? "m" : "-") + (chartSuena() || camaraSuena() ? "s" : "-");
    if (e === _ultEst) return;
    _ultEst = e;
    try { window.dispatchEvent(new CustomEvent("gcd-audio-estado")); } catch (er) {}
  }

  // ---------- Clic / toque: 1 sonido por gesto físico ----------
  // Solo pointerdown (no click/mousedown/touchstart), solo el dedo/botón principal: un arrastre suena una vez al pulsar.
  document.addEventListener("pointerdown", function (e) {
    // pg35: desbloqueo de autoplay / reintento si el mp3 falló al cargar.
    if (bloqueado || !bgm || bgm.paused || (plEl && plEl.paused) || (bgm && bgm.error)) sync();
    if (!e.isPrimary || !cfg.click) return;
    var t = e.target;
    if (t && t.closest) {
      // El botón de inicio y los apartados del menú suenan con EnterGCD, no con Click encima.
      if (t.closest(".gcd-start, .gcd-shell [data-go], .gcd-lang-opt") && vis(document.getElementById("main-menu"))) return;
      // Los sliders de volumen de sonidos ya suenan al soltarlos (vista previa con el volumen nuevo).
      if (t.closest("#gcd-audio-sfx")) return;
    }
    sfx("click");
  }, true);
  document.addEventListener("keydown", function () { if (bloqueado || (bgm && bgm.paused)) sync(); }, true);
  document.addEventListener("visibilitychange", sync);
  // Interruptores de Ajustes accesibles con teclado.
  document.addEventListener("keydown", function (e) {
    var t = e.target;
    if ((e.key === "Enter" || e.key === " ") && t && t.id && /^gcd-audio-.*-(on|off)$/.test(t.id)) { e.preventDefault(); t.click(); }
  });
  window.addEventListener("pagehide", function () { if (bgm) bgm.pause(); if (plEl) plEl.pause(); });

  // Observa abrir/cerrar de los editores sin tocar su código.
  var vigilados = new WeakSet();
  var mo = new MutationObserver(function () { vigilar(); sync(); });
  function vigilar() {
    ["main-menu", "editor-workspace", "stage-editor", "anim-editor", "cam-editor"].forEach(function (id) {
      var el = document.getElementById(id);
      if (el && !vigilados.has(el)) { vigilados.add(el); mo.observe(el, { attributes: true, attributeFilter: ["class", "hidden", "style"] }); }
    });
  }
  function init() {
    vigilar();
    mo.observe(document.body, { childList: true }); // cam-editor se crea al abrirlo
    setInterval(sync, 1500); // respaldo
    pintarAjustes();
    sync(); // en el APK arranca solo; en el navegador espera al primer gesto
  }

  // ---------- Ajustes ----------
  function pintarAjustes() {
    var pares = [["click", "gcd-audio-click"], ["stageMusic", "gcd-audio-stage"], ["animMusic", "gcd-audio-anim"], ["chartMusic", "gcd-audio-chart"], ["camMusic", "gcd-audio-cam"]];
    pares.forEach(function (p) {
      var on = document.getElementById(p[1] + "-on"), off = document.getElementById(p[1] + "-off");
      if (on) { on.classList.toggle("active-theme", !!cfg[p[0]]); on.setAttribute("aria-pressed", cfg[p[0]] ? "true" : "false"); }
      if (off) { off.classList.toggle("active-theme", !cfg[p[0]]); off.setAttribute("aria-pressed", cfg[p[0]] ? "false" : "true"); }
    });
    [["music", "gcd-audio-music"], ["sfx", "gcd-audio-sfx"]].forEach(function (p) {
      var r = document.getElementById(p[1]), v = document.getElementById(p[1] + "-val");
      if (r && document.activeElement !== r) r.value = Math.round(cfg[p[0]] * 100);
      if (v) v.textContent = Math.round(cfg[p[0]] * 100) + "%";
    });
  }
  function set(k, v) {
    if (!(k in DEF)) return;
    cfg[k] = typeof DEF[k] === "boolean" ? !!v : clamp(v);
    save(); pintarAjustes(); sync();
  }

  // Llamado por el Chart Editor / Camera Editor al reproducir o pausar.
  window.gcdMusicaFondoAlReproducir = function () { sync(); };

  window.GCDAudio = {
    sfx: sfx,
    click: function () { if (cfg.click) sfx("click"); },
    enter: function () { sfx("enter"); },
    pump: function () { sfx("pump"); },
    sync: sync,
    alReproducir: function () { sync(); },
    estado: function () { return { paused: !bgm || bgm.paused, volume: bgm ? bgm.volume : 0, cedida: cedida, contexto: contexto() }; },
    get: function (k) { return k ? cfg[k] : JSON.parse(JSON.stringify(cfg)); },
    set: set,
    setPct: function (k, pct, preview) { set(k, (+pct || 0) / 100); if (preview && k === "sfx") sfx("click"); },
    setMusicaSrc: setMusicaSrc,
    // pg30: playlist
    registrarPlaylist: function (el) { plEl = el; if (el) el.addEventListener("ended", function () { emitir(); }); sync(); },
    setPlaylistActiva: function (on, enMenu) { plOn = !!on; plMenu = !!enMenu; if (!plOn && plEl) { try { plEl.pause(); } catch (e) {} } sync(); },
    playlistAplica: function () { return plAplica(contexto()); },
    setWallpaperAudio: function (k, on) { on = !!on; if (wpAud[k] === on) return; wpAud[k] = on; sync(); },
    playlistSonando: function () { return !!(plEl && !plEl.paused && plEl.volume > 0.01); },
    cancionSonando: function () { return chartSuena() || camaraSuena(); },
    volumenMusica: function () { return clamp(cfg.music); },
    contexto: contexto,
    ultimoEnter: function () { return ultimoEnter; },
    _elPlaylist: function () { return plEl; }
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
