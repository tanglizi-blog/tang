/* 糖栗子 · 暖阳光瓣（柔粉花瓣 + 暖光微尘，轻量 Canvas，尊重减少动态效果偏好） */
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

  var particles = [];
  var width = 0;
  var height = 0;
  var dpr = 1;
  var running = false;
  var lastTime = 0;
  var elapsed = 0;
  var rafId = 0;
  var resizeTimer = 0;
  var colors = { petal: "rgba(236, 130, 162, 0.55)", mote: "rgba(255, 214, 222, 0.5)" };

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function readColors() {
    try {
      var styles = window.getComputedStyle(document.documentElement);
      var flake = styles.getPropertyValue("--snow-flake").trim();
      var soft = styles.getPropertyValue("--snow-soft").trim();
      if (flake) colors.petal = flake;
      if (soft) colors.mote = soft;
    } catch (e) {}
  }

  function makeParticle(initial) {
    var isPetal = Math.random() < 0.55;
    var rx = isPetal ? 2.4 + Math.random() * 3.2 : 0.7 + Math.random() * 1.5;
    var startX = Math.random() * width;
    return {
      x: startX,
      xBase: startX,
      y: initial ? Math.random() * height : -12 - Math.random() * 36,
      petal: isPetal,
      r: rx,
      squash: 0.45 + Math.random() * 0.25,
      speed: isPetal ? 9 + Math.random() * 15 : 6 + Math.random() * 12,
      drift: isPetal ? 12 + Math.random() * 20 : 6 + Math.random() * 12,
      sway: 0.3 + Math.random() * 0.55,
      phase: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 0.9,
      angle: Math.random() * Math.PI,
      alpha: isPetal ? 0.34 + Math.random() * 0.42 : 0.18 + Math.random() * 0.36
    };
  }

  function buildParticles() {
    var target = clamp(Math.round((width * height) / 30000), 16, 54);
    particles = [];
    for (var i = 0; i < target; i++) particles.push(makeParticle(true));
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
    buildParticles();
  }

  function drawParticle(p) {
    if (p.petal) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = colors.petal;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.r, p.r * p.squash, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = colors.mote;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function tick(now) {
    if (!running) return;
    if (!lastTime) lastTime = now;
    var dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    elapsed += dt;

    ctx.clearRect(0, 0, width, height);

    var wind = Math.sin(elapsed * 0.1) * 8;
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      p.y += p.speed * dt;
      var sway = Math.sin(elapsed * p.sway + p.phase) * p.drift;
      p.x = p.xBase + sway + wind;
      p.angle += p.spin * dt;

      if (p.y > height + 14) {
        p.y = -12 - Math.random() * 24;
        p.xBase = Math.random() * width;
      }
      if (p.xBase < -24) p.xBase += width + 48;
      if (p.xBase > width + 24) p.xBase -= width + 48;

      drawParticle(p);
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
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class"] });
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
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      drawParticle({ x: p.xBase, y: p.y, petal: p.petal, r: p.r, squash: p.squash, angle: p.angle, alpha: p.alpha });
    }
    ctx.globalAlpha = 1;
  }
})();
