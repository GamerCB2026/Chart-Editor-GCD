const CACHE_NAME = 'gcd-chart-editor-v090-style-sg1';
const CORE_ASSETS = [
  './css/InterfaceGCD.css?v=084pg35', './css/MovilGCD.css?v=083t32', './css/ProyectosGCD.css?v=083pg11', './css/ComodidadGCD.css?v=084pg35', './js/ProyectosGCD.js?v=083pg11', './js/ComodidadGCD.js?v=083pg11', './js/SoporteGCD.js?v=084pg42', './Interfaz/Iconos/Proyecto/Tag.png', './Interfaz/Iconos/Proyecto/Disco.png', './js/InterfaceGCD.js?v=083pg24', './js/AudioGCD.js?v=084pg35', './js/PersonalizacionGCD.js?v=084pg35', './js/AudioGCD.js', './sounds/ClickGCD.mp3', './sounds/EnterGCD.mp3', './Interfaz/Musica/GCDMenu.mp3', './js/ImportarJsonGCD.js?v=083t32', './Interfaz/Iconos/GCD.png?v=083t32', './Interfaz/Iconos/CED.png?v=083t32', './Interfaz/Iconos/GCD.png', './Interfaz/Iconos/CED.png', './fonts/Outfit.ttf?v=083game1', './fonts/Rowdies-Bold.ttf?v=083game1', './Interfaz/Fondos/Menu.png', './Interfaz/Iconos/ProjectsChartEditor.png', './Interfaz/Iconos/Config.png', './Interfaz/Iconos/Credits.png', './Interfaz/Iconos/Descargar.png', './Interfaz/Iconos/Idioma.png', './sounds/Pump.mp3',
  './',
  './css/Pg27.css', './css/Pg27.css?v=084pg35',
  './css/Pg31.css', './css/Pg31.css?v=084pg35', './css/StyleChart.css', './css/StyleChart.css?v=090sc2', './css/StyleStage.css', './css/StyleStage.css?v=090ss1', './css/StyleCharacter.css', './css/StyleCharacter.css?v=090sa1', './css/StyleCamera.css', './css/StyleCamera.css?v=090sg1', './css/StyleShader.css', './css/StyleShader.css?v=090sh1', './js/CharteoRapido.js?v=084pg35', './js/PantallaCompleta.js?v=084pg35',
  './css/Pg30.css', './css/Pg30.css?v=084pg35', './js/AlmacenGCD.js?v=084pg35', './js/ZipGCD.js?v=084pg35', './js/PlaylistGCD.js?v=084pg37', './js/WallpaperGCD.js?v=084pg37', './js/TemasEditoresGCD.js?v=084pg35',
  './js/GestoSustainGCD.js', './js/GestoSustainGCD.js?v=084pg35',
  './index.html',
  './manifest.json',
  './css/base.css?v=083game1',
  './css/menu.css',
  './css/charter.css', './css/charter.css?v=084pg35',
  './css/ImportChartMenu.css',
  './css/mobile.css', './css/mobile.css?v=084pg35',
  './css/StageEditor.css',
  './css/ModalesGCD.css',
  './css/EventUpdate.css',
  './css/NoteEvents.css', './css/NoteEvents.css?v=083pg20',
  './js/variables.js',
  './js/audio.js', './js/audio.js?v=084pg42',
  './js/charter.js', './js/charter.js?v=084pg42',
  './js/EditorAcciones.js', './js/EditorAcciones.js?v=084pg35',
  './js/EasingGCD.js',
  './js/EventosGCD.js', './js/EventosGCD.js?v=084pg35',
  './js/AnimateAtlas.js', './js/AnimateAtlas.js?v=083pg13',
  './js/VisualizarPersonajes.js', './js/VisualizarPersonajes.js?v=084pg35',
  './js/Variaciones.js',
  './js/NoteEvents.js', './js/NoteEvents.js?v=083pg20',
  './js/ImportarEventos.js',
  './js/ModoLibre.js', './js/ModoLibre.js?v=083pg20',
  './js/CharteoRapido.js',
  './js/SeleccionDistancia.js',
  './js/Tema.js',
  './js/PantallaCompleta.js',
  './css/TemaClaro.css', './css/TemaClaro.css?v=083pg24',
  './css/CharteoRapido.css',
  './js/PilaNotas.js', './js/PilaNotas.js?v=083pg22',
  './js/ImportChart.js', './js/ImportChart.js?v=084pg42',
  './js/archivador.js',
  './js/menu.js', './js/menu.js?v=084pg42',
  './js/StageEditor.js', './js/StageEditor.js?v=083pg13',
  './js/StageDefaults.js',
  './js/StageEditorV5.js', './js/StageEditorV5.js?v=084pg35',
  './js/StageImportar.js', './js/StageImportar.js?v=084pg35',
  './js/StagePersonajes.js', './js/StagePersonajes.js?v=083pg13',
  './js/StageArchivar.js?v=083t42', './js/StageArchivar.js', './Icons/Stage Editor/IconArchivar.png',
  './js/StageVertical.js',
  './js/AnimationEditor.js',
  './js/AnimationImportar.js', './js/AnimationImportar.js?v=090sx5',
  './js/AnimationR3.js',
  './js/AnimationR4.js', './js/AnimationR5.js', './js/AnimationR6.js', './js/IconosGCD.js?v=083t42', './js/IconosGCD.js', './js/PantallaCarga.js', './js/AnimationVertical.js',
  './css/AnimationEditor.css',
  './js/CameraEditor.js', './js/CameraEditor.js?v=090sx15', './js/CameraHScript.js', './js/CameraScripts.js', './js/CameraScripts.js?v=084pg35', './css/CameraEditor.css?v=083pg25', './css/ShaderEditor.css', './js/ShaderEditor.js', './css/ShaderEditor.css?v=090sx15', './js/ShaderPjDefecto.js?v=090sx6', './js/ShaderEditor.js?v=090sx15', './Shaders/index.json', './Shaders/shaders-bundle.js', './Shaders/shaders-bundle.js?v=090sx2', './Shaders/AngleMask.frag', './Shaders/BlueFade.frag', './Shaders/ColorSwap.frag', './Shaders/DropShadowShader.frag', './Shaders/InverseDots.frag', './Shaders/LeftMaskShader.frag', './Shaders/MultiplyShader.frag', './Shaders/OverlayBlend.frag', './Shaders/PureColor.frag', './Shaders/ScreenWipeShader.frag', './Shaders/SserafimShader.frag', './Shaders/StrokeShader.frag', './Shaders/TextureSwap.frag', './Shaders/WaveShader.frag', './Shaders/adjustColor.frag', './Shaders/building.frag', './Shaders/customBlend.frag', './Shaders/gaussianBlur.frag', './Shaders/grayscale.frag', './Shaders/hsv.frag', './Shaders/mosaic.frag', './Shaders/pixel.frag', './Shaders/puddle.frag', './Shaders/rain.frag', './Shaders/wiggle.frag',  './js/i18n.js', './js/i18n-en.js?v=084pg36', './js/i18n-en.js', './js/i18n-en.js?v=084pg36', './js/i18n-pt.js?v=084pg36', './js/i18n-pt.js', './js/i18n-pt.js?v=084pg36', './css/Idiomas.css', './css/Descargas.css', './js/Descargas.js', './js/TimingGCD.js?v=084pg42', './js/Preview4UI.js?v=084pg35', './css/Preview4.css?v=084pg35', './css/Descargas.css?v=084pg38', './js/Descargas.js?v=084pg41',
  './js/ModalesGCD.js',
  './Icons/GiraTuCel.png',
  './Icons/Credits.png',
  './Icons/ProjectsChartEditor.png',
  './Icons/Config.png',
  './Icons/Chart Editor/Carpeta.png',
  './icon-48.png',
  './icon-96.png',
  './apple-touch-icon.png',
  './favicon.ico',
  './icon-192.png',
  './icon-512.png'
];

