// TODO LO RELACIONADO CON AUDIO, WAVEFORMS, MUTE Y HITSOUNDS
// V0.8.1: audio WA intacto (no tocar playback/seek).
// V0.8.2: sliders de volumen (Inst / Vocales / Hitsound) aplicados solo via gain/volume.
// Visualizer: mismo reloj Y↔tiempo que flechas (reposicionarScroll / manejarScrollManual).
// HTML only for tracks without a buffer; HTML voice sync ≤ every 300ms (never every rAF).

const AUDIO_DRIFT_MAX_SEC = 0.020; // legacy; HTML fallback uses 80ms
const AUDIO_HTML_SYNC_MS = 300;
const AUDIO_HTML_DRIFT_SEC = 0.080;
const WAVE_PEAKS_PPS = 500; // resolucion objetivo; la real se guarda por pista
const WAVE_PLAY_MIN_MS = 16; // ~60 Hz en play; en pausa se redibuja completo

let wavePeaks = { inst: null, v1: null, v2: null };
let _lastWaveDrawMs = 0;
let _waveBgCss = "";
let _waveBgTheme = "";
let _waveCanvasW = 0;
let _waveCanvasH = 0;
let _lastHtmlVoiceSyncMs = 0;

function mostrarInstWaveGCD() {
    return document.documentElement.classList.contains("gcd-show-wave-inst");
}

/** Compat: ya no hay strip de la canción entera; el canvas es solo el área visible. */
function invalidarWaveStrip() {
    _lastWaveDrawMs = 0;
}

/** Blob URLs creados por crearElementoAudio — revoke en limpiarAudiosExistentes */
let _audioBlobUrls = [];

/** GainNodes: (mute ? 0 : volumen) cuando hay playback WA */
let waGains = { inst: null, v1: null, v2: null };

// V0.8.2: Volumen Música (sliders del panel AUDIO, port de GCD Plus).
// Solo cambia gain/volume: nunca hace seek ni reinicia fuentes, asi que no afecta la sincronia.
const VOLUMENES_LS_KEY = 'gcd-volumenes-v082';
let volumenInst = 0.5; // Instrumental arranca siempre en 50%
let volumenVocales = 1;

