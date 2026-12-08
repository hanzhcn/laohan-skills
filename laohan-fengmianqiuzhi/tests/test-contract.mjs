#!/usr/bin/env node
// 秋芝封面合同回归。缺省只读本源 SKILL.md 与 references/；
// `--root <目录>` 必须显式传入才改读隔离夹具（不读环境变量），只用于确定性突变自测。
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const ownRoot=join(dirname(fileURLToPath(import.meta.url)),'..');
const argv=process.argv.slice(2);
if(argv.length&&!(argv.length===2&&argv[0]==='--root')){console.error('用法: test-contract.mjs [--root <隔离技能目录>]');process.exit(2);}
const root=argv.length?resolve(argv[1]):ownRoot;
const read=rel=>{try{return readFileSync(join(root,rel),'utf8')}catch(e){assert.fail(`cannot read ${rel} under ${root}`)}};
const skill=read('SKILL.md'),library=read('references/qiuzhi-template-library.md');
// 校验 frontmatter 的实际版本格式；生图合同通过下方行为断言保护。
const fm=skill.startsWith('---')?skill.slice(3,skill.indexOf('\n---',3)):'';
const ver=fm.match(/^version:\s*(\d+)\.(\d+)\.(\d+)\s*$/m);
assert.ok(ver,'frontmatter version must be N.N.N');
const [maj,min,pat]=[+ver[1],+ver[2],+ver[3]];
for(const token of ['QIUZHI_SINGLE_STYLE_THREE_SIZES','visual_system: QIUZHI_03KV','primary_aspect_ratio: "3:4"','required_generated_candidate_count: 1','required_physical_cover_count: 3','cover-qiuzhi-3x4','cover-qiuzhi-4x3','cover-qiuzhi-16x9','default_publish_candidate: cover-qiuzhi-3x4','image-use','gpt-image-2-codex'])assert.ok(skill.includes(token),'missing '+token);
// 生图执行器合同断言（防变异删除关键 flag/尺寸/上限）
const blockStart=skill.indexOf('### 生图执行器'),blockEnd=skill.indexOf('## 5.');
assert.ok(blockStart>=0&&blockEnd>blockStart,'executor command block missing');
const cmdBlock=skill.slice(blockStart,blockEnd);
for(const flag of ['--no-style','--codex-provider ""','-i 05-封面/reference/jeffrey-reference.jpg','--backend codex','--size 1080x1440'])assert.ok(cmdBlock.includes(flag),'cmd missing '+flag);
// 参考图边界：每期显式传当期 reference，不 pin 成 style 资产，附图只能是这一张
assert.ok(skill.includes('参考图每次显式传当期`reference/jeffrey-reference.jpg`，不pin成style资产'),'per-episode reference boundary missing');
assert.ok(skill.includes('人物参考必须只有当期reference这一张，出现dropped refs或意外附图立即停止'),'foreign-ref guard missing');
for(const size of ['1080×1440','1440×1080','1920×1080'])assert.ok(skill.includes(size),'hard size missing '+size);
assert.ok(skill.includes('每个尺寸最多重采2次'),'re-sample cap missing');
assert.ok(skill.includes('比例偏差≤0.1%'),'ratio tolerance missing');
// 有限重试（1.21.2+ 现行措辞）：429 不循环、超时只重试一次、未知结果与重采共用上限、不得清零、修复与重采共同计数
assert.ok(skill.includes('429/额度类错误不循环重试，如实报错停下'),'429 no-loop missing');
assert.ok(skill.includes('调`--timeout`/`--stall-timeout`后重试一次'),'stall/timeout single retry missing');
assert.ok(skill.includes('与prompt重采共用每尺寸2次上限'),'retry-cap sharing missing');
assert.ok(skill.includes('不得把已出图但不满意、429、未知超时或换模型当工具故障清零'),'cap-reset carve-out missing');
assert.ok(skill.includes('每尺寸完整图仍最多初图加2次重采'),'per-size cap invariant missing');
assert.ok(skill.includes('与原整图最多两次重采共同计数'),'repair/re-sample shared cap missing');
assert.ok(skill.includes('C2PA/caBX不可见来源标记'),'invisible-provenance carve-out missing');
for(const old of ['cover-qiuzhi-9x16','cover-01-qiuzhi-9x16','cover-02-qiuzhi-9x16','cover-03-qiuzhi-9x16','QIUZHI_THREE_RANKED_DIRECT_COVERS','01 → 02 → 03'])assert.ok(!skill.includes(old),'obsolete '+old);
assert.match(library,/只选择1个模板/);assert.doesNotMatch(library,/选择3个不同模板族/);
for(const scenario of [
 {name:'教程目标样本',conflict:'教程、步骤、怎么做',expected:'教学操作'},
 {name:'风险held-out',conflict:'风险、淘汰、骗局、危机',expected:'调查危机'},
 {name:'新品held-out',conflict:'新品、重大发布、首次出现',expected:'发布展示'},
])assert.ok(library.includes(`| ${scenario.conflict} | ${scenario.expected} |`),scenario.name+' semantic route missing');
console.log(`PASS qiuzhi v${maj}.${min}.${pat} single 03KV concept + exactly three sizes; per-episode reference, bounded retry (429 no-loop, shared per-size cap) retained; obsolete ranks/master absent; two held-out conflict routes retained`);
