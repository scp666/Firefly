// 控制台登录鉴权（仅开发期本地使用）
// 安全说明：这里不保存明文密码，只保存 scrypt 加盐哈希，校验时比对哈希。
// 如需更换密码，用如下命令生成新的 SALT/HASH 并替换下面两个常量：
//   node -e "const c=require('crypto');const s=c.randomBytes(16).toString('hex');const k=c.scryptSync('新密码',s,64).toString('hex');console.log(s,k)"
// 也可用环境变量临时覆盖：ADMIN_USER / ADMIN_PASS（不写入仓库）。
import crypto from "node:crypto";

const ADMIN_USER = process.env.ADMIN_USER || "51220lk";
const ADMIN_SALT = "21e14da71a14e7ed7ef388815705a89b";
const ADMIN_HASH =
	"1eadb13a925e27ca15660de31a11463c4592f5b0741f6a42482b8a8025b3645a2bab43f0a5caeacd47010e73f7182474e06720e9a64df16c7b5f26ac9d2f5c6f";

const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 小时
const sessions = new Map(); // token -> expireAt
const attempts = new Map(); // ip -> { count, until }

function safeEqual(a, b) {
	const ba = Buffer.from(String(a));
	const bb = Buffer.from(String(b));
	if (ba.length !== bb.length) return false;
	try {
		return crypto.timingSafeEqual(ba, bb);
	} catch {
		return false;
	}
}

function passwordMatches(pass) {
	if (typeof process.env.ADMIN_PASS === "string" && process.env.ADMIN_PASS.length > 0) {
		return safeEqual(pass, process.env.ADMIN_PASS);
	}
	const derived = crypto.scryptSync(String(pass), ADMIN_SALT, 64).toString("hex");
	return safeEqual(derived, ADMIN_HASH);
}

export function verifyCredentials(user, pass) {
	return safeEqual(user, ADMIN_USER) && passwordMatches(pass);
}

export function createSession() {
	const token = crypto.randomBytes(24).toString("hex");
	sessions.set(token, Date.now() + SESSION_TTL_MS);
	return token;
}

export function isValidSession(token) {
	if (!token) return false;
	const exp = sessions.get(token);
	if (!exp) return false;
	if (Date.now() > exp) {
		sessions.delete(token);
		return false;
	}
	return true;
}

export function destroySession(token) {
	if (token) sessions.delete(token);
}

/** 简易失败限流：同一 IP 连续失败 10 次后锁定 5 分钟 */
export function isLockedOut(ip) {
	const rec = attempts.get(ip);
	return !!(rec && rec.until && Date.now() < rec.until);
}

export function recordFailure(ip) {
	const rec = attempts.get(ip) || { count: 0, until: 0 };
	rec.count += 1;
	if (rec.count >= 10) {
		rec.until = Date.now() + 5 * 60 * 1000;
		rec.count = 0;
	}
	attempts.set(ip, rec);
}

export function recordSuccess(ip) {
	attempts.delete(ip);
}

export function parseCookies(req) {
	const out = {};
	const raw = req.headers?.cookie;
	if (!raw) return out;
	for (const part of raw.split(";")) {
		const idx = part.indexOf("=");
		if (idx < 0) continue;
		out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
	}
	return out;
}

export const SESSION_COOKIE = "ff_admin";
export const SESSION_MAX_AGE = Math.floor(SESSION_TTL_MS / 1000);
