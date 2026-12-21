# 糖栗子

一个用 [Astro](https://astro.build/) + [Firefly（CuteLeaf/Firefly）](https://github.com/CuteLeaf/Firefly) 主题搭起来的个人博客，托管在 GitHub Pages：

- 线上地址：<https://tanglizi-blog.github.io/tang/>
- 管理后台：<https://tanglizi-blog.github.io/tang/admin/>

沿用「冬日限定 · 糖炒栗子」的暖栗色视觉：雪夜栗子摊横幅、手绘栗子纸袋手机壁纸、冬日主题文章封面，以及原来的**糖栗子电台**、**游客留言区**、**冬日飘雪**和**管理员后台**。

## 功能特性

- **Firefly 布局**：顶部导航（渐变透明 + 搜索）、桌面双侧栏（个人资料 / 公告 / 分类 / 标签；站点统计 / 站点信息 / 日历 / 文章目录）、横幅壁纸、文章卡片列表、归档 / 分类 / 标签 / 关于 / 留言板；移动端自适应底部组件。
- **内容与阅读**：Markdown / MDX 文章、封面图与 LQIP 占位、阅读时长、文章目录、相关推荐、上下篇导航、代码高亮（Expressive Code，含复制按钮）、KaTeX 数学公式、提示块（`> [!TIP]`）、全文搜索（Pagefind）、RSS / Atom 订阅。
- **冬日糖炒栗子主题**：`themeColor.hue: 22` 暖栗色、雪夜糖炒栗子摊横幅与手机竖版壁纸、5 张冬日栗子主题封面图；首页文案、公告板、个人资料、导航与侧栏文案均已改为「糖栗子」。
- **糖栗子电台**：右下角悬浮按钮 + 可收起播放面板，播放后台「电台管理」里配置的音频直链；支持播放 / 暂停、上一首 / 下一首、音量、进度、跨页续播与跨页面切换不中断（播放器挂在 Swup 容器之外）。
- **游客留言区**：文章页底部与留言板均可免登录留言（昵称 + 最多 600 字），由小后端存入 SQLite；带蜜罐与频率限制、内容按纯文本转义显示；留言区随 Swup 切页自动重新挂载。
- **管理员后台**：GitHub 账号登录后在线新建、编辑、预览文章（保存即提交到仓库并触发自动部署），支持草稿、搜索、Markdown 工具条、`::video` 视频直链插入与预览、Ctrl/Cmd + S 保存；内置留言管理与电台管理。
- **文章视频直链**：在正文单独一行写 `::video https://example.com/clip.mp4 说明文字` 即可渲染为原生 `<video>` 播放器（`src/plugins/remark-video-directive.mjs`）。
- **冬日飘雪**：轻量 Canvas 雪花，全站固定背景层，随主题切色、页面隐藏时暂停，尊重 `prefers-reduced-motion`。
- **子路径部署**：默认 `base: /tang/`（可用环境变量 `BASE_PATH` 覆盖），站内链接、Markdown 正文链接、订阅源与静态资源均已适配。

## 技术栈

- Astro 7.4.13（静态输出）+ Tailwind CSS v4 + Svelte 5 + Swup（`@swup/astro` 页面过渡）
- Pagefind 搜索、Expressive Code 代码高亮、astro-icon / Iconify 离线图标集、KaTeX
- Python 3 标准库小后端（`backend/server.py`，GitHub OAuth + GitHub Contents API 文章代理 + SQLite 留言 / 电台）

## 本地开发

环境要求：Node.js ≥ 22.23.4、pnpm 12（`packageManager` 已锁定 `pnpm@12.23.0`）。

```bash
pnpm install
pnpm dev        # 本地预览：http://localhost:4321/tang/
pnpm build      # 构建静态站点到 dist/
pnpm preview    # 本地预览构建产物
```

> 站点默认挂在 `/tang/` 子路径下；若部署到根域名，可设置 `BASE_PATH=/ pnpm build`。

## 目录结构（关键文件）

```text
├── astro.config.mjs                 # Astro 配置：base="/tang/"、Markdown 插件、Swup 容器
├── public/
│   ├── admin/index.html             # 管理后台静态页（/tang/admin/）
│   ├── assets/admin/                # 后台样式与脚本（admin.js / admin.css / markdown-it）
│   └── favicon/                     # 站点图标（tang-32.png 等）
├── src/
│   ├── config/
│   │   ├── siteConfig.ts            # 站点标题/简介/主题色 hue 22/页面开关
│   │   ├── backgroundWallpaper.ts   # 横幅壁纸、首页标题与链接
│   │   ├── profileConfig.ts         # 个人资料卡片
│   │   ├── announcementConfig.ts    # 侧栏公告
│   │   ├── navBarConfig.ts          # 导航菜单
│   │   ├── sidebarConfig.ts         # 双侧栏组件排布
│   │   ├── musicConfig.ts           # Firefly 自带 APlayer 已关闭（改用糖栗子电台）
│   │   ├── fontConfig.ts            # 构建期字体子集化默认关闭（改走系统字体）
│   │   └── tangConfig.ts            # 旧站保留功能配置：后端 API / sharecode、飘雪开关
│   ├── content/
│   │   ├── posts/                   # 文章（*.md）+ images/ 封面图
│   │   └── spec/                    # about.md（关于页）、guestbook.md（留言板说明）
│   ├── components/
│   │   ├── comment/TangComments.astro        # 游客留言区组件
│   │   └── features/
│   │       ├── TangMusicPlayer.astro         # 糖栗子电台
│   │       └── TangSnowfall.astro            # 冬日飘雪
│   ├── assets/js/tang-comments.js / tang-music.js / tang-snow.js
│   ├── styles/tang-widgets.css      # 留言区 / 电台 / 飘雪 / 视频样式（映射 Firefly 主题变量）
│   ├── plugins/
│   │   ├── remark-video-directive.mjs   # ::video 视频直链指令
│   │   └── rehype-base-links.mjs        # 为 Markdown 正文根路径链接补 /tang/ 前缀
│   └── layouts/Layout.astro         # 全站布局（挂载电台、飘雪与全局脚本）
├── backend/                         # Python 小后端（OAuth 登录、文章读写、留言、电台）
└── .github/workflows/deploy.yml     # 推送到 main 自动构建并发布 GitHub Pages
```

## 写作与后台

1. 打开 <https://tanglizi-blog.github.io/tang/admin/>，用博客所有者的 GitHub 账号登录。
2. 「新建文章」填写标题、链接名（小写字母 / 数字 / 短横线）、日期、标签、摘要与正文；保存后后端会把文件提交到 `src/content/posts/<slug>.md`，触发 GitHub Actions 自动重新构建。
3. 后台「留言管理」可查看 / 删除读者留言；「电台管理」可添加、改名、删除音频直链，保存后前台「糖栗子电台」立即生效。

也可以直接手写 Markdown 文件，开头加上 front matter：

```yaml
---
title: "文章标题"
published: 2026-12-20
description: "一两句话的摘要，会显示在首页列表里。"
tags: ["随笔", "技术"]
category: "随笔"
image: "./images/cover-street.webp"
draft: false
---

正文从这里开始……
```

| 字段 | 说明 |
| --- | --- |
| `title` / `published` | 必填；标题与发布日期（`YYYY-MM-DD`） |
| `description` | 摘要，用于首页列表、搜索与横幅 |
| `tags` / `category` | 标签数组与分类（后台新建时分类默认写入「随笔」） |
| `image` | 封面图，相对当前文章的路径（图片放 `src/content/posts/images/`） |
| `draft` / `pinned` | 草稿不对外展示；`pinned: true` 置顶 |
| `comment` / `password` | 是否显示留言区（默认显示）；文章加密密码（可选） |

正文支持 GFM、代码块、提示块 `> [!TIP]`、`::video <直链> [说明]` 视频指令、`<iframe>` 嵌入等。

## 后端

`backend/` 是一个只用 Python 标准库的小服务（`ThreadingHTTPServer` + SQLite），线上实例：`https://tangblog-service.app.workbuddy.host/api`，前端配置在 `src/config/tangConfig.ts`（`api` 与 `sharecode`）。

- 接口：GitHub OAuth 登录回调、文章列表 / 详情 / 新建 / 更新（GitHub Contents API，写入 `src/content/posts/`，带 base_sha 乐观锁并保留封面 / 分类等字段）、留言增查删（频率限制 + 蜜罐）、电台曲目增删改查。
- 本地运行：复制 `backend/config.example.json` 为 `backend/config.json`，填入 GitHub OAuth App 的 `client_id` / `client_secret`（回调地址 `https://你的站点/tang/admin/`，scope 至少 `public_repo read:user`），然后：

  ```bash
  cd backend
  python server.py   # 默认监听 $PORT（未设置时为 8000）
  ```

- `backend/config.json`、`backend/data/`（SQLite 数据）已加入 `.gitignore`，不会入库。

## 部署

- **前台**：推送到 `main` 分支后，GitHub Actions（`.github/workflows/deploy.yml`）自动执行 `pnpm install --no-frozen-lockfile` → `pnpm run build` → 上传 `dist/` 并发布到 GitHub Pages。仓库 `Settings → Pages → Source` 需选择 **GitHub Actions**。
- **子路径**：`astro.config.mjs` 中 `base: process.env.BASE_PATH || "/tang/"`；仓库名不是 `tang` 时修改这里，或换成用户站点时设置 `BASE_PATH=/`。
- **后台静态页**：`public/admin/index.html` 随 `dist/` 一起发布，访问路径 `/tang/admin/`；后端 API 域名与 sharecode 如需更换，同时修改 `src/config/tangConfig.ts` 与 `backend/config.json` 的 `allowed_origins` / 环境。

## 致谢

- 主题基于 [CuteLeaf/Firefly](https://github.com/CuteLeaf/Firefly)（MIT License，见 `LICENSE`），在其之上做了「糖栗子」品牌、冬日视觉、子路径适配与旧站功能（电台 / 留言 / 后台 / 飘雪 / 视频指令）移植。
