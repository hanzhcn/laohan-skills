/* laohan-sucai 本地回归：真实 sucai.mjs 入口 + 隔离合成根 + 禁网护栏（network-guard.mjs）。
 * 运行：node --test laohan-sucai/tests/sucai-local.test.mjs（PATH 上需有 ffmpeg/ffprobe）。
 * 全部媒体由 ffmpeg lavfi 合成；远程路径只用纯解析拒绝样本和合成应答，不发出任何真实请求。 */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn, spawnSync} from 'node:child_process';
import {copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, statSync, unlinkSync, utimesSync, writeFileSync} from 'node:fs';
import {createHash, randomBytes} from 'node:crypto';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const SUCAI = join(here, '..', 'scripts', 'sucai.mjs');
const GUARD = join(here, 'network-guard.mjs');
const root = mkdtempSync(join(tmpdir(), 'sucai-local-test-'));
const lib = join(root, 'lib');
mkdirSync(lib);
const ffmpeg = (...args) => spawnSync('ffmpeg', ['-v', 'error', '-y', ...args]);
const build = (target, args) => assert.equal(ffmpeg(...args, target).status, 0, '合成样本失败：' + target);
const A = join(lib, 'city night traffic.mp4');
const B = join(lib, 'ocean waves beach.mp4');
const AUDIO = join(lib, 'rain sound only.mp4');
const TEXT = join(lib, 'notes.txt');
build(A, ['-f', 'lavfi', '-i', 'testsrc=duration=1:size=320x240:rate=15', '-pix_fmt', 'yuv420p']);
build(B, ['-f', 'lavfi', '-i', 'testsrc2=duration=1:size=320x240:rate=15', '-pix_fmt', 'yuv420p']);
build(AUDIO, ['-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', '-c:a', 'aac']);
writeFileSync(TEXT, 'not a video\n');

const sha = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const text = (path) => readFileSync(path, 'utf8');
const ENV = {PATH: process.env.PATH, HOME: process.env.HOME, LANG: process.env.LANG};
const netLog = () => join(root, 'netlog-' + randomBytes(6).toString('hex') + '.jsonl');
const readNet = (file) => (existsSync(file) ? text(file).trim().split('\n').filter(Boolean).map((line) => JSON.parse(line)) : []);
let sequence = 0;
const argvFor = (args) => ['--import', GUARD, SUCAI, ...args];
const envFor = (netlog, extraEnv) => ({...ENV, SUCAI_TEST_NETLOG: netlog, ...extraEnv});
const sucai = (args, extraEnv = {}) => {
  const netlog = netLog();
  const result = spawnSync(process.execPath, argvFor(args), {encoding: 'utf8', env: envFor(netlog, extraEnv)});
  return {rc: result.status, stdout: result.stdout, stderr: result.stderr, net: readNet(netlog)};
};
const sucaiAsync = (args, extraEnv = {}) => new Promise((done) => {
  const netlog = netLog();
  const child = spawn(process.execPath, argvFor(args), {env: envFor(netlog, extraEnv)});
  let stderr = '';
  child.stderr.on('data', (chunk) => { stderr += chunk; });
  child.on('close', (rc) => done({rc, stderr, net: readNet(netlog)}));
});

