// 配置可视化控制台 —— Vite 开发期插件
// 仅在 `astro dev` 时生效（apply:"serve"），不进入生产构建。
// 所有 /__admin 路由均需登录；登录态用 HttpOnly Cookie 维持。
// 路由：
//   GET  /__admin                      控制台页面（未登录则返回登录页）
//   POST /__admin/api/login            登录
//   POST /__admin/api/logout           退出
//   GET  /__admin/api/modules          模块清单
//   GET  /__admin/api/module?key=xxx   模块可编辑树
//   GET  /__admin/api/raw?key=xxx      模块源文件内容
//   POST /__admin/api/save             保存配置 { key, ops }
//   POST /__admin/api/posts/new        新建文章
//   POST /__admin/api/dynamic/new      新建动态

import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { getModule, listModules } from "./registry.mjs";
import { applyOps, readModuleTree, readRaw, readModuleValue } from "./core.mjs";
import {
	SESSION_COOKIE,
	SESSION_MAX_AGE,
	createSession,
	destroySession,
	isLockedOut,
	isValidSession,
	parseCookies,
	recordFailure,
	recordSuccess,
	verifyCredentials,
} from "./auth.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, "../..");
const CONFIG_DIR = path.join(PROJECT_ROOT, "src", "config");
const POSTS_DIR = path.join(PROJECT_ROOT, "src", "content", "posts");
const DYNAMIC_DIR = path.join(PROJECT_ROOT, "src", "content", "dynamic");
const ARCHIVE_DIR = path.join(PROJECT_ROOT, "archive");
const ARCHIVE_POSTS_DIR = path.join(ARCHIVE_DIR, "posts");
const ARCHIVE_DYNAMIC_DIR = path.join(ARCHIVE_DIR, "dynamic");
const PUBLIC_DIR = path.join(PROJECT_ROOT, "public");
const UPLOAD_DIR = path.join(PUBLIC_DIR, "uploads");
const GALLERY_DIR = path.join(PUBLIC_DIR, "gallery");
const PROJECTS_DIR = path.join(PROJECT_ROOT, "src", "content", "projects");
const SPEC_DIR = path.join(PROJECT_ROOT, "src", "content", "spec");
const ABOUT_FILE = path.join(SPEC_DIR, "about.md");
const GALLERY_CONFIG = path.join(CONFIG_DIR, "galleryConfig.ts");
const MUSIC_CONFIG = path.join(CONFIG_DIR, "musicConfig.ts");
const IMAGE_EXT = new Set(["jpg", "jpeg", "png", "gif", "webp", "avif", "svg", "ico"]);
const ALLOWED_UPLOAD_EXT = new Set([
	"jpg", "jpeg", "png", "gif", "webp", "avif", "svg", "ico",
	"mp3", "ogg", "wav", "flac", "m4a", "aac",
	"mp4", "webm",
	"woff2", "woff", "ttf", "otf",
	"pdf",
]);

// 读取站点时区（用于动态时间戳），失败则回退上海
let TZ = "Asia/Shanghai";
try {
	const s = fs.readFileSync(path.join(CONFIG_DIR, "siteConfig.ts"), "utf8");
	const m = s.match(/(?:^|\n)\s*timezone:\s*["']([^"']+)["']/);
	if (m) TZ = m[1];
} catch {}

function sendJson(res, status, data) {
	const body = JSON.stringify(data);
	res.statusCode = status;
	res.setHeader("Content-Type", "application/json; charset=utf-8");
	res.setHeader("Cache-Control", "no-store");
	res.end(body);
}

function sendText(res, status, type, body) {
	res.statusCode = status;
	res.setHeader("Content-Type", type);
	res.setHeader("Cache-Control", "no-store");
	res.end(body);
}

function readBody(req) {
	return new Promise((resolve, reject) => {
		let buf = "";
		req.on("data", (c) => {
			buf += c;
			if (buf.length > 40 * 1024 * 1024) reject(new Error("请求体过大"));
		});
		req.on("end", () => resolve(buf));
		req.on("error", reject);
	});
}

async function readJson(req) {
	const raw = await readBody(req);
	try {
		return JSON.parse(raw);
	} catch {
		throw new Error("请求体不是合法 JSON");
	}
}

function resolveModuleFile(mod) {
	const abs = path.resolve(CONFIG_DIR, mod.file);
	if (!abs.startsWith(CONFIG_DIR)) throw new Error("非法文件路径");
	return abs;
}

function writeFileAtomic(absPath, content) {
	const tmp = `${absPath}.admin.tmp`;
	fs.writeFileSync(tmp, content, "utf8");
	fs.renameSync(tmp, absPath);
}

/* ───────────── Git 辅助 ───────────── */

// 本机 git 不在 PATH 中（常见于 Windows 便携安装），这里按候选路径解析可执行文件
const GIT_CANDIDATES = [
	process.env.GIT_BIN,
	"E:\\Git\\cmd\\git.exe",
	"C:\\Program Files\\Git\\cmd\\git.exe",
	"C:\\Program Files (x86)\\Git\\cmd\\git.exe",
].filter(Boolean);

let gitBin = null;

function resolveGitBin() {
	if (gitBin) return gitBin;
	gitBin = GIT_CANDIDATES.find((p) => fs.existsSync(p)) || "git";
	return gitBin;
}

// SSH 远程推送时避免交互式提示卡住（无 tty 环境下会一直等到超时）
function gitEnv() {
	const env = { ...process.env, GIT_TERMINAL_PROMPT: "0" };
	const key = path.join(process.env.USERPROFILE || "", ".ssh", "id_ed25519");
	if (process.env.USERPROFILE && fs.existsSync(key)) {
		env.GIT_SSH_COMMAND = `ssh -o BatchMode=yes -o StrictHostKeyChecking=accept-new -i "${key}"`;
	}
	return env;
}

function gitRun(args, timeout = 120000) {
	return new Promise((resolve) => {
		execFile(
			resolveGitBin(),
			args,
			{
				cwd: PROJECT_ROOT,
				windowsHide: true,
				timeout,
				maxBuffer: 20 * 1024 * 1024,
				env: gitEnv(),
			},
			(err, stdout, stderr) => {
				resolve({
					ok: !err,
					code: err ? Number(err.code) || 1 : 0,
					stdout: stdout || "",
					stderr: stderr || "",
					error: err ? String(err.message) : "",
				});
			},
		);
	});
}

function brief(r) {
	return { ok: r.ok, code: r.code, output: (r.stdout + r.stderr).trim() };
}

/* ───────────── GitHub GraphQL 代理（giscus 评论管理）───────────── */

async function ghGraphql(token, query, variables = {}) {
	try {
		const res = await fetch("https://api.github.com/graphql", {
			method: "POST",
			headers: {
				Authorization: `bearer ${token}`,
				"Content-Type": "application/json",
				"User-Agent": "firefly-admin-console",
			},
			body: JSON.stringify({ query, variables }),
		});
		const text = await res.text();
		let json;
		try {
			json = JSON.parse(text);
		} catch {
			return { ok: false, error: `GitHub HTTP ${res.status}: ${text.slice(0, 300)}` };
		}
		if (json.errors) {
			return { ok: false, error: json.errors.map((e) => e.message).join("; ") };
		}
		return { ok: true, data: json.data || {} };
	} catch (e) {
		return { ok: false, error: String(e && e.message ? e.message : e) };
	}
}

/* ───────────── 内容创作辅助 ───────────── */

