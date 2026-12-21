// 糖栗子 · 旧站保留功能（留言区 / 糖栗子电台 / 暖阳光瓣）共用配置
// 后端与 Eleventy 时代保持一致：GitHub OAuth 登录、文章代理、留言与电台曲目 SQLite
export const tangConfig = {
	backend: {
		api: "https://tangblog-service.app.workbuddy.host/api",
		sharecode: "W2BDR2STBX",
	},
	// 暖阳光瓣 Canvas（原冬日飘雪，改为柔粉花瓣与暖光微尘，尊重 prefers-reduced-motion）
	snow: {
		enable: true,
	},
};
