// 配置可视化控制台 —— TypeScript AST 引擎
// 职责：
//  1. 解析 src/config/*.ts，找到指定导出，构建「可编辑值树」
//  2. 依据前端提交的 ops（按路径设置值），仅精确改写目标字面量的文本区间
//     —— 保留文件里的注释、缩进、其它字段与 as const 等修饰，最大程度不破坏源码
//  3. 写回前对结果再做一次语法解析，若产生语法错误则拒绝写入

import fs from "node:fs";
import tsModule from "typescript";

const ts = tsModule.default ?? tsModule;

/** 去掉 as const / satisfies / 括号 / 断言，拿到真正的表达式节点 */
function unwrap(node) {
	let n = node;
	while (n) {
		if (ts.isAsExpression(n) || ts.isSatisfiesExpression(n) || ts.isParenthesizedExpression(n) || ts.isTypeAssertionExpression(n)) {
			n = n.expression;
		} else if (ts.isNonNullExpression?.(n)) {
			n = n.expression;
		} else {
			break;
		}
	}
	return n;
}

function isWrapped(node) {
	return (
		ts.isAsExpression(node) ||
		ts.isSatisfiesExpression(node) ||
		ts.isTypeAssertionExpression(node)
	);
}

/** 提取节点前的注释，用于给字段做中文提示 */
function leadingComment(node, sf) {
	const ranges = ts.getLeadingCommentRanges(sf.text, node.pos) || [];
	if (!ranges.length) return "";
	const r = ranges[ranges.length - 1];
	let text = sf.text.slice(r.pos, r.end);
	text = text
		.replace(/^\/\*\*?/, "")
		.replace(/\*\/$/, "")
		.replace(/^\/\/[ \t]?/gm, "");
	text = text
		.split("\n")
		.map((l) => l.replace(/^[ \t]*\*[ \t]?/, "").trimEnd())
		.join("\n")
		.trim();
	return text;
}

/** 属性名（Identifier / String / Numeric / Computed） */
function propName(name) {
	if (!name) return null;
	if (ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name)) {
		return name.text;
	}
	return null; // 计算属性名等，视为不可编辑
}

function isExported(stmt) {
	const mods = ts.getModifiers ? ts.getModifiers(stmt) : stmt.modifiers;
	return Array.isArray(mods) && mods.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
}

function findExport(sf, exportName) {
	for (const stmt of sf.statements) {
		if (!ts.isVariableStatement(stmt) || !isExported(stmt)) continue;
		for (const decl of stmt.declarationList.declarations) {
			if (ts.isIdentifier(decl.name) && decl.name.text === exportName && decl.initializer) {
				return decl.initializer;
			}
		}
	}
	return null;
}

/** 若导出初值是 xxx({...}) 这类调用，则取第一个「对象/数组字面量」实参作为可编辑根 */
function locateEditableRoot(initializer) {
	let core = unwrap(initializer);
	if (ts.isCallExpression(core)) {
		for (const arg of core.arguments) {
			const a = unwrap(arg);
			if (ts.isObjectLiteralExpression(a) || ts.isArrayLiteralExpression(a)) return a;
		}
		return null;
	}
	if (ts.isObjectLiteralExpression(core) || ts.isArrayLiteralExpression(core)) return core;
	return null;
}

function numberValue(node) {
	// 支持 -1 / +1 这类一元表达式
	if (ts.isPrefixUnaryExpression(node) && ts.isNumericLiteral(node.operand)) {
		const v = Number(node.operand.text);
		return node.operator === ts.SyntaxKind.MinusToken ? -v : v;
	}
	return Number(node.text);
}

function buildValueNode(origNode, path, keyLabel, sf, commentNode) {
	const core = unwrap(origNode);
	const comment = leadingComment(commentNode || origNode, sf);
	const lock = isWrapped(origNode); // 带 as const / satisfies 的节点会「锁住」结构修改
	const node = {
		key: String(keyLabel),
		path: [...path],
		label: undefined,
		comment,
		kind: "computed",
		editable: false,
		bulkEditable: false,
		lock,
	};

	// 字面量
	if (ts.isStringLiteral(core) || ts.isNoSubstitutionTemplateLiteral(core)) {
		node.kind = "string";
		node.value = core.text;
		node.editable = true;
		return node;
	}
	if (ts.isNumericLiteral(core) || ts.isPrefixUnaryExpression(core)) {
		if (ts.isNumericLiteral(core) || ts.isNumericLiteral(core.operand)) {
			node.kind = "number";
			node.value = numberValue(core);
			node.editable = true;
			return node;
		}
	}
	if (core.kind === ts.SyntaxKind.TrueKeyword || core.kind === ts.SyntaxKind.FalseKeyword) {
		node.kind = "boolean";
		node.value = core.kind === ts.SyntaxKind.TrueKeyword;
		node.editable = true;
		return node;
	}
	if (core.kind === ts.SyntaxKind.NullKeyword) {
		node.kind = "null";
		node.value = null;
		return node;
	}

	// 数组
	if (ts.isArrayLiteralExpression(core)) {
		node.kind = "array";
		node.children = core.elements.map((el, i) => {
			if (ts.isSpreadElement(el)) {
				return computedChild(el, [...path, i], i, sf);
			}
			const child = buildValueNode(el, [...path, i], i, sf);
			child.origIndex = i;
			return child;
		});
		finishContainer(node);
		return node;
	}

	// 对象
	if (ts.isObjectLiteralExpression(core)) {
		node.kind = "object";
		node.children = [];
		for (const prop of core.properties) {
			if (ts.isPropertyAssignment(prop)) {
				const name = propName(prop.name);
				if (name == null) {
					node.children.push(computedChild(prop, [...path, "?"], node.children.length, sf));
					continue;
				}
				const child = buildValueNode(prop.initializer, [...path, name], name, sf, prop);
				child.origKey = name;
				node.children.push(child);
			} else if (ts.isShorthandPropertyAssignment(prop)) {
				// 简写属性 foo, => 值由同名变量提供（计算值）
				const name = prop.name.text;
				node.children.push(computedChild(prop, [...path, name], name, sf));
			} else {
				// 展开、方法、getter 等：不可编辑
				node.children.push(computedChild(prop, [...path, "?"], node.children.length, sf));
			}
		}
		finishContainer(node);
		return node;
	}

	// 其它（标识符、成员访问、模板字符串、函数调用……）→ 只读
	node.kind = "computed";
	node.computedText = core.getText(sf).slice(0, 400);
	return node;
}

