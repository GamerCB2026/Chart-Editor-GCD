/* CameraScripts.js — ejecuta los .hxc/.hx importados en la vista previa del Camera Editor
   (Stage / Song / Module / SongEvent) con HX (CameraHScript.js). Simulación determinista:
   al retroceder se reinicia y se avanza en pasos fijos con un aleatorio con semilla. */
"use strict";
const ceScr = (() => {
    const S = { textos: [], scripts: [], insts: [], props: new Map(), t: -1, beat: -1, step: -1, seed: 1, ok: false, notas: new Set(), anim: {}, evIdx: 0 };
    const rnd = () => { S.seed = (S.seed * 1664525 + 1013904223) >>> 0; return S.seed / 4294967296; };
    const rInt = (a, b) => Math.floor(a + rnd() * (b - a + 1));
    const nota = (t) => { if (S.notas.size < 80) S.notas.add(t); };
    const sig = () => { const fs = []; return { __host: "FlxSignal", __open: true, add: (f) => { if (typeof f === "function") fs.push(f); }, addOnce: (f) => { if (typeof f === "function") fs.push(f); }, remove: (f) => { const i = fs.indexOf(f); if (i >= 0) fs.splice(i, 1); }, removeAll: () => { fs.length = 0; }, dispatch: (...a) => fs.slice().forEach((f) => { try { f(...a); } catch (e) { nota("callback: " + e.message); } }) }; };
    const animInfo = (pj, n, pr) => (pj && pj.anims && pj.anims[n]) || (!pj && pr && (pr.animations || []).some((a) => a.name === n) ? { frames: { length: 24 }, fps: 24, loop: !!(pr.animations.find((a) => a.name === n) || {}).looped, _sup: true } : null);
    // objeto de prop (FunkinSprite / Bopper) que ven los scripts
    function hacerProp(p) {
        const pr = p.pr, po = pr.position || [0, 0];
        const o = { __host: "FunkinSprite", __open: true, x: po[0], y: po[1], alpha: pr.alpha ?? 1, angle: pr.angle ?? 0, angularVelocity: 0, visible: true, alive: true, exists: true, active: true, flipX: !!pr.flipX, shader: null, zIndex: pr.zIndex ?? 0,
            scale: { __host: "FlxPoint", __open: true, x: 1, y: 1, set(a, b) { this.x = a; this.y = b ?? a; } }, scrollFactor: { __host: "FlxPoint", __open: true, x: (pr.scroll || [1, 1])[0], y: (pr.scroll || [1, 1])[1], set(a, b) { this.x = a; this.y = b ?? a; } },
            velocity: { __host: "FlxPoint", __open: true, x: 0, y: 0, set(a, b) { this.x = a; this.y = b ?? a; } } };
        const st = { name: null, t0: 0, paused: false, pt: 0, fin: false, rev: false };
        o.__st = st; o.__p = p;
        const play = (n, force) => { const a = animInfo(p.pj, n, pr); if (!a) { nota(`prop ${pr.name}: animación "${n}" no existe`); return; } if (!force && st.name === n && !st.fin) return; st.name = n; st.t0 = S.t; st.paused = false; st.fin = false; };
        const anim = { __host: "FlxAnimationController", __open: true, onFinish: sig(), finishCallback: null, play: (n, force) => play(n, force), pause: () => { if (!st.paused) { st.paused = true; st.pt = S.t; } }, resume: () => { if (st.paused) { st.t0 += S.t - st.pt; st.paused = false; } },
            stop: () => { st.paused = true; st.pt = S.t; }, finish: () => { st.fin = true; }, exists: (n) => !!animInfo(p.pj, n), getByName: (n) => animInfo(p.pj, n) || null,
            get name() { return st.name; }, get finished() { return st.fin; }, get curAnim() { return st.name ? { name: st.name, finished: st.fin, paused: st.paused, curFrame: 0 } : null }, set curAnim(v) {} };
        anim.callback = null; o.animation = anim;
        o.playAnimation = (n, restart, ignore) => play(n, restart); o.getCurrentAnimation = () => st.name || ""; o.isAnimationFinished = () => st.fin; o.hasAnimation = (n) => !!animInfo(p.pj, n);
        o.kill = () => { o.alive = false; o.exists = false; }; o.revive = () => { o.alive = true; o.exists = true; }; o.destroy = o.kill;
        o.setPosition = (x, y) => { o.x = x ?? o.x; o.y = y ?? o.y; }; o.screenCenter = () => {}; o.updateHitbox = () => {}; o.setGraphicSize = () => {}; o.dance = (f) => { if (p.pj) { if (animInfo(p.pj, "idle")) play("idle", true); else { o.__dl = !o.__dl; play(o.__dl ? "danceLeft" : "danceRight", true); } } };
        o.makeGraphic = () => o; o.loadGraphic = () => o; o.color = 0xFFFFFF; o.blend = null; o.antialiasing = true; o.width = p.img ? p.img.width : 100; o.height = p.img ? p.img.height : 100;
        if (p.pj) { const a0 = pr.startingAnimation && animInfo(p.pj, pr.startingAnimation) ? pr.startingAnimation : (animInfo(p.pj, "idle") ? "idle" : Object.keys(p.pj.anims)[0]); st.name = a0; st.t0 = 0; }
        return o;
    }
    // personajes
    function hacerPj(k) {
        return { __host: "BaseCharacter", __open: true, characterId: (ce.ids || {})[k] || "", get x() { return 0; }, set x(v) {}, y: 0, alpha: 1, visible: true, alive: true,
            playAnimation: (n, restart) => { S.anim[k] = { n: String(n), t0: S.t }; }, dance: () => { delete S.anim[k]; }, getCurrentAnimation: () => (S.anim[k] || {}).n || "idle", hasAnimation: (n) => !!(ce.pj[k] && ce.pj[k].pj && ce.pj[k].pj.anims[n]),
            isAnimationFinished: () => true, holdTimer: 0, animation: { __host: "FlxAnimationController", __open: true, play: (n) => { S.anim[k] = { n: String(n), t0: S.t }; }, onFinish: sig() }, shader: null, color: 0xFFFFFF };
    }
    const PJ = { bf: "player", boyfriend: "player", player: "player", dad: "opponent", opponent: "opponent", gf: "girlfriend", girlfriend: "girlfriend" };
    let pjs = {}, stage = null;
    function getProp(n) { n = String(n); for (const [k, o] of S.props) if (k === n) return o; nota(`getNamedProp("${n}"): no existe en el stage`); return null; }
    function stageApi() {
        return { __host: "Stage", __open: true, getNamedProp: getProp, getBoyfriend: () => pjs.player, getDad: () => pjs.opponent, getGirlfriend: () => pjs.girlfriend, getCharacter: (n) => pjs[PJ[n]] || null,
            add: () => {}, remove: () => {}, refresh: () => {}, insert: () => {}, members: [], camZoom: (ce.st && ce.st.zoom) || 1, get props() { return [...S.props.values()]; } };
    }
    // HOST para HX
    const G = {};
    function host() {
        const stg = stageApi(); stage = stg;
        const ps = { __host: "PlayState", __open: true, get currentStage() { return stage.__inst || stage; }, get conductorInPosition() { return true; }, currentCameraZoom: 1, defaultCameraZoom: 1, cameraBopMultiplier: 1, isGameOverState: false, isInCountdown: false,
            get songPosition() { return S.t; }, add: () => {}, remove: () => {}, insert: () => {}, cameraFollowPoint: HX.stub("cameraFollowPoint", true), camGame: HX.stub("camGame", true), camHUD: HX.stub("camHUD", true), health: 1, songScore: 0, members: [] };
        const cond = { __host: "Conductor", __open: true, get songPosition() { return S.t; }, get currentBeat() { return Math.max(0, S.beat); }, get currentStep() { return Math.max(0, S.step); }, get currentBeatTime() { return S.t / ceBeatMs(); }, get beatLengthMs() { return ceBeatMs(); }, get stepLengthMs() { return ceBeatMs() / 4; }, get bpm() { return ce.bpm; }, update: () => {} };
        Object.assign(G, {
            PlayState: { __host: "PlayState", __open: true, instance: ps }, Conductor: { __host: "Conductor", __open: true, instance: cond },
            FlxG: { __host: "FlxG", __open: true, random: { __host: "FlxG.random", int: (a = 0, b = 2147483647) => rInt(a, b), float: (a = 0, b = 1) => a + rnd() * (b - a), bool: (c = 50) => rnd() * 100 < c, sign: () => (rnd() < 0.5 ? -1 : 1), getObject: (a) => a[rInt(0, a.length - 1)] },
                get elapsed() { return 1 / 60; }, camera: HX.stub("FlxG.camera", true), width: 1280, height: 720, sound: HX.stub("FlxG.sound", true), keys: HX.stub("FlxG.keys", true), save: HX.stub("FlxG.save", true) },
            Std: { __host: "Std", int: (v) => (v | 0), parseInt: (v) => { const n = parseInt(v); return isNaN(n) ? null : n; }, parseFloat: (v) => parseFloat(v), string: (v) => String(v), isOfType: (v) => v != null, random: (n) => rInt(0, Math.max(0, (n | 0) - 1)), downcast: (v) => v },
            Math: Object.assign({ __host: "Math", PI: Math.PI, NaN: NaN, POSITIVE_INFINITY: Infinity, NEGATIVE_INFINITY: -Infinity, random: rnd }, ...["abs", "floor", "ceil", "round", "sin", "cos", "tan", "sqrt", "pow", "min", "max", "atan2", "exp", "log", "asin", "acos", "atan"].map((k) => ({ [k]: Math[k] }))),
            FlxMath: { __host: "FlxMath", lerp: (a, b, r) => a + (b - a) * r, bound: (v, a, b) => Math.max(a ?? -Infinity, Math.min(b ?? Infinity, v)), remapToRange: (v, a, b, c, d) => c + (v - a) * (d - c) / (b - a) },
            trace: (...a) => console.log("[hxc]", ...a),
        });
        return {
            global(n) { if (n in G) return G[n]; return HX.stub(n, true); },
            construct(base, args) { if (/^(FlxPoint)$/.test(base)) return { __host: "FlxPoint", __open: true, x: args[0] || 0, y: args[1] || 0, set(a, b) { this.x = a; this.y = b ?? a; } }; return HX.stub("new " + base, true); },
            findClass(n) { for (const s of S.scripts) { const c = s.classes.get(n); if (c) return c; } return null; },
            nativeSuper(base, obj, a) { if (/Stage$/.test(base)) { obj.stageId = a[0]; stage.__inst = obj; } else if (/Song$/.test(base)) obj.songId = a[0]; else if (/Module$/.test(base)) { obj.moduleId = a[0]; obj.active = true; } else if (/SongEvent$/.test(base)) obj.id = a[0]; },
            nativeMember(base, obj, n) {
                if (n === "scriptCall") return (name, args) => obj.__hxc.script.callMethod(obj, name, args || []) ?? null;
                if (/Stage$/.test(base) && n in stage) { const v = stage[n]; return v; }
                if (n in G || /^[A-Z]/.test(n)) return undefined;
                if (/^on[A-Z]|^update$|^draw$|^kill$|^destroy$/.test(n)) return () => null;
                return HX.stub(base + "." + n, true);
            },
        };
    }
    function evento(extra) { return Object.assign({ __host: "ScriptEvent", __open: true, cancel: () => {}, stopPropagation: () => {}, cancelable: false, eventCanceled: false }, extra || {}); }
    function llamar(m, ev) { for (const r of S.insts) { if (r.inst.active === false) continue; if (r.script.findMethod(r.cls, m)) r.script.callMethod(r.inst, m, [ev]); } }
    function reiniciar() {
        S.seed = 0x9e3779b9 ^ (S.textos.length * 7919); S.t = 0; S.beat = -1; S.step = -1; S.anim = {}; S.props = new Map(); S.insts = []; S.scripts = []; S.evIdx = 0;
        (ce.st ? ce.st.props : []).forEach((p, i) => { const o = hacerProp(p); p.rt = o; S.props.set(p.pr.name || ("prop" + i), o); });
        // props del stage.json sin imagen cargable (p.ej. .astc): existen igual para los scripts, sin dibujarse
        ((ce.st && ce.st.d && ce.st.d.props) || []).forEach((pr, i) => { const n = pr.name || ("prop" + i); if (!S.props.has(n)) S.props.set(n, hacerProp({ pr })); });
        pjs = { player: hacerPj("player"), opponent: hacerPj("opponent"), girlfriend: hacerPj("girlfriend") };
        if (!S.textos.length || typeof HX === "undefined") { S.ok = false; return; }
        const h = host(); const stId = ce.st && ce.st.d ? String(ce.st.id || "").toLowerCase() : "";
        for (const { name, text } of S.textos) { try { const sc = new HX.Script(name, text, h); S.scripts.push(sc); sc.errors.forEach((e) => nota(name + ": " + e)); } catch (e) { nota(name + ": " + e.message); } }
        for (const sc of S.scripts) for (const c of sc.classes.values()) { c.__hxcls = true; }
        for (const sc of S.scripts) for (const c of sc.classes.values()) {
            const base = sc.nativeBase(c); if (!/(Stage|Song|Module)$/.test(base)) continue;
            const hijos = S.scripts.some((s2) => [...s2.classes.values()].some((x) => x !== c && (x.parent || "").split(".").pop() === c.name)); if (hijos) continue;
            const inst = sc.instantiate(c, []);
            if (/Stage$/.test(base) && stId && inst.stageId && String(inst.stageId).toLowerCase() !== stId) { nota(`${c.name}: es del stage "${inst.stageId}", no de "${stId}" (ignorado)`); continue; }
            if (/Song$/.test(base) && inst.songId && ce.songId && String(inst.songId).toLowerCase() !== ce.songId) { nota(`${c.name}: es de la song "${inst.songId}" (ignorado)`); continue; }
            if (/Stage$/.test(base)) stage.__inst = inst;
            S.insts.push({ inst, script: sc, cls: c, base });
        }
        S.ok = S.insts.length > 0;
        llamar("onCreate", evento()); llamar("onSongLoaded", evento()); llamar("onSongStart", evento()); llamar("onCountdownStart", evento());
    }
    // anima los props y avisa onFinish
    function finAnims() { for (const o of S.props.values()) { const st = o.__st, p = o.__p; if (!st.name || st.fin || st.paused) continue; const a = animInfo(p.pj, st.name, p.pr); if (!a || a.loop) continue; const n = a.frames ? a.frames.length : 1;
        if ((S.t - st.t0) / 1000 * (a.fps || 24) >= n) { st.fin = true; o.animation.onFinish.dispatch(st.name); if (typeof o.animation.finishCallback === "function") try { o.animation.finishCallback(st.name); } catch (e) {} } } }
    function paso(t) {
        const dt = Math.max(0, t - S.t) / 1000; S.t = t; const bm = ceBeatMs(), b = Math.floor(t / bm), s = Math.floor(t / (bm / 4));
        for (const o of S.props.values()) { if (o.angularVelocity) o.angle += o.angularVelocity * dt; if (o.velocity && (o.velocity.x || o.velocity.y)) { o.x += o.velocity.x * dt; o.y += o.velocity.y * dt; } }
        // eventos de chart (PlayAnimation base + SongEvent de scripts no se re-ejecutan: solo PlayAnimation)
        const evs = ce.eventos || []; while (S.evIdx < evs.length && evs[S.evIdx].t <= t) { const e = evs[S.evIdx++]; if (e.e === "PlayAnimation" || e.e === "Play Animation") playAnimEv(e.v || e); }
        while (S.step < s) { S.step++; if (S.ok) llamar("onStepHit", evento({ step: S.step, beat: Math.floor(S.step / 4) })); }
        while (S.beat < b) { S.beat++; bopBeat(S.beat); if (S.ok) llamar("onBeatHit", evento({ beat: S.beat, step: S.beat * 4 })); }
        if (S.ok) llamar("update", dt);
        finAnims();
    }
    function bopBeat(beat) { (ce.st ? ce.st.props : []).forEach((p) => { const de = +p.pr.danceEvery || 0; if (de > 0 && p.rt && beat % de === 0) p.rt.dance(true); }); }
    function playAnimEv(v) { const tg = String(v.target || "bf").trim().toLowerCase(), n = String(v.anim || "idle"); if (PJ[tg]) { S.anim[PJ[tg]] = { n, t0: S.t, force: !!(v.force ?? true) }; return; } const o = S.props.get(tg) || S.props.get(String(v.target || "")); if (o) o.playAnimation(n, !!(v.force ?? true)); }
    return {
        cargar(textos) { S.textos = textos || []; S.notas = new Set(); S.t = -1; ceScr.ir(0, true); return { ok: S.ok, clases: S.insts.map((r) => `${r.cls.name} (${r.base})`) }; },
        ir(t, forzar) { if (forzar || t < S.t - 1 || S.t < 0) reiniciar(); if (t - S.t > 50) { for (let x = S.t + 50; x < t; x += 50) paso(x); } paso(t); },
        animPj(k, t) { const a = S.anim[k]; if (!a) return null; return { n: a.n, el: t - a.t0 }; },
        get info() { return { ok: S.ok, clases: S.insts.map((r) => `${r.cls.name} (${r.base})`), notas: [...S.notas] }; },
        get props() { return S.props; },
    };
})();