function nowParts(tz) {
	const fmt = new Intl.DateTimeFormat("en-CA", {
		timeZone: tz,
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
		hour: "2-digit",
		minute: "2-digit",
		second: "2-digit",
		hourCycle: "h23",
	});
	const o = {};
	for (const p of fmt.formatToParts(new Date())) if (p.type !== "literal") o[p.type] = p.value;
	return {
		date: `${o.year}-${o.month}-${o.day}`,
		time: `${o.hour}:${o.minute}:${o.second}`,
		stamp: `${o.hour}${o.minute}${o.second}`,
	};
}

/** YAML 标量：用 JSON 双引号字符串，YAML 合法且自动转义 */
function q(v) {
	return JSON.stringify(String(v ?? ""));
}

async function slugify(input) {
	let pinyinFn = null;
	try {
		({ pinyin: pinyinFn } = await import("pinyin-pro"));
	} catch {
		pinyinFn = null;
	}
	let out = "";
	for (const ch of [...String(input)]) {
		if (/[\u4e00-\u9fff]/.test(ch) && pinyinFn) {
			const arr = pinyinFn(ch, { toneType: "none", type: "array" });
			out += `-${arr[0]}`;
		} else if (/[A-Za-z0-9]/.test(ch)) {
			out += ch;
		} else {
			out += "-";
		}
	}
	return out
		.toLowerCase()
		.replace(/[^a-z0-9-]/g, "")
		.replace(/-+/g, "-")
		.replace(/^-|-$/g, "");
}

function uniqueName(dir, base, ext) {
	let name = `${base}${ext}`;
	let n = 2;
	while (fs.existsSync(path.join(dir, name))) {
		name = `${base}-${n}${ext}`;
		n += 1;
	}
	return name;
}

/* ───────────── 内容（文章/动态）解析 ───────────── */

const CONTENT_TYPES = {
	post: { dir: POSTS_DIR, prefix: "src/content/posts" },
	dynamic: { dir: DYNAMIC_DIR, prefix: "src/content/dynamic" },
	project: { dir: PROJECTS_DIR, prefix: "src/content/projects" },
};
const ARCHIVE_TYPES = {
	post: { dir: ARCHIVE_POSTS_DIR, prefix: "archive/posts" },
	dynamic: { dir: ARCHIVE_DYNAMIC_DIR, prefix: "archive/dynamic" },
};

function unquoteYaml(s) {
	if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
		if (s[0] === '"') {
			try {
				return JSON.parse(s);
			} catch {
				return s.slice(1, -1);
			}
		}
		return s.slice(1, -1);
	}
	return s;
}

function parseFrontmatter(raw) {
	const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(raw);
	if (!m) return { fm: {}, body: raw };
	const fm = {};
	for (const line of m[1].split(/\r?\n/)) {
		const mm = /^([A-Za-z0-9_]+):\s*(.*)$/.exec(line);
		if (!mm) continue;
		const key = mm[1];
		const val = mm[2].trim();
		if (val === "") {
			fm[key] = "";
		} else if (val === "true" || val === "false") {
			fm[key] = val === "true";
		} else if (val.startsWith("[") && val.endsWith("]")) {
			fm[key] = val
				.slice(1, -1)
				.split(",")
				.map((s) => unquoteYaml(s.trim()))
				.filter((s) => s !== "");
		} else {
			fm[key] = unquoteYaml(val);
		}
	}
	return { fm, body: (m[2] || "").replace(/^\n+/, "").replace(/\n+$/, "") };
}

function serializePost(f) {
	const tags = Array.isArray(f.tags)
		? f.tags
		: String(f.tags || "")
				.split(/[,，]/)
				.map((t) => t.trim())
				.filter(Boolean);
	const date = /^\d{4}-\d{2}-\d{2}/.test(String(f.published || "")) ? String(f.published).slice(0, 10) : nowParts(TZ).date;
	return [
		"---",
		`title: ${q(f.title)}`,
		`published: ${date}`,
		`description: ${q(f.description || "")}`,
		`image: ${q(f.image || "")}`,
		`tags: [${tags.map(q).join(", ")}]`,
		`category: ${q(f.category || "")}`,
		`draft: ${f.draft ? "true" : "false"}`,
		`lang: ${q(f.lang || "")}`,
		"---",
		"",
		String(f.content || ""),
		"",
	].join("\n");
}

function serializeDynamic(f) {
	const t = nowParts(TZ);
	const published = String(f.published || "").trim() || `${t.date} ${t.time}`;
	const head = ["---", `published: ${published}`];
	if (String(f.location || "").trim()) head.push(`location: ${q(f.location)}`);
	if (f.pinned) head.push("pinned: true");
	head.push("---", "", String(f.content || ""), "");
	return head.join("\n");
}

function listOne(type, archived) {
	const cfg = archived ? ARCHIVE_TYPES[type] : CONTENT_TYPES[type];
	if (!cfg || !fs.existsSync(cfg.dir)) return [];
	return fs
		.readdirSync(cfg.dir)
		.filter((f) => f.endsWith(".md"))
		.map((f) => {
			const abs = path.join(cfg.dir, f);
			const raw = fs.readFileSync(abs, "utf8");
			const { fm, body } = type === "project" ? parseProjectFm(raw) : parseFrontmatter(raw);
			const st = fs.statSync(abs);
			const named = type === "post" || type === "project";
			return {
				type,
				archived: !!archived,
				file: `${cfg.prefix}/${f}`,
				name: f,
				title: named ? fm.title || f.replace(/\.md$/, "") : String(body).replace(/\s+/g, " ").slice(0, 60),
				published: String(fm.published || ""),
				date: String(fm.published || "").slice(0, 10),
				category: fm.category || "",
				tags: Array.isArray(fm.tags) ? fm.tags : [],
				status: fm.status || "",
				draft: !!fm.draft,
				location: fm.location || "",
				pinned: !!fm.pinned,
				mtime: st.mtimeMs,
				preview:
					type === "post"
						? `/posts/${f.replace(/\.md$/, "")}/`
						: type === "project"
							? `/projects/${f.replace(/\.md$/, "")}/`
							: "/dynamic/",
			};
		});
}

function listContent(type, archived) {
	const sorted = (arr) => arr.sort((a, b) => String(b.published).localeCompare(String(a.published)) || b.mtime - a.mtime);
	if (type === "all") return sorted([...listOne("post", archived), ...listOne("dynamic", archived)]);
	return sorted(listOne(type, archived));
}

function contentAbs(type, file, archived) {
	const cfg = archived ? ARCHIVE_TYPES[type] : CONTENT_TYPES[type];
	if (!cfg) return null;
	const base = path.basename(String(file || ""));
	if (!base || !base.endsWith(".md")) return null;
	const abs = path.join(cfg.dir, base);
	if (!abs.startsWith(cfg.dir)) return null;
	return { abs, base, cfg };
}

/* ───────────── 项目（projects）───────────── */

function yamlScalarInto(obj, key, rawVal) {
	const v = String(rawVal ?? "").trim();
	if (v === "") obj[key] = "";
	else if (v === "true" || v === "false") obj[key] = v === "true";
	else if (/^-?\d+(\.\d+)?$/.test(v)) obj[key] = Number(v);
	else obj[key] = unquoteYaml(v);
}

