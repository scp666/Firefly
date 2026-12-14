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
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { getModule, listModules } from "./registry.mjs";
import { applyOps, readModuleTree, readRaw } from "./core.mjs";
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

function gitRun(args, timeout = 120000) {
	return new Promise((resolve) => {
		execFile(
			"git",
			args,
			{
				cwd: PROJECT_ROOT,
				windowsHide: true,
				timeout,
				maxBuffer: 20 * 1024 * 1024,
				env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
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
			const { fm, body } = parseFrontmatter(fs.readFileSync(abs, "utf8"));
			const st = fs.statSync(abs);
			return {
				type,
				archived: !!archived,
				file: `${cfg.prefix}/${f}`,
				name: f,
				title: type === "post" ? fm.title || f.replace(/\.md$/, "") : String(body).replace(/\s+/g, " ").slice(0, 60),
				published: String(fm.published || ""),
				date: String(fm.published || "").slice(0, 10),
				category: fm.category || "",
				tags: Array.isArray(fm.tags) ? fm.tags : [],
				draft: !!fm.draft,
				location: fm.location || "",
				pinned: !!fm.pinned,
				mtime: st.mtimeMs,
				preview: type === "post" ? `/posts/${f.replace(/\.md$/, "")}/` : "/dynamic/",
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

/* ───────────── 插件 ───────────── */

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
						const { fm, body } = parseFrontmatter(fs.readFileSync(target.abs, "utf8"));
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
						const now = new Date();
						const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
						const dir = path.join(UPLOAD_DIR, ym);
						fs.mkdirSync(dir, { recursive: true });

						const baseRaw = name.replace(/\.[^.]+$/, "");
						const base = baseRaw.replace(/[^a-zA-Z0-9_-]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "") || "file";
						const fileName = uniqueName(dir, base, `.${ext}`);
						const abs = path.join(dir, fileName);
						if (!abs.startsWith(UPLOAD_DIR)) return sendJson(res, 400, { ok: false, error: "非法文件名" });
						fs.writeFileSync(abs, buf);

						return sendJson(res, 200, {
							ok: true,
							url: `/uploads/${ym}/${fileName}`,
							size: buf.length,
							ext,
						});
					}

					return sendJson(res, 404, { ok: false, error: "未找到接口" });
				} catch (err) {
					return sendJson(res, 500, { ok: false, error: String(err?.message || err) });
				}
			});
		},
	};
}
