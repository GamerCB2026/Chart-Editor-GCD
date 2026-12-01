/* V0.8.3 t33 — Audio de la interfaz GCD (un solo módulo para todo):
   · ClickGCD.mp3  → cada clic del mouse / toque del dedo (1 por gesto, solo al pulsar).
   · EnterGCD.mp3  → botón de inicio y entrar a un apartado del menú (clic, toque o Enter).
   · Pump.mp3      → cambio de selección del menú (ya existía; solo usa el volumen de sonidos).
   · GCDMenu.mp3   → música de fondo en bucle: interfaz de inicio/menú, Stage Editor y Animation Editor.
                     Se calla en Chart Editor y Camera Editor.
   Ajustes en localStorage "gcd_audio_v2". */
(function () {
  "use strict";
  var KEY = "gcd_audio_v2";
  var DEF = { click: true, stageMusic: true, animMusic: true, music: 1, sfx: 0.5 };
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
  function musica() {
    if (!bgm) { bgm = new Audio(bgmSrc); bgm.loop = true; bgm.preload = "auto"; }
    return bgm;
  }
  function setMusicaSrc(url) {
    var next = url || BGM_DEFAULT;
    var playing = !!(bgm && !bgm.paused);
    if (bgm && bgmSrc === next && bgm.getAttribute && bgm.src) { sync(); return; }
    if (bgm) { try { bgm.pause(); } catch (e) {} }
    bgmSrc = next;
    bgm = new Audio(bgmSrc);
    bgm.loop = true;
    bgm.preload = "auto";
    if (playing) sync();
  }
  function vis(el) { return !!el && !el.hidden && !el.classList.contains("hidden") && getComputedStyle(el).display !== "none"; }
  // Dónde está el usuario: "shell" (inicio/menú/ventanas), "stage", "anim" o "" (Chart / Camera / nada).
  function contexto() {
    var g = function (id) { return document.getElementById(id); };
    if (vis(g("cam-editor"))) return "";
    if (vis(g("stage-editor"))) return "stage";
    if (vis(g("anim-editor"))) return "anim";
    var ws = g("editor-workspace"); if (ws && ws.classList.contains("active")) return "";
    if (vis(g("main-menu"))) return "shell";
    return "";
  }
  function quiereMusica(c) {
    if (cfg.music <= 0 || document.hidden) return false;
    if (c === "shell") return true;
    if (c === "stage") return cfg.stageMusic;
    if (c === "anim") return cfg.animMusic;
    return false;
  }
  var bloqueado = false; // el navegador no dejó arrancar sin gesto
  function sync() {
    var c = contexto(), m;
    if (quiereMusica(c)) {
      m = musica(); m.volume = clamp(cfg.music);
      if (m.paused) { var r = m.play(); if (r && r.then) r.then(function () { bloqueado = false; }, function () { bloqueado = true; }); }
    } else if (bgm && !bgm.paused) bgm.pause();
  }

  // ---------- Clic / toque: 1 sonido por gesto físico ----------
  // Solo pointerdown (no click/mousedown/touchstart), solo el dedo/botón principal: un arrastre suena una vez al pulsar.
  document.addEventListener("pointerdown", function (e) {
    if (bloqueado || (bgm && bgm.paused)) sync(); // desbloqueo del autoplay dentro del gesto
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
  window.addEventListener("pagehide", function () { if (bgm) bgm.pause(); });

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
    var pares = [["click", "gcd-audio-click"], ["stageMusic", "gcd-audio-stage"], ["animMusic", "gcd-audio-anim"]];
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

  window.GCDAudio = {
    sfx: sfx,
    click: function () { if (cfg.click) sfx("click"); },
    enter: function () { sfx("enter"); },
    pump: function () { sfx("pump"); },
    sync: sync,
    get: function (k) { return k ? cfg[k] : JSON.parse(JSON.stringify(cfg)); },
    set: set,
    setPct: function (k, pct, preview) { set(k, (+pct || 0) / 100); if (preview && k === "sfx") sfx("click"); },
    setMusicaSrc: setMusicaSrc,
    contexto: contexto,
    ultimoEnter: function () { return ultimoEnter; }
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
