import syntaxHighlight from "@11ty/eleventy-plugin-syntaxhighlight";

/* ---------- 小工具 ---------- */
const pad = (n) => String(n).padStart(2, "0");
const toDate = (value) => (value instanceof Date ? value : new Date(value));

/* ---------- 文章内视频直链：::video https://example.com/clip.mp4 说明文字 ---------- */
const MAX_VIDEO_URL = 500;
const MAX_VIDEO_CAPTION = 120;
const escapeHtml = (value) =>
  String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

function parseVideoLine(line) {
  const match = /^::video[ \t]+(\S+)(?:[ \t]+(.+))?$/.exec(String(line || "").trim());
  if (!match) return null;
  const url = match[1];
  if (url.length > MAX_VIDEO_URL) return null;
  if (!/^https?:\/\/[^\s/]+/i.test(url)) return null;
  let caption = (match[2] || "").trim();
  if (/^["“].*["”]$/.test(caption)) caption = caption.slice(1, -1).trim();
  if (caption.length > MAX_VIDEO_CAPTION) caption = caption.slice(0, MAX_VIDEO_CAPTION);
  return { url, caption };
}

function renderVideoHtml({ url, caption }) {
  const safeUrl = escapeHtml(url);
  const cap = caption ? `<figcaption>${escapeHtml(caption)}</figcaption>` : "";
  return (
    `<figure class="post-video">` +
    `<video controls preload="metadata" playsinline src="${safeUrl}"></video>` +
    `${cap}</figure>`
  );
}

/** 给 Eleventy 的 markdown-it 加一个块级规则：独立一行的 ::video 指令渲染成原生播放器。 */
function videoDirectivePlugin(mdLib) {
  mdLib.block.ruler.before("paragraph", "video_directive", (state, startLine, endLine, silent) => {
    if (state.sCount[startLine] - state.blkIndent >= 4) return false;
    const pos = state.bMarks[startLine] + state.tShift[startLine];
    const max = state.eMarks[startLine];
    const parsed = parseVideoLine(state.src.slice(pos, max));
    if (!parsed) return false;
    if (silent) return true;
    const token = state.push("video_directive", "figure", 0);
    token.block = true;
    token.meta = parsed;
    token.map = [startLine, startLine + 1];
    state.line = startLine + 1;
    return true;
  });
  mdLib.renderer.rules.video_directive = (tokens, idx) => renderVideoHtml(tokens[idx].meta);
}

/**
 * 读取文章列表：只保留 src/posts/ 下的 Markdown，排除草稿（draft: true），按日期从新到旧。
 */
function getPosts(collectionApi) {
  return collectionApi
    .getFilteredByGlob("src/posts/*.md")
    .filter((item) => !item.data.draft)
    .sort((a, b) => toDate(b.date) - toDate(a.date));
}