function _clampVol(v, fallback) {
    const n = parseFloat(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(1, Math.max(0, n));
}

/** Volumen (0..1) para una pista: inst -> Instrumental, v1/v2 -> Vocales. */
function _volParaKey(key) {
    return key === 'inst' ? volumenInst : volumenVocales;
}

let _waPlay = {
    playing: false,
    songTimeAtStart: 0,
    ctxTimeAtStart: 0,
    pausedSongTime: 0,
    sources: []
};

async function cargarHitsound() {
    const isLocal = window.location.protocol === 'file:';
    if (!isLocal) {
        try {
            const resp = await fetch('sounds/Hitsound.mp3');
            if (resp.ok) {
                const arrayBuf = await resp.arrayBuffer();
                hitSoundBuffer = await audioCtx.decodeAudioData(arrayBuf.slice(0));
                return;
            }
        } catch (e) { }
    }
    hitSoundAudio = new Audio('sounds/Hitsound.mp3');
    hitSoundAudio.preload = 'auto';
}

/** Crea HTMLAudioElement audible (volume 1, unmuted). Trackea blob: URLs. */
function crearElementoAudio(fileOrUrl) {
    const url = (fileOrUrl && typeof fileOrUrl === 'object' && fileOrUrl instanceof Blob)
        ? URL.createObjectURL(fileOrUrl)
        : fileOrUrl;
    if (typeof url === 'string' && url.indexOf('blob:') === 0) {
        _audioBlobUrls.push(url);
    }
    const a = new Audio(url);
    a.preload = 'auto';
    a.volume = 1;
    a.muted = false;
    a.playbackRate = 1;
    return a;
}

/** True si hay al menos un AudioBuffer decodificado → reloj WA. */
function usaWebAudioClock() {
    return !!(buffers && (buffers.inst || buffers.v1 || buffers.v2));
}

function ensureWaGains() {
    if (!audioCtx) return;
    ['inst', 'v1', 'v2'].forEach((key) => {
        if (!waGains[key]) {
            const g = audioCtx.createGain();
            g.gain.value = 1;
            g.connect(audioCtx.destination);
            waGains[key] = g;
        }
    });
}

function stopWaSources() {
    if (!_waPlay.sources || !_waPlay.sources.length) {
        _waPlay.sources = [];
        return;
    }
    for (let i = 0; i < _waPlay.sources.length; i++) {
        const s = _waPlay.sources[i];
        try { s.onended = null; } catch (e) { }
        try { s.stop(); } catch (e) { }
        try { s.disconnect(); } catch (e) { }
    }
    _waPlay.sources = [];
}

function resetWaPlaybackState() {
    stopWaSources();
    _waPlay.playing = false;
    _waPlay.songTimeAtStart = 0;
    _waPlay.ctxTimeAtStart = 0;
    _waPlay.pausedSongTime = 0;
    _lastHtmlVoiceSyncMs = 0;
}

/**
 * Pause HTML for tracks that have a WA buffer (avoid double audio).
 * Do NOT mute/silence tracks that lack a buffer — those may play via HTML.
 */
function pauseHtmlForBufferedTracks() {
    if (buffers && buffers.inst && audioInst) {
        try { audioInst.pause(); } catch (e) { }
    }
    if (buffers && buffers.v1 && audioVoice1) {
        try { audioVoice1.pause(); } catch (e) { }
    }
    if (buffers && buffers.v2 && audioVoice2) {
        try { audioVoice2.pause(); } catch (e) { }
    }
}

/** @deprecated name kept; no longer silences all HTML. */
function silenceHtmlAudioElements() {
    pauseHtmlForBufferedTracks();
}

function syncHtmlAudioCurrentTime(t) {
    if (!Number.isFinite(t)) return;
    const clamped = Math.max(0, t);
    [audioInst, audioVoice1, audioVoice2].forEach((a) => {
        if (!a) return;
        try {
            if (Math.abs(a.currentTime - clamped) > 0.01) a.currentTime = clamped;
        } catch (e) { }
    });
}

/** Seek solo pistas HTML que NO tienen buffer WA (híbrido). */
function syncHtmlFallbackTracksToMaster(t, force) {
    if (!Number.isFinite(t)) return;
    const clamped = Math.max(0, t);
    const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    if (!force && (now - _lastHtmlVoiceSyncMs) < AUDIO_HTML_SYNC_MS) return;
    _lastHtmlVoiceSyncMs = now;

    const pairs = [
        { buf: buffers && buffers.inst, audio: audioInst },
        { buf: buffers && buffers.v1, audio: audioVoice1 },
        { buf: buffers && buffers.v2, audio: audioVoice2 }
    ];
    for (let i = 0; i < pairs.length; i++) {
        const p = pairs[i];
        if (p.buf || !p.audio) continue;
        try {
            if (force || Math.abs(p.audio.currentTime - clamped) > AUDIO_HTML_DRIFT_SEC) {
                p.audio.currentTime = clamped;
            }
        } catch (e) { }
    }
}

/**
 * Tiempo de canción (s) para UI (scroll / playhead / visualizer).
 * WA activo: reloj compartido (Inst+voces arrancan juntos) — NO seek en rAF.
 * HTML: prioriza voces (v1/v2); si no hay, Inst. Criterio Detector.
 */
function getMasterSongTime() {
    if (usaWebAudioClock()) {
        if (_waPlay.playing && audioCtx) {
            const t = _waPlay.songTimeAtStart + (audioCtx.currentTime - _waPlay.ctxTimeAtStart);
            return Math.max(0, t);
        }
        return Math.max(0, _waPlay.pausedSongTime || 0);
    }
    // Inst primero (como cuando las flechas iban bien); voces solo si no hay Inst
    if (audioInst && Number.isFinite(audioInst.currentTime)) return audioInst.currentTime;
    if (audioVoice1 && Number.isFinite(audioVoice1.currentTime)) return audioVoice1.currentTime;
    if (audioVoice2 && Number.isFinite(audioVoice2.currentTime)) return audioVoice2.currentTime;
    return 0;
}

/** Duración maestro: buffers preferidos; fallback HTML. */
function getMasterDuration() {
    let d = 0;
    if (buffers) {
        if (buffers.inst) d = Math.max(d, buffers.inst.duration);
        if (buffers.v1) d = Math.max(d, buffers.v1.duration);
        if (buffers.v2) d = Math.max(d, buffers.v2.duration);
    }
    if (d > 0) return d;
    if (audioInst && Number.isFinite(audioInst.duration) && audioInst.duration > 0) {
        return audioInst.duration;
    }
    if (audioVoice1 && Number.isFinite(audioVoice1.duration) && audioVoice1.duration > 0) return audioVoice1.duration;
    if (audioVoice2 && Number.isFinite(audioVoice2.duration) && audioVoice2.duration > 0) return audioVoice2.duration;
    return 0;
}

function _muteGainForKey(key) {
    const muteInst = document.getElementById("mute-inst");
    const muteEnemy = document.getElementById("mute-enemy");
    const mutePlayer = document.getElementById("mute-player");
    if (key === 'inst') return !!(muteInst && muteInst.checked);
    if (key === 'v1') return !!(mutePlayer && mutePlayer.checked);
    if (key === 'v2') return !!(muteEnemy && muteEnemy.checked);
    return false;
}

function _startOneWaSource(key, buffer, when, offsetSec) {
    if (!buffer || !audioCtx) return null;
    const remaining = buffer.duration - offsetSec;
    if (remaining <= 0.001) return null;
    ensureWaGains();
    const src = audioCtx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = 1;
    const gain = waGains[key];
    if (gain) {
        gain.gain.value = _muteGainForKey(key) ? 0 : _volParaKey(key);
        src.connect(gain);
    } else {
        src.connect(audioCtx.destination);
    }
    try {
        src.start(when, Math.max(0, offsetSec));
    } catch (e) {
        try { src.disconnect(); } catch (e2) { }
        return null;
    }
    _waPlay.sources.push(src);
    return src;
}

/**
 * Arranca BufferSources para pistas con buffer; HTML unmuted solo si no hay buffer.
 * Mismo `when` + `offset` para todos los WA.
 */
function startWaPlayback(offsetSec) {
    const t = Math.max(0, Number(offsetSec) || 0);
    fijarVolumenPistas();

    if (!usaWebAudioClock()) {
        // Fallback HTML puro
        sincronizarPistasAudio(t);
        const list = [audioInst, audioVoice1, audioVoice2].filter(Boolean);
        list.forEach((a) => { try { a.playbackRate = 1; } catch (e) { } });
        if (typeof aplicarMuteEstadosUI === 'function') aplicarMuteEstadosUI();
        Promise.allSettled(list.map((a) => a.play()));
        _waPlay.playing = false;
        _waPlay.pausedSongTime = t;
        _lastHtmlVoiceSyncMs = 0;
        return list.length > 0;
    }

    if (audioCtx.state === 'suspended') {
        try { audioCtx.resume(); } catch (e) { }
    }

    stopWaSources();
    ensureWaGains();
    aplicarMuteEstadosUI();

    const when = audioCtx.currentTime + 0.03;
    _waPlay.songTimeAtStart = t;
    _waPlay.ctxTimeAtStart = when;
    _waPlay.pausedSongTime = t;
    _waPlay.playing = true;

    if (buffers.inst) _startOneWaSource('inst', buffers.inst, when, t);
    if (buffers.v1) _startOneWaSource('v1', buffers.v1, when, t);
    if (buffers.v2) _startOneWaSource('v2', buffers.v2, when, t);

    // HTML: pausar pistas con buffer; reproducir solo las que no tienen buffer
    pauseHtmlForBufferedTracks();
    const htmlFallbacks = [];
    if (!buffers.inst && audioInst) htmlFallbacks.push(audioInst);
    if (!buffers.v1 && audioVoice1) htmlFallbacks.push(audioVoice1);
    if (!buffers.v2 && audioVoice2) htmlFallbacks.push(audioVoice2);
    htmlFallbacks.forEach((a) => {
        try {
            a.playbackRate = 1;
            a.currentTime = t;
        } catch (e) { }
    });
    if (typeof aplicarMuteEstadosUI === 'function') aplicarMuteEstadosUI();
    Promise.allSettled(htmlFallbacks.map((a) => a.play()));
    _lastHtmlVoiceSyncMs = 0;

    return _waPlay.sources.length > 0 || htmlFallbacks.length > 0;
}

function pauseWaPlayback() {
    const t = getMasterSongTime();
    stopWaSources();
    _waPlay.playing = false;
    _waPlay.pausedSongTime = Math.max(0, t);

    if (audioInst) try { audioInst.pause(); } catch (e) { }
    if (audioVoice1) try { audioVoice1.pause(); } catch (e) { }
    if (audioVoice2) try { audioVoice2.pause(); } catch (e) { }

    // Alinear HTML al tiempo pausado (sin hard-seek agresivo en rAF)
    syncHtmlAudioCurrentTime(_waPlay.pausedSongTime);
    return _waPlay.pausedSongTime;
}

function seekWaPlayback(t) {
    const dur = getMasterDuration();
    let time = Math.max(0, Number(t) || 0);
    if (dur > 0 && time > dur) time = dur;
    _waPlay.pausedSongTime = time;

    if (_waPlay.playing && usaWebAudioClock()) {
        // Restart WA at new offset
        stopWaSources();
        _waPlay.playing = false;
        startWaPlayback(time);
    } else {
        syncHtmlAudioCurrentTime(time);
        if (usaWebAudioClock()) {
            // keep pausedSongTime; HTML fallback tracks aligned
            syncHtmlFallbackTracksToMaster(time, true);
        }
    }
    return time;
}

/** playbackRate 1; volumen (sliders) + mute vía GainNode (WA) y/o HTMLAudio en aplicarMuteEstadosUI. */
function fijarVolumenPistas() {
    if (audioInst) { audioInst.playbackRate = 1; }
    if (audioVoice1) { audioVoice1.playbackRate = 1; }
    if (audioVoice2) { audioVoice2.playbackRate = 1; }
    aplicarMuteEstadosUI();
}

async function decodeAudioFile(file) {
    if (!file) return null;
    try {
        const arrayBuf = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(reader.error);
            reader.readAsArrayBuffer(file);
        });
        // slice(0) evita detach del ArrayBuffer en algunos browsers tras decodeAudioData
        const copy = arrayBuf.slice(0);
        return await audioCtx.decodeAudioData(copy);
    } catch (e) {
        console.error("No se pudo decodificar el archivo de audio", e);
        alert("Advertencia: El navegador bloqueó la generación de la forma de onda de " + file.name + ". La música sonará, pero la onda no se dibujará.");
        return null;
    }
}

