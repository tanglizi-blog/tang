/* 糖栗子 · 背景音乐播放器（Firefly 移植版）
   播放后台「电台管理」配置的音频直链（HTMLAudioElement）。
   曲目名称与音频直链由博客后端提供；歌单为空或读取失败时不显示播放器。 */
(function () {
  "use strict";

  var root = document.getElementById("musicPlayer");
  if (!root) return;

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

  /* ---------- 1. 状态 ---------- */
  var playlist = [];
  var current = 0;
  var track = null;
  var playing = false;
  var audio = null;
  var urlFailures = 0;
  var volume = 0.55;
  var resumeWanted = false;
  var resumeHandler = null;
  var resumeFlag = false;
  var uiFrame = null;
  var pendingTrackId = readStore("localStorage", KEYS.track) || null;

  var savedVol = parseFloat(readStore("localStorage", KEYS.volume));
  if (!isNaN(savedVol) && savedVol >= 0 && savedVol <= 1) volume = savedVol;
  if (readStore("sessionStorage", KEYS.resume) === "1") resumeFlag = true;

  function clampVolume(v) {
    return Math.max(0, Math.min(1, v));
  }

  /* ---------- 2. 音频播放 ---------- */
  function ensureAudio() {
    if (audio) return audio;
    audio = new Audio();
    audio.preload = "none";
    audio.volume = clampVolume(volume);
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
      if (track) updateProgress();
    });
    audio.addEventListener("durationchange", function () {
      if (track) updateProgress();
    });
    return audio;
  }

  function handleAudioFailure() {
    if (!playing || !track || !audio || audio.dataset.trackId !== track.id) return;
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

  function playUrl() {
    var el = ensureAudio();
    disarmResume();
    setNote("");
    if (urlFailures >= playlist.length) urlFailures = 0;
    if (el.dataset.trackId !== track.id) {
      el.pause();
      el.src = track.url;
      el.dataset.trackId = track.id;
      el.load();
    }
    el.volume = clampVolume(volume);
    playing = true;
    writeStore("sessionStorage", KEYS.resume, "1");
    updatePlayingUI();
    loopProgress();
    var p = el.play();
    if (p && p.catch) {
      p.catch(function (err) {
        if (!err || err.name === "AbortError") return;
        if (err.name === "NotAllowedError") {
          if (playing && track) {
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
    playUrl();
  }

  function pause() {
    if (!playing) return;
    playing = false;
    disarmResume();
    writeStore("sessionStorage", KEYS.resume, null);
    if (audio) audio.pause();
    updatePlayingUI();
    updateProgress();
  }

  function togglePlay() {
    if (playing) pause();
    else play();
  }

  function selectTrack(index) {
    if (!playlist.length) return;
    pendingTrackId = null;
    current = ((index % playlist.length) + playlist.length) % playlist.length;
    track = playlist[current];
    writeStore("localStorage", KEYS.track, track.id);
    updateTrackUI();
    updateProgress();
  }

  function changeTrack(delta, keepFailures) {
    if (!playlist.length) return;
    var continuePlaying = playing || resumeWanted;
    if (playing) {
      playing = false;
      if (audio) audio.pause();
    }
    if (!keepFailures) urlFailures = 0;
    disarmResume();
    selectTrack(current + delta);
    setNote("");
    if (continuePlaying) play();
  }

  /* ---------- 3. 界面 ---------- */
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
    root.dataset.trackKind = "url";
    durationEl.textContent = "--:--";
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

  function hidePlayer() {
    playing = false;
    if (audio) {
      try { audio.pause(); } catch (e) {}
      try {
        audio.removeAttribute("src");
        delete audio.dataset.trackId;
        audio.load();
      } catch (e) {}
    }
    disarmResume();
    resumeWanted = false;
    resumeFlag = false;
    writeStore("sessionStorage", KEYS.resume, null);
    playlist = [];
    track = null;
    current = 0;
    urlFailures = 0;
    setNote("");
    setOpen(false, false);
    root.hidden = true;
    updatePlayingUI();
  }

  /* ---------- 4. 远端歌单（后台「电台管理」维护的直链曲目） ---------- */
  function applyRemotePlaylist(remote) {
    var next = [];
    var seen = {};
    (remote || []).forEach(function (item) {
      if (!item || typeof item.id !== "string" || seen[item.id]) return;
      if (item.kind !== "url" || !item.url) return;
      seen[item.id] = true;
      var title = String(item.title || "").trim() || "未命名曲目";
      next.push({ id: item.id, kind: "url", title: title, url: String(item.url) });
    });
    if (!next.length) {
      hidePlayer();
      return;
    }

    var desiredId = pendingTrackId || (track ? track.id : "");
    pendingTrackId = null;
    var oldTrackId = track ? track.id : "";
    var oldIndex = current;
    var found = -1;
    for (var i = 0; i < next.length; i++) {
      if (next[i].id === desiredId) { found = i; break; }
    }
    playlist = next;
    current = found >= 0 ? found : Math.max(0, Math.min(oldIndex, playlist.length - 1));
    track = playlist[current];
    if (track.id !== oldTrackId && playing) {
      playing = false;
      if (audio) audio.pause();
      urlFailures = 0;
    }
    root.hidden = false;
    updateTrackUI();
    updateProgress();
    if (playing) play();

    if (resumeFlag) {
      resumeFlag = false;
      if (!playing) {
        resumeWanted = true;
        armResume();
      }
    }
  }

  function loadPlaylist() {
    if (!API || !window.fetch) {
      hidePlayer();
      return;
    }
    var url = API + "/music" + (SHARECODE ? "?sharecode=" + encodeURIComponent(SHARECODE) : "");
    fetch(url, { headers: { Accept: "application/json" } })
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (data) {
        if (data && data.tracks && data.tracks.length) applyRemotePlaylist(data.tracks);
        else hidePlayer();
      })
      .catch(function () { hidePlayer(); });
  }

  /* ---------- 5. 事件绑定与初始化 ---------- */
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
    volume = clampVolume(parseFloat(volInput.value) / 100);
    writeStore("localStorage", KEYS.volume, String(volume));
    updateVolumeUI();
    if (audio) audio.volume = volume;
  });

  updateVolumeUI();
  updatePlayingUI();
  if (readStore("localStorage", KEYS.open) === "1") setOpen(true, false);
  else setOpen(false, false);
  loadPlaylist();
})();
