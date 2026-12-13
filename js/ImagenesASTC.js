// =====================================================================
// V0.8.2n-3: compatibilidad ASTC (.astc / .ktx / .ktx2 con ASTC) en TODO lo
// que carga imágenes del editor: visualizador de personajes (Sparrow,
// Animate atlas, V-Slice / Psych / Codename / Kade), personajes guardados,
// skins de notas (NoteKinds / NoteStyles) e íconos de eventos importados.
// El navegador no muestra ASTC en <img>: se decodifica (js/astc.js: GPU con
// WEBGL_compressed_texture_astc si hay, si no por software en Workers, LDR,
// bloques 4x4…12x12) y se convierte a PNG en memoria. Se reconoce por el
// CONTENIDO, así que un .astc renombrado a .png también sirve.
// =====================================================================
const cacheImagenesASTC = new WeakMap();

async function esBlobASTC(blob) {
    if (!blob || typeof blob.slice !== "function" || typeof ASTC === "undefined") return false;
    try { return !!ASTC.sniff(new Uint8Array(await blob.slice(0, 16).arrayBuffer())); } catch (e) { return false; }
}

// Blob/File → el mismo blob si es una imagen normal, o un PNG decodificado si es ASTC.
async function normalizarImagenGCD(blob) {
    if (!(await esBlobASTC(blob))) return blob;
    if (cacheImagenesASTC.has(blob)) return cacheImagenesASTC.get(blob);
    const nombre = blob.name || "textura.astc";
    const tarea = (async () => {
        let r;
        try {
            r = await ASTC.decode(await blob.arrayBuffer(), nombre, { allowGpu: true });
        } catch (e) {
            throw new Error(`No se pudo leer la textura ASTC "${nombre}": ${e && e.message ? e.message : e}`);
        }
        const c = document.createElement("canvas");
        c.width = r.width; c.height = r.height;
        c.getContext("2d").putImageData(new ImageData(r.data, r.width, r.height), 0, 0);
        const png = await new Promise((ok, bad) => c.toBlob((b) => (b ? ok(b) : bad(new Error("No se pudo convertir la textura ASTC."))), "image/png"));
        c.width = c.height = 0;
        return png;
    })();
    cacheImagenesASTC.set(blob, tarea);
    tarea.catch(() => cacheImagenesASTC.delete(blob));
    return tarea;
}

(function engancharCargadoresASTC() {
    if (typeof cargarImagenPersonaje === "function") {
        const original = cargarImagenPersonaje;
        cargarImagenPersonaje = async function (archivo) { return original(await normalizarImagenGCD(archivo)); };
    }
    if (typeof nkCargarImagen === "function") {
        const original = nkCargarImagen;
        nkCargarImagen = async function (blob) { return original(await normalizarImagenGCD(blob)); };
    }
})();

// V0.8.3 t32: si en la misma carpeta están "x.png" y "x.astc" (o .ktx/.ktx2), se usa la PNG;
// si solo está la ASTC, se usa la ASTC (se decodifica a PNG al cargarla).
function gcdPreferirPNG(lista) {
    const arr = Array.from(lista || []);
    const clave = (f) => String(f.webkitRelativePath || f._ruta || f.name || "").replace(/\\/g, "/").toLowerCase().replace(/\.[^./]+$/, "");
    const conPng = new Set(arr.filter((f) => /\.png$/i.test(f.name || "")).map(clave));
    return arr.filter((f) => !(/\.(astc|ktx2?)$/i.test(f.name || "") && conPng.has(clave(f))));
}
window.gcdPreferirPNG = gcdPreferirPNG;