/** 解析项目 frontmatter：支持标量、内联数组、块状列表（tags / link） */
function parseProjectFm(raw) {
	const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(raw);
	if (!m) return { fm: {}, body: raw };
	const lines = m[1].split(/\r?\n/);
	const fm = {};
	for (let i = 0; i < lines.length; i++) {
		const mm = /^([A-Za-z0-9_]+):\s*(.*)$/.exec(lines[i]);
		if (!mm) continue;
		const key = mm[1];
		const val = mm[2].trim();
		if (val !== "") {
			if (val.startsWith("[") && val.endsWith("]")) {
				fm[key] = val
					.slice(1, -1)
					.split(",")
					.map((s) => unquoteYaml(s.trim()))
					.filter(Boolean);
			} else {
				yamlScalarInto(fm, key, val);
			}
			continue;
		}
		const items = [];
		let j = i + 1;
		while (j < lines.length && /^\s*-\s+/.test(lines[j])) {
			const rest = lines[j].replace(/^\s*-\s+/, "").trim();
			const km = /^([A-Za-z0-9_]+):\s*(.*)$/.exec(rest);
			if (km) {
				const obj = {};
				yamlScalarInto(obj, km[1], km[2]);
				j += 1;
				while (j < lines.length) {
					const km2 = /^\s{2,}([A-Za-z0-9_]+):\s*(.*)$/.exec(lines[j]);
					if (km2 && !/^\s*-\s+/.test(lines[j])) {
						yamlScalarInto(obj, km2[1], km2[2]);
						j += 1;
					} else break;
				}
				items.push(obj);
				continue;
			}
			items.push(unquoteYaml(rest));
			j += 1;
		}
		fm[key] = items;
		i = j - 1;
	}
	return { fm, body: (m[2] || "").replace(/^\n+/, "").replace(/\n+$/, "") };
}

function serializeProject(f) {
	const tags = Array.isArray(f.tags)
		? f.tags
		: String(f.tags || "")
				.split(/[,，]/)
				.map((s) => s.trim())
				.filter(Boolean);
	const date = /^\d{4}-\d{2}-\d{2}/.test(String(f.published || "")) ? String(f.published).slice(0, 10) : nowParts(TZ).date;
	const links = Array.isArray(f.links) ? f.links.filter((l) => l && (l.label || l.value)) : [];
	const lines = ["---", `title: ${q(f.title)}`, `published: ${date}`];
	if (f.order !== undefined && f.order !== "" && Number.isFinite(Number(f.order))) lines.push(`order: ${Number(f.order)}`);
	lines.push(
		`description: ${q(f.description || "")}`,
		`image: ${q(f.image || "")}`,
		`status: ${q(f.status || "")}`,
		`tags: [${tags.map(q).join(", ")}]`,
	);
	if (links.length) {
		lines.push("link:");
		for (const l of links) {
			lines.push(`  - label: ${q(l.label || "")}`);
			lines.push(`    icon: ${q(l.icon || "")}`);
			lines.push(`    value: ${q(l.value || "")}`);
		}
	}
	lines.push(`lang: ${q(f.lang || "")}`, "---", "", String(f.content || ""), "");
	return lines.join("\n");
}

/* ───────────── 音乐歌单 ───────────── */

async function fetchText(url, timeout = 20000) {
	const r = await fetch(url, { signal: AbortSignal.timeout(timeout), headers: { "User-Agent": "FireflyAdminConsole/1.0" } });
	if (!r.ok) throw new Error("HTTP " + r.status);
	return await r.text();
}

function metingUrl(template, m) {
	return template
		.replace(/:server/g, m.server || "netease")
		.replace(/:type/g, m.type || "playlist")
		.replace(/:id/g, encodeURIComponent(String(m.id || "")))
		.replace(/:r/g, String(Date.now()));
}

/** 从网易云歌单链接 / 纯数字 ID 中解析歌单 ID */
function parseNeteaseId(input) {
	const s = String(input || "").trim();
	if (!s) return "";
	if (/^\d+$/.test(s)) return s;
	const m = /[?&]id=(\d+)/.exec(s) || /\/playlist\/(\d+)/.exec(s) || /(\d{5,})/.exec(s);
	return m ? m[1] : "";
}

/** 把 Meting 的 type=url 接口链接换成网易云外链（浏览器可直接播放，支持拖动） */
function resolveAudioUrl(u) {
	const s = String(u || "").trim();
	if (!s) return s;
	if (/[?&]type=url\b/.test(s)) {
		const id = /[?&]id=(\d+)/.exec(s)?.[1];
		if (id) return `https://music.163.com/song/media/outer/url?id=${id}.mp3`;
	}
	return s;
}

async function loadMusicPlaylist() {
	const cfg = readModuleValue(MUSIC_CONFIG, "musicPlayerConfig");
	const m = cfg.meting || {};
	const id = parseNeteaseId(m.id);
	if (!id) throw new Error("请先在「音乐 → 配置」中填写网易云歌单链接");
	const mm = { ...m, server: "netease", type: "playlist", id };
	const templates = [m.api, ...(Array.isArray(m.fallbackApis) ? m.fallbackApis : [])].filter(Boolean);
	if (!templates.length) templates.push("https://api.i-meto.com/meting/api?server=:server&type=:type&id=:id&r=:r");
	let lastErr = null;
	for (const t of templates) {
		const apiUrl = metingUrl(t, mm);
		try {
			const text = await fetchText(apiUrl);
			let arr = null;
			try {
				const j = JSON.parse(text);
				arr = Array.isArray(j) ? j : Array.isArray(j.data) ? j.data : null;
			} catch {
				arr = null;
			}
			if (!arr) throw new Error("接口返回不是歌曲列表");
			const items = arr
				.map((x) => ({
					name: x.name || x.title || "未知歌曲",
					artist: Array.isArray(x.artist) ? x.artist.join(" / ") : x.artist || x.author || x.singer || "",
					url: resolveAudioUrl(x.url),
					cover: x.pic || x.cover || "",
					lrc: x.lrc || x.lyric || "",
				}))
				.filter((x) => x.url);
			if (!items.length) throw new Error("歌单为空");
			return { mode: "meting", source: apiUrl, playlistId: id, items };
		} catch (e) {
			lastErr = e;
		}
	}
	throw new Error("获取网易云歌单失败：" + (lastErr?.message || "未知错误"));
}

/* ───────────── 相册 ───────────── */

function albumDirOf(id) {
	const safe = String(id || "");
	if (!/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(safe)) return null;
	const dir = path.join(GALLERY_DIR, safe);
	return dir.startsWith(GALLERY_DIR) ? dir : null;
}

function readAlbums() {
	const v = readModuleValue(GALLERY_CONFIG, "galleryConfig");
	return Array.isArray(v.albums) ? v.albums : [];
}

function extOf(name) {
	return (String(name).match(/\.([a-z0-9]+)$/i)?.[1] || "").toLowerCase();
}

function albumWithCount(a) {
	const dir = albumDirOf(a.id);
	let photoCount = 0;
	if (dir && fs.existsSync(dir)) {
		photoCount = fs.readdirSync(dir).filter((f) => IMAGE_EXT.has(extOf(f))).length;
	}
	return { ...a, photoCount };
}

function saveAlbum(rec, originalId) {
	const albums = readAlbums();
	const idx = albums.findIndex((x) => x.id === (originalId || rec.id));
	const ops =
		idx >= 0
			? [{ op: "set", path: ["albums", idx], value: rec }]
			: [{ op: "append", path: ["albums"], value: rec }];
	const next = applyOps(GALLERY_CONFIG, "galleryConfig", ops, readRaw(GALLERY_CONFIG));
	writeFileAtomic(GALLERY_CONFIG, next);
}

function removeAlbum(id) {
	const albums = readAlbums();
	const idx = albums.findIndex((x) => x.id === id);
	if (idx < 0) return;
	const next = applyOps(GALLERY_CONFIG, "galleryConfig", [{ op: "remove", path: ["albums", idx] }], readRaw(GALLERY_CONFIG));
	writeFileAtomic(GALLERY_CONFIG, next);
}

/* ───────────── 标签 / 系列（基于文章 frontmatter）───────────── */

