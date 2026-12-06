/* V0.8.4 BugFix pg30 — Personalización del Stage Editor y del Animation Editor.
   Temas (Por defecto, Oscuro, Neón, Pastel, AMOLED, Clásico FNF), color de acento, opacidad de
   paneles, estilo / color / tamaño de la grilla (Stage) o del checkerboard (Animation) y fondo de vista.
   Guardado en localStorage (unos pocos bytes). Liviano: variables CSS + un patrón cacheado en canvas. */
(function () {
  "use strict";
  // pg33: Personalizar (temas) solo en el APK.
  var APK = !!(window.GCDAndroid || document.documentElement.classList.contains("gcd-apk"));
  var KEY = "gcd_temas_editores_v1";
  var TEMAS = {
    oscuro: { n: "Oscuro", claro: false, bg1: "#0d0f14", bg2: "#151821", bg3: "#1f2430", panel: "#12151c", panel2: "#181c25", text: "#e9edf5", sub: "#9aa3b5", acc: "#7aa2ff", acc2: "#a9c1ff", border: "rgba(160,180,220,.22)", vista: "#0b0d12", grid: "rgba(255,255,255,0.07)", chk: "#161922" },
    neon: { n: "Neón", claro: false, bg1: "#07010f", bg2: "#12022a", bg3: "#1d0640", panel: "#0c0218", panel2: "#150430", text: "#f8ecff", sub: "#c59cff", acc: "#ff2bd6", acc2: "#22f3ff", border: "rgba(255,43,214,.45)", vista: "#05000c", grid: "rgba(34,243,255,0.16)", chk: "#12052a" },
    pastel: { n: "Pastel", claro: true, bg1: "#fdf6ff", bg2: "#f3eaff", bg3: "#e6f4ff", panel: "#fff7fb", panel2: "#f4f0ff", text: "#3b3150", sub: "#7a6f92", acc: "#b48cff", acc2: "#ff8cc6", border: "rgba(180,140,255,.40)", vista: "#f7f1ff", grid: "rgba(180,140,255,0.22)", chk: "#efe6ff" },
    amoled: { n: "AMOLED", claro: false, bg1: "#000000", bg2: "#000000", bg3: "#0a0a0a", panel: "#000000", panel2: "#050505", text: "#ffffff", sub: "#8a8a8a", acc: "#ffffff", acc2: "#cfcfcf", border: "rgba(255,255,255,.16)", vista: "#000000", grid: "rgba(255,255,255,0.08)", chk: "#0b0b0b" },
    fnf: { n: "Clásico FNF", claro: false, bg1: "#1a0b2e", bg2: "#2b1055", bg3: "#3d1a78", panel: "#22093f", panel2: "#2e0f55", text: "#ffffff", sub: "#d6c2ff", acc: "#12fa05", acc2: "#00ffff", border: "rgba(194,75,153,.55)", vista: "#e7e6e6", grid: "rgba(0,0,0,0.10)", chk: "#d9d5d5" }
  };
  var DEF = { tema: "defecto", acento: "", op: 100, grid: "", gridColor: "", tam: 0, fondo: "" };
  var cfg = { stage: Object.assign({}, DEF), anim: Object.assign({}, DEF) };
  try { var raw = JSON.parse(localStorage.getItem(KEY) || "{}"); ["stage", "anim"].forEach(function (k) { if (raw && raw[k]) for (var p in DEF) if (raw[k][p] != null && typeof raw[k][p] === typeof DEF[p]) cfg[k][p] = raw[k][p]; }); } catch (e) {}
  function save() { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) {} }

  function hexA(hex, a) {
    var m = /^#?([0-9a-f]{6})$/i.exec(hex || ""); if (!m) return hex;
    var n = parseInt(m[1], 16); return "rgba(" + (n >> 16 & 255) + "," + (n >> 8 & 255) + "," + (n & 255) + "," + a + ")";
  }
  function aclarar(hex, k) {
    var m = /^#?([0-9a-f]{6})$/i.exec(hex || ""); if (!m) return hex;
    var n = parseInt(m[1], 16), r = n >> 16 & 255, g = n >> 8 & 255, b = n & 255;
    r = Math.round(r + (255 - r) * k); g = Math.round(g + (255 - g) * k); b = Math.round(b + (255 - b) * k);
    return "#" + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
  }

  // ---------- Variables CSS ----------
  var PROPS = { stage: ["--stg-bg1", "--stg-bg2", "--stg-bg3", "--stg-accent", "--stg-accent2", "--stg-text", "--stg-sub", "--stg-card", "--stg-border", "--stg-glow", "--stg-panel", "--stg-panel2"],
    anim: ["--ae-bg1", "--ae-bg2", "--ae-bg3", "--ae-panel", "--ae-card", "--ae-border", "--ae-text", "--ae-sub", "--ae-accent", "--ae-accent2", "--ae-glow", "--ae-on"] };
  function elDe(k) { return document.getElementById(k === "stage" ? "stage-editor" : "anim-editor"); }
  // pg31 (cero lag): sin getComputedStyle (colores base conocidos), solo se tocan las variables que
  // cambian (en el elemento raíz del editor), sin rehacer el DOM, y como máximo una vez por frame.
  var BASE = { stage: { osc: ["#0a1630", "#0e1f42"], cla: ["#e6f0fd", "#f3f8ff"] }, anim: { osc: ["#202226"], cla: ["#eceef0"] } };
  var aplicado = { stage: {}, anim: {} }, clsAplicada = { stage: "", anim: "" };
  function calcular(k, el) {
    var c = cfg[k], T = TEMAS[c.tema], v = {};
    if (!T && !c.acento && c.op >= 100) return v;
    var op = Math.max(0.35, Math.min(1, (c.op || 100) / 100));
    var acc = c.acento || (T && T.acc), acc2 = c.acento ? aclarar(c.acento, 0.35) : (T && T.acc2);
    if (k === "stage") {
      if (T) { v["--stg-bg1"] = T.bg1; v["--stg-bg2"] = T.bg2; v["--stg-bg3"] = T.bg3; v["--stg-text"] = T.text; v["--stg-sub"] = T.sub; v["--stg-border"] = T.border;
        v["--stg-card"] = hexA(T.claro ? "#ffffff" : T.bg3, T.claro ? 0.7 : 0.55); v["--stg-panel"] = hexA(T.panel, op); v["--stg-panel2"] = hexA(T.panel2, op); }
      else if (op < 1) { var b = BASE.stage[el.classList.contains("stg-tema-claro") ? "cla" : "osc"]; v["--stg-panel"] = hexA(b[0], op); v["--stg-panel2"] = hexA(b[1], op); }
      if (acc) { v["--stg-accent"] = acc; v["--stg-accent2"] = acc2; v["--stg-glow"] = hexA(acc, c.tema === "neon" ? 0.55 : 0.3); }
    } else {
      if (T) { v["--ae-bg1"] = T.bg1; v["--ae-bg2"] = T.bg2; v["--ae-bg3"] = T.bg3; v["--ae-text"] = T.text; v["--ae-sub"] = T.sub; v["--ae-border"] = T.border;
        v["--ae-card"] = hexA(T.claro ? "#ffffff" : T.bg3, T.claro ? 0.75 : 0.5); v["--ae-panel"] = hexA(T.panel, op); }
      else if (op < 1) { var claro = el.classList.contains("ae-claro") || document.documentElement.getAttribute("data-theme") === "light"; v["--ae-panel"] = hexA(BASE.anim[claro ? "cla" : "osc"][0], op); }
      if (acc) { v["--ae-accent"] = acc; v["--ae-accent2"] = acc2; v["--ae-glow"] = hexA(acc, c.tema === "neon" ? 0.5 : 0.25); v["--ae-on"] = acc; }
    }
    return v;
  }
  function aplicarCssYa(k) {
    var el = elDe(k); if (!el) return;
    var c = cfg[k], T = TEMAS[c.tema], v = calcular(k, el), prev = aplicado[k], st = el.style;
    for (var p in prev) if (!(p in v)) st.removeProperty(p);
    for (var q in v) if (prev[q] !== v[q]) st.setProperty(q, v[q]);
    aplicado[k] = v;
    var hay = Object.keys(v).length > 0;
    var cls = (hay ? "on" : "") + (hay && c.tema === "neon" ? " neon" : "") + (hay && T && T.claro ? " claro" : "");
    if (cls !== clsAplicada[k]) {
      clsAplicada[k] = cls;
      el.classList.toggle("gcd-et-on", hay); el.classList.toggle("gcd-et-neon", hay && c.tema === "neon"); el.classList.toggle("gcd-et-claro", !!(hay && T && T.claro));
    }
    invalidar(k);
  }
  var rafCss = 0, pendCss = {};
  function aplicarCss(k) {
    pendCss[k] = true;
    if (rafCss) return;
    rafCss = requestAnimationFrame(function () { rafCss = 0; var ks = Object.keys(pendCss); pendCss = {}; ks.forEach(aplicarCssYa); });
  }
  function conAlfa(v, a) {
    v = String(v || "").trim();
    if (/^#[0-9a-f]{6}$/i.test(v)) return hexA(v, a);
    var m = /^rgba?\(([^)]+)\)$/i.exec(v); if (m) { var p = m[1].split(",").slice(0, 3).join(","); return "rgba(" + p + "," + a + ")"; }
    return v;
  }

  // ---------- Canvas ----------
  var cache = { stage: null, anim: null };
  function invalidar(k) { cache[k] = null; pedirFrame(k); }
  function pedirFrame(k) { if (k === "stage" && typeof window.stgPedirFrame === "function") { try { window.stgPedirFrame(); } catch (e) {} } }
  // null → el editor usa su dibujo original (tema "Por defecto" sin cambios de grilla / fondo).
  function canvas(k) {
    if (cache[k] !== null) return cache[k] || null;
    var c = cfg[k], T = TEMAS[c.tema];
    if (!T && !c.grid && !c.gridColor && !c.tam && !c.fondo) { cache[k] = false; return null; }
    var claroEd = (k === "stage" ? (elDe("stage") || {}).classList : (elDe("anim") || {}).classList);
    var esClaro = claroEd && (claroEd.contains("stg-tema-claro") || claroEd.contains("ae-claro"));
    var o = {
      bg: c.fondo || (T ? T.vista : (k === "stage" ? (esClaro ? "#dbe8fb" : "#050b1a") : (esClaro ? "#e9ebee" : "#1b1d21"))),
      grid: c.gridColor ? hexA(c.gridColor, k === "stage" ? 0.35 : 1) : (T ? (k === "stage" ? T.grid : T.chk) : (k === "stage" ? (esClaro ? "rgba(31,116,224,0.12)" : "rgba(77,163,255,0.08)") : (esClaro ? "#dcdfe3" : "#22252a"))),
      estilo: c.grid || (k === "stage" ? "lineas" : "cuadros"),
      tam: c.tam || (k === "stage" ? 100 : 32),
      pat: null, patDpr: 0
    };
    cache[k] = o; return o;
  }
  function gridStage(ctx, cv, o, aMundo, aPantalla) {
    if (o.estilo === "ninguno") return;
    var paso = o.tam, p0 = aMundo(0, 0), p1 = aMundo(cv.width, cv.height);
    var x0 = Math.floor(p0[0] / paso) * paso, y0 = Math.floor(p0[1] / paso) * paso;
    var nx = (p1[0] - x0) / paso, ny = (p1[1] - y0) / paso;
    while (nx * ny > 6000) { paso *= 2; x0 = Math.floor(p0[0] / paso) * paso; y0 = Math.floor(p0[1] / paso) * paso; nx = (p1[0] - x0) / paso; ny = (p1[1] - y0) / paso; }
    var x, y, a, b;
    if (o.estilo === "cuadros") {
      ctx.fillStyle = o.grid;
      for (y = y0; y < p1[1]; y += paso) for (x = x0; x < p1[0]; x += paso) {
        if ((Math.round(x / paso) + Math.round(y / paso)) & 1) continue;
        a = aPantalla(x, y); b = aPantalla(x + paso, y + paso); ctx.fillRect(a[0], a[1], b[0] - a[0], b[1] - a[1]);
      }
      return;
    }
    if (o.estilo === "puntos") {
      ctx.fillStyle = o.grid.replace(/,\s*0?\.\d+\)$/, ",0.55)");
      for (y = y0; y < p1[1]; y += paso) for (x = x0; x < p1[0]; x += paso) { a = aPantalla(x, y); ctx.fillRect(a[0] - 1.5, a[1] - 1.5, 3, 3); }
      return;
    }
    ctx.strokeStyle = o.grid; ctx.lineWidth = 1; ctx.beginPath();
    for (x = x0; x < p1[0]; x += paso) { a = aPantalla(x, 0); ctx.moveTo(a[0], 0); ctx.lineTo(a[0], cv.height); }
    for (y = y0; y < p1[1]; y += paso) { a = aPantalla(0, y); ctx.moveTo(0, a[1]); ctx.lineTo(cv.width, a[1]); }
    ctx.stroke();
  }
  // g = tamaño de celda en px de pantalla (ya con zoom); ox/oy = desplazamiento de cámara.
  function fondoAnim(ctx, cv, o, g, ox, oy) {
    ctx.fillStyle = o.bg; ctx.fillRect(0, 0, cv.width, cv.height);
    if (o.estilo === "liso") return;
    var base = (o.tam / 32);
    g = Math.round((g || 32) * base);
    if (g < 4) return;
    if (!o.pat || o.patDpr !== g) {
      var pc = document.createElement("canvas");
      pc.width = pc.height = g * 2; var x = pc.getContext("2d");
      x.fillStyle = o.grid;
      if (o.estilo === "lineas") { x.fillRect(0, 0, g * 2, 1); x.fillRect(0, g, g * 2, 1); x.fillRect(0, 0, 1, g * 2); x.fillRect(g, 0, 1, g * 2); }
      else if (o.estilo === "puntos") { var r = Math.max(2, Math.round(g / 14)); x.fillRect(0, 0, r, r); x.fillRect(g, g, r, r); x.fillRect(g, 0, r, r); x.fillRect(0, g, r, r); }
      else { x.fillRect(g, 0, g, g); x.fillRect(0, g, g, g); }
      o.pat = ctx.createPattern(pc, "repeat"); o.patDpr = g;
    }
    var px = (((ox || 0) % (g * 2)) + g * 2) % (g * 2), py = (((oy || 0) % (g * 2)) + g * 2) % (g * 2);
    ctx.save(); ctx.translate(px, py); ctx.fillStyle = o.pat; ctx.fillRect(-px, -py, cv.width, cv.height); ctx.restore();
  }

  // ---------- Panel ----------
  var panel = null, panelK = "stage";
  function t(s) { return typeof window.gcdT === "function" ? window.gcdT(s) : s; }
  function abrir(k) {
    if (!APK) return;
    panelK = k === "anim" ? "anim" : "stage";
    if (!panel) {
      panel = document.createElement("div");
      panel.className = "gcd-pl-modal gcd-et-modal"; panel.hidden = true;
      document.body.appendChild(panel);
      panel.addEventListener("click", function (e) {
        if (e.target === panel) { cerrar(); return; }
        var b = e.target.closest("[data-et]"); if (!b) return;
        var a = b.getAttribute("data-et"), c = cfg[panelK];
        if (a === "cerrar") cerrar();
        else if (a === "tema") { c.tema = b.getAttribute("data-v"); cambio(); }
        else if (a === "auto") { c[b.getAttribute("data-v")] = ""; cambio(); }
        else if (a === "reset") { cfg[panelK] = Object.assign({}, DEF); cambio(); }
      });
      panel.addEventListener("change", function (e) { if (e.target.tagName === "SELECT") { var c = cfg[panelK]; c[e.target.getAttribute("data-f")] = e.target.value; cambio(true); } });
      panel.addEventListener("input", function (e) {
        var f = e.target.getAttribute && e.target.getAttribute("data-f"); if (!f) return;
        var c = cfg[panelK], v = e.target.value;
        if (f === "op" || f === "tam") c[f] = +v || 0; else c[f] = v;
        cambio(true);
      });
    }
    if (panel._k !== panelK || panel._lang !== (document.documentElement.lang || "")) { pintar(); panel._k = panelK; panel._lang = document.documentElement.lang || ""; }
    else sincronizar();
    panel.hidden = false;
  }
  function cerrar() { if (panel) panel.hidden = true; }
  var tSave = 0;
  function cambio(suave) {
    aplicarCss(panelK);
    clearTimeout(tSave); tSave = setTimeout(save, 400);
    if (suave) { var v = panel.querySelector('[data-out="op"]'); if (v) v.textContent = cfg[panelK].op + "%"; var w = panel.querySelector('[data-out="tam"]'); if (w) w.textContent = cfg[panelK].tam || t("auto"); }
    else sincronizar();
  }
  // pg31: refleja la config en los controles ya creados (sin reconstruir el panel).
  function sincronizar() {
    var c = cfg[panelK], esSt = panelK === "stage", T = TEMAS[c.tema];
    panel.querySelectorAll(".gcd-et-chip").forEach(function (b) { var on = b.getAttribute("data-v") === c.tema; if (b.classList.contains("on") !== on) b.classList.toggle("on", on); });
    var val = function (f, x) { var i = panel.querySelector('[data-f="' + f + '"]'); if (i && i.value !== String(x)) i.value = x; };
    val("acento", c.acento || (T ? T.acc : (esSt ? "#4da3ff" : "#b9bec7")));
    val("op", c.op); val("grid", c.grid); val("gridColor", c.gridColor || (esSt ? "#4da3ff" : "#22252a"));
    val("tam", c.tam || 0); val("fondo", c.fondo || (T ? T.vista : (esSt ? "#050b1a" : "#1b1d21")));
    var v = panel.querySelector('[data-out="op"]'); if (v) v.textContent = c.op + "%";
    var w = panel.querySelector('[data-out="tam"]'); if (w) w.textContent = c.tam || t("auto");
  }
  function pintar() {
    var c = cfg[panelK], esSt = panelK === "stage";
    var chips = [["defecto", "Por defecto"]].concat(Object.keys(TEMAS).map(function (k) { return [k, TEMAS[k].n]; })).map(function (p) {
      var T = TEMAS[p[0]], sw = T ? 'style="background:linear-gradient(135deg,' + T.bg2 + ' 0 50%,' + T.acc + ' 50% 100%)"' : "";
      return '<button type="button" data-et="tema" data-v="' + p[0] + '" class="gcd-et-chip' + (c.tema === p[0] ? " on" : "") + '"><span class="gcd-et-sw" ' + sw + '></span>' + t(p[1]) + '</button>';
    }).join("");
    var estilos = esSt ? [["", "Líneas (auto)"], ["lineas", "Líneas"], ["puntos", "Puntos"], ["cuadros", "Cuadros"], ["ninguno", "Ninguna"]]
      : [["", "Cuadros (auto)"], ["cuadros", "Cuadros"], ["lineas", "Líneas"], ["puntos", "Puntos"], ["liso", "Liso"]];
    panel.innerHTML = '<div class="gcd-pl-caja gcd-et-caja" role="dialog">' +
      '<div class="gcd-pl-head"><b><i class="fa-solid fa-palette"></i> ' + t(esSt ? "Personalizar Stage Editor" : "Personalizar Animation Editor") + '</b><button type="button" class="gcd-pl-x" data-et="cerrar">×</button></div>' +
      '<div class="gcd-et-sec"><div class="gcd-pl-tit">' + t("Tema") + '</div><div class="gcd-et-chips">' + chips + '</div></div>' +
      '<div class="gcd-et-fila"><label>' + t("Color de acento") + '</label><input type="color" data-f="acento" value="' + (c.acento || (TEMAS[c.tema] ? TEMAS[c.tema].acc : (esSt ? "#4da3ff" : "#b9bec7"))) + '"><button type="button" data-et="auto" data-v="acento">' + t("Auto") + '</button></div>' +
      '<div class="gcd-et-fila"><label>' + t("Opacidad de paneles") + '</label><input type="range" min="35" max="100" step="5" data-f="op" value="' + c.op + '"><span data-out="op">' + c.op + '%</span></div>' +
      '<div class="gcd-et-fila"><label>' + t(esSt ? "Estilo de la grilla" : "Checkerboard") + '</label><select data-f="grid">' + estilos.map(function (e) { return '<option value="' + e[0] + '"' + (c.grid === e[0] ? " selected" : "") + '>' + t(e[1]) + '</option>'; }).join("") + '</select></div>' +
      '<div class="gcd-et-fila"><label>' + t(esSt ? "Color de la grilla" : "Color del checkerboard") + '</label><input type="color" data-f="gridColor" value="' + (c.gridColor || (esSt ? "#4da3ff" : "#22252a")) + '"><button type="button" data-et="auto" data-v="gridColor">' + t("Auto") + '</button></div>' +
      '<div class="gcd-et-fila"><label>' + t("Tamaño") + '</label><input type="range" min="0" max="' + (esSt ? 400 : 96) + '" step="' + (esSt ? 25 : 4) + '" data-f="tam" value="' + (c.tam || 0) + '"><span data-out="tam">' + (c.tam || t("auto")) + '</span></div>' +
      '<div class="gcd-et-fila"><label>' + t("Fondo de vista") + '</label><input type="color" data-f="fondo" value="' + (c.fondo || (TEMAS[c.tema] ? TEMAS[c.tema].vista : (esSt ? "#050b1a" : "#1b1d21"))) + '"><button type="button" data-et="auto" data-v="fondo">' + t("Auto") + '</button></div>' +
      '<div class="gcd-pl-acc"><button type="button" data-et="reset"><i class="fa-solid fa-rotate-left"></i> ' + t("Restablecer") + '</button><button type="button" data-et="cerrar">' + t("Listo") + '</button></div></div>';
  }

  // Botón "Personalizar…" dentro del menú Vista de cada editor.
  function inyectarBotones() {
    var sv = document.querySelector('#stage-editor .stg-drop [data-tema="dark"]');
    if (sv && !document.querySelector('#stage-editor [data-gcd-temas]')) {
      var b = document.createElement("button"); b.type = "button"; b.setAttribute("data-gcd-temas", "stage");
      b.innerHTML = '<i class="fa-solid fa-palette" style="visibility:visible"></i> ' + t("Personalizar…");
      sv.insertAdjacentElement("afterend", b);
    }
    var av = document.querySelector('#anim-editor .ae-drop [data-ae-tema="dark"]');
    if (av && !document.querySelector('#anim-editor [data-gcd-temas]')) {
      var c = document.createElement("button"); c.type = "button"; c.setAttribute("data-gcd-temas", "anim");
      c.innerHTML = '<i class="fa-solid fa-palette"></i> ' + t("Personalizar…");
      av.insertAdjacentElement("afterend", c);
    }
  }
  document.addEventListener("click", function (e) {
    if (!APK) return;
    var b = e.target.closest && e.target.closest("[data-gcd-temas]");
    if (!b) { var tb = e.target.closest && e.target.closest("[data-tema],[data-ae-tema]"); if (tb) setTimeout(function () { aplicarCss("stage"); aplicarCss("anim"); }, 30); return; }
    e.preventDefault(); e.stopPropagation();
    var m = b.closest(".stg-menu, .ae-menu"); if (m) m.classList.remove("open");
    abrir(b.getAttribute("data-gcd-temas"));
  }, true);

  window.GCDTemasEd = { canvas: canvas, gridStage: gridStage, fondoAnim: fondoAnim, abrir: abrir, cerrar: cerrar, aplicar: function () { aplicarCss("stage"); aplicarCss("anim"); }, cfg: function () { return JSON.parse(JSON.stringify(cfg)); } };
  function init() {
    if (!APK) {
      document.querySelectorAll("[data-gcd-temas]").forEach(function (b) { b.remove(); });
      return;
    }
    inyectarBotones(); aplicarCssYa("stage"); aplicarCssYa("anim");
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
