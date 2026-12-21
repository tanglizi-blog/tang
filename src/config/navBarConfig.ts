import {
	type NavBarConfig,
	type NavBarLink,
	type NavBarSearchConfig,
	NavBarSearchMethod,
} from "../types/navBarConfig";

const links: NavBarLink[] = [
	{
		name: "主页",
		url: "/",
		icon: "material-symbols:home",
	},
	{
		name: "文章",
		url: "#",
		icon: "material-symbols:article",
		children: [
			{
				name: "归档",
				url: "/archive/",
				icon: "material-symbols:archive",
			},
			{
				name: "分类",
				url: "/categories/",
				icon: "material-symbols:folder-open-rounded",
			},
			{
				name: "标签",
				url: "/tags/",
				icon: "material-symbols:tag-rounded",
			},
		],
	},
	{
		name: "留言",
		url: "/guestbook/",
		icon: "material-symbols:chat",
		pageKey: "guestbook",
	},
	{
		name: "关于",
		url: "/about/",
		icon: "material-symbols:person",
	},
	{
		name: "链接",
		url: "#",
		icon: "material-symbols:link",
		children: [
			{
				name: "GitHub",
				url: "https://github.com/tanglizi-blog",
				external: true,
				icon: "fa7-brands:github",
			},
			{
				name: "RSS 订阅",
				url: "/rss/",
				icon: "fa7-solid:rss",
			},
		],
	},
];

export const navBarConfig: NavBarConfig = { links };

// 导航搜索配置
export const navBarSearchConfig: NavBarSearchConfig = {
	method: NavBarSearchMethod.PageFind,
};
