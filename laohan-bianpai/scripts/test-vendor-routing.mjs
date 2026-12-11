import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';
import {fileURLToPath} from 'node:url';

const bianpai = fileURLToPath(new URL('./bianpai.mjs', import.meta.url));

test('new vendor receipts require only current vendors, preserve frozen records, and publish only verified evidence', () => {
  const root = mkdtempSync(join(tmpdir(), 'vendor-routing-'));
  try {
    const scripts = join(root, 'scripts');
    const episode = join(root, 'episodes', 'new');
    const dir = join(episode, '00-编排');
    const receipt = join(dir, 'vendor-preflight.json');
    const fixture = (name, body) => writeFileSync(join(scripts, name), body);
    const run = () => spawnSync(process.execPath, [bianpai, 'vendors', '--episode', episode], {encoding: 'utf8'});
    mkdirSync(dir, {recursive: true});
    mkdirSync(scripts);
    writeFileSync(join(root, 'workflow-runtime-lock.json'), '{}\n');
    fixture('check-episode-contract.sh', 'exit 0\n');
    fixture('check-workflow-runtime.mjs', '');
    fixture('check-production-dependencies.mjs', "console.log(JSON.stringify({schema_version: 2, status: 'READY', fingerprint_sha256: 'a'.repeat(64)}));");
    fixture('verify-vendor-preflight.mjs', "import {readFileSync} from 'node:fs';\n" +
      "const path = process.argv.length === 5 && process.argv[3] === '--candidate' ? process.argv[4] : process.argv[2] + '/00-编排/vendor-preflight.json';\n" +
      "const record = JSON.parse(readFileSync(path));\n" +
      "if (record.schema_version !== 5 || !record.cheat_head_sha || !record.laohan_skills_head_sha) process.exit(1);");
    const current = 'echo LAOHAN_SKILLS=UP_TO_DATE head=' + 'b'.repeat(40) + '\n';
    const cheat = 'echo CHEAT=READY_LOCAL_AHEAD head=' + 'c'.repeat(40) + '\n';
    fixture('sync-content-vendors.sh', current);
    assert.equal(run().status, 1);
    assert.deepEqual(readdirSync(dir), []);
    const pinnedRow = (name, head, remote) => 'echo ' + name + '=READY_PINNED_LOCAL head=' + head + ' remote=' + remote + '\n';
    const local = 'c'.repeat(40);
    const remote = 'd'.repeat(40);
    const pinned = pinnedRow('CHEAT', local, remote);
    // Missing/malformed remote, same head, mixed hash formats, duplicate status, and
    // nonzero topology decisions must not result in a receipt.
    for (const invalid of [
      current + 'echo CHEAT=READY_PINNED_LOCAL head=' + local + '\n',
      current + pinnedRow('CHEAT', local, remote.slice(1)), current + pinnedRow('CHEAT', local, local),
      current + pinnedRow('CHEAT', local, remote + 'd'.repeat(24)), current + pinned + cheat,
      current + pinned + 'exit 1\n',
    ]) {
      fixture('sync-content-vendors.sh', invalid);
      assert.equal(run().status, 1);
      assert.deepEqual(readdirSync(dir), []);
    }
    const sameGate = 'test "$1" = "--new-episode" || exit 8\n';
    const localLaohan = 'b'.repeat(40);
    fixture('sync-content-vendors.sh', sameGate + pinnedRow('LAOHAN_SKILLS', localLaohan, remote) + pinned);
    let result = run();
    assert.equal(result.status, 0, result.stderr);
    const pinnedGood = readFileSync(receipt, 'utf8');
    const record = JSON.parse(pinnedGood);
    assert.equal(record.cheat_state, 'READY_PINNED_LOCAL');
    assert.equal(record.laohan_skills_state, 'READY_PINNED_LOCAL');
    assert.equal(record.cheat_head_sha, local);
    // Both states now report the same local bytes, before a script exists.
    fixture('sync-content-vendors.sh', sameGate + current + cheat);
    result = run();
    assert.equal(result.status, 0, result.stderr);
    assert.equal(readFileSync(receipt, 'utf8'), pinnedGood);
    rmSync(receipt);
    result = run();
    assert.equal(result.status, 0, result.stderr);
    const good = readFileSync(receipt, 'utf8');
    assert.equal(JSON.parse(good).schema_version, 5);
    assert.deepEqual(Object.keys(JSON.parse(good)).sort(), ['schema_version', 'status', 'source_scope', 'runtime_lock_sha256', 'checked_at', 'laohan_skills_state', 'laohan_skills_head_sha', 'cheat_state', 'cheat_head_sha', 'dependency_preflight'].sort());

    writeFileSync(join(episode, '01-口播稿.md'), '本期稿件。');
    result = run();
    assert.equal(result.status, 0, result.stderr);
    assert.equal(readFileSync(receipt, 'utf8'), good);
    fixture('sync-content-vendors.sh', current + cheat.replaceAll('cccc', 'dddd'));
    assert.match(run().stderr, /DRIFT/);
    assert.equal(readFileSync(receipt, 'utf8'), good);
    rmSync(join(episode, '01-口播稿.md'));
    fixture('verify-vendor-preflight.mjs', 'process.exit(1);');
    assert.equal(run().status, 1);
    assert.deepEqual(readdirSync(dir), ['vendor-preflight.json']);
    assert.equal(readFileSync(receipt, 'utf8'), good);
    const historical = '{"schema_version":4,"status":"READY","old_receipt":"preserve"}\n';
    writeFileSync(receipt, historical);
    result = run();
    assert.equal(result.status, 1);
    assert.match(result.stderr, /迁移/);
    assert.equal(readFileSync(receipt, 'utf8'), historical);
  } finally {
    rmSync(root, {recursive: true, force: true});
  }
});