function rebuildWavePeaksForKey(key, buffer) {
    if (!buffer) {
        wavePeaks[key] = null;
        return;
    }
    // Max entre canales (voces stereo a menudo viven en L o R)
    const nCh = buffer.numberOfChannels || 1;
    const channels = [];
    for (let c = 0; c < nCh; c++) channels.push(buffer.getChannelData(c));
    const len = channels[0].length;
    const samplesPerPeak = Math.max(1, Math.round(buffer.sampleRate / WAVE_PEAKS_PPS));
    const n = Math.ceil(len / samplesPerPeak);
    const peaks = new Float32Array(n);
    let peakMax = 0;
    for (let i = 0; i < n; i++) {
        let maxAmp = 0;
        const start = i * samplesPerPeak;
        const end = Math.min(len, start + samplesPerPeak);
        for (let j = start; j < end; j++) {
            for (let c = 0; c < nCh; c++) {
                const abs = Math.abs(channels[c][j]);
                if (abs > maxAmp) maxAmp = abs;
            }
        }
        peaks[i] = maxAmp;
        if (maxAmp > peakMax) peakMax = maxAmp;
    }
    // Voces bajas: subir un poco para que se vean al chartar (sin inventar ruido)
    if (peakMax > 0.001 && peakMax < 0.45) {
        const boost = 0.85 / peakMax;
        for (let i = 0; i < n; i++) peaks[i] *= boost;
    }
    // pps REAL (sampleRate / samplesPerPeak). Antes se guardaba 280 fijo aunque el real era
    // ~280.9 (44.1k) o ~280.7 (48k), y la onda se iba corriendo cada vez mas con la cancion.
    wavePeaks[key] = { peaks, duration: buffer.duration, pps: buffer.sampleRate / samplesPerPeak };
}

