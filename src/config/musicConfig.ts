import type { MusicPlayerConfig } from "../types/musicConfig";

// Firefly 自带的 APlayer 播放器关闭：本站使用独立的「糖栗子电台」悬浮播放器（曲目由后台维护）
export const musicPlayerConfig: MusicPlayerConfig = {
	showInNavbar: false,
	showInSidebar: false,
	mode: "local",
	volume: 0.55,
	playMode: "list",
	showLyrics: false,
	showFloatingLyrics: false,
	meting: {
		api: "https://api.i-meto.com/meting/api?server=:server&type=:type&id=:id&r=:r",
		server: "netease",
		type: "playlist",
		id: "",
		auth: "",
		fallbackApis: [],
	},
	local: {
		playlist: [],
	},
};
