/* 糖栗子 · 交互脚本（无第三方依赖） */
(function () {
  "use strict";

  var root = document.documentElement;

  /* ---------- 1. 深浅色主题切换 ---------- */
  var toggle = document.getElementById("themeToggle");
  var themeMeta = document.querySelector('meta[name="theme-color"]');

  function applyTheme(theme) {
    root.dataset.theme = theme;
    if (themeMeta) {
      themeMeta.setAttribute("content", theme === "dark" ? "#151210" : "#f6f2ea");
    }
    if (toggle) {
      toggle.setAttribute(
        "aria-label",
        theme === "dark" ? "切换到浅色模式" : "切换到深色模式"
      );
    }
  }

  applyTheme(root.dataset.theme === "dark" ? "dark" : "light");

  if (toggle) {
    toggle.addEventListener("click", function () {
      var next = root.dataset.theme === "dark" ? "light" : "dark";
      applyTheme(next);
      try {
        localStorage.setItem("blog-theme", next);
      } catch (e) {}
    });
  }

  // 用户没有手动选择过时，跟随系统主题变化
  try {
    var media = window.matchMedia("(prefers-color-scheme: dark)");
    var onChange = function (event) {
      var saved = null;
      try {
        saved = localStorage.getItem("blog-theme");
      } catch (e) {}
      if (!saved) applyTheme(event.matches ? "dark" : "light");
    };
    if (media.addEventListener) media.addEventListener("change", onChange);
    else if (media.addListener) media.addListener(onChange);
  } catch (e) {}

  /* ---------- 2. 代码块：语言标签 + 一键复制 ---------- */
  function fallbackCopy(text, done) {
    var area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.top = "-1000px";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    try {
      document.execCommand("copy");
      done();
    } catch (e) {}
    document.body.removeChild(area);
  }

  var blocks = document.querySelectorAll(".prose pre");
  Array.prototype.forEach.call(blocks, function (pre) {
    var code = pre.querySelector("code");
    var lang = "";
    if (code) {
      var match = code.className.match(/language-([\w+#-]+)/);
      if (match) lang = match[1];
    }

    var wrap = document.createElement("div");
    wrap.className = "code-block";
    if (lang) wrap.setAttribute("data-lang", lang);

    pre.parentNode.insertBefore(wrap, pre);
    wrap.appendChild(pre);

    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "copy-btn";
    btn.textContent = "复制";
    btn.setAttribute("aria-label", "复制代码");
    wrap.appendChild(btn);

    var timer = null;
    btn.addEventListener("click", function () {
      var text = code ? code.innerText : pre.innerText;
      var done = function () {
        btn.textContent = "已复制";
        btn.classList.add("is-done");
        window.clearTimeout(timer);
        timer = window.setTimeout(function () {
          btn.textContent = "复制";
          btn.classList.remove("is-done");
        }, 1800);
      };

      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, function () {
          fallbackCopy(text, done);
        });
      } else {
        fallbackCopy(text, done);
      }
    });
  });

  /* ---------- 3. 文章页阅读进度条 ---------- */
  var bar = document.getElementById("progress");
  if (bar && document.body.classList.contains("is-post")) {
    var ticking = false;

    var updateProgress = function () {
      var doc = document.documentElement;
      var max = doc.scrollHeight - window.innerHeight;
      var ratio = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      bar.style.width = (ratio * 100).toFixed(2) + "%";
      ticking = false;
    };

    window.addEventListener(
      "scroll",
      function () {
        if (!ticking) {
          ticking = true;
          window.requestAnimationFrame(updateProgress);
        }
      },
      { passive: true }
    );
    window.addEventListener("resize", updateProgress, { passive: true });
    updateProgress();
  }

  /* ---------- 4. 正文里的外部链接，在新窗口打开 ---------- */
  var links = document.querySelectorAll(".prose a[href^='http']");
  Array.prototype.forEach.call(links, function (link) {
    if (link.hostname && link.hostname !== window.location.hostname) {
      link.target = "_blank";
      link.rel = "noopener noreferrer";
    }
  });
})();
