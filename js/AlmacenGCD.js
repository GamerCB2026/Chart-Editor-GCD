/* V0.8.4 BugFix pg30 — Almacén de archivos grandes (playlist y wallpapers).
   Usa OPFS (Origin Private File System: archivos en el almacenamiento interno de la app
   en el APK) y, si no existe, IndexedDB con Blobs (también en disco, nunca localStorage).
   Metadatos pequeños en IndexedDB "gcd-almacen" (store "meta"). */
(function () {
  "use strict";
  var DB = "gcd-almacen", VER = 1;
  var _db = null, _opfs = null, _opfsProbado = false;
  function abrirDB() {
    if (_db) return Promise.resolve(_db);
    return new Promise(function (ok, bad) {
      if (!window.indexedDB) return bad(new Error("IndexedDB no disponible"));
      var r = indexedDB.open(DB, VER);
      r.onupgradeneeded = function () {
        var d = r.result;
        if (!d.objectStoreNames.contains("blobs")) d.createObjectStore("blobs");
        if (!d.objectStoreNames.contains("meta")) d.createObjectStore("meta");
      };
      r.onsuccess = function () { _db = r.result; _db.onversionchange = function () { try { _db.close(); } catch (e) {} _db = null; }; ok(_db); };
      r.onerror = function () { bad(r.error); };
    });
  }
  function tx(store, modo, fn) {
    return abrirDB().then(function (d) {
      return new Promise(function (ok, bad) {
        var t = d.transaction(store, modo), s = t.objectStore(store), res;
        var q = fn(s);
        if (q) q.onsuccess = function () { res = q.result; };
        t.oncomplete = function () { ok(res); };
        t.onerror = t.onabort = function () { bad(t.error || new Error("IDB")); };
      });
    });
  }
  function opfs() {
    if (_opfsProbado) return Promise.resolve(_opfs);
    _opfsProbado = true;
    try {
      if (!navigator.storage || !navigator.storage.getDirectory) return Promise.resolve(null);
      return navigator.storage.getDirectory().then(function (root) {
        return root.getDirectoryHandle("gcd", { create: true });
      }).then(function (dir) {
        // Prueba de escritura real (algunas WebView exponen getDirectory sin createWritable).
        return dir.getFileHandle("__probe", { create: true }).then(function (fh) {
          if (!fh.createWritable) throw new Error("sin createWritable");
          return fh.createWritable().then(function (w) { return w.write(new Blob(["ok"])).then(function () { return w.close(); }); });
        }).then(function () { _opfs = dir; return dir; });
      }).catch(function () { _opfs = null; return null; });
    } catch (e) { return Promise.resolve(null); }
  }
  function nombreSeguro(ns, id) { return (ns + "__" + id).replace(/[^\w.-]/g, "_"); }
  function pedirPersistencia() { try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {}); } catch (e) {} }

  var Almacen = {
    uid: function () { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); },
    put: function (ns, id, blob) {
      pedirPersistencia();
      return opfs().then(function (dir) {
        if (dir) {
          return dir.getFileHandle(nombreSeguro(ns, id), { create: true }).then(function (fh) {
            return fh.createWritable().then(function (w) { return w.write(blob).then(function () { return w.close(); }); });
          }).then(function () { return "opfs"; });
        }
        return tx("blobs", "readwrite", function (s) { return s.put(blob, ns + "/" + id); }).then(function () { return "idb"; });
      });
    },
    get: function (ns, id) {
      return opfs().then(function (dir) {
        var deIdb = function () { return tx("blobs", "readonly", function (s) { return s.get(ns + "/" + id); }).then(function (b) { return b || null; }); };
        if (!dir) return deIdb();
        return dir.getFileHandle(nombreSeguro(ns, id)).then(function (fh) { return fh.getFile(); }).catch(deIdb);
      });
    },
    del: function (ns, id) {
      return opfs().then(function (dir) {
        var p = dir ? dir.removeEntry(nombreSeguro(ns, id)).catch(function () {}) : Promise.resolve();
        return p.then(function () { return tx("blobs", "readwrite", function (s) { return s.delete(ns + "/" + id); }).catch(function () {}); });
      });
    },
    metaGet: function (k, def) { return tx("meta", "readonly", function (s) { return s.get(k); }).then(function (v) { return v == null ? def : v; }).catch(function () { return def; }); },
    metaSet: function (k, v) { return tx("meta", "readwrite", function (s) { return s.put(v, k); }); },
    modo: function () { return opfs().then(function (d) { return d ? "opfs" : "idb"; }); }
  };
  window.AlmacenGCD = Almacen;
})();
