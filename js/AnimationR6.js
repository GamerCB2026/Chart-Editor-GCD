// V0.8.3 R6 — Animation Editor como el de FNF V-Slice para personajes PLAYER:
// · Rol del personaje (Player / Opponent / GF). En V-Slice el jugador se dibuja con flipX = !json.flipX
//   (Stage.addCharacter), así que el .json exportado guarda el flipX que hace que en el juego mire igual que aquí.
// · Sparrow: cada frame se dibuja con su frameX/frameY, el offset de la pose se resta y Flip X voltea
//   cada frame dentro de SU frameWidth (FlxFrame.prepareMatrix), no alrededor de una caja inventada.
//   Así idle → sing / miss mantienen el mismo origen que en el juego.
const AE_ROL_KEY = "gcd_anim_rol";
ae.rol = localStorage.getItem(AE_ROL_KEY) || "player";
const AE_ROL_TXT = { player: "Player", opponent: "Opponent", gf: "GF" };
function aeRolDeNombre(n) { n = String(n || "").toLowerCase(); return /^(bf|boyfriend|player)/.test(n) ? "player" : /^(gf|girlfriend)/.test(n) ? "gf" : null; }
function aeSetRol(r) { ae.rol = r; localStorage.setItem(AE_ROL_KEY, r); if (ae.pj && ae.pj.crudo) ae.pj.crudo.rol = r; }
// flipX del .json (V-Slice) <-> volteo visible
const aeFlipJson = () => ae.rol === "player" ? !ae.flip : !!ae.flip;
const aeFlipDesdeJson = (f) => ae.rol === "player" ? !f : !!f;

aeMatriz = function (c, pj, a) {
    const S = ae.zoom * (ae.dpr || 1) * (pj.escala || 1), off = (a && a.offsets) || [0, 0], O = aeOrigen(c), b = aeBoundsRef(pj), fl = !!ae.flip;
    const x0 = O.x - off[0] * S, y0 = O.y - off[1] * S;
    // atlas: volteo en el ancho de su caja de referencia; sparrow: se voltea por frame en aeDibujarFrame
    const m = pj.sparrow ? [S, 0, 0, S, x0, y0] : [fl ? -S : S, 0, 0, S, x0 + (fl ? (b.minX + b.maxX) * S : 0), y0];
    return { m, caja: { x: x0 + b.minX * S, y: y0 + b.minY * S, w: (b.maxX - b.minX) * S, h: (b.maxY - b.minY) * S } };
};
const _aeDibujarFrameR5 = aeDibujarFrame;
aeDibujarFrame = function (ctx, pj, a, i, m) {
    if (!a || !a.frames.length || !pj.sparrow) return _aeDibujarFrameR5(ctx, pj, a, i, m);
    const f = a.frames[((i % a.frames.length) + a.frames.length) % a.frames.length];
    ctx.setTransform(m[0], m[1], m[2], m[3], m[4], m[5]);
    if (ae.flip) { ctx.translate(f.fw, 0); ctx.scale(-1, 1); }   // flip en el frameWidth del frame actual
    if (f.rot) { ctx.translate(f.offX, f.offY + f.dh); ctx.rotate(-Math.PI / 2); ctx.drawImage(f.img, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h); }
    else ctx.drawImage(f.img, f.x, f.y, f.w, f.h, f.offX, f.offY, f.w, f.h);
};
aeDibujarSprite = function (ctx, c, s) {
    const t = aeTamSprite(s), fl = !!ae.flip, O = aeOrigen(c), S = ae.zoom * (ae.dpr || 1) * (ae.pj.escala || 1), f = s.f;
    ctx.setTransform(fl ? -S : S, 0, 0, S, O.x + (fl ? t.w * S : 0), O.y);
    if (s.tipo === "sparrow") { if (f.rot) { ctx.translate(f.offX, f.offY + f.dh); ctx.rotate(-Math.PI / 2); ctx.drawImage(f.img, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h); } else ctx.drawImage(f.img, f.x, f.y, f.w, f.h, f.offX, f.offY, f.w, f.h); }
    else if (f.rot) { ctx.translate(0, f.w); ctx.rotate(-Math.PI / 2); ctx.drawImage(f.img, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h); }
    else ctx.drawImage(f.img, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h);
    return { x: O.x, y: O.y, w: t.w * S, h: t.h * S };
};

