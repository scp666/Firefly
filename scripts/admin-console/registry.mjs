// 控制台模块注册表
// 每个条目对应 src/config 下的一个「导出的配置对象」，key 必须全局唯一。
// 注意：这里只登记数据型配置；由函数生成的（如 navBarConfig）会被 core 自动判定为只读。

export const registry = [
	// ── 站点 ──────────────────────────────────────────────
	{ key: "siteConfig", file: "siteConfig.ts", exportName: "siteConfig", label: "站点基础配置", group: "站点" },
	{ key: "profileConfig", file: "profileConfig.ts", exportName: "profileConfig", label: "个人资料", group: "站点" },
	{ key: "announcementConfig", file: "announcementConfig.ts", exportName: "announcementConfig", label: "公告", group: "站点" },

	// ── 外观 ──────────────────────────────────────────────
	{ key: "backgroundWallpaper", file: "backgroundWallpaper.ts", exportName: "backgroundWallpaper", label: "背景壁纸", group: "外观" },
	{ key: "fontConfig", file: "fontConfig.ts", exportName: "fontConfig", label: "字体选择", group: "外观" },
	{ key: "fontsList", file: "fontConfig.ts", exportName: "fontsList", label: "字体列表", group: "外观" },
	{ key: "displaySettingsConfig", file: "displaySettingsConfig.ts", exportName: "displaySettingsConfig", label: "显示设置面板", group: "外观" },
	{ key: "sidebarLayoutConfig", file: "sidebarConfig.ts", exportName: "sidebarLayoutConfig", label: "侧边栏布局", group: "外观" },
	{ key: "sakuraConfig", file: "effectsConfig.ts", exportName: "sakuraConfig", label: "樱花特效", group: "外观" },
	{ key: "expressiveCodeConfig", file: "expressiveCodeConfig.ts", exportName: "expressiveCodeConfig", label: "代码高亮", group: "外观" },

	// ── 内容与页面 ─────────────────────────────────────────
	{ key: "dynamicConfig", file: "dynamicConfig.ts", exportName: "dynamicConfig", label: "动态页", group: "内容与页面" },
	{ key: "galleryConfig", file: "galleryConfig.ts", exportName: "galleryConfig", label: "相册", group: "内容与页面" },
	{ key: "friendsPageConfig", file: "friendsConfig.ts", exportName: "friendsPageConfig", label: "友链页设置", group: "内容与页面" },
	{ key: "friendsConfig", file: "friendsConfig.ts", exportName: "friendsConfig", label: "友链列表", group: "内容与页面" },
	{ key: "sponsorConfig", file: "sponsorConfig.ts", exportName: "sponsorConfig", label: "打赏", group: "内容与页面" },
	{ key: "booknavPageConfig", file: "booknavConfig.ts", exportName: "booknavPageConfig", label: "书签页设置", group: "内容与页面" },
	{ key: "booknavConfig", file: "booknavConfig.ts", exportName: "booknavConfig", label: "书签导航数据", group: "内容与页面" },
	{ key: "licenseConfig", file: "licenseConfig.ts", exportName: "licenseConfig", label: "许可证", group: "内容与页面" },
	{ key: "coverImageConfig", file: "coverImageConfig.ts", exportName: "coverImageConfig", label: "封面图", group: "内容与页面" },

	// ── 功能组件 ───────────────────────────────────────────
	{ key: "commentConfig", file: "commentConfig.ts", exportName: "commentConfig", label: "评论系统", group: "功能组件" },
	{ key: "musicPlayerConfig", file: "musicConfig.ts", exportName: "musicPlayerConfig", label: "音乐播放器", group: "功能组件" },
	{ key: "analyticsConfig", file: "analyticsConfig.ts", exportName: "analyticsConfig", label: "统计分析", group: "功能组件" },
	{ key: "mermaidConfig", file: "mermaidConfig.ts", exportName: "mermaidConfig", label: "Mermaid 图表", group: "功能组件" },
	{ key: "plantumlConfig", file: "plantumlConfig.ts", exportName: "plantumlConfig", label: "PlantUML 图表", group: "功能组件" },
	{ key: "live2dWidgetConfig", file: "pioConfig.ts", exportName: "live2dWidgetConfig", label: "Live2D 看板娘", group: "功能组件" },
	{ key: "spineModelConfig", file: "pioConfig.ts", exportName: "spineModelConfig", label: "Spine 模型", group: "功能组件" },

	// ── 导航 ──────────────────────────────────────────────
	{ key: "LinkPresets", file: "navBarConfig.ts", exportName: "LinkPresets", label: "导航链接预设", group: "导航" },
	{ key: "navBarSearchConfig", file: "navBarConfig.ts", exportName: "navBarSearchConfig", label: "导航搜索", group: "导航" },
	{ key: "navBarConfig", file: "navBarConfig.ts", exportName: "navBarConfig", label: "导航栏结构", group: "导航" },
];

const byKey = new Map(registry.map((m) => [m.key, m]));

export function getModule(key) {
	return byKey.get(key) || null;
}

export function listModules() {
	return registry.map((m) => ({
		key: m.key,
		file: m.file,
		exportName: m.exportName,
		label: m.label,
		group: m.group,
	}));
}

export const GROUP_ORDER = ["站点", "外观", "内容与页面", "功能组件", "导航"];
