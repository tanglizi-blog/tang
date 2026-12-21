import type { AnnouncementConfig } from "../types/announcementConfig";

export const announcementConfig: AnnouncementConfig = {
	// 公告标题
	title: "今日晴 · 糖栗子小站营业中",

	// 公告内容
	content:
		"阳光落在窗边，绿植和瓶瓶罐罐都亮晶晶的。这里收着代码、读书笔记和一些不着急的日常——愿每次来，都像坐在洒满阳光的位子上，被温柔打理好心情。",

	// 是否允许用户关闭公告
	closable: true,

	link: {
		// 启用链接
		enable: true,
		// 链接文本
		text: "进去坐坐",
		// 链接 URL
		url: "/about/",
		// 内部链接
		external: false,
	},
};