// =====================================================================
// V0.9.0: compatibilidad DDS (.dds) — se decodifica a PNG en memoria igual que ASTC.
// Soporta: DXT1/BC1, DXT3/BC2, DXT5/BC3, BC7 (todos los modos), sin comprimir
// RGB/RGBA/BGR/BGRA (16/24/32 bits con máscaras), y cabecera DX10 (dxgiFormat).
// =====================================================================
function ddsEsDDS(u8) { return !!u8 && u8.length >= 4 && u8[0] === 0x44 && u8[1] === 0x44 && u8[2] === 0x53 && u8[3] === 0x20; }
async function esBlobDDS(blob) {
    if (!blob || typeof blob.slice !== "function") return false;
    try { return ddsEsDDS(new Uint8Array(await blob.slice(0, 4).arrayBuffer())); } catch (e) { return false; }
}
function dds565(c) { return [Math.round(((c >> 11) & 31) * 255 / 31), Math.round(((c >> 5) & 63) * 255 / 63), Math.round((c & 31) * 255 / 31)]; }
function ddsPoner(out, w, h, bx, by, px, py, r, g, b, a) {
    const x = bx + px, y = by + py; if (x >= w || y >= h) return;
    const i = (y * w + x) * 4; out[i] = r; out[i + 1] = g; out[i + 2] = b; out[i + 3] = a;
}
function ddsColoresBC(dv, o, permiteTransp) {
    const c0 = dv.getUint16(o, true), c1 = dv.getUint16(o + 2, true), a = dds565(c0), b = dds565(c1), col = [a, b, [0, 0, 0], [0, 0, 0]], al = [255, 255, 255, 255];
    if (!permiteTransp || c0 > c1) { for (let k = 0; k < 3; k++) { col[2][k] = Math.round((2 * a[k] + b[k]) / 3); col[3][k] = Math.round((a[k] + 2 * b[k]) / 3); } }
    else { for (let k = 0; k < 3; k++) col[2][k] = Math.round((a[k] + b[k]) / 2); al[3] = 0; }
    return { col, al, idx: dv.getUint32(o + 4, true) };
}
function ddsBloqueBC1(dv, o, out, w, h, bx, by) {
    const { col, al, idx } = ddsColoresBC(dv, o, true);
    for (let p = 0; p < 16; p++) { const s = (idx >>> (p * 2)) & 3; ddsPoner(out, w, h, bx, by, p & 3, p >> 2, col[s][0], col[s][1], col[s][2], al[s]); }
}
function ddsAlfasBC3(dv, o) {
    const a0 = dv.getUint8(o), a1 = dv.getUint8(o + 1), t = [a0, a1];
    if (a0 > a1) { for (let i = 1; i <= 6; i++) t.push(Math.round(((7 - i) * a0 + i * a1) / 7)); }
    else { for (let i = 1; i <= 4; i++) t.push(Math.round(((5 - i) * a0 + i * a1) / 5)); t.push(0, 255); }
    let bits = 0n; for (let i = 0; i < 6; i++) bits |= BigInt(dv.getUint8(o + 2 + i)) << BigInt(8 * i);
    const r = []; for (let p = 0; p < 16; p++) r.push(t[Number((bits >> BigInt(p * 3)) & 7n)]); return r;
}
function ddsBloqueBC23(dv, o, out, w, h, bx, by, tipo) {
    const { col, idx } = ddsColoresBC(dv, o + 8, false); let al;
    if (tipo === 2) { al = []; for (let p = 0; p < 16; p++) { const v = (dv.getUint8(o + (p >> 1)) >> ((p & 1) * 4)) & 15; al.push(v * 17); } }
    else al = ddsAlfasBC3(dv, o);
    for (let p = 0; p < 16; p++) { const s = (idx >>> (p * 2)) & 3; ddsPoner(out, w, h, bx, by, p & 3, p >> 2, col[s][0], col[s][1], col[s][2], al[p]); }
}
// ---------- BC7 ----------
const BC7_W = [[], [0, 21, 43, 64], [], [0, 9, 18, 27, 37, 46, 55, 64], [0, 4, 9, 13, 17, 21, 26, 30, 34, 38, 43, 47, 51, 55, 60, 64]]; // índice = bits del índice (2, 3 o 4)
// [NS, PB, RB, ISB, CB, AB, EPB, SPB, IB, IB2]
const BC7_M = [[3, 4, 0, 0, 4, 0, 1, 0, 3, 0], [2, 6, 0, 0, 6, 0, 0, 1, 3, 0], [3, 6, 0, 0, 5, 0, 0, 0, 2, 0], [2, 6, 0, 0, 7, 0, 1, 0, 2, 0],
    [1, 0, 2, 1, 5, 6, 0, 0, 2, 3], [1, 0, 2, 0, 7, 8, 0, 0, 2, 2], [1, 0, 0, 0, 7, 7, 1, 0, 4, 0], [2, 6, 0, 0, 5, 5, 1, 0, 2, 0]];