const local = (id, source, extra = {}) => ({candidate_id: 'local:' + id, provider: 'local', asset_id: id, local_source_path: source, download_status: 'not_downloaded', visual_verdict: 'unreviewed', ...extra});
const remote = (provider, id, download_url, extra = {}) => ({candidate_id: provider + ':' + id, provider, asset_id: id, download_url, download_status: 'not_downloaded', visual_verdict: 'unreviewed', ...extra});
const caseRoot = (items) => {
  const out = join(mkdtempSync(join(tmpdir(), 'sucai-case-')), '10-素材', 'network');
  mkdirSync(out, {recursive: true});
  const manifest = join(out, '素材清单.json');
  writeFileSync(manifest, JSON.stringify({version: 2, items: items.map(([beat_id, candidates, extra = {}]) => (
    {beat_id, visual_need: 'test', status: 'candidate_unverified', selected_candidate_id: null, candidates, ...extra}
  ))}) + '\n');
  const name = (beat_id, candidate) => beat_id + '_' + candidate.provider + '_' + candidate.asset_id;
  const pick = (beat_id, candidate) => readJson(manifest).items.find((item) => item.beat_id === beat_id)
    .candidates.find((entry) => entry.candidate_id === candidate.candidate_id);
  const item = (beat_id) => readJson(manifest).items.find((entry) => entry.beat_id === beat_id);
  const downloadArgs = (beat_id, candidate, more = []) => ['download', '--manifest', manifest, '--beat', beat_id, '--candidate', candidate.candidate_id, ...more];
  return {
    out, manifest, pick, item,
    file: (beat_id, candidate) => join(out, 'broll-assets', 'files', name(beat_id, candidate) + '.mp4'),
    thumb: (beat_id, candidate) => join(out, 'broll-assets', 'thumbs', name(beat_id, candidate) + '.jpg'),
    download: (beat_id, candidate, more = [], env = {}) => sucai(downloadArgs(beat_id, candidate, more), env),
    downloadAsync: (beat_id, candidate, env = {}) => sucaiAsync(downloadArgs(beat_id, candidate), env),
    verify: (beat_id, candidate, verdict, reason) => sucai(['verify', '--manifest', manifest, '--beat', beat_id, '--candidate', candidate.candidate_id, '--verdict', verdict, '--reason', reason]),
  };
};
const assetsDir = (out) => join(out, 'broll-assets');
const artifacts = (out) => (existsSync(assetsDir(out)) ? readdirSync(assetsDir(out)) : []);
const assertNoStaging = (out) => assert.deepEqual(artifacts(out).filter((entry) => entry.startsWith('.')), [], '不得残留 staging');
const assertNoArtifacts = (out) => assert.deepEqual(artifacts(out), [], '失败时不得留下正式产物或临时文件');
/* 真实连接与真实解析一次都不许发生；合成模式下只允许假 https.request。 */
const assertGuarded = (result, allowSimulated = false) => {
  const real = result.net.filter((entry) => entry.call === 'socket.connect' || (!allowSimulated && entry.call !== 'https.request')
    || (allowSimulated && entry.call === 'dns.lookup' && !entry.simulated));
  assert.deepEqual(real, [], '不得有真实网络调用');
};
const assertFailed = (result, t) => {
  assert.notEqual(result.rc, 0, '失败必须非零退出：' + result.stdout + result.stderr);
  assert.match(result.stderr, /下载失败|FAIL/);
  assertNoArtifacts(t.out);
};

test('有效媒体：rc=0，正式文件与缩略图齐备，清单记 downloaded_unverified', () => {
  const candidate = local('a', A);
  const t = caseRoot([['B01', [candidate]]]);
  const result = t.download('B01', candidate);
  assert.equal(result.rc, 0, result.stderr);
  assert.equal(sha(t.file('B01', candidate)), sha(A));
  assert.ok(existsSync(t.thumb('B01', candidate)), '缩略图必须存在');
  const saved = t.pick('B01', candidate);
  assert.equal(saved.download_status, 'downloaded_unverified');
  assert.equal(saved.visual_verdict, 'unreviewed');
  assert.equal(saved.sha256, sha(A));
  assert.equal(t.item('B01').status, 'candidate_unverified');
  assertNoStaging(t.out);
  assert.ok(!existsSync(t.manifest + '.lock'), '锁必须释放');
  assertGuarded(result);
});

for (const [label, source, reason] of [
  ['缺输入', join(lib, 'missing.mp4'), /本地源文件不存在/],
  ['非媒体', TEXT, /ffprobe 失败/],
  ['音频无视频', AUDIO, /没有视频画面/],
]) {
  test(label + '：rc≠0，正式目录无产物，清单只记失败证据', () => {
    const candidate = local('a', source);
    const t = caseRoot([['B01', [candidate]]]);
    const result = t.download('B01', candidate);
    assertFailed(result, t);
    const saved = t.pick('B01', candidate);
    assert.equal(saved.download_status, 'download_failed');
    assert.match(saved.download_error, reason);
    assert.equal(saved.visual_verdict, 'unreviewed');
    assert.equal(saved.local_path, undefined);
    assert.equal(t.item('B01').status, 'candidate_unverified');
    assertGuarded(result);
  });
}

