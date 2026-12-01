let fileRawInst = null;
let fileRawV1 = null;
let fileRawV2 = null;
let currentChartData = null;
let audioInst = null;
let audioVoice1 = null;
let audioVoice2 = null;

let buffers = { inst: null, v1: null, v2: null };
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

let isPlaying = false;
let animationFrameId = null;
let ignorarSiguienteScroll = false;
let ignorarScrollHasta = 0; // performance.now() until which programmatic scroll is ignored
 
const alturaCelda = 45;
const FILAS_GUIA_INICIO_GCD = 2; // pasos vacíos al inicio (no se colocan flechas ni se pasa el playhead)
const CARRILES_JUGADOR = [0, 1, 2, 3];
const CARRILES_OPONENTE = [4, 5, 6, 7];
let globalZoomFactor = 0.65;
let notaSeleccionada = null;
let eventoSeleccionado = null;
let eventosSeleccionados = new Set(); // V0.8.2k: multi-selección de eventos (claves "fila" / "fila~n")
let metadataSeleccionada = false;
let dificultadActiva = "normal";

let lastHitTime = -1;
let hitSoundBuffer = null;
let hitSoundAudio = null;
// V0.8.2: volumen del hitsound (slider), aplicado a buffer/HTMLAudio/synth.
let volumenHitsound = 1;
