/* V0.8.3 — Multi-idioma: es (principal), en, pt-BR. Traduce por texto original en español.
   Funciona en file:// (diccionarios como scripts globales I18N_EN / I18N_PT). */
(function () {
    const KEY = "gcd-idioma";
    const LANGS = { es: "Español (Latinoamérica)", en: "English", "pt-BR": "Português (Brasil)" };
    const DIC = { en: window.I18N_EN || {}, "pt-BR": window.I18N_PT || {} };
    let lang = localStorage.getItem(KEY); if (!LANGS[lang]) lang = "es";
    const ATTRS = ["title", "placeholder", "aria-label"];
    const SKIP = new Set(["SCRIPT", "STYLE", "TEXTAREA", "CODE", "PRE", "NOSCRIPT"]);
    const orig = new WeakMap();      // textNode -> {es, out}
    const origA = new WeakMap();     // element -> {attr: {es, out}}
    const plantillas = {};           // lang -> [[regex, salida]]
    const cache = {};
    function plant(l) {
        if (plantillas[l]) return plantillas[l];
        const r = [];
        for (const k in DIC[l]) if (/\d/.test(k)) {
            const ps = []; const re = "^" + k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\d+(?:[.,]\d+)?/g, (m) => { ps.push(m); return "(\\d+(?:[.,]\\d+)?)"; }) + "$";
            const out = DIC[l][k]; let i = 0; const outT = ps.reduce((o, p) => o.replace(p, () => `\u0001${i++}\u0001`), out);
            r.push([new RegExp(re), outT]);
        }
        return (plantillas[l] = r);
    }
    function t(s, l) {
        l = l || lang; if (l === "es" || !s) return s;
        const d = DIC[l]; const c = cache[l] || (cache[l] = new Map()); if (c.has(s)) return c.get(s);
        const m = s.match(/^(\s*)([\s\S]*?)(\s*)$/); const core = m[2]; let o = null;
        if (d[core] != null) o = d[core];
        else if (core.length < 400) {
            // números variables: "Sprite 3 / 46" -> plantilla
            const g = core.replace(/\d+(?:[.,]\d+)?/g, "0");
            for (const [re, out] of plant(l)) { const x = core.match(re); if (x) { o = out.replace(/\u0001(\d+)\u0001/g, (_, i) => x[+i + 1]); break; } }
            if (o == null && g !== core) { /* nada */ }
            // partes separadas por " · " o ": "
            if (o == null && / · |: /.test(core)) { const pts = core.split(/( · |: )/); let alguno = false; const tr = pts.map((p) => { if (p === " · " || p === ": ") return p; const v = d[p.trim()]; if (v != null) { alguno = true; return p.replace(p.trim(), v); } return p; }); if (alguno) o = tr.join(""); }
        }
        const res = o == null ? s : m[1] + o + m[3]; if (c.size < 20000) c.set(s, res); return res;
    }
    let ocupado = false;
    function nodoTexto(n) {
        const p = n.parentNode; if (!p || SKIP.has(p.nodeName) || (p.closest && p.closest("[data-no-i18n]"))) return;
        const v = n.nodeValue; if (!/[A-Za-zÁ-úñ]/.test(v)) return;
        let r = orig.get(n);
        if (!r || (v !== r.out && v !== r.es)) { r = { es: v, out: v }; orig.set(n, r); }
        const nv = t(r.es); r.out = nv; if (n.nodeValue !== nv) n.nodeValue = nv;
    }
    function atributos(el) {
        let r = origA.get(el);
        for (const a of ATTRS) { const v = el.getAttribute(a); if (v == null || !/[A-Za-zÁ-ú]/.test(v)) continue;
            if (!r) { r = {}; origA.set(el, r); }
            let x = r[a]; if (!x || (v !== x.out && v !== x.es)) x = r[a] = { es: v, out: v };
            const nv = t(x.es); x.out = nv; if (v !== nv) el.setAttribute(a, nv); }
        if ((el.tagName === "INPUT" && (el.type === "button" || el.type === "submit")) && el.value) { /* raro en la app */ }
    }
    function recorrer(raiz) {
        if (!raiz) return;
        if (raiz.nodeType === 3) return nodoTexto(raiz);
        if (raiz.nodeType !== 1 && raiz.nodeType !== 9 && raiz.nodeType !== 11) return;
        if (raiz.nodeType === 1) { if (SKIP.has(raiz.nodeName)) return; atributos(raiz); }
        const w = document.createTreeWalker(raiz, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.nodeType === 1 && SKIP.has(n.nodeName)) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
        let n; while ((n = w.nextNode())) { if (n.nodeType === 3) nodoTexto(n); else atributos(n); }
    }
    function aplicarTodo() {
        ocupado = true; try { recorrer(document.body); } finally { ocupado = false; }
        if (!document.__tituloEs) document.__tituloEs = document.title; document.title = t(document.__tituloEs);
        document.documentElement.lang = lang === "pt-BR" ? "pt-BR" : lang;
        document.querySelectorAll("[data-idioma]").forEach((b) => b.classList.toggle("active-theme", b.dataset.idioma === lang));
        document.querySelectorAll("select.gcd-idioma-sel").forEach((s) => { s.value = lang; });
    }
    const obs = new MutationObserver((ms) => {
        if (ocupado || lang === "es") return; ocupado = true;
        try { for (const m of ms) { if (m.type === "characterData") nodoTexto(m.target); else if (m.type === "attributes") atributos(m.target); else m.addedNodes.forEach(recorrer); } } finally { ocupado = false; }
    });
    // texto dibujado en canvas (ayudas, reglas, etiquetas)
    for (const C of [window.CanvasRenderingContext2D, window.OffscreenCanvasRenderingContext2D]) {
        if (!C) continue; for (const f of ["fillText", "strokeText", "measureText"]) { const o = C.prototype[f]; if (!o) continue;
            C.prototype[f] = function (s, ...a) { return o.call(this, lang !== "es" && typeof s === "string" ? t(s) : s, ...a); }; }
    }
    for (const f of ["alert", "confirm", "prompt"]) { const o = window[f]; if (typeof o === "function") window[f] = function (s, ...a) { return o.call(window, typeof s === "string" ? t(s) : s, ...a); }; }
    function setIdioma(l) {
        if (!LANGS[l]) return; lang = l; localStorage.setItem(KEY, l);
        ocupado = true; try { recorrer(document.body); } finally { ocupado = false; } // restaura/traduce desde el original
        aplicarTodo(); window.dispatchEvent(new CustomEvent("gcd-idioma", { detail: l }));
        if (typeof window.mostrarToastGCD === "function") {}
    }
    function selector() {
        // El idioma se cambia en la ventana propia (Idioma), no en Ajustes.
        const extra = document.getElementById("gcd-idioma-item"); if (extra) extra.remove();
        if (!document.getElementById("gcd-idioma-flot")) { // queda oculto por la interfaz nueva; se deja por si se abre el menú viejo
            const s = document.createElement("select"); s.id = "gcd-idioma-flot"; s.className = "gcd-idioma-sel"; s.setAttribute("data-no-i18n", ""); s.title = "Idioma · Language";
            s.innerHTML = `<option value="es">🌐 ES</option><option value="en">🌐 EN</option><option value="pt-BR">🌐 BR</option>`;
            s.addEventListener("change", () => setIdioma(s.value)); const bar = document.querySelector("#main-menu .sidebar-tabs"); (bar || document.body).appendChild(s);
        }
    }
    window.gcdT = t; window.gcdSetIdioma = setIdioma; window.gcdIdioma = () => lang; window.GCD_IDIOMAS = LANGS;
    function init() { selector(); aplicarTodo(); obs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS }); }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
