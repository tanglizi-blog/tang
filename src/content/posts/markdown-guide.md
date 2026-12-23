---
title: "博客使用指南：如何写一篇新文章"
published: 2026-12-21
description: "从新建文章到自动上线，这份指南写给未来的自己：怎么用 Markdown 写文章，怎么在后台编辑，怎么让 GitHub 自动发布。"
tags: ["教程", "博客"]
category: "指南"
image: "./images/cover-chestnut.webp"
draft: false
---

这篇既是示例，也是说明书。以后想更新博客时，照着做就行。

## 新建一篇文章

推荐直接打开管理后台：`https://tanglizi-blog.github.io/tang/admin/`，用 GitHub 账号登录后点「新建文章」，填写标题、链接名、日期、标签、摘要和正文（分类默认写入「随笔」，想改分类可在仓库里编辑 front matter），保存后会提交到仓库并自动触发 GitHub Actions 重新构建，一两分钟后线上就能看到。

也可以手动在仓库的 `src/content/posts/` 目录下新建一个 `.md` 文件，文件名用英文小写和短横线（它会成为文章网址的一部分）。开头加上这段「前置信息」：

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
```

正文从这里开始……

各字段的意思：

| 字段 | 是否必填 | 说明 |
| --- | --- | --- |
| `title` | 必填 | 文章标题 |
| `published` | 必填 | 发布日期，格式 `年-月-日`，决定列表里的先后顺序 |
| `description` | 推荐 | 摘要，用于首页列表、搜索结果和横幅 |
| `tags` | 可选 | 标签数组，用来归类文章 |
| `category` | 可选 | 分类，会显示在侧边栏「分类」与归档页 |
| `image` | 可选 | 封面图，写成相对于当前文章的路径，例如 `./images/cover-street.webp` |
| `draft` | 可选 | 写成 `true` 时，文章不会出现在列表里 |
| `pinned` | 可选 | 写成 `true` 时置顶 |

## 常用的 Markdown 写法

**加粗**、*斜体*、`行内代码`，以及[链接](/about/)，都是常规操作。需要引用别人的话时：

> 好文章是改出来的，好博客是写出来的。

需要列清单时：

1. 先写，再写好；
2. 写完读一遍，删掉多余的字；
3. 发表。

## 插入视频

想放一段视频时，可以单独一行写 `::video` 加上视频直链，后面的说明文字可选：

```markdown
::video https://example.com/media/clip.mp4 午后窗边的一杯果茶
```

页面会自动显示成带控制条的播放器，支持 MP4、WebM、MOV 等浏览器能直接播放的格式。在管理后台写文章时，也可以点正文上方的「▶ 视频」按钮，填入直链和说明后插入。

需要嵌入 B 站等平台的视频，也可以直接粘贴 `<iframe>` 嵌入代码。

## 提示块与代码块

Firefly 支持用 `> [!TIP]`、`> [!NOTE]`、`> [!WARNING]` 这样的写法插入提示块：

> [!TIP]
> 写文章的时候旁边可以放一颗糖栗子，或者一杯热茶。

代码块三个反引号后面写上语言名，就会自动高亮，还支持行号与折叠：

```js
const posts = ["随笔", "技术", "教程"];

posts.forEach((tag, index) => {
  console.log(`${index + 1}. #${tag}`);
});
```

## 让它自动上线

改完文章后，在项目目录里依次执行：

```bash
git add .
git commit -m "新文章：文章标题"
git push
```

GitHub Actions 会自动安装依赖、构建并发布，大约一两分钟后刷新页面就能看到。也可以在本地预览：

```bash
pnpm install
pnpm dev
```

## 想换换样子？

站点标题、简介、主题色在 `src/config/siteConfig.ts`；侧边栏在 `src/config/sidebarConfig.ts`；导航菜单在 `src/config/navBarConfig.ts`；横幅壁纸与首页文案在 `src/config/backgroundWallpaper.ts`；个人资料在 `src/config/profileConfig.ts`。改完推送，一切就生效了。