/** Llamar tras cargar/decodificar buffers (inst/v1/v2) — solo waveforms. */
function reconstruirCacheWaveforms() {
    // Limpiar picos viejos para que el visualizer refleje LOS audios recien cargados
    wavePeaks = { inst: null, v1: null, v2: null };
    rebuildWavePeaksForKey('inst', buffers.inst);
    rebuildWavePeaksForKey('v1', buffers.v1);
    rebuildWavePeaksForKey('v2', buffers.v2);
    _lastWaveDrawMs = 0;
    invalidarWaveStrip();
}

function limpiarAudiosExistentes() {
    resetWaPlaybackState();
    if (audioInst) { try { audioInst.pause(); } catch (e) { } audioInst.removeAttribute('src'); audioInst = null; }
    if (audioVoice1) { try { audioVoice1.pause(); } catch (e) { } audioVoice1.removeAttribute('src'); audioVoice1 = null; }
    if (audioVoice2) { try { audioVoice2.pause(); } catch (e) { } audioVoice2.removeAttribute('src'); audioVoice2 = null; }

    if (_audioBlobUrls && _audioBlobUrls.length) {
        for (let i = 0; i < _audioBlobUrls.length; i++) {
            try { URL.revokeObjectURL(_audioBlobUrls[i]); } catch (e) { }
        }
        _audioBlobUrls = [];
    }

    buffers = { inst: null, v1: null, v2: null };
    wavePeaks = { inst: null, v1: null, v2: null };
    isPlaying = false;
    lastHitTime = -1;
    deseleccionarNotaActual();
    cancelAnimationFrame(animationFrameId);

    const canvas = document.getElementById('wave-canvas');
    if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
        _waveCanvasW = 0;
        _waveCanvasH = 0;
        invalidarWaveStrip();
    }

    const lblP = document.getElementById("track-player-label");
    const lblE = document.getElementById("track-enemy-label");
    if (lblP) lblP.innerText = "No Player Voice";
    if (lblE) lblE.innerText = "No Enemy Voice";
}

function peakAmpAt(peakData, timeSec) {
    if (!peakData || timeSec < 0 || timeSec >= peakData.duration) return 0;
    const idx = Math.min(peakData.peaks.length - 1, Math.max(0, Math.floor(timeSec * peakData.pps)));
    return peakData.peaks[idx] || 0;
}

/**
 * Misma conversión scroll↔tiempo que reposicionarScroll / manejarScrollManual / flechas.
 * stepDuration = (60/bpm)/4 ; scrollTop = step * alturaCelda * zoom
 */
function stepDurationChart() {
    if (!currentChartData || !currentChartData.bpm) return 0.1;
    return (60 / currentChartData.bpm) / 4;
}

function tiempoAStepGCD(tSec) {
    const t = Math.max(0, Number(tSec) || 0);
    if (typeof currentChartData !== "undefined" && currentChartData &&
        Array.isArray(currentChartData.timeChanges) && currentChartData.timeChanges.length &&
        typeof msABeatTimingGCD === "function") {
        const beats = msABeatTimingGCD(t * 1000);
        if (Number.isFinite(beats)) return Math.max(0, beats * 4);
    }
    const bpm = (typeof currentChartData !== "undefined" && currentChartData && currentChartData.bpm > 0)
        ? currentChartData.bpm : 100;
    return t / ((60 / bpm) / 4);
}

function stepATiempoGCD(step) {
    const s = Number(step) || 0;
    if (typeof currentChartData !== "undefined" && currentChartData &&
        Array.isArray(currentChartData.timeChanges) && currentChartData.timeChanges.length &&
        typeof beatAMsTimingGCD === "function") {
        const ms = beatAMsTimingGCD(s / 4);
        if (Number.isFinite(ms)) return Math.max(0, ms / 1000);
    }
    const bpm = (typeof currentChartData !== "undefined" && currentChartData && currentChartData.bpm > 0)
        ? currentChartData.bpm : 100;
    return s * ((60 / bpm) / 4);
}

