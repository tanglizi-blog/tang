/**
 * 糖栗子 · Markdown 视频直链指令（移植自 Eleventy 站 eleventy.config.js 的 videoDirectivePlugin）
 *
 * 独立一行的 `::video <http(s) 直链> [说明文字]` 渲染为原生 <video> 播放器：
 *   ::video https://example.com/clip.mp4 冬天第一场雪
 * 没有说明文字时只输出视频；URL 必须是 http/https 且不超过 500 字符，否则按普通段落保留。
 */

const MAX_VIDEO_URL = 500;
const MAX_VIDEO_CAPTION = 120;

const VIDEO_LINE =
	/^::video[ \t]+(\S+)(?:[ \t]+(.+))?$/;

const escapeHtml = (value) =>
	String(value)
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
		.replace(/'/g, "&#39;");

function parseVideoLine(line) {
	const match = VIDEO_LINE.exec(String(line || "").trim());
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

function nodeText(node) {
	if (!node) return "";
	if (node.type === "text" || node.type === "inlineCode") return node.value || "";
	if (Array.isArray(node.children)) return node.children.map(nodeText).join("");
	return "";
}

export function remarkVideoDirective() {
	return (tree) => {
		if (!tree || !Array.isArray(tree.children)) return;
		const next = [];
		for (const node of tree.children) {
			if (node.type === "paragraph" && Array.isArray(node.children)) {
				const parsed = parseVideoLine(nodeText(node));
				if (parsed) {
					next.push({
						type: "html",
						value: renderVideoHtml(parsed),
					});
					continue;
				}
			}
			next.push(node);
		}
		tree.children = next;
	};
}

export default remarkVideoDirective;
