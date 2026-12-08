#!/usr/bin/env node
import {readFileSync, writeFileSync, existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';

const ep = process.argv[2];
if (!ep) { console.error('用法: scan.mjs episodes/<slug>'); process.exit(1); }
const root = process.cwd();
const scriptPath = resolve(root, ep, '01-口播稿.md');
const skillDir = dirname(fileURLToPath(import.meta.url));
const keywordsPath = resolve(skillDir, '..', 'references', 'keywords.md');
const rulesetPath = resolve(skillDir, '..', 'references', 'ruleset.json');
if (!existsSync(scriptPath)) throw new Error('缺 01-口播稿.md');
if (!existsSync(keywordsPath)) throw new Error('缺 keywords.md');

const script = readFileSync(scriptPath, 'utf8');
const keywordsMd = readFileSync(keywordsPath, 'utf8');
const ruleset = JSON.parse(readFileSync(rulesetPath, 'utf8'));
const keywordsSha = createHash('sha256').update(keywordsMd).digest('hex');
const scriptSha = createHash('sha256').update(script).digest('hex');

// 变形归一化：全角转半角 + 去空白与符号；保留 %，避免“100%”退化成“100”去命中 1000。
const KEEP = /[一-龥a-zA-Z0-9%.,。!?;:、…—]/;
const half = (c) => {
  const code = c.charCodeAt(0);
  return (code >= 0xFF01 && code <= 0xFF5E) ? String.fromCharCode(code - 0xFEE0) : c;
};
const normalize = (s) => { let out = ''; for (const c of s) { const h = half(c); if (KEEP.test(h)) out += h; } return out; };
// 逐行归一，记下每个保留字符在原文的偏移：命中回到原文位置，且不跨行。
const normLines = [];
{
  let base = 0;
  for (const line of script.split('\n')) {
    const map = []; let text = '';
    for (let i = 0; i < line.length; i++) { const h = half(line[i]); if (KEEP.test(h)) { text += h; map.push(base + i); } }
    normLines.push({text, map, base, len: line.length});
    base += line.length + 1;
  }
}

// 解析 keywords.md：只认表头含“关键词”列的表；其它列（模式/规则/时期/变形类型）不进术语。
// 单元格 → 有限解析：
//   “加薇信/加徵信”按 / 拆并列词；“智障及谐音”去解释后缀；
//   括号内是并列词（伞兵/shabi）→ 一并作术语；括号内是引号示例 → 只留主词；
//   括号内是语境限定（引流语境/骂人语境）→ 不做机械命中，列入 context_bound_terms 交语义复核。
//   说明列写明“过多”的口头禅和反问词记录频次，由上下文判断。
const parseCell = (cell) => {
  const m = cell.trim().match(/^(.*?)\s*[（(]([^（）()]*)[）)]\s*$/);
  const main = (m ? m[1] : cell).trim();
  const inner = m ? m[2].trim() : null;
  const out = {terms: main.split(/[/／]/).map(p => p.replace(/及谐音$/, '').trim()).filter(Boolean), extra: [], kind: 'plain', qualifier: ''};
  if (inner === null) return out;
  const parts = inner.split(/[/／]/).map(p => p.trim()).filter(Boolean);
  if (parts.length >= 2 && parts.every(p => /^[一-龥A-Za-z0-9]{2,}$/.test(p))) { out.extra = parts; out.kind = 'parallel'; return out; }
  if (/[“”"'「」]/.test(inner)) { out.kind = 'example'; return out; }
  out.kind = 'context'; out.qualifier = inner; return out;
};
const keywords = {}, contextBound = [];
const addTerm = (cat, word, meta = {}) => {
  const norm = normalize(word);
  if (norm.length < 2) return;
  keywords[cat] ??= [];
  if (keywords[cat].some(t => t.norm === norm)) return;
  keywords[cat].push({word, norm, ...meta});
};
{
  let currentCat = '', table = null;
  for (const line of keywordsMd.split('\n')) {
    const h2 = line.match(/^## ([A-Z]+(?:-[A-Z]+)?)\s/);
    if (h2) { currentCat = h2[1]; table = null; continue; }
    if (!line.startsWith('|')) { table = null; continue; }
    const cols = line.split('|').map(c => c.trim());
    if (!table) { const kwCol = cols.indexOf('关键词'); if (kwCol >= 0) table = {kwCol, noteCol: cols.indexOf('说明')}; continue; }
    const cell = cols[table.kwCol];
    if (!currentCat || !cell || /^[-: ]*$/.test(cell)) continue;
    const parsed = parseCell(cell);
    if (parsed.kind === 'context') { for (const w of parsed.terms) contextBound.push({category: currentCat, word: w, qualifier: parsed.qualifier}); continue; }
    const note = table.noteCol >= 0 ? cols[table.noteCol] || '' : '';
    for (const w of [...parsed.terms, ...parsed.extra]) {
      if (/^过多/.test(note)) contextBound.push({category: currentCat, word: w, qualifier: note});
      else addTerm(currentCat, w);
    }
  }
  // 词库自述的归一化示例（“加★微★信”匹配“加微信”）：右侧目标词入 YL，由该示例做回归。
  for (const m of keywordsMd.matchAll(/["“]([^"”\n]+)["”]\s*匹配\s*["“]([^"”\n]+)["”]/g)) addTerm('YL', m[2], {derived: m[1]});
}

// 扫描：在归一化行上找全部出现位置；首尾为数字的术语不嵌在更长数字里。
const isDigit = (c) => c !== undefined && /[0-9]/.test(c);
const findOccurrences = (norm) => {
  if (!norm) return [];
  const occ = [], leadDigit = /^[0-9]/.test(norm), trailDigit = /[0-9]$/.test(norm);
  normLines.forEach(({text, map}, li) => {
    let from = 0, i;
    while ((i = text.indexOf(norm, from)) !== -1) {
      if (!(leadDigit && isDigit(text[i - 1])) && !(trailDigit && isDigit(text[i + norm.length])))
        occ.push({line: li + 1, start: map[i], end: map[i + norm.length - 1] + 1});
      from = i + 1;
    }
  });
  return occ;
};
const contextOf = (o) => {
  const {base, len} = normLines[o.line - 1];
  return script.slice(Math.max(base, o.start - 12), Math.min(base + len, o.end + 14)).trim();
};

const hits = [];
for (const [cat, terms] of Object.entries(keywords)) {
  for (const t of terms) {
    const occ = findOccurrences(t.norm);
    if (!occ.length) continue;
    const first = occ[0];
    const hit = {category: cat, word: t.word, context: contextOf(first), line: first.line, occurrences: occ.length};
    if (t.derived) hit.note = `归一化命中：词库示例「${t.derived}」`;
    hits.push(hit);
  }
}

const output = {
  schema_version: 1,
  episode: ep.split('/').pop(),
  script_hash: scriptSha,
  ruleset_version: ruleset.ruleset_version,
  keywords_sha256: keywordsSha,
  scan_completed_at: new Date().toISOString(),
  hits, hit_count: hits.length,
  context_bound_terms: contextBound.map((term) => ({...term, occurrences: findOccurrences(normalize(term.word)).length}))
};
const outPath = resolve(root, ep, '02-违规扫描.json');
writeFileSync(outPath, JSON.stringify(output, null, 2));
console.log(`SCAN ${outPath}`);
console.log(`  ruleset=${ruleset.ruleset_version} keywords_sha=${keywordsSha.slice(0,12)} script=${scriptSha.slice(0,12)}`);
console.log(`  hits=${hits.length}`);
for (const h of hits) console.log(`  [${h.category}] ${h.word} :: ${h.context}${h.note ? `  (${h.note})` : ''}`);