test('坏源重跑保持旧人工 SHA/文件与选中；相同 SHA 保留；同名不同 SHA 拒绝替换', () => {
  const source = join(root, 'selected-source.mp4');
  copyFileSync(A, source);
  const candidate = local('a', source);
  const t = caseRoot([['B01', [candidate]]]);
  assert.equal(t.download('B01', candidate).rc, 0);
  assert.equal(t.verify('B01', candidate, 'pass', '合成画面匹配').rc, 0);
  const reviewed = text(t.manifest);
  const reviewedMd = text(join(t.out, '素材清单.md'));
  const inode = statSync(t.file('B01', candidate)).ino;
  assert.equal(t.item('B01').status, 'visually_verified');
  assert.equal(t.item('B01').selected_candidate_id, candidate.candidate_id);
  const retained = (result) => {
    assertGuarded(result);
    assert.equal(text(t.manifest), reviewed, '清单必须逐字节保持');
    assert.equal(text(join(t.out, '素材清单.md')), reviewedMd);
    assert.equal(sha(t.file('B01', candidate)), sha(A));
    assert.equal(statSync(t.file('B01', candidate)).ino, inode);
  };
  renameSync(source, source + '.away');
  const bad = t.download('B01', candidate);
  assert.notEqual(bad.rc, 0);
  retained(bad);
  renameSync(source + '.away', source);
  const same = t.download('B01', candidate);
  assert.equal(same.rc, 0, same.stderr);
  retained(same);
  writeFileSync(source, readFileSync(B));
  const other = t.download('B01', candidate);
  assert.notEqual(other.rc, 0);
  assert.match(other.stderr, /拒绝替换/);
  retained(other);
});

test('文件丢失后遇到不同内容：拒绝替换，不发布新文件，旧结论原样保留', () => {
  const source = join(root, 'lost-source.mp4');
  copyFileSync(A, source);
  const candidate = local('a', source);
  const t = caseRoot([['B01', [candidate]]]);
  assert.equal(t.download('B01', candidate).rc, 0);
  assert.equal(t.verify('B01', candidate, 'pass', '合成画面匹配').rc, 0);
  const reviewed = t.pick('B01', candidate);
  unlinkSync(t.file('B01', candidate));
  writeFileSync(source, readFileSync(B));
  const result = t.download('B01', candidate);
  assert.notEqual(result.rc, 0);
  assert.equal(existsSync(t.file('B01', candidate)), false);
  const saved = t.pick('B01', candidate);
  for (const field of ['visual_verdict', 'verified_at', 'visual_reason', 'sha256', 'download_status']) assert.equal(saved[field], reviewed[field], field);
  assert.equal(t.item('B01').selected_candidate_id, candidate.candidate_id);
  assertGuarded(result);
});

test('坏源重跑时已登记文件缺失：失败信息指出缺失，不虚构已选记录与文件对应', () => {
  const candidate = local('a', A);
  const t = caseRoot([['B01', [candidate]]]);
  assert.equal(t.download('B01', candidate).rc, 0);
  assert.equal(t.verify('B01', candidate, 'pass', '合成画面匹配').rc, 0);
  unlinkSync(t.file('B01', candidate));
  renameSync(A, A + '.away');
  try {
    const result = t.download('B01', candidate);
    assert.notEqual(result.rc, 0);
    assert.match(result.stderr, /已登记文件缺失/);
  } finally {
    renameSync(A + '.away', A);
  }
});

test('清单无摘要但同名文件已存在且内容不同：拒绝原地替换', () => {
  const candidate = local('a', B);
  const t = caseRoot([['B01', [candidate]]]);
  mkdirSync(join(t.out, 'broll-assets', 'files'), {recursive: true});
  copyFileSync(A, t.file('B01', candidate));
  const result = t.download('B01', candidate);
  assert.notEqual(result.rc, 0);
  assert.match(result.stderr, /拒绝原地替换/);
  assert.equal(sha(t.file('B01', candidate)), sha(A));
  assert.deepEqual(artifacts(t.out), ['files']);
  assertGuarded(result);
});