export default function (eleventyConfig) {
  /* ---------- 插件 ---------- */
  // 代码高亮（Prism，在构建时完成，不依赖浏览器 JS）
  eleventyConfig.addPlugin(syntaxHighlight);

  // Markdown 里支持视频直链（::video 指令），渲染为原生 <video> 播放器
  eleventyConfig.amendLibrary("md", videoDirectivePlugin);

  /* ---------- 静态资源 ---------- */
  eleventyConfig.addPassthroughCopy("src/assets");

  /* ---------- 日期格式 ---------- */
  eleventyConfig.addFilter("isoDate", (value) => {
    const d = toDate(value);
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  });
  eleventyConfig.addFilter("niceDate", (value) => {
    const d = toDate(value);
    return `${d.getUTCFullYear()} 年 ${d.getUTCMonth() + 1} 月 ${d.getUTCDate()} 日`;
  });
  eleventyConfig.addFilter("yearMonth", (value) => {
    const d = toDate(value);
    return `${d.getUTCFullYear()}.${pad(d.getUTCMonth() + 1)}`;
  });
  eleventyConfig.addFilter("monthDay", (value) => {
    const d = toDate(value);
    return `${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  });
  eleventyConfig.addFilter("dayNum", (value) => pad(toDate(value).getUTCDate()));

  /* ---------- Atom 订阅用的小工具 ---------- */
  // 把站内路径拼成完整网址："/posts/a/" + "https://name.github.io" -> "https://name.github.io/posts/a/"
  eleventyConfig.addFilter("absoluteUrl", (url, base) => new URL(url, base).toString());
  // RFC 3339 时间格式（Atom 要求）
  eleventyConfig.addFilter("rfc3339", (value) => toDate(value).toISOString());
  // 把正文（HTML）里的站内根路径链接改写为完整网址，供订阅源阅读器使用
  eleventyConfig.addFilter("absoluteHtml", (html, origin, pathPrefix = "/") => {
    const base = String(origin).replace(/\/+$/, "");
    const dir = String(pathPrefix).replace(/^\/+|\/+$/g, "");
    const root = dir ? `${base}/${dir}` : base;
    return String(html || "").replace(/\b(href|src)="\/(?!\/)/g, (match, attr) => `${attr}="${root}/`);
  });

  /* ---------- 阅读时长（约数：中文 350 字/分钟，英文 200 词/分钟） ---------- */
  eleventyConfig.addFilter("readingTime", (html) => {
    const text = String(html || "")
      .replace(/<pre[\s\S]*?<\/pre>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/&[a-z#0-9]+;/gi, " ");
    const cjk = (text.match(/[\u3400-\u9fff]/g) || []).length;
    const latin = (text.replace(/[\u3400-\u9fff]/g, " ").match(/[A-Za-z0-9]+/g) || []).length;
    return Math.max(1, Math.ceil(cjk / 350 + latin / 200));
  });

  /* ---------- 纯文本摘要 ---------- */
  eleventyConfig.addFilter("excerpt", (html, len = 96) => {
    const text = String(html || "")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    return text.length > len ? `${text.slice(0, len)}…` : text;
  });

  /* ---------- 按年份分组：[{ year, posts }]，年份从新到旧 ---------- */
  eleventyConfig.addFilter("byYear", (posts) => {
    const map = new Map();
    for (const post of posts || []) {
      const y = toDate(post.date).getUTCFullYear();
      if (!map.has(y)) map.set(y, []);
      map.get(y).push(post);
    }
    return [...map.entries()]
      .sort((a, b) => b[0] - a[0])
      .map(([year, yearPosts]) => ({ year, posts: yearPosts }));
  });

  /* ---------- 相邻文章：newer = 较新的一篇，older = 较早的一篇 ---------- */
  eleventyConfig.addFilter("neighbors", (posts, url) => {
    const list = posts || [];
    const index = list.findIndex((p) => p.url === url);
    if (index === -1) return {};
    return {
      newer: index > 0 ? list[index - 1] : null,
      older: index < list.length - 1 ? list[index + 1] : null,
    };
  });

  /* ---------- 集合 ---------- */
  eleventyConfig.addCollection("posts", (collectionApi) => getPosts(collectionApi));

  // 标签列表：按文章数从多到少排序
  eleventyConfig.addCollection("tagList", (collectionApi) => {
    const map = new Map();
    for (const post of getPosts(collectionApi)) {
      for (const tag of post.data.tags || []) {
        if (!map.has(tag)) map.set(tag, []);
        map.get(tag).push(post);
      }
    }
    return [...map.entries()]
      .map(([name, posts]) => ({ name, count: posts.length, posts }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "zh"));
  });

  /* ---------- 目录与模板引擎 ---------- */
  return {
    dir: {
      input: "src",
      output: "_site",
      includes: "_includes",
      data: "_data",
    },
    // Markdown 里也可以写 Nunjucks 语法（一般用不到）
    markdownTemplateEngine: "njk",
    htmlTemplateEngine: "njk",
    templateFormats: ["md", "njk", "html"],
    // 部署到「项目站点」（地址形如 https://用户名.github.io/仓库名/）时，
    // CI 会自动传入 PATH_PREFIX；本地预览保持 "/" 即可。
    pathPrefix: process.env.PATH_PREFIX || "/",
  };
}
