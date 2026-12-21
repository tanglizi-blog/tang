import { visit } from "unist-util-visit";

/**
 * 给 Markdown 正文里的站内根路径链接 / 图片加上部署子路径前缀（如 /tang/）。
 */
export default function rehypeBaseLinks(base = "/tang/") {
	const prefix = String(base || "/").replace(/\/+$/, "");
	if (!prefix) return () => {};
	return (tree) => {
		visit(tree, "element", (node) => {
			if (!node || !node.properties) return;
			const attr =
				node.tagName === "a"
					? "href"
					: node.tagName === "img" || node.tagName === "video" || node.tagName === "source"
						? "src"
						: null;
			if (!attr) return;
			const value = node.properties[attr];
			if (typeof value !== "string") return;
			if (!value.startsWith("/") || value.startsWith("//")) return;
			if (value === prefix || value.startsWith(prefix + "/")) return;
			node.properties[attr] = prefix + value;
		});
	};
}