test('新内容不继承旧结论：首次发布的候选一律回到 unreviewed 并撤销指向它的选中', () => {
  const candidate = local('a', B, {visual_verdict: 'pass', visual_reason: '旧结论', verified_at: '2026-01-01T00:00:00.000Z'});
  const t = caseRoot([['B01', [candidate], {selected_candidate_id: candidate.candidate_id, status: 'visually_verified'}]]);
  const result = t.download('B01', candidate);
  assert.equal(result.rc, 0, result.stderr);
  assert.equal(sha(t.file('B01', candidate)), sha(B));
  const saved = t.pick('B01', candidate);
  assert.equal(saved.visual_verdict, 'unreviewed');
  assert.equal(saved.verified_at, undefined);
  assert.equal(saved.visual_reason, undefined);
  assert.equal(saved.download_status, 'downloaded_unverified');
  assert.equal(t.item('B01').selected_candidate_id, null);
  assert.equal(t.item('B01').status, 'candidate_unverified');
  assertGuarded(result);
});

test('下载另一个候选不改变已选 beat 的 visually_verified', () => {
  const first = local('a', A);
  const second = local('b', B);
  const t = caseRoot([['B01', [first, second]]]);
  assert.equal(t.download('B01', first).rc, 0);
  assert.equal(t.verify('B01', first, 'pass', '合成画面匹配').rc, 0);
  assert.equal(t.download('B01', second).rc, 0);
  assert.equal(t.item('B01').status, 'visually_verified');
  assert.equal(t.item('B01').selected_candidate_id, first.candidate_id);
  assert.equal(t.pick('B01', second).visual_verdict, 'unreviewed');
});

test('两个 beat 并发写同一清单：两边结果都读回，锁已释放', async () => {
  const first = local('a', A);
  const second = local('b', B);
  const t = caseRoot([['B01', [first]], ['B02', [second]]]);
  const results = await Promise.all([t.downloadAsync('B01', first), t.downloadAsync('B02', second)]);
  results.forEach((result) => assertGuarded(result));
  assert.deepEqual(results.map((result) => result.rc), [0, 0], results.map((result) => result.stderr).join('\n'));
  assert.equal(t.pick('B01', first).sha256, sha(A));
  assert.equal(t.pick('B02', second).sha256, sha(B));
  assert.equal(existsSync(t.file('B01', first)) && existsSync(t.file('B02', second)), true);
  assert.ok(!existsSync(t.manifest + '.lock') && !existsSync(t.manifest + '.lock.break'));
  assert.deepEqual(artifacts(t.out).sort(), ['files', 'thumbs']);
});

test('三个进程并发（两个 beat 下载 + 一个 verify）：清单 JSON 完整且各自结果在', async () => {
  const first = local('a', A);
  const second = local('b', B);
  const t = caseRoot([['B01', [first]], ['B02', [second]]]);
  assert.equal(t.download('B01', first).rc, 0);
  const verifyArgs = ['verify', '--manifest', t.manifest, '--beat', 'B01', '--candidate', first.candidate_id, '--verdict', 'pass', '--reason', '并发复核'];
  const results = await Promise.all([t.downloadAsync('B02', second), sucaiAsync(verifyArgs)]);
  assert.deepEqual(results.map((result) => result.rc), [0, 0]);
  assert.equal(t.item('B01').selected_candidate_id, first.candidate_id);
  assert.equal(t.pick('B02', second).sha256, sha(B));
  assert.ok(!existsSync(t.manifest + '.lock'));
});

test('残留锁：持有者已退出时自动清理并继续', () => {
  const candidate = local('a', A);
  const t = caseRoot([['B01', [candidate]]]);
  const past = new Date(Date.now() - 60000);
  writeFileSync(t.manifest + '.lock', JSON.stringify({pid: 2147483647, at: past.toISOString()}) + '\n');
  writeFileSync(t.manifest + '.lock.break', JSON.stringify({pid: 2147483647}) + '\n');
  utimesSync(t.manifest + '.lock.break', past, past);
  const result = t.download('B01', candidate);
  assert.equal(result.rc, 0, result.stderr);
  assert.equal(sha(t.file('B01', candidate)), sha(A));
  assert.ok(!existsSync(t.manifest + '.lock') && !existsSync(t.manifest + '.lock.break'));
});