const BC7_P2 = [[0xCCCC, 0x8888, 0xEEEE, 0xECC8, 0xC880, 0xFEEC, 0xFEC8, 0xEC80, 0xC800, 0xFFEC, 0xFE80, 0xE800, 0xFFE8, 0xFF00, 0xFFF0, 0xF000, 0xF710, 0x008E, 0x7100, 0x08CE, 0x008C, 0x7310, 0x3100, 0x8CCE, 0x088C, 0x3110, 0x6666, 0x366C, 0x17E8, 0x0FF0, 0x718E, 0x399C, 0xAAAA, 0xF0F0, 0x5A5A, 0x33CC, 0x3C3C, 0x55AA, 0x9696, 0xA55A, 0x73CE, 0x13C8, 0x324C, 0x3BDC, 0x6996, 0xC33C, 0x9966, 0x0660, 0x0272, 0x04E4, 0x4E40, 0x2720, 0xC936, 0x936C, 0x39C6, 0x639C, 0x9336, 0x9CC6, 0x817E, 0xE718, 0xCCF0, 0x0FCC, 0x7744, 0xEE22],
    [0xAA685050, 0x6A5A5040, 0x5A5A4200, 0x5450A0A8, 0xA5A50000, 0xA0A05050, 0x5555A0A0, 0x5A5A5050, 0xAA550000, 0xAA555500, 0xAAAA5500, 0x90909090, 0x94949494, 0xA4A4A4A4, 0xA9A59450, 0x2A0A4250, 0xA5945040, 0x0A425054, 0xA5A5A500, 0x55A0A0A0, 0xA8A85454, 0x6A6A4040, 0xA4A45000, 0x1A1A0500, 0x0050A4A4, 0xAAA59090, 0x14696914, 0x69691400, 0xA08585A0, 0xAA821414, 0x50A4A450, 0x6A5A0200, 0xA9A58000, 0x5090A0A8, 0xA8A09050, 0x24242424, 0x00AA5500, 0x24924924, 0x24499224, 0x50A50A50, 0x500AA550, 0xAAAA4444, 0x66660000, 0xA5A0A5A0, 0x50A050A0, 0x69286928, 0x44AAAA44, 0x66666600, 0xAA444444, 0x54A854A8, 0x95809580, 0x96969600, 0xA85454A8, 0x80959580, 0xAA141414, 0x96960000, 0xAAAA1414, 0xA05050A0, 0xA0A5A5A0, 0x96000000, 0x40804080, 0xA9A8A9A8, 0xAAAAAA44, 0x2A4A5254]];
const BC7_A2 = [15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 2, 8, 2, 2, 8, 8, 15, 2, 8, 2, 2, 8, 8, 2, 2, 15, 15, 6, 8, 2, 8, 15, 15, 2, 8, 2, 2, 2, 15, 15, 6, 6, 2, 6, 8, 15, 15, 2, 2, 15, 15, 15, 15, 15, 2, 2, 15];
const BC7_A3 = [[3, 3, 15, 15, 8, 3, 15, 15, 8, 8, 6, 6, 6, 5, 3, 3, 3, 3, 8, 15, 3, 3, 6, 10, 5, 8, 8, 6, 8, 5, 15, 15, 8, 15, 3, 5, 6, 10, 8, 15, 15, 3, 15, 5, 15, 15, 15, 15, 3, 15, 5, 5, 5, 8, 5, 10, 5, 10, 8, 13, 15, 12, 3, 3],
    [15, 8, 8, 3, 15, 15, 3, 8, 15, 15, 15, 15, 15, 15, 15, 8, 15, 8, 15, 3, 15, 8, 15, 8, 3, 15, 6, 10, 15, 15, 10, 8, 15, 3, 15, 10, 10, 8, 9, 10, 6, 15, 8, 15, 3, 6, 6, 8, 15, 3, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 3, 15, 15, 8]];
