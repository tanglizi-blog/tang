/* 糖栗子 · 冬日飘雪（轻量 Canvas，尊重减少动态效果偏好） */
(function () {
  "use strict";

  var canvas = document.getElementById("snowfall");
  if (!canvas || !canvas.getContext) return;

  var reduceMotion = false;
  try {
    reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch (e) {}
  if (reduceMotion) {
    canvas.hidden = true;
    return;
  }

  var ctx = canvas.getContext("2d");
  if (!ctx) return;

  var flakes = [];
  var width = 0;
  var height = 0;
  var dpr = 1;
  var running = false;
  var lastTime = 0;
  var elapsed = 0;
  var rafId = 0;
  var resizeTimer = 0;
  var colors = { flake: "rgba(120, 150, 170, 0.5)", soft: "rgba(120, 150, 170, 0.32)" };

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function readColors() {
    try {
      var styles = window.getComputedStyle(document.documentElement);
      var flake = styles.getPropertyValue("--snow-flake").trim();
      var soft = styles.getPropertyValue("--snow-soft").trim();
      if (flake) colors.flake = flake;
      if (soft) colors.soft = soft;
    } catch (e) {}
  }

  function makeFlake(initial) {
    var crystal = Math.random() < 0.16;
    var r = crystal ? 2.7 + Math.random() * 2.1 : 0.7 + Math.random() * 1.5;
    var startX = Math.random() * width;
    return {
      x: startX,
      y: initial ? Math.random() * height : -12 - Math.random() * 40,
      r: r,
      crystal: crystal,
      speed: (crystal ? 14 + Math.random() * 14 : 20 + Math.random() * 26),
      drift: 8 + Math.random() * 20,
      sway: 0.35 + Math.random() * 0.65,
      phase: Math.random() * Math.PI * 2,
      xBase: startX,
      spin: (Math.random() - 0.5) * 0.9,
      angle: Math.random() * Math.PI,
      alpha: crystal ? 0.34 + Math.random() * 0.3 : 0.26 + Math.random() * 0.4
    };
  }

  function buildFlakes() {
    var target = clamp(Math.round((width * height) / 26000), 24, 74);
    flakes = [];
    for (var i = 0; i < target; i++) flakes.push(makeFlake(true));
  }

  function resize() {
    width = window.innerWidth || document.documentElement.clientWidth || 1;
    height = window.innerHeight || document.documentElement.clientHeight || 1;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = width + "px";
    canvas.style.height = height + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    buildFlakes();
  }

  function drawCrystal(x, y, r, angle, color, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (var i = 0; i < 3; i++) {
      var a = (Math.PI / 3) * i;
      var dx = Math.cos(a) * r;
      var dy = Math.sin(a) * r;
      ctx.moveTo(-dx, -dy);
      ctx.lineTo(dx, dy);
    }
    ctx.stroke();
    ctx.restore();
  }

  function tick(now) {
    if (!running) return;
    if (!lastTime) lastTime = now;
    var dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    elapsed += dt;

    ctx.clearRect(0, 0, width, height);

    var wind = Math.sin(elapsed * 0.12) * 9;
    for (var i = 0; i < flakes.length; i++) {
      var f = flakes[i];
      f.y += f.speed * dt;
      var sway = Math.sin(elapsed * f.sway + f.phase) * f.drift;
      f.x = f.xBase + sway + wind;
      f.angle += f.spin * dt;

      if (f.y > height + 14) {
        f.y = -12 - Math.random() * 24;
        f.xBase = Math.random() * width;
      }
      if (f.xBase < -24) f.xBase += width + 48;
      if (f.xBase > width + 24) f.xBase -= width + 48;

      if (f.crystal) {
        drawCrystal(f.x, f.y, f.r, f.angle, colors.flake, f.alpha);
      } else {
        ctx.globalAlpha = f.alpha;
        ctx.fillStyle = colors.soft;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    rafId = window.requestAnimationFrame(tick);
  }

  function start() {
    if (running || document.hidden) return;
    running = true;
    lastTime = 0;
    rafId = window.requestAnimationFrame(tick);
  }

  function stop() {
    running = false;
    if (rafId) window.cancelAnimationFrame(rafId);
    rafId = 0;
  }

  readColors();
  resize();
  start();

  try {
    var themeObserver = new MutationObserver(readColors);
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  } catch (e) {}

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) stop();
    else start();
  });

  window.addEventListener("resize", function () {
    if (resizeTimer) window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(function () {
      resize();
      if (!running) drawStaticFrame();
    }, 140);
  });

  function drawStaticFrame() {
    elapsed = 0;
    ctx.clearRect(0, 0, width, height);
    for (var i = 0; i < flakes.length; i++) {
      var f = flakes[i];
      if (f.crystal) drawCrystal(f.xBase, f.y, f.r, f.angle, colors.flake, f.alpha);
      else {
        ctx.globalAlpha = f.alpha;
        ctx.fillStyle = colors.soft;
        ctx.beginPath();
        ctx.arc(f.xBase, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
})();
