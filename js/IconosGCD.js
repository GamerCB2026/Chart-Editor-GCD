// V0.8.3 — Íconos reales de cada editor (carpeta Icons). Si la imagen existe se usa; si falta, queda el ícono de siempre.
//  Icons/Projects<Editor>.png  o  Icons/<Editor> Editor/Projects<Editor>.png  → ícono de proyectos (pestaña + tarjetas)
//  Icons/Stage Editor/IconArchivar.png → stages archivados · Icons/<Editor> Editor/IconLoading.png → pantalla de carga
(function () {
    const ED = { chart: "Chart", stage: "Stage", anim: "Animation", cam: "Camera", shd: "Shader" };
    const cand = (ed, file) => [`Icons/${file}`, `Icons/${ED[ed]} Editor/${file}`];
    const ok = {}; // clave -> url cargada | null
    function probar(clave, lista) {
        if (clave in ok) return Promise.resolve(ok[clave]);
        return new Promise((res) => {
            const sig = (i) => { if (i >= lista.length) { ok[clave] = null; return res(null); }
                const im = new Image(); im.onload = () => { ok[clave] = lista[i]; res(lista[i]); }; im.onerror = () => sig(i + 1); im.src = encodeURI(lista[i]); };
            sig(0);
        });
    }
    const proyectos = (ed) => probar("p-" + ed, cand(ed, `Projects${ED[ed]}Editor.png`));
    const archivado = () => probar("arch-stage", cand("stage", "IconArchivar.png"));
    const archivadoEd = (ed) => probar("arch-" + ed, [`Icons/${ED[ed]} Editor/IconArchivar.png`]);
    const carga = (ed) => probar("load-" + ed, [`Icons/${ED[ed]} Editor/IconLoading.png`]);
    window.gcdIconos = { proyectos, archivado, carga, ya: (k) => ok[k] || null };
    function img(url, cls) { const i = document.createElement("img"); i.src = encodeURI(url); i.alt = ""; i.className = cls; i.draggable = false; return i; }
    // Pestañas del menú lateral
    function pestanas() {
        [["stage", "#tab-stage"], ["anim", "#tab-anim"], ["cam", "#tab-cam"], ["shd", "#tab-shd"]].forEach(([ed, sel]) => proyectos(ed).then((u) => {
            const b = document.querySelector(sel), fa = b && b.querySelector(".menu-icon-fa"); if (!u || !fa) return; fa.replaceWith(img(u, "menu-icon icon-projects gcd-icono-real"));
        }));
        proyectos("chart").then((u) => { const i = document.querySelector("#tab-recientes img.icon-projects"); if (u && i && i.getAttribute("src") !== encodeURI(u)) i.src = encodeURI(u); });
    }
    // Tarjetas de proyectos archivados/recientes
    const TARJ = [[".stage-proj.stage-archivado i.folder-icon", () => archivado().then((u) => u || ok["p-stage"])], [".stage-proj:not(.stage-archivado) i.folder-icon", () => proyectos("stage")],
        [".ae-proj i.folder-icon", () => archivadoEd("anim").then((u) => u || proyectos("anim"))], [".ce-proj i.folder-icon", () => archivadoEd("cam").then((u) => u || proyectos("cam"))], [".shd-proj i.folder-icon", () => proyectos("shd")]];
    function tarjetas() {
        TARJ.forEach(([sel, f]) => { const n = document.querySelectorAll(sel); if (!n.length) return;
            f().then((u) => { if (!u) return; document.querySelectorAll(sel).forEach((i) => i.replaceWith(img(u, "folder-icon gcd-icono-real"))); }); });
    }
    const st = document.createElement("style");
    st.textContent = `.folder-card img.folder-icon.gcd-icono-real{display:block;width:72px;height:72px;object-fit:contain;margin:0 auto 10px}
.tab-btn img.gcd-icono-real{width:28px;height:28px;object-fit:contain;flex:none}`;
    document.head.appendChild(st);
    let pend = 0;
    function iniciar() {
        pestanas(); tarjetas(); carga("stage"); carga("chart"); carga("anim"); carga("cam"); proyectos("stage");
        new MutationObserver(() => { if (pend) return; pend = requestAnimationFrame(() => { pend = 0; tarjetas(); }); })
            .observe(document.getElementById("main-menu") || document.body, { childList: true, subtree: true });
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar); else iniciar();
})();
