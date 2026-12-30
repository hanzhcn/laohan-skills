#!/usr/bin/env node
/**
 * laohan-weigui 抖音文案违规风险扫描器（纯 Node stdlib）
 *
 * 支持直接传入任意文本/Markdown 文件，也兼容传入包含 `01-口播稿.md` 的目录。
 * 能力：
 *  - 解析 references/keywords.md 中的「关键词」表与「模式/正则」表
 *  - 变形归一化：全角→半角 + 高频繁简转换 + 容忍词内插入 0-3 个非核心干扰符（含空格/标点/符号）
 *  - 保留同一词/模式在全文的全部命中位置（行号 + 上下文）
 */
import { readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const USAGE = `用法:
  node scripts/scan.mjs <文案文件或目录> [--out <输出JSON路径>] [--json]

示例:
  node scripts/scan.mjs ./draft.md                   # 直接扫描单个文本/Markdown 文件
  node scripts/scan.mjs ./draft.md --json            # 以 JSON 输出到 stdout
  node scripts/scan.mjs ./episode_dir                # 目录模式：自动读 <dir>/01-口播稿.md 并写 <dir>/02-违规扫描.json
  node scripts/scan.mjs ./draft.md --out report.json # 扫描文件并把完整 JSON 写入指定路径
`;

function parseArgs(argv) {
  let target = null;
  let outPath = null;
  let jsonStdout = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') {
      console.log(USAGE.trim());
      process.exit(0);
    }
    if (a === '--json') {
      jsonStdout = true;
      continue;
    }
    if (a === '--out') {
      const next = argv[++i];
      if (!next) {
        console.error('ERROR: --out 需要指定输出文件路径');
        process.exit(2);
      }
      outPath = next;
      continue;
    }
    if (a.startsWith('-')) {
      console.error(`ERROR: 未知参数 ${a}\n${USAGE.trim()}`);
      process.exit(2);
    }
    if (target !== null) {
      console.error(`ERROR: 多余的位置参数 ${a}`);
      process.exit(2);
    }
    target = a;
  }
  if (!target) {
    console.error(USAGE.trim());
    process.exit(2);
  }
  return { target, outPath, jsonStdout };
}

// 高频违规/营销繁体→简体映射（口播与字幕常见）
const TRAD_TO_SIMP = new Map(Object.entries({
  '聯': '联', '係': '系', '掃': '扫', '碼': '码', '賺': '赚', '賠': '赔',
  '殺': '杀', '騙': '骗', '買': '买', '賣': '卖', '頂': '顶', '級': '级',
  '極': '极', '療': '疗', '藥': '药', '專': '专', '業': '业', '驚': '惊',
  '關': '关', '註': '注', '轉': '转', '發': '发', '點': '点', '讚': '赞',
  '評': '评', '論': '论', '頻': '频', '鏈': '链', '賬': '账', '號': '号',
  '隱': '隐', '廣': '广', '絕': '绝', '無': '无', '獨': '独', '優': '优',
  '勝': '胜', '爛': '烂', '罵': '骂', '廢': '废', '穩': '稳', '財': '财',
  '產': '产', '萬': '万', '億': '亿', '雙': '双', '擊': '击', '領': '领',
  '資': '资', '訊': '讯', '進': '进', '網': '网', '購': '购', '價': '价',
  '錢': '钱', '減': '减', '陽': '阳', '延': '延', '時': '时', '治': '治',
  '癒': '愈', '嚴': '严', '險': '险', '機': '机', '導': '导', '動': '动',
  '體': '体', '國': '国', '黨': '党', '軍': '军', '衛': '卫', '實': '实',
  '傳': '传', '說': '说', '誰': '谁', '讓': '让', '給': '给', '對': '对',
  '個': '个', '這': '这', '還': '还', '來': '来', '會': '会', '過': '过',
  '後': '后', '裡': '里', '與': '与', '為': '为', '學': '学', '歷': '历',
  '區': '区', '置': '置', '頂': '顶', '頭': '头', '簡': '简', '介': '介',
}));

const CORE_CHAR = /[一-龥a-zA-Z0-9%]/;
const MAX_GAP_BETWEEN_CORE = 3; // 容忍词内任意相邻两字间插入 0-3 个干扰符（含空格/标点/符号）

function toHalfAndSimp(c) {
  const code = c.charCodeAt(0);
  const h = (code >= 0xFF01 && code <= 0xFF5E) ? String.fromCharCode(code - 0xFEE0) : c;
  return TRAD_TO_SIMP.get(h) ?? h;
}

