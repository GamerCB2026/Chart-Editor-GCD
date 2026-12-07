// Descargas GCD — apartado exclusivo de descargas (botón "Descargar En Apk" del menú).
// Para cambiar la ruta del APK, edita solo esta constante (ruta relativa a index.html).
const GCD_DESCARGA_APK = "https://github.com/GamerCB2026/Chart-Editor-GCD/releases/download/v0.8.4-bugfix/ChartEditorGCD-v0.8.4-bugfix.apk";
const GCD_DESCARGA_IPA = "https://github.com/GamerCB2026/Chart-Editor-GCD/releases/download/Updates/ChartEditorGCD-V0.8.3-B1.ipa"; // release Updates (V0.8.3), solo web
const GCD_DESCARGA_EXE_NOMBRE = "ChartEditorGCD-V0.8.4-Setup.exe";
const GCD_DESCARGA_EXE = "https://github.com/GamerCB2026/Chart-Editor-GCD/releases/download/v0.8.4-bugfix/ChartEditorGCD-V0.8.4-Setup.exe";
(function () {
    function esAppNativa() {
        return !!(window.GCDAndroid || window.GCDDesktop || document.documentElement.classList.contains("gcd-apk"));
    }
    function init() {
        // Dentro del APK / app iOS no se muestra la descarga del .ipa
        const ipaCard = document.getElementById("dl-card-ipa");
        if (ipaCard && (window.GCDAndroid || document.documentElement.classList.contains("gcd-apk"))) ipaCard.remove();
        else conectar("dl-btn-ipa", GCD_DESCARGA_IPA, "El .ipa todavía no está disponible. ¡Vuelve pronto!");
        // Dentro del APK y del exe Electron no se muestra el instalador de Windows
        const exeCard = document.getElementById("dl-card-exe");
        if (exeCard && esAppNativa()) exeCard.remove();
        else conectar("dl-btn-exe", GCD_DESCARGA_EXE, "No se pudo descargar el instalador.");
        conectar("dl-btn-apk", GCD_DESCARGA_APK, "El APK todavía no está disponible. ¡Vuelve pronto!");
    }
    function conectar(id, ruta, msg, externo) {
        const btn = document.getElementById(id);
        if (!btn) return;
        const aviso = function () { avisoMsg(msg); };
        btn.setAttribute("href", ruta);
        if (externo) btn.removeAttribute("download");
        else btn.setAttribute("download", (typeof GCD_DESCARGA_EXE_NOMBRE === "string" && id === "dl-btn-exe") ? GCD_DESCARGA_EXE_NOMBRE : decodeURIComponent((ruta.split("/").pop() || "")));
        // En http(s) se comprueba que el archivo exista antes de descargar; en file:// se descarga directo.
        btn.addEventListener("click", function (e) {
            if (!/^https?:$/.test(location.protocol) || btn.dataset.ok === "1") return;
            e.preventDefault();
            btn.classList.add("dl-cargando");
            fetch(ruta, { method: "HEAD", cache: "no-store" })
                .then(function (r) {
                    if (r.ok) { btn.dataset.ok = "1"; btn.click(); }
                    else aviso();
                })
                .catch(function () { btn.dataset.ok = "1"; btn.click(); })
                .finally(function () { btn.classList.remove("dl-cargando"); setTimeout(function () { delete btn.dataset.ok; }, 0); });
        });
    }
    function avisoMsg(msg) {
        const txt = typeof window.gcdT === "function" ? window.gcdT(msg) : msg;
        if (typeof window.mostrarToastGCD === "function") window.mostrarToastGCD(txt);
        else alert(msg);
    }
    window.GCD_DESCARGA_APK = GCD_DESCARGA_APK;
    window.GCD_DESCARGA_IPA = GCD_DESCARGA_IPA;
    window.GCD_DESCARGA_EXE = GCD_DESCARGA_EXE;
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
