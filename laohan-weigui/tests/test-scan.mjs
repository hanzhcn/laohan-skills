import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { scanText } from '../scripts/scan.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SKILL_DIR = resolve(HERE, '..');
const SCAN_SCRIPT = resolve(SKILL_DIR, 'scripts/scan.mjs');
const KEYWORDS_MD = readFileSync(resolve(SKILL_DIR, 'references/keywords.md'), 'utf8');
const RULESET = JSON.parse(readFileSync(resolve(SKILL_DIR, 'references/ruleset.json'), 'utf8'));

test('scan.mjs --help 正常退出 0', () => {
  const out = execFileSync('node', [SCAN_SCRIPT, '--help'], { encoding: 'utf8' });
  assert.match(out, /用法:/);
});

test('支持正则表匹配：手机号、微信号、URL、收益数字、减肥斤数、诱导互动、引战唱衰', () => {
  const text = [
    '有兴趣联系我微信：laohan_2026 或者打 13812345678',
    '工具地址 https://example.com/tool',
    '普通人用这套方法月入5万，天赚800不是梦，年化收益20%',
    '坚持两周直接减肥15斤，还能治疗失眠',
    '点赞过1000更下一集，某框架已死，不用这个是傻子',
  ].join('\n');

  const res = scanText(text, KEYWORDS_MD, RULESET);
  const words = new Set(res.hits.map((h) => h.word));

  assert.ok(words.has('模式:微信号'), '应命中微信号正则');
  assert.ok(words.has('模式:手机号'), '应命中手机号正则');
  assert.ok(words.has('模式:链接'), '应命中链接正则');
  assert.ok(words.has('模式:月入/年入数字'), '应命中月入数字正则');
  assert.ok(words.has('模式:天赚数字'), '应命中天赚数字正则');
  assert.ok(words.has('模式:收益百分比'), '应命中收益百分比正则');
  assert.ok(words.has('模式:减肥斤数承诺'), '应命中减肥斤数正则');
  assert.ok(words.has('模式:治疗具体病症'), '应命中治疗病症正则');
  assert.ok(words.has('模式:条件点赞更新'), '应命中条件点赞正则');
  assert.ok(words.has('模式:唱衰已死'), '应命中唱衰正则');
  assert.ok(words.has('模式:傻子绑架'), '应命中傻子绑架正则');
});

test('变形词归一化：拦截标点/符号插字与全角、繁体绕过，且不跨长距离误拼', () => {
  const evasion = [
    '欢迎加。微。信找我领取',
    '也可加★微★信或者加.V.X',
    '加ＶＸ保你穩賺不賠',
    '加入这个团队后，我们认真整理了微小且关键的信息清单', // 跨长距离不应误拼「加微信」
  ].join('\n');

  const res = scanText(evasion, KEYWORDS_MD, RULESET);
  const jwx = res.hits.find((h) => h.word === '加微信');
  assert.ok(jwx, '应命中加微信');
  assert.equal(jwx.occurrences, 2, '只应命中前两行插字，不应跨长距离误拼第 4 行');
  assert.deepEqual(jwx.matches.map((m) => m.line), [1, 2]);

  const jvx = res.hits.find((h) => h.word === '加VX');
  assert.ok(jvx, '应命中加.V.X 与 加ＶＸ');
  assert.equal(jvx.occurrences, 2);

  const wz = res.hits.find((h) => h.word === '稳赚');
  assert.ok(wz, '繁体 穩賺 应命中 稳赚');
});

test('保留同一词全部命中行号，且单字语境词不做子串误统计', () => {
  const text = [
    '这是最好的方案之一',
    '滚动列表非常顺滑，胸有成竹',
    '再说一遍它真的不是最好的选择',
  ].join('\n');

  const res = scanText(text, KEYWORDS_MD, RULESET);
  const best = res.hits.find((h) => h.word === '最好');
  assert.ok(best);
  assert.equal(best.occurrences, 2);
  assert.deepEqual(best.matches.map((m) => m.line), [1, 3]);

  const single = res.context_bound_terms.find((c) => c.word === '滚');
  assert.ok(single);
  assert.equal(single.manual_review_only, true);
  assert.equal(single.occurrences, null);
});

test('CLI 支持直接扫单文件 + --json，也兼容目录模式（含尾斜杠）', () => {
  const dir = mkdtempSync(join(tmpdir(), 'weigui-test-'));
  try {
    const file = join(dir, 'custom.md');
    writeFileSync(file, '这是一段完全正常的技术分享，介绍本地工作流如何节省时间。\n', 'utf8');

    const jsonOut = execFileSync('node', [SCAN_SCRIPT, file, '--json'], { encoding: 'utf8' });
    const parsed = JSON.parse(jsonOut);
    assert.equal(parsed.target, 'custom.md');
    assert.equal(parsed.hit_count, 0);
    assert.equal(parsed.platform_guarantee, false);

    // 目录模式（带尾斜杠）
    const epDir = join(dir, 'ep-sample');
    const epFile = join(epDir, '01-口播稿.md');
    execFileSync('mkdir', ['-p', epDir]);
    writeFileSync(epFile, '扫码进群即可稳赚。\n', 'utf8');
    execFileSync('node', [SCAN_SCRIPT, `${epDir}/`], { encoding: 'utf8' });
    const outFile = join(epDir, '02-违规扫描.json');
    assert.ok(existsSync(outFile));
    const epRes = JSON.parse(readFileSync(outFile, 'utf8'));
    assert.equal(epRes.target, 'ep-sample');
    assert.ok(epRes.hit_count >= 3);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
