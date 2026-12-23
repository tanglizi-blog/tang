#!/usr/bin/env python3
"""糖栗子 · 博客小后端
仅使用 Python 标准库：GitHub OAuth 管理员登录、后台文章读写（提交到 GitHub 仓库）、
游客留言（SQLite 持久化）。

运行：python3 server.py  （监听 $PORT，默认 8787）
配置：同目录 config.json，或环境变量 GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET。
"""

import base64
import hashlib
import json
import os
import re
import secrets
import sqlite3
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
CONFIG_PATH = BASE_DIR / "config.json"
DB_PATH = Path(os.environ.get("DB_PATH", str(BASE_DIR / "data" / "tang.db")))

DEFAULT_CONFIG = {
    "github_client_id": "",
    "github_client_secret": "",
    "admin_login": "tanglizi-blog",
    "repo": "tanglizi-blog/tang",
    "branch": "main",
    "redirect_uri": "https://tanglizi-blog.github.io/tang/admin/",
    "allowed_origins": ["https://tanglizi-blog.github.io"],
    "posts_dir": "src/content/posts",
    "max_comments_per_minute": 4,
}

SLUG_RE = re.compile(r"^[a-z0-9](?:[a-z0-9-]{0,58}[a-z0-9])?$")
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
POST_REF_RE = re.compile(r"^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$")

# 电台曲目仅来自后台添加的音频直链（不再内置合成曲目）
BUILTIN_MUSIC_IDS = ("afternoon", "sunlight", "reading")
MAX_MUSIC_TRACKS = 30


def load_config():
    cfg = dict(DEFAULT_CONFIG)
    if CONFIG_PATH.exists():
        try:
            data = json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                cfg.update(data)
        except Exception as exc:  # noqa: BLE001
            print(f"[config] ignored invalid config.json: {exc}", file=sys.stderr)
    for key, env in (
        ("github_client_id", "GITHUB_CLIENT_ID"),
        ("github_client_secret", "GITHUB_CLIENT_SECRET"),
        ("admin_login", "ADMIN_LOGIN"),
        ("repo", "GITHUB_REPO"),
        ("redirect_uri", "OAUTH_REDIRECT_URI"),
    ):
        val = os.environ.get(env)
        if val:
            cfg[key] = val
    return cfg


CONFIG = load_config()
ALLOWED_ORIGINS = set(CONFIG.get("allowed_origins") or [])
RATE_LOCK = threading.Lock()
RATE_HITS = {}  # ip -> [timestamps]


def utc_now():
    return datetime.now(timezone.utc)


def iso_now():
    return utc_now().strftime("%Y-%m-%dT%H:%M:%SZ")


def sha256hex(text):
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def db_connect():
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(DB_PATH), timeout=15)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA busy_timeout=8000")
    return conn


