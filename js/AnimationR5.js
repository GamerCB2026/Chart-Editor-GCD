// R5: el prefijo/etiqueta se asigna escribiendo (sin autodetección por números)
aeAjustarPrefijos = function () {};
const _aeFilasInicialesR4 = aeFilasIniciales;
aeFilasIniciales = function (pref, cj) { const f = _aeFilasInicialesR4(pref, cj);
    if (!(cj && Array.isArray(cj.animations))) f.forEach((r) => { r.prefijo = ""; r.fuente = ""; r.tipo = ""; }); return f; };
// Busca qué fuente/tipo corresponde a lo escrito
function aeResolverEscrito(txt, fuentePref) {
    const fs = aeImp.fuentes || []; if (!txt) return { fuente: "", tipo: "", n: 0 };
    const orden = fs.slice().sort((a, b) => (b.clave === fuentePref) - (a.clave === fuentePref));
    for (const fu of orden) {
        if (fu.tipo === "sparrow") { const n = fu.atlas.frames.filter((z) => z.nombre.startsWith(txt)).length; if (n) return { fuente: fu.clave, tipo: "sparrow", n }; }
        else { const tipos = atlasEtiquetas(fu.modelo).includes(txt) ? ["framelabel"] : fu.modelo.simbolos.has ? (fu.modelo.simbolos.has(txt) ? ["symbol"] : []) : [];
            for (const t of tipos) { const b = atlasBuscarAnimacion(fu.modelo, { prefijo: txt, indices: [], animType: t }); if (b && b.frames.length) return { fuente: fu.clave, tipo: t, n: b.frames.length }; } }
    }
    return { fuente: fuentePref || "", tipo: "", n: 0 };
}
function aeEstadoHtml(txt, n) { return txt ? (n ? `<span class="ok">✔ ${n} frames</span>` : `<span class="mal">✖ 0 frames</span>`) : "—"; }
aeImpPintarFilas = function () {
    const tb = document.getElementById("ae-imp-filas"); if (!tb) return;
    let dl = document.getElementById("ae-imp-dl"); if (!dl) { dl = document.createElement("datalist"); dl.id = "ae-imp-dl"; document.body.appendChild(dl); }
    const vistos = new Set(); dl.innerHTML = (aeImp.pref || []).filter((p) => !vistos.has(p.prefijo) && vistos.add(p.prefijo)).map((p) => `<option value="${aeEsc(p.prefijo)}">${p.tipo === "symbol" ? "símbolo" : p.tipo === "framelabel" ? "etiqueta" : "sparrow"}</option>`).join("");
    const grupo = (n) => /miss/i.test(n) ? "Fallos (miss)" : /^(idle|dance(left|right)|sing(left|down|up|right))$/i.test(n) ? "Básicas" : "Extras";
    let html = "";
    ["Básicas", "Fallos (miss)", "Extras"].forEach((g) => { const idx = aeImp.filas.map((f, i) => [f, i]).filter(([f]) => grupo(f.nombre) === g); if (!idx.length) return;
        html += `<tr class="ae-grupo" data-g="${g}"><td colspan="9">${g} <small><span class="cnt">${idx.filter(([f]) => f.prefijo).length}</span>/${idx.length} asignadas</small></td></tr>`;
        idx.forEach(([f, i]) => { const r = aeResolverEscrito(f.prefijo, f.fuente);
            html += `<tr class="${f.prefijo ? "" : "vacia"}" data-r="${i}" data-g="${g}"><td><input class="nom" type="text" value="${aeEsc(f.nombre)}"></td>
              <td><input class="pre" type="text" list="ae-imp-dl" value="${aeEsc(f.prefijo)}" placeholder="escribe el prefijo…" style="min-width:150px"></td>
              <td class="estado">${aeEstadoHtml(f.prefijo, r.n)}</td>
              <td><input type="number" class="fps" value="${f.fps}" min="1" max="120"></td><td><input type="checkbox" class="loop" ${f.loop ? "checked" : ""}></td>
              <td><input type="number" class="ox" value="${f.off[0]}"></td><td><input type="number" class="oy" value="${f.off[1]}"></td><td><input type="text" class="ind" value="${aeEsc(f.indices)}" placeholder="todos" style="width:64px"></td>
              <td><button class="ae-btn" title="Quitar"><i class="fa-solid fa-trash"></i></button></td></tr>`; }); });
    tb.innerHTML = html || `<tr><td colspan="9"><small>Elige archivos para ver las poses.</small></td></tr>`;
    tb.querySelectorAll("tr[data-r]").forEach((tr) => { tr.querySelector("button").onclick = () => { aeImpLeerFilas(); aeImp.filas.splice(+tr.dataset.r, 1); aeImpPintarFilas(); };
        const pre = tr.querySelector(".pre");
        pre.oninput = () => { const t = pre.value, r = aeResolverEscrito(t, ""); tr.querySelector(".estado").innerHTML = aeEstadoHtml(t, r.n); tr.classList.toggle("vacia", !t);
            const g = tr.dataset.g, c = [...tb.querySelectorAll(`tr[data-r][data-g="${g}"] .pre`)].filter((x) => x.value).length; tb.querySelector(`tr.ae-grupo[data-g="${g}"] .cnt`).textContent = c; };
        tr.querySelector(".nom").onchange = () => { aeImpLeerFilas(); aeImpPintarFilas(); }; });
};
aeImpLeerFilas = function () {
    aeImp.filas = [...document.querySelectorAll("#ae-imp-filas tr[data-r]")].sort((x, y) => x.dataset.r - y.dataset.r).map((tr) => { const t = tr.querySelector(".pre").value, r = aeResolverEscrito(t, (aeImp.filas[+tr.dataset.r] || {}).fuente);
        return { nombre: tr.querySelector(".nom").value.trim(), prefijo: t, fuente: r.fuente, tipo: r.tipo, fps: +tr.querySelector(".fps").value || 24,
            loop: tr.querySelector(".loop").checked, off: [+tr.querySelector(".ox").value || 0, +tr.querySelector(".oy").value || 0], indices: tr.querySelector(".ind").value.trim() }; });
};

