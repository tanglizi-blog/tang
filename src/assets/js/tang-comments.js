/* 糖栗子 · 文章留言区（游客免登录留言）· Firefly 移植版 */
(function () {
  "use strict";

  var root = document.getElementById("comments");
  if (!root) return;
  if (root.dataset.tangBound === "1") return;
  root.dataset.tangBound = "1";

  var API = String(root.dataset.api || "").replace(/\/+$/, "");
  var SHARECODE = root.dataset.sharecode || "";
  var POST_SLUG = root.dataset.post || "";
  var AUTHOR_KEY = "blog-comment-author";

  if (!API || !POST_SLUG) {
    root.hidden = true;
    return;
  }

  var listEl = document.getElementById("commentsList");
  var countEl = document.getElementById("commentsCount");
  var formEl = document.getElementById("commentForm");
  var nameEl = document.getElementById("commentAuthor");
  var contentEl = document.getElementById("commentContent");
  var hpEl = document.getElementById("commentWebsite");
  var hintEl = document.getElementById("commentHint");
  var submitBtn = document.getElementById("commentSubmit");
  var submitLabel = submitBtn ? submitBtn.querySelector(".comment-submit-label") : null;
  var comments = [];
  var sending = false;
  var hintTimer = null;

  function apiUrl(path, params) {
    var qs = new URLSearchParams();
    if (SHARECODE) qs.set("sharecode", SHARECODE);
    if (params) {
      Object.keys(params).forEach(function (key) {
        if (params[key] !== undefined && params[key] !== null) qs.set(key, params[key]);
      });
    }
    var query = qs.toString();
    return API + path + (query ? "?" + query : "");
  }

  function pad(n) {
    return n < 10 ? "0" + n : String(n);
  }

  function formatDate(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return iso || "";
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + " " + pad(d.getHours()) + ":" + pad(d.getMinutes());
  }

  function avatarTone(name) {
    var hash = 0;
    var text = String(name || "客");
    for (var i = 0; i < text.length; i++) hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
    return hash % 6;
  }

  function firstChar(name) {
    var chars = Array.from(String(name || "客").trim());
    return chars.length ? chars[0].toUpperCase() : "客";
  }

  function setCount(count) {
    countEl.textContent = count + " 条留言";
  }

  function setHint(text, isError) {
    if (hintTimer) {
      window.clearTimeout(hintTimer);
      hintTimer = null;
    }
    hintEl.textContent = text;
    hintEl.classList.toggle("is-error", !!isError);
  }

  function defaultHint() {
    var length = contentEl.value.length;
    if (length > 0) setHint("还可输入 " + Math.max(0, 600 - length) + " 字");
    else setHint("最多 600 字 · 提交后公开展示");
  }

  function buildComment(comment, index, fresh) {
    var article = document.createElement("article");
    article.className = "comment" + (fresh ? " is-fresh" : "");
    article.id = "comment-" + comment.id;

    var avatar = document.createElement("span");
    avatar.className = "comment-avatar tone-" + avatarTone(comment.author);
    avatar.setAttribute("aria-hidden", "true");
    avatar.textContent = firstChar(comment.author);
    article.appendChild(avatar);

    var main = document.createElement("div");
    main.className = "comment-main";

    var meta = document.createElement("header");
    meta.className = "comment-meta";

    var author = document.createElement("span");
    author.className = "comment-author";
    author.textContent = comment.author;
    meta.appendChild(author);

    var time = document.createElement("time");
    time.className = "comment-time";
    time.dateTime = comment.created_at;
    time.textContent = formatDate(comment.created_at);
    meta.appendChild(time);

    var floor = document.createElement("span");
    floor.className = "comment-floor";
    floor.textContent = "#" + (index + 1);
    meta.appendChild(floor);

    main.appendChild(meta);

    var text = document.createElement("p");
    text.className = "comment-text";
    text.textContent = comment.content;
    main.appendChild(text);

    article.appendChild(main);
    return article;
  }

  function renderEmpty() {
    listEl.textContent = "";
    var box = document.createElement("div");
    box.className = "comments-empty";
    box.innerHTML = '<span class="comments-empty-mark" aria-hidden="true">“</span><p class="comments-empty-title">还没有留言</p><p class="comments-empty-text">来留下第一条吧，说点什么都可以。</p>';
    listEl.appendChild(box);
  }

  function renderError(message) {
    listEl.textContent = "";
    var box = document.createElement("div");
    box.className = "comments-empty comments-error";
    var p = document.createElement("p");
    p.className = "comments-empty-text";
    p.textContent = message || "留言加载失败，请稍后再试。";
    box.appendChild(p);
    var retry = document.createElement("button");
    retry.type = "button";
    retry.className = "btn btn-ghost comments-retry";
    retry.textContent = "重新加载";
    retry.addEventListener("click", loadComments);
    box.appendChild(retry);
    listEl.appendChild(box);
  }

  function renderComments(freshId) {
    if (!comments.length) {
      renderEmpty();
      return;
    }
    listEl.textContent = "";
    comments.forEach(function (comment, index) {
      listEl.appendChild(buildComment(comment, index, comment.id === freshId));
    });
  }

  function loadComments() {
    listEl.textContent = "";
    var loading = document.createElement("p");
    loading.className = "comments-state";
    loading.textContent = "正在加载留言…";
    listEl.appendChild(loading);
    fetch(apiUrl("/comments", { post: POST_SLUG }), { headers: { Accept: "application/json" } })
      .then(function (res) {
        return res.json().catch(function () { return null; }).then(function (data) {
          if (!res.ok) throw new Error((data && data.error) || "留言加载失败");
          return data;
        });
      })
      .then(function (data) {
        comments = (data && data.comments) || [];
        setCount(comments.length);
        renderComments();
      })
      .catch(function () {
        countEl.textContent = "—";
        renderError("留言服务暂时连不上，请稍后再试。");
      });
  }

  function setSending(busy) {
    sending = busy;
    submitBtn.disabled = busy;
    submitBtn.classList.toggle("is-loading", busy);
    if (submitLabel) submitLabel.textContent = busy ? "正在发送…" : "发表留言";
  }

  function validateForm() {
    var author = nameEl.value.trim();
    var content = contentEl.value.trim();
    if (!author) {
      setHint("请先填写昵称", true);
      nameEl.focus();
      return null;
    }
    if (Array.from(author).length > 24) {
      setHint("昵称最多 24 个字", true);
      nameEl.focus();
      return null;
    }
    if (!content) {
      setHint("留言内容不能为空", true);
      contentEl.focus();
      return null;
    }
    if (content.length > 600) {
      setHint("留言最多 600 字", true);
      contentEl.focus();
      return null;
    }
    return { author: author, content: content };
  }

  function handleSubmit(event) {
    event.preventDefault();
    if (sending) return;
    var values = validateForm();
    if (!values) return;
    var payload = {
      post: POST_SLUG,
      author: values.author,
      content: values.content,
      website: hpEl ? hpEl.value : ""
    };
    setSending(true);
    setHint("正在发布留言…");
    fetch(apiUrl("/comments"), {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(payload)
    })
      .then(function (res) {
        return res.json().catch(function () { return null; }).then(function (data) {
          if (!res.ok) {
            var error = new Error((data && data.error) || "留言提交失败，请稍后再试");
            error.status = res.status;
            throw error;
          }
          return data;
        });
      })
      .then(function (data) {
        var comment = data && data.comment;
        if (!comment) throw new Error("留言提交失败，请稍后再试");
        comments.push(comment);
        try { localStorage.setItem(AUTHOR_KEY, values.author); } catch (e) {}
        contentEl.value = "";
        setSending(false);
        setCount(comments.length);
        renderComments(comment.id);
        setHint("留言已发布，谢谢你！");
        hintEl.classList.add("is-success");
        window.setTimeout(function () { hintEl.classList.remove("is-success"); }, 2600);
        var fresh = document.getElementById("comment-" + comment.id);
        if (fresh) fresh.scrollIntoView({ block: "nearest", behavior: "smooth" });
      })
      .catch(function (err) {
        setSending(false);
        var message = err && err.message ? err.message : "留言提交失败，请稍后再试";
        if (err && err.status === 429) message = "留言太频繁了，请稍等一会儿再发";
        setHint(message, true);
        defaultCountdownRestore();
      });
  }

  function defaultCountdownRestore() {
    if (hintTimer) window.clearTimeout(hintTimer);
    hintTimer = window.setTimeout(function () {
      if (hintEl.classList.contains("is-error")) defaultHint();
    }, 4000);
  }

  try {
    var savedName = localStorage.getItem(AUTHOR_KEY);
    if (savedName && !nameEl.value) nameEl.value = savedName;
  } catch (e) {}

  contentEl.addEventListener("input", defaultHint);
  nameEl.addEventListener("input", function () {
    if (hintEl.classList.contains("is-error")) defaultHint();
  });
  formEl.addEventListener("submit", handleSubmit);

  defaultHint();
  loadComments();
})();
