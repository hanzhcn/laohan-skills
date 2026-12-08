#!/usr/bin/env node
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {tmpdir} from 'node:os';

const bianpai = resolve(dirname(new URL(import.meta.url).pathname), 'bianpai.mjs');
// 现行合法入口：显式 LAOHAN_VIDEO_PROJECT，或 cwd 就是视频项目根（从 laohanvideo 根目录运行）；缺项目根时给准确退出原因
const videoProject = resolve(process.env.LAOHAN_VIDEO_PROJECT || process.cwd());
const realMediaWorkflow = join(videoProject, 'scripts/real-media-workflow.mjs');
const requiredVideoFiles = ['scripts/real-media-workflow.mjs', 'scripts/fixtures/topic-research.mjs', 'scripts/fixtures/creation-handoff.mjs'];
const missingVideoFiles = requiredVideoFiles.filter((relative) => !existsSync(join(videoProject, relative)));
if (missingVideoFiles.length) {
  console.error(`本测试需要真实视频项目根（材料门 verify 与现行选题合成夹具）：${videoProject} 缺 ${missingVideoFiles.join('、')}；请设置 LAOHAN_VIDEO_PROJECT 或从视频项目根目录运行`);
  process.exit(2);
}
const testRoot = mkdtempSync(join(tmpdir(), 'laohan-bianpai-v51-'));
const episode = join(testRoot, 'episodes/imported');
const write = (path, value) => { mkdirSync(dirname(path), {recursive: true}); writeFileSync(path, value); };
const json = (path, value) => write(path, JSON.stringify(value, null, 2) + '\n');
const sha = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');
const runEpisode = (targetEpisode, ...args) => spawnSync(process.execPath, [bianpai, ...args, '--episode', targetEpisode], {encoding: 'utf8'});
const run = (...args) => runEpisode(episode, ...args);
const promptEntries = [
  ['00-controller', '00-全自动编排控制器.md', 'NO_NEW_TASK'],
  ['01-topic-creation', '01-新期选题与创作.md', 'MUST_CREATE'],
  ['02-content-review', '02-内容终审与定稿.md', 'MUST_CREATE'],
  ['03-cover', '03-封面制作.md', 'MUST_CREATE'],
  ['04-director-draft', '04-导演初稿.md', 'MUST_CREATE'],
  ['05-director-final', '05-导演终审.md', 'MUST_CREATE'],
  ['06-edit-prep', '06-原片剪辑与制作准备.md', 'MUST_CREATE'],
  ['07-network', '07-网络素材.md', 'CONDITIONAL_CREATE'],
  ['08-local-capture', '08-本机录屏.md', 'CONDITIONAL_CREATE'],
  ['09-candidate', '09-成片candidate制作.md', 'MUST_CREATE'],
  ['10-finalize', '10-candidate验收与本地完结.md', 'MUST_CREATE'],
  ['11-publish', '11-四平台发布.md', 'MUST_CREATE'],
  ['12-retro', '12-数据与复盘.md', 'NO_NEW_TASK'],
];
const sourceManifest = ({network = false, capture = false} = {}) => ({
  schema_version: 1,
  source_entries: [],
  broll_requests: network ? [{request_id: 'network-001', beat_id: 'B01', source_mode: 'BROLL_STOCK', required: true, visual_need: '真实产品画面', start_s: 0, end_s: 2, must_not_imply: []}] : [],
  capture_requests: capture ? [{request_id: 'capture-001', beat_id: 'B02', source_mode: 'LOCAL_CAPTURE', required: true, capture_kind: 'PUBLIC_BROWSER_VIEWPORT', visual_need: '本机演示', start_s: 2, end_s: 4, must_not_imply: []}] : [],
});
const mediaStatus = (manifest, network, capture, {emptyTasks = false} = {}) => {
  const source = JSON.parse(readFileSync(manifest, 'utf8'));
  const episodeRoot = resolve(dirname(manifest), '..');
  const networkRequests = [...source.broll_requests, ...source.source_entries.filter((entry) => ['PROOF_PUBLIC', 'PROOF_USER'].includes(entry.source_mode))];
  const task = (request, kind, state) => {
    const outputRoot = kind === 'NETWORK_MATERIAL' ? 'network' : 'local-capture';
    const assetRelative = `10-素材/${outputRoot}/${request.request_id}/asset.mp4`;
    const previewRelative = `10-素材/${outputRoot}/${request.request_id}/preview.jpg`;
    const asset = join(episodeRoot, assetRelative);
    const preview = join(episodeRoot, previewRelative);
    if (state === 'COMPLETED') {
      write(asset, `asset-${request.request_id}`);
      write(preview, `preview-${request.request_id}`);
    }
    return {
      request_id: request.request_id,
      beat_id: request.beat_id,
      kind,
      source_mode: request.source_mode,
      required: request.required,
      visual_need: request.visual_need,
      start_s: request.start_s,
      end_s: request.end_s,
      must_not_imply: request.must_not_imply,
      ...(request.capture_kind ? {capture_kind: request.capture_kind} : {}),
      status: state,
      review_verdict: state === 'COMPLETED' ? 'PASS' : undefined,
      handoff: state === 'COMPLETED' ? {episode_path: assetRelative, absolute_path: asset, sha256: sha(asset), preview_episode_path: previewRelative, preview_absolute_path: preview, preview_sha256: sha(preview)} : undefined,
    };
  };
  return {
    schema_version: 1,
    source_manifest_sha256: sha(manifest),
    network: {state: network, tasks: emptyTasks ? [] : networkRequests.map((request) => task(request, 'NETWORK_MATERIAL', network))},
    local_capture: {state: capture, tasks: emptyTasks ? [] : source.capture_requests.map((request) => task(request, 'LOCAL_CAPTURE', capture))},
  };
};
const promptManifest = () => ({
  schema_version: 1,
  executable_prompt_count: promptEntries.length,
  prompts: promptEntries.map(([id, promptFile, window_rule]) => ({id, file: promptFile, window_rule}))
});