/* 测试进程自己就是持有者：pid 存活，到点才释放。 */
const holdLock = (lock, holdMs) => {
  writeFileSync(lock, JSON.stringify({pid: process.pid, at: new Date().toISOString()}) + '\n', {flag: 'wx'});
  return new Promise((done) => setTimeout(() => { try { unlinkSync(lock); } catch {} done(); }, holdMs));
};

test('活锁：等待持有者释放后再写，不丢结果', async () => {
  const candidate = local('a', A);
  const t = caseRoot([['B01', [candidate]]]);
  const release = holdLock(t.manifest + '.lock', 1200);
  const started = Date.now();
  const [result] = await Promise.all([t.downloadAsync('B01', candidate), release]);
  assert.equal(result.rc, 0, result.stderr);
  assert.equal(t.pick('B01', candidate).sha256, sha(A));
  assert.ok(!existsSync(t.manifest + '.lock'));
});

test('活锁等待超时：具名失败、不留产物；锁释放后重跑可恢复', async () => {
  const candidate = local('a', A);
  const t = caseRoot([['B01', [candidate]]]);
  const lock = t.manifest + '.lock';
  writeFileSync(lock, JSON.stringify({pid: process.pid}) + '\n', {flag: 'wx'});
  try {
    const blocked = await t.downloadAsync('B01', candidate, {SUCAI_LOCK_WAIT_MS: '120'});
    assert.notEqual(blocked.rc, 0);
    assert.match(blocked.stderr, /素材清单.*等待超时/);
    assertNoArtifacts(t.out);
  } finally {
    unlinkSync(lock);
  }
  const recovered = t.download('B01', candidate);
  assert.equal(recovered.rc, 0, recovered.stderr);
  assert.equal(sha(t.file('B01', candidate)), sha(A));
});

const SECRET = 'SIGNATURE-SECRET-4f1c';
const signed = (url) => url + (url.includes('?') ? '&' : '?') + 'token=' + SECRET;
const noSecret = (...parts) => assert.equal(parts.join('\n').includes(SECRET), false, '不得回显带签名的地址');
for (const [label, provider, url] of [
  ['非 URL 字符串', 'pixabay', 'not a url'],
  ['file 协议', 'pixabay', 'file:///not-a-media-input.mp4'],
  ['协议相对地址', 'pixabay', '//cdn.pixabay.com/x.mp4'],
  ['http 明文', 'pixabay', 'http://cdn.pixabay.com/x.mp4'],
  ['回环 IPv4', 'pixabay', 'https://127.0.0.1/x.mp4'],
  ['回环 IPv6', 'pixabay', 'https://[::1]/x.mp4'],
  ['私网地址', 'pixabay', 'https://10.0.0.1/x.mp4'],
  ['链路本地地址', 'pixabay', 'https://169.254.10.20/sample.mp4'],
  ['localhost', 'pixabay', 'https://localhost/x.mp4'],
  ['未核主机', 'pixabay', 'https://videos.pexels.com/x.mp4'],
  ['后缀伪装', 'pixabay', 'https://cdn.pixabay.com.evil.example/x.mp4'],
  ['用户信息', 'pixabay', 'https://user:pw@cdn.pixabay.com/x.mp4'],
  ['非默认端口', 'pixabay', 'https://cdn.pixabay.com:8443/x.mp4'],
  ['跨 provider 主机', 'pexels', 'https://cdn.pixabay.com/x.mp4'],
  ['无已核来源的 provider', 'mixkit', 'https://assets.mixkit.co/x.mp4'],
]) {
  test('远程拒绝·' + label + '：纯解析即失败，无解析、无连接、无请求', () => {
    const candidate = remote(provider, 'x', signed(url));
    const t = caseRoot([['B01', [candidate]]]);
    const result = t.download('B01', candidate);
    assertFailed(result, t);
    assert.deepEqual(result.net, []);
    assert.equal(t.pick('B01', candidate).download_status, 'download_failed');
    noSecret(result.stderr, result.stdout, t.pick('B01', candidate).download_error);
  });
}