def init_db():
    conn = db_connect()
    try:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS comments (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                post_slug TEXT NOT NULL,
                author TEXT NOT NULL,
                content TEXT NOT NULL,
                created_at TEXT NOT NULL,
                ip_hash TEXT
            );
            CREATE INDEX IF NOT EXISTS idx_comments_post ON comments(post_slug, id);

            CREATE TABLE IF NOT EXISTS sessions (
                token_hash TEXT PRIMARY KEY,
                login TEXT NOT NULL,
                user_json TEXT NOT NULL,
                github_token TEXT NOT NULL,
                created_at TEXT NOT NULL,
                expires_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS music_tracks (
                id TEXT PRIMARY KEY,
                kind TEXT NOT NULL,
                title TEXT NOT NULL,
                url TEXT,
                sort INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_music_sort ON music_tracks(sort, created_at);
            """
        )
        # 清理早期版本内置的合成曲目，电台只保留后台添加的音频直链
        conn.execute(
            "DELETE FROM music_tracks WHERE kind != 'url' OR id IN (?,?,?)",
            BUILTIN_MUSIC_IDS,
        )
        conn.commit()
    finally:
        conn.close()


class ApiError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status
        self.message = message


# ---------------------------------------------------------------------------
# GitHub API helpers
# ---------------------------------------------------------------------------
def github_api(method, path, token=None, payload=None, timeout=25):
    url = "https://api.github.com" + path
    headers = {
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "tanglizi-blog-backend/1.0",
    }
    if token:
        headers["Authorization"] = f"Bearer {token}"
    data = None
    if payload is not None:
        data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        headers["Content-Type"] = "application/json; charset=utf-8"
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read()
            if not raw:
                return resp.status, None
            return resp.status, json.loads(raw.decode("utf-8"))
    except urllib.error.HTTPError as exc:
        raw = exc.read().decode("utf-8", "replace")
        message = ""
        try:
            message = json.loads(raw).get("message") or ""
        except Exception:  # noqa: BLE001
            message = raw[:200]
        raise ApiError(exc.code, message or f"GitHub 请求失败（{exc.code}）")
    except urllib.error.URLError as exc:
        raise ApiError(502, f"无法连接 GitHub：{exc.reason}")


def github_exchange_code(code, redirect_uri):
    client_id = CONFIG.get("github_client_id", "")
    client_secret = CONFIG.get("github_client_secret", "")
    if not client_id or not client_secret:
        raise ApiError(503, "后台尚未配置 GitHub 登录，请管理员先完成服务配置")
    payload = urllib.parse.urlencode(
        {
            "client_id": client_id,
            "client_secret": client_secret,
            "code": code,
            "redirect_uri": redirect_uri,
        }
    ).encode("utf-8")
    req = urllib.request.Request(
        "https://github.com/login/oauth/access_token",
        data=payload,
        headers={
            "Accept": "application/json",
            "User-Agent": "tanglizi-blog-backend/1.0",
            "Content-Type": "application/x-www-form-urlencoded",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=25) as resp:
            data = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        raise ApiError(502, f"GitHub 登录服务返回错误（{exc.code}）")
    except Exception as exc:  # noqa: BLE001
        raise ApiError(502, f"无法连接 GitHub 登录服务：{exc}")
    if data.get("error") or not data.get("access_token"):
        err = data.get("error") or "no_token"
        if err in ("bad_verification_code", "incorrect_client_credentials"):
            raise ApiError(400, "GitHub 授权已失效，请重新点击登录")
        if err == "redirect_uri_mismatch":
            raise ApiError(400, "GitHub 登录回调地址不匹配，请联系管理员检查配置")
        raise ApiError(400, "GitHub 授权失败，请重试")
    return data["access_token"], data.get("scope", "")


# ---------------------------------------------------------------------------
# Post helpers
# ---------------------------------------------------------------------------
def clean_text(value, limit, label, required=True):
    text = str(value if value is not None else "")
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    text = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", "", text)
    text = text.strip()
    if required and not text:
        raise ApiError(400, f"{label}不能为空")
    if len(text) > limit:
        raise ApiError(400, f"{label}不能超过 {limit} 个字符")
    return text


def parse_front_matter(text):
    text = text.replace("\r\n", "\n")
    if not text.startswith("---\n"):
        return {}, text
    end = text.find("\n---\n", 4)
    if end == -1:
        if text.endswith("\n---"):
            end = len(text) - 4
        else:
            return {}, text
    head = text[4:end]
    body = text[end + 5 :]
    meta = {}
    for line in head.split("\n"):
        if not line or line.startswith((" ", "\t", "#")) or ":" not in line:
            continue
        key, raw = line.split(":", 1)
        key = key.strip()
        raw = raw.strip()
        if not key:
            continue
        val = raw
        if raw.startswith("[") or raw.startswith('"') or raw.startswith("{"):
            try:
                val = json.loads(raw)
            except Exception:  # noqa: BLE001
                if raw.startswith("[") and raw.endswith("]"):
                    # 兼容 YAML 行内数组写法（如 tags: [随笔, 博客]）
                    inner = raw[1:-1].strip()
                    if not inner:
                        val = []
                    else:
                        val = [
                            part.strip().strip('"').strip("'")
                            for part in inner.split(",")
                            if part.strip()
                        ]
                else:
                    val = raw
        elif raw == "true":
            val = True
        elif raw == "false":
            val = False
        elif re.fullmatch(r"-?\d{4}-\d{2}-\d{2}", raw):
            val = raw
        meta[key] = val
    return meta, body


def set_front_matter_draft(text, hidden):
    """只改写原文 front matter 里的 draft 状态，尽量保留其余字段与格式。"""
    normalized = text.replace("\r\n", "\n").replace("\r", "\n")
    value = "true" if hidden else "false"
    if not normalized.startswith("---\n"):
        return f"---\ndraft: {value}\n---\n\n{normalized.lstrip(chr(10))}"
    end = normalized.find("\n---\n", 4)
    if end == -1:
        if normalized.endswith("\n---"):
            end = len(normalized) - 4
        else:
            return f"---\ndraft: {value}\n---\n\n{normalized}"
    head_lines = normalized[4:end].split("\n")
    replaced = False
    for index, line in enumerate(head_lines):
        if re.match(r"^draft\s*:", line):
            head_lines[index] = f"draft: {value}"
            replaced = True
            break
    if not replaced:
        head_lines.append(f"draft: {value}")
    return "---\n" + "\n".join(head_lines) + normalized[end:]


def post_from_content(filename, text, sha):
    meta, body = parse_front_matter(text)
    title = str(meta.get("title") or filename)
    # Firefly 使用 published；兼容 Eleventy 时代的 date 字段
    date = str(meta.get("published") or meta.get("date") or "")[:10]
    tags = meta.get("tags")
    if not isinstance(tags, list):
        tags = []
    tags = [str(t) for t in tags if str(t).strip()]
    return {
        "slug": filename[:-3] if filename.endswith(".md") else filename,
        "filename": filename,
        "sha": sha,
        "title": title,
        "date": date,
        "description": str(meta.get("description") or ""),
        "tags": tags,
        "draft": bool(meta.get("draft", False)),
        "body": body.lstrip("\n"),
    }


def normalize_post_payload(payload, is_new):
    if not isinstance(payload, dict):
        raise ApiError(400, "请求内容格式不正确")
    title = clean_text(payload.get("title"), 80, "标题")
    description = clean_text(payload.get("description"), 300, "摘要", required=False)
    date = clean_text(payload.get("date"), 10, "日期")
    if not DATE_RE.match(date):
        raise ApiError(400, "日期格式应为 YYYY-MM-DD")
    try:
        datetime.strptime(date, "%Y-%m-%d")
    except ValueError:
        raise ApiError(400, "日期不是有效的日历日期")
    raw_tags = payload.get("tags") or []
    if isinstance(raw_tags, str):
        raw_tags = re.split(r"[,，]", raw_tags)
    if not isinstance(raw_tags, list):
        raise ApiError(400, "标签格式不正确")
    tags = []
    for item in raw_tags:
        tag = clean_text(item, 16, "标签", required=False)
        if tag and tag not in tags:
            tags.append(tag)
    if len(tags) > 8:
        raise ApiError(400, "标签最多 8 个")
    draft = bool(payload.get("draft", False))
    body = str(payload.get("body") if payload.get("body") is not None else "")
    body = body.replace("\r\n", "\n").replace("\r", "\n").strip()
    if len(body) > 150000:
        raise ApiError(400, "正文过长（最多 150000 字符）")
    if not body:
        raise ApiError(400, "正文不能为空")
    slug = None
    if is_new:
        slug = clean_text(payload.get("slug"), 60, "文章网址名").lower()
        if not SLUG_RE.match(slug):
            raise ApiError(400, "文章网址名只能使用小写字母、数字和短横线（2-60 位）")
    return {
        "slug": slug,
        "title": title,
        "date": date,
        "description": description,
        "tags": tags,
        "draft": draft,
        "body": body,
    }


def render_markdown_file(post):
    """输出 Firefly（Astro）文章 front matter。"""
    tags = post.get("tags") or []
    lines = [
        "---",
        f"title: {json.dumps(post['title'], ensure_ascii=False)}",
        f"published: {post['date']}",
    ]
    if post.get("updated"):
        lines.append(f"updated: {post['updated']}")
    lines.append(f"description: {json.dumps(post.get('description') or '', ensure_ascii=False)}")
    lines.append("tags: [" + ", ".join(json.dumps(t, ensure_ascii=False) for t in tags) + "]")
    lines.append(f"category: {json.dumps(post.get('category') or '随笔', ensure_ascii=False)}")
    if post.get("image"):
        lines.append(f"image: {json.dumps(post['image'], ensure_ascii=False)}")
    for key in ("pinned", "comment"):
        if key in post:
            lines.append(f"{key}: {'true' if post[key] else 'false'}")
    if post.get("password"):
        lines.append(f"password: {json.dumps(post['password'], ensure_ascii=False)}")
    lines.append(f"draft: {'true' if post.get('draft') else 'false'}")
    lines.append("---")
    lines.append("")
    lines.append(post["body"].rstrip())
    lines.append("")
    return "\n".join(lines)


def normalize_music_url(value):
    url = clean_text(value, 500, "音频直链")
    if any(ch.isspace() for ch in url):
        raise ApiError(400, "音频直链中不能包含空格或换行")
    try:
        parsed = urllib.parse.urlsplit(url)
        host = parsed.hostname
    except ValueError:
        raise ApiError(400, "音频直链格式不正确")
    if parsed.scheme not in ("http", "https") or not parsed.netloc or not host:
        raise ApiError(400, "音频直链需以 http:// 或 https:// 开头")
    if parsed.username or parsed.password:
        raise ApiError(400, "音频直链中不能包含账号密码")
    return url


def github_posts_dir():
    return str(CONFIG.get("posts_dir") or "src/posts").strip("/")


def github_list_posts(token):
    status, listing = github_api(
        "GET",
        f"/repos/{CONFIG['repo']}/contents/{github_posts_dir()}?ref={urllib.parse.quote(CONFIG['branch'])}",
        token,
    )
    if not isinstance(listing, list):
        raise ApiError(502, "读取文章目录失败")
    posts = []
    for item in listing:
        name = item.get("name", "")
        if item.get("type") != "file" or not name.endswith(".md"):
            continue
        if name.startswith("_") or name.lower() == "readme.md":
            continue
        status, file_data = github_api(
            "GET",
            f"/repos/{CONFIG['repo']}/contents/{urllib.parse.quote(github_posts_dir() + '/' + name)}?ref={urllib.parse.quote(CONFIG['branch'])}",
            token,
        )
        content = ""
        if isinstance(file_data, dict) and file_data.get("content"):
            try:
                content = base64.b64decode(file_data["content"]).decode("utf-8")
            except Exception:  # noqa: BLE001
                content = ""
        posts.append(post_from_content(name, content, file_data.get("sha", item.get("sha", "")) if isinstance(file_data, dict) else ""))
    posts.sort(key=lambda p: (p.get("date") or "", p.get("slug") or ""), reverse=True)
    return posts


def github_get_post(token, slug):
    path = f"{github_posts_dir()}/{slug}.md"
    try:
        status, data = github_api(
            "GET",
            f"/repos/{CONFIG['repo']}/contents/{urllib.parse.quote(path)}?ref={urllib.parse.quote(CONFIG['branch'])}",
            token,
        )
    except ApiError as exc:
        if exc.status == 404:
            return None
        raise
    if not isinstance(data, dict):
        return None
    raw = base64.b64decode(data.get("content", "")).decode("utf-8")
    return {
        "sha": data.get("sha", ""),
        "content": raw,
        "post": post_from_content(f"{slug}.md", raw, data.get("sha", "")),
    }


def github_save_post(token, slug, post, base_sha=None, message=None):
    path = f"{github_posts_dir()}/{slug}.md"
    existing = github_get_post(token, slug)
    if existing is None:
        if base_sha:
            raise ApiError(409, "文章不存在或已被删除，请刷新文章列表")
        payload = {
            "message": message or f"发布文章：{post['title']}（来自管理后台）",
            "content": base64.b64encode(render_markdown_file(post).encode("utf-8")).decode("ascii"),
            "branch": CONFIG["branch"],
        }
        try:
            status, data = github_api(
                "PUT",
                f"/repos/{CONFIG['repo']}/contents/{urllib.parse.quote(path)}",
                token,
                payload,
            )
        except ApiError as exc:
            if exc.status in (409, 422):
                raise ApiError(409, "同名文章已存在，请更换文章网址名")
            raise
        return {"slug": slug, "sha": (data or {}).get("content", {}).get("sha", ""), "created": True}
    current_sha = existing["sha"]
    if base_sha and base_sha != current_sha:
        raise ApiError(409, "这篇文章在别处有更新，请刷新列表后再保存，避免覆盖")
    # 保留后台表单不管理的 front matter 字段（封面、分类、置顶、加密等）
    existing_meta, _ = parse_front_matter(existing["content"])
    merged = dict(post)
    for key in ("image", "category", "pinned", "comment", "lang", "author", "password", "series", "seriesOrder"):
        if key in existing_meta and key not in merged:
            merged[key] = existing_meta[key]
    post = merged
    payload = {
        "message": message or f"更新文章：{post['title']}（来自管理后台）",
        "content": base64.b64encode(render_markdown_file(post).encode("utf-8")).decode("ascii"),
        "sha": current_sha,
        "branch": CONFIG["branch"],
    }
    status, data = github_api(
        "PUT",
        f"/repos/{CONFIG['repo']}/contents/{urllib.parse.quote(path)}",
        token,
        payload,
    )
    return {"slug": slug, "sha": (data or {}).get("content", {}).get("sha", ""), "created": False}


def github_delete_post(token, slug, base_sha=None):
    path = f"{github_posts_dir()}/{slug}.md"
    existing = github_get_post(token, slug)
    if existing is None:
        raise ApiError(404, "文章不存在或已被删除")
    current_sha = existing["sha"]
    if base_sha and base_sha != current_sha:
        raise ApiError(409, "这篇文章在别处有更新，请刷新文章列表后再删除")
    title = (existing.get("post") or {}).get("title") or slug
    payload = {
        "message": f"删除文章：{title}（来自管理后台）",
        "sha": current_sha,
        "branch": CONFIG["branch"],
    }
    try:
        github_api(
            "DELETE",
            f"/repos/{CONFIG['repo']}/contents/{urllib.parse.quote(path)}",
            token,
            payload,
        )
    except ApiError as exc:
        if exc.status == 404:
            raise ApiError(404, "文章不存在或已被删除")
        if exc.status in (409, 422):
            raise ApiError(409, "这篇文章在别处有更新，请刷新文章列表后再删除")
        raise
    return {"slug": slug, "deleted": True}


def github_set_post_hidden(token, slug, hidden, base_sha=None):
    """隐藏或取消隐藏文章：改写 front matter 的 draft 字段，不删除文章文件。"""
    path = f"{github_posts_dir()}/{slug}.md"
    existing = github_get_post(token, slug)
    if existing is None:
        raise ApiError(404, "文章不存在或已被删除")
    current_sha = existing["sha"]
    if base_sha and base_sha != current_sha:
        raise ApiError(409, "这篇文章在别处有更新，请刷新文章列表后再操作")
    post = existing.get("post") or {}
    title = post.get("title") or slug
    public_fields = {k: post.get(k) for k in ("title", "date", "description", "tags")}
    public_fields["draft"] = bool(hidden)
    if bool(post.get("draft")) == bool(hidden):
        return {"slug": slug, "sha": current_sha, "hidden": bool(hidden), "post": public_fields}
    updated_content = set_front_matter_draft(existing["content"], hidden)
    action = "隐藏" if hidden else "取消隐藏"
    payload = {
        "message": f"{action}文章：{title}（来自管理后台）",
        "content": base64.b64encode(updated_content.encode("utf-8")).decode("ascii"),
        "sha": current_sha,
        "branch": CONFIG["branch"],
    }
    try:
        status, data = github_api(
            "PUT",
            f"/repos/{CONFIG['repo']}/contents/{urllib.parse.quote(path)}",
            token,
            payload,
        )
    except ApiError as exc:
        if exc.status == 404:
            raise ApiError(404, "文章不存在或已被删除")
        if exc.status in (409, 422):
            raise ApiError(409, "这篇文章在别处有更新，请刷新文章列表后再操作")
        raise
    new_sha = (data or {}).get("content", {}).get("sha", "") or ""
    return {"slug": slug, "sha": new_sha, "hidden": bool(hidden), "post": public_fields}


# ---------------------------------------------------------------------------
# Sessions
# ---------------------------------------------------------------------------
def create_session(login, user, github_token):
    token = secrets.token_urlsafe(32)
    expires = int(time.time()) + 30 * 24 * 3600
    conn = db_connect()
    try:
        conn.execute(
            "INSERT INTO sessions(token_hash, login, user_json, github_token, created_at, expires_at) VALUES(?,?,?,?,?,?)",
            (sha256hex(token), login, json.dumps(user, ensure_ascii=False), github_token, iso_now(), expires),
        )
        conn.execute("DELETE FROM sessions WHERE expires_at < ?", (int(time.time()),))
        conn.commit()
    finally:
        conn.close()
    return token, expires


def get_session(token):
    if not token:
        return None
    conn = db_connect()
    try:
        row = conn.execute(
            "SELECT * FROM sessions WHERE token_hash=? AND expires_at >= ?",
            (sha256hex(token), int(time.time())),
        ).fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


def delete_session(token):
    if not token:
        return
    conn = db_connect()
    try:
        conn.execute("DELETE FROM sessions WHERE token_hash=?", (sha256hex(token),))
        conn.commit()
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# HTTP handler
# ---------------------------------------------------------------------------
class Handler(BaseHTTPRequestHandler):
    server_version = "TangBlogAPI/1.0"
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *args):  # noqa: A003
        if os.environ.get("QUIET_LOGS") == "1":
            return
        sys.stderr.write("[http] %s - %s\n" % (self.address_string(), fmt % args))

    # ----- low-level helpers -----
    def cors_origin(self):
        origin = self.headers.get("Origin")
        if origin and origin in ALLOWED_ORIGINS:
            return origin
        return None

    def send_headers(self, status, ctype="application/json; charset=utf-8", extra=None):
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Cache-Control", "no-store")
        origin = self.cors_origin()
        if origin:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Admin-Token")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
            self.send_header("Access-Control-Max-Age", "86400")
        for key, value in (extra or {}).items():
            self.send_header(key, value)

    def send_json(self, status, data):
        raw = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_headers(status, "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(raw)

    def send_error_json(self, status, message):
        self.send_json(status, {"error": message})

    def read_json(self):
        ctype = (self.headers.get("Content-Type") or "").split(";")[0].strip().lower()
        if ctype != "application/json":
            raise ApiError(415, "请使用 JSON 提交")
        length_raw = self.headers.get("Content-Length") or "0"
        try:
            length = int(length_raw)
        except ValueError:
            raise ApiError(400, "请求长度不正确")
        if length <= 0:
            return {}
        if length > 200000:
            raise ApiError(413, "请求内容过大")
        raw = self.rfile.read(length)
        try:
            data = json.loads(raw.decode("utf-8"))
        except Exception:  # noqa: BLE001
            raise ApiError(400, "请求内容不是有效的 JSON")
        if not isinstance(data, dict):
            raise ApiError(400, "请求内容格式不正确")
        return data

    def bearer_token(self):
        # 托管网关会转发自定义请求头，但可能不转发 Authorization，优先读 X-Admin-Token
        direct = (self.headers.get("X-Admin-Token") or "").strip()
        if direct:
            return direct
        auth = self.headers.get("Authorization") or ""
        if auth.lower().startswith("bearer "):
            return auth[7:].strip()
        return ""

    def require_admin(self):
        session = get_session(self.bearer_token())
        if not session:
            raise ApiError(401, "登录已失效，请重新登录管理员账号")
        return session

    def client_ip(self):
        fwd = self.headers.get("X-Forwarded-For") or ""
        ip = fwd.split(",")[0].strip() if fwd else ""
        if not ip:
            ip = self.client_address[0] if self.client_address else "unknown"
        return ip

    # ----- dispatch -----
    def do_OPTIONS(self):  # noqa: N802
        origin = self.headers.get("Origin")
        if origin and origin not in ALLOWED_ORIGINS:
            self.send_headers(403)
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        self.send_headers(204)
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):  # noqa: N802
        self.dispatch("GET")

    def do_POST(self):  # noqa: N802
        self.dispatch("POST")

    def do_PUT(self):  # noqa: N802
        self.dispatch("PUT")

    def do_DELETE(self):  # noqa: N802
        self.dispatch("DELETE")

    def dispatch(self, method):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path.rstrip("/") or "/"
        query = urllib.parse.parse_qs(parsed.query)
        try:
            if method == "GET" and path in ("/", "/healthz"):
                self.send_json(
                    200,
                    {
                        "service": "tanglizi-blog-backend",
                        "status": "ok",
                        "repo": CONFIG.get("repo"),
                        "time": iso_now(),
                    },
                )
                return
            if method == "GET" and path == "/api/config":
                self.handle_public_config()
                return
            if path == "/api/music":
                if method == "GET":
                    self.handle_music_list()
                else:
                    raise ApiError(405, "不支持的请求方式")
                return
            if path == "/api/admin/music":
                if method == "POST":
                    self.handle_music_create()
                else:
                    raise ApiError(405, "不支持的请求方式")
                return
            m = re.fullmatch(r"/api/admin/music/([A-Za-z0-9_-]{1,40})", path)
            if m:
                if method == "PUT":
                    self.handle_music_rename(m.group(1))
                elif method == "DELETE":
                    self.handle_music_delete(m.group(1))
                else:
                    raise ApiError(405, "不支持的请求方式")
                return
            if method == "POST" and path == "/api/auth/github":
                self.handle_auth_github()
                return
            if method == "GET" and path == "/api/auth/me":
                self.handle_me()
                return
            if method == "POST" and path == "/api/auth/logout":
                self.handle_logout()
                return
            if path == "/api/comments":
                if method == "GET":
                    self.handle_comments_list(query)
                elif method == "POST":
                    self.handle_comments_create()
                else:
                    raise ApiError(405, "不支持的请求方式")
                return
            m = re.fullmatch(r"/api/comments/(\d+)", path)
            if m and method == "DELETE":
                self.handle_comment_delete(int(m.group(1)))
                return
            if path == "/api/admin/posts":
                if method == "GET":
                    self.handle_admin_posts_list()
                elif method == "POST":
                    self.handle_admin_post_save(new=True)
                else:
                    raise ApiError(405, "不支持的请求方式")
                return
            m = re.fullmatch(r"/api/admin/posts/([a-z0-9-]+)/hidden", path)
            if m:
                if method == "PUT":
                    self.handle_admin_post_hidden(slug=m.group(1))
                else:
                    raise ApiError(405, "不支持的请求方式")
                return
            m = re.fullmatch(r"/api/admin/posts/([a-z0-9-]+)", path)
            if m:
                if method == "PUT":
                    self.handle_admin_post_save(new=False, slug=m.group(1))
                    return
                if method == "DELETE":
                    self.handle_admin_post_delete(slug=m.group(1))
                    return
            if path == "/api/admin/comments" and method == "GET":
                self.handle_admin_comments_list(query)
                return
            raise ApiError(404, "接口不存在")
        except ApiError as exc:
            self.send_error_json(exc.status, exc.message)
        except Exception as exc:  # noqa: BLE001
            print(f"[error] {method} {path}: {type(exc).__name__}: {exc}", file=sys.stderr)
            try:
                self.send_error_json(500, "服务器开小差了，请稍后再试")
            except Exception:  # noqa: BLE001
                pass

    # ----- endpoints -----
    def handle_public_config(self):
        self.send_json(
            200,
            {
                "github_client_id": CONFIG.get("github_client_id", ""),
                "redirect_uri": CONFIG.get("redirect_uri", ""),
                "admin_login": CONFIG.get("admin_login", ""),
                "repo": CONFIG.get("repo", ""),
                "oauth_enabled": bool(CONFIG.get("github_client_id") and CONFIG.get("github_client_secret")),
            },
        )

    def handle_auth_github(self):
        body = self.read_json()
        code = clean_text(body.get("code"), 200, "授权码")
        redirect_uri = clean_text(body.get("redirect_uri"), 300, "回调地址")
        if redirect_uri != CONFIG.get("redirect_uri"):
            raise ApiError(400, "回调地址不匹配")
        token, scope = github_exchange_code(code, redirect_uri)
        try:
            _, user = github_api("GET", "/user", token)
        except ApiError:
            raise ApiError(502, "获取 GitHub 账号信息失败，请重试")
        login = str((user or {}).get("login") or "")
        admin_login = str(CONFIG.get("admin_login") or "")
        if not login or login.lower() != admin_login.lower():
            raise ApiError(403, "这个 GitHub 账号不是本站管理员")
        session_token, expires = create_session(
            login,
            {
                "login": login,
                "name": user.get("name") or login,
                "avatar_url": user.get("avatar_url") or "",
            },
            token,
        )
        self.send_json(
            200,
            {
                "session_token": session_token,
                "expires_at": expires,
                "user": {
                    "login": login,
                    "name": user.get("name") or login,
                    "avatar_url": user.get("avatar_url") or "",
                },
            },
        )

    def handle_me(self):
        session = self.require_admin()
        self.send_json(
            200,
            {
                "user": json.loads(session["user_json"]),
                "expires_at": session["expires_at"],
            },
        )

    def handle_logout(self):
        delete_session(self.bearer_token())
        self.send_json(200, {"ok": True})

    def handle_comments_list(self, query):
        slug = (query.get("post") or [""])[0]
        if not POST_REF_RE.match(slug):
            raise ApiError(400, "文章参数不正确")
        conn = db_connect()
        try:
            rows = conn.execute(
                "SELECT id, post_slug, author, content, created_at FROM comments WHERE post_slug=? ORDER BY id ASC LIMIT 300",
                (slug,),
            ).fetchall()
        finally:
            conn.close()
        self.send_json(200, {"comments": [dict(r) for r in rows], "count": len(rows)})

    def handle_comments_create(self):
        body = self.read_json()
        if body.get("website"):
            raise ApiError(400, "提交失败")
        slug = clean_text(body.get("post"), 80, "文章参数")
        if not POST_REF_RE.match(slug):
            raise ApiError(400, "文章参数不正确")
        author = clean_text(body.get("author"), 24, "昵称")
        content = clean_text(body.get("content"), 600, "留言内容")
        if len(author) < 1:
            raise ApiError(400, "请填写昵称")
        if len(content) < 1:
            raise ApiError(400, "请填写留言内容")
        ip_hash = sha256hex(self.client_ip())[:24]
        now = time.time()
        limit = int(CONFIG.get("max_comments_per_minute") or 4)
        with RATE_LOCK:
            hits = [t for t in RATE_HITS.get(ip_hash, []) if now - t < 60]
            if len(hits) >= limit:
                raise ApiError(429, "留言太频繁了，请稍等一会儿再发")
            hits.append(now)
            RATE_HITS[ip_hash] = hits
        created_at = iso_now()
        conn = db_connect()
        try:
            cur = conn.execute(
                "INSERT INTO comments(post_slug, author, content, created_at, ip_hash) VALUES(?,?,?,?,?)",
                (slug, author, content, created_at, ip_hash),
            )
            conn.commit()
            comment_id = cur.lastrowid
        finally:
            conn.close()
        self.send_json(
            201,
            {
                "comment": {
                    "id": comment_id,
                    "post_slug": slug,
                    "author": author,
                    "content": content,
                    "created_at": created_at,
                }
            },
        )

    def handle_comment_delete(self, comment_id):
        self.require_admin()
        conn = db_connect()
        try:
            cur = conn.execute("DELETE FROM comments WHERE id=?", (comment_id,))
            conn.commit()
            deleted = cur.rowcount
        finally:
            conn.close()
        if not deleted:
            raise ApiError(404, "留言不存在或已删除")
        self.send_json(200, {"ok": True, "id": comment_id})

    def handle_admin_posts_list(self):
        session = self.require_admin()
        posts = github_list_posts(session["github_token"])
        self.send_json(200, {"posts": posts, "count": len(posts)})

    def handle_admin_post_save(self, new, slug=None):
        session = self.require_admin()
        body = self.read_json()
        try:
            post = normalize_post_payload(body, is_new=new)
        except ApiError:
            raise
        if new:
            target_slug = post["slug"]
            base_sha = None
        else:
            if not slug or not SLUG_RE.match(slug):
                raise ApiError(400, "文章网址名不正确")
            target_slug = slug
            base_sha = str(body.get("base_sha") or "").strip() or None
        result = github_save_post(session["github_token"], target_slug, post, base_sha=base_sha)
        self.send_json(
            200,
            {
                "ok": True,
                **result,
                "post": {
                    "slug": result["slug"],
                    **{k: post[k] for k in ("title", "date", "description", "tags", "draft", "body")},
                },
            },
        )

    def handle_admin_post_delete(self, slug):
        session = self.require_admin()
        if not slug or not SLUG_RE.match(slug):
            raise ApiError(400, "文章网址名不正确")
        body = self.read_json()
        base_sha = str(body.get("base_sha") or "").strip() or None
        result = github_delete_post(session["github_token"], slug, base_sha=base_sha)
        self.send_json(200, {"ok": True, **result})

    def handle_admin_post_hidden(self, slug):
        session = self.require_admin()
        if not slug or not SLUG_RE.match(slug):
            raise ApiError(400, "文章网址名不正确")
        body = self.read_json()
        hidden = body.get("hidden")
        if not isinstance(hidden, bool):
            raise ApiError(400, "隐藏状态不正确")
        base_sha = str(body.get("base_sha") or "").strip() or None
        result = github_set_post_hidden(session["github_token"], slug, hidden, base_sha=base_sha)
        self.send_json(200, {"ok": True, **result})

    def handle_admin_comments_list(self, query):
        self.require_admin()
        try:
            limit = max(1, min(300, int((query.get("limit") or ["200"])[0])))
        except ValueError:
            limit = 200
        conn = db_connect()
        try:
            rows = conn.execute(
                "SELECT id, post_slug, author, content, created_at FROM comments ORDER BY id DESC LIMIT ?",
                (limit,),
            ).fetchall()
            total = conn.execute("SELECT COUNT(*) FROM comments").fetchone()[0]
        finally:
            conn.close()
        self.send_json(200, {"comments": [dict(r) for r in rows], "count": len(rows), "total": total})

    # ----- 糖栗子电台：曲目列表与管理 -----
    def music_tracks(self):
        conn = db_connect()
        try:
            rows = conn.execute(
                "SELECT id, kind, title, url FROM music_tracks ORDER BY sort ASC, created_at ASC, id ASC"
            ).fetchall()
        finally:
            conn.close()
        tracks = []
        for row in rows:
            if row["kind"] == "url":
                tracks.append({"id": row["id"], "kind": "url", "title": row["title"], "url": row["url"] or ""})
        return tracks

    def handle_music_list(self):
        tracks = self.music_tracks()
        self.send_json(200, {"tracks": tracks, "count": len(tracks)})

    def handle_music_create(self):
        self.require_admin()
        body = self.read_json()
        title = clean_text(body.get("title"), 40, "歌曲名称")
        url = normalize_music_url(body.get("url"))
        track_id = "u" + secrets.token_hex(6)
        created_at = iso_now()
        conn = db_connect()
        try:
            total = conn.execute("SELECT COUNT(*) FROM music_tracks").fetchone()[0]
            if total >= MAX_MUSIC_TRACKS:
                raise ApiError(400, f"曲目最多 {MAX_MUSIC_TRACKS} 首，请先删除不用的直链曲目")
            max_sort = conn.execute("SELECT COALESCE(MAX(sort), 0) FROM music_tracks").fetchone()[0]
            conn.execute(
                "INSERT INTO music_tracks(id, kind, title, url, sort, created_at) VALUES(?,?,?,?,?,?)",
                (track_id, "url", title, url, int(max_sort) + 1, created_at),
            )
            conn.commit()
        finally:
            conn.close()
        self.send_json(201, {"ok": True, "track": {"id": track_id, "kind": "url", "title": title, "url": url}})

    def handle_music_rename(self, track_id):
        self.require_admin()
        body = self.read_json()
        title = clean_text(body.get("title"), 40, "歌曲名称")
        conn = db_connect()
        try:
            row = conn.execute("SELECT kind FROM music_tracks WHERE id=?", (track_id,)).fetchone()
            if not row:
                raise ApiError(404, "曲目不存在或已被删除")
            kind = row["kind"]
            conn.execute("UPDATE music_tracks SET title=? WHERE id=?", (title, track_id))
            conn.commit()
        finally:
            conn.close()
        self.send_json(200, {"ok": True, "track": {"id": track_id, "kind": kind, "title": title}})

    def handle_music_delete(self, track_id):
        self.require_admin()
        conn = db_connect()
        try:
            row = conn.execute("SELECT kind FROM music_tracks WHERE id=?", (track_id,)).fetchone()
            if not row:
                raise ApiError(404, "曲目不存在或已被删除")
            conn.execute("DELETE FROM music_tracks WHERE id=?", (track_id,))
            conn.commit()
        finally:
            conn.close()
        self.send_json(200, {"ok": True, "id": track_id})


def main():
    init_db()
    port = int(os.environ.get("PORT", "8787"))
    host = "0.0.0.0"
    server = ThreadingHTTPServer((host, port), Handler)
    server.daemon_threads = True
    print(f"tanglizi-blog-backend listening on {host}:{port}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
