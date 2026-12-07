/* V0.8.3 — SoporteGCD: botón "Reportar errores" en inicio/menú y detector de errores sin spam. */
(function () {
  "use strict";
  var URL_SOPORTE = "https://gamercb2026.github.io/Soporte-De-Errores/index.html";
  var reportados = new Set();
  var banner = null;

  function abrirSoporte() {
    try {
      if (window.GCDAndroid && typeof window.GCDAndroid.openExternalUrl === "function") {
        window.GCDAndroid.openExternalUrl(URL_SOPORTE);
        return;
      }
    } catch (e) {}
    try {
      window.open(URL_SOPORTE, "_blank", "noopener,noreferrer");
    } catch (e2) {
      window.location.href = URL_SOPORTE;
    }
  }

  function idioma() {
    var l = (document.documentElement.lang || localStorage.getItem("fnf_idioma") || "es").toLowerCase();
    if (l.indexOf("en") === 0) return "en";
    if (l.indexOf("pt") === 0) return "pt";
    return "es";
  }

  function textos() {
    var l = idioma();
    if (l === "en") {
      return {
        btn: "Report bugs",
        msg: "An error was detected. You can report it here.",
        go: "Report",
        close: "Close"
      };
    }
    if (l === "pt") {
      return {
        btn: "Reportar erros",
        msg: "Um erro foi detectado. Você pode reportá-lo aqui.",
        go: "Reportar",
        close: "Fechar"
      };
    }
    return {
      btn: "Reportar errores",
      msg: "Se detectó un error. Puedes reportarlo aquí",
      go: "Reportar",
      close: "Cerrar"
    };
  }

  function crearBotonInicio() {
    var menu = document.getElementById("main-menu");
    if (!menu) return;
    var host = menu.querySelector(".gcd-shell") || menu;
    var btn = document.getElementById("gcd-report-btn");
    if (!btn) {
      btn = document.createElement("button");
      btn.id = "gcd-report-btn";
      btn.type = "button";
      btn.className = "gcd-report-btn";
      btn.innerHTML = '<i class="fa-solid fa-bug" aria-hidden="true"></i> <span></span>';
      btn.addEventListener("click", function (e) {
        e.preventDefault();
        e.stopPropagation();
        abrirSoporte();
      });
      host.appendChild(btn);
    }
    var sp = btn.querySelector("span");
    if (sp) sp.textContent = textos().btn;
  }

  function mostrarAviso(clave, detalle) {
    if (!clave) return;
    if (reportados.has(clave)) return;
    reportados.add(clave);
    if (reportados.size > 40) return; // límite de sesión

    var t = textos();
    if (!banner) {
      banner = document.createElement("div");
      banner.id = "gcd-err-banner";
      banner.className = "gcd-err-banner";
      banner.setAttribute("role", "alert");
      banner.innerHTML =
        '<i class="fa-solid fa-triangle-exclamation gcd-err-ico" aria-hidden="true"></i>' +
        '<div class="gcd-err-copy"><span class="gcd-err-txt"></span><small class="gcd-err-det"></small></div>' +
        '<a class="gcd-err-link" target="_blank" rel="noopener noreferrer"></a>' +
        '<button type="button" class="gcd-err-x" aria-label="Cerrar"><i class="fa-solid fa-xmark"></i></button>';
      var lnk = banner.querySelector(".gcd-err-link");
      lnk.href = URL_SOPORTE;
      lnk.addEventListener("click", function (e) {
        if (window.GCDAndroid && typeof window.GCDAndroid.openExternalUrl === "function") {
          e.preventDefault();
          abrirSoporte();
        }
      });
      banner.querySelector(".gcd-err-x").addEventListener("click", function () {
        if (banner) banner.hidden = true;
      });
      document.body.appendChild(banner);
    }
    banner.querySelector(".gcd-err-txt").textContent = t.msg;
    var detEl = banner.querySelector(".gcd-err-det");
    detEl.textContent = detalle ? String(detalle).slice(0, 90) : "";
    detEl.hidden = !detalle;
    banner.querySelector(".gcd-err-link").textContent = t.go;
    banner.querySelector(".gcd-err-x").setAttribute("aria-label", t.close);
    banner.hidden = false;
  }

  function esIgnorable(msg, src) {
    var m = String(msg || "");
    var s = String(src || "");
    if (!m && !s) return true;
    if (/AbortError|NotAllowedError|ResizeObserver loop|Script error\.?$/i.test(m)) return true;
    // pg42: fallos de red al registrar/actualizar el service worker no son errores del editor.
    if (/ServiceWorker/i.test(m) || /service worker/i.test(m)) return true;
    if (/(?:Credits|Icons|Interfaz\/Iconos)\//i.test(s) || /(?:Credits|Icons)\//i.test(m)) return true;
    return false;
  }

  window.addEventListener("error", function (ev) {
    if (!ev) return;
    if (ev.target && ev.target !== window && ev.target.tagName) {
      var tag = ev.target.tagName.toUpperCase();
      var u = ev.target.src || ev.target.href || "";
      if (tag !== "SCRIPT" && tag !== "LINK") return;
      if (esIgnorable(u, u)) return;
      mostrarAviso("res:" + tag + ":" + u, u.split("/").pop());
      return;
    }
    var msg = ev.message || (ev.error && ev.error.message) || "";
    var src = ev.filename || "";
    if (esIgnorable(msg, src)) return;
    mostrarAviso("err:" + msg + ":" + src + ":" + (ev.lineno || 0), msg);
  }, true);

  window.addEventListener("unhandledrejection", function (ev) {
    var r = ev && ev.reason;
    var msg = (r && (r.message || (typeof r === "string" ? r : ""))) || "";
    if (r && r.name && /AbortError|NotAllowedError/i.test(r.name)) return;
    if (esIgnorable(msg, "")) return;
    if (!msg && !(r instanceof Error)) return;
    mostrarAviso("rej:" + msg, msg || "Promise error");
  });

  // Captura fallos críticos en console.error solo cuando reciben un Error real o mensaje crítico
  var origErr = console.error;
  console.error = function () {
    try {
      for (var i = 0; i < arguments.length; i++) {
        var a = arguments[i];
        if (a instanceof Error && !esIgnorable(a.message, "")) {
          mostrarAviso("ce:" + a.name + ":" + a.message, a.message);
          break;
        }
      }
    } catch (x) {}
    return origErr.apply(console, arguments);
  };

  window.gcdReportarError = function (msg) {
    mostrarAviso("manual:" + String(msg || "err"), String(msg || ""));
  };
  window.gcdAbrirSoporte = abrirSoporte;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", crearBotonInicio);
  } else {
    crearBotonInicio();
  }
  window.addEventListener("gcd:lang", crearBotonInicio);
  setTimeout(crearBotonInicio, 500);
})();