test('远程拒绝·解析失败：不发起请求', () => {
  const candidate = remote('pixabay', 'x', signed('https://cdn.pixabay.com/video/1/a_640.mp4'));
  const t = caseRoot([['B01', [candidate]]]);
  const result = t.download('B01', candidate);
  assertFailed(result, t);
  assert.match(t.pick('B01', candidate).download_error, /解析失败/);
  assert.equal(result.net.some((entry) => entry.call !== 'dns.lookup'), false);
  noSecret(result.stderr, t.pick('B01', candidate).download_error);
});

const simulated = (t, candidate, scenario, more = []) => {
  const scenarioFile = join(root, 'scenario-' + randomBytes(4).toString('hex') + '.json');
  writeFileSync(scenarioFile, JSON.stringify(scenario));
  return t.download('B01', candidate, more, {SUCAI_TEST_SIM: '1', SUCAI_TEST_SCENARIO: scenarioFile});
};
const CDN = ['cdn.pixabay.com'];

test('远程拒绝·解析到回环地址：不发起请求', () => {
  const candidate = remote('pixabay', 'x', signed('https://cdn.pixabay.com/video/1/a_640.mp4'));
  const t = caseRoot([['B01', [candidate]]]);
  const result = simulated(t, candidate, {dns: CDN, dnsAddresses: ['127.0.0.1'], steps: [{status: 200, bodyFile: A}]});
  assertFailed(result, t);
  assert.match(t.pick('B01', candidate).download_error, /非公开地址/);
  assertGuarded(result, true);
  noSecret(result.stderr, t.pick('B01', candidate).download_error);
});

test('远程合成正常流：流式落 staging 后发布，连接带已校验地址且 TLS 保持校验，签名不回显', () => {
  const candidate = remote('pixabay', 'x', signed('https://cdn.pixabay.com/video/1/a_640.mp4'));
  const t = caseRoot([['B01', [candidate]]]);
  const result = simulated(t, candidate, {dns: CDN, steps: [{status: 200, bodyFile: A}]});
  assert.equal(result.rc, 0, result.stderr);
  assert.equal(sha(t.file('B01', candidate)), sha(A));
  assert.equal(t.pick('B01', candidate).download_status, 'downloaded_unverified');
  assert.deepEqual(result.net.map((entry) => [entry.call, entry.host]), [['dns.lookup', 'cdn.pixabay.com'], ['https.request', 'cdn.pixabay.com']]);
  const request = result.net[1];
  assert.deepEqual([request.pinned, request.ownAgent, request.tlsVerified], [true, true, true]);
  assertGuarded(result, true);
  noSecret(result.stderr, result.stdout, t.pick('B01', candidate).download_error);
});

test('远程合成·重定向到回环地址：第二跳复核失败，未向回环地址发请求', () => {
  const candidate = remote('pixabay', 'x', signed('https://cdn.pixabay.com/video/1/a_640.mp4'));
  const t = caseRoot([['B01', [candidate]]]);
  const result = simulated(t, candidate, {dns: CDN, steps: [{status: 302, headers: {location: 'https://127.0.0.1/x.mp4'}}, {status: 200, bodyFile: A}]});
  assertFailed(result, t);
  assert.match(t.pick('B01', candidate).download_error, /未发出请求|已拒绝/);
  assert.deepEqual(result.net.filter((entry) => entry.call === 'https.request').map((entry) => entry.host), ['cdn.pixabay.com']);
  assertGuarded(result, true);
});

test('远程合成·同主机重定向：逐跳复核通过后完成', () => {
  const candidate = remote('pixabay', 'x', signed('https://cdn.pixabay.com/video/1/a_640.mp4'));
  const t = caseRoot([['B01', [candidate]]]);
  const result = simulated(t, candidate, {dns: CDN, steps: [{status: 302, headers: {location: '/video/2/b_640.mp4'}}, {status: 200, bodyFile: B}]});
  assert.equal(result.rc, 0, result.stderr);
  assert.equal(sha(t.file('B01', candidate)), sha(B));
  assert.deepEqual(result.net.filter((entry) => entry.call === 'https.request').map((entry) => entry.host), ['cdn.pixabay.com', 'cdn.pixabay.com']);
  assertGuarded(result, true);
});