function computedChild(node, path, keyLabel, sf) {
	return {
		key: String(keyLabel),
		path: [...path],
		comment: leadingComment(node, sf),
		kind: "computed",
		editable: false,
		bulkEditable: false,
		lock: false,
		computedText: node.getText(sf).slice(0, 400),
	};
}

function finishContainer(node) {
	let hasComputed = false;
	let hasLock = node.lock;
	for (const c of node.children) {
		if (c.kind === "computed") hasComputed = true;
		if (c.lock || c._subtreeLock) hasLock = true;
		if (c._subtreeHasComputed) hasComputed = true;
	}
	node._subtreeHasComputed = hasComputed;
	node._subtreeLock = hasLock;
	// 只有当整棵子树都是纯字面量、且无 as const 锁时，才允许整块替换（增删/排序）
	node.bulkEditable = !hasComputed && !hasLock;
}

/** 解析文件的导出并返回可编辑树（用于 GET） */
export function readModuleTree(filePath, exportName, meta = {}) {
	const source = fs.readFileSync(filePath, "utf8");
	const sf = ts.createSourceFile(filePath, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);

	const init = findExport(sf, exportName);
	if (!init) {
		return { ok: false, reason: `未找到导出 ${exportName}` };
	}
	const rootLiteral = locateEditableRoot(init);
	if (!rootLiteral) {
		return {
			ok: false,
			reason: "该导出不是对象/数组字面量（可能由函数或变量生成），暂不支持可视化编辑。",
			exportText: init.getText(sf).slice(0, 400),
		};
	}
	const tree = buildValueNode(rootLiteral, [], exportName, sf);
	tree.key = exportName;
	tree.label = meta.label || exportName;
	return { ok: true, root: tree, source };
}

/* ───────────────────────── 写回 ───────────────────────── */

function resolveByPath(rootLiteral, path) {
	let cur = rootLiteral;
	for (const seg of path) {
		cur = unwrap(cur);
		if (ts.isObjectLiteralExpression(cur)) {
			let found = null;
			for (const prop of cur.properties) {
				if (ts.isPropertyAssignment(prop) && propName(prop.name) === String(seg)) {
					found = prop.initializer;
					break;
				}
			}
			if (!found) throw new Error(`路径不存在：${path.join(".")}（缺少键 ${seg}）`);
			cur = found;
		} else if (ts.isArrayLiteralExpression(cur)) {
			const idx = Number(seg);
			if (!Number.isInteger(idx) || idx < 0 || idx >= cur.elements.length) {
				throw new Error(`路径不存在：${path.join(".")}（数组下标越界 ${seg}）`);
			}
			cur = cur.elements[idx];
		} else {
			throw new Error(`路径不可达：${path.join(".")}`);
		}
	}
	return unwrap(cur);
}

function escapeKey(k) {
	return /^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k);
}

/** 把 JS 值序列化成与项目风格一致的 TS 字面量（Tab 缩进、尾逗号） */
function serialize(value, tabs) {
	const ind = "\t".repeat(tabs);
	const ind1 = "\t".repeat(tabs + 1);
	if (typeof value === "string") return JSON.stringify(value);
	if (typeof value === "number") {
		if (!Number.isFinite(value)) throw new Error(`非法数字：${value}`);
		return String(value);
	}
	if (typeof value === "boolean") return value ? "true" : "false";
	if (value === null) return "null";
	if (Array.isArray(value)) {
		if (value.length === 0) return "[]";
		const items = value.map((v) => ind1 + serialize(v, tabs + 1));
		return "[\n" + items.join(",\n") + ",\n" + ind + "]";
	}
	if (typeof value === "object") {
		const keys = Object.keys(value);
		if (!keys.length) return "{}";
		const items = keys.map((k) => `${ind1}${escapeKey(k)}: ${serialize(value[k], tabs + 1)}`);
		return "{\n" + items.join(",\n") + ",\n" + ind + "}";
	}
	throw new Error(`不支持的值类型：${typeof value}`);
}