function tiempoCancionDesdeScrollTop(scrollTop) {
    const z = (typeof globalZoomFactor === 'number' && globalZoomFactor > 0) ? globalZoomFactor : 1;
    const cell = (typeof alturaCelda === 'number' && alturaCelda > 0) ? alturaCelda : 40;
    const step = (Number(scrollTop) || 0) / z / cell;
    if (typeof stepATiempoGCD === "function") return stepATiempoGCD(step);
    const stepDuration = stepDurationChart();
    return step * stepDuration;
}

/**
 * Tiempo en la linea cyan: mismo reloj que scroll/flechas (getMasterSongTime = voces→Inst).
 * Solo UI; no seek de audio aqui.
 */
function centerTimeParaVisualizer(workspace, exactTime) {
    if (exactTime != null && Number.isFinite(Number(exactTime))) {
        return Math.max(0, Number(exactTime));
    }
    const playing = (typeof isPlaying !== 'undefined' && isPlaying);
    if (playing && typeof getMasterSongTime === 'function') {
        return Math.max(0, getMasterSongTime());
    }
    return Math.max(0, tiempoCancionDesdeScrollTop(workspace ? workspace.scrollTop : 0));
}

/**
 * Voces por lado, como antes de pg18. Inst solo si Vista > Instrumental está activo.
 * El canvas cubre únicamente el área visible (no toda la canción).
 */
function actualizarWaveforms(exactTime = null, force = false) {
    const canvas = document.getElementById("wave-canvas");
    const workspace = document.getElementById("scroll-workspace");
    if (!canvas || !currentChartData || !workspace) return;
    if (workspace.clientHeight === 0) return;

    if (typeof pinCapasViewportGCD === "function") pinCapasViewportGCD(workspace);
    else canvas.style.top = (workspace.scrollTop || 0) + "px";

    if (document.documentElement.classList.contains("gcd-hide-waveforms")) {
        if (canvas.width || canvas.height) {
            canvas.width = 0;
            canvas.height = 0;
            _waveCanvasW = 0;
            _waveCanvasH = 0;
        }
        return;
    }

    const now = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
    if (!force && typeof isPlaying !== "undefined" && isPlaying && (now - _lastWaveDrawMs) < WAVE_PLAY_MIN_MS) {
        return;
    }
    _lastWaveDrawMs = now;

    const targetW = Math.max(1, Math.round(8 * alturaCelda * globalZoomFactor));
    const targetH = Math.max(1, workspace.clientHeight);
    if (canvas.width !== targetW || canvas.height !== targetH || _waveCanvasW !== targetW || _waveCanvasH !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
        canvas.style.width = targetW + "px";
        canvas.style.height = targetH + "px";
        _waveCanvasW = targetW;
        _waveCanvasH = targetH;
    }
    // pg29: onda antigua (GCD-082 / Antiguo Chart Editor): barras horizontales
    // pixeladas/escalonadas, centradas y simétricas en cada mitad, SIN tapar la grilla.
    const ctx = canvas.getContext("2d", { alpha: true });
    const W = canvas.width, H = canvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const filasGuia = (typeof FILAS_GUIA_INICIO_GCD === "number") ? FILAS_GUIA_INICIO_GCD : 2;
    const scrollY = (typeof scrollLogicoGCD === "function") ? scrollLogicoGCD() : (workspace.scrollTop || 0);
    const scaledGridHeight = (currentChartData.totalRows + filasGuia) * alturaCelda * globalZoomFactor;
    const gridYTop = (H / 2 - filasGuia * alturaCelda * globalZoomFactor) - scrollY;
    const gridYBottom = gridYTop + scaledGridHeight;

    const selEnemy = document.getElementById("wave-select-enemy");
    const selPlayer = document.getElementById("wave-select-player");
    if (!selEnemy || !selPlayer) return;

    const valEnemy = selEnemy.value;
    const valPlayer = selPlayer.value;
    const showInst = mostrarInstWaveGCD();

    if ((valEnemy !== "none" && valEnemy !== "inst" && buffers[valEnemy] && !wavePeaks[valEnemy]) ||
        (valPlayer !== "none" && valPlayer !== "inst" && buffers[valPlayer] && !wavePeaks[valPlayer]) ||
        (showInst && buffers.inst && !wavePeaks.inst) ||
        (showInst && (valEnemy === "inst" || valPlayer === "inst") && buffers.inst && !wavePeaks.inst)) {
        reconstruirCacheWaveforms();
    }

    function picosDe(val) {
        if (!val || val === "none") return null;
        if (val === "inst" && !showInst) return null;
        return wavePeaks[val] || null;
    }
    const pEnemy = picosDe(valEnemy);
    const pPlayer = picosDe(valPlayer);
    const pInst = (showInst && wavePeaks.inst) ? wavePeaks.inst : null;
    if (!pEnemy && !pPlayer && !pInst) return;

    const stepDuration = stepDurationChart();
    const centerTime = centerTimeParaVisualizer(workspace, exactTime);
    const pxPerSec = (alturaCelda * globalZoomFactor) / stepDuration;
    const usaTimingWave = Array.isArray(currentChartData.timeChanges) && currentChartData.timeChanges.length > 1
        && typeof tiempoAStepGCD === "function" && typeof stepATiempoGCD === "function";
    const stepCentroWave = usaTimingWave ? tiempoAStepGCD(centerTime) : 0;
    const pxPorStepWave = alturaCelda * globalZoomFactor;

    // Estilo antiguo: resolución 1–2 px (bloques escalonados / pixelados).
    const playing = (typeof isPlaying !== "undefined" && isPlaying);
    let resolution = playing ? 2 : 1;
    if (currentChartData.bpm >= 200 || globalZoomFactor >= 0.9) {
        resolution = Math.max(resolution, playing ? 3 : 2);
    }
    if (currentChartData.bpm >= 280) {
        resolution = Math.max(resolution, playing ? 4 : 2);
    }
    const halfW = W / 2;

    for (let y = 0; y < H; y += resolution) {
        if (y < gridYTop || y > gridYBottom) continue;
        let timeAtY = centerTime + ((y - H / 2) / pxPerSec);
        if (usaTimingWave) {
            const stepAtY = stepCentroWave + ((y - H / 2) / pxPorStepWave);
            timeAtY = stepATiempoGCD(stepAtY);
        }
        if (timeAtY < 0) continue;

        if (pInst) {
            const amp = peakAmpAt(pInst, timeAtY);
            if (amp > 0.001) {
                const barWidth = amp * halfW * 0.95;
                ctx.fillStyle = "rgba(200, 200, 220, 0.45)";
                ctx.fillRect((halfW - barWidth) / 2, y, barWidth, resolution);
                ctx.fillRect(halfW + (halfW - barWidth) / 2, y, barWidth, resolution);
            }
        }
        if (pEnemy && pEnemy !== pInst) {
            const amp = peakAmpAt(pEnemy, timeAtY);
            if (amp > 0.001) {
                const barWidth = amp * halfW * 0.95;
                ctx.fillStyle = "rgba(255, 91, 132, 0.7)";
                ctx.fillRect((halfW - barWidth) / 2, y, barWidth, resolution);
            }
        }
        if (pPlayer && pPlayer !== pInst) {
            const amp = peakAmpAt(pPlayer, timeAtY);
            if (amp > 0.001) {
                const barWidth = amp * halfW * 0.95;
                ctx.fillStyle = "rgba(91, 132, 255, 0.7)";
                ctx.fillRect(halfW + (halfW - barWidth) / 2, y, barWidth, resolution);
            }
        }
    }
}

