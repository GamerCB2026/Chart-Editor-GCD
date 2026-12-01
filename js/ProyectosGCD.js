/* V0.8.3 — ProyectosGCD (vuelta 2): apartados de proyectos tipo dashboard
   (Chart, Stage, Animation y Camera). Solo decora y ordena/filtra en el DOM:
   no cambia la lógica de los editores. */
(function () {
  "use strict";
  var PANELES = [
    { panel: "panel-recientes", grid: "lista-proyectos-grid", ed: "chart", ico: "fa-music", img: "Interfaz/Iconos/ProjectsChartEditor.png", nuevo: "Nuevo Chart", nom: "charts" },
    { panel: "panel-stage", grid: "lista-stages-grid", ed: "stage", ico: "fa-cubes", img: "Icons/Stage Editor/IconArchivar.png", nuevo: "Nuevo Stage", nom: "stages" },
    { panel: "panel-anim", grid: "lista-anim-grid", ed: "anim", ico: "fa-person-running", img: "Icons/Animation Editor/IconArchivar.png", nuevo: "Nueva Animación", nom: "animaciones" },
    { panel: "panel-cam", grid: "lista-cam-grid", ed: "cam", ico: "fa-video", img: "Icons/Camera Editor/IconArchivar.png", nuevo: "Nueva Cámara", nom: "cámaras" }
  ];
  var RM = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
  var NOTA = ["#C24B99", "#00FFFF", "#12FA05", "#F9393F"];
  var borrando = null;

  function txt(el) { return el ? (el.textContent || "").trim() : ""; }
  function esProyecto(c) { return c.classList.contains("folder-card") && !c.classList.contains("new-project"); }
  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function iniciales(s) { var p = s.replace(/[^\p{L}\p{N} ]/gu, " ").trim().split(/\s+/).filter(Boolean); return ((p[0] || "?")[0] + (p[1] ? p[1][0] : (p[0] || "").slice(1, 2))).toUpperCase(); }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }

  function infoChart(card) {
    try {
      var h = card.querySelector("h3[onclick]") || card.querySelector(".folder-icon[onclick]");
      var m = h && /cargarProyectoDesdeArchivo\('([^']+)'\)/.exec(h.getAttribute("onclick") || "");
      if (!m) return null;
      var lista = typeof leerProyectosArchivadosLS === "function" ? leerProyectosArchivadosLS() : JSON.parse(localStorage.getItem("fnf_mobile_charts") || "[]");
      var p = (lista || []).find(function (x) { return x && x.id === m[1]; });
      if (!p) return null;
      var notas = 0, difs = 0, n = p.notes;
      if (Array.isArray(n)) { notas = n.length; difs = 1; }
      else if (n && typeof n === "object") Object.keys(n).forEach(function (k) { if (Array.isArray(n[k])) { notas += n[k].length; if (n[k].length) difs++; } });
      if (!difs && p.difficulties && typeof p.difficulties === "object") difs = Object.keys(p.difficulties).length;
      var ts = /(\d{12,14})/.exec(String(p.id || ""));
      return { notas: notas, difs: difs, fecha: ts ? new Date(+ts[1]) : null };
    } catch (e) { return null; }
  }

  function chip(icono, texto) {
    var s = el("span", "pg-chip", '<i class="fa-solid ' + icono + '"></i>');
    s.appendChild(document.createTextNode(" " + texto));
    return s;
  }

  var NOTA_IMG = ["noteassets/purple0000.png", "noteassets/blue0000.png", "noteassets/green0000.png", "noteassets/red0000.png"];
  var TAG_IMG = "Interfaz/Iconos/Proyecto/Tag.png";
  function rng(seed) { var x = seed || 1; return function () { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; }; }
  function norm(s) { return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim(); }

  // Mini-chart: Tag.png con flechas FNF reales en un patrón estable por proyecto (semilla = id/nombre)
  function tagChart(semilla) {
    var t = el("div", "pg-tag"), r = rng(hash(semilla) || 7), h = '<img class="pg-tag-bg" src="' + TAG_IMG + '" alt="" draggable="false">';
    var modo = Math.floor(r() * 4);
    for (var row = 0; row < 6; row++) {
      var usados = 0;
      for (var c = 0; c < 4; c++) {
        var p = modo === 0 ? r() < 0.42 : modo === 1 ? (c === Math.floor(r() * 4)) : modo === 2 ? ((row + c) % 2 === 0 && r() < 0.7) : r() < 0.3 + row * 0.05;
        if (!p || usados > 1) continue; usados++;
        var cx = (561 + 287 * c + 14.5 * row) / 20.48, cy = (350 + 281 * row - 6 * c) / 20.48;
        h += '<img class="pg-tag-n" src="' + NOTA_IMG[c] + '" alt="" draggable="false" style="left:' + cx.toFixed(2) + '%;top:' + cy.toFixed(2) + '%;--r:' + row + '">';
      }
    }
    t.innerHTML = h; return t;
  }

  // Icono del editor igual al visible en el menú principal (PNG para Chart, SVG del menú para Stage/Anim/Cam)
  function iconoReal(cfg, cls) {
    var w = el("span", cls);
    if (cfg.img) {
      var i = document.createElement("img"), fa = el("i", "fa-solid " + cfg.ico);
      i.alt = ""; i.draggable = false; i.decoding = "async"; i.src = encodeURI(cfg.img);
      i.onerror = function () { i.remove(); w.classList.remove("pg-ico-img"); w.appendChild(fa); };
      w.classList.add("pg-ico-img"); w.appendChild(i); return w;
    }
    if (cfg.svg) {
      w.classList.add("pg-ico-svg");
      w.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + cfg.svg + '"/></svg>';
      return w;
    }
    w.appendChild(el("i", "fa-solid " + cfg.ico));
    return w;
  }

  function portada(nombre, cfg, semilla) {
    var h = hash(nombre || "x"), c = el("div", "pg-cover pg-cover-" + cfg.ed);
    c.setAttribute("aria-hidden", "true");
    c.style.setProperty("--pg-h", String(h % 360));
    c.innerHTML = '<span class="pg-ini"></span>';
    c.querySelector(".pg-ini").textContent = iniciales(nombre || "?");
    c.appendChild(iconoReal(cfg, "pg-cover-ico"));
    if (cfg.ed === "chart") c.appendChild(tagChart(semilla || nombre));
    return c;
  }

  function decorarCard(card, i, cfg) {
    var ed = cfg.ed;
    if (!card.classList.contains("pg-card")) {
      card.classList.add("pg-card");
      card.insertBefore(el("span", "pg-shine"), card.firstChild).setAttribute("aria-hidden", "true");
      if (card.classList.contains("new-project")) {
        card.appendChild(el("span", "pg-plus", '<i class="fa-solid fa-plus"></i>')).setAttribute("aria-hidden", "true");
        card.appendChild(el("span", "pg-new-sub", "Crear, importar o abrir"));
      } else {
        var nombre = txt(card.querySelector("h3"));
        card.dataset.pgName = nombre.toLowerCase();
        var semilla = nombre; var hk = card.querySelector("h3[onclick]"); if (hk) { var mm = /\(\x27([^\x27]+)\x27\)/.exec(hk.getAttribute("onclick") || ""); if (mm) semilla = mm[1]; }
        card.insertBefore(portada(nombre, cfg, semilla), card.children[1] || null);
        var meta = el("div", "pg-meta");
        if (ed === "chart") {
          var inf = infoChart(card), bpm = card.querySelector(":scope > p");
          if (!card.hasAttribute("tabindex")) { card.tabIndex = 0; card.setAttribute("role", "button"); }
          if (bpm) {
            meta.appendChild(chip("fa-heart-pulse", txt(bpm))); bpm.classList.add("pg-oculto");
            var b = parseFloat(txt(bpm).replace(/[^\d.]/g, ""));
            if (b > 20 && b < 1000) { card.dataset.pgBpm = b; card.style.setProperty("--pg-beat", (60 / b).toFixed(3) + "s"); }
          }
          if (inf) {
            if (inf.difs) meta.appendChild(chip("fa-layer-group", inf.difs + " dif."));
            if (inf.notas) meta.appendChild(chip("fa-music", inf.notas + " notas"));
            if (inf.fecha && !isNaN(inf.fecha)) { meta.appendChild(chip("fa-calendar", inf.fecha.toLocaleDateString())); card.dataset.pgDate = +inf.fecha; }
          }
        }
        var sm = card.querySelector(":scope > small"); if (sm) meta.appendChild(sm);
        if (meta.childNodes.length) card.appendChild(meta);
        card.dataset.pgSearch = norm(nombre + " " + txt(meta));
        var acc = el("div", "pg-actions");
        acc.appendChild(el("span", "pg-open", '<i class="fa-solid fa-play"></i> Abrir'));
        card.appendChild(acc);
      }
    }
    if (!card.dataset.pgIdx) card.dataset.pgIdx = String(i);
    card.style.setProperty("--i", Math.min(i, 14));
  }

  function aplicarVista(panel, grid, cfg) {
    var st = panel._pg, q = norm(st.q), visibles = 0;
    var cards = Array.prototype.filter.call(grid.children, function (c) { return c.classList && c.classList.contains("pg-card") && esProyecto(c); });
    var orden = cards.slice().sort(function (a, b) {
      var ia = +a.dataset.pgIdx, ib = +b.dataset.pgIdx;
      var da = a.dataset.pgDate ? +a.dataset.pgDate : (cfg.ed === "chart" ? ia : -ia), db = b.dataset.pgDate ? +b.dataset.pgDate : (cfg.ed === "chart" ? ib : -ib);
      switch (st.sort) {
        case "old": return da - db;
        case "az": return a.dataset.pgName.localeCompare(b.dataset.pgName);
        case "za": return b.dataset.pgName.localeCompare(a.dataset.pgName);
        case "bpm-": return (+b.dataset.pgBpm || 0) - (+a.dataset.pgBpm || 0);
        case "bpm+": return (+a.dataset.pgBpm || 0) - (+b.dataset.pgBpm || 0);
        default: return db - da;
      }
    });
    orden.forEach(function (c, k) {
      c.style.order = String(k + 1);
      var ok = !q || q.split(" ").every(function (w) { return (c.dataset.pgSearch || c.dataset.pgName || "").indexOf(w) >= 0; });
      c.classList.toggle("pg-hide", !ok); if (ok) visibles++;
    });
    panel.classList.toggle("pg-sin-res", !!q && cards.length > 0 && visibles === 0);
    panel.classList.toggle("pg-filtrando", !!q);
    var cnt = panel.querySelector(".pg-count");
    if (cnt) { var b = cnt.querySelector("b"), v = q ? visibles + "/" + cards.length : String(cards.length); if (b.textContent !== v) b.textContent = v; }
    return cards.length;
  }

  function actualizar(cfg) {
    var panel = document.getElementById(cfg.panel), grid = document.getElementById(cfg.grid);
    if (!panel || !grid || !panel._pg) return;
    var cards = Array.prototype.filter.call(grid.children, function (c) { return c.classList && c.classList.contains("folder-card"); });
    cards.forEach(function (c) { if (!c.classList.contains("pg-card")) delete c.dataset.pgIdx; });
    var k = 0; cards.forEach(function (c) { decorarCard(c, esProyecto(c) ? k++ : 0, cfg); });
    var n = aplicarVista(panel, grid, cfg);
    if (cfg.ed !== "chart") portadasReales(panel, grid, cfg);
    panel.classList.toggle("pg-vacio", n === 0);
    var cnt = panel.querySelector(".pg-count");
    if (cnt && cnt.dataset.n !== String(n)) {
      cnt.dataset.n = String(n);
      cnt.classList.remove("pg-pop"); void cnt.offsetWidth; cnt.classList.add("pg-pop");
    }
    if (borrando && borrando.grid === grid) {
      var sigue = cards.some(function (c) { return esProyecto(c) && txt(c.querySelector("h3")) === borrando.titulo; });
      var b = borrando; borrando = null;
      if (!sigue && !RM.matches) explotar(b);
    }
  }

  function explotar(b) {
    var g = b.clon, r = b.rect;
    g.classList.remove("pg-danger"); g.classList.add("pg-ghost");
    g.style.cssText = "position:fixed;left:" + r.left + "px;top:" + r.top + "px;width:" + r.width + "px;height:" + r.height + "px;margin:0;z-index:99999;pointer-events:none;";
    (b.panel || document.body).appendChild(g);
    var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    for (var k = 0; k < 14; k++) {
      var p = el("span", "pg-chispa"), a = (k / 14) * Math.PI * 2, d = 60 + Math.random() * 70;
      p.style.cssText = "left:" + cx + "px;top:" + cy + "px;--dx:" + Math.cos(a) * d + "px;--dy:" + Math.sin(a) * d + "px;";
      document.body.appendChild(p); setTimeout(p.remove.bind(p), 700);
    }
    setTimeout(function () { g.remove(); }, 650);
  }

  function nuevo(grid) { var c = grid.querySelector(".new-project"); if (c) c.click(); }

  function prepararPanel(cfg) {
    var panel = document.getElementById(cfg.panel), grid = document.getElementById(cfg.grid);
    if (!panel || !grid || panel.classList.contains("pg-panel")) return;
    panel._pg = { q: "", sort: "new" };
    panel.classList.add("pg-panel", "pg-ed-" + cfg.ed);
    var fx = el("div", "pg-fx"); fx.setAttribute("aria-hidden", "true");
    var h = '<div class="pg-stripes"></div>';
    for (var k = 0; k < 10; k++) h += '<i style="--k:' + k + '"></i>';
    fx.innerHTML = h; panel.insertBefore(fx, panel.firstChild);

    var head = panel.querySelector(".panel-header");
    if (head) {
      head.classList.add("pg-hero");
      head.insertBefore(iconoReal(cfg, "pg-badge"), head.firstChild).setAttribute("aria-hidden", "true");
      var deco = el("div", "pg-deco",
        '<div class="pg-vinyl"><div class="pg-disco"><img class="pg-disco-tint" src="Interfaz/Iconos/Proyecto/Disco.png" alt="" draggable="false"><img class="pg-disco-top" src="Interfaz/Iconos/Proyecto/Disco.png" alt="" draggable="false"></div></div>' +
        '<div class="pg-eq"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>' +
        '<div class="pg-arrows">' + NOTA_IMG.map(function (src, k) { return '<img src="' + src + '" alt="" draggable="false" style="--k:' + k + '">'; }).join("") + '</div>');
      deco.setAttribute("aria-hidden", "true"); head.appendChild(deco);
      var tit = head.querySelector(".panel-title"); if (tit) tit.classList.add("pg-title");
    }

    var bar = el("div", "pg-toolbar");
    bar.innerHTML =
      '<span class="pg-count" data-n=""><i class="fa-solid fa-folder-open"></i> <b>0</b> <small>' + cfg.nom + '</small></span>' +
      '<label class="pg-search"><i class="fa-solid fa-magnifying-glass"></i><input type="search" placeholder="Buscar ' + cfg.nom + '…" aria-label="Buscar" autocomplete="off" enterkeyhint="search"></label>' +
      '<label class="pg-sort"><i class="fa-solid fa-arrow-down-wide-short"></i><select aria-label="Ordenar">' +
      '<option value="new">Recientes</option><option value="old">Antiguos</option><option value="az">Nombre A-Z</option><option value="za">Nombre Z-A</option>' +
      (cfg.ed === "chart" ? '<option value="bpm-">BPM mayor</option><option value="bpm+">BPM menor</option>' : "") +
      '</select></label>' +
      '<button type="button" class="pg-new-btn"><i class="fa-solid fa-plus"></i> <span>' + cfg.nuevo + '</span></button>';
    grid.parentNode.insertBefore(bar, grid);
    var inp = bar.querySelector("input"), sel = bar.querySelector("select");
    inp.addEventListener("input", function () { panel._pg.q = inp.value; aplicarVista(panel, grid, cfg); });
    inp.addEventListener("keydown", function (e) { if (e.key === "Escape" && inp.value) { e.stopPropagation(); inp.value = ""; panel._pg.q = ""; aplicarVista(panel, grid, cfg); } });
    sel.addEventListener("change", function () {
      panel._pg.sort = sel.value; aplicarVista(panel, grid, cfg);
      panel.classList.remove("pg-resort"); void panel.offsetWidth; panel.classList.add("pg-resort");
      setTimeout(function () { panel.classList.remove("pg-resort"); }, 700);
    });
    bar.querySelector(".pg-new-btn").addEventListener("click", function () { nuevo(grid); });
    var fab = el("button", "pg-fab", '<i class="fa-solid fa-plus"></i>');
    fab.type = "button"; fab.setAttribute("aria-label", cfg.nuevo); fab.title = cfg.nuevo;
    fab.addEventListener("click", function () { nuevo(grid); });
    panel.appendChild(fab);

    var nr = el("p", "pg-noresults", '<i class="fa-solid fa-ghost"></i> <span>Nada coincide con tu búsqueda.</span>');
    grid.parentNode.insertBefore(nr, grid.nextSibling);
    if (cfg.ed === "chart") {
      var e = el("p", "pg-empty-msg", '<i class="fa-solid fa-compact-disc"></i> <span>Aún no hay charts archivados. Pulsa <strong>Nuevo Chart</strong> y empieza a chartear.</span>');
      grid.parentNode.insertBefore(e, nr.nextSibling);
    }

    new MutationObserver(function () { actualizar(cfg); }).observe(grid, { childList: true });
    var antes = panel.classList.contains("active");
    new MutationObserver(function () {
      var ahora = panel.classList.contains("active");
      if (ahora && !antes) entrar(panel);
      antes = ahora;
    }).observe(panel, { attributes: true, attributeFilter: ["class"] });

    var pmRaf = 0, pmCard = null, pmX = 0, pmY = 0;
    grid.addEventListener("pointermove", function (ev) {
      if (ev.pointerType !== "mouse" || RM.matches) return;
      var c = ev.target.closest && ev.target.closest(".pg-card"); if (!c || c.parentNode !== grid) return;
      pmCard = c; pmX = ev.clientX; pmY = ev.clientY;
      if (pmRaf) return;
      pmRaf = requestAnimationFrame(function () {
        pmRaf = 0; if (!pmCard || !pmCard.isConnected) return;
        var r = pmCard.getBoundingClientRect(); if (!r.width || !r.height) return;
        pmCard.style.setProperty("--rx", (((pmY - r.top) / r.height) - 0.5) * -12 + "deg");
        pmCard.style.setProperty("--ry", (((pmX - r.left) / r.width) - 0.5) * 14 + "deg");
      });
    });
    grid.addEventListener("pointerout", function (ev) {
      var c = ev.target.closest && ev.target.closest(".pg-card");
      if (c && !c.contains(ev.relatedTarget)) { c.style.removeProperty("--rx"); c.style.removeProperty("--ry"); }
    });
    grid.addEventListener("click", function (ev) {
      var del = ev.target.closest && ev.target.closest(".delete-project-btn, .ce-del");
      if (!del) return;
      var c = del.closest(".folder-card"); if (!c) return;
      c.classList.add("pg-danger");
      borrando = { panel: panel, grid: grid, titulo: txt(c.querySelector("h3")), rect: c.getBoundingClientRect(), clon: c.cloneNode(true) };
      setTimeout(function () { c.classList.remove("pg-danger"); }, 1200);
    }, true);
    if (cfg.ed === "chart") {
      // En Chart solo el título/icono abrían: ahora abre toda la tarjeta (portada, Abrir, Enter)
      grid.addEventListener("click", function (ev) {
        var c = ev.target.closest && ev.target.closest(".pg-card"); if (!c || !esProyecto(c)) return;
        if (ev.target.closest(".delete-project-btn, [onclick]")) return;
        var t = c.querySelector("h3[onclick]"); if (t) t.click();
      });
    }
    actualizar(cfg);
    if (panel.classList.contains("active")) entrar(panel);
  }

  // ---------- Portadas reales (solo lectura del almacenamiento de cada editor) ----------
  var CACHE = {}, BFP = null;
  function leerRegistros(ed) {
    try {
      if (ed === "stage" && typeof stgListarArchivados === "function") return stgListarArchivados();
      if (ed === "anim" && typeof aeListar === "function") return aeListar();
      if (ed === "cam" && typeof ceDBop === "function") return ceDBop("readonly", function (st) { return st.getAll(); });
    } catch (e) {}
    return Promise.resolve([]);
  }
  function cargarImg(src) {
    return new Promise(function (ok, bad) {
      var u = src instanceof Blob ? URL.createObjectURL(src) : src, i = new Image();
      i.onload = function () { ok(i); }; i.onerror = function () { bad(new Error("img")); }; i.src = u;
    });
  }
  function lienzo(w, h) { var c = document.createElement("canvas"); c.width = w; c.height = h; c.className = "pg-real"; return c; }
  function primerFrame(files, ap, img) {
    var xml = files[ap + ".xml"], txtp = files[ap + ".txt"];
    if (typeof xml === "string") {
      var m = /<SubTexture\b[^>]*>/i.exec(xml);
      if (m) { var g = function (k) { var r = new RegExp("\\b" + k + "=\"(-?[\\d.]+)\"").exec(m[0]); return r ? +r[1] : 0; };
        if (g("width") > 0) return { x: g("x"), y: g("y"), w: g("width"), h: g("height") }; }
    }
    if (typeof txtp === "string") {
      var p = /=\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)/.exec(txtp);
      if (p) return { x: +p[1], y: +p[2], w: +p[3], h: +p[4] };
    }
    return { x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight };
  }
  async function pintarStage(r) {
    var d = r.data || {}, files = r.files || {}, items = [];
    var props = (d.props || []).slice().sort(function (a, b) { return (a.zIndex || 0) - (b.zIndex || 0); });
    for (var i = 0; i < props.length && i < 60; i++) {
      var p = props[i], ap = String(p.assetPath || ""), pos = p.position || [0, 0];
      var sc = Array.isArray(p.scale) ? p.scale : [+p.scale || 1, +p.scale || 1], al = p.alpha == null ? 1 : +p.alpha;
      if (/^#/.test(ap)) { items.push({ color: ap, x: +pos[0] || 0, y: +pos[1] || 0, w: +sc[0] || 1, h: +sc[1] || 1, a: al }); continue; }
      var src = files[ap + ".png"]; if (!src) continue;
      try { var im = await cargarImg(src), f = primerFrame(files, ap, im);
        items.push({ img: im, f: f, x: +pos[0] || 0, y: +pos[1] || 0, w: f.w * (+sc[0] || 1), h: f.h * (+sc[1] || 1), a: al, flip: !!p.flipX });
      } catch (e) {}
    }
    if (!items.length) { // respaldo: la primera imagen del stage
      var k = Object.keys(files).find(function (n) { return /\.png$/i.test(n); });
      if (!k) return null;
      var im0 = await cargarImg(files[k]); items.push({ img: im0, f: { x: 0, y: 0, w: im0.naturalWidth, h: im0.naturalHeight }, x: 0, y: 0, w: im0.naturalWidth, h: im0.naturalHeight, a: 1 });
    }
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    items.forEach(function (it) { minX = Math.min(minX, it.x); minY = Math.min(minY, it.y); maxX = Math.max(maxX, it.x + it.w); maxY = Math.max(maxY, it.y + it.h); });
    var ch = d.characters || {}, pjs = ["dad", "gf", "bf"].filter(function (k) { return ch[k] && ch[k].position; });
    var vx, vy, vw, vh;
    if (pjs.length) {
      var cx = 0, cy = 0; pjs.forEach(function (k) { cx += +ch[k].position[0]; cy += +ch[k].position[1]; }); cx /= pjs.length; cy = cy / pjs.length - 330;
      vw = 1900 / Math.max(0.4, Math.min(2, +d.cameraZoom || 1)); vh = vw * 9 / 16; vx = cx - vw / 2; vy = cy - vh / 2;
    } else { vw = Math.max(1, maxX - minX); vh = Math.max(1, maxY - minY); var a = 16 / 9; if (vw / vh > a) vh = vw / a; else vw = vh * a; vx = (minX + maxX - vw) / 2; vy = (minY + maxY - vh) / 2; }
    var cv = lienzo(320, 180), ctx = cv.getContext("2d"), e = 320 / vw;
    ctx.fillStyle = "#0b0f1c"; ctx.fillRect(0, 0, 320, 180);
    items.forEach(function (it) {
      ctx.globalAlpha = Math.max(0, Math.min(1, it.a));
      var x = (it.x - vx) * e, y = (it.y - vy) * e, w = it.w * e, h = it.h * e;
      if (it.color) { ctx.fillStyle = it.color; ctx.fillRect(x, y, w, h); return; }
      if (it.flip) { ctx.save(); ctx.translate(x + w, y); ctx.scale(-1, 1); ctx.drawImage(it.img, it.f.x, it.f.y, it.f.w, it.f.h, 0, 0, w, h); ctx.restore(); }
      else ctx.drawImage(it.img, it.f.x, it.f.y, it.f.w, it.f.h, x, y, w, h);
    });
    ctx.globalAlpha = 1;
    var col = { dad: "#F9393F", gf: "#C24B99", bf: "#31B0D1" };
    pjs.forEach(function (k) { var x = (ch[k].position[0] - vx) * e, y = (ch[k].position[1] - vy) * e;
      ctx.fillStyle = col[k]; ctx.globalAlpha = .85; ctx.beginPath(); ctx.ellipse(x, y - 22, 9, 22, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x, y - 52, 8, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; });
    return cv;
  }
  async function pintarAnim(r) {
    var pj = null;
    try {
      if (r.crudo && typeof aeConstruirDesdeCrudo === "function") pj = await aeConstruirDesdeCrudo(r.crudo);
      else if (typeof stgCargarPersonaje === "function") pj = await (BFP || (BFP = stgCargarPersonaje(r.personaje || "bf")));
    } catch (e) { pj = null; }
    var cv = lienzo(320, 180), ctx = cv.getContext("2d");
    if (pj && pj.anims && typeof aeDibujarFrame === "function") {
      var a = pj.anims.idle || pj.anims.danceLeft || pj.anims[r.anim] || Object.values(pj.anims)[0];
      if (a && a.frames && a.frames.length) {
        var b = (!pj.sparrow && pj.modelo && typeof atlasBounds === "function" && atlasBounds(pj.modelo, a.timeline, a.frames[0])) || pj.bounds || { minX: 0, minY: 0, maxX: 100, maxY: 100 };
        var bw = Math.max(1, b.maxX - b.minX), bh = Math.max(1, b.maxY - b.minY), e = Math.min(300 / bw, 168 / bh);
        var ox = (320 - bw * e) / 2 - b.minX * e, oy = (180 - bh * e) / 2 - b.minY * e;
        var m = r.flip ? [-e, 0, 0, e, 320 - ox, oy] : [e, 0, 0, e, ox, oy];
        aeDibujarFrame(ctx, pj, a, 0, m); ctx.setTransform(1, 0, 0, 1, 0, 0);
        return cv;
      }
    }
    if (r.imagen) { var im = await cargarImg(r.imagen), s2 = Math.min(300 / im.naturalWidth, 168 / im.naturalHeight); ctx.drawImage(im, (320 - im.naturalWidth * s2) / 2, (180 - im.naturalHeight * s2) / 2, im.naturalWidth * s2, im.naturalHeight * s2); return cv; }
    return null;
  }
  function camMini(p) {
    var evs = (p.eventos || []).filter(function (e) { return e && /^(FocusCamera|ZoomCamera)$/.test(e.e); }).sort(function (a, b) { return (a.t || 0) - (b.t || 0); });
    var z = 1, pasos = [], maxT = 1;
    evs.forEach(function (e) { var v = e.v || {}; maxT = Math.max(maxT, +e.t || 0);
      if (e.e === "ZoomCamera") z = +v.zoom || +e.v || z; else pasos.push({ c: +(v.char != null ? v.char : e.v) || 0, z: z, t: +e.t || 0 }); });
    if (!pasos.length) pasos = [{ c: 1, z: 1, t: 0 }, { c: 0, z: 1, t: 1 }];
    var w = el("div", "pg-cam");
    var ticks = pasos.slice(0, 40).map(function (s) { return '<i style="left:' + (s.t / maxT * 100).toFixed(1) + '%;--c:' + (s.c === 1 ? "#F9393F" : s.c === 2 ? "#C24B99" : "#31B0D1") + '"></i>'; }).join("");
    w.innerHTML = '<div class="pg-cam-grid"></div><span class="pg-cam-pj" data-k="1"></span><span class="pg-cam-pj" data-k="2"></span><span class="pg-cam-pj" data-k="0"></span>' +
      '<div class="pg-cam-frame"><i class="pg-cam-cross"></i><b class="pg-cam-zoom">x1.00</b></div><div class="pg-cam-tl">' + ticks + '<span class="pg-cam-head"></span></div><span class="pg-cam-rec">● REC</span>';
    w._pasos = pasos; w._maxT = maxT; w._i = 0;
    return w;
  }
  var CAM_X = { 1: 24, 2: 50, 0: 76 };
  function camPaso(w) {
    if (!w.isConnected || !w.offsetWidth) return;
    var s = w._pasos[w._i % w._pasos.length]; w._i++;
    var W = w.offsetWidth, H = w.offsetHeight, x = ((CAM_X[s.c] != null ? CAM_X[s.c] : 50) - 50) / 100 * W, zz = Math.max(0.35, Math.min(3, s.z || 1));
    w.querySelector(".pg-cam-frame").style.transform = "translate(" + x.toFixed(1) + "px, " + (-0.04 * H).toFixed(1) + "px) scale(" + (1 / zz).toFixed(3) + ")";
    w.querySelector(".pg-cam-zoom").textContent = "x" + zz.toFixed(2);
    w.querySelector(".pg-cam-head").style.transform = "translateX(" + (s.t / w._maxT * (W - 16)).toFixed(1) + "px)";
    w.querySelectorAll(".pg-cam-pj").forEach(function (p) { p.classList.toggle("on", +p.dataset.k === s.c); });
  }
  setInterval(function () {
    if (RM.matches || document.hidden) return;
    var b = document.body.classList, mm = document.getElementById("main-menu");
    if (!mm || mm.classList.contains("hidden") || !mm.classList.contains("gcd-screen-section")) return;
    if (b.contains("ce-abierto") || b.contains("anim-editor-abierto") || b.contains("stage-editor-abierto")) return;
    document.querySelectorAll("#main-menu .content-panel.active .pg-cam").forEach(camPaso);
  }, 1300);

  async function portadasReales(panel, grid, cfg) {
    var tok = (panel._pgTok = (panel._pgTok || 0) + 1), lista = [];
    try { lista = (await leerRegistros(cfg.ed)) || []; } catch (e) { return; }
    if (tok !== panel._pgTok) return;
    lista.sort(function (a, b) { return (b.fecha || 0) - (a.fecha || 0); });
    var cards = Array.prototype.filter.call(grid.children, function (c) { return c.classList && c.classList.contains("pg-card") && esProyecto(c); });
    for (var i = 0; i < cards.length; i++) {
      var card = cards[i], r = lista[+card.dataset.pgIdx], cov = card.querySelector(".pg-cover");
      if (!r || !cov || cov.dataset.pgReal || txt(card.querySelector("h3")) !== String(r.nombre || "").trim()) continue;
      cov.dataset.pgReal = "1";
      if (cfg.ed === "stage") card.dataset.pgSearch = norm(card.dataset.pgSearch + " " + ((r.data && r.data.name) || "") + " " + ((r.data && r.data.directory) || ""));
      if (cfg.ed === "anim") card.dataset.pgSearch = norm(card.dataset.pgSearch + " " + (r.personaje || "") + " " + (r.anim || "") + " " + (r.animaciones || []).join(" "));
      if (cfg.ed === "cam") { var w = camMini(r); cov.appendChild(w); cov.classList.add("pg-has-real"); setTimeout(camPaso.bind(null, w), 60); continue; }
      var key = cfg.ed + ":" + r.id + ":" + r.fecha;
      try {
        var cv = CACHE[key] || (CACHE[key] = await (cfg.ed === "stage" ? pintarStage(r) : pintarAnim(r)));
        if (cv && card.isConnected) { var c2 = cv; if (cv.parentNode) { c2 = lienzo(cv.width, cv.height); c2.getContext("2d").drawImage(cv, 0, 0); } cov.appendChild(c2); cov.classList.add("pg-has-real"); }
      } catch (e) { console.warn("Portada", e); }
    }
    aplicarVista(panel, grid, cfg);
  }

  function entrar(panel) {
    panel.classList.remove("pg-enter"); void panel.offsetWidth; panel.classList.add("pg-enter");
    clearTimeout(panel._pgT);
    panel._pgT = setTimeout(function () { panel.classList.remove("pg-enter"); }, 1900);
  }

  function init() { PANELES.forEach(prepararPanel); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
  window.addEventListener("load", init);
})();
