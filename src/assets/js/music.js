/* 糖栗子 · 背景音乐播放器
   内置三首由 Web Audio API 实时合成的原创轻音乐，也支持后台配置的音频直链（HTMLAudioElement 播放）。
   曲目名称与直链曲目由后台「电台管理」维护，前端从博客后端读取，读取失败时回退到内置曲目。 */
(function () {
  "use strict";

  var root = document.getElementById("musicPlayer");
  if (!root) return;

  var AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) {
    root.hidden = true;
    return;
  }

  var $ = function (id) { return document.getElementById(id); };
  var API = String(root.dataset.api || "").replace(/\/+$/, "");
  var SHARECODE = root.dataset.sharecode || "";
  var noteEl = $("musicNote");
  var fab = $("musicFab");
  var panel = $("musicPanel");
  var playBtn = $("musicPlay");
  var prevBtn = $("musicPrev");
  var nextBtn = $("musicNext");
  var minBtn = $("musicMin");
  var volInput = $("musicVol");
  var titleEl = $("musicTitle");
  var indexEl = $("musicIndex");
  var elapsedEl = $("musicElapsed");
  var durationEl = $("musicDuration");
  var progressEl = $("musicProgress");

  var KEYS = {
    track: "blog-music-track",
    volume: "blog-music-volume",
    open: "blog-music-open",
    resume: "blog-music-resume"
  };

  function readStore(store, key) {
    try { return window[store].getItem(key); } catch (e) { return null; }
  }
  function writeStore(store, key, value) {
    try {
      if (value === null) window[store].removeItem(key);
      else window[store].setItem(key, value);
    } catch (e) {}
  }

  /* ---------- 1. 和弦与曲目 ---------- */
  var CHORDS = {
    Fmaj7: { bass: 41, pad: [53, 57, 60, 64], arp: [65, 69, 72, 76, 79] },
    G6:    { bass: 43, pad: [55, 59, 62, 64], arp: [67, 71, 74, 76, 79] },
    Em7:   { bass: 40, pad: [52, 55, 59, 62], arp: [64, 67, 71, 74, 76] },
    Am7:   { bass: 45, pad: [57, 60, 64, 67], arp: [69, 72, 76, 79, 81] },
    Dm7:   { bass: 38, pad: [50, 53, 57, 60], arp: [62, 65, 69, 72, 77] },
    G7:    { bass: 43, pad: [55, 59, 62, 65], arp: [67, 71, 74, 77, 79] },
    Cmaj7: { bass: 36, pad: [48, 52, 55, 59], arp: [60, 64, 67, 71, 76] },
    G:     { bass: 43, pad: [55, 59, 62, 67], arp: [67, 71, 74, 79, 83] },
    Am9:   { bass: 45, pad: [57, 60, 64, 67, 71], arp: [69, 72, 76, 79, 83] }
  };

  var TRACKS = [
    {
      id: "afternoon",
      title: "午后糖栗子",
      bpm: 84,
      bars: [
        "Fmaj7", "G6", "Em7", "Am7", "Dm7", "G7", "Cmaj7", "Cmaj7",
        "Fmaj7", "G6", "Em7", "Am7", "Dm7", "G7", "Cmaj7", "Cmaj7"
      ],
      melody: [
        [[0, 76, 1.5, 0.86], [1.5, 79, 0.5, 0.74], [2, 81, 1.5, 0.9]],
        [[0, 79, 1, 0.84], [1, 76, 1, 0.8], [2, 74, 1, 0.78], [3, 76, 1, 0.82]],
        [[0, 76, 1.5, 0.84], [1.5, 79, 0.5, 0.74], [2, 83, 1.5, 0.9]],
        [[0, 81, 1, 0.88], [1, 79, 1, 0.82], [2, 76, 2, 0.86]],
        [[0, 77, 1, 0.84], [1, 81, 1, 0.88], [2, 84, 1.5, 0.92]],
        [[0, 83, 1, 0.88], [1, 81, 1, 0.82], [2, 79, 1.5, 0.86]],
        [[0, 76, 1, 0.82], [1, 74, 1, 0.78], [2, 72, 2, 0.86]],
        [[0, 79, 1.5, 0.84], [1.5, 76, 0.5, 0.72], [2.5, 74, 1.2, 0.74]],
        [[0, 81, 1, 0.88], [1, 79, 1, 0.84], [2, 76, 1.5, 0.86]],
        [[0, 74, 1, 0.78], [1, 76, 1, 0.8], [2, 79, 1, 0.84], [3, 83, 1, 0.88]],
        [[0, 83, 1.5, 0.9], [1.5, 81, 0.5, 0.78], [2, 79, 1.5, 0.84]],
        [[0, 76, 1, 0.84], [1, 72, 1, 0.78], [2, 72, 2, 0.8]],
        [[0, 74, 1, 0.8], [1, 77, 1, 0.82], [2, 81, 1, 0.88], [3, 84, 1, 0.92]],
        [[0, 83, 1.5, 0.9], [1.5, 81, 0.5, 0.78], [2, 79, 2, 0.86]],
        [[0, 76, 1, 0.82], [1, 79, 1, 0.84], [2, 84, 2, 0.92]],
        [[0, 83, 1, 0.88], [1, 79, 1, 0.82], [2, 76, 2, 0.82]]
      ],
      pattern: [0, 2, 1, 3, 2, 4, 3, 2],
      step: 0.5,
      swing: 0.045,
      arpType: "box",
      melodyType: "warm",
      arpGain: 0.3,
      arpDecay: 1.8,
      melodyGain: 0.42,
      melodyDecay: 2.7,
      padGain: 0.04,
      bassGain: 0.28,
      bassPattern: [{ b: 0, d: 2.4, v: 1 }, { b: 2.5, d: 1.5, v: 0.68 }],
      wet: 0.32
    },
    {
      id: "sunlight",
      title: "窗边日光",
      bpm: 72,
      bars: [
        "Cmaj7", "G", "Am7", "Fmaj7", "Cmaj7", "Em7", "Fmaj7", "G",
        "Cmaj7", "G", "Am7", "Fmaj7", "Cmaj7", "Em7", "Fmaj7", "G"
      ],
      melody: [
        [[0, 79, 1, 0.84], [1, 76, 0.5, 0.74], [1.5, 79, 0.5, 0.78], [2, 84, 2, 0.9]],
        [[0, 83, 1, 0.86], [1, 81, 0.5, 0.76], [1.5, 79, 0.5, 0.76], [2, 74, 2, 0.82]],
        [[0, 76, 1, 0.8], [1, 81, 1, 0.86], [2, 79, 0.5, 0.78], [2.5, 76, 1.5, 0.8]],
        [[0, 77, 1, 0.82], [1, 81, 1, 0.86], [2, 84, 2, 0.9]],
        [[0, 84, 1, 0.86], [1, 79, 1, 0.8], [2, 76, 0.5, 0.74], [2.5, 79, 1.5, 0.82]],
        [[0, 83, 1, 0.86], [1, 79, 1, 0.82], [2, 76, 2, 0.82]],
        [[0, 81, 1, 0.84], [1, 77, 1, 0.8], [2, 84, 1, 0.88], [3, 81, 1, 0.82]],
        [[0, 79, 1.5, 0.84], [1.5, 83, 0.5, 0.78], [2, 86, 2, 0.9]],
        [[0, 84, 1, 0.86], [1, 88, 0.5, 0.72], [1.5, 84, 0.5, 0.76], [2, 79, 2, 0.84]],
        [[0, 83, 1.5, 0.86], [1.5, 79, 0.5, 0.76], [2, 74, 1, 0.8], [3, 79, 1, 0.84]],
        [[0, 81, 1, 0.84], [1, 84, 1, 0.88], [2, 83, 0.5, 0.78], [2.5, 81, 1.5, 0.84]],
        [[0, 81, 1, 0.84], [1, 77, 1, 0.8], [2, 72, 2, 0.8]],
        [[0, 76, 1, 0.8], [1, 79, 1, 0.84], [2, 84, 1, 0.88], [3, 88, 1, 0.82]],
        [[0, 83, 1.5, 0.88], [1.5, 86, 0.5, 0.8], [2, 83, 2, 0.84]],
        [[0, 81, 1, 0.84], [1, 84, 1, 0.88], [2, 81, 1, 0.82], [3, 79, 1, 0.8]],
        [[0, 79, 2, 0.84], [2, 83, 2, 0.86]]
      ],
      pattern: [0, null, 2, 1, null, 3, 2, null, 1, null, 3, 4, null, 2, 1, null],
      step: 0.25,
      swing: 0,
      arpType: "box",
      melodyType: "box",
      arpGain: 0.2,
      arpDecay: 1.35,
      melodyGain: 0.33,
      melodyDecay: 2.2,
      padGain: 0.032,
      bassGain: 0.24,
      bassPattern: [{ b: 0, d: 3.4, v: 1 }],
      wet: 0.36
    },
    {
      id: "reading",
      title: "夜读",
      bpm: 60,
      bars: [
        "Am9", "Fmaj7", "Cmaj7", "G6", "Am9", "Fmaj7", "Cmaj7", "G6",
        "Am9", "Fmaj7", "Cmaj7", "G6", "Am9", "Fmaj7", "Cmaj7", "G6"
      ],
      melody: [
        [[0, 76, 2, 0.86], [2.5, 72, 1.5, 0.78]],
        [[0, 72, 1, 0.78], [1, 76, 1, 0.82], [2, 77, 2, 0.86]],
        [[0, 79, 1.5, 0.86], [1.5, 76, 1, 0.8], [2.5, 72, 1.5, 0.78]],
        [[0, 74, 1, 0.8], [1, 71, 1, 0.76], [2, 74, 2, 0.82]],
        [[0, 81, 1.5, 0.88], [1.5, 79, 1, 0.82], [2.5, 76, 1.5, 0.82]],
        [[0, 77, 1, 0.82], [1, 81, 1, 0.86], [2, 79, 2, 0.84]],
        [[0, 76, 1, 0.82], [1, 72, 1, 0.78], [2, 67, 2, 0.76]],
        [[0, 74, 2, 0.82], [2, 71, 2, 0.78]],
        [[0, 72, 1.5, 0.78], [1.5, 76, 1.5, 0.82], [3, 79, 1, 0.84]],
        [[0, 81, 1, 0.86], [1, 79, 1, 0.82], [2, 77, 2, 0.84]],
        [[0, 76, 1, 0.82], [1, 79, 1, 0.86], [2, 84, 2, 0.88]],
        [[0, 83, 1, 0.86], [1, 79, 1, 0.82], [2, 74, 2, 0.82]],
        [[0, 76, 2, 0.84], [2, 72, 2, 0.8]],
        [[0, 69, 1, 0.76], [1, 72, 1, 0.8], [2, 77, 1.5, 0.84]],
        [[0, 76, 1.5, 0.84], [1.5, 74, 0.5, 0.74], [2, 72, 2, 0.8]],
        [[0, 71, 2, 0.78], [2, 74, 2, 0.82]]
      ],
      pattern: [0, null, 2, 3],
      step: 1,
      swing: 0,
      arpType: "soft",
      melodyType: "soft",
      arpGain: 0.25,
      arpDecay: 2.9,
      melodyGain: 0.36,
      melodyDecay: 3.1,
      padGain: 0.048,
      bassGain: 0.23,
      bassPattern: [{ b: 0, d: 3.8, v: 1 }],
      wet: 0.42
    }
  ];

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function buildEvents(track, seed) {
    var rnd = mulberry32(seed);
    var events = [];

    track.bars.forEach(function (key, barIndex) {
      var chord = CHORDS[key];
      if (!chord) return;
      var base = barIndex * 4;

      chord.pad.forEach(function (midi, idx) {
        events.push({
          beat: base,
          type: "pad",
          midi: midi,
          vel: track.padGain,
          durBeats: 4.9,
          pan: (idx % 2 === 0 ? -1 : 1) * 0.26
        });
      });

      track.bassPattern.forEach(function (hit) {
        events.push({
          beat: base + hit.b,
          type: "bass",
          midi: chord.bass,
          vel: track.bassGain * hit.v,
          durBeats: hit.d,
          pan: 0
        });
      });

      track.pattern.forEach(function (noteIdx, stepIndex) {
        if (noteIdx === null || noteIdx === undefined) return;
        var beat = base + stepIndex * track.step;
        if (track.swing && stepIndex % 2 === 1) beat += track.swing;
        var accent = stepIndex === 0 ? 1.12 : stepIndex % 4 === 0 ? 1.03 : 0.9;
        accent *= 0.93 + rnd() * 0.14;
        events.push({
          beat: beat,
          type: track.arpType,
          midi: chord.arp[noteIdx % chord.arp.length],
          vel: track.arpGain * accent,
          decay: track.arpDecay * (0.9 + rnd() * 0.2),
          pan: ((stepIndex % 3) - 1) * 0.22,
          wet: track.wet
        });
      });

      (track.melody[barIndex] || []).forEach(function (n) {
        events.push({
          beat: base + n[0],
          type: track.melodyType,
          midi: n[1],
          vel: track.melodyGain * (n[3] === undefined ? 0.86 : n[3]),
          durBeats: n[2],
          decay: track.melodyDecay,
          pan: 0.04,
          wet: Math.min(0.6, track.wet + 0.06)
        });
      });
    });

    events.sort(function (a, b) { return a.beat - b.beat; });
    track.events = events;
    track.loopBeats = track.bars.length * 4;
    track.beatSec = 60 / track.bpm;
    track.loopDur = track.loopBeats * track.beatSec;
  }

  TRACKS.forEach(function (t, i) { buildEvents(t, 11 + i * 17); });

  var SYNTH_BY_ID = {};
  TRACKS.forEach(function (t) { SYNTH_BY_ID[t.id] = t; });

  function defaultPlaylist() {
    return TRACKS.map(function (t) {
      return { id: t.id, kind: "synth", title: t.title, synth: t };
    });
  }

  /* ---------- 2. 音频引擎 ---------- */
  var eng = null;
  var audio = null;
  var playing = false;
  var started = false;
  var playlist = defaultPlaylist();
  var current = 0;
  var track = playlist[0];
  var synth = track.synth;
  var events = [];
  var beatSec = 0.5;
  var loopDur = 40;
  var loopStart = 0;
  var loopIter = 0;
  var eventIdx = 0;
  var schedulerTimer = null;
  var uiFrame = null;
  var volume = 0.55;
  var suspendTimer = null;
  var resumeWanted = false;
  var resumeHandler = null;
  var urlFailures = 0;
  var uid = 0;

  var savedTrack = readStore("localStorage", KEYS.track);
  var pendingTrackId = null;
  if (savedTrack) {
    var savedIdx = -1;
    for (var si = 0; si < playlist.length; si++) {
      if (playlist[si].id === savedTrack) { savedIdx = si; break; }
    }
    if (savedIdx < 0 && /^\d+$/.test(savedTrack)) {
      var numIdx = parseInt(savedTrack, 10);
      if (numIdx >= 0 && numIdx < playlist.length) savedIdx = numIdx;
    }
    if (savedIdx >= 0) current = savedIdx;
    else pendingTrackId = savedTrack; // 可能是上次保存的直链曲目，等远端歌单返回后再定位
  }
  track = playlist[current];
  synth = track.synth || null;

  var savedVol = parseFloat(readStore("localStorage", KEYS.volume));
  if (!isNaN(savedVol) && savedVol >= 0 && savedVol <= 1) volume = savedVol;

  function mtof(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function makeImpulse(ctx, seconds, decay) {
    var rate = ctx.sampleRate;
    var len = Math.max(1, Math.floor(rate * seconds));
    var buffer = ctx.createBuffer(2, len, rate);
    for (var ch = 0; ch < 2; ch++) {
      var data = buffer.getChannelData(ch);
      var last = 0;
      for (var i = 0; i < len; i++) {
        var t = i / len;
        var white = Math.random() * 2 - 1;
        last = last * 0.78 + white * 0.22;
        var pre = i < rate * 0.012 ? i / (rate * 0.012) : 1;
        data[i] = last * Math.pow(1 - t, decay) * pre;
      }
    }
    return buffer;
  }

  function ensureAudio() {
    if (eng) return eng;
    var ctx = new AC();
    var master = ctx.createGain();
    master.gain.value = 0.0001;
    var comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 18;
    comp.ratio.value = 3;
    comp.attack.value = 0.012;
    comp.release.value = 0.24;
    master.connect(comp);
    comp.connect(ctx.destination);

    var dry = ctx.createGain();
    dry.gain.value = 1;
    dry.connect(master);

    var wetIn = ctx.createGain();
    wetIn.gain.value = 1;
    var convolver = ctx.createConvolver();
    convolver.buffer = makeImpulse(ctx, 2.8, 2.5);
    var wetOut = ctx.createGain();
    wetOut.gain.value = 0.9;
    wetIn.connect(convolver);
    convolver.connect(wetOut);
    wetOut.connect(master);

    eng = { ctx: ctx, master: master, dry: dry, wetIn: wetIn };
    return eng;
  }

  function connectOut(node, wetAmount, pan) {
    var ctx = eng.ctx;
    var last = node;
    if (pan && ctx.createStereoPanner) {
      var panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      node.connect(panner);
      last = panner;
    }
    last.connect(eng.dry);
    if (wetAmount > 0) {
      var send = ctx.createGain();
      send.gain.value = wetAmount;
      last.connect(send);
      send.connect(eng.wetIn);
    }
  }

  function stopOsc(osc, when, end) {
    try { osc.start(when); osc.stop(end); } catch (e) {}
  }

  function playBox(midi, when, vel, decay, pan, wet) {
    var ctx = eng.ctx;
    var f = mtof(midi);
    var out = ctx.createGain();
    var top = Math.max(0.35, Math.min(4.2, decay));
    var partials = [
      [1, 1, top],
      [2.002, 0.24, top * 0.46],
      [3.012, 0.055, top * 0.2]
    ];
    partials.forEach(function (p) {
      var osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = f * p[0];
      if (p[0] > 1) osc.detune.value = Math.random() * 4 - 2;
      var g = ctx.createGain();
      var peak = Math.max(0.0002, vel * p[1] * 0.58);
      g.gain.setValueAtTime(0.0001, when);
      g.gain.exponentialRampToValueAtTime(peak, when + 0.007);
      g.gain.exponentialRampToValueAtTime(0.0001, when + p[2]);
      osc.connect(g);
      g.connect(out);
      osc.start(when);
      osc.stop(when + p[2] + 0.06);
    });
    connectOut(out, wet, pan);
  }

  function playKeys(midi, when, vel, decay, pan, wet, tone, softness) {
    var ctx = eng.ctx;
    var f = mtof(midi);
    var filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = tone;
    filter.Q.value = 0.45;
    var out = ctx.createGain();
    var top = Math.max(0.4, Math.min(4.5, decay));
    var partials = [
      [1, "sine", 1, top],
      [1, "triangle", 0.24, top * 0.82],
      [2.003, "sine", 0.07, top * 0.38]
    ];
    partials.forEach(function (p) {
      var osc = ctx.createOscillator();
      osc.type = p[1];
      osc.frequency.value = f * p[0];
      if (p[0] > 1) osc.detune.value = 3;
      var g = ctx.createGain();
      var peak = Math.max(0.0002, vel * p[2] * (softness ? 0.56 : 0.62));
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(peak, when + 0.014);
      g.gain.exponentialRampToValueAtTime(0.0001, when + p[3]);
      osc.connect(g);
      g.connect(filter);
      osc.start(when);
      osc.stop(when + p[3] + 0.06);
    });
    filter.connect(out);
    connectOut(out, wet, pan);
  }

  function playWarm(midi, when, vel, decay, pan, wet) {
    playKeys(midi, when, vel, decay, pan, wet, Math.min(3600, 900 + mtof(midi) * 6), false);
  }

  function playSoft(midi, when, vel, decay, pan, wet) {
    playKeys(midi, when, vel, decay, pan, wet, Math.min(1900, 560 + mtof(midi) * 3.2), true);
  }

  function playPad(midi, when, durSec, vel, pan) {
    var ctx = eng.ctx;
    var f = mtof(midi);
    var filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 620;
    filter.Q.value = 0.4;
    var out = ctx.createGain();
    var attack = 1.15;
    var release = 1.8;
    var holdEnd = when + Math.max(attack + 0.1, durSec);
    out.gain.setValueAtTime(0.0001, when);
    out.gain.linearRampToValueAtTime(vel, when + attack);
    out.gain.setValueAtTime(vel, holdEnd);
    out.gain.exponentialRampToValueAtTime(0.0001, holdEnd + release);

    var specs = [["triangle", -6, 1], ["sawtooth", 7, 0.16]];
    specs.forEach(function (s) {
      var osc = ctx.createOscillator();
      osc.type = s[0];
      osc.frequency.value = f;
      osc.detune.value = s[1];
      var g = ctx.createGain();
      g.gain.value = s[2];
      osc.connect(g);
      g.connect(filter);
      osc.start(when);
      osc.stop(holdEnd + release + 0.12);
    });
    filter.connect(out);
    connectOut(out, 0.55, pan);
  }

  function playBass(midi, when, durSec, vel) {
    var ctx = eng.ctx;
    var f = mtof(midi);
    var filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 430;
    filter.Q.value = 0.5;
    var out = ctx.createGain();
    var end = when + Math.max(0.6, durSec);
    out.gain.setValueAtTime(0.0001, when);
    out.gain.exponentialRampToValueAtTime(vel, when + 0.04);
    out.gain.setValueAtTime(vel, when + Math.max(0.08, Math.min(0.5, durSec * 0.25)));
    out.gain.exponentialRampToValueAtTime(0.0001, end);

    [["sine", 1, 1], ["triangle", 1, 0.32], ["sine", 2, 0.08]].forEach(function (s) {
      var osc = ctx.createOscillator();
      osc.type = s[0];
      osc.frequency.value = f * s[1];
      var g = ctx.createGain();
      g.gain.value = s[2];
      osc.connect(g);
      g.connect(filter);
      osc.start(when);
      osc.stop(end + 0.08);
    });
    filter.connect(out);
    connectOut(out, 0.08, 0);
  }

  function scheduleEvent(ev, when) {
    var human = 0.92 + Math.random() * 0.16;
    if (ev.type === "pad") {
      playPad(ev.midi, when, ev.durBeats * beatSec, ev.vel, ev.pan);
    } else if (ev.type === "bass") {
      playBass(ev.midi, when, ev.durBeats * beatSec, ev.vel * 0.97);
    } else if (ev.type === "box") {
      playBox(ev.midi, when, ev.vel * human, ev.decay, ev.pan, ev.wet);
    } else if (ev.type === "warm") {
      playWarm(ev.midi, when, ev.vel * human, ev.decay, ev.pan, ev.wet);
    } else if (ev.type === "soft") {
      playSoft(ev.midi, when, ev.vel * human, ev.decay, ev.pan, ev.wet);
    }
  }

  /* ---------- 3. 播放调度 ---------- */
  function startTrack() {
    synth = track.synth;
    events = synth.events;
    beatSec = synth.beatSec;
    loopDur = synth.loopDur;
    loopStart = eng.ctx.currentTime + 0.08;
    loopIter = 0;
    eventIdx = 0;
    started = true;
  }

  function tick() {
    if (!playing || !eng) return;
    var ctx = eng.ctx;
    if (ctx.state !== "running") return;
    var horizon = ctx.currentTime + (document.hidden ? 1.9 : 0.24);
    var guard = 0;
    while (guard++ < 800) {
      if (eventIdx >= events.length) {
        eventIdx = 0;
        loopIter++;
      }
      var ev = events[eventIdx];
      var when = loopStart + loopIter * loopDur + ev.beat * beatSec;
      if (when > horizon) break;
      scheduleEvent(ev, Math.max(when, ctx.currentTime + 0.012));
      eventIdx++;
    }
  }

  function startScheduler() {
    stopScheduler();
    tick();
    schedulerTimer = window.setInterval(tick, 60);
  }

  function stopScheduler() {
    if (schedulerTimer) {
      window.clearInterval(schedulerTimer);
      schedulerTimer = null;
    }
  }

  function targetGain() {
    return Math.pow(volume, 1.25) * 1.12;
  }

  function fadeGain(up, seconds) {
    if (!eng) return;
    var ctx = eng.ctx;
    var g = eng.master.gain;
    var now = ctx.currentTime;
    var currentVal = Math.max(0.0001, g.value);
    g.cancelScheduledValues(now);
    g.setValueAtTime(currentVal, now);
    g.exponentialRampToValueAtTime(up ? Math.max(0.0002, targetGain()) : 0.0001, now + seconds);
  }

  function clearSuspendTimer() {
    if (suspendTimer) {
      window.clearTimeout(suspendTimer);
      suspendTimer = null;
    }
  }

  function suspendEngineSoon() {
    if (!eng) return;
    var ctx = eng.ctx;
    clearSuspendTimer();
    suspendTimer = window.setTimeout(function () {
      suspendTimer = null;
      if (!playing && ctx.state === "running") {
        var p = ctx.suspend();
        if (p && p.catch) p.catch(function () {});
      }
    }, 130);
  }

  function ensureAudioEl() {
    if (audio) return audio;
    audio = new Audio();
    audio.preload = "none";
    audio.volume = Math.max(0, Math.min(1, volume));
    audio.addEventListener("playing", function () {
      urlFailures = 0;
      setNote("");
    });
    audio.addEventListener("ended", function () {
      if (!playing) return;
      changeTrack(1);
    });
    audio.addEventListener("error", handleAudioFailure);
    audio.addEventListener("loadedmetadata", function () {
      if (track && track.kind === "url") updateProgress();
    });
    audio.addEventListener("durationchange", function () {
      if (track && track.kind === "url") updateProgress();
    });
    return audio;
  }

  function handleAudioFailure() {
    if (!playing || !track || track.kind !== "url") return;
    if (!audio || audio.dataset.trackId !== track.id) return;
    urlFailures++;
    if (urlFailures < playlist.length) {
      // 这首直链放不了，自动试试下一首
      changeTrack(1, true);
      return;
    }
    playing = false;
    disarmResume();
    writeStore("sessionStorage", KEYS.resume, null);
    updatePlayingUI();
    updateProgress();
    setNote("音频直链暂时无法播放，请稍后再试");
  }

  function playSynth() {
    var e = ensureAudio();
    if (!e) return;
    clearSuspendTimer();
    disarmResume();
    if (e.ctx.state === "suspended") {
      var p = e.ctx.resume();
      if (p && p.catch) p.catch(function () {});
    }
    if (!started) startTrack();
    playing = true;
    urlFailures = 0;
    fadeGain(true, 0.22);
    startScheduler();
    writeStore("sessionStorage", KEYS.resume, "1");
    updatePlayingUI();
    loopProgress();
  }

  function playUrl() {
    var el = ensureAudioEl();
    disarmResume();
    setNote("");
    if (urlFailures >= playlist.length) urlFailures = 0;
    if (el.dataset.trackId !== track.id) {
      el.pause();
      el.src = track.url;
      el.dataset.trackId = track.id;
      el.load();
    }
    el.volume = Math.max(0, Math.min(1, volume));
    playing = true;
    writeStore("sessionStorage", KEYS.resume, "1");
    updatePlayingUI();
    loopProgress();
    var p = el.play();
    if (p && p.catch) {
      p.catch(function (err) {
        if (!err || err.name === "AbortError") return;
        if (err.name === "NotAllowedError") {
          if (playing && track && track.kind === "url") {
            playing = false;
            disarmResume();
            writeStore("sessionStorage", KEYS.resume, null);
            updatePlayingUI();
            updateProgress();
            setNote("浏览器阻止了自动播放，请点击播放按钮");
          }
        }
        // 其它错误由音频元素的 error 事件统一处理（自动跳过或提示）
      });
    }
  }

  function play() {
    if (playing || !track) return;
    if (track.kind === "synth") playSynth();
    else playUrl();
  }

  function pause() {
    if (!playing) return;
    playing = false;
    disarmResume();
    writeStore("sessionStorage", KEYS.resume, null);
    if (track && track.kind === "url") {
      if (audio) audio.pause();
    } else {
      stopScheduler();
      if (eng) {
        fadeGain(false, 0.1);
        suspendEngineSoon();
      }
    }
    updatePlayingUI();
    updateProgress();
  }

  function togglePlay() {
    if (playing) pause();
    else play();
  }

  function selectTrack(index) {
    pendingTrackId = null;
    var target = ((index % playlist.length) + playlist.length) % playlist.length;
    current = target;
    track = playlist[current];
    synth = track.synth || null;
    writeStore("localStorage", KEYS.track, track.id);
    started = false;
    updateTrackUI();
    updateProgress();
  }

  function changeTrack(delta, keepFailures) {
    var continuePlaying = playing || resumeWanted;
    if (playing) {
      playing = false;
      stopScheduler();
      if (track && track.kind === "url") {
        if (audio) audio.pause();
      } else if (eng) {
        fadeGain(false, 0.1);
        suspendEngineSoon();
      }
    }
    if (!keepFailures) urlFailures = 0;
    disarmResume();
    selectTrack(current + delta);
    setNote("");
    if (continuePlaying) play();
  }

  /* ---------- 4. 界面 ---------- */
  function pad2(n) {
    return n < 10 ? "0" + n : String(n);
  }

  function formatTime(sec) {
    sec = Math.max(0, Math.floor(sec || 0));
    return pad2(Math.floor(sec / 60)) + ":" + pad2(sec % 60);
  }

  function setNote(text) {
    if (!noteEl) return;
    noteEl.textContent = text || "";
    noteEl.hidden = !text;
  }

  function updateTrackUI() {
    if (!track) return;
    titleEl.textContent = track.title;
    titleEl.title = track.title;
    indexEl.textContent = pad2(current + 1) + " / " + pad2(playlist.length);
    root.dataset.trackKind = track.kind;
    durationEl.textContent = track.kind === "synth" ? formatTime(track.synth.loopDur) : "--:--";
    elapsedEl.textContent = "00:00";
    progressEl.style.width = "0%";
  }

  function updatePlayingUI() {
    root.dataset.playing = playing ? "true" : "false";
    var label = playing ? "暂停背景音乐" : "播放背景音乐";
    playBtn.setAttribute("aria-label", label);
    playBtn.title = playing ? "暂停" : "播放";
    fab.setAttribute("aria-label", playing ? "背景音乐播放中，打开播放器" : "打开背景音乐播放器");
  }

  function setOpen(open, moveFocus) {
    root.dataset.open = open ? "true" : "false";
    fab.setAttribute("aria-expanded", open ? "true" : "false");
    panel.setAttribute("aria-hidden", open ? "false" : "true");
    writeStore("localStorage", KEYS.open, open ? "1" : "0");
    if (open) {
      if (moveFocus) playBtn.focus();
    } else if (moveFocus) {
      fab.focus();
    }
  }

  function updateProgress() {
    if (!track) return;
    if (track.kind === "url") {
      var el = audio;
      if (!el || el.dataset.trackId !== track.id) {
        elapsedEl.textContent = "00:00";
        durationEl.textContent = "--:--";
        progressEl.style.width = "0%";
        return;
      }
      var cur = el.currentTime || 0;
      elapsedEl.textContent = formatTime(cur);
      var dur = el.duration;
      if (isFinite(dur) && dur > 0) {
        durationEl.textContent = formatTime(dur);
        progressEl.style.width = Math.min(100, (cur / dur) * 100).toFixed(2) + "%";
      } else {
        durationEl.textContent = "直播";
        progressEl.style.width = "0%";
      }
      return;
    }
    if (!eng || !started) {
      elapsedEl.textContent = "00:00";
      progressEl.style.width = "0%";
      return;
    }
    var elapsed = eng.ctx.currentTime - loopStart;
    if (elapsed < 0) elapsed = 0;
    if (loopDur > 0) elapsed = elapsed % loopDur;
    elapsedEl.textContent = formatTime(elapsed);
    progressEl.style.width = Math.min(100, (elapsed / loopDur) * 100).toFixed(2) + "%";
  }

  function loopProgress() {
    if (uiFrame) window.cancelAnimationFrame(uiFrame);
    var step = function () {
      uiFrame = null;
      if (!playing) return;
      updateProgress();
      uiFrame = window.requestAnimationFrame(step);
    };
    uiFrame = window.requestAnimationFrame(step);
  }

  function updateVolumeUI() {
    volInput.value = String(Math.round(volume * 100));
    volInput.style.setProperty("--fill", Math.round(volume * 100) + "%");
    var waves = root.querySelectorAll(".music-vol-wave1, .music-vol-wave2");
    if (waves.length) {
      waves[0].style.opacity = volume > 0.02 ? "1" : "0.15";
      waves[1].style.opacity = volume > 0.55 ? "1" : "0.15";
    }
  }

  /* 跨页面续播：新页面加载后，用户第一次轻触页面时自动接着放 */
  function disarmResume() {
    resumeWanted = false;
    if (resumeHandler) {
      window.removeEventListener("pointerdown", resumeHandler, true);
      window.removeEventListener("keydown", resumeHandler, true);
      resumeHandler = null;
    }
  }

  function armResume() {
    if (!resumeWanted || resumeHandler) return;
    resumeHandler = function (event) {
      if (event.type === "keydown" && (event.key === "Shift" || event.key === "Control" || event.key === "Alt" || event.key === "Meta")) return;
      var target = event.target;
      if (target && root.contains(target)) return;
      play();
    };
    window.addEventListener("pointerdown", resumeHandler, true);
    window.addEventListener("keydown", resumeHandler, true);
  }

  /* ---------- 5. 远端歌单（后台可改歌名、添加音频直链） ---------- */
  function applyRemotePlaylist(remote) {
    if (!remote || !remote.length) return;
    var next = [];
    var seen = {};
    remote.forEach(function (item) {
      if (!item || typeof item.id !== "string" || seen[item.id]) return;
      if (item.kind === "synth") {
        var s = SYNTH_BY_ID[item.id];
        if (!s) return;
        seen[item.id] = true;
        var st = String(item.title || "").trim();
        next.push({ id: s.id, kind: "synth", title: st || s.title, synth: s });
      } else if (item.kind === "url" && item.url) {
        seen[item.id] = true;
        var ut = String(item.title || "").trim();
        next.push({ id: item.id, kind: "url", title: ut || "未命名曲目", url: String(item.url) });
      }
    });
    // 内置合成曲目始终保留，避免远端数据异常时无法播放
    TRACKS.forEach(function (s) {
      if (!seen[s.id]) next.push({ id: s.id, kind: "synth", title: s.title, synth: s });
    });
    if (!next.length) return;

    var desiredId = pendingTrackId || (track ? track.id : "");
    pendingTrackId = null;
    var oldTrackId = track ? track.id : "";
    var oldIndex = current;
    var found = -1;
    for (var i = 0; i < next.length; i++) {
      if (next[i].id === desiredId) { found = i; break; }
    }
    playlist = next;
    if (found >= 0) {
      current = found;
      track = playlist[current];
      synth = track.synth || null;
      if (track.id !== oldTrackId && playing) {
        // 播放中被切换到上次保存的曲目（如直链曲目）：先停当前声源，再用新曲目继续
        playing = false;
        stopScheduler();
        if (audio) audio.pause();
        if (eng) {
          fadeGain(false, 0.1);
          suspendEngineSoon();
        }
        started = false;
        urlFailures = 0;
        updateTrackUI();
        updateProgress();
        play();
        return;
      }
      if (!playing) {
        updateTrackUI();
        updateProgress();
      } else {
        titleEl.textContent = track.title;
        titleEl.title = track.title;
        indexEl.textContent = pad2(current + 1) + " / " + pad2(playlist.length);
      }
      return;
    }
    // 目标曲目已不在歌单中：改用列表中相邻的一首
    current = Math.max(0, Math.min(oldIndex, playlist.length - 1));
    track = playlist[current];
    synth = track.synth || null;
    started = false;
    urlFailures = 0;
    if (playing) {
      playing = false;
      stopScheduler();
      if (audio) audio.pause();
      if (eng) fadeGain(false, 0.1);
      updateTrackUI();
      play();
    } else {
      updateTrackUI();
      updateProgress();
    }
  }

  function loadPlaylist() {
    if (!API || !window.fetch) return;
    var url = API + "/music" + (SHARECODE ? "?sharecode=" + encodeURIComponent(SHARECODE) : "");
    fetch(url, { headers: { Accept: "application/json" } })
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (data) {
        if (data && data.tracks && data.tracks.length) applyRemotePlaylist(data.tracks);
      })
      .catch(function () {});
  }

  /* 绑定事件 */
  fab.addEventListener("click", function () { setOpen(true, true); });
  minBtn.addEventListener("click", function () { setOpen(false, true); });
  root.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && root.dataset.open === "true") {
      setOpen(false, true);
    }
  });
  playBtn.addEventListener("click", function () {
    if (resumeWanted) disarmResume();
    togglePlay();
  });
  prevBtn.addEventListener("click", function () { changeTrack(-1); });
  nextBtn.addEventListener("click", function () { changeTrack(1); });
  volInput.addEventListener("input", function () {
    var v = Math.max(0, Math.min(1, parseFloat(volInput.value) / 100));
    volume = v;
    writeStore("localStorage", KEYS.volume, String(v));
    updateVolumeUI();
    if (audio) audio.volume = v;
    if (eng && playing && track && track.kind === "synth") {
      var ctx = eng.ctx;
      var g = eng.master.gain;
      var now = ctx.currentTime;
      g.cancelScheduledValues(now);
      g.setValueAtTime(Math.max(0.0001, g.value), now);
      g.exponentialRampToValueAtTime(Math.max(0.0002, targetGain()), now + 0.08);
    }
  });

  /* 初始化 */
  updateTrackUI();
  updateVolumeUI();
  updatePlayingUI();
  if (readStore("localStorage", KEYS.open) === "1") setOpen(true, false);
  else setOpen(false, false);
  loadPlaylist();

  if (readStore("sessionStorage", KEYS.resume) === "1") {
    resumeWanted = true;
    armResume();
  }
})();