test('远程合成·HTTP 错误：rc≠0，不回显响应正文', () => {
  const candidate = remote('pixabay', 'x', signed('https://cdn.pixabay.com/video/1/a_640.mp4'));
  const t = caseRoot([['B01', [candidate]]]);
  const result = simulated(t, candidate, {dns: CDN, steps: [{status: 403}]});
  assertFailed(result, t);
  assert.match(t.pick('B01', candidate).download_error, /^HTTP 403$/);
  assertGuarded(result, true);
});

test('手动文件：--file 走同一条 staging 校验，可用于未核主机的手动下载', () => {
  const candidate = remote('pexels', 'x', signed('https://videos.pexels.com/video/file.mp4'));
  const t = caseRoot([['B01', [candidate]]]);
  const result = t.download('B01', candidate, ['--file', B]);
  assert.equal(result.rc, 0, result.stderr);
  assert.equal(sha(t.file('B01', candidate)), sha(B));
  assert.equal(t.pick('B01', candidate).visual_verdict, 'unreviewed');
  assert.deepEqual(result.net, []);
});

test('search 真实入口：本地库建清单，原子写入并释放锁', () => {
  const out = join(mkdtempSync(join(tmpdir(), 'sucai-search-')), '10-素材', 'network');
  const sourceFile = join(root, 'source-manifest.json');
  writeFileSync(sourceFile, JSON.stringify({broll_requests: [
    {beat_id: 'B01', source_mode: 'BROLL_STOCK', visual_need: 'city night traffic', must_not_imply: [], query_terms: ['city', 'night']},
    {beat_id: 'B02', source_mode: 'BROLL_STOCK', visual_need: 'unmatched thing', must_not_imply: []},
  ]}) + '\n');
  const result = sucai(['search', '--source', sourceFile, '--out', out, '--providers', 'local', '--local-library', lib]);
  assert.equal(result.rc, 0, result.stderr);
  const manifest = readJson(join(out, '素材清单.json'));
  assert.equal(manifest.items.length, 2);
  assert.equal(manifest.items[0].status, 'candidate_unverified');
  assert.equal(manifest.items[1].status, 'no_result');
  assert.ok(existsSync(join(out, '素材清单.md')) && existsSync(join(out, '_credits.md')));
  assert.ok(!existsSync(join(out, '素材清单.json.lock')));
  assert.deepEqual(result.net, []);
});

test('另指定资产目录后 verify 仍以清单里的真实路径读回', () => {
  const candidate = local('out', A);
  const t = caseRoot([['B01', [candidate]]]);
  const alt = join(t.out, 'transfer');
  const result = t.download('B01', candidate, ['--out', alt]);
  assert.equal(result.rc, 0, result.stderr);
  assert.equal(sha(join(t.out, t.pick('B01', candidate).local_path)), sha(A));
  assert.equal(t.verify('B01', candidate, 'pass', '已核同一视频').rc, 0);
  assert.equal(t.item('B01').selected_candidate_id, candidate.candidate_id);
});

test('搜索不能覆盖已有视觉复核结果', () => {
  const candidate = local('a', A);
  const t = caseRoot([['B01', [candidate]]]);
  assert.equal(t.download('B01', candidate).rc, 0);
  assert.equal(t.verify('B01', candidate, 'pass', '已核当前素材').rc, 0);
  const before = text(t.manifest);
  const source = join(t.out, 'source-manifest.json');
  writeFileSync(source, JSON.stringify({broll_requests: [
    {beat_id: 'B01', source_mode: 'BROLL_STOCK', visual_need: 'city traffic'},
  ]}));
  const result = sucai(['search', '--source', source, '--out', t.out, '--providers', 'local', '--local-library', lib]);
  assert.notEqual(result.rc, 0);
  assert.match(result.stderr, /已有视觉复核结果/);
  assert.equal(text(t.manifest), before);
  assert.deepEqual(result.net, []);
});

test('发布目录不能建立预览时不留下冒充产物的文件', () => {
  const candidate = local('a', A);
  const t = caseRoot([['B01', [candidate]]]);
  mkdirSync(assetsDir(t.out));
  const thumbDir = join(assetsDir(t.out), 'thumbs');
  writeFileSync(thumbDir, 'temporary file');
  const result = t.download('B01', candidate);
  assert.notEqual(result.rc, 0);
  assert.equal(existsSync(t.file('B01', candidate)), false);
  assert.equal(text(thumbDir), 'temporary file');
  assertNoStaging(t.out);
});

