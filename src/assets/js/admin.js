/* 糖栗子 · 管理后台脚本（GitHub OAuth 登录 + 文章编辑 + 留言管理） */
(function () {
  "use strict";

  var body = document.body;
  var API = String(body.dataset.api || "").replace(/\/+$/, "");
  var SHARECODE = body.dataset.sharecode || "";
  var HOME = body.dataset.home || "/";
  var TOKEN_KEY = "tang-admin-session";
  var STATE_KEY = "tang-oauth-state";
  var THEME_KEY = "blog-theme";
  var SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,58}[a-z0-9])?$/;
  var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

  function $(id) {
    return document.getElementById(id);
  }

  var el = {
    boot: $("adminBoot"),
    loginView: $("adminLoginView"),
    shell: $("adminShell"),
    loginBtn: $("githubLoginBtn"),
    loginLabel: $("githubLoginLabel"),
    loginError: $("loginError"),
    loginLoading: $("loginLoading"),
    userBox: $("adminUser"),
    avatar: $("adminAvatar"),
    loginName: $("adminLogin"),
    logoutBtn: $("adminLogout"),
    themeBtn: $("adminTheme"),
    postList: $("postList"),
    postSearch: $("postSearch"),
    postTotal: $("postTotal"),
    postDraftCount: $("postDraftCount"),
    newPostBtn: $("newPostBtn"),
    emptyNewBtn: $("emptyNewBtn"),
    emptyView: $("editorEmpty"),
    editorView: $("editorView"),
    commentsView: $("commentsAdminView"),
    openCommentsBtn: $("openCommentsAdmin"),
    adminCommentCount: $("adminCommentCount"),
    commentsList: $("commentsAdminList"),
    commentsTotal: $("commentsTotal"),
    commentsBack: $("commentsBackBtn"),
    commentsRefresh: $("commentsRefreshBtn"),
    editorKicker: $("editorKicker"),
    editorHeading: $("editorHeading"),
    viewOnline: $("viewOnlineBtn"),
    cancelEdit: $("cancelEditBtn"),
    saveBtn: $("savePostBtn"),
    saveLabel: $("saveLabel"),
    saveSpinner: $("saveSpinner"),
    title: $("postTitle"),
    slug: $("postSlug"),
    slugHint: $("slugHint"),
    date: $("postDate"),
    tags: $("postTags"),
    draft: $("postDraft"),
    description: $("postDescription"),
    body: $("postBody"),
    bodyCount: $("bodyCount"),
    dirtyState: $("dirtyState"),
    preview: $("postPreview"),
    tabWrite: $("tabWrite"),
    tabPreview: $("tabPreview"),
    toolbar: $("mdToolbar"),
    toast: $("adminToast")
  };

  var token = readToken();
  var config = null;
  var md = null;
  var saving = false;
  var toastTimer = null;
  var state = {
    user: null,
    posts: [],
    current: null,
    isNew: false,
    baseline: "",
    view: "empty",
    previewMode: false
  };

  /* ---------- 基础工具 ---------- */
  function readToken() {
    try { return localStorage.getItem(TOKEN_KEY) || ""; } catch (e) { return ""; }
  }

  function saveToken(value) {
    token = value || "";
    try {
      if (token) localStorage.setItem(TOKEN_KEY, token);
      else localStorage.removeItem(TOKEN_KEY);
    } catch (e) {}
  }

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

  async function apiFetch(path, options) {
    options = options || {};
    var headers = { Accept: "application/json" };
    var method = options.method || (options.body !== undefined ? "POST" : "GET");
    if (options.body !== undefined) headers["Content-Type"] = "application/json";
    if (token) headers.Authorization = "Bearer " + token;
    var res;
    try {
      res = await fetch(apiUrl(path, options.query), {
        method: method,
        headers: headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined
      });
    } catch (e) {
      var netErr = new Error("网络连接失败，请检查网络后再试");
      netErr.network = true;
      throw netErr;
    }
    var data = null;
    try { data = await res.json(); } catch (e2) {}
    if (!res.ok) {
      var err = new Error((data && data.error) || "请求失败（" + res.status + "）");
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  function toast(message, type) {
    if (!el.toast) return;
    el.toast.textContent = message;
    el.toast.className = "admin-toast" + (type ? " is-" + type : "");
    el.toast.hidden = false;
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      el.toast.hidden = true;
    }, type === "error" ? 5600 : 4200);
  }

  function showLogin(message) {
    el.boot.hidden = true;
    el.shell.hidden = true;
    el.userBox.hidden = true;
    el.loginView.hidden = false;
    el.loginBtn.disabled = false;
    el.loginLabel.textContent = "使用 GitHub 账号登录";
    el.loginLoading.hidden = true;
    if (message) {
      el.loginError.textContent = message;
      el.loginError.hidden = false;
    } else {
      el.loginError.hidden = true;
    }
  }

  function showBoot() {
    el.boot.hidden = false;
    el.loginView.hidden = true;
    el.shell.hidden = true;
    el.userBox.hidden = true;
  }

  function cleanUrl() {
    try {
      window.history.replaceState({}, "", window.location.pathname);
    } catch (e) {}
  }

  function handleAuthError(err) {
    if (err && err.status === 401) {
      saveToken("");
      state.user = null;
      state.current = null;
      showLogin("登录已过期，请重新使用管理员 GitHub 账号登录");
      return true;
    }
    return false;
  }

  /* ---------- 主题 ---------- */
  function syncThemeMeta() {
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", document.documentElement.dataset.theme === "dark" ? "#151210" : "#f6f2ea");
  }

  function initTheme() {
    syncThemeMeta();
    el.themeBtn.addEventListener("click", function () {
      var next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = next;
      try { localStorage.setItem(THEME_KEY, next); } catch (e) {}
      syncThemeMeta();
    });
  }

  /* ---------- 启动 / 登录 ---------- */
  async function boot() {
    initTheme();
    if (!API) {
      showLogin("后台服务地址尚未配置，暂时无法登录");
      return;
    }
    var params = new URLSearchParams(window.location.search);
    if (params.get("error")) {
      cleanUrl();
      showLogin(params.get("error") === "access_denied" ? "你取消了 GitHub 授权，登录未完成。" : "GitHub 授权失败，请重试。");
      return;
    }
    if (params.get("code")) {
      await handleOAuthCallback(params);
      return;
    }
    if (!token) {
      showLogin();
      return;
    }
    showBoot();
    try {
      var me = await apiFetch("/auth/me");
      state.user = me.user;
      enterApp();
    } catch (err) {
      if (err.status === 401) {
        saveToken("");
        showLogin();
      } else {
        showLogin(err.message || "无法连接后台服务，请稍后重试");
      }
    }
  }

  function randomState() {
    var bytes = new Uint8Array(16);
    if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(bytes);
    else for (var i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
    return Array.prototype.map.call(bytes, function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
  }

  async function loadConfig() {
    if (config) return config;
    config = await apiFetch("/config");
    return config;
  }

  async function startGithubLogin() {
    el.loginError.hidden = true;
    el.loginBtn.disabled = true;
    el.loginLabel.textContent = "正在前往 GitHub…";
    try {
      var cfg = await loadConfig();
      if (!cfg.oauth_enabled) {
        throw new Error("后台登录尚未配置完成，请联系站点维护者");
      }
      var oauthState = randomState();
      try { sessionStorage.setItem(STATE_KEY, oauthState); } catch (e) {}
      var qs = new URLSearchParams({
        client_id: cfg.github_client_id,
        redirect_uri: cfg.redirect_uri,
        scope: "public_repo read:user",
        state: oauthState,
        allow_signup: "false"
      });
      window.location.href = "https://github.com/login/oauth/authorize?" + qs.toString();
    } catch (err) {
      el.loginBtn.disabled = false;
      el.loginLabel.textContent = "使用 GitHub 账号登录";
      el.loginError.textContent = err.message || "登录启动失败，请重试";
      el.loginError.hidden = false;
    }
  }

  async function handleOAuthCallback(params) {
    var code = params.get("code");
    var returnedState = params.get("state") || "";
    var savedState = "";
    try { savedState = sessionStorage.getItem(STATE_KEY) || ""; } catch (e) {}
    try { sessionStorage.removeItem(STATE_KEY); } catch (e) {}
    cleanUrl();
    showLogin();
    if (!savedState || returnedState !== savedState) {
      el.loginError.textContent = "登录校验失败，请重新点击登录";
      el.loginError.hidden = false;
      return;
    }
    el.loginBtn.disabled = true;
    el.loginLabel.textContent = "正在完成登录…";
    el.loginLoading.hidden = false;
    try {
      var cfg = await loadConfig();
      if (!cfg.oauth_enabled) throw new Error("后台登录尚未配置完成，请联系站点维护者");
      var data = await apiFetch("/auth/github", {
        method: "POST",
        body: { code: code, redirect_uri: cfg.redirect_uri }
      });
      saveToken(data.session_token);
      state.user = data.user;
      el.loginLoading.hidden = true;
      enterApp();
    } catch (err) {
      el.loginLoading.hidden = true;
      el.loginBtn.disabled = false;
      el.loginLabel.textContent = "使用 GitHub 账号登录";
      el.loginError.textContent = err.message || "登录失败，请重试";
      el.loginError.hidden = false;
    }
  }

  async function logout() {
    var current = token;
    saveToken("");
    state.user = null;
    state.current = null;
    state.isNew = false;
    state.posts = [];
    if (current) {
      fetch(apiUrl("/auth/logout"), {
        method: "POST",
        headers: { Authorization: "Bearer " + current, "Content-Type": "application/json" },
        body: "{}"
      }).catch(function () {});
    }
    showLogin();
  }

  function enterApp() {
    el.boot.hidden = true;
    el.loginView.hidden = true;
    el.shell.hidden = false;
    el.userBox.hidden = false;
    var user = state.user || {};
    el.loginName.textContent = "@" + (user.login || "");
    if (user.avatar_url) {
      el.avatar.hidden = false;
      el.avatar.src = user.avatar_url;
      el.avatar.alt = "@" + (user.login || "");
    } else {
      el.avatar.hidden = true;
    }
    el.postSearch.value = "";
    state.view = "empty";
    state.current = null;
    state.isNew = false;
    el.editorView.hidden = true;
    el.commentsView.hidden = true;
    el.emptyView.hidden = false;
    loadPosts();
    refreshCommentCount();
  }

  /* ---------- 文章列表 ---------- */
  function localToday() {
    var d = new Date();
    return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
  }

  function normalizeSlugInput(value) {
    return String(value || "").trim().toLowerCase().replace(/\s+/g, "-");
  }

  function upsertLocalPost(post) {
    if (!post || !post.slug) return;
    var idx = state.posts.findIndex(function (p) { return p.slug === post.slug; });
    if (idx >= 0) state.posts[idx] = post;
    else state.posts.unshift(post);
    state.posts.sort(function (a, b) {
      return String(b.date || "").localeCompare(String(a.date || "")) || String(b.slug).localeCompare(String(a.slug));
    });
  }

  async function loadPosts(silent) {
    if (!silent) {
      el.postList.textContent = "";
      var loading = document.createElement("p");
      loading.className = "post-list-empty";
      loading.textContent = "正在读取文章…";
      el.postList.appendChild(loading);
    }
    try {
      var data = await apiFetch("/admin/posts");
      state.posts = data.posts || [];
      renderPostList();
      updateStats();
    } catch (err) {
      if (handleAuthError(err)) return;
      if (!silent) {
        el.postList.textContent = "";
        var errorP = document.createElement("p");
        errorP.className = "post-list-empty";
        errorP.textContent = "文章列表加载失败：" + err.message;
        el.postList.appendChild(errorP);
        toast(err.message, "error");
      }
    }
  }

  function renderPostList() {
    var query = el.postSearch.value.trim().toLowerCase();
    var posts = state.posts.filter(function (post) {
      if (!query) return true;
      var haystack = [post.title, post.slug].concat(post.tags || []).join(" ").toLowerCase();
      return haystack.indexOf(query) >= 0;
    });
    el.postList.textContent = "";
    if (!posts.length) {
      var empty = document.createElement("p");
      empty.className = "post-list-empty";
      empty.textContent = state.posts.length ? "没有找到匹配的文章" : "还没有文章，点击右上角「新建」开始写作吧。";
      el.postList.appendChild(empty);
      return;
    }
    posts.forEach(function (post) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "post-item";
      if (!state.isNew && state.current && state.current.slug === post.slug) btn.classList.add("is-active");
      btn.dataset.slug = post.slug;

      var title = document.createElement("span");
      title.className = "post-item-title";
      title.textContent = post.title || post.slug;
      btn.appendChild(title);

      var meta = document.createElement("span");
      meta.className = "post-item-meta";
      var dateSpan = document.createElement("span");
      dateSpan.textContent = post.date || "未设日期";
      meta.appendChild(dateSpan);
      var status = document.createElement("span");
      status.className = "post-status " + (post.draft ? "is-draft" : "is-published");
      status.textContent = post.draft ? "草稿" : "已发布";
      meta.appendChild(status);
      if (post.tags && post.tags.length) {
        var tags = document.createElement("span");
        tags.className = "post-item-tags";
        tags.textContent = "#" + post.tags.slice(0, 2).join(" #");
        meta.appendChild(tags);
      }
      btn.appendChild(meta);
      btn.addEventListener("click", function () {
        if (!confirmDiscard()) return;
        var found = state.posts.find(function (p) { return p.slug === post.slug; });
        if (found) openPost(found);
      });
      el.postList.appendChild(btn);
    });
  }

  function updateStats() {
    el.postTotal.textContent = String(state.posts.length);
    el.postDraftCount.textContent = String(state.posts.filter(function (p) { return p.draft; }).length);
  }

  /* ---------- 表单与编辑器 ---------- */
  function fieldValues() {
    return {
      title: el.title.value.trim(),
      slug: normalizeSlugInput(el.slug.value),
      date: el.date.value,
      tags: el.tags.value,
      description: el.description.value.trim(),
      draft: !!el.draft.checked,
      body: el.body.value
    };
  }

  function serializeForm() {
    return JSON.stringify(fieldValues());
  }

  function setForm(data) {
    el.title.value = data.title || "";
    el.slug.value = data.slug || "";
    el.date.value = data.date || "";
    el.tags.value = data.tags || "";
    el.description.value = data.description || "";
    el.draft.checked = !!data.draft;
    el.body.value = data.body || "";
  }

  function isDirty() {
    return state.view === "editor" && serializeForm() !== state.baseline;
  }

  function confirmDiscard() {
    if (!isDirty()) return true;
    return window.confirm("当前文章有尚未保存的修改，确定要放弃这些修改吗？");
  }

  function updateDirtyState() {
    var dirty = isDirty();
    el.dirtyState.textContent = dirty ? "有未保存的修改" : "已同步";
    el.dirtyState.classList.toggle("is-dirty", dirty);
    updateBodyCount();
  }

  function updateBodyCount() {
    el.bodyCount.textContent = el.body.value.trim().length + " 字";
  }

  function setSlugHint(text, isError) {
    el.slugHint.textContent = text;
    el.slugHint.classList.toggle("is-error", !!isError);
  }

  function resetFieldHints() {
    setSlugHint(state.isNew ? "小写字母、数字、短横线；保存后不可修改" : "文章网址名保存后不可修改", false);
  }

  function updateEditorMeta() {
    var post = state.current;
    if (!post) return;
    el.editorKicker.textContent = (state.isNew ? "New Post" : "编辑文章 · " + post.slug);
    el.editorHeading.textContent = post.title || "未命名文章";
    if (!state.isNew && !post.draft) {
      el.viewOnline.hidden = false;
      el.viewOnline.href = HOME + "posts/" + encodeURIComponent(post.slug) + "/";
    } else {
      el.viewOnline.hidden = true;
      el.viewOnline.removeAttribute("href");
    }
  }

  function showOnly(view) {
    el.emptyView.hidden = view !== "empty";
    el.editorView.hidden = view !== "editor";
    el.commentsView.hidden = view !== "comments";
    state.view = view;
  }

  function showEmptyView() {
    state.current = null;
    state.isNew = false;
    showOnly("empty");
    renderPostList();
  }

  function openPost(post) {
    state.current = post;
    state.isNew = false;
    setForm({
      title: post.title,
      slug: post.slug,
      date: post.date,
      tags: (post.tags || []).join(", "),
      description: post.description || "",
      draft: !!post.draft,
      body: post.body || ""
    });
    el.slug.readOnly = true;
    el.cancelEdit.hidden = true;
    resetFieldHints();
    state.baseline = serializeForm();
    updateEditorMeta();
    setPreviewMode(false);
    showOnly("editor");
    renderPostList();
    updateDirtyState();
    el.editorView.scrollIntoView({ block: "start", behavior: "auto" });
  }

  function newPost() {
    if (!confirmDiscard()) return;
    state.current = null;
    state.isNew = true;
    setForm({ title: "", slug: "", date: localToday(), tags: "", description: "", draft: false, body: "" });
    el.slug.readOnly = false;
    el.cancelEdit.hidden = false;
    resetFieldHints();
    state.baseline = serializeForm();
    el.editorKicker.textContent = "New Post";
    el.editorHeading.textContent = "新建文章";
    el.viewOnline.hidden = true;
    el.viewOnline.removeAttribute("href");
    setPreviewMode(false);
    showOnly("editor");
    renderPostList();
    updateDirtyState();
    el.title.focus();
    el.editorView.scrollIntoView({ block: "start", behavior: "auto" });
  }

  function cancelEdit() {
    if (!confirmDiscard()) return;
    showEmptyView();
  }

  /* ---------- 预览与 Markdown 工具 ---------- */
  function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  function ensureMarkdown() {
    if (md) return md;
    if (window.markdownit) {
      md = window.markdownit({ html: false, linkify: true, breaks: true });
      return md;
    }
    return null;
  }

  function renderPreview() {
    var engine = ensureMarkdown();
    var source = el.body.value;
    if (engine) {
      el.preview.innerHTML = engine.render(source || "*还没有内容*");
    } else {
      el.preview.innerHTML = "<p>" + escapeHtml(source || "还没有内容").replace(/\n/g, "<br>") + "</p>";
    }
  }

  function setPreviewMode(preview, focusEditor) {
    state.previewMode = !!preview;
    el.tabWrite.classList.toggle("is-active", !preview);
    el.tabPreview.classList.toggle("is-active", !!preview);
    el.tabWrite.setAttribute("aria-selected", preview ? "false" : "true");
    el.tabPreview.setAttribute("aria-selected", preview ? "true" : "false");
    el.toolbar.classList.toggle("is-hidden", !!preview);
    el.body.hidden = !!preview;
    el.preview.hidden = !preview;
    if (preview) renderPreview();
    else if (focusEditor) el.body.focus();
  }

  function setNativeValue(textarea, value) {
    textarea.value = value;
    textarea.dispatchEvent(new Event("input", { bubbles: true }));
  }

  function wrapSelection(prefix, suffix, placeholder) {
    var ta = el.body;
    var start = ta.selectionStart;
    var end = ta.selectionEnd;
    var value = ta.value;
    var selected = value.slice(start, end);
    var inner = selected || placeholder;
    var replacement = prefix + inner + suffix;
    setNativeValue(ta, value.slice(0, start) + replacement + value.slice(end));
    var selStart = start + prefix.length;
    ta.focus();
    ta.setSelectionRange(selStart, selStart + inner.length);
  }

  function prefixLines(prefix) {
    var ta = el.body;
    var start = ta.selectionStart;
    var end = ta.selectionEnd;
    var value = ta.value;
    var lineStart = value.lastIndexOf("\n", start - 1) + 1;
    var block = value.slice(lineStart, end);
    var lines = block.split("\n").map(function (line) { return prefix + line; });
    var replacement = lines.join("\n");
    setNativeValue(ta, value.slice(0, lineStart) + replacement + value.slice(end));
    if (start === end && !block) {
      var caret = lineStart + replacement.length;
      ta.focus();
      ta.setSelectionRange(caret, caret);
    } else {
      ta.focus();
      ta.setSelectionRange(lineStart, lineStart + replacement.length);
    }
  }

  function applyMarkdownAction(action) {
    if (state.previewMode) setPreviewMode(false, true);
    var ta = el.body;
    if (action === "h2") prefixLines("## ");
    else if (action === "bold") wrapSelection("**", "**", "加粗文字");
    else if (action === "italic") wrapSelection("*", "*", "斜体文字");
    else if (action === "quote") prefixLines("> ");
    else if (action === "code") wrapSelection("`", "`", "code");
    else if (action === "codeblock") wrapSelection("```\n", "\n```", "在这里写代码");
    else if (action === "link") wrapSelection("[", "](https://)", "链接文字");
    else if (action === "ul") prefixLines("- ");
    else if (action === "ol") prefixLines("1. ");
    updateDirtyState();
  }

  /* ---------- 保存文章 ---------- */
  function setSavingUi(busy) {
    el.saveBtn.disabled = busy;
    el.saveSpinner.hidden = !busy;
    el.saveLabel.textContent = busy ? "正在保存…" : "保存并发布";
  }

  function validateForm() {
    var values = fieldValues();
    resetFieldHints();
    if (!values.title) {
      toast("请先填写文章标题", "error");
      el.title.focus();
      return null;
    }
    if (values.title.length > 80) {
      toast("文章标题不能超过 80 个字", "error");
      el.title.focus();
      return null;
    }
    values.slug = normalizeSlugInput(values.slug);
    el.slug.value = values.slug;
    if (state.isNew) {
      if (!SLUG_RE.test(values.slug)) {
        setSlugHint("网址名需为 2-60 位小写字母、数字或短横线，不能以短横线开头或结尾", true);
        toast("请填写合法的文章网址名（slug）", "error");
        el.slug.focus();
        return null;
      }
    }
    if (!DATE_RE.test(values.date)) {
      toast("请选择发布日期", "error");
      el.date.focus();
      return null;
    }
    var tags = values.tags.split(/[,，]/).map(function (t) { return t.trim(); }).filter(Boolean);
    var unique = [];
    tags.forEach(function (tag) {
      if (unique.indexOf(tag) < 0 && tag.length <= 16) unique.push(tag);
    });
    if (unique.length > 8) {
      toast("标签最多 8 个", "error");
      el.tags.focus();
      return null;
    }
    if (!values.body.trim()) {
      toast("正文不能为空", "error");
      if (state.previewMode) setPreviewMode(false, true);
      el.body.focus();
      return null;
    }
    return {
      slug: values.slug,
      title: values.title,
      date: values.date,
      description: values.description,
      tags: unique,
      draft: values.draft,
      body: values.body
    };
  }

  function applySavedPost(data) {
    var post = data.post || {};
    state.current = {
      slug: data.slug,
      sha: data.sha,
      title: post.title,
      date: post.date,
      description: post.description || "",
      tags: post.tags || [],
      draft: !!post.draft,
      body: post.body || ""
    };
    state.isNew = false;
    el.slug.value = data.slug;
    el.slug.readOnly = true;
    el.cancelEdit.hidden = true;
    resetFieldHints();
    updateEditorMeta();
    state.baseline = serializeForm();
    upsertLocalPost(state.current);
    renderPostList();
    updateStats();
    updateDirtyState();
  }

  async function savePost() {
    if (saving || state.view !== "editor") return;
    var payload = validateForm();
    if (!payload) return;
    saving = true;
    setSavingUi(true);
    try {
      var data;
      if (state.isNew) {
        data = await apiFetch("/admin/posts", { method: "POST", body: payload });
      } else {
        var updateBody = {
          title: payload.title,
          date: payload.date,
          description: payload.description,
          tags: payload.tags,
          draft: payload.draft,
          body: payload.body,
          base_sha: state.current.sha
        };
        data = await apiFetch("/admin/posts/" + encodeURIComponent(state.current.slug), { method: "PUT", body: updateBody });
      }
      applySavedPost(data);
      toast(data.created ? "文章已创建并提交发布，约 1 分钟后在博客上线" : "修改已提交发布，约 1 分钟后在博客上线", "success");
      loadPosts(true);
    } catch (err) {
      if (handleAuthError(err)) return;
      if (err.status === 409) {
        toast(err.message + "（请刷新页面或文章列表后再试）", "error");
      } else {
        toast(err.message || "保存失败，请稍后重试", "error");
      }
    } finally {
      saving = false;
      setSavingUi(false);
    }
  }

  /* ---------- 留言管理 ---------- */
  async function refreshCommentCount() {
    try {
      var data = await apiFetch("/admin/comments", { query: { limit: 1 } });
      el.adminCommentCount.textContent = String(data.total === undefined ? (data.count || 0) : data.total);
    } catch (err) {
      if (handleAuthError(err)) return;
      el.adminCommentCount.textContent = "—";
    }
  }

  async function openCommentsView() {
    if (state.view === "editor" && !confirmDiscard()) return;
    state.current = null;
    state.isNew = false;
    renderPostList();
    showOnly("comments");
    await loadAdminComments();
  }

  function formatDateTime(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return iso || "";
    function p(n) { return ("0" + n).slice(-2); }
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes());
  }

  async function loadAdminComments() {
    el.commentsList.textContent = "";
    var loading = document.createElement("p");
    loading.className = "comments-admin-empty";
    loading.textContent = "正在加载留言…";
    el.commentsList.appendChild(loading);
    try {
      var data = await apiFetch("/admin/comments", { query: { limit: 200 } });
      var comments = data.comments || [];
      el.commentsTotal.textContent = String(data.total === undefined ? comments.length : data.total);
      el.adminCommentCount.textContent = String(data.total === undefined ? comments.length : data.total);
      renderAdminComments(comments);
    } catch (err) {
      if (handleAuthError(err)) return;
      el.commentsList.textContent = "";
      var errorP = document.createElement("p");
      errorP.className = "comments-admin-empty";
      errorP.textContent = "留言加载失败：" + err.message;
      el.commentsList.appendChild(errorP);
    }
  }

  function renderAdminComments(comments) {
    el.commentsList.textContent = "";
    if (!comments.length) {
      var empty = document.createElement("p");
      empty.className = "comments-admin-empty";
      empty.textContent = "还没有读者留言。";
      el.commentsList.appendChild(empty);
      return;
    }
    comments.forEach(function (comment) {
      var item = document.createElement("article");
      item.className = "comment-admin-item";
      item.dataset.id = String(comment.id);

      var main = document.createElement("div");
      var meta = document.createElement("div");
      meta.className = "comment-admin-meta";

      var author = document.createElement("span");
      author.className = "comment-admin-author";
      author.textContent = comment.author;
      meta.appendChild(author);

      var postLink = document.createElement("a");
      postLink.className = "comment-admin-post";
      postLink.href = HOME + "posts/" + encodeURIComponent(comment.post_slug) + "/";
      postLink.target = "_blank";
      postLink.rel = "noopener";
      postLink.textContent = comment.post_slug;
      meta.appendChild(postLink);

      var time = document.createElement("time");
      time.dateTime = comment.created_at;
      time.textContent = formatDateTime(comment.created_at);
      meta.appendChild(time);
      main.appendChild(meta);

      var content = document.createElement("p");
      content.className = "comment-admin-content";
      content.textContent = comment.content;
      main.appendChild(content);
      item.appendChild(main);

      var del = document.createElement("button");
      del.type = "button";
      del.className = "comment-admin-delete";
      del.textContent = "删除";
      del.addEventListener("click", function () { deleteComment(comment.id, del); });
      item.appendChild(del);
      el.commentsList.appendChild(item);
    });
  }

  async function deleteComment(id, btn) {
    if (!window.confirm("确定删除这条留言吗？删除后无法恢复。")) return;
    if (btn) btn.disabled = true;
    try {
      await apiFetch("/comments/" + encodeURIComponent(id), { method: "DELETE" });
      toast("留言已删除", "success");
      await loadAdminComments();
    } catch (err) {
      if (handleAuthError(err)) return;
      if (btn) btn.disabled = false;
      toast(err.message || "删除失败，请稍后重试", "error");
    }
  }

  /* ---------- 事件绑定 ---------- */
  el.loginBtn.addEventListener("click", startGithubLogin);
  el.logoutBtn.addEventListener("click", function () {
    if (isDirty() && !confirmDiscard()) return;
    logout();
  });
  el.newPostBtn.addEventListener("click", newPost);
  el.emptyNewBtn.addEventListener("click", newPost);
  el.cancelEdit.addEventListener("click", cancelEdit);
  el.saveBtn.addEventListener("click", savePost);
  el.openCommentsBtn.addEventListener("click", openCommentsView);
  el.commentsBack.addEventListener("click", showEmptyView);
  el.commentsRefresh.addEventListener("click", loadAdminComments);
  el.postSearch.addEventListener("input", renderPostList);

  el.slug.addEventListener("input", function () {
    if (el.slug.readOnly) return;
    var normalized = normalizeSlugInput(el.slug.value);
    if (normalized !== el.slug.value) el.slug.value = normalized;
    resetFieldHints();
    updateDirtyState();
  });

  ["postTitle", "postDate", "postTags", "postDescription", "postBody"].forEach(function (id) {
    $(id).addEventListener("input", updateDirtyState);
  });
  el.draft.addEventListener("change", updateDirtyState);

  el.tabWrite.addEventListener("click", function () { setPreviewMode(false, true); });
  el.tabPreview.addEventListener("click", function () { setPreviewMode(true, false); });
  el.toolbar.addEventListener("click", function (event) {
    var btn = event.target.closest("button[data-md]");
    if (!btn) return;
    applyMarkdownAction(btn.dataset.md);
  });

  el.body.addEventListener("keydown", function (event) {
    if (event.key === "Tab") {
      event.preventDefault();
      var start = el.body.selectionStart;
      var end = el.body.selectionEnd;
      var value = el.body.value;
      setNativeValue(el.body, value.slice(0, start) + "  " + value.slice(end));
      el.body.setSelectionRange(start + 2, start + 2);
    }
  });

  document.addEventListener("keydown", function (event) {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
      if (state.view === "editor" && !el.editorView.hidden) {
        event.preventDefault();
        savePost();
      }
    }
  });

  window.addEventListener("beforeunload", function (event) {
    if (isDirty()) {
      event.preventDefault();
      event.returnValue = "";
    }
  });

  boot();
})();