function playHitsound() {
    if (!audioCtx) return;
    if (!(volumenHitsound > 0)) return; // slider Hitsound en 0
    if (audioCtx.state === "suspended") audioCtx.resume();
    if (hitSoundBuffer) {
        const source = audioCtx.createBufferSource();
        source.buffer = hitSoundBuffer;
        const gain = audioCtx.createGain();
        gain.gain.value = volumenHitsound;
        source.connect(gain);
        gain.connect(audioCtx.destination);
        source.onended = () => { try { source.disconnect(); gain.disconnect(); } catch (e) { } };
        source.start(0);
    } else if (hitSoundAudio) {
        try {
            const a = hitSoundAudio.cloneNode();
            a.volume = volumenHitsound;
            a.play().catch(() => synthHitsound());
        } catch (e) { synthHitsound(); }
    } else {
        synthHitsound();
    }
}

function synthHitsound() {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.type = "sine";
    osc.frequency.setValueAtTime(1200, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(100, audioCtx.currentTime + 0.05);
    gain.gain.setValueAtTime(Math.max(0.001, 0.6 * volumenHitsound), audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.05);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.05);
}

function _mostrarVolumen(idValor, vol) {
    const el = document.getElementById(idValor);
    if (el) el.textContent = Math.round(vol * 100) + '%';
}

function _guardarVolumenes() {
    try {
        localStorage.setItem(VOLUMENES_LS_KEY, JSON.stringify({
            inst: volumenInst, vocales: volumenVocales, hitsound: volumenHitsound
        }));
    } catch (e) { }
}

/** Slider "Instrumental": solo cambia el gain/volume del Inst (sin seek). */
function actualizarVolumenCancion(vol) {
    volumenInst = _clampVol(vol, volumenInst);
    _mostrarVolumen('song-volume-value', volumenInst);
    aplicarMuteEstadosUI();
    _guardarVolumenes();
}

/** Slider "Vocales": volumen de las dos voces (v1 = player, v2 = enemy). */
function actualizarVolumenVocales(vol) {
    volumenVocales = _clampVol(vol, volumenVocales);
    _mostrarVolumen('vocals-volume-value', volumenVocales);
    aplicarMuteEstadosUI();
    _guardarVolumenes();
}

/** Slider "Hitsound": se aplica en playHitsound/synthHitsound. */
function actualizarVolumenHitsound(vol) {
    volumenHitsound = _clampVol(vol, volumenHitsound);
    _mostrarVolumen('hitsound-volume-value', volumenHitsound);
    _guardarVolumenes();
}

