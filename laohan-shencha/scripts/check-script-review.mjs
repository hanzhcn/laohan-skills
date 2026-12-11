#!/usr/bin/env node
import {createHash} from 'node:crypto';
import {existsSync, readFileSync, realpathSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

const topics = ['结构推进', '受众理解与共鸣', '模板措辞', '开头兑现'];

function oneField(text, label, separator) {
  const values = [...text.matchAll(new RegExp('^' + label + separator + '[ \\t]*(.+)$', 'gm'))];
  if (values.length !== 1) throw new Error('需要唯一字段 ' + label);
  return values[0][1].trim();
}

export function verifyScriptReview(episode) {
  const root = realpathSync(episode);
  function input(name) {
    const path = join(root, name);
    if (realpathSync(path) !== path) throw new Error('报告与稿件必须使用本期实际文件 ' + name);
    return readFileSync(path, 'utf8');
  }
  const script = input('01-口播稿.md');
  const report = input('04-深扫报告.md').replace(/\r\n/g, '\n');
  const header = /^---\n([\s\S]*?)\n---(?:\n|$)/.exec(report);
  if (!header) throw new Error('缺深扫报告 frontmatter');
  const hash = createHash('sha256').update(script).digest('hex');
  if (oneField(header[1], 'script_hash', ':') !== hash) throw new Error('深扫报告和当前稿 SHA 不一致');
  if (oneField(header[1], 'review_status', ':') !== 'CLEAR' || oneField(header[1], 'unresolved_issue_count', ':') !== '0') throw new Error('深扫报告仍有未结事项');

  const sentences = new Set();
  const spoken = script.replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, '');
  for (const line of spoken.split(/\r?\n/).map(value => value.trim())) {
    if (!line || /^#|^```/.test(line)) continue;
    sentences.add(line);
    for (const sentence of line.split(/(?<=[。！？!?])|(?<=\.)\s+/u)) {
      if (sentence.trim()) sentences.add(sentence.trim());
    }
  }
  const sections = new Map();
  let active = null;
  for (const line of report.slice(header[0].length).split('\n')) {
    if (/^#{1,2}\s/.test(line)) {
      const name = line.replace(/^##\s+/, '').trim();
      active = topics.includes(name) ? name : null;
      if (active && sections.has(active)) throw new Error('重复诊断段 ' + active);
      if (active) sections.set(active, []);
    } else if (active) sections.get(active).push(line);
  }
  for (const topic of topics) {
    if (!sections.has(topic)) throw new Error('缺诊断段 ' + topic);
    const body = sections.get(topic).join('\n');
    const quote = oneField(body, '原句', '[：:]');
    const action = oneField(body, '判断与处理', '[：:]');
    if (!sentences.has(quote)) throw new Error(topic + ' 的原句不属于当前口播稿');
    const reason = /^保留[，,]\s*(.+)$/u.exec(action)?.[1]?.trim();
    if (!reason || reason === quote || /^(?:无|无问题|通过|已核|保留|具体理由|待补|正常)[。.!！]?$/u.test(reason)) {
      throw new Error(topic + ' 尚未处理完毕或缺具体理由');
    }
  }
}

if (process.argv[1] && existsSync(process.argv[1]) && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  try {
    if (process.argv.length !== 3) throw new Error('用法：check-script-review.mjs <episode目录>');
    verifyScriptReview(process.argv[2]);
    console.log('PASS 当前稿四项审读记录与处置');
  } catch (error) {
    console.error('BLOCKED ' + error.message);
    process.exitCode = 1;
  }
}