/** 目标节点所在行的缩进层级（Tab 数） */
function indentTabsOf(source, pos) {
	const lineStart = source.lastIndexOf("\n", pos) + 1;
	const before = source.slice(lineStart, pos);
	const m = before.match(/^[\t ]*/);
	return m ? m[0].replace(/ /g, "\t").length : 0;
}

/**
 * 应用一组操作并返回新源码。
 * ops: [{ op: "set", path: (string|number)[], value: any }]
 */
export function applyOps(filePath, exportName, ops, originalSource) {
	const source = originalSource ?? fs.readFileSync(filePath, "utf8");
	const sf = ts.createSourceFile(filePath, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
	const init = findExport(sf, exportName);
	if (!init) throw new Error(`未找到导出 ${exportName}`);
	const root = locateEditableRoot(init);
	if (!root) throw new Error(`导出 ${exportName} 不是可编辑的字面量`);

	const replacements = [];
	for (const op of ops) {
		if (op.op === "set") {
			const target = resolveByPath(root, op.path);
			const tabs = indentTabsOf(source, target.getStart(sf));
			const text = serialize(op.value, tabs);
			replacements.push({ start: target.getStart(sf), end: target.getEnd(), text });
			continue;
		}
		if (op.op === "append") {
			const arr = resolveByPath(root, op.path);
			if (!ts.isArrayLiteralExpression(arr)) throw new Error("append 的目标不是数组字面量");
			const tabs = indentTabsOf(source, arr.getStart(sf));
			const ind = "\t".repeat(tabs + 1);
			const body = serialize(op.value, tabs + 1);
			if (arr.elements.length === 0) {
				const pos = arr.getStart(sf) + 1;
				replacements.push({ start: pos, end: pos, text: "\n" + ind + body + ",\n" + "\t".repeat(tabs) });
				continue;
			}
			const last = arr.elements[arr.elements.length - 1];
			let pos = last.getEnd();
			let k = pos;
			while (k < source.length && /[ \t\r\n]/.test(source[k])) k++;
			let text;
			if (source[k] === ",") {
				pos = k + 1;
				text = "\n" + ind + body + ",";
			} else {
				text = ",\n" + ind + body;
			}
			replacements.push({ start: pos, end: pos, text });
			continue;
		}
		if (op.op === "remove") {
			const el = resolveByPath(root, op.path);
			let start = el.getStart(sf);
			let end = el.getEnd();
			let k = end;
			while (k < source.length && /[ \t\r\n]/.test(source[k])) k++;
			if (source[k] === ",") {
				end = k + 1;
			} else {
				let b = start - 1;
				while (b >= 0 && /[ \t\r\n]/.test(source[b])) b--;
				if (source[b] === ",") start = b;
			}
			const lineStart = source.lastIndexOf("\n", start) + 1;
			if (!source.slice(lineStart, start).trim()) {
				start = lineStart;
				if (source[start - 1] === "\n") start -= 1;
			}
			replacements.push({ start, end, text: "" });
			continue;
		}
		throw new Error(`未知操作：${op.op}`);
	}

	// 从后往前替换，避免偏移
	replacements.sort((a, b) => b.start - a.start);
	let out = source;
	let lastStart = source.length + 1;
	for (const r of replacements) {
		if (r.end > lastStart) throw new Error("存在重叠的修改区间，已中止");
		out = out.slice(0, r.start) + r.text + out.slice(r.end);
		lastStart = r.start;
	}

	// 语法校验：改完必须仍是合法 TS
	const check = ts.createSourceFile(filePath + ".check", out, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
	const diags = check.parseDiagnostics || [];
	if (diags.length) {
		const first = diags[0];
		const msg = ts.flattenDiagnosticMessageText(first.messageText, "\n");
		throw new Error(`改后语法校验失败：${msg}`);
	}
	return out;
}

export function readRaw(filePath) {
	return fs.readFileSync(filePath, "utf8");
}

/** 把值树还原成纯 JS 数据（只认字面量，计算值返回 undefined） */
function valueFromNode(node) {
	if (!node) return undefined;
	if (node.kind === "string" || node.kind === "number" || node.kind === "boolean") return node.value;
	if (node.kind === "null") return null;
	if (node.kind === "array") return (node.children || []).map((c) => valueFromNode(c));
	if (node.kind === "object") {
		const out = {};
		for (const c of node.children || []) {
			if (c.key === "?") continue;
			out[c.key] = valueFromNode(c);
		}
		return out;
	}
	return undefined;
}

/** 读取并返回某个导出的纯数据（用于音乐歌单、相册等运行时读取） */
export function readModuleValue(filePath, exportName) {
	const r = readModuleTree(filePath, exportName);
	if (!r.ok) throw new Error(r.reason || `无法解析导出 ${exportName}`);
	return valueFromNode(r.root);
}