function ddsBC7(u8, o, out, w, h, bx, by) {
    let bit = 0; const rd = (n) => { let v = 0; for (let i = 0; i < n; i++, bit++) if ((u8[o + (bit >> 3)] >> (bit & 7)) & 1) v |= 1 << i; return v; };
    let m = 0; while (m < 8 && rd(1) === 0) m++; if (m >= 8) { for (let p = 0; p < 16; p++) ddsPoner(out, w, h, bx, by, p & 3, p >> 2, 0, 0, 0, 0); return; }
    const [ns, pb, rb, isb, cb, ab, epb, spb, ib, ib2] = BC7_M[m];
    const part = pb ? rd(pb) : 0, rot = rb ? rd(rb) : 0, isel = isb ? rd(1) : 0;
    const ep = Array.from({ length: ns * 2 }, () => [0, 0, 0, 255]);
    for (let c = 0; c < 3; c++) for (let e = 0; e < ns * 2; e++) ep[e][c] = rd(cb);
    if (ab) for (let e = 0; e < ns * 2; e++) ep[e][3] = rd(ab);
    const pp = []; for (let s = 0; s < ns; s++) { if (epb === 1) pp.push([rd(1), rd(1)]); else if (spb === 1) pp.push([rd(1)]); else if (epb === 2) pp.push([rd(2)]); else pp.push([]); }
    const prec = (bits, p) => bits + (p ? 1 : 0);
    for (let e = 0; e < ns * 2; e++) {
        const pv = epb ? pp[e >> 1][0] : (spb ? pp[e >> 1][0] : 0);
        for (let c = 0; c < 3; c++) { let v = ep[e][c]; if (epb || spb) v = (v << 1) | pv; const pc = prec(cb, epb || spb); v <<= 8 - pc; ep[e][c] = v | (v >> pc); }
        if (ab) { let v = ep[e][3]; if (epb) v = (v << 1) | pv; const pc = prec(ab, epb); v <<= 8 - pc; ep[e][3] = v | (v >> pc); }
    }
    const anchors = [0, ns === 2 ? BC7_A2[part] : ns === 3 ? BC7_A3[0][part] : 0, ns === 3 ? BC7_A3[1][part] : 0];
    const sub = (p) => ns === 1 ? 0 : ns === 2 ? ((BC7_P2[0][part] >> p) & 1) : ((BC7_P2[1][part] >> (p * 2)) & 3);
    const idxA = [], idxB = [];
    for (let p = 0; p < 16; p++) { const n = ib - (anchors.includes(p) ? 1 : 0); idxA.push(rd(n)); }
    if (ib2) for (let p = 0; p < 16; p++) { const n = ib2 - (p === 0 ? 1 : 0); idxB.push(rd(n)); }
    const lerp = (a, b, wgt) => ((64 - wgt) * a + wgt * b + 32) >> 6;
    for (let p = 0; p < 16; p++) {
        const s = sub(p); let ic, ia, wc, wa;
        if (!ib2) { ic = idxA[p]; wc = wa = BC7_W[ib][ic]; }
        else if (!isel) { ic = idxA[p]; ia = idxB[p]; wc = BC7_W[ib][ic]; wa = BC7_W[ib2][ia]; }
        else { ic = idxB[p]; ia = idxA[p]; wc = BC7_W[ib2][ic]; wa = BC7_W[ib][ia]; }
        const e0 = ep[s * 2], e1 = ep[s * 2 + 1];
        let r = lerp(e0[0], e1[0], wc), g = lerp(e0[1], e1[1], wc), b = lerp(e0[2], e1[2], wc), a = (ab || m === 6) ? lerp(e0[3], e1[3], wa) : 255;
        if (rot === 1) { const t = a; a = r; r = t; } else if (rot === 2) { const t = a; a = g; g = t; } else if (rot === 3) { const t = a; a = b; b = t; }
        ddsPoner(out, w, h, bx, by, p & 3, p >> 2, r, g, b, a);
    }
}
function ddsDecodificar(buf) {
    const u8 = new Uint8Array(buf), dv = new DataView(buf);
    if (!ddsEsDDS(u8)) throw new Error("No es un archivo DDS.");
    const h = dv.getUint32(12, true), w = dv.getUint32(16, true);
    if (!w || !h || w > 16384 || h > 16384) throw new Error("Tamaño DDS inválido.");
    const pfFlags = dv.getUint32(80, true), fourcc = String.fromCharCode(u8[84], u8[85], u8[86], u8[87]);
    let off = 128, fmt = null, dxgiRaw = 0;
    if (pfFlags & 0x4) {
        if (fourcc === "DXT1") fmt = "bc1"; else if (fourcc === "DXT3") fmt = "bc2"; else if (fourcc === "DXT5") fmt = "bc3";
        else if (fourcc === "DX10") {
            const dxgi = dv.getUint32(128, true); off = 148;
            if ([70, 71, 72].includes(dxgi)) fmt = "bc1"; else if ([73, 74, 75].includes(dxgi)) fmt = "bc2"; else if ([76, 77, 78].includes(dxgi)) fmt = "bc3";
            else if ([97, 98, 99].includes(dxgi)) fmt = "bc7"; else if ([27, 28, 29, 87, 88, 91].includes(dxgi)) { fmt = "raw"; dxgiRaw = dxgi; }
            else throw new Error("Formato DDS DX10 no soportado (dxgi " + dxgi + ").");
        } else throw new Error("Formato DDS no soportado (" + fourcc.trim() + ").");
    } else if (pfFlags & 0x40) fmt = "raw";
    else throw new Error("Formato DDS no soportado.");
    const out = new Uint8ClampedArray(w * h * 4);
    if (fmt === "raw") {
        const bits = dv.getUint32(88, true), mr = dv.getUint32(92, true), mg = dv.getUint32(96, true), mb = dv.getUint32(100, true), ma = (pfFlags & 0x1) ? dv.getUint32(104, true) : 0;
        const bpp = bits / 8, paso = (x) => { if (!x) return [0, 0]; let sh = 0, m = x >>> 0; while (!(m & 1)) { m >>>= 1; sh++; } let nb = 0; while (m & 1) { m >>>= 1; nb++; } return [sh, (1 << nb) - 1]; };
        let R = paso(mr), G = paso(mg), B = paso(mb), A = paso(ma);
        if ([87, 88, 91].includes(dxgiRaw)) { R = paso(0x00ff0000); G = paso(0x0000ff00); B = paso(0x000000ff); A = dxgiRaw === 91 ? [0, 0] : paso(0xff000000); }
        if (!bpp || off + w * h * bpp > u8.length) throw new Error("DDS incompleto.");
        for (let p = 0; p < w * h; p++) { let v = 0; for (let k = 0; k < bpp; k++) v |= u8[off + p * bpp + k] << (8 * k); v = v >>> 0;
            const ex = ([sh, mx]) => mx ? Math.round(((v >>> sh) & mx) * 255 / mx) : 0;
            out[p * 4] = ex(R); out[p * 4 + 1] = ex(G); out[p * 4 + 2] = ex(B); out[p * 4 + 3] = A[1] ? ex(A) : 255; }
    } else {
        const bs = fmt === "bc1" ? 8 : 16, bw = Math.ceil(w / 4), bh = Math.ceil(h / 4);
        if (off + bw * bh * bs > u8.length) throw new Error("DDS incompleto.");
        for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) { const o = off + (by * bw + bx) * bs;
            if (fmt === "bc1") ddsBloqueBC1(dv, o, out, w, h, bx * 4, by * 4);
            else if (fmt === "bc7") ddsBC7(u8, o, out, w, h, bx * 4, by * 4);
            else ddsBloqueBC23(dv, o, out, w, h, bx * 4, by * 4, fmt === "bc2" ? 2 : 3); }
    }
    return { width: w, height: h, data: out, formato: fmt };
}
const cacheImagenesDDS = new WeakMap();
async function normalizarImagenDDS(blob) {
    if (cacheImagenesDDS.has(blob)) return cacheImagenesDDS.get(blob);
    const nombre = blob.name || "textura.dds";
    const tarea = (async () => {
        let r; try { r = ddsDecodificar(await blob.arrayBuffer()); } catch (e) { throw new Error("No se pudo leer la textura DDS " + nombre + ": " + (e && e.message ? e.message : e)); }
        const c = document.createElement("canvas"); c.width = r.width; c.height = r.height;
        c.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(r.data), r.width, r.height), 0, 0);
        const png = await new Promise((ok, bad) => c.toBlob((b) => (b ? ok(b) : bad(new Error("No se pudo convertir la textura DDS."))), "image/png"));
        c.width = c.height = 0; return png;
    })();
    cacheImagenesDDS.set(blob, tarea); tarea.catch(() => cacheImagenesDDS.delete(blob)); return tarea;
}
// Engancha normalizarImagenGCD: los .dds se convierten a PNG; lo demás sigue igual (ASTC / imagen normal).
(function engancharDDS() {
    if (typeof normalizarImagenGCD !== "function") return;
    const orig = normalizarImagenGCD;
    normalizarImagenGCD = async function (blob) { if (await esBlobDDS(blob)) return normalizarImagenDDS(blob); return orig(blob); };
    window.ddsDecodificarGCD = ddsDecodificar;
})();
