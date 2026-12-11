import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';
import {verifyScriptReview} from './check-script-review.mjs';

test('binds four editorial judgments to current spoken sentences', () => {
  const dir = mkdtempSync(join(tmpdir(), 'script-review-'));
  try {
    const script = '# 测试稿\n先听一下手机里的录音。\n为什么听不清？我们把两段并排试听。';
    writeFileSync(join(dir, '01-口播稿.md'), script);
    const hash = createHash('sha256').update(script).digest('hex');
    const topics = ['结构推进', '受众理解与共鸣', '模板措辞', '开头兑现'];
    const cases = [
      ['我们把两段并排试听。', '听完第一个片段再听对照，观众能听见差别。'],
      ['为什么听不清？', '从观众正在听的手机回放提问。'],
      ['我们把两段并排试听。', '这句给出了下一步的实际动作。'],
      ['先听一下手机里的录音。', '随后并排试听两段录音，兑现开场。'],
    ];
    const body = topics.map((topic, i) =>
      '## ' + topic + '\n原句：' + cases[i][0] + '\n判断与处理：保留，' + cases[i][1]).join('\n');
    const report = '---\nscript_hash: ' + hash + '\nreview_status: CLEAR\nunresolved_issue_count: 0\n---\n' + body;
    const run = (text) => {
      writeFileSync(join(dir, '04-深扫报告.md'), text);
      verifyScriptReview(dir);
    };
    run(report);
    for (const invalid of [
      report.replace(hash, '0'.repeat(64)), report.replace('issue_count: 0', 'issue_count: 1'),
      report.replace('CLEAR', 'REVISE_REQUIRED'), report.replace('## 开头兑现', '## 其他'),
      report.replace('原句：为什么听不清？', '原句：另一篇稿子。'),
      report.replace('保留，' + cases[2][1], '回②，需要交代具体动作。'),
      report.replace('保留，' + cases[1][1], '保留，具体理由'),
      report + '\n## 结构推进\n',
      report.replace('原句：先听一下手机里的录音。', '原句：测试稿'),
    ]) assert.throws(() => run(invalid));
  } finally {
    rmSync(dir, {recursive: true, force: true});
  }
});