function normalizeWord(s) {
  let out = '';
  for (const c of s) {
    const t = toHalfAndSimp(c);
    if (CORE_CHAR.test(t)) out += t.toLowerCase();
  }
  return out;
}

function normalizeLineForRegex(line) {
  let out = '';
  for (const c of line) out += toHalfAndSimp(c);
  return out;
}

function parseCell(cell) {
  const m = cell.trim().match(/^(.*?)\s*[（(]([^（）()]*)[）)]\s*$/);
  const main = (m ? m[1] : cell).trim();
  const inner = m ? m[2].trim() : null;
  const out = {
    terms: main.split(/[/／]/).map((p) => p.replace(/及谐音$/, '').trim()).filter(Boolean),
    extra: [],
    kind: 'plain',
    qualifier: '',
  };
  if (inner === null) return out;
  const parts = inner.split(/[/／]/).map((p) => p.trim()).filter(Boolean);
  if (parts.length >= 2 && parts.every((p) => /^[一-龥A-Za-z0-9]{2,}$/.test(p))) {
    out.extra = parts;
    out.kind = 'parallel';
    return out;
  }
  if (/[“”"'「」]/.test(inner)) {
    out.kind = 'example';
    return out;
  }
  out.kind = 'context';
  out.qualifier = inner;
  return out;
}

function compilePattern(raw) {
  let expr = raw.trim().replace(/^`(.*)`$/, '$1');
  let flags = 'g';
  if (expr.startsWith('(?i)')) {
    expr = expr.slice(4);
    flags = 'gi';
  }
  return new RegExp(expr, flags);
}

function splitMdRow(line) {
  const cells = [];
  let cur = '';
  let inCode = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '`') {
      inCode = !inCode;
      cur += ch;
    } else if (ch === '\\' && line[i + 1] === '|' && !inCode) {
      cur += '|';
      i++;
    } else if (ch === '|' && !inCode) {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

function parseKeywordsMd(keywordsMd) {
  const keywords = {};
  const patterns = [];
  const contextBound = [];

  const addTerm = (cat, word, meta = {}) => {
    const norm = normalizeWord(word);
    if (norm.length < 2) return;
    keywords[cat] ??= [];
    if (keywords[cat].some((t) => t.norm === norm)) return;
    keywords[cat].push({ word, norm, ...meta });
  };

  let currentCat = '';
  let table = null;
  for (const line of keywordsMd.split('\n')) {
    const h2 = line.match(/^## ([A-Z]+(?:-[A-Z]+)?)\s/);
    if (h2) {
      currentCat = h2[1];
      table = null;
      continue;
    }
    if (!line.startsWith('|')) {
      table = null;
      continue;
    }
    const cols = splitMdRow(line);
    if (!table) {
      const kwCol = cols.indexOf('关键词');
      const patNameCol = cols.indexOf('模式');
      const regexCol = cols.indexOf('正则');
      if (kwCol >= 0) {
        table = { type: 'keyword', kwCol, noteCol: cols.indexOf('说明') };
      } else if (patNameCol >= 0 && regexCol >= 0) {
        table = { type: 'regex', patNameCol, regexCol, noteCol: cols.indexOf('说明') };
      }
      continue;
    }
    if (!currentCat) continue;

    if (table.type === 'keyword') {
      const cell = cols[table.kwCol];
      if (!cell || /^[-: ]*$/.test(cell)) continue;
      const parsed = parseCell(cell);
      if (parsed.kind === 'context') {
        for (const w of parsed.terms) {
          contextBound.push({ category: currentCat, word: w, qualifier: parsed.qualifier });
        }
        continue;
      }
      const note = table.noteCol >= 0 ? cols[table.noteCol] || '' : '';
      for (const w of [...parsed.terms, ...parsed.extra]) {
        if (/^过多/.test(note)) {
          contextBound.push({ category: currentCat, word: w, qualifier: note });
        } else {
          addTerm(currentCat, w);
        }
      }
    } else if (table.type === 'regex') {
      const name = cols[table.patNameCol];
      const rawRegex = cols[table.regexCol];
      if (!name || !rawRegex || /^[-: ]*$/.test(name)) continue;
      const note = table.noteCol >= 0 ? cols[table.noteCol] || '' : '';
      patterns.push({
        category: currentCat,
        name,
        raw: rawRegex.trim().replace(/^`(.*)`$/, '$1'),
        regex: compilePattern(rawRegex),
        note,
      });
    }
  }

  for (const m of keywordsMd.matchAll(/["“]([^"”\n]+)["”]\s*匹配\s*["“]([^"”\n]+)["”]/g)) {
    addTerm('YL', m[2], { derived: m[1] });
  }
  return { keywords, patterns, contextBound };
}

export function scanText(script, keywordsMd, ruleset) {
  const { keywords, patterns, contextBound } = parseKeywordsMd(keywordsMd);

  // 逐行建立核心字符与原文索引映射
  const normLines = [];
  let base = 0;
  for (const rawLine of script.split('\n')) {
    const map = [];
    let text = '';
    for (let i = 0; i < rawLine.length; i++) {
      const t = toHalfAndSimp(rawLine[i]);
      if (CORE_CHAR.test(t)) {
        text += t.toLowerCase();
        map.push(base + i);
      }
    }
    normLines.push({
      raw: rawLine,
      halfSimp: normalizeLineForRegex(rawLine),
      text,
      map,
      base,
      len: rawLine.length,
    });
    base += rawLine.length + 1;
  }

  const isDigit = (c) => c !== undefined && /[0-9]/.test(c);
  const isAsciiAlpha = (c) => c !== undefined && /[a-z]/.test(c);

  const findWordOccurrences = (norm) => {
    if (!norm) return [];
    const occ = [];
    const leadDigit = /^[0-9]/.test(norm);
    const trailDigit = /[0-9]$/.test(norm);
    const trailAlpha = /[a-z]$/.test(norm);
    const leadAlpha = /^[a-z]/.test(norm);

    normLines.forEach(({ text, map }, li) => {
      let from = 0;
      let idx;
      while ((idx = text.indexOf(norm, from)) !== -1) {
        from = idx + 1;
        // 避免短数字/英文字母嵌在更长数字或单词中（如 "100%" 不误拼 "1000"，"加v" 不误拼 "加vip" 以外长词）
        if (leadDigit && isDigit(text[idx - 1])) continue;
        if (trailDigit && isDigit(text[idx + norm.length])) continue;
        if (leadAlpha && isAsciiAlpha(text[idx - 1])) continue;
        if (trailAlpha && isAsciiAlpha(text[idx + norm.length])) continue;

        // 校验相邻核心字符在原文中最多间隔 MAX_GAP_BETWEEN_CORE 个干扰符（防跨半句误拼）
        let gapExceeded = false;
        for (let k = 0; k < norm.length - 1; k++) {
          const gap = map[idx + k + 1] - map[idx + k] - 1;
          if (gap > MAX_GAP_BETWEEN_CORE) {
            gapExceeded = true;
            break;
          }
        }
        if (gapExceeded) continue;

        occ.push({
          line: li + 1,
          start: map[idx],
          end: map[idx + norm.length - 1] + 1,
        });
      }
    });
    return occ;
  };

  const contextOf = (lineNum, start, end) => {
    const { base: lineBase, len } = normLines[lineNum - 1];
    return script.slice(Math.max(lineBase, start - 12), Math.min(lineBase + len, end + 14)).trim();
  };

  const hits = [];

  // 1. 关键词匹配
  for (const [cat, terms] of Object.entries(keywords)) {
    for (const t of terms) {
      const occ = findWordOccurrences(t.norm);
      if (!occ.length) continue;
      const matches = occ.map((o) => ({
        line: o.line,
        matched: script.slice(o.start, o.end),
        context: contextOf(o.line, o.start, o.end),
      }));
      const hit = {
        category: cat,
        match_type: 'keyword',
        word: t.word,
        context: matches[0].context,
        line: matches[0].line,
        occurrences: matches.length,
        matches,
      };
      if (t.derived) hit.note = `归一化命中：词库示例「${t.derived}」`;
      hits.push(hit);
    }
  }

  // 2. 正则模式匹配（联系方式 / 收益数字 / 医疗量化 / 诱导互动 / 引战模式）
  for (const pat of patterns) {
    const matches = [];
    normLines.forEach(({ halfSimp, base: lineBase }, li) => {
      pat.regex.lastIndex = 0;
      let m;
      while ((m = pat.regex.exec(halfSimp)) !== null) {
        if (m[0].length === 0) {
          pat.regex.lastIndex++;
          continue;
        }
        const start = lineBase + m.index;
        const end = start + m[0].length;
        matches.push({
          line: li + 1,
          matched: script.slice(start, end),
          context: contextOf(li + 1, start, end),
        });
      }
    });
    if (!matches.length) continue;
    hits.push({
      category: pat.category,
      match_type: 'regex',
      word: `模式:${pat.name}`,
      pattern: pat.raw,
      context: matches[0].context,
      line: matches[0].line,
      occurrences: matches.length,
      matches,
      note: pat.note || undefined,
    });
  }

  // 3. 语境限定词统计（过滤单字子串误报）
  const contextBoundSummary = contextBound.map((term) => {
    const norm = normalizeWord(term.word);
    if (norm.length < 2) {
      return { ...term, occurrences: null, manual_review_only: true };
    }
    return { ...term, occurrences: findWordOccurrences(norm).length };
  });

  const keywordsSha = createHash('sha256').update(keywordsMd).digest('hex');
  const scriptSha = createHash('sha256').update(script).digest('hex');
  const now = new Date();
  const stale = ruleset.expires_at ? now > new Date(ruleset.expires_at) : false;

  return {
    schema_version: 2,
    script_hash: scriptSha,
    ruleset_version: ruleset.ruleset_version,
    ruleset_reviewed_at: ruleset.reviewed_at,
    ruleset_expires_at: ruleset.expires_at,
    ruleset_warning: stale ? 'STALE' : null,
    platform_guarantee: false,
    keywords_sha256: keywordsSha,
    scan_completed_at: now.toISOString(),
    char_count: script.replace(/\s+/g, '').length,
    hits,
    hit_count: hits.length,
    context_bound_terms: contextBoundSummary,
  };
}

function main() {
  const { target, outPath, jsonStdout } = parseArgs(process.argv.slice(2));
  const root = process.cwd();
  const resolvedTarget = resolve(root, target);
  if (!existsSync(resolvedTarget)) {
    console.error(`ERROR: 找不到输入文件或目录: ${resolvedTarget}`);
    process.exit(1);
  }

  const stat = statSync(resolvedTarget);
  let scriptPath;
  let defaultOut = null;
  let label;
  if (stat.isDirectory()) {
    scriptPath = resolve(resolvedTarget, '01-口播稿.md');
    if (!existsSync(scriptPath)) {
      console.error(`ERROR: 目录模式下未找到 ${scriptPath}（如需扫任意文件，请直接传入文件路径）`);
      process.exit(1);
    }
    defaultOut = resolve(resolvedTarget, '02-违规扫描.json');
    label = basename(resolvedTarget);
  } else {
    scriptPath = resolvedTarget;
    label = basename(resolvedTarget);
  }

  const skillDir = dirname(fileURLToPath(import.meta.url));
  const keywordsPath = resolve(skillDir, '..', 'references', 'keywords.md');
  const rulesetPath = resolve(skillDir, '..', 'references', 'ruleset.json');
  if (!existsSync(keywordsPath) || !existsSync(rulesetPath)) {
    console.error('ERROR: 缺少 references/keywords.md 或 references/ruleset.json');
    process.exit(1);
  }

  const script = readFileSync(scriptPath, 'utf8');
  const keywordsMd = readFileSync(keywordsPath, 'utf8');
  const ruleset = JSON.parse(readFileSync(rulesetPath, 'utf8'));

  const result = { target: label, input_path: scriptPath, ...scanText(script, keywordsMd, ruleset) };

  const writeTarget = outPath ? resolve(root, outPath) : defaultOut;
  if (writeTarget) {
    writeFileSync(writeTarget, JSON.stringify(result, null, 2) + '\n', 'utf8');
  }

  if (jsonStdout) {
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  console.log(`SCAN ${scriptPath}${writeTarget ? ` -> ${writeTarget}` : ''}`);
  console.log(`  ruleset=${result.ruleset_version}${result.ruleset_warning ? ' [STALE]' : ''} script=${result.script_hash.slice(0, 12)} chars=${result.char_count}`);
  console.log(`  hits=${result.hit_count}`);
  for (const h of result.hits) {
    const lines = [...new Set(h.matches.map((m) => `L${m.line}`))].join(',');
    console.log(`  [${h.category}] ${h.word} (${h.occurrences}次 @ ${lines}) :: ${h.context}${h.note ? `  (${h.note})` : ''}`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
