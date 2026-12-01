/* Chart Editor GCD — puente Android (solo actúa dentro de la app APK). */
(function () {
  if (window.__gcdBridgeLoaded) return;
  window.__gcdBridgeLoaded = true;
  var A = window.GCDAndroid;
  if (!A) return; // navegador normal: no hace nada

  // ---- Descargas blob:/data: -> carpeta Descargas del teléfono ----
  var CHUNK = 3 * 1024 * 1024; // múltiplo de 3 para base64 sin relleno intermedio
  function leerTrozo(blob) {
    return new Promise(function (ok, fail) {
      var fr = new FileReader();
      fr.onload = function () { var s = String(fr.result); ok(s.substring(s.indexOf(',') + 1)); };
      fr.onerror = function () { fail(fr.error); };
      fr.readAsDataURL(blob);
    });
  }
  async function guardar(href, nombre) {
    try {
      var blob = await (await fetch(href)).blob();
      nombre = nombre || ('archivo-' + Date.now());
      var id = A.beginDownload(nombre, blob.type || '');
      for (var i = 0; i < blob.size; i += CHUNK) {
        A.appendChunk(id, await leerTrozo(blob.slice(i, i + CHUNK)));
      }
      A.finishDownload(id);
    } catch (e) {
      try { A.toast('No se pudo guardar el archivo: ' + (e && e.message ? e.message : e)); } catch (x) {}
    }
  }
  function esDescargaLocal(a) {
    if (!a || !a.hasAttribute || !a.hasAttribute('download')) return false;
    var h = a.getAttribute('href') || '';
    return /^(blob:|data:)/i.test(h);
  }
  var clickOriginal = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (esDescargaLocal(this)) { guardar(this.href, this.getAttribute('download')); return; }
    return clickOriginal.apply(this, arguments);
  };
  document.addEventListener('click', function (ev) {
    var a = ev.target && ev.target.closest ? ev.target.closest('a') : null;
    if (esDescargaLocal(a)) { ev.preventDefault(); ev.stopPropagation(); guardar(a.href, a.getAttribute('download')); }
  }, true);

  // ---- V0.8.3 t32: elegir CARPETAS (<input webkitdirectory>) igual que en la página web ----
  // El WebView de Android solo abre archivos sueltos. Aquí cualquier input de carpeta abre el
  // selector de carpetas del sistema; Android lista la carpeta (con subcarpetas) y la página
  // recibe un FileList normal (con webkitRelativePath), así que el editor funciona igual que en la web.
  if (A.pickFolder) {
    var seq = 0, pendientes = {};
    var esCarpeta = function (inp) {
      return !!(inp && inp.tagName === 'INPUT' && String(inp.type).toLowerCase() === 'file' &&
        (inp.webkitdirectory || inp.hasAttribute('webkitdirectory') || inp.hasAttribute('directory')));
    };
    var abrirCarpeta = function (inp) { var id = ++seq; pendientes[id] = inp; try { A.pickFolder(id); } catch (e) { delete pendientes[id]; } };
    var clickInput = HTMLInputElement.prototype.click;
    HTMLInputElement.prototype.click = function () {
      if (esCarpeta(this)) { abrirCarpeta(this); return; }
      return clickInput.apply(this, arguments);
    };
    document.addEventListener('click', function (ev) {
      var t = ev.target;
      if (esCarpeta(t) && ev.isTrusted) { ev.preventDefault(); ev.stopImmediatePropagation(); abrirCarpeta(t); }
    }, true);
    var aviso = null;
    var progreso = function (txt) {
      if (!document.body) return;
      if (!aviso) {
        aviso = document.createElement('div');
        aviso.id = 'gcd-carpeta-apk';
        aviso.setAttribute('role', 'status');
        aviso.style.cssText = 'position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:2147483600;background:rgba(12,10,20,.94);color:#fff;border:2px solid #8E27F5;padding:12px 18px;font:600 14px/1.35 system-ui,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.6);max-width:90vw;text-align:center;pointer-events:none';
        document.body.appendChild(aviso);
      }
      aviso.textContent = txt;
    };
    var cerrarAviso = function () { if (aviso) { aviso.remove(); aviso = null; } };
    var tr = function (s) { return typeof window.gcdT === 'function' ? window.gcdT(s) : s; };
    window.__gcdCarpetaLista = function (id, token, raiz, json) {
      var inp = pendientes[id]; delete pendientes[id];
      if (!inp || !token) return;
      var lista = [];
      try { lista = JSON.parse(json) || []; } catch (e) { lista = []; }
      if (!lista.length) { try { A.releaseFolder(token); } catch (e) {} try { A.toast(tr('La carpeta está vacía.')); } catch (e) {} return; }
      var archivos = new Array(lista.length), hechos = 0, errores = 0, sig = 0;
      progreso(tr('Leyendo carpeta') + ' «' + raiz + '»… 0 / ' + lista.length);
      var leerUno = function () {
        if (sig >= lista.length) return Promise.resolve();
        var i = sig++, it = lista[i], nombre = String(it.p).split('/').pop();
        return fetch('/__gcd_saf/' + encodeURIComponent(token) + '/' + i, { cache: 'no-store' })
          .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.blob(); })
          .then(function (b) {
            var f = new File([b], nombre, { type: it.m && it.m !== 'application/octet-stream' ? it.m : (b.type || ''), lastModified: it.t || Date.now() });
            try { Object.defineProperty(f, 'webkitRelativePath', { value: raiz + '/' + it.p, configurable: true }); } catch (e) {}
            f._ruta = raiz + '/' + it.p;
            archivos[i] = f;
          })
          .catch(function () { errores++; })
          .then(function () { hechos++; if (hechos % 10 === 0 || hechos === lista.length) progreso(tr('Leyendo carpeta') + ' «' + raiz + '»… ' + hechos + ' / ' + lista.length); return leerUno(); });
      };
      var hilos = []; for (var k = 0; k < Math.min(6, lista.length); k++) hilos.push(leerUno());
      Promise.all(hilos).then(function () {
        try { A.releaseFolder(token); } catch (e) {}
        cerrarAviso();
        var fl = archivos.filter(Boolean);
        fl.item = function (n) { return fl[n] || null; };
        try { Object.defineProperty(inp, 'files', { configurable: true, get: function () { return fl; } }); } catch (e) {}
        if (errores) { try { A.toast(errores + ' ' + tr('archivos no se pudieron leer')); } catch (e) {} }
        inp.dispatchEvent(new Event('input', { bubbles: true }));
        inp.dispatchEvent(new Event('change', { bubbles: true }));
      });
    };
  }

  // ---- Bloqueo de orientación (la API web no funciona dentro de WebView) ----
  try {
    if (window.screen && screen.orientation) {
      screen.orientation.lock = function (o) { A.lockOrientation(String(o || 'any')); return Promise.resolve(); };
      screen.orientation.unlock = function () { A.lockOrientation('any'); };
    }
  } catch (e) {}
})();
