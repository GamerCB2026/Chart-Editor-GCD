/* Launcher only (FNF-style game shell): editor logic and archived projects are intentionally untouched. */
(function () {
  "use strict";

  var STORAGE = "gcd_color_palette_v1";
  var DEFAULTS = {
    default: "#8E27F5",
    stage: "#2795F5",
    anim: "#707070",
    cam: "#06CF18",
    shd: "#F70808"
  };
  var KEYS = ["default", "stage", "anim", "cam", "shd"];
  var SECTION = {
    recientes: "default",
    ajustes: "default",
    descargas: "default",
    creditos: "default",
    stage: "stage",
    anim: "anim",
    cam: "cam",
    shd: "shd"
  };
  var I18N = {
    es: {
      title: "Paleta de colores",
      desc: "Un color por editor. El resto de la interfaz se calcula automáticamente.",
      reset: "Restablecer",
      labels: {
        default: "Predeterminado (Chart Editor)",
        stage: "Stage Editor",
        anim: "Animation Editor",
        cam: "Camera Editor",
        shd: "Shader Editor"
      }
    },
    en: {
      title: "Color palette",
      desc: "One color per editor. The rest of the interface is calculated automatically.",
      reset: "Reset",
      labels: {
        default: "Default (Chart Editor)",
        stage: "Stage Editor",
        anim: "Animation Editor",
        cam: "Camera Editor",
        shd: "Shader Editor"
      }
    },
    "pt-BR": {
      title: "Paleta de cores",
      desc: "Uma cor por editor. O restante da interface é calculado automaticamente.",
      reset: "Restaurar",
      labels: {
        default: "Padrão (Chart Editor)",
        stage: "Stage Editor",
        anim: "Animation Editor",
        cam: "Camera Editor",
        shd: "Shader Editor"
      }
    }
  };

  function hexOk(v) {
    return typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v);
  }
  function norm(v) {
    return hexOk(v) ? ("#" + v.slice(1).toUpperCase()) : null;
  }
  function rgb(h) {
    return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  }
  function toHex(c) {
    return "#" + c.map(function (v) {
      return Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0");
    }).join("").toUpperCase();
  }
  function mix(a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  }
  function lin(c) {
    c /= 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }
  function lum(c) {
    return 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  }
  function contrast(a, b) {
    var L1 = lum(a), L2 = lum(b);
    var hi = Math.max(L1, L2), lo = Math.min(L1, L2);
    return (hi + 0.05) / (lo + 0.05);
  }
  function inkFor(bg) {
    var light = [247, 244, 255], dark = [18, 16, 22];
    var ink = contrast(bg, light) >= contrast(bg, dark) ? light : dark;
    var toward = lum(ink) > 0.5 ? [255, 255, 255] : [0, 0, 0];
    var t = 0, guard = 0;
    while (contrast(ink, bg) < 4.55 && t < 1 && guard < 40) {
      t += 0.08;
      ink = mix(ink, toward, Math.min(1, t));
      guard++;
    }
    return ink;
  }
  function rgba(c, a) {
    return "rgba(" + c.map(function (v) { return Math.round(v); }).join(",") + "," + a + ")";
  }
  function tune(start, toward, ink, min, preferMoreColor) {
    var t = preferMoreColor ? 0.55 : 0.82;
    var step = 0.03;
    var s = mix(start, toward, t);
    var guard = 0;
    while (contrast(s, ink) < min && t < 0.96 && guard < 40) {
      t += step;
      s = mix(start, toward, t);
      guard++;
    }
    while (contrast(s, ink) >= min + 1 && t > (preferMoreColor ? 0.42 : 0.62) && guard < 80) {
      var next = mix(start, toward, t - step);
      if (contrast(next, ink) >= min) {
        t -= step;
        s = next;
      } else break;
      guard++;
    }
    return s;
  }
  function mutedOf(surface, ink) {
    var t = 0.42, s = mix(ink, surface, t), guard = 0;
    while (contrast(s, surface) < 4.5 && t > 0 && guard < 40) {
      t -= 0.03;
      s = mix(ink, surface, t);
      guard++;
    }
    return s;
  }

  function derive(hex, theme) {
    var base = rgb(hex);
    var lightTheme = theme === "light";
    var white = [255, 255, 255];
    var black = [8, 7, 12];
    var accentInk = inkFor(base);
    var surfaceToward = lightTheme ? white : black;
    var surfaceInkGuess = lightTheme ? [24, 17, 36] : white;
    var surface = tune(base, surfaceToward, surfaceInkGuess, 4.6, !lightTheme ? true : false);
    var ink = inkFor(surface);
    if (contrast(surface, ink) < 4.5) {
      surface = tune(base, surfaceToward, ink, 4.6, false);
      ink = inkFor(surface);
    }
    var cardToward = lightTheme ? [236, 232, 245] : mix(surface, base, 0.22);
    var card = tune(lightTheme ? mix(base, white, 0.72) : mix(surface, base, 0.28), surfaceToward, ink, 4.5, true);
    if (lightTheme) card = mix(surface, base, 0.08);
    else card = mix(surface, base, 0.18);
    if (contrast(card, ink) < 4.5) card = surface;
    var muted = mutedOf(surface, ink);
    var border = mix(surface, mix(base, ink, 0.25), 0.45);
    var hover = mix(surface, base, lightTheme ? 0.2 : 0.28);
    var focus = mix(base, inkFor(base)[0] > 200 ? white : [255, 255, 255], 0.35);
    var L = lum(base);
    var washA = Math.min(0.42, Math.max(0.04, (L - 0.16) * 1.1));
    return {
      base: toHex(base),
      accent: toHex(base),
      accentInk: toHex(accentInk),
      surface: rgba(surface, lightTheme ? 0.96 : 0.94),
      surfaceSolid: toHex(surface),
      card: rgba(card, lightTheme ? 0.98 : 0.92),
      ink: toHex(ink),
      muted: toHex(muted),
      border: rgba(border, 0.85),
      hover: rgba(hover, 0.95),
      focus: toHex(focus),
      dash: toHex(base),
      wash: rgba([0, 0, 0], washA)
    };
  }

  function loadPalette() {
    var out = {};
    KEYS.forEach(function (k) { out[k] = DEFAULTS[k]; });
    try {
      var raw = localStorage.getItem(STORAGE);
      if (raw) {
        var parsed = JSON.parse(raw);
        KEYS.forEach(function (k) {
          var n = norm(parsed && parsed[k]);
          if (n) out[k] = n;
        });
      }
    } catch (e) {}
    return out;
  }
  function savePalette(p) {
    try { localStorage.setItem(STORAGE, JSON.stringify(p)); } catch (e) {}
    try { localStorage.removeItem("gcd_menu_color_v1"); } catch (e) {}
  }

  var palette = loadPalette();
  var currentKey = "default";

  function themeName() {
    return document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
  }
  function tabIdFromDom() {
    var btn = document.querySelector("#main-menu .tab-btn.active");
    if (btn && btn.id && btn.id.indexOf("tab-") === 0) return btn.id.slice(4);
    var panel = document.querySelector("#main-menu .content-panel.active");
    if (panel && panel.id && panel.id.indexOf("panel-") === 0) return panel.id.slice(6);
    return "recientes";
  }
  function applyVars(hex) {
    var d = derive(hex, themeName());
    var root = document.documentElement;
    root.style.setProperty("--gcd-base", d.base);
    root.style.setProperty("--gcd-accent", d.accent);
    root.style.setProperty("--gcd-accent-ink", d.accentInk);
    root.style.setProperty("--gcd-surface", d.surface);
    root.style.setProperty("--gcd-card", d.card);
    root.style.setProperty("--gcd-ink", d.ink);
    root.style.setProperty("--gcd-muted", d.muted);
    root.style.setProperty("--gcd-border", d.border);
    root.style.setProperty("--gcd-hover", d.hover);
    root.style.setProperty("--gcd-focus", d.focus);
    root.style.setProperty("--gcd-dash", d.dash);
    root.style.setProperty("--gcd-wash", d.wash);
    root.setAttribute("data-gcd-base", d.base);
    root.setAttribute("data-gcd-section", currentKey);
    return d;
  }
  function paint(tabId) {
    currentKey = SECTION[tabId] || "default";
    return applyVars(palette[currentKey] || DEFAULTS[currentKey]);
  }

  function hook(name, after) {
    var prev = window[name];
    if (typeof prev !== "function" || prev._gcdPalette) return;
    var wrapped = function () {
      var r = prev.apply(this, arguments);
      after.apply(this, arguments);
      return r;
    };
    wrapped._gcdPalette = true;
    window[name] = wrapped;
  }

  function i18n() {
    return I18N[window.gcdIdioma ? window.gcdIdioma() : "es"] || I18N.es;
  }
  function refreshLabels() {
    var box = document.getElementById("gcd-color-palette");
    if (!box) return;
    var t = i18n();
    box.querySelector(".gcd-palette-title").textContent = t.title;
    box.querySelector(".gcd-palette-desc").textContent = t.desc;
    var reset = document.getElementById("gcd-palette-reset");
    if (reset) reset.textContent = t.reset;
    KEYS.forEach(function (k) {
      var lab = box.querySelector('[data-swatch="' + k + '"] .gcd-swatch-name');
      if (lab) lab.textContent = t.labels[k];
    });
  }
  function syncSwatches() {
    KEYS.forEach(function (k) {
      var input = document.getElementById("gcd-swatch-" + k);
      var hex = document.querySelector('[data-swatch="' + k + '"] .gcd-swatch-hex');
      if (input) input.value = palette[k].toLowerCase();
      if (hex) hex.textContent = palette[k];
    });
  }

  function buildPalette() {
    var box = document.createElement("div");
    box.id = "gcd-color-palette";
    box.className = "setting-item";
    box.setAttribute("data-no-i18n", "");
    var rows = KEYS.map(function (k) {
      return '<label class="gcd-swatch" data-swatch="' + k + '">' +
        '<span class="gcd-swatch-name"></span>' +
        '<span class="gcd-swatch-controls">' +
        '<span class="gcd-swatch-hex">' + palette[k] + "</span>" +
        '<input type="color" id="gcd-swatch-' + k + '" value="' + palette[k] + '" aria-label="">' +
        "</span></label>";
    }).join("");
    box.innerHTML = '<div class="gcd-palette-head"><div><div class="gcd-palette-title setting-name"></div>' +
      '<div class="gcd-palette-desc setting-desc"></div></div>' +
      '<button type="button" id="gcd-palette-reset"></button></div>' +
      '<div class="gcd-palette-swatches">' + rows + "</div>";
    var slot = document.getElementById("gcd-palette-slot");
    var list = document.querySelector("#panel-ajustes .settings-list");
    (slot || list || document.getElementById("panel-ajustes")).appendChild(box);
    refreshLabels();
    KEYS.forEach(function (k) {
      var input = document.getElementById("gcd-swatch-" + k);
      if (!input) return;
      input.setAttribute("aria-label", i18n().labels[k]);
      input.addEventListener("input", function (e) {
        var n = norm(e.target.value);
        if (!n) return;
        palette[k] = n;
        savePalette(palette);
        syncSwatches();
        refreshLabels();
        if (k === currentKey) applyVars(n);
      });
    });
    document.getElementById("gcd-palette-reset").addEventListener("click", function () {
      KEYS.forEach(function (k) { palette[k] = DEFAULTS[k]; });
      savePalette(palette);
      syncSwatches();
      applyVars(palette[currentKey]);
    });
    window.addEventListener("gcd-idioma", function () {
      refreshLabels();
      KEYS.forEach(function (k) {
        var input = document.getElementById("gcd-swatch-" + k);
        if (input) input.setAttribute("aria-label", i18n().labels[k]);
      });
    });
  }

  /* ---------- Game shell: title screen -> main menu -> section window ---------- */
  var SHELL_I18N = {
    es: {
      sub: "Editor GCD Update",
      start: "Presiona Para Comenzar A Usar",
      hint: "Toca el botón o pulsa Enter",
      menuHint: "Elige un editor para ver tus proyectos",
      recientes: "Proyectos Chart Editor",
      stage: "Proyectos Stage Editor",
      anim: "Proyectos Animation Editor",
      cam: "Proyectos Camera Editor",
      shd: "Proyectos Shader Editor",
      ajustes: "Configuraciones",
      descargas: "Descargas",
      idioma: "Cambio de idioma",
      creditos: "Créditos",
      back: "Volver al menú",
      langDesc: "Elige el idioma de la interfaz. El cambio se aplica al instante.",
      soon: "Próximamente"
    },
    en: {
      sub: "Editor GCD Update",
      start: "Press To Start Using",
      hint: "Tap the button or press Enter",
      menuHint: "Pick an editor to see your projects",
      recientes: "Chart Editor Projects",
      stage: "Stage Editor Projects",
      anim: "Animation Editor Projects",
      cam: "Camera Editor Projects",
      shd: "Shader Editor Projects",
      ajustes: "Settings",
      descargas: "Downloads",
      idioma: "Change language",
      creditos: "Credits",
      back: "Back to menu",
      langDesc: "Choose the interface language. The change applies instantly.",
      soon: "Coming soon"
    },
    "pt-BR": {
      sub: "Editor GCD Update",
      start: "Pressione Para Começar A Usar",
      hint: "Toque no botão ou pressione Enter",
      menuHint: "Escolha um editor para ver seus projetos",
      recientes: "Projetos Chart Editor",
      stage: "Projetos Stage Editor",
      anim: "Projetos Animation Editor",
      cam: "Projetos Camera Editor",
      shd: "Projetos Shader Editor",
      ajustes: "Configurações",
      descargas: "Downloads",
      idioma: "Mudar idioma",
      creditos: "Créditos",
      back: "Voltar ao menu",
      langDesc: "Escolha o idioma da interface. A mudança é aplicada na hora.",
      soon: "Em breve"
    }
  };
  var SVG = {
    stage: "M3 7l9-4 9 4v10l-9 4-9-4z M3 7l9 4 9-4 M12 11v10",
    anim: "M13 5a2 2 0 1 0 0-4 2 2 0 0 0 0 4 M6 12l4-5 4 2 4 1 M10 7l-1 8-5 6 M9 15l6 1 3 5",
    cam: "M3 6h12v12H3z M15 10l6-4v12l-6-4",
    shd: "M7 11V7a5 5 0 0 1 10 0v4 M5 11h14v10H5z M12 15v2",
    descargas: "M12 3v12 M7 10l5 5 5-5 M4 17v4h16v-4",
    idioma: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M3 12h18 M12 3c3 3 3 15 0 18 M12 3c-3 3-3 15 0 18"
  };
  var EDITORS = [
    { id: "recientes", pal: "default", img: "Interfaz/Iconos/ProjectsChartEditor.png" },
    { id: "stage", pal: "stage", img: "Icons/Stage Editor/IconArchivar.png" },
    { id: "anim", pal: "anim", img: "Icons/Animation Editor/IconArchivar.png" },
    { id: "cam", pal: "cam", img: "Icons/Camera Editor/IconArchivar.png" },
    { id: "shd", pal: "shd" } // candado (SVG.shd); no hay IconArchivar propio
  ];
  var SIDE_L = [
    { id: "ajustes", pal: "default", img: "Interfaz/Iconos/Config.png" },
    { id: "creditos", pal: "default", img: "Interfaz/Iconos/Credits.png" }
  ];
  var SIDE_R = [
    { id: "descargas", pal: "default", img: "Interfaz/Iconos/Descargar.png" },
    { id: "idioma", pal: "default", img: "Interfaz/Iconos/Idioma.png" }
  ];
  // Dentro del APK no tiene sentido "Descargar APK": se quita y los 3 botones laterales quedan en una sola fila.
  window.GCD_MENU_ICONS = { SVG: SVG, EDITORS: EDITORS };
  var IS_APK = !!(window.GCDAndroid || document.documentElement.classList.contains("gcd-apk"));
  if (IS_APK) {
    SIDE_L = [SIDE_L[0], SIDE_R[1], SIDE_L[1]];
    SIDE_R = [];
  }
  var LOGO_V = "083t32";
  function logoImg(cls, file, alt) {
    return '<img class="' + cls + '" src="Interfaz/Iconos/' + file + '?v=' + LOGO_V + '" alt="' + alt + '" draggable="false" decoding="async"' +
      ' onerror="this.insertAdjacentHTML(\'afterend\',\'<span class=&quot;' + cls + '-txt&quot;>' + alt + '</span>\');this.remove()">';
  }
  var LANG_OPTS = [
    { k: "es", flag: "ES", name: "Español" },
    { k: "en", flag: "EN", name: "English" },
    { k: "pt-BR", flag: "BR", name: "Português (Brasil)" }
  ];
  SECTION.idioma = "default";

  var screen = "title";
  var busy = false;
  var shellSwitch = false;
  var currentSection = null;
  var mainEl = null;

  function st() {
    var l = window.gcdIdioma ? window.gcdIdioma() : "es";
    return SHELL_I18N[l] || SHELL_I18N.es;
  }
  function reduced() {
    return window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  }
  function later(ms, fn) {
    if (reduced()) fn();
    else setTimeout(fn, ms);
  }
  function iconHtml(item) {
    if (item.img) return '<img src="' + encodeURI(item.img) + '" alt="" draggable="false" decoding="async">';
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + SVG[item.id] + '"/></svg>';
  }
  function itemHtml(item, cls, i) {
    return '<button type="button" class="' + cls + '" data-go="' + item.id + '" data-pal="' + item.pal + '" style="--i:' + i + '">' +
      '<span class="gcd-ico">' + iconHtml(item) + '</span>' +
      '<span class="gcd-lbl" data-k="' + item.id + '"></span></button>';
  }
  function setScreen(name) {
    screen = name;
    ["title", "menu", "section"].forEach(function (n) {
      mainEl.classList.toggle("gcd-screen-" + n, n === name);
      document.body.classList.toggle("gcd-screen-" + n, n === name);
    });
  }
  function tintIcons() {
    mainEl.querySelectorAll("[data-pal]").forEach(function (b) {
      var hex = palette[b.getAttribute("data-pal")] || DEFAULTS.default;
      b.style.setProperty("--c", hex);
      b.style.setProperty("--c-ink", toHex(inkFor(rgb(hex))));
    });
  }
  function refreshShell() {
    var t = st();
    mainEl.querySelectorAll(".gcd-lbl[data-k]").forEach(function (el) {
      el.textContent = t[el.getAttribute("data-k")] || "";
    });
    mainEl.querySelectorAll("[data-t]").forEach(function (el) {
      if (el.closest(".gcd-shell, #panel-idioma")) el.textContent = t[el.getAttribute("data-t")] || el.textContent;
    });
    var lang = window.gcdIdioma ? window.gcdIdioma() : "es";
    mainEl.querySelectorAll(".gcd-lang-opt").forEach(function (b) {
      var on = b.getAttribute("data-lang") === lang;
      b.classList.toggle("is-on", on);
      b.setAttribute("aria-pressed", String(on));
    });
    document.documentElement.setAttribute("lang", lang === "pt-BR" ? "pt-BR" : lang);
    updateWinTitle();
  }
  function updateWinTitle() {
    var el = mainEl && mainEl.querySelector(".gcd-win-title");
    if (el && currentSection) el.textContent = st()[currentSection] || "";
  }
  // V0.8.3 t33: el audio vive en js/AudioGCD.js (volumen de sonidos de Ajustes).
  function playPump() {
    if (window.GCDAudio) window.GCDAudio.pump();
  }
  function playEnter() {
    if (window.GCDAudio) { window.GCDAudio.enter(); window.GCDAudio.sync(); }
  }
  function select(btn, focus, silent) {
    if (!btn) return;
    var changed = !btn.classList.contains("is-selected");
    mainEl.querySelectorAll(".gcd-shell .is-selected").forEach(function (b) {
      if (b !== btn) b.classList.remove("is-selected");
    });
    btn.classList.add("is-selected");
    if (focus) btn.focus({ preventScroll: false });
    if (changed && !silent) playPump();
  }
  function startGame() {
    if (screen !== "title" || busy) return;
    busy = true;
    playEnter();
    mainEl.classList.add("gcd-starting");
    later(720, function () {
      mainEl.classList.remove("gcd-starting");
      paint("menu");
      setScreen("menu");
      busy = false;
      var first = mainEl.querySelector(".gcd-item.is-selected") || mainEl.querySelector(".gcd-item");
      select(first, true, true);
    });
  }
  function openSection(id, btn, teclado) {
    if (screen !== "menu" || busy) return;
    busy = true;
    // EnterGCD al entrar a un apartado, sea con clic, toque o teclado.
    playEnter();
    if (btn) {
      select(btn, false, true);
      btn.classList.add("gcd-confirm");
    }
    mainEl.classList.add("gcd-leaving");
    later(560, function () {
      if (btn) btn.classList.remove("gcd-confirm");
      mainEl.classList.remove("gcd-leaving");
      currentSection = id;
      shellSwitch = true;
      try { window.switchTab(id); } finally { shellSwitch = false; }
      paint(id);
      setScreen("section");
      updateWinTitle();
      var panel = document.getElementById("panel-" + id);
      if (panel) panel.scrollTop = 0;
      busy = false;
      var back = mainEl.querySelector(".gcd-back");
      if (back) back.focus({ preventScroll: true });
    });
  }
  function goMenu() {
    if (screen !== "section" || busy) return;
    busy = true;
    mainEl.classList.add("gcd-closing");
    later(300, function () {
      mainEl.classList.remove("gcd-closing");
      paint("menu");
      setScreen("menu");
      busy = false;
      var sel = mainEl.querySelector('.gcd-shell [data-go="' + currentSection + '"]') || mainEl.querySelector(".gcd-item");
      select(sel, true, true);
    });
  }

  function buildShell(main) {
    var shell = document.createElement("div");
    shell.className = "gcd-shell";
    shell.setAttribute("data-no-i18n", "");
    shell.innerHTML =
      '<div class="gcd-fx" aria-hidden="true"><span class="gcd-fx-glow"></span><span class="gcd-fx-lines"></span></div>' +
      '<section class="gcd-title" aria-label="GCD">' +
        '<div class="gcd-title-inner">' +
          '<h1 class="gcd-logo">' + logoImg("gcd-logo-img", "GCD.png", "GCD") + logoImg("gcd-logo-ced", "CED.png", "Editor GCD Update") + '</h1>' +
          '<button type="button" class="gcd-start"><span class="gcd-start-arrow" aria-hidden="true"></span><span data-t="start"></span><span class="gcd-start-arrow gcd-r" aria-hidden="true"></span></button>' +
          '<p class="gcd-title-hint" data-t="hint"></p>' +
        '</div>' +
      '</section>' +
      '<section class="gcd-menu" aria-label="Menu">' +
        '<header class="gcd-menu-head"><span class="gcd-menu-logo">' + logoImg("gcd-menu-logo-img", "GCD.png", "GCD") + '</span><span class="gcd-menu-sub" data-t="menuHint"></span></header>' +
        '<nav class="gcd-side gcd-side-l">' + SIDE_L.map(function (x, i) { return itemHtml(x, "gcd-side-btn", i); }).join("") + '</nav>' +
        '<nav class="gcd-list" aria-label="Editors">' + EDITORS.map(function (x, i) { return itemHtml(x, "gcd-item", i); }).join("") + '</nav>' +
        (SIDE_R.length ? '<nav class="gcd-side gcd-side-r">' + SIDE_R.map(function (x, i) { return itemHtml(x, "gcd-side-btn", i + 2); }).join("") + '</nav>' : '') +
      '</section>' +
      '<div class="gcd-winbar">' +
        '<button type="button" class="gcd-back"><span class="gcd-back-arrow" aria-hidden="true"></span><span data-t="back"></span></button>' +
        '<h2 class="gcd-win-title"></h2>' +
      '</div>';
    main.prepend(shell);

    var lang = document.createElement("div");
    lang.id = "panel-idioma";
    lang.className = "content-panel";
    lang.setAttribute("data-no-i18n", "");
    lang.innerHTML = '<div class="panel-header"><h1 class="panel-title gcd-lbl" data-k="idioma"></h1><p class="panel-subtitle" data-t="langDesc"></p></div>' +
      '<div class="gcd-lang-list">' + LANG_OPTS.map(function (o, i) {
        return '<button type="button" class="gcd-lang-opt" data-lang="' + o.k + '" style="--i:' + i + '"><span class="gcd-flag-chip">' + o.flag + '</span><span class="gcd-lang-name">' + o.name + '</span><span class="gcd-lang-check" aria-hidden="true">✓</span></button>';
      }).join("") + '</div>';
    main.append(lang);

    shell.querySelector(".gcd-start").addEventListener("click", startGame);
    shell.querySelector(".gcd-back").addEventListener("click", goMenu);
    shell.querySelectorAll("[data-go]").forEach(function (b) {
      b.addEventListener("click", function () { openSection(b.getAttribute("data-go"), b); });
      // Solo el mouse real selecciona al pasar por encima (en el dedo el toque ya suena con ClickGCD).
      b.addEventListener("pointerenter", function (e) { if (e.pointerType === "mouse" && screen === "menu" && !busy) select(b); });
      b.addEventListener("pointerdown", function () { b._gcdToque = Date.now(); });
      // Foco por teclado (Tab) suena Pump; el foco que deja un toque/clic no (ya sonó ClickGCD).
      b.addEventListener("focus", function () { if (screen === "menu" && !busy) select(b, false, Date.now() - (b._gcdToque || 0) < 800); });
    });
    lang.querySelectorAll(".gcd-lang-opt").forEach(function (b) {
      b.addEventListener("click", function () {
        var l = b.getAttribute("data-lang");
        var actual = window.gcdIdioma ? window.gcdIdioma() : null;
        if (window.gcdSetIdioma) window.gcdSetIdioma(l);
        if (l && l !== actual) playEnter();
        refreshShell();
      });
    });
    var sel = document.getElementById("gcd-idioma-flot");
    if (sel) sel.classList.add("gcd-hidden-select");
  }

  function init() {
    var main = document.getElementById("main-menu");
    if (!main) return;
    mainEl = main;
    main.classList.add("gcd-game-home", "gcd-fnf");
    if (IS_APK) { main.classList.add("gcd-apk-menu"); document.documentElement.classList.add("gcd-apk"); }
    buildShell(main);
    setScreen("title");

    try { localStorage.removeItem("gcd_menu_color_v1"); } catch (e) {}
    var leftover = document.getElementById("gcd-color-settings") || document.getElementById("gcd-menu-color");
    if (leftover) {
      var wrap = leftover.id === "gcd-color-settings" ? leftover : leftover.closest("#gcd-color-settings");
      if (wrap) wrap.remove();
    }
    buildPalette();
    tintIcons();
    refreshShell();
    document.querySelectorAll("#gcd-color-palette input[type=color]").forEach(function (inp) {
      inp.addEventListener("input", tintIcons);
    });
    var reset = document.getElementById("gcd-palette-reset");
    if (reset) reset.addEventListener("click", tintIcons);
    window.addEventListener("gcd-idioma", refreshShell);

    hook("switchTab", function (tabId) {
      paint(screen === "section" || shellSwitch ? tabId : "menu");
      if (!shellSwitch && screen === "section" && SECTION[tabId]) {
        currentSection = tabId;
        updateWinTitle();
      }
    });
    hook("setTheme", function () { paint(screen === "section" ? (currentSection || tabIdFromDom()) : "menu"); });
    new MutationObserver(function () { applyVars(palette[currentKey]); }).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"]
    });
    paint("menu");

    document.addEventListener("keydown", function (e) {
      if (main.classList.contains("hidden") || getComputedStyle(main).display === "none") return;
      if (document.querySelector(".modal.active, .stg-modal.active")) return;
      var tag = (e.target && e.target.tagName) || "";
      var typing = /INPUT|TEXTAREA|SELECT/.test(tag) || (e.target && e.target.isContentEditable);
      if (screen === "title") {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); startGame(); }
        return;
      }
      if (screen === "menu") {
        var items = Array.prototype.slice.call(main.querySelectorAll(".gcd-shell [data-go]"));
        var list = Array.prototype.slice.call(main.querySelectorAll(".gcd-item"));
        var cur = main.querySelector(".gcd-shell .is-selected") || list[0];
        var inList = list.indexOf(cur);
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          var pool = inList >= 0 ? list : items;
          var idx = pool.indexOf(cur);
          idx = (idx + (e.key === "ArrowDown" ? 1 : -1) + pool.length) % pool.length;
          select(pool[idx], true);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          select(inList >= 0 ? main.querySelector(".gcd-side-l [data-go]") : list[0], true);
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          select(inList >= 0 ? (main.querySelector(".gcd-side-r [data-go]") || main.querySelector(".gcd-side-l [data-go]:last-child")) : list[0], true);
        } else if ((e.key === "Enter" || e.key === " ") && cur && document.activeElement !== cur) {
          e.preventDefault();
          openSection(cur.getAttribute("data-go"), cur, true);
        }
        return;
      }
      if (screen === "section" && e.key === "Escape" && !typing) {
        e.preventDefault();
        goMenu();
      }
    });

    main.addEventListener("keydown", function (e) {
      if ((e.key === "Enter" || e.key === " ") && e.target.matches(".folder-card[role=button]")) {
        e.preventDefault();
        e.target.click();
      }
    });
    function cardAccess() {
      main.querySelectorAll(".folder-card[onclick]").forEach(function (el) {
        if (el.getAttribute("role") !== "button") el.setAttribute("role", "button");
        if (el.tabIndex !== 0) el.tabIndex = 0;
      });
    }
    cardAccess();
    new MutationObserver(cardAccess).observe(main, { childList: true, subtree: true });
  }

  window.gcdDerivePalette = derive;
  window.gcdColorDefaults = DEFAULTS;

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