// Exportar: flipX según el rol (player = invertido como en V-Slice)
const _aeJsonR5 = aeJsonVSlice;
aeJsonVSlice = function () { const j = _aeJsonR5(); if (j) j.flipX = aeFlipJson(); return j; };
// Importar .json: el flipX del archivo se convierte al volteo visible según el rol
const _aeImpAplicarR5 = aeImpAplicar;
aeImpAplicar = async function () {
    const d = ae.jsonImp, ok = await _aeImpAplicarR5.apply(this, arguments);
    if (ok && d) { const r = aeRolDeNombre(d.name || (ae.pj && ae.pj.nombre)); if (r) aeSetRol(r); ae.flip = aeFlipDesdeJson(!!d.flipX); aeSetRol(ae.rol); aePintarControles(); }
    return ok;
};
const _aeConstruirCrudoR5 = aeConstruirDesdeCrudo;
aeConstruirDesdeCrudo = async function (c) { const pj = await _aeConstruirCrudoR5.apply(this, arguments); if (c && c.rol) ae.rol = c.rol; return pj; };

// Botón de rol junto a Flip X
const _aePintarControlesR5 = aePintarControles;
aePintarControles = function () {
    _aePintarControlesR5();
    const fb = document.querySelector('#ae-controles [data-c="flip"]'); if (!fb || document.getElementById("ae-btn-rol")) return;
    const b = document.createElement("button"); b.className = "ae-btn"; b.id = "ae-btn-rol"; b.style.flex = "1";
    b.title = "Rol en el juego (V-Slice). Player: el .json guarda flipX invertido, como Stage.addCharacter.";
    b.innerHTML = `<i class="fa-solid fa-user"></i> ${AE_ROL_TXT[ae.rol]}`;
    b.onclick = () => { aeSetRol(ae.rol === "player" ? "opponent" : ae.rol === "opponent" ? "gf" : "player"); b.innerHTML = `<i class="fa-solid fa-user"></i> ${AE_ROL_TXT[ae.rol]}`; aeToast(`Rol: ${AE_ROL_TXT[ae.rol]} · flipX del .json = ${aeFlipJson()}`); };
    fb.after(b);
};

// Icono de vida (healthIcon.id de V-Slice / healthicon de Psych): qué icono usa el personaje
const AE_ICONOS = ["bf", "bf-pixel", "gf", "dad", "mom", "pico", "spooky", "monster", "senpai", "spirit", "tankman", "darnell", "nene", "parents-christmas", "monster-christmas", "face"];
function aeIconoActual() { return (ae.pj && (ae.pj.icono || (ae.pj.crudo && ae.pj.crudo.icono))) || (ae.pj && ae.pj.nombre) || "face"; }
function aeSetIcono(v) { if (!ae.pj) return; ae.pj.icono = String(v || "").trim() || "face"; if (ae.pj.crudo) ae.pj.crudo.icono = ae.pj.icono; }
const _aeJsonR6 = aeJsonVSlice;
aeJsonVSlice = function () { const j = _aeJsonR6(); if (j) j.healthIcon = Object.assign({ id: "face", scale: 1, flipX: false, isPixel: false, offsets: [0, 0] }, j.healthIcon || {}, { id: aeIconoActual() }); return j; };
const _aeImpAplicarR6 = aeImpAplicar;
aeImpAplicar = async function () {
    const d = ae.jsonImp, ok = await _aeImpAplicarR6.apply(this, arguments);
    if (ok && d) { const id = (d.healthIcon && d.healthIcon.id) || d.healthicon; if (id) { aeSetIcono(id); aePintarControles(); } }
    return ok;
};
const _aeConstruirCrudoR6 = aeConstruirDesdeCrudo;
aeConstruirDesdeCrudo = async function (c) { const pj = await _aeConstruirCrudoR6.apply(this, arguments); if (pj && c && c.icono) pj.icono = c.icono; return pj; };
const _aePintarControlesR6 = aePintarControles;
aePintarControles = function () {
    _aePintarControlesR6();
    const rb = document.getElementById("ae-btn-rol"); if (!rb || !ae.pj || document.getElementById("ae-icono")) return;
    const w = document.createElement("label"); w.className = "ae-campo"; w.style.cssText = "display:flex;gap:6px;align-items:center;width:100%;margin-top:4px";
    w.title = "ID del icono de vida (healthIcon.id). Debe coincidir con images/icons/icon-<id>.png";
    w.innerHTML = `<i class="fa-solid fa-heart"></i> Icono (id) <input type="text" id="ae-icono" list="ae-iconos" style="flex:1;min-width:0" placeholder="bf"><datalist id="ae-iconos">${AE_ICONOS.map((i) => `<option value="${i}">`).join("")}</datalist>`;
    const inp = w.querySelector("input"); inp.value = aeIconoActual();
    inp.oninput = () => aeSetIcono(inp.value);
    inp.addEventListener("keydown", (e) => e.stopPropagation());
    (rb.parentElement.parentElement || rb.parentElement).appendChild(w);
};