const {writeResearchFixture, refreshSelectionReviews} = await import(pathToFileURL(join(videoProject, 'scripts/fixtures/topic-research.mjs')).href);
const {refreshMaterialReview} = await import(pathToFileURL(join(videoProject, 'scripts/fixtures/creation-handoff.mjs')).href);
const checkerStub = (workflow) => `#!/usr/bin/env bash
if [ "$2" = "accepted-final" ]; then exit 1; fi
if [ "$2" = "materials" ]; then
  node "${workflow}" verify --episode "$1"
  exit $?
fi
echo "PASS $2"
`;
const section = (name) => console.log(`SECTION PASS ${name}`);
try {
  write(join(testRoot, 'scripts/check-episode-contract.sh'), checkerStub(realMediaWorkflow));
  write(join(testRoot, 'scripts/check-workflow-runtime.mjs'), 'console.log("PASS runtime");\n');
  write(join(testRoot, 'scripts/verify-vendor-preflight.mjs'), 'console.log("PASS vendor preflight");\n');
  write(join(testRoot, 'scripts/check-production-dependencies.mjs'), 'console.log("{}");\n');
  write(join(testRoot, 'scripts/sync-content-vendors.sh'), '#!/usr/bin/env bash\nexit 0\n');
  chmodSync(join(testRoot, 'scripts/check-episode-contract.sh'), 0o755);
  chmodSync(join(testRoot, 'scripts/sync-content-vendors.sh'), 0o755);
  write(join(testRoot, 'workflow-runtime-lock.json'), '{}\n');
  for (const [, promptFile] of promptEntries) write(join(testRoot, 'docs/固定提示词', promptFile), '# fixture prompt\n');
  const promptManifestPath = join(testRoot, 'docs/固定提示词/manifest.json');
  json(promptManifestPath, promptManifest());

  const commentEpisode = join(testRoot, 'episodes/comment-source');
  json(join(commentEpisode, '00-编排/vendor-preflight.json'), {});
  const commentPath = join(commentEpisode, '14-评论/comments.jsonl');
  write(join(commentEpisode, '14-评论/insights.md'), '评论数据状态: AVAILABLE\n');
  json(join(commentEpisode, '12-发布/publish-record.json'), {aweme_id: 'fixture-video'});
  const checkCommentSource = (source) => {
    write(commentPath, JSON.stringify({
      platform: 'douyin', aweme_id: 'fixture-video', captured_at: new Date().toISOString(),
      source, text: '合成评论样本', likes: 0,
    }) + '\n');
    const result = runEpisode(commentEpisode, 'status');
    assert.equal(result.status, 0, result.stderr + result.stdout);
    return result.stdout.split('\n').find((line) => line.startsWith('- [ ] ⑭')) || result.stdout;
  };
  for (const source of ['tikhub', 'manual', 'douyin-session']) {
    assert.match(checkCommentSource(source), /缺 cheat-retro 交接证据/);
  }
  for (const source of [null, 'unregistered']) {
    assert.match(checkCommentSource(source), /登记来源/);
  }
  section('comments: live entry recognizes approved and historical provenance');

  // ①选题：现行 schema 4 五步法合同复用视频项目共享合成夹具 scripts/fixtures/topic-research.mjs；历史 schema 3 沿用原样本
  const contentGateEpisode = join(testRoot, 'episodes/standard-content-gates');
  const contentGateNow = new Date().toISOString();
  json(join(contentGateEpisode, 'episode-config.json'), {schema_version: 1, workflow_mode: 'AUTONOMOUS_RUN', renderer_mode: 'CODEX_DIRECT'});
  const executorLockPath = join(contentGateEpisode, '00-编排/executor-lock.json');
  const contentExecutors = (chuangzuoVersion) => json(executorLockPath, {selected_executors: [{node: '1', id: 'laohan-xuanti', version: '3.1.0'}, {node: '2', id: 'laohan-chuangzuo', version: chuangzuoVersion}]});
  contentExecutors('3.1.0');
  write(join(contentGateEpisode, '00-编排/vendor-preflight.json'), '{}\n');
  const candidatesPath = join(contentGateEpisode, '00-选题-candidates.json');
  const topicPath = join(contentGateEpisode, '00-选题.json');
  const vetoPath = join(contentGateEpisode, '00-选题-Jeffrey否决.json');
  const healthPath = join(contentGateEpisode, '00-选题-source-health.json');
  const interviewPath = join(contentGateEpisode, '02-创作工作稿/反向采访.json');
  const topicNext = () => {
    const result = runEpisode(contentGateEpisode, 'next');
    assert.equal(result.status, 0, result.stderr || result.stdout);
    return result.stdout;
  };
  const topicStatus = () => {
    const result = runEpisode(contentGateEpisode, 'status');
    assert.equal(result.status, 0, result.stderr || result.stdout);
    return result.stdout;
  };
  // 候选文件任何改写后同步 source-health 的结果 SHA，让负例落在目标业务门而不是无关的 SHA 绑定门
  const rebindCandidates = () => {
    const health = JSON.parse(readFileSync(healthPath, 'utf8'));
    for (const row of health.sources) if (row.result_file === '00-选题-candidates.json') row.result_sha256 = sha(candidatesPath);
    json(healthPath, health);
  };
  // 共享夹具的正式定题不含“不做理由”；补齐后才是编排器认可的完整 schema 4 最终选题
  const writeFormalTopic = (fixture) => {
    fixture.topic.not_do_reason = '夹具只解释判断顺序，不做工具清单';
    json(topicPath, fixture.topic);
  };
  const staysInTopic = (output) => {
    assert.match(output, /prompt_id: 01-topic-creation/);
    assert.doesNotMatch(output, /prompt_id: 02-content-review/);
  };
  const routesToWriting = (output) => {
    assert.match(output, /^# 下一步：②写稿/m);
    assert.match(output, /^AUTO_CONTINUE_REQUIRED$/m);
    assert.match(output, /prompt_id: 02-content-review/);
    assert.doesNotMatch(output, /BLOCKED|WAITING_FOR_JEFFREY|TOPIC_RESCAN/);
  };

  // 未研究：无候选无选题，①未完成并回到 01 任务
  const noResearch = topicNext();
  assert.match(noResearch, /^# 下一步：①选题决策/m);
  staysInTopic(noResearch);
  assert.match(topicStatus(), /- \[ \] ①选题决策 .*①必须同时有非空 00-选题\.md 与 00-选题\.json/);

  // 合法短名单但没有最终题：校验器固定首行 AWAITING_TOPIC_SELECTION 表示等待正式定题，属于计划内①继续；不是合同违约，也不带②的自动跨段标志
  writeResearchFixture(contentGateEpisode, testRoot);
  const noFinalTopic = topicNext();
  assert.match(noFinalTopic, /^# 当前阶段：AWAITING_TOPIC_SELECTION$/m);
  assert.match(noFinalTopic, /^planned_iteration: true$/m);
  assert.match(noFinalTopic, /^blocked: false$/m);
  assert.match(noFinalTopic, /^- AWAITING_TOPIC_SELECTION topic contract: 短名单审查不是正式①完成；必须有唯一AUTO_SELECTED及最终选题$/m);
  staysInTopic(noFinalTopic);
  assert.doesNotMatch(noFinalTopic, /AUTO_CONTINUE|TOPIC_RESCAN|TOPIC_CONTRACT_BLOCKED|BLOCKED/);
  const awaitingStatus = topicStatus();
  assert.match(awaitingStatus, /^- \[ \] ①选题决策 .* · AWAITING_TOPIC_SELECTION topic contract: 短名单审查不是正式①完成；必须有唯一AUTO_SELECTED及最终选题$/m);
  assert.match(awaitingStatus, /^AWAITING_TOPIC_SELECTION planned_iteration=true blocked=false$/m);
  assert.match(awaitingStatus, /当前唯一下一步：①选题决策/);
  assert.doesNotMatch(awaitingStatus, /AUTO_CONTINUE|TOPIC_RESCAN|TOPIC_CONTRACT_BLOCKED/);
  // 计划内等待仍不是①完成：check --require final 继续非零，不放行
  const awaitingCheck = runEpisode(contentGateEpisode, 'check', '--require', 'final');
  assert.notEqual(awaitingCheck.status, 0);
  assert.match(awaitingCheck.stdout + awaitingCheck.stderr, /^FAIL /m);

  // 冒充反例一：先写了最终选题文件却没有唯一 AUTO_SELECTED，定题链路不完整；仍是硬阻断，不算计划内等待，更不写稿
  json(topicPath, {schema_version: 4, selected_candidate_id: 'C1'});
  const prematureTopic = topicNext();
  assert.match(prematureTopic, /^# 当前阶段：TOPIC_CONTRACT_BLOCKED/m);
  assert.match(prematureTopic, /^blocked: true$/m);
  assert.match(prematureTopic, /TOPIC_CONTRACT_BLOCKED：BLOCKED topic contract: 存在最终选题但没有AUTO_SELECTED候选，定题链路不完整/);
  staysInTopic(prematureTopic);
  assert.doesNotMatch(prematureTopic, /^# 当前阶段：AWAITING_TOPIC_SELECTION/m);
  assert.doesNotMatch(prematureTopic, /planned_iteration: true/);
  assert.match(topicStatus(), /^TOPIC_CONTRACT_BLOCKED blocked=true$/m);
  rmSync(topicPath);

  // 真正的合同违约：候选缺假阳性过滤，必须因该原因被挡在①
  const malformedFixture = writeResearchFixture(contentGateEpisode, testRoot);
  delete malformedFixture.candidates.candidates[0].false_positive_filter;
  // 冒充反例二：坏档同时把校验器标志整行写进任意 reason，不得因此取得计划内状态
  malformedFixture.candidates.screening_summary.longlist[0].reason = 'AWAITING_TOPIC_SELECTION topic contract: 短名单审查不是正式①完成；必须有唯一AUTO_SELECTED及最终选题';
  json(candidatesPath, malformedFixture.candidates);
  rebindCandidates();
  const malformedInitial = topicNext();
  assert.match(malformedInitial, /^# 当前阶段：TOPIC_CONTRACT_BLOCKED/m);
  assert.match(malformedInitial, /TOPIC_CONTRACT_BLOCKED：BLOCKED topic contract: 每个候选必须完成假阳性过滤：名人\/大事件、争议、定位无关、纯新闻四项逐项布尔判定加理由/);
  staysInTopic(malformedInitial);
  assert.doesNotMatch(malformedInitial, /AUTO_CONTINUE_REQUIRED|AWAITING_TOPIC_SELECTION|TOPIC_RESCAN_REQUIRED/);

  // AI 明确定题：唯一 AUTO_SELECTED + 最终选题，①完成并路由②写稿
  writeFormalTopic(writeResearchFixture(contentGateEpisode, testRoot, true));
  routesToWriting(topicNext());
  const selectedStatus = topicStatus();
  assert.match(selectedStatus, /- \[x\] ①选题决策 .*五步法选题已绑定数据层信号、假阳性过滤、单期\/系列判定、冲突角度、收藏价值与AI自主定题理由/);
  assert.match(selectedStatus, /当前唯一下一步：②写稿/);

  // Jeffrey 否决当前定题：保留否决记录回①重扫，是计划内迭代而非合同违约
  const veto = {schema_version: 1, vetoed_by: 'Jeffrey', vetoed_at: contentGateNow, candidates_sha256: sha(candidatesPath), selected_candidate_id: 'C1', selected_candidate_title: '候选一', veto_reason: '角度不够锋利'};
  json(vetoPath, veto);
  const rescanRequired = topicNext();
  assert.match(rescanRequired, /^# 当前阶段：TOPIC_RESCAN_REQUIRED/m);
  assert.match(rescanRequired, /TOPIC_RESCAN_REQUIRED topic contract: Jeffrey已否决当前选题；保留否决记录并按原因重扫，不得进入②/);
  assert.match(rescanRequired, /^planned_iteration: true/m);
  staysInTopic(rescanRequired);
  assert.doesNotMatch(rescanRequired, /AUTO_CONTINUE_REQUIRED|TOPIC_CONTRACT_BLOCKED/);

  // 重扫保留否决历史却再次自动选中已否决的同题：必须继续重扫
  const rescanFixture = writeResearchFixture(contentGateEpisode, testRoot, true);
  rescanFixture.candidates.screening_summary.rejection_history = [{candidates_sha256: veto.candidates_sha256, vetoed_at: veto.vetoed_at, veto_reason: veto.veto_reason, selected_candidate_id: veto.selected_candidate_id}];
  json(candidatesPath, rescanFixture.candidates);
  writeFormalTopic(rescanFixture);
  rebindCandidates();
  const vetoedTitleReselected = topicNext();
  assert.match(vetoedTitleReselected, /^# 当前阶段：TOPIC_RESCAN_REQUIRED/m);
  assert.match(vetoedTitleReselected, /TOPIC_RESCAN_REQUIRED topic contract: 不得重复自动选中Jeffrey已否决的同题/);
  staysInTopic(vetoedTitleReselected);
  assert.doesNotMatch(vetoedTitleReselected, /AUTO_CONTINUE_REQUIRED|TOPIC_CONTRACT_BLOCKED/);

  // 重扫换角度并保留否决源记录与历史：重新定题后回到②写稿
  const reselected = rescanFixture.candidates.candidates[0];
  reselected.title = '重扫后：先验收再采纳';
  refreshMaterialReview(testRoot, reselected);
  Object.assign(rescanFixture.topic, {title: reselected.title, creation_handoff: structuredClone(reselected.creation_handoff), material_review: structuredClone(reselected.material_review)});
  refreshSelectionReviews(rescanFixture, testRoot, contentGateEpisode);
  json(candidatesPath, rescanFixture.candidates);
  writeFormalTopic(rescanFixture);
  rebindCandidates();
  routesToWriting(topicNext());

  // 历史合同回归：候选与选题整体降级回schema 3+Jeffrey筛选，验证旧episode合同仍然生效
  rmSync(vetoPath);
  const schema4Topic = JSON.parse(readFileSync(topicPath, 'utf8'));
  const schema3Topic = {schema_version: 3, selected_candidate_id: schema4Topic.selected_candidate_id, audience: schema4Topic.audience, thesis: schema4Topic.thesis, evidence: schema4Topic.evidence, experiment: schema4Topic.experiment, not_do_reason: schema4Topic.not_do_reason};
  json(topicPath, schema3Topic);
  const legacyCandidates = structuredClone(rescanFixture.candidates);
  legacyCandidates.schema_version = 3;
  for (const item of legacyCandidates.candidates) {
    delete item.false_positive_filter;
    delete item.topic_kind;
    delete item.packaging_assessment;
  }
  legacyCandidates.candidates[0].disposition = 'SELECTED';
  json(candidatesPath, legacyCandidates);
  json(join(contentGateEpisode, '00-选题-Jeffrey筛选.json'), {schema_version: 1, status: 'ACCEPTED', authorized_by: 'Jeffrey', accepted_at: contentGateNow, candidates_sha256: sha(candidatesPath), selected_candidate_id: 'C1', first_reaction: '想反驳收藏工具的人', challenge_or_addition: '真正问题是没有闭环', firsthand_detail: '我亲自收敛过多个AI工具', would_say_without_heat: true});
  contentExecutors('3.0.0');
  const legacyInterview = {schema_version: 1, status: 'COMPLETED', selected_candidate_id: 'C1', topic_sha256: sha(topicPath), coverage: ['TRUE_SCENE', 'EMOTION_TURN', 'DISTINCTIVE_JUDGMENT', 'VIEWER_ACTION'], exchanges: Array.from({length: 6}, (_, index) => ({question: `问题${index + 1}`, answer: `回答${index + 1}`, follow_up_basis: `基于回答${index + 1}`})), completed_at: contentGateNow};
  json(interviewPath, legacyInterview);
  const legacyContinue = topicNext();
  assert.match(legacyContinue, /^# 下一步：②写稿/m);
  assert.match(legacyContinue, /^AUTO_CONTINUE_REQUIRED$/m);
  assert.match(legacyContinue, /prompt_id: 02-content-review/);
  assert.doesNotMatch(legacyContinue, /WAITING_FOR_JEFFREY_INTERVIEW|BLOCKED/);

  contentExecutors('3.1.0');
  json(interviewPath, {schema_version: 1, status: 'IN_PROGRESS', selected_candidate_id: 'C1', topic_sha256: sha(topicPath), coverage: ['TRUE_SCENE'], exchanges: [{question: '第一次遇到是什么时候？', answer: '收藏很多工具却没完成工作。', follow_up_basis: '继续追问情绪转折'}]});
  const interviewWaiting = topicNext();
  assert.match(interviewWaiting, /^# 当前阶段：WAITING_FOR_JEFFREY_INTERVIEW/m);
  assert.match(interviewWaiting, /WAITING_FOR_JEFFREY_INTERVIEW：反向采访已开始，但真实场景、情绪转折、独特判断和观众行动尚未全部形成可追溯材料/);
  assert.match(interviewWaiting, /prompt_id: 02-content-review/);
  assert.doesNotMatch(interviewWaiting, /AUTO_CONTINUE_REQUIRED/);

  const completeInterview = {schema_version: 1, status: 'COMPLETED', selected_candidate_id: 'C1', topic_sha256: sha(topicPath), coverage: ['TRUE_SCENE', 'EMOTION_TURN', 'DISTINCTIVE_JUDGMENT', 'VIEWER_ACTION'], exchanges: Array.from({length: 4}, (_, index) => ({question: `问题${index + 1}`, answer: `回答${index + 1}`, follow_up_basis: `基于回答${index + 1}`})), completion_evidence: {TRUE_SCENE: {exchange_indexes: [1], summary: '具体场景'}, EMOTION_TURN: {exchange_indexes: [2], summary: '情绪转折'}, DISTINCTIVE_JUDGMENT: {exchange_indexes: [3], summary: '独特判断'}, VIEWER_ACTION: {exchange_indexes: [4], summary: '观众行动'}}, remaining_gaps: [], completion_reason: '四类材料完整', completed_at: contentGateNow};
  json(interviewPath, completeInterview);
  write(join(contentGateEpisode, '02-创作工作稿/大纲.md'), '# 大纲\n');
  const outlineWaiting = topicNext();
  assert.match(outlineWaiting, /^# 当前阶段：WAITING_FOR_JEFFREY_OUTLINE_APPROVAL/m);
  assert.match(outlineWaiting, /WAITING_FOR_JEFFREY_OUTLINE_APPROVAL：采访已形成大纲，等待Jeffrey确认后才能写全文和设计钩子/);
  assert.match(outlineWaiting, /prompt_id: 02-content-review/);
  assert.doesNotMatch(outlineWaiting, /AUTO_CONTINUE_REQUIRED/);
  section('topic: schema4 no-research / no-final-topic / malformed / selected / veto / rescan + schema3 three waits');
  write(join(episode, '01-口播稿.md'), '# 最终稿\n');
  write(join(episode, '06-拍摄素材/raw.mp4'), 'raw');
  const now = new Date().toISOString();
  const inputRecordPath = join(episode, '00-编排/user-provided-inputs.json');
  json(inputRecordPath, {
    schema_version: 1,
    mode: 'USER_PROVIDED_FINAL_SCRIPT_AND_RAW',
    episode: 'imported',
    authorized_by: 'Jeffrey',
    authorization_note: '最终稿和原片已附上，封面延后',
    registered_at: now,
    script: {episode_path: '01-口播稿.md', sha256: sha(join(episode, '01-口播稿.md'))},
    raw: {episode_path: '06-拍摄素材/raw.mp4', sha256: sha(join(episode, '06-拍摄素材/raw.mp4'))}
  });
  json(join(episode, 'episode-config.json'), {
    workflow_mode: 'AUTONOMOUS_RUN',
    renderer_mode: 'CODEX_DIRECT',
    episode_entry_contract: {mode: 'USER_PROVIDED_FINAL_SCRIPT_AND_RAW', record_path: '00-编排/user-provided-inputs.json', record_sha256: sha(inputRecordPath)},
    cover_schedule: {mode: 'DEFERRED_UNTIL_CANDIDATE_SELECTION', authorized_by: 'Jeffrey', authorized_at: now, authorization_note: '最终稿和原片已附上，封面延后'},
    real_media_contract: {
      schema_version: 1,
      network_executor: 'network-material-mvp',
      capture_executor: 'local-capture-mvp',
      workflow_adapter: 'real-media-workflow',
      network_output_root: '10-素材/network',
      capture_output_root: '10-素材/local-capture',
      status_path: '10-素材/real-media-status.json',
      required_failure_routes: ['NEEDS_USER_ACTION', 'NEEDS_REPLAN']
    }
  });
  write(join(episode, '00-编排/vendor-preflight.json'), '{}\n');

  const initial = run('next');
  if (initial.status !== 0 || !initial.stdout.includes('D1V5.1导演初稿')) throw new Error(initial.stderr || initial.stdout || '用户输入入口未路由导演初稿');

  write(join(episode, '09-导演/director-state.md'), '# V5\nmethod: V5\nworkflow_revision: V5.1\ndirector_draft: COMPLETED\ndirector_review: PENDING\nstatus: WAITING_FOR_FOOTAGE\n\n## 最终导演复审\ndirector_review: PENDING\n');
  const review = run('next');
  if (review.status !== 0 || !review.stdout.includes('D2V5.1最终导演复审')) throw new Error(review.stderr || review.stdout || '导演初稿后未路由最终复审');

  write(join(episode, '09-导演/director-state.md'), '# V5\nmethod: V5\nworkflow_revision: V5.1\ndirector_draft: COMPLETED\ndirector_review: COMPLETED\nstatus: WAITING_FOR_FOOTAGE\n\n## 最终导演复审\ndirector_review: COMPLETED\n');
  const shooting = run('next');
  if (shooting.status !== 0 || !shooting.stdout.includes('⑦拍摄') || !shooting.stdout.includes('WAITING_FOR_JEFFREY_SHOOTING')) throw new Error(shooting.stderr || shooting.stdout || '导演终审后未路由⑦');

  const status = run('status');
  if (status.status !== 0 || !status.stdout.includes('- [~] ①') || !status.stdout.includes('用户输入替代态') || !status.stdout.includes('- [x] D2')) throw new Error(status.stderr || status.stdout || '状态未正确显示用户输入替代态和导演终审');

  const projectReference = join(testRoot, 'assets/identity/jeffrey-cover-reference.jpg');
  const episodeReference = join(episode, '05-封面/reference/jeffrey-reference.jpg');
  write(projectReference, 'jeffrey-reference');
  write(episodeReference, 'jeffrey-reference');
  const coverConfig = JSON.parse(readFileSync(join(episode, 'episode-config.json'), 'utf8'));
  coverConfig.cover_schedule = {mode: 'REQUIRED_BEFORE_SHOOTING', authorized_by: null, authorized_at: null, authorization_note: null};
  coverConfig.cover_identity_contract = {reference_mode: 'REQUIRED', project_asset: 'assets/identity/jeffrey-cover-reference.jpg', episode_asset: '05-封面/reference/jeffrey-reference.jpg', reference_sha256: sha(projectReference)};
  json(join(episode, 'episode-config.json'), coverConfig);
  write(join(episode, '05-封面/cover-prompts.md'), `---\nscript_hash: ${sha(join(episode, '01-口播稿.md'))}\nprompt_executor: cover-prompt-strategy\nimage_provider: fixture\nreference_mode: REQUIRED\nreference_asset: reference/jeffrey-reference.jpg\nreference_sha256: ${sha(projectReference)}\nstrategy: QIUZHI_SINGLE_STYLE_THREE_SIZES\nvisual_system: QIUZHI_03KV\nprimary_aspect_ratio: "3:4"\nrequired_generated_candidate_count: 1\nrequired_physical_cover_count: 3\nrequired_logical_cover_usage_count: 7\ndefault_publish_candidate: cover-qiuzhi-3x4\n---\n\n## 唯一方案｜秋芝03KV\n- 模板族：教学操作\n- 模板：S40 法师与魔法书\n`);
  const missingPlatformCovers = run('status');
  if (missingPlatformCovers.status !== 0 || !missingPlatformCovers.stdout.includes('缺秋芝同方案真实尺寸封面') || missingPlatformCovers.stdout.includes('- [x] ⑥')) throw new Error(missingPlatformCovers.stderr || missingPlatformCovers.stdout || '单方案声明后⑥必须等待3张真实尺寸封面');
  const platformCoverFixtures = [
    ['cover-qiuzhi-3x4.png', '180x240'],
    ['cover-qiuzhi-4x3.png', '240x180'],
    ['cover-qiuzhi-16x9.png', '320x180'],
  ];
  for (const [name, size] of platformCoverFixtures) execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', `color=c=blue:s=${size}`, '-frames:v', '1', join(episode, '05-封面', name)]);
  const undersizedPlatformCovers = run('status');
  if (undersizedPlatformCovers.status !== 0 || !undersizedPlatformCovers.stdout.includes('必须是1080×1440') || undersizedPlatformCovers.stdout.includes('- [x] ⑥')) throw new Error(undersizedPlatformCovers.stderr || undersizedPlatformCovers.stdout || '同宽高比低分辨率图片不能冒充平台真实尺寸封面');
  const exactPlatformCoverFixtures = [
    ['cover-qiuzhi-3x4.png', '1080x1440'],
    ['cover-qiuzhi-4x3.png', '1440x1080'],
    ['cover-qiuzhi-16x9.png', '1920x1080'],
  ];
  for (const [name, size] of exactPlatformCoverFixtures) execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', `color=c=blue:s=${size}`, '-frames:v', '1', join(episode, '05-封面', name)]);
  const threeCovers = run('status');
  if (threeCovers.status !== 0 || !threeCovers.stdout.includes('- [x] ⑥') || !threeCovers.stdout.includes('3张真实尺寸封面齐全')) throw new Error(threeCovers.stderr || threeCovers.stdout || '同一方案三张真实尺寸封面齐全后⑥必须完成');

  write(join(episode, '09-导演/director-state.md'), '# V5\nmethod: V5\nworkflow_revision: V5.1\ndirector_draft: COMPLETED\ndirector_review: COMPLETED\nstatus: READY_FOR_IMPLEMENTATION\n\n## 最终导演复审\ndirector_review: COMPLETED\n');
  const sourceManifestPath = join(episode, '09-导演/source-manifest.json');
  json(sourceManifestPath, sourceManifest());
  json(join(episode, '06-拍摄素材/shooting-record.json'), {script_sha256: sha(join(episode, '01-口播稿.md')), raw_sha256: sha(join(episode, '06-拍摄素材/raw.mp4'))});

  const noRequests = run('next');
  if (noRequests.status !== 0) throw new Error(noRequests.stderr || noRequests.stdout || '无素材请求路由失败');
  assert.match(noRequests.stdout, /prompt_id: 09-candidate/);
  assert.match(noRequests.stdout, /window_rule: MUST_CREATE/);
  assert.match(noRequests.stdout, new RegExp('prompt_file: ' + testRoot.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '/docs/固定提示词/09-成片candidate制作.md'));
  const noRequestsStatus = run('status');
  assert.equal(noRequestsStatus.status, 0, noRequestsStatus.stderr || noRequestsStatus.stdout);
  assert.match(noRequestsStatus.stdout, /prompt_id: 09-candidate/);
  assert.match(noRequestsStatus.stdout, /window_rule: MUST_CREATE/);

  json(promptManifestPath, {schema_version: 0, executable_prompt_count: 0, prompts: []});
  const drift = run('next');
  assert.notEqual(drift.status, 0, '无效 Prompt manifest 必须停止');
  assert.match(drift.stdout + drift.stderr, /PROMPT_SKILL_CONTRACT_DRIFT/);
  assert.doesNotMatch(drift.stdout + drift.stderr, /at file:|node:internal\/modules/);
  json(promptManifestPath, promptManifest());

  json(sourceManifestPath, sourceManifest({network: true}));
  const networkOnly = run('next');
  if (networkOnly.status !== 0) throw new Error(networkOnly.stderr || networkOnly.stdout || '网络素材路由失败');
  assert.match(networkOnly.stdout, /prompt_id: 07-network/);

  json(join(episode, '10-素材/real-media-status.json'), mediaStatus(sourceManifestPath, 'NOT_NEEDED', 'NOT_NEEDED'));
  const requiredNetworkNotNeeded = run('next');
  assert.match(requiredNetworkNotNeeded.stdout, /prompt_id: 07-network/);
  assert.doesNotMatch(requiredNetworkNotNeeded.stdout, /prompt_id: 09-candidate/);

  json(sourceManifestPath, sourceManifest({network: true, capture: true}));
  const outputAfterEditPrep = run('next').stdout;
  assert.match(outputAfterEditPrep, /prompt_id: 07-network/);
  assert.doesNotMatch(outputAfterEditPrep, /next_scope: ⑧—⑪|next_scope: ⑧—⑫/);

  json(join(episode, '10-素材/real-media-status.json'), mediaStatus(sourceManifestPath, 'COMPLETED', 'NOT_NEEDED'));
  const requiredCaptureNotNeeded = run('next');
  assert.match(requiredCaptureNotNeeded.stdout, /prompt_id: 08-local-capture/);
  assert.doesNotMatch(requiredCaptureNotNeeded.stdout, /prompt_id: 09-candidate/);

  json(join(episode, '10-素材/real-media-status.json'), mediaStatus(sourceManifestPath, 'COMPLETED', 'WAITING'));
  const outputAfterNetwork = run('next').stdout;
  assert.match(outputAfterNetwork, /prompt_id: 08-local-capture/);

  json(join(episode, '10-素材/real-media-status.json'), mediaStatus(sourceManifestPath, 'COMPLETED', 'COMPLETED'));
  const outputAfterMaterials = run('next').stdout;
  assert.match(outputAfterMaterials, /prompt_id: 09-candidate/);
  // 缺项目根对照：同一素材完成态下把材料门指向没有 real-media-workflow.mjs 的根，真实 verify 无法执行，不得路由 09-candidate
  write(join(testRoot, 'scripts/check-episode-contract.sh'), checkerStub(join(testRoot, 'scripts/real-media-workflow.mjs')));
  chmodSync(join(testRoot, 'scripts/check-episode-contract.sh'), 0o755);
  const materialsGateWithoutProject = run('next');
  assert.equal(materialsGateWithoutProject.status, 0, materialsGateWithoutProject.stderr || materialsGateWithoutProject.stdout);
  assert.match(materialsGateWithoutProject.stdout, /prompt_id: 07-network/);
  assert.doesNotMatch(materialsGateWithoutProject.stdout, /prompt_id: 09-candidate/);
  const materialsGateWithoutProjectStatus = run('status');
  assert.equal(materialsGateWithoutProjectStatus.status, 0, materialsGateWithoutProjectStatus.stderr || materialsGateWithoutProjectStatus.stdout);
  assert.match(materialsGateWithoutProject.stdout + materialsGateWithoutProjectStatus.stdout, /Cannot find module '[^']*\/scripts\/real-media-workflow\.mjs'/);
  write(join(testRoot, 'scripts/check-episode-contract.sh'), checkerStub(realMediaWorkflow));
  chmodSync(join(testRoot, 'scripts/check-episode-contract.sh'), 0o755);
  const materialsGateRestored = run('next');
  assert.equal(materialsGateRestored.status, 0, materialsGateRestored.stderr || materialsGateRestored.stdout);
  assert.match(materialsGateRestored.stdout, /prompt_id: 09-candidate/);
  section('materials: 09-candidate only after the real video project verify passes');
  json(join(episode, '10-素材/real-media-status.json'), mediaStatus(sourceManifestPath, 'COMPLETED', 'COMPLETED', {emptyTasks: true}));
  const emptyCompletedTasks = run('next');
  assert.match(emptyCompletedTasks.stdout, /prompt_id: 07-network/);
  assert.doesNotMatch(emptyCompletedTasks.stdout, /prompt_id: 09-candidate/);
  json(join(episode, '10-素材/real-media-status.json'), mediaStatus(sourceManifestPath, 'COMPLETED', 'COMPLETED'));
  write(join(episode, '11-动画/candidates/remotion-v1.mp4'), 'candidate');
  json(join(episode, '11-动画/render-manifest.json'), {version: 7, viewer_verdict: 'PENDING', selected_candidate: null, candidates: [{path: 'candidates/remotion-v1.mp4', sha256: sha(join(episode, '11-动画/candidates/remotion-v1.mp4')), director_state_sha256: sha(join(episode, '09-导演/director-state.md')), technical_qa: 'PASS'}]});
  const migrationPath = join(episode, '00-编排/v5-pending-candidate-workflow-migration.json');
  json(migrationPath, {schema_version: 1, status: 'MIGRATED_DURING_V5_PENDING_CANDIDATE_WORKFLOW_REVISION', preserved_candidate_path: '11-动画/candidates/remotion-v1.mp4', preserved_candidate_sha256: sha(join(episode, '11-动画/candidates/remotion-v1.mp4')), preserved_director_state_sha256: sha(join(episode, '09-导演/director-state.md'))});
  const migratedConfig = JSON.parse(readFileSync(join(episode, 'episode-config.json'), 'utf8'));
  migratedConfig.motion_director_contract = {workflow_revision: 'V5.1', director_review_required: true, director_review_migration: {mode: 'FROZEN_PENDING_CANDIDATE_PREDATES_V5_1_STATE_FIELDS', record_path: '00-编排/v5-pending-candidate-workflow-migration.json'}};
  json(join(episode, 'episode-config.json'), migratedConfig);
  const migratedReview = run('next');
  if (migratedReview.status !== 0 || !migratedReview.stdout.includes('JEFFREY_REVIEW') || migratedReview.stdout.includes('HANDOFF_TO_CODEX')) throw new Error(migratedReview.stderr || migratedReview.stdout || '冻结的pending candidate必须停在Jeffrey验收，不得倒退到D1/D2或重新生产');

  const automatedInput = JSON.parse(readFileSync(inputRecordPath, 'utf8'));
  automatedInput.automation = {mode: 'FULL_PIPELINE_TO_PUBLISH', scopes: ['USE_DEFAULT_QIUZHI_COVER_SET', 'AGENT_PROXY_FINAL_SELECTION', 'FOUR_PLATFORM_AUTO_PUBLISH', 'SCHEDULE_T_PLUS_N_RETRO']};
  json(inputRecordPath, automatedInput);
  const automatedConfig = JSON.parse(readFileSync(join(episode, 'episode-config.json'), 'utf8'));
  const automationNote = '本期从真人未剪辑视频开始全自动制作并发布四个平台';
  const automationAuth = {authorized_by: 'Jeffrey', authorized_at: now, authorization_note: automationNote};
  automatedConfig.workflow_mode = 'AUTONOMOUS_RUN';
  automatedConfig.episode_entry_contract.record_sha256 = sha(inputRecordPath);
  automatedConfig.automation_contract = {
    mode: 'FULL_PIPELINE_TO_PUBLISH',
    ...automationAuth,
    input_record_path: '00-编排/user-provided-inputs.json',
    input_record_sha256: sha(inputRecordPath),
    scopes: ['USE_DEFAULT_QIUZHI_COVER_SET', 'AGENT_PROXY_FINAL_SELECTION', 'FOUR_PLATFORM_AUTO_PUBLISH', 'SCHEDULE_T_PLUS_N_RETRO']
  };
  automatedConfig.final_selection_contract = {mode: 'AGENT_PROXY', ...automationAuth};
  automatedConfig.cover_schedule = {mode: 'AUTO_DEFAULT_QIUZHI_AFTER_CANDIDATE', ...automationAuth};
  json(join(episode, 'episode-config.json'), automatedConfig);
  const automatedReview = run('next');
  if (automatedReview.status !== 0 || !automatedReview.stdout.includes('AUTO_CONTINUE_FULL_PIPELINE') || !automatedReview.stdout.includes('AGENT_PROXY') || automatedReview.stdout.includes('JEFFREY_REVIEW')) throw new Error(automatedReview.stderr || automatedReview.stdout || '完整自动化授权的pending candidate必须回到09完成代理验收，不得停在Jeffrey验收');
  assert.match(automatedReview.stdout, /prompt_id: 09-candidate/);
  assert.doesNotMatch(automatedReview.stdout, /生成秋芝03KV单方案|创建schema 9发布包|--auto-publish/);

  write(join(testRoot, 'scripts/check-episode-contract.sh'), '#!/usr/bin/env bash\necho "PASS $2"\n');
  chmodSync(join(testRoot, 'scripts/check-episode-contract.sh'), 0o755);
  for (const [name] of platformCoverFixtures) rmSync(join(episode, '05-封面', name));
  write(join(episode, '07-剪辑/final.mp4'), 'candidate');
  json(join(episode, '11-动画/render-manifest.json'), {version: 7, viewer_verdict: 'ACCEPTED', selected_candidate: 'candidates/remotion-v1.mp4', candidates: [{path: 'candidates/remotion-v1.mp4', sha256: sha(join(episode, '07-剪辑/final.mp4')), director_state_sha256: sha(join(episode, '09-导演/director-state.md')), technical_qa: 'PASS'}]});
  const coverAfterAgentAcceptance = run('next');
  assert.match(coverAfterAgentAcceptance.stdout, /prompt_id: 03-cover/);
  for (const [name, size] of exactPlatformCoverFixtures) execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', `color=c=blue:s=${size}`, '-frames:v', '1', join(episode, '05-封面', name)]);
  const finalizeAfterCover = run('next');
  assert.match(finalizeAfterCover.stdout, /prompt_id: 10-finalize/);
  const handoffs = join(episode, '00-编排/task-handoffs.jsonl');
  const finalizePrompt = join(testRoot, 'docs/固定提示词/10-candidate验收与本地完结.md');
  const handoff = (handoffId, event, overrides = {}) => ({
    schema_version: 1,
    event,
    handoff_id: handoffId,
    mode: 'FULL_PIPELINE_TO_PUBLISH',
    episode: 'imported',
    from_stage: '03-cover',
    to_stage: '10-finalize',
    prompt_id: '10-finalize',
    prompt_path: finalizePrompt,
    prompt_sha256: sha(finalizePrompt),
    precondition_gate: 'PASS',
    thread_id: `task-${handoffId}`,
    created_at: now,
    completed_at: event === 'CREATED' ? null : now,
    result: event === 'CREATED' ? 'RUNNING' : 'COMPLETED',
    artifact_gate: event === 'CREATED' ? 'PENDING' : 'PASS',
    next_decision: event === 'CREATED' ? '10-finalize' : '11-publish',
    ...overrides,
  });
  const appendHandoff = (value) => writeFileSync(handoffs, JSON.stringify(value) + '\n', {flag: 'a'});
  appendHandoff(handoff('h-old', 'CREATED'));
  appendHandoff(handoff('h-old', 'COMPLETED'));
  appendHandoff(handoff('h-current', 'CREATED'));
  const staleHandoff = run('next');
  assert.match(staleHandoff.stdout, /prompt_id: 10-finalize/);
  appendHandoff(handoff('h-current', 'COMPLETED', {next_decision: undefined}));
  const missingFinalizeField = run('next');
  assert.match(missingFinalizeField.stdout, /prompt_id: 10-finalize/);
  appendHandoff(handoff('h-current', 'COMPLETED', {prompt_sha256: '0'.repeat(64)}));
  const stalePromptSha = run('next');
  assert.match(stalePromptSha.stdout, /prompt_id: 10-finalize/);
  appendHandoff(handoff('h-current', 'COMPLETED'));
  appendHandoff(handoff('h-current', 'COMPLETED', {result: 'BLOCKED', artifact_gate: 'FAIL', next_decision: '10-finalize'}));
  const latestFinalizeFailed = run('next');
  assert.match(latestFinalizeFailed.stdout, /prompt_id: 10-finalize/);
  appendHandoff(handoff('h-wrong-from', 'CREATED', {from_stage: '11-publish'}));
  appendHandoff(handoff('h-wrong-from', 'COMPLETED', {from_stage: '11-publish'}));
  const wrongFinalizeFromStage = run('next');
  assert.match(wrongFinalizeFromStage.stdout, /prompt_id: 10-finalize/);
  appendHandoff(handoff('h-wrong-to', 'CREATED', {to_stage: '03-cover'}));
  appendHandoff(handoff('h-wrong-to', 'COMPLETED', {to_stage: '03-cover'}));
  const wrongFinalizeToStage = run('next');
  assert.match(wrongFinalizeToStage.stdout, /prompt_id: 10-finalize/);
  appendHandoff(handoff('h-wrong-success-next', 'CREATED'));
  appendHandoff(handoff('h-wrong-success-next', 'COMPLETED', {next_decision: '10-finalize'}));
  const wrongFinalizeSuccessNextDecision = run('next');
  assert.match(wrongFinalizeSuccessNextDecision.stdout, /prompt_id: 10-finalize/);
  appendHandoff(handoff('h-retry', 'CREATED'));
  appendHandoff(handoff('h-retry', 'COMPLETED'));
  const publishAfterFinalize = run('next');
  assert.match(publishAfterFinalize.stdout, /prompt_id: 11-publish/);

  write(join(testRoot, 'scripts/check-episode-contract.sh'), '#!/usr/bin/env bash\necho "PASS $2"\n');
  chmodSync(join(testRoot, 'scripts/check-episode-contract.sh'), 0o755);
  write(join(episode, '07-剪辑/final.mp4'), 'candidate');
  json(join(episode, '11-动画/render-manifest.json'), {version: 7, viewer_verdict: 'ACCEPTED', selected_candidate: 'candidates/remotion-v1.mp4', candidates: [{path: 'candidates/remotion-v1.mp4', sha256: sha(join(episode, '07-剪辑/final.mp4')), director_state_sha256: sha(join(episode, '09-导演/director-state.md')), technical_qa: 'PASS'}]});
  const finalSha = sha(join(episode, '07-剪辑/final.mp4'));
  const receipt = (platform, overrides = {}) => ({
    platform,
    source: 'ADAPTER_VERIFIED_RECEIPT',
    receipt_id: `${platform}-receipt-001`,
    platform_title: `${platform} 标题`,
    published_at: now,
    recorded_at: now,
    final_sha256: finalSha,
    authorized_by: 'Jeffrey',
    authorized_at: now,
    authorization_note: automationNote,
    bound_input_record_sha256: sha(inputRecordPath),
    auto_publish_authorized: true,
    publish_result: 'PUBLISHED',
    ...overrides,
  });
  for (const platform of ['douyin', 'weixin_channels', 'xiaohongshu', 'bilibili']) write(join(episode, `12-发布/${platform}-publish-results.jsonl`), JSON.stringify(receipt(platform, {source: undefined})) + '\n');
  const missingReceiptSource = run('status');
  if (missingReceiptSource.status !== 0 || missingReceiptSource.stdout.includes('- [x] ⑫')) throw new Error(missingReceiptSource.stderr || missingReceiptSource.stdout || '缺 ADAPTER_VERIFIED_RECEIPT source 的回执不得完成⑫');
  for (const platform of ['douyin', 'weixin_channels', 'xiaohongshu', 'bilibili']) write(join(episode, `12-发布/${platform}-publish-results.jsonl`), JSON.stringify(receipt(platform, {source: 'user-confirmed'})) + '\n');
  const wrongReceiptSource = run('status');
  if (wrongReceiptSource.status !== 0 || wrongReceiptSource.stdout.includes('- [x] ⑫')) throw new Error(wrongReceiptSource.stderr || wrongReceiptSource.stdout || '错误 source 的自动回执不得完成⑫');
  const malformedReceipts = {
    douyin: receipt('douyin', {platform: undefined}),
    weixin_channels: receipt('weixin_channels', {receipt_id: undefined}),
    xiaohongshu: receipt('xiaohongshu', {published_at: undefined}),
    bilibili: receipt('bilibili', {platform_title: undefined}),
  };
  for (const [platform, value] of Object.entries(malformedReceipts)) write(join(episode, `12-发布/${platform}-publish-results.jsonl`), JSON.stringify(value) + '\n');
  const incompleteReceipts = run('status');
  if (incompleteReceipts.status !== 0 || incompleteReceipts.stdout.includes('- [x] ⑫')) throw new Error(incompleteReceipts.stderr || incompleteReceipts.stdout || '缺归一化字段的回执不得完成⑫');
  for (const platform of ['douyin', 'weixin_channels', 'xiaohongshu', 'bilibili']) {
    const path = join(episode, `12-发布/${platform}-publish-results.jsonl`);
    write(path, JSON.stringify(receipt(platform)) + '\n' + JSON.stringify(receipt(platform, {publish_result: 'FAILED'})) + '\n');
  }
  const publishedStatus = run('status');
  if (publishedStatus.status !== 0 || !publishedStatus.stdout.includes('- [x] ⑫') || !publishedStatus.stdout.includes('四平台自动发布归一化回执均已绑定当前final与本期授权')) throw new Error(publishedStatus.stderr || publishedStatus.stdout || '四平台真实PUBLISHED回执齐全后⑫必须完成');

  section('review: frozen 3.0 + manual review + FULL_PIPELINE_TO_PUBLISH routing');
  console.log('PASS laohan-bianpai schema4 topic selection/veto/rescan + schema3 Jeffrey waits + frozen 3.0 + manual review + FULL_PIPELINE_TO_PUBLISH routing');
} finally {
  rmSync(testRoot, {recursive: true, force: true});
}
