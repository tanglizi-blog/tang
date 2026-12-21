import type { AnnouncementConfig } from "../types/announcementConfig";

export const announcementConfig: AnnouncementConfig = {
	// 公告标题
	title: "冬日限定 · 糖炒栗子出炉",

	// 公告内容
	content:
		"北风一起，街角的大铁锅就开始翻炒了。愿这里的文字也像刚出锅的糖炒栗子：热乎、踏实，带一点甜。天冷记得添衣，路过记得吃颗热栗子。",

	// 是否允许用户关闭公告
	closable: true,

	link: {
		// 启用链接
		enable: true,
		// 链接文本
		text: "认识一下",
		// 链接 URL
		url: "/about/",
		// 内部链接
		external: false,
	},
};
