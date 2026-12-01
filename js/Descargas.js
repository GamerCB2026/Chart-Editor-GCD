// Descargas GCD — apartado exclusivo de descargas (botón "Descargar En Apk" del menú).
// Para cambiar la ruta del APK, edita solo esta constante (ruta relativa a index.html).
const GCD_DESCARGA_APK = "descargas/ChartEditorGCD.apk";
const GCD_DESCARGA_IPA = "descargas/ChartEditorGCD.ipa"; // demo iOS (solo web)

(function () {
    function init() {
        // Dentro del APK / app iOS no se muestra la descarga del .ipa
        const ipaCard = document.getElementById("dl-card-ipa");
        if (ipaCard && (window.GCDAndroid || document.documentElement.classList.contains("gcd-apk"))) ipaCard.remove();
        else conectar("dl-btn-ipa", GCD_DESCARGA_IPA, "El .ipa todavía no está disponible. ¡Vuelve pronto!");
        conectar("dl-btn-apk", GCD_DESCARGA_APK, "El APK todavía no está disponible. ¡Vuelve pronto!");
    }
    function conectar(id, ruta, msg) {
        const btn = document.getElementById(id);
        if (!btn) return;
        const GCD_DESCARGA_APK = ruta;
        const aviso = function () { avisoMsg(msg); };
        btn.setAttribute("href", GCD_DESCARGA_APK);
        btn.setAttribute("download", GCD_DESCARGA_APK.split("/").pop());
        // En http(s) se comprueba que el APK exista antes de descargar; en file:// se descarga directo.
        btn.addEventListener("click", function (e) {
            if (!/^https?:$/.test(location.protocol) || btn.dataset.ok === "1") return;
            e.preventDefault();
            btn.classList.add("dl-cargando");
            fetch(GCD_DESCARGA_APK, { method: "HEAD", cache: "no-store" })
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
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