// V0.8.2: fotos de Créditos, la marca de Evento de Notas e íconos de Events. Se cachean aparte y
// de forma tolerante: si alguna falta en el servidor, el service worker se
// instala igual.
const OPTIONAL_ASSETS = [
  './Icons/Chart Editor/AudioGuard.PNG',
  './PRM/ImagenPRM1.png',
  './css/GCDUpdate.css', './css/GCDUpdate.css?v=084pg35',
  './css/SquareUI.css',
  './css/membresia.css',
  './js/GCDUpdate.js', './js/GCDUpdate.js?v=084pg35',
  './js/ImagenesASTC.js', './js/ImagenesASTC.js?v=090sx5',
  './js/astc.js',
  './noteassets/blue hold end0000.png',
  './noteassets/blue hold piece0000.png',
  './noteassets/blue0000.png',
  './noteassets/green hold end0000.png',
  './noteassets/green hold piece0000.png',
  './noteassets/green0000.png',
  './noteassets/purple hold end0000.png',
  './noteassets/purple hold piece0000.png',
  './noteassets/purple0000.png',
  './noteassets/red hold end0000.png',
  './noteassets/red hold piece0000.png',
  './noteassets/red0000.png',
  './sounds/Hitsound.mp3',
  './Stage Editor/Assets/data/bf.json',
  './Stage Editor/Assets/data/dad.json',
  './Stage Editor/Assets/data/gf.json',
  './Stage Editor/Assets/characters/bf/Animation.json',
  './Stage Editor/Assets/characters/bf/spritemap1.json',
  './Stage Editor/Assets/characters/bf/spritemap1.png',
  './Stage Editor/Assets/characters/dad/Animation.json',
  './Stage Editor/Assets/characters/dad/spritemap1.json',
  './Stage Editor/Assets/characters/dad/spritemap1.png',
  './Stage Editor/Assets/characters/gf/Animation.json',
  './Stage Editor/Assets/characters/gf/spritemap1.json',
  './Stage Editor/Assets/characters/gf/spritemap1.png',

  './Credits/GamerCB.png',
  './Credits/Edwin.png',
  './Credits/Jeyzel.png',
  './Credits/Deyrox.png', './Credits/Panchito.png', './Credits/Freini.png',
  './noteassets/EventNote.png',
  './eventassets/Default.png',
  './eventassets/FocusCamera.png',
  './eventassets/PlayAnimation.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => Promise.allSettled(CORE_ASSETS.concat(OPTIONAL_ASSETS).map((url) => cache.add(new Request(url, { cache: 'reload' })))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const u = new URL(event.request.url);
  // Descargas GCD: APK / EXE / IPA de /descargas/ (u otros .apk/.exe/.ipa) van directo a la red, sin caché ni precache.
  if (u.pathname.indexOf('/descargas/') !== -1 || /\.(apk|exe|ipa)$/i.test(u.pathname)) return;
  // Carpetas leídas por el APK: nunca pasan por la caché.
  if (u.pathname.indexOf('/__gcd_saf/') !== -1) return;
  // pg30: el Test Song embebido (APK) y los wallpapers/playlist (blob:) nunca pasan por la caché.
  if (u.pathname.indexOf('/testsong/') !== -1) return;
  if (/\/(favicon\.ico|icon-\d+\.png|apple-touch-icon\.png|manifest\.json)$/.test(u.pathname)) {
    event.respondWith(fetch(event.request).catch(() => caches.match(event.request, { ignoreSearch: true })));
    return;
  }
  // pg40: HTML/JS/CSS/JSON con red primero (siempre la versión nueva), caché solo sin conexión.
  if (event.request.mode === 'navigate' || /\.(html|js|css|json)$/i.test(u.pathname) || u.pathname.endsWith('/')) {
    event.respondWith(fetch(event.request, { cache: 'no-cache' }).then((response) => {
      if (response.ok && event.request.url.startsWith(self.location.origin)) {
        const copy = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
      }
      return response;
    }).catch(() => caches.match(event.request, { ignoreSearch: true })));
    return;
  }
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((response) => {
        const copy = response.clone();
        if (response.ok && event.request.url.startsWith(self.location.origin)) {
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return response;
      }).catch(() => cached);
    })
  );
});