/** Restaura los sliders guardados (localStorage) al cargar la página. */
function restaurarVolumenesGuardados() {
    let data = null;
    try { data = JSON.parse(localStorage.getItem(VOLUMENES_LS_KEY) || 'null'); } catch (e) { data = null; }
    if (data && typeof data === 'object') {
        // Instrumental NO se restaura: siempre arranca en 50%
        volumenVocales = _clampVol(data.vocales, 1);
        volumenHitsound = _clampVol(data.hitsound, 1);
    }
    const pares = [
        ['song-volume-slider', 'song-volume-value', volumenInst],
        ['vocals-volume-slider', 'vocals-volume-value', volumenVocales],
        ['hitsound-volume-slider', 'hitsound-volume-value', volumenHitsound]
    ];
    pares.forEach(([idSlider, idValor, vol]) => {
        const sl = document.getElementById(idSlider);
        if (sl) sl.value = String(vol);
        _mostrarVolumen(idValor, vol);
    });
}

/** Mute: GainNode (0 | volumen) si WA; HTMLAudio.muted siempre. */
function toggleMute(track, isMuted) {
    const muted = !!isMuted;
    if (track === "inst") {
        if (audioInst) audioInst.muted = muted;
        if (waGains.inst) waGains.inst.gain.value = muted ? 0 : volumenInst;
    }
    if (track === "v1") {
        if (audioVoice1) audioVoice1.muted = muted;
        if (waGains.v1) waGains.v1.gain.value = muted ? 0 : volumenVocales;
    }
    if (track === "v2") {
        if (audioVoice2) audioVoice2.muted = muted;
        if (waGains.v2) waGains.v2.gain.value = muted ? 0 : volumenVocales;
    }
}

function aplicarMuteEstadosUI() {
    const muteInst = document.getElementById("mute-inst");
    const muteEnemy = document.getElementById("mute-enemy");
    const mutePlayer = document.getElementById("mute-player");
    const mInst = !!(muteInst && muteInst.checked);
    const mV1 = !!(mutePlayer && mutePlayer.checked);
    const mV2 = !!(muteEnemy && muteEnemy.checked);

    if (audioInst) {
        audioInst.volume = volumenInst;
        audioInst.muted = mInst;
    }
    if (audioVoice1) {
        audioVoice1.volume = volumenVocales;
        audioVoice1.muted = mV1;
    }
    if (audioVoice2) {
        audioVoice2.volume = volumenVocales;
        audioVoice2.muted = mV2;
    }
    ensureWaGains();
    if (waGains.inst) waGains.inst.gain.value = mInst ? 0 : volumenInst;
    if (waGains.v1) waGains.v1.gain.value = mV1 ? 0 : volumenVocales;
    if (waGains.v2) waGains.v2.gain.value = mV2 ? 0 : volumenVocales;
}

/**
 * Sync HTML voices al master.
 * - Con WA activo: solo pistas HTML sin buffer, ≤ cada 300ms, umbral 80ms.
 * - Sin buffers: Inst+voces HTML, ≤ cada 300ms, umbral 80ms (nunca cada rAF).
 * umbral 0 fuerza seek (play/pause/seek explícitos).
 */
function sincronizarVocesAlMaster(tiempoMaster, umbral) {
    if (!Number.isFinite(tiempoMaster)) return;
    const t = Math.max(0, tiempoMaster);
    const force = (umbral === 0);

    if (usaWebAudioClock()) {
        syncHtmlFallbackTracksToMaster(t, force);
        return;
    }

    // HTML-only fallback: throttle 300ms, drift 80ms (unless force)
    const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    if (!force && (now - _lastHtmlVoiceSyncMs) < AUDIO_HTML_SYNC_MS) return;
    _lastHtmlVoiceSyncMs = now;
    const thr = force ? 0 : (umbral != null ? umbral : AUDIO_HTML_DRIFT_SEC);

    if (audioVoice1) {
        try {
            if (thr === 0 || Math.abs(audioVoice1.currentTime - t) > thr) {
                audioVoice1.currentTime = t;
            }
        } catch (e) { }
    }
    if (audioVoice2) {
        try {
            if (thr === 0 || Math.abs(audioVoice2.currentTime - t) > thr) {
                audioVoice2.currentTime = t;
            }
        } catch (e) { }
    }
}

/**
 * Seek de Inst + voces (HTML) y/o restart WA al mismo tiempo.
 */
function sincronizarPistasAudio(tiempo) {
    if (!Number.isFinite(tiempo)) return;
    const t = Math.max(0, tiempo);
    const dur = getMasterDuration();
    const clamped = (dur > 0 && t > dur) ? dur : t;

    if (usaWebAudioClock()) {
        if (_waPlay.playing) {
            seekWaPlayback(clamped);
        } else {
            _waPlay.pausedSongTime = clamped;
            syncHtmlAudioCurrentTime(clamped);
        }
        return;
    }

    if (audioInst) {
        try { audioInst.currentTime = clamped; } catch (e) { }
    }
    if (audioVoice1) {
        try { audioVoice1.currentTime = clamped; } catch (e) { }
    }
    if (audioVoice2) {
        try { audioVoice2.currentTime = clamped; } catch (e) { }
    }
    _waPlay.pausedSongTime = clamped;
}