// R5.1: Centrar según la cámara del personaje (cameraOffsets)
function aeCentrarCamara() {
    const c = document.getElementById("ae-canvas"); if (!ae.pj || !c) return;
    if (ae.tipo !== "animacion") { ae.tipo = "animacion"; }
    const P = aePuntoCamara(c), Z = ae.zoom * (ae.dpr || 1);
    const pan = document.getElementById("ae-controles"), cr = c.getBoundingClientRect(), d = ae.dpr || 1;
    let cxv = c.width / 2; if (pan) { let el = pan; while (el.parentElement && el.parentElement.getBoundingClientRect().height < cr.height * 0.98) el = el.parentElement; const l = el.getBoundingClientRect().left - cr.left; if (l > 100 && l < cr.width) cxv = l * d / 2; }
    ae.cam.x += (P.x - cxv) / Z; ae.cam.y += (P.y - c.height / 2) / Z;
}
const _aePintarControlesR4 = aePintarControles;
aePintarControles = function () {
    _aePintarControlesR4();
    const ref = document.querySelector('#ae-controles [data-c="centrar"]'); if (!ref || document.getElementById("ae-btn-ccam")) return;
    ref.title = "Centrar personaje (R)";
    const b = document.createElement("button"); b.className = "ae-btn"; b.id = "ae-btn-ccam"; b.title = "Centrar cámara del personaje (C)"; b.innerHTML = '<i class="fa-solid fa-video"></i>';
    b.onclick = aeCentrarCamara; ref.after(b);
};
document.addEventListener("keydown", (e) => { if (!ae.abierto || ae.tipo !== "animacion" || e.ctrlKey || e.metaKey || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName || "")) return;
    if ((e.key === "c" || e.key === "C") && ![...document.querySelectorAll(".ae-modal")].some((x) => !x.hidden)) { aeCentrarCamara(); e.preventDefault(); } });

// R5.3: posición cruda según el sprite (como FlxSprite de V-Slice/Psych):
// el frame se dibuja con su frameX/frameY desde el origen, el offset se resta en pantalla
// y Flip X voltea el sprite en su propio lugar (dentro del ancho del frame), sin recentrar nada.
aeMatriz = function (c, pj, a) {
    const S = ae.zoom * (ae.dpr || 1) * (pj.escala || 1), off = (a && a.offsets) || [0, 0], O = aeOrigen(c), b = aeBoundsRef(pj), fl = !!ae.flip;
    const x0 = O.x - off[0] * S + (fl ? (b.minX + b.maxX) * S : 0), y0 = O.y - off[1] * S;
    return { m: [fl ? -S : S, 0, 0, S, x0, y0], caja: { x: O.x - off[0] * S + b.minX * S, y: y0 + b.minY * S, w: (b.maxX - b.minX) * S, h: (b.maxY - b.minY) * S } };
};
aePuntoCamara = function (c) {
    const b = aeBoundsRef(ae.pj), S = ae.zoom * (ae.dpr || 1) * (ae.pj.escala || 1), O = aeOrigen(c), Z = ae.zoom * (ae.dpr || 1);
    return { x: O.x + (b.minX + b.maxX) / 2 * S + ae.camOff[0] * Z, y: O.y + (b.minY + b.maxY) / 2 * S + ae.camOff[1] * Z };
};
// El .json importado define todo: nombre, escala, flipX, cameraOffsets, animaciones y offsets
const _aeImpProcesarR4 = aeImpProcesar;
aeImpProcesar = async function () { await _aeImpProcesarR4.apply(this, arguments); const d = ae.jsonImp; if (!d) return;
    const n = document.getElementById("ae-imp-nombre"); if (n && d.name) n.value = String(d.name);
    const e = document.getElementById("ae-imp-escala"); if (e) e.value = +d.scale || 1; };