test('重新 verify 拒绝被换字节的媒体且保留原有选择', () => {
  const a = local('a', A);
  const b = local('b', B);
  const t = caseRoot([['B01', [a,b]]]);
  assert.equal(t.download('B01', a).rc, 0);
  assert.equal(t.download('B01', b).rc, 0);
  assert.equal(t.verify('B01', a, 'pass', '已核原素材').rc, 0);
  assert.equal(t.verify('B01', b, 'reject', '另一个材料不适合').rc, 0);
  assert.equal(t.item('B01').status, 'visually_verified');
  const before = text(t.manifest);
  copyFileSync(B, t.file('B01', a));
  const result = t.verify('B01', a, 'pass', '继续核验');
  assert.notEqual(result.rc, 0);
  assert.match(result.stderr, /与下载记录不一致/);
  assert.equal(text(t.manifest), before);
});

test('缺 ffprobe 时明确失败并清除临时文件', () => {
  const candidate = local('a', A);
  const t = caseRoot([['B01', [candidate]]]);
  const result = t.download('B01', candidate, [], {PATH: join(t.out, 'no-command-directory')});
  assertFailed(result, t);
  assert.match(result.stderr, /ffprobe 无法运行/);
  assert.equal(t.pick('B01', candidate).download_status, 'download_failed');
});

test('找不到 candidate：rc≠0，不改清单', () => {
  const candidate = local('a', A);
  const t = caseRoot([['B01', [candidate]]]);
  const before = text(t.manifest);
  const result = t.download('B02', candidate);
  assert.notEqual(result.rc, 0);
  assert.equal(text(t.manifest), before);
});

test('search 支持 --query 直搜与 --orientation portrait 无需手写 source-manifest', () => {
  const out = join(mkdtempSync(join(tmpdir(), 'sucai-direct-')), 'broll');
  const result = sucai(['search', '--query', 'city night', '--beat', 'S01', '--orientation', 'portrait', '--out', out, '--providers', 'local', '--local-library', lib]);
  assert.equal(result.rc, 0, result.stderr);
  const manifest = readJson(join(out, '素材清单.json'));
  assert.equal(manifest.orientation, 'portrait');
  assert.equal(manifest.source_manifest, null);
  assert.equal(manifest.items.length, 1);
  assert.equal(manifest.items[0].beat_id, 'S01');
  assert.equal(manifest.items[0].status, 'candidate_unverified');
});

test('--per-provider 非法值与非法 --orientation 明确报错退出', () => {
  const out = join(mkdtempSync(join(tmpdir(), 'sucai-badopt-')), 'broll');
  const r1 = sucai(['search', '--query', 'city', '--per-provider', 'abc', '--out', out, '--providers', 'local', '--local-library', lib]);
  assert.notEqual(r1.rc, 0);
  assert.match(r1.stderr, /--per-provider/);

  const r2 = sucai(['search', '--query', 'city', '--orientation', 'square', '--out', out, '--providers', 'local', '--local-library', lib]);
  assert.notEqual(r2.rc, 0);
  assert.match(r2.stderr, /--orientation/);
});

test('非 mp4 媒体（如 .mov）下载时保留原始容器扩展名，不伪装成 .mp4', () => {
  const mov = join(lib, 'clip-sample.mov');
  build(mov, ['-f', 'lavfi', '-i', 'testsrc=duration=1:size=320x240:rate=15', '-pix_fmt', 'yuv420p']);
  const candidate = local('mov1', mov);
  const t = caseRoot([['B01', [candidate]]]);
  const result = t.download('B01', candidate);
  assert.equal(result.rc, 0, result.stderr);
  const saved = t.pick('B01', candidate);
  assert.ok(saved.local_path.endsWith('.mov'), '应保留 .mov 后缀，实际: ' + saved.local_path);
  assert.ok(existsSync(join(t.out, saved.local_path)));
  assert.equal(t.verify('B01', candidate, 'pass', 'mov 画面匹配').rc, 0);
});
