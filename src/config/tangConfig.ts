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
	// 看板娘 Live2D Widget（stevenjoezhang/live2d-widget）
	// 桌面端固定在左下角，宽度 ≤1023px 的移动端 / 平板不加载；模型经 jsDelivr 的 fghrsh/live2d_api 仓库获取
	live2d: {
		enable: true,
		// 初始模型：0 Pio / 1 Tia / 2 22娘 / 3 33娘 / 4 静久 / 5 海王星系列 / 6 丛云
		modelId: 0,
		// 悬浮工具栏：一言、纸飞机小游戏、切换模型、换装、拍照、关闭
		tools: ["hitokoto", "asteroids", "switch-model", "switch-texture", "photo", "quit"],
	},
};