function listPostsOnDisk() {
	if (!fs.existsSync(POSTS_DIR)) return [];
	return fs.readdirSync(POSTS_DIR).filter((f) => f.endsWith(".md")).sort();
}

function collectTaxonomy(kind) {
	const map = new Map();
	for (const f of listPostsOnDisk()) {
		const raw = fs.readFileSync(path.join(POSTS_DIR, f), "utf8");
		const { fm } = parseProjectFm(raw);
		const names =
			kind === "tag"
				? Array.isArray(fm.tags)
					? fm.tags
					: []
				: String(fm.series || "").trim()
					? [String(fm.series).trim()]
					: [];
		for (const n of names) {
			const key = String(n).trim();
			if (!key) continue;
			if (!map.has(key)) map.set(key, []);
			map.get(key).push({ file: `src/content/posts/${f}`, name: f, title: fm.title || f.replace(/\.md$/, "") });
		}
	}
	return [...map.entries()]
		.map(([name, files]) => ({ name, count: files.length, files }))
		.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/** 改写文章 frontmatter 中的标签或系列；返回是否变化 */
function rewritePostTaxonomy(raw, kind, fn) {
	const m = /^(---\r?\n)([\s\S]*?)(\r?\n---\r?\n?)([\s\S]*)$/.exec(raw);
	if (!m) return { out: raw, changed: false };
	const lines = m[2].split(/\r?\n/);
	if (kind === "tag") {
		const idx = lines.findIndex((l) => /^tags:\s*/.test(l));
		let current = [];
		let end = idx;
		if (idx >= 0) {
			const val = lines[idx].replace(/^tags:\s*/, "").trim();
			if (val.startsWith("[") && val.endsWith("]")) {
				current = val
					.slice(1, -1)
					.split(",")
					.map((s) => unquoteYaml(s.trim()))
					.filter(Boolean);
			} else if (val) {
				current = [unquoteYaml(val)];
			} else {
				let j = idx + 1;
				while (j < lines.length && /^\s*-\s+/.test(lines[j])) {
					current.push(unquoteYaml(lines[j].replace(/^\s*-\s+/, "").trim()));
					j += 1;
				}
				end = j - 1;
			}
		}
		const next = fn(current.slice());
		const same = next.length === current.length && next.every((v, i) => v === current[i]);
		if (same) return { out: raw, changed: false };
		const line = `tags: [${next.map(q).join(", ")}]`;
		if (idx >= 0) lines.splice(idx, end - idx + 1, line);
		else lines.push(line);
	} else {
		const idx = lines.findIndex((l) => /^series:\s*/.test(l));
		const current = idx >= 0 ? unquoteYaml(lines[idx].replace(/^series:\s*/, "").trim()) : "";
		const next = fn(current);
		if (next === current) return { out: raw, changed: false };
		if (!next) {
			if (idx >= 0) lines.splice(idx, 1);
		} else if (idx >= 0) {
			lines[idx] = `series: ${q(next)}`;
		} else {
			lines.push(`series: ${q(next)}`);
		}
	}
	const out = m[1] + lines.join("\n") + m[3] + m[4];
	return { out, changed: out !== raw };
}

/* ───────────── 关于我 ───────────── */

function readAbout() {
	if (!fs.existsSync(ABOUT_FILE)) return { content: "" };
	const raw = fs.readFileSync(ABOUT_FILE, "utf8");
	const m = /^---\r?\n[\s\S]*?\r?\n---\r?\n?/.exec(raw);
	const head = m ? m[0] : "";
	return { content: raw.slice(head.length).replace(/^\n+/, "") };
}

function writeAbout(content) {
	const prev = fs.existsSync(ABOUT_FILE) ? fs.readFileSync(ABOUT_FILE, "utf8") : "";
	const m = /^---\r?\n[\s\S]*?\r?\n---\r?\n?/.exec(prev);
	const head = m ? m[0] : "";
	writeFileAtomic(ABOUT_FILE, head + String(content || "").replace(/\n+$/, "") + "\n");
}

/* ───────────── 插件 ───────────── */

/** 供本地自动化测试引用（不影响插件运行） */
export const __internal = {
	parseProjectFm,
	serializeProject,
	collectTaxonomy,
	rewritePostTaxonomy,
	loadMusicPlaylist,
	parseNeteaseId,
	readAbout,
	albumWithCount,
};

export function adminConsole() {
	return {
		name: "firefly-admin-console",
		apply: "serve",
		enforce: "pre",
		configureServer(server) {
			server.httpServer?.once("listening", () => {
				const addr = server.httpServer.address();
				const port = addr && typeof addr === "object" ? addr.port : 4321;
				console.log(`\n  \x1b[35m✦ 配置控制台\x1b[0m  \x1b[36mhttp://localhost:${port}/__admin\x1b[0m\n`);
			});

			const loginHtml = () => fs.readFileSync(path.join(__dirname, "login.html"), "utf8");

			server.middlewares.use(async (req, res, next) => {
				let url;
				try {
					url = new URL(req.url, "http://localhost");
				} catch {
					return next();
				}
				const p = url.pathname;
				if (p !== "/__admin" && !p.startsWith("/__admin/")) return next();

				const ip = req.socket?.remoteAddress || "local";
				const token = parseCookies(req)[SESSION_COOKIE];

				try {
					// ── 登录（无需鉴权）──
					if (p === "/__admin/api/login" && req.method === "POST") {
						if (isLockedOut(ip)) {
							return sendJson(res, 429, { ok: false, error: "尝试过于频繁，请稍后再试" });
						}
						const body = await readJson(req);
						if (!verifyCredentials(body.username, body.password)) {
							recordFailure(ip);
							return sendJson(res, 401, { ok: false, error: "账号或密码错误" });
						}
						recordSuccess(ip);
						const newToken = createSession();
						res.setHeader(
							"Set-Cookie",
							`${SESSION_COOKIE}=${newToken}; HttpOnly; SameSite=Lax; Path=/__admin; Max-Age=${SESSION_MAX_AGE}`,
						);
						return sendJson(res, 200, { ok: true });
					}

					// ── 退出 ──
					if (p === "/__admin/api/logout" && req.method === "POST") {
						destroySession(token);
						res.setHeader(
							"Set-Cookie",
							`${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/__admin; Max-Age=0`,
						);
						return sendJson(res, 200, { ok: true });
					}

					// ── 鉴权门禁 ──
					if (!isValidSession(token)) {
						if (p === "/__admin" || p === "/__admin/") {
							return sendText(res, 200, "text/html; charset=utf-8", loginHtml());
						}
						return sendJson(res, 401, { ok: false, error: "未登录或登录已过期" });
					}

					// ── 页面 ──
					if (p === "/__admin" || p === "/__admin/") {
						const html = fs.readFileSync(path.join(__dirname, "ui.html"), "utf8");
						return sendText(res, 200, "text/html; charset=utf-8", html);
					}

					// ── 模块清单 ──
					if (p === "/__admin/api/modules") {
						const modules = listModules().map((m) => {
							const abs = path.resolve(CONFIG_DIR, m.file);
							let status = "ok";
							try {
								const { ok } = readModuleTree(abs, m.exportName, m);
								status = ok ? "ok" : "generated";
							} catch {
								status = "error";
							}
							return { ...m, status };
						});
						return sendJson(res, 200, { ok: true, modules });
					}

					// ── 单个模块树 ──
					if (p === "/__admin/api/module") {
						const key = url.searchParams.get("key");
						const mod = getModule(key);
						if (!mod) return sendJson(res, 404, { ok: false, error: "未知模块" });
						const abs = resolveModuleFile(mod);
						const result = readModuleTree(abs, mod.exportName, mod);
						return sendJson(res, 200, { ...result, module: mod });
					}

					// ── 原始源码 ──
					if (p === "/__admin/api/raw") {
						const key = url.searchParams.get("key");
						const mod = getModule(key);
						if (!mod) return sendJson(res, 404, { ok: false, error: "未知模块" });
						const abs = resolveModuleFile(mod);
						return sendJson(res, 200, { ok: true, source: readRaw(abs), file: "src/config/" + mod.file });
					}

					// ── 保存配置 ──
					if (p === "/__admin/api/save" && req.method === "POST") {
						const payload = await readJson(req);
						const mod = getModule(payload.key);
						if (!mod) return sendJson(res, 404, { ok: false, error: "未知模块" });
						if (!Array.isArray(payload.ops) || payload.ops.length === 0) {
							return sendJson(res, 200, { ok: true, changed: 0 });
						}
						const abs = resolveModuleFile(mod);
						const original = readRaw(abs);
						const next = applyOps(abs, mod.exportName, payload.ops, original);
						if (next === original) return sendJson(res, 200, { ok: true, changed: 0 });
						writeFileAtomic(abs, next);
						const tree = readModuleTree(abs, mod.exportName, mod);
						return sendJson(res, 200, { ok: true, changed: payload.ops.length, tree });
					}

					// ── 新建文章 ──
					if (p === "/__admin/api/posts/new" && req.method === "POST") {
						const b = await readJson(req);
						const title = String(b.title || "").trim();
						if (!title) return sendJson(res, 400, { ok: false, error: "标题不能为空" });

						let base = String(b.slug || "").trim();
						if (!base) base = await slugify(title);
						if (!base) base = `post-${Date.now()}`;
						base = base.replace(/\//g, "-").slice(0, 80);

						fs.mkdirSync(POSTS_DIR, { recursive: true });
						const fileName = uniqueName(POSTS_DIR, base, ".md");
						const abs = path.join(POSTS_DIR, fileName);
						if (!abs.startsWith(POSTS_DIR)) return sendJson(res, 400, { ok: false, error: "非法文件名" });

						const tags = String(b.tags || "")
							.split(/[,，]/)
							.map((t) => t.trim())
							.filter(Boolean);
						const date = /^\d{4}-\d{2}-\d{2}$/.test(String(b.date || "")) ? b.date : nowParts(TZ).date;
						const draft = !!b.draft;

						const fm = [
							"---",
							`title: ${q(title)}`,
							`published: ${date}`,
							`description: ${q(b.description || "")}`,
							`image: ${q(b.image || "")}`,
							`tags: [${tags.map(q).join(", ")}]`,
							`category: ${q(b.category || "")}`,
							`draft: ${draft ? "true" : "false"}`,
							`lang: ""`,
							"---",
							"",
							String(b.content || ""),
							"",
						].join("\n");
						fs.writeFileSync(abs, fm, "utf8");

						const slug = fileName.replace(/\.md$/, "");
						return sendJson(res, 200, {
							ok: true,
							file: `src/content/posts/${fileName}`,
							slug,
							preview: `/posts/${slug}/`,
						});
					}

					// ── 新建动态 ──
					if (p === "/__admin/api/dynamic/new" && req.method === "POST") {
						const b = await readJson(req);
						const content = String(b.content || "").trim();
						if (!content) return sendJson(res, 400, { ok: false, error: "动态内容不能为空" });

						const t = nowParts(TZ);
						fs.mkdirSync(DYNAMIC_DIR, { recursive: true });
						const base = `${t.date}-${t.stamp}`;
						const fileName = uniqueName(DYNAMIC_DIR, base, ".md");
						const abs = path.join(DYNAMIC_DIR, fileName);
						if (!abs.startsWith(DYNAMIC_DIR)) return sendJson(res, 400, { ok: false, error: "非法文件名" });

						const head = ["---", `published: ${t.date} ${t.time}`];
						if (String(b.location || "").trim()) head.push(`location: ${q(b.location)}`);
						if (b.pinned) head.push("pinned: true");
						head.push("---", "", content, "");
						fs.writeFileSync(abs, head.join("\n"), "utf8");

						return sendJson(res, 200, { ok: true, file: `src/content/dynamic/${fileName}`, preview: "/dynamic/" });
					}

					// ── 内容列表 ──
					if (p === "/__admin/api/content/list") {
						const u = new URL(req.url, "http://localhost");
						const type = u.searchParams.get("type") || "post";
						const archived = u.searchParams.get("archived") === "1";
						if (type !== "all" && !CONTENT_TYPES[type]) return sendJson(res, 400, { ok: false, error: "未知类型" });
						return sendJson(res, 200, { ok: true, type, archived, items: listContent(type, archived) });
					}

					// ── 内容详情（用于编辑）──
					if (p === "/__admin/api/content/item") {
						const u = new URL(req.url, "http://localhost");
						const type = u.searchParams.get("type") || "post";
						const target = contentAbs(type, u.searchParams.get("file"));
						if (!target || !fs.existsSync(target.abs)) return sendJson(res, 404, { ok: false, error: "文件不存在" });
						const raw = fs.readFileSync(target.abs, "utf8");
						const { fm, body } = type === "project" ? parseProjectFm(raw) : parseFrontmatter(raw);
						return sendJson(res, 200, {
							ok: true,
							type,
							file: `${target.cfg.prefix}/${target.base}`,
							meta: fm,
							content: body,
						});
					}

					// ── 更新内容 ──
					if (p === "/__admin/api/content/update" && req.method === "POST") {
						const b = await readJson(req);
						const type = String(b.type || "post");
						const target = contentAbs(type, b.file);
						if (!target || !fs.existsSync(target.abs)) return sendJson(res, 404, { ok: false, error: "文件不存在" });
						let out;
						if (type === "post") {
							if (!String(b.title || "").trim()) return sendJson(res, 400, { ok: false, error: "标题不能为空" });
							const { fm } = parseFrontmatter(fs.readFileSync(target.abs, "utf8"));
							out = serializePost({ ...fm, ...b, published: b.published || fm.published });
						} else if (type === "dynamic") {
							if (!String(b.content || "").trim()) return sendJson(res, 400, { ok: false, error: "动态内容不能为空" });
							out = serializeDynamic(b);
						} else if (type === "project") {
							if (!String(b.title || "").trim()) return sendJson(res, 400, { ok: false, error: "标题不能为空" });
							const { fm } = parseProjectFm(fs.readFileSync(target.abs, "utf8"));
							out = serializeProject({
								...fm,
								...b,
								published: b.published || fm.published,
								links: b.links !== undefined ? b.links : fm.link,
							});
						} else {
							return sendJson(res, 400, { ok: false, error: "未知类型" });
						}
						writeFileAtomic(target.abs, out);
						return sendJson(res, 200, { ok: true, file: `${target.cfg.prefix}/${target.base}` });
					}

					// ── 删除内容（支持归档目录）──
					if (p === "/__admin/api/content/delete" && req.method === "POST") {
						const b = await readJson(req);
						const target = contentAbs(String(b.type || "post"), b.file, !!b.archived);
						if (!target || !fs.existsSync(target.abs)) return sendJson(res, 404, { ok: false, error: "文件不存在" });
						fs.unlinkSync(target.abs);
						return sendJson(res, 200, { ok: true, file: `${target.cfg.prefix}/${target.base}` });
					}

					// ── 归档：移入归档文件夹 ──
					if (p === "/__admin/api/content/archive" && req.method === "POST") {
						const b = await readJson(req);
						const type = String(b.type || "post");
						const src = contentAbs(type, b.file, false);
						if (!src || !fs.existsSync(src.abs)) return sendJson(res, 404, { ok: false, error: "文件不存在" });
						const dst = ARCHIVE_TYPES[type];
						if (!dst) return sendJson(res, 400, { ok: false, error: "未知类型" });
						fs.mkdirSync(dst.dir, { recursive: true });
						const name = uniqueName(dst.dir, src.base.replace(/\.md$/, ""), ".md");
						fs.renameSync(src.abs, path.join(dst.dir, name));
						return sendJson(res, 200, { ok: true, file: `${dst.prefix}/${name}` });
					}

					// ── 恢复：从归档文件夹移回 ──
					if (p === "/__admin/api/content/restore" && req.method === "POST") {
						const b = await readJson(req);
						const type = String(b.type || "post");
						const src = contentAbs(type, b.file, true);
						if (!src || !fs.existsSync(src.abs)) return sendJson(res, 404, { ok: false, error: "文件不存在" });
						const dst = CONTENT_TYPES[type];
						if (!dst) return sendJson(res, 400, { ok: false, error: "未知类型" });
						fs.mkdirSync(dst.dir, { recursive: true });
						const name = uniqueName(dst.dir, src.base.replace(/\.md$/, ""), ".md");
						fs.renameSync(src.abs, path.join(dst.dir, name));
						return sendJson(res, 200, { ok: true, file: `${dst.prefix}/${name}` });
					}

					// ── Git 状态 ──
					if (p === "/__admin/api/git/status") {
						const branch = await gitRun(["rev-parse", "--abbrev-ref", "HEAD"], 15000);
						const remote = await gitRun(["remote", "get-url", "origin"], 15000);
						const st = await gitRun(["status", "--porcelain"], 15000);
						const ahead = await gitRun(["rev-list", "--count", "@{u}..HEAD"], 15000);
						const files = st.stdout.split("\n").filter(Boolean);
						return sendJson(res, 200, {
							ok: true,
							branch: branch.ok ? branch.stdout.trim() : "",
							remote: remote.ok ? remote.stdout.trim() : "",
							files,
							clean: files.length === 0,
							ahead: ahead.ok ? Number(ahead.stdout.trim()) || 0 : null,
						});
					}

					// ── Git 提交并推送 ──
					if (p === "/__admin/api/git/commit-push" && req.method === "POST") {
						const b = await readJson(req).catch(() => ({}));
						const message = String(b.message || "修改").trim() || "修改";
						const dryRun = !!b.dryRun;
						const steps = [];

						const st = await gitRun(["status", "--porcelain"], 15000);
						const files = st.stdout.split("\n").filter(Boolean);
						steps.push({ step: "status", ok: true, output: files.length ? files.join("\n") : "工作区干净" });

						if (dryRun) {
							steps.push({ step: "plan", ok: true, output: `将执行：git add -A → git commit -m "${message}" → git push` });
							return sendJson(res, 200, { ok: true, dryRun: true, steps });
						}

						if (files.length) {
							const add = await gitRun(["add", "-A"], 30000);
							steps.push({ step: "add", ...brief(add) });
							if (!add.ok) return sendJson(res, 500, { ok: false, steps, error: "git add 失败" });

							const commit = await gitRun(["commit", "-m", message], 60000);
							steps.push({ step: "commit", ...brief(commit) });
							if (!commit.ok) return sendJson(res, 500, { ok: false, steps, error: "git commit 失败" });
						} else {
							steps.push({ step: "commit", ok: true, output: "无需要提交的改动，跳过提交" });
						}

						let push = await gitRun(["push"], 120000);
						const needUpstream = !push.ok && /no upstream|set-upstream|has no upstream/i.test(push.stderr);
						if (needUpstream) {
							const br = await gitRun(["rev-parse", "--abbrev-ref", "HEAD"], 15000);
							const branch = br.ok ? br.stdout.trim() : "main";
							push = await gitRun(["push", "-u", "origin", branch], 120000);
							steps.push({ step: `push -u origin ${branch}`, ...brief(push) });
						} else {
							steps.push({ step: "push", ...brief(push) });
						}

						const upToDate = /Everything up-to-date/i.test(push.stdout + push.stderr);
						const ok = push.ok || upToDate;
						return sendJson(res, ok ? 200 : 500, {
							ok,
							steps,
							error: ok ? undefined : push.stderr.trim() || push.output || "git push 失败",
						});
					}

					// ── 评论管理（giscus = GitHub Discussions）──
					// 评论实际存储在 GitHub Discussions 中，通过 GraphQL 管理：
					//   置顶/取消置顶评论(Pin/UnpinComment)、删除评论(DeleteDiscussionComment)、
					//   锁定/解锁讨论(Lock/UnlockLockable，用作隐藏)、删除讨论(DeleteDiscussion)。
					// GitHub Token 由用户在面板输入，仅通过本机 dev 服务转发到 api.github.com。

					if (p === "/__admin/api/comments/config" && req.method === "GET") {
						try {
							const cfgFile = path.join(PROJECT_ROOT, "src/config/commentConfig.ts");
							const src = fs.readFileSync(cfgFile, "utf8");
							const pick = (re) => (src.match(re)?.[1] || "").trim().replace(/^["']|["']$/g, "");
							return sendJson(res, 200, {
								ok: true,
								type: pick(/type:\s*["'](\w+)["']/),
								repo: pick(/repo:\s*["']([^"']+)["']/),
								repoId: pick(/repoId:\s*["']([^"']+)["']/),
								category: pick(/category:\s*["']([^"']+)["']/),
								categoryId: pick(/categoryId:\s*["']([^"']+)["']/),
								mapping: pick(/mapping:\s*["']([^"']+)["']/),
							});
						} catch (e) {
							return sendJson(res, 200, { ok: false, error: String(e && e.message ? e.message : e) });
						}
					}

					if (p === "/__admin/api/comments/list" && req.method === "POST") {
						const b = await readJson(req).catch(() => ({}));
						const token = String(b.token || "").trim();
						const repo = String(b.repo || "").trim();
						const categoryId = String(b.categoryId || "").trim();
						if (!token || !repo || !categoryId) {
							return sendJson(res, 400, { ok: false, error: "缺少 token / repo / categoryId" });
						}
						const [owner, name] = repo.split("/");
						if (!owner || !name) return sendJson(res, 400, { ok: false, error: "repo 格式错误" });
						const query = `query($owner:String!,$name:String!,$catId:ID!){repository(owner:$owner,name:$name){discussions(first:30,categoryId:$catId,orderBy:{field:UPDATED_AT,direction:DESC}){nodes{id title url createdAt locked comments(first:50){totalCount nodes{id author{login} body createdAt isAnswer}}}}pinnedDiscussions(first:100){nodes{id}}}}`;
						const r = await ghGraphql(token, query, { owner, name, catId: categoryId });
						if (!r.ok) return sendJson(res, 502, { ok: false, error: r.error });
						const discussions = r.data?.repository?.discussions?.nodes || [];
						const pinnedIds = new Set((r.data?.repository?.pinnedDiscussions?.nodes || []).map((n) => n.id));
						for (const d of discussions) d.pinned = pinnedIds.has(d.id);
						return sendJson(res, 200, { ok: true, discussions });
					}

					if (p === "/__admin/api/comments/action" && req.method === "POST") {
						const b = await readJson(req).catch(() => ({}));
						const token = String(b.token || "").trim();
						const action = String(b.action || "").trim();
						const id = String(b.id || "").trim();
						if (!token || !action) {
							return sendJson(res, 400, { ok: false, error: "缺少参数" });
						}
						let mutation = "";
						let vars = {};
						switch (action) {
							case "createDiscussion": {
								const repoId = String(b.repoId || "").trim();
								const catId = String(b.categoryId || "").trim();
								if (!repoId || !catId) return sendJson(res, 400, { ok: false, error: "缺少 repoId / categoryId" });
								mutation = `mutation($repoId:ID!,$catId:ID!,$title:String!,$body:String!){createDiscussion(input:{repositoryId:$repoId,categoryId:$catId,title:$title,body:$body}){discussion{id url title}}}`;
								vars = { repoId, catId, title: "（控制台测试讨论，可删除）", body: "This is a test discussion created by the admin console for verifying write permissions. Safe to delete." };
								break;
							}
							case "pinDiscussion":
								mutation = `mutation($id:ID!){pinDiscussion(input:{discussionId:$id}){discussion{id pinned}}}`;
								vars = { id };
								break;
							case "unpinDiscussion":
								mutation = `mutation($id:ID!){unpinDiscussion(input:{discussionId:$id}){discussion{id pinned}}}`;
								vars = { id };
								break;
							case "markAnswer":
								mutation = `mutation($id:ID!){markDiscussionCommentAsAnswer(input:{id:$id}){discussion{id}}}`;
								vars = { id };
								break;
							case "unmarkAnswer":
								mutation = `mutation($id:ID!){unmarkDiscussionCommentAsAnswer(input:{id:$id}){discussion{id}}}`;
								vars = { id };
								break;
							case "deleteComment":
								mutation = `mutation($id:ID!){deleteDiscussionComment(input:{id:$id}){__typename}}`;
								vars = { id };
								break;
							case "deleteDiscussion":
								mutation = `mutation($id:ID!){deleteDiscussion(input:{id:$id}){__typename}}`;
								vars = { id };
								break;
							case "lock":
								mutation = `mutation($id:ID!){lockLockable(input:{lockableId:$id,reason:OFF_TOPIC}){lockedRecord{locked}}}`;
								vars = { id };
								break;
							case "unlock":
								mutation = `mutation($id:ID!){unlockLockable(input:{lockableId:$id}){unlockedRecord{locked}}}`;
								vars = { id };
								break;
							default:
								return sendJson(res, 400, { ok: false, error: `未知操作: ${action}` });
						}
						const r = await ghGraphql(token, mutation, vars);
						if (!r.ok) return sendJson(res, 502, { ok: false, error: r.error });
						return sendJson(res, 200, { ok: true });
					}

					// ── 上传文件（图片/音频/视频等）──
					if (p === "/__admin/api/upload" && req.method === "POST") {
						const b = await readJson(req);
						const name = String(b.name || "file");
						let data = String(b.data || "");
						const m = /^data:[^;]*;base64,([\s\S]*)$/.exec(data);
						if (m) data = m[1];
						const buf = Buffer.from(data, "base64");
						if (!buf.length) return sendJson(res, 400, { ok: false, error: "文件为空" });
						if (buf.length > 30 * 1024 * 1024) return sendJson(res, 400, { ok: false, error: "文件超过 30MB" });

						const ext = (name.match(/\.([a-z0-9]+)$/i)?.[1] || "").toLowerCase();
						if (!ALLOWED_UPLOAD_EXT.has(ext)) {
							return sendJson(res, 400, { ok: false, error: `不支持的文件类型：.${ext}` });
						}
						const album = String(b.album || "").trim();
						let dir;
						let urlPrefix;
						let root;
						if (album) {
							if (!/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(album)) {
								return sendJson(res, 400, { ok: false, error: "非法相册 id" });
							}
							if (!IMAGE_EXT.has(ext)) return sendJson(res, 400, { ok: false, error: "相册目录只接受图片" });
							root = GALLERY_DIR;
							dir = path.join(GALLERY_DIR, album);
							urlPrefix = `/gallery/${album}`;
						} else {
							const now = new Date();
							const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
							root = UPLOAD_DIR;
							dir = path.join(UPLOAD_DIR, ym);
							urlPrefix = `/uploads/${ym}`;
						}
						fs.mkdirSync(dir, { recursive: true });

						const baseRaw = name.replace(/\.[^.]+$/, "");
						const base = baseRaw.replace(/[^\w\u4e00-\u9fa5-]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "") || "file";
						const fileName = uniqueName(dir, base, `.${ext}`);
						const abs = path.join(dir, fileName);
						if (!abs.startsWith(root)) return sendJson(res, 400, { ok: false, error: "非法文件名" });
						fs.writeFileSync(abs, buf);

						return sendJson(res, 200, {
							ok: true,
							url: `${urlPrefix}/${fileName}`,
							size: buf.length,
							ext,
						});
					}

					// ── 音乐：实时歌单 ──
					if (p === "/__admin/api/music/playlist") {
						try {
							const data = await loadMusicPlaylist();
							return sendJson(res, 200, { ok: true, ...data });
						} catch (e) {
							return sendJson(res, 200, { ok: false, error: String(e?.message || e) });
						}
					}

					// ── 音乐：音频代理（网易云直链需要 Referer，且支持 Range 拖动）──
					if (p === "/__admin/api/music/audio") {
						const src = url.searchParams.get("src") || "";
						if (!/^https?:\/\//i.test(src)) return sendJson(res, 400, { ok: false, error: "非法音频地址" });
						const headers = {
							"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36",
							Referer: "https://music.163.com/",
						};
						if (req.headers.range) headers.Range = req.headers.range;
						let up;
						try {
							up = await fetch(src, { headers, redirect: "follow" });
						} catch (e) {
							return sendJson(res, 502, { ok: false, error: "音频拉取失败：" + String(e?.message || e) });
						}
						if (!up.ok) {
							return sendJson(res, 502, { ok: false, error: "音频源返回 " + up.status + "（可能受版权/地区限制）" });
						}
						res.statusCode = up.status === 206 ? 206 : 200;
						res.setHeader("Content-Type", up.headers.get("content-type") || "audio/mpeg");
						res.setHeader("Accept-Ranges", "bytes");
						const cr = up.headers.get("content-range");
						if (cr) res.setHeader("Content-Range", cr);
						const cl = up.headers.get("content-length");
						if (cl) res.setHeader("Content-Length", cl);
						res.setHeader("Cache-Control", "no-store");
						if (req.method === "HEAD") {
							res.end();
							return;
						}
						Readable.fromWeb(up.body).pipe(res);
						return;
					}

					// ── 音乐：歌词（远端 URL / public 绝对路径 / 内联 LRC）──
					if (p === "/__admin/api/music/lyric") {
						const src = url.searchParams.get("src") || "";
						if (!src.trim()) return sendJson(res, 400, { ok: false, error: "缺少歌词地址" });
						if (src.trim().startsWith("[")) return sendJson(res, 200, { ok: true, text: src });
						let text;
						if (/^https?:\/\//i.test(src)) {
							text = await fetchText(src);
						} else {
							const abs = path.join(PUBLIC_DIR, src.replace(/^\/+/, ""));
							if (!abs.startsWith(PUBLIC_DIR) || !fs.existsSync(abs)) {
								return sendJson(res, 404, { ok: false, error: "歌词文件不存在" });
							}
							text = fs.readFileSync(abs, "utf8");
						}
						return sendJson(res, 200, { ok: true, text });
					}

					// ── 相册列表 ──
					if (p === "/__admin/api/gallery/list") {
						return sendJson(res, 200, { ok: true, albums: readAlbums().map(albumWithCount) });
					}

					// ── 相册照片列表 ──
					if (p === "/__admin/api/gallery/photos") {
						const id = url.searchParams.get("id") || "";
						const dir = albumDirOf(id);
						const photos = [];
						if (dir && fs.existsSync(dir)) {
							for (const f of fs.readdirSync(dir)) {
								if (IMAGE_EXT.has(extOf(f))) photos.push({ name: f, url: `/gallery/${id}/${f}` });
							}
						}
						return sendJson(res, 200, { ok: true, photos });
					}

					// ── 相册保存（新建 / 修改）──
					if (p === "/__admin/api/gallery/save" && req.method === "POST") {
						const b = await readJson(req);
						const a = b.album || {};
						const id = String(a.id || "").trim();
						if (!/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(id)) {
							return sendJson(res, 400, { ok: false, error: "相册 id 只能包含字母、数字、下划线和短横线" });
						}
						const originalId = String(b.originalId || "").trim();
						const tags = Array.isArray(a.tags)
							? a.tags
							: String(a.tags || "")
									.split(/[,，]/)
									.map((s) => s.trim())
									.filter(Boolean);
						const rec = {
							id,
							name: String(a.name || id).trim() || id,
							description: String(a.description || ""),
							location: String(a.location || ""),
							date: /^\d{4}-\d{2}-\d{2}$/.test(String(a.date || "")) ? a.date : nowParts(TZ).date,
							tags,
						};
						if (String(a.password || "").trim()) {
							rec.password = String(a.password).trim();
							if (String(a.passwordHint || "").trim()) rec.passwordHint = String(a.passwordHint).trim();
						}
						saveAlbum(rec, originalId);

						const dir = albumDirOf(id);
						const oldDir = originalId && originalId !== id ? albumDirOf(originalId) : null;
						if (oldDir && fs.existsSync(oldDir) && dir && !fs.existsSync(dir)) {
							try {
								fs.renameSync(oldDir, dir);
							} catch {}
						}
						if (dir) fs.mkdirSync(dir, { recursive: true });
						return sendJson(res, 200, { ok: true, albums: readAlbums().map(albumWithCount) });
					}

					// ── 相册删除 ──
					if (p === "/__admin/api/gallery/delete" && req.method === "POST") {
						const b = await readJson(req);
						const id = String(b.id || "").trim();
						removeAlbum(id);
						if (b.deleteDir) {
							const dir = albumDirOf(id);
							if (dir && fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
						}
						return sendJson(res, 200, { ok: true, albums: readAlbums().map(albumWithCount) });
					}

					// ── 删除相册内单张照片 ──
					if (p === "/__admin/api/gallery/photo/delete" && req.method === "POST") {
						const b = await readJson(req);
						const dir = albumDirOf(b.id);
						const name = path.basename(String(b.name || ""));
						if (!dir || !name || !IMAGE_EXT.has(extOf(name))) {
							return sendJson(res, 400, { ok: false, error: "参数不合法" });
						}
						const abs = path.join(dir, name);
						if (!abs.startsWith(dir) || !fs.existsSync(abs)) return sendJson(res, 404, { ok: false, error: "文件不存在" });
						fs.unlinkSync(abs);
						return sendJson(res, 200, { ok: true });
					}

					// ── 新建项目 ──
					if (p === "/__admin/api/projects/new" && req.method === "POST") {
						const b = await readJson(req);
						const title = String(b.title || "").trim();
						if (!title) return sendJson(res, 400, { ok: false, error: "标题不能为空" });
						let base = String(b.slug || "").trim();
						if (!base) base = await slugify(title);
						if (!base) base = `project-${Date.now()}`;
						base = base.replace(/\//g, "-").slice(0, 80);
						fs.mkdirSync(PROJECTS_DIR, { recursive: true });
						const fileName = uniqueName(PROJECTS_DIR, base, ".md");
						const abs = path.join(PROJECTS_DIR, fileName);
						if (!abs.startsWith(PROJECTS_DIR)) return sendJson(res, 400, { ok: false, error: "非法文件名" });
						fs.writeFileSync(abs, serializeProject({ ...b, title }), "utf8");
						const slug = fileName.replace(/\.md$/, "");
						return sendJson(res, 200, {
							ok: true,
							file: `src/content/projects/${fileName}`,
							slug,
							preview: `/projects/${slug}/`,
						});
					}

					// ── 标签 / 系列：聚合列表 ──
					if (p === "/__admin/api/taxonomy") {
						const kind = url.searchParams.get("kind") === "series" ? "series" : "tag";
						return sendJson(res, 200, { ok: true, kind, list: collectTaxonomy(kind) });
					}

					// ── 标签 / 系列：重命名 ──
					if (p === "/__admin/api/taxonomy/rename" && req.method === "POST") {
						const b = await readJson(req);
						const kind = b.kind === "series" ? "series" : "tag";
						const from = String(b.from || "").trim();
						const to = String(b.to || "").trim();
						if (!from || !to) return sendJson(res, 400, { ok: false, error: "名称不能为空" });
						let changed = 0;
						for (const f of listPostsOnDisk()) {
							const abs = path.join(POSTS_DIR, f);
							const raw = fs.readFileSync(abs, "utf8");
							const r = rewritePostTaxonomy(raw, kind, (cur) =>
								kind === "tag" ? [...new Set(cur.map((t) => (t === from ? to : t)))] : cur === from ? to : cur,
							);
							if (r.changed) {
								writeFileAtomic(abs, r.out);
								changed += 1;
							}
						}
						return sendJson(res, 200, { ok: true, changed });
					}

					// ── 标签 / 系列：删除 ──
					if (p === "/__admin/api/taxonomy/delete" && req.method === "POST") {
						const b = await readJson(req);
						const kind = b.kind === "series" ? "series" : "tag";
						const name = String(b.name || "").trim();
						if (!name) return sendJson(res, 400, { ok: false, error: "名称不能为空" });
						let changed = 0;
						for (const f of listPostsOnDisk()) {
							const abs = path.join(POSTS_DIR, f);
							const raw = fs.readFileSync(abs, "utf8");
							const r = rewritePostTaxonomy(raw, kind, (cur) =>
								kind === "tag" ? cur.filter((t) => t !== name) : cur === name ? "" : cur,
							);
							if (r.changed) {
								writeFileAtomic(abs, r.out);
								changed += 1;
							}
						}
						return sendJson(res, 200, { ok: true, changed });
					}

					// ── 标签 / 系列：新建（写入所选文章）──
					if (p === "/__admin/api/taxonomy/apply" && req.method === "POST") {
						const b = await readJson(req);
						const kind = b.kind === "series" ? "series" : "tag";
						const name = String(b.name || "").trim();
						const files = Array.isArray(b.files) ? b.files : [];
						if (!name) return sendJson(res, 400, { ok: false, error: "名称不能为空" });
						if (!files.length) return sendJson(res, 400, { ok: false, error: "请至少选择一篇文章" });
						let changed = 0;
						for (const f of files) {
							const base = path.basename(String(f));
							const abs = path.join(POSTS_DIR, base);
							if (!abs.startsWith(POSTS_DIR) || !fs.existsSync(abs)) continue;
							const raw = fs.readFileSync(abs, "utf8");
							const r = rewritePostTaxonomy(raw, kind, (cur) =>
								kind === "tag" ? (cur.includes(name) ? cur : [...cur, name]) : name,
							);
							if (r.changed) {
								writeFileAtomic(abs, r.out);
								changed += 1;
							}
						}
						return sendJson(res, 200, { ok: true, changed });
					}

					// ── 关于我：读取 / 保存 ──
					if (p === "/__admin/api/about") {
						if (req.method === "POST") {
							const b = await readJson(req);
							writeAbout(b.content || "");
							return sendJson(res, 200, { ok: true });
						}
						return sendJson(res, 200, { ok: true, ...readAbout() });
					}

					return sendJson(res, 404, { ok: false, error: "未找到接口" });
				} catch (err) {
					return sendJson(res, 500, { ok: false, error: String(err?.message || err) });
				}
			});
		},
	};
}
