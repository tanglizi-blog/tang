# 糖栗子 · 个人博客

一个用 [Eleventy](https://www.11ty.dev/) 构建、托管在 GitHub Pages 的静态个人博客。写作仍然只是 Markdown 加一次 `git push`；另外自带一个轻量 Python 小后端，提供 GitHub 账号登录的文章管理后台和游客留言板。

<p>
  <img src="docs/preview-light.png" alt="浅色主题首页" width="49%">
  <img src="docs/preview-dark.png" alt="深色主题首页" width="49%">
</p>

## 已上线

- 博客地址：<https://tanglizi-blog.github.io/tang/>
- 仓库地址：<https://github.com/tanglizi-blog/tang>
- 已启用 GitHub Pages（Source 为 **GitHub Actions**）；之后每次把修改推送到 `main` 分支，Actions 会自动重新构建并发布，通常 1 分钟左右生效。

## 特性

- **专注写作**：文章就是 `src/posts/` 里的 Markdown 文件，带日期、摘要、标签即可发布
- **自动部署**：推送到 `main` 分支后由 GitHub Actions 自动构建并发布到 GitHub Pages
- **浅色 / 深色主题**：默认跟随系统，也可以点右上角的按钮手动切换并记住选择
- **响应式设计**：桌面、平板、手机都能舒服阅读
- **完整博客功能**：首页精选 + 文章列表、文章详情（阅读进度、上一篇 / 下一篇）、归档、标签、关于页、404 页
- **RSS 订阅**：自动生成 Atom 订阅源 `/feed.xml`
- **代码高亮**：代码块带语言标签、一键复制，构建时由 Prism 完成高亮
- **管理员后台**：打开 <https://tanglizi-blog.github.io/tang/admin/>，用 GitHub 账号登录后网页里直接新建、编辑、预览文章，保存即提交到仓库并触发自动部署；支持搜索、草稿、Markdown 工具条（含视频直链插入与预览试播）和 `Ctrl/Cmd + S`
- **文章内视频直链**：正文单独一行写 `::video https://…/clip.mp4 说明`（或后台「▶ 视频」按钮插入），构建时渲染为原生 `<video>` 播放器（支持 MP4 / WebM / MOV 等），带圆角纸感外框与图注，深浅色与移动端自适应，RSS 同步输出
- **游客留言区**：每篇文章底部都可以免登录留言（昵称 + 最多 600 字），留言由小后端存入 SQLite，管理员可在后台查看和删除；带频率限制与防机器人蜜罐，内容安全转义显示
- **背景音乐播放器**：右下角「糖栗子电台」，播放管理员在后台「电台管理」添加的 MP3 / M4A / AAC / OGG 等音频直链，支持播放 / 暂停、切歌、音量调节与跨页面续播；曲目可改名、试听或删除，歌单为空时前台自动隐藏播放器
- **阅读时长与输出优化**：自动估算阅读时间，生成 SEO / 分享卡片 meta 信息
- **冬日限定主题**：飘落的雪花（Canvas 飘雪，尊重「减少动态效果」偏好）、页头雪帽与霜边、页脚积雪、雪花水印，以及手绘糖炒栗子纸袋插画、栗子图标、侧栏「冬日糖炒栗子」便签和文末栗子落款
- **零前端依赖**：样式与交互均为原生 CSS / JavaScript，加载快

## 本地预览

需要 Node.js 18 及以上版本。

```bash
npm install
npm run dev      # 启动本地预览，默认 http://localhost:8080
npm run build    # 只构建一次，产物输出到 _site/
```

## 三步上线到 GitHub Pages

> 本项目已完成以下三步并上线；这一节保留作为换仓库或重新部署时的参考。日常写作只需 `git add` → `git commit` → `git push`。

### 第 1 步：新建仓库

登录 GitHub，点击右上角 **+ → New repository**：

- **Repository name** 填 `你的用户名.github.io`（例如 `xiaoming.github.io`），博客地址就是 `https://xiaoming.github.io/`；
- 想用别的仓库名（例如 `tang`）也可以，博客地址会变成 `https://xiaoming.github.io/tang/`，部署时会自动适配，不用改代码；
- 可见性选 **Public**，不要勾选 README、.gitignore、License。

### 第 2 步：推送代码

在项目根目录执行（把地址换成你自己的仓库）：

```bash
git remote add origin https://github.com/你的用户名/仓库名.git
git push -u origin main
```

按提示完成 GitHub 登录 / 授权即可。

### 第 3 步：开启 Pages

1. 打开仓库页面 → **Settings → Pages**；
2. 在 **Build and deployment → Source** 选择 **GitHub Actions**（不要选 Deploy from a branch）；
3. 打开 **Actions** 标签页，等待 **Deploy to GitHub Pages** 运行完成（约 1 分钟）；
4. 访问 `https://你的用户名.github.io/` 就能看到博客了。

之后每次 `git push`，都会自动重新构建并发布。如果 Actions 没有自动触发，可以进入 Actions → Deploy to GitHub Pages → Run workflow 手动运行一次。

## 个性化清单

| 想改什么 | 改哪里 |
| --- | --- |
| 站点名称、简介、作者、邮箱、GitHub 地址、网址 | `src/_data/site.json` |
| 头像、浏览器标签图标 | `src/assets/images/avatar.svg`、`favicon.svg` |
| 首页大标题文案 | `src/_includes/layouts/home.njk` |
| 关于页内容 | `src/about.md` |
| 配色、字体、圆角、版心宽度 | `src/assets/css/style.css` 开头的 `:root` 与 `[data-theme="dark"]` 变量 |
| 文章内视频（`::video` 语法、播放器结构） | Markdown 渲染规则在 `eleventy.config.js`（`videoDirectivePlugin`），后台预览规则在 `src/assets/js/admin.js`（`videoDirectiveRule`），样式在 `src/assets/css/style.css` 的 `.prose .post-video` |
| 背景音乐曲目、音量与播放器样式 | `src/assets/js/music.js`（直链播放与播放器逻辑），播放器结构在 `src/_includes/partials/music-player.njk`，样式在 `src/assets/css/style.css` 第 10 节；歌曲名称与音频直链在管理后台「电台管理」中维护，存入后端 SQLite |
| 冬日主题的配色与栗子/雪花装饰 | `src/assets/css/style.css` 第 12 节（`--winter-*`、`--chestnut-*` 等变量），飘雪脚本在 `src/assets/js/snow.js`，栗子插画在 `src/_includes/partials/chestnut-art.njk` |
| 页脚署名与链接 | `src/_includes/partials/footer.njk` |

> **重要**：请把 `src/_data/site.json` 里的 `url` 改成你的博客地址，例如 `https://xiaoming.github.io`（结尾不要带斜杠）。它会影响 RSS 订阅、分享卡片和搜索引擎收录里的完整链接。

## 写一篇新文章

1. 在 `src/posts/` 下新建一个 Markdown 文件，文件名用英文小写和短横线，例如 `my-first-trip.md`（它会成为文章网址的一部分）；
2. 以这段模板开头：

~~~~markdown
---
layout: layouts/post.njk
title: "文章标题"
date: 2026-12-22
description: "一两句话的摘要，会显示在首页列表和 RSS 里。"
tags: ["随笔", "旅行"]
---

正文从这里开始，支持标题、列表、引用、表格、代码块、图片等 Markdown 语法。
~~~~

| 字段 | 说明 |
| --- | --- |
| `layout` | 固定写 `layouts/post.njk`，不要删除 |
| `title` | 文章标题（必填） |
| `date` | 发布日期，格式 `年-月-日`，决定文章排序（必填） |
| `description` | 摘要，显示在首页、归档与 RSS 中（推荐填写） |
| `tags` | 标签数组，首页标签块、标签页会自动生成（可选） |
| `draft` | 写成 `true` 时，文章不会出现在首页、归档、标签页和 RSS 中（可选） |

3. 保存后提交并推送：

```bash
git add .
git commit -m "新文章：文章标题"
git push
```

等 Actions 运行结束，刷新博客即可看到新文章。

**不想在本地装环境？** 直接在 GitHub 仓库页面点 **Add file → Create file**，新建 `src/posts/xxx.md`，粘贴上面的模板并 **Commit changes**，效果完全一样。

**插入图片**：把图片放进 `src/assets/images/`，正文里写 `![图片说明](/assets/images/图片文件名.png)`。

**插入视频**：正文单独一行写 `::video 视频直链 说明文字`（说明可省略），例如 `::video https://example.com/clip.mp4 冬天第一场雪`，前台会显示为可播放的播放器；管理后台的「▶ 视频」按钮会自动帮你插入。

**不想碰命令行？** 用管理员后台写也行，见下一节。

## 管理后台与游客留言区

- **后台入口**：<https://tanglizi-blog.github.io/tang/admin/>，点「使用 GitHub 账号登录」，授权 GitHub 账号 `tanglizi-blog` 即可进入工作台。
- **写文章**：左侧选「新建文章」，填标题、链接名（英文小写与短横线）、日期、标签、摘要和正文；点 Markdown 工具条末尾的「▶ 视频」可以填视频直链与说明插入正文（`::video` 指令），切到「预览」即可试播。保存后后台会通过 GitHub API 把 Markdown 提交到 `src/posts/`，约 1 分钟后 GitHub Actions 自动重新发布。
- **留言管理**：后台左侧切到「留言管理」可查看全部游客留言并删除不合适的留言。
- **电台管理**：后台左侧切到「电台管理」，填写名称与 `http(s)` 音频直链即可添加曲目，并可改名、试听或删除。改动即时生效，读者刷新页面后播放器就会读取最新歌单；直链加载失败时会自动跳到下一首，播放器内也会给出提示。歌单为空时前台不显示播放器，添加第一首曲目后自动出现。
- **留言区**：文章页底部自动出现留言板，读取站点配置里 `site.backend` 指向的后端接口；没配后端时不会渲染。
- **小后端**：代码在 `backend/`，只用 Python 3 标准库，负责 GitHub OAuth 登录、文章读写代理、SQLite 留言存储与电台曲目表（`GET /api/music` 公开读取，`POST/PUT/DELETE /api/admin/music` 管理员维护）。本仓库的线上实例已部署在 `https://tangblog-service.app.workbuddy.host/`（带分享校验参数，配置在 `src/_data/site.json` 的 `backend` 字段）。
- **自己部署后端**：复制 `backend/config.example.json` 为 `backend/config.json`，填入 GitHub OAuth App 的 `client_id` / `client_secret`（回调地址填 `https://你的用户名.github.io/仓库名/admin/`，权限用 `public_repo read:user`），然后运行：

  ```bash
  cd backend
  python3 server.py      # 默认监听 8787 端口，可用 PORT 环境变量修改
  ```

  `backend/config.json` 与 `backend/data/`（SQLite 数据）已加入 `.gitignore`，不会入库；部署到公网时注意通过环境变量或私密配置传入 `GITHUB_CLIENT_SECRET`。

## 目录结构

```text
.
├── .github/workflows/deploy.yml   # GitHub Actions：构建并发布到 Pages
├── backend/                       # Python 小后端：OAuth 登录、文章读写、留言与电台 SQLite
├── docs/                          # README 用预览图
├── eleventy.config.js             # Eleventy 配置：过滤器、集合、阅读时长等
├── package.json
└── src/
    ├── _data/
    │   ├── site.json              # 站点信息（最常改的文件）
    │   └── build.js               # 构建年份
    ├── _includes/
    │   ├── layouts/               # base / home / post / page / admin 布局
    │   └── partials/              # 页头、页脚、音乐播放器、留言区、冬日图标与栗子插画
    ├── assets/
    │   ├── css/style.css          # 全部样式（含留言区与冬日主题）
    │   ├── css/admin.css          # 管理后台样式
    │   ├── js/main.js             # 主题切换、复制代码、阅读进度
    │   ├── js/snow.js             # 冬日飘雪背景
    │   ├── js/music.js            # 背景音乐直链播放与播放器
    │   ├── js/comments.js         # 文章留言区
    │   ├── js/admin.js            # 管理后台
    │   ├── js/vendor/             # markdown-it（后台预览用）
    │   └── images/                # 头像、图标、文章图片
    ├── posts/                     # 文章（Markdown）
    ├── admin.njk                  # 管理后台页面
    ├── index.njk                  # 首页
    ├── archive.njk                # 归档页
    ├── tags.njk                   # 标签页
    ├── 404.njk                    # 404 页
    ├── feed.njk                   # Atom 订阅源
    └── about.md                   # 关于页
```

## 常见问题

**Actions 部署失败，提示 Pages 相关错误？**
到仓库 **Settings → Pages → Source** 确认已经选择 **GitHub Actions**，然后重新推送一次或在 Actions 页面点 **Re-run jobs**。

**打开网址是 404？**
先确认 Actions 已经是绿色对勾。如果仓库名不是 `用户名.github.io`，访问地址需要带上仓库名，例如 `https://用户名.github.io/仓库名/`。首次部署生效可能需要多等一两分钟。

**页面没样式、链接点不动？**
检查 Actions 的构建步骤是否成功；项目站点（非 `用户名.github.io` 仓库）的前缀由工作流自动传入 `PATH_PREFIX`，本地预览不需要设置。

**想换配色？**
修改 `src/assets/css/style.css` 顶部变量即可，例如把 `--accent` 换成你喜欢的主题色，`--bg`、`--ink` 分别控制背景与文字颜色；深色主题在 `[data-theme="dark"]` 里。

**想用自定义域名？**
在 **Settings → Pages → Custom domain** 填入域名并按提示配置 DNS，然后把 `src/_data/site.json` 里的 `url` 改成 `https://你的域名`。

## 技术栈

Eleventy 3 · Nunjucks · markdown-it · Prism（构建时高亮）· 原生 CSS / JS

文章内容版权归作者所有，代码部分可自由使用和修改。