/** Tras cambiar grilla/BPM/zoom: reloj master + re-scroll + wave. */
function resyncTrasCambioGrilla() {
    if (!currentChartData) return;
    const t = getMasterSongTime();
    if (typeof actualizarAlturaScroll === 'function') actualizarAlturaScroll();
    sincronizarPistasAudio(t);
    if (typeof reposicionarScroll === 'function') {
        reposicionarScroll(true);
    } else if (typeof actualizarWaveforms === 'function') {
        actualizarWaveforms(t, true);
    }
}

function hayAudioCargado() {
    return !!(audioInst || audioVoice1 || audioVoice2 ||
        (buffers && (buffers.inst || buffers.v1 || buffers.v2)));
}

/**
 * Selectores de waveform: cada lado segun el audio cargado
 * (enemy→v2, player→v1; si falta esa voz → Inst).
 */

/** Tras cargar Inst/voces: picos + selectores + redibujo (NO toca playback). */
function refrescarWaveformsTrasCarga() {
    try {
        if (typeof recalcularLargoChartDesdeAudioGCD === "function") recalcularLargoChartDesdeAudioGCD();
        if (typeof reconstruirCacheWaveforms === 'function') reconstruirCacheWaveforms();
        if (typeof autoAjustarSelectoresDeWaveform === 'function') {
            const hayVoces = !!(buffers && (buffers.v1 || buffers.v2)) || !!(typeof audioVoice1 !== 'undefined' && audioVoice1) || !!(typeof audioVoice2 !== 'undefined' && audioVoice2);
            autoAjustarSelectoresDeWaveform(hayVoces);
        }
        const draw = () => {
            if (typeof actualizarAlturaScroll === 'function') actualizarAlturaScroll();
            if (typeof actualizarWaveforms === 'function') actualizarWaveforms(null, true);
        };
        draw();
        setTimeout(draw, 50);
        setTimeout(draw, 200);
        setTimeout(draw, 500);
        requestAnimationFrame(draw);
    } catch (e) {
        console.warn('[waveforms]', e);
    }
}

// pg27: al activar / quitar el fondo propio se recrea el canvas (el contexto cambia de alpha).
window.gcdReiniciarCanvasWave = function () {
    const viejo = document.getElementById("wave-canvas");
    if (!viejo || !viejo.parentNode) return;
    const nuevo = viejo.cloneNode(false);
    nuevo.removeAttribute("width");
    nuevo.removeAttribute("height");
    viejo.parentNode.replaceChild(nuevo, viejo);
    try { _waveCanvasW = 0; _waveCanvasH = 0; } catch (e) { }
    if (typeof actualizarWaveforms === "function") actualizarWaveforms(null, true);
};

function autoAjustarSelectoresDeWaveform(_tieneVoces) {
    const selE = document.getElementById('wave-select-enemy');
    const selP = document.getElementById('wave-select-player');
    if (!selE || !selP) return;
    const hayV1 = !!(buffers && buffers.v1) || !!audioVoice1;
    const hayV2 = !!(buffers && buffers.v2) || !!audioVoice2;
    // pg27: el Instrumental ya no está en estos selectores (se activa desde Vista).
    selE.value = hayV2 ? 'v2' : 'none';
    selP.value = hayV1 ? 'v1' : 'none';
    try {
        selE.dispatchEvent(new Event('change', { bubbles: true }));
        selP.dispatchEvent(new Event('change', { bubbles: true }));
    } catch (e) { }
}

try {
    window.autoAjustarSelectoresDeWaveform = autoAjustarSelectoresDeWaveform;
    window._autoAjustarSelectoresDeWaveformAudio = autoAjustarSelectoresDeWaveform;
    window.refrescarWaveformsTrasCarga = refrescarWaveformsTrasCarga;
    window.centerTimeParaVisualizer = centerTimeParaVisualizer;
    window.tiempoCancionDesdeScrollTop = tiempoCancionDesdeScrollTop;
    window.usaWebAudioClock = usaWebAudioClock;
    window.getMasterSongTime = getMasterSongTime;
    window.getMasterDuration = getMasterDuration;
    window.startWaPlayback = startWaPlayback;
    window.pauseWaPlayback = pauseWaPlayback;
    window.seekWaPlayback = seekWaPlayback;
    window.actualizarVolumenCancion = actualizarVolumenCancion;
    window.actualizarVolumenVocales = actualizarVolumenVocales;
    window.actualizarVolumenHitsound = actualizarVolumenHitsound;
} catch (e) { }

try { restaurarVolumenesGuardados(); } catch (e) { }

(function gcdWavePrefPreview4() {
    if (window.__gcdWavePref) return; window.__gcdWavePref = true;
    document.addEventListener("change", (e) => {
        if (!e.target || (e.target.id !== "wave-select-enemy" && e.target.id !== "wave-select-player")) return;
        try { gcdGuardarWavePref(); } catch (err) {}
    });
    document.addEventListener("DOMContentLoaded", () => { try { gcdRestaurarWavePref(); } catch (err) {} });
    if (document.readyState !== "loading") try { gcdRestaurarWavePref(); } catch (err) {}
})();
