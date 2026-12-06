/* V0.8.4 BugFix pg30 — ZIP mínimo sin dependencias.
   crear(): ZIP "store" (sin comprimir: los mp3/ogg/m4a ya vienen comprimidos), CRC32 incluido.
   leer(): soporta "store" y "deflate" (DecompressionStream "deflate-raw", Chrome/WebView 80+). */
(function () {
  "use strict";
  var TABLA = (function () { var t = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u8) { var c = 0xFFFFFFFF; for (var i = 0; i < u8.length; i++) c = TABLA[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function u16(v) { return [v & 255, (v >>> 8) & 255]; }
  function u32(v) { return [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255]; }
  function dosTime(d) { return ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xFFFF; }
  function dosDate(d) { return (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xFFFF; }

  // archivos: [{ name, blob }]
  function crear(archivos, progreso) {
    var partes = [], central = [], off = 0, enc = new TextEncoder(), now = new Date();
    var i = 0;
    function uno() {
      if (i >= archivos.length) {
        var cdOff = off, cdLen = 0;
        central.forEach(function (c) { partes.push(c); cdLen += c.length; });
        partes.push(new Uint8Array([0x50, 0x4b, 5, 6, 0, 0, 0, 0].concat(u16(archivos.length), u16(archivos.length), u32(cdLen), u32(cdOff), [0, 0])));
        return Promise.resolve(new Blob(partes, { type: "application/zip" }));
      }
      var a = archivos[i++];
      return a.blob.arrayBuffer().then(function (ab) {
        var data = new Uint8Array(ab), crc = crc32(data), nb = enc.encode(a.name), sz = data.length;
        var t = dosTime(now), d = dosDate(now);
        var loc = new Uint8Array([0x50, 0x4b, 3, 4, 20, 0, 0, 8, 0, 0].concat(u16(t), u16(d), u32(crc), u32(sz), u32(sz), u16(nb.length), [0, 0]));
        var cen = new Uint8Array([0x50, 0x4b, 1, 2, 20, 0, 20, 0, 0, 8, 0, 0].concat(u16(t), u16(d), u32(crc), u32(sz), u32(sz), u16(nb.length), [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], u32(off)));
        var cenFull = new Uint8Array(cen.length + nb.length); cenFull.set(cen); cenFull.set(nb, cen.length);
        central.push(cenFull);
        partes.push(loc, nb, a.blob);
        off += loc.length + nb.length + sz;
        if (progreso) progreso(i, archivos.length);
        return uno();
      });
    }
    return uno();
  }

  function inflar(u8) {
    if (typeof DecompressionStream === "undefined") return Promise.reject(new Error("deflate no soportado"));
    var ds = new DecompressionStream("deflate-raw");
    var s = new Blob([u8]).stream().pipeThrough(ds);
    return new Response(s).arrayBuffer().then(function (ab) { return new Uint8Array(ab); });
  }
  // Devuelve [{ name, blob }] (solo archivos, sin carpetas).
  function leer(blob) {
    return blob.arrayBuffer().then(function (ab) {
      var u8 = new Uint8Array(ab), dv = new DataView(ab), dec = new TextDecoder();
      var e = -1;
      for (var p = u8.length - 22; p >= Math.max(0, u8.length - 65557); p--) { if (dv.getUint32(p, true) === 0x06054b50) { e = p; break; } }
      if (e < 0) throw new Error("No es un .zip válido");
      var n = dv.getUint16(e + 10, true), cd = dv.getUint32(e + 16, true), out = [], q = Promise.resolve();
      for (var k = 0; k < n; k++) {
        if (dv.getUint32(cd, true) !== 0x02014b50) break;
        var met = dv.getUint16(cd + 10, true), csz = dv.getUint32(cd + 20, true);
        var nl = dv.getUint16(cd + 28, true), xl = dv.getUint16(cd + 30, true), cl = dv.getUint16(cd + 32, true), lo = dv.getUint32(cd + 42, true);
        var name = dec.decode(u8.subarray(cd + 46, cd + 46 + nl));
        cd += 46 + nl + xl + cl;
        if (/\/$/.test(name)) continue;
        (function (name, met, csz, lo) {
          q = q.then(function () {
            var lnl = dv.getUint16(lo + 26, true), lxl = dv.getUint16(lo + 28, true), ini = lo + 30 + lnl + lxl;
            var raw = u8.subarray(ini, ini + csz);
            if (met === 0) { out.push({ name: name, blob: new Blob([raw.slice()]) }); return; }
            if (met === 8) return inflar(raw).then(function (d) { out.push({ name: name, blob: new Blob([d]) }); });
          });
        })(name, met, csz, lo);
      }
      return q.then(function () { return out; });
    });
  }
  window.ZipGCD = { crear: crear, leer: leer, crc32: crc32 };
})();
