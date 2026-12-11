#!/usr/bin/env node
import {existsSync, linkSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, statSync, unlinkSync, writeFileSync} from 'node:fs';
import {basename, dirname, join, resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash, randomUUID} from 'node:crypto';

const args = process.argv.slice(2);
const command = args.shift();
const option = (name) => {
  const index = args.indexOf(name);
  return index === -1 ? null : args[index + 1];
};
const episode = option('--episode');
const requiredStage = option('--require');
const syncVendors = args.includes('--sync');
if (!episode || !['status', 'next', 'check', 'vendors'].includes(command)) {
  console.error('用法: bianpai.mjs <status|next|check|vendors> --episode episodes/<slug> [--require production|final|full|--sync]');
  process.exit(2);
}
if (requiredStage && !['final', 'production', 'full'].includes(requiredStage)) {
  console.error('--require 只支持 production、final 或 full');
  process.exit(2);
}

const episodeDir = resolve(episode);
const episodesDir = dirname(episodeDir);
if (basename(episodesDir) !== 'episodes') {
  console.error('episode 必须位于 <工作流根>/episodes/<slug>，例如 episodes/2026-07-10-fde');
  process.exit(2);
}
const root = dirname(episodesDir);
const episodeRealRoot = existsSync(episodeDir) ? realpathSync(episodeDir) : episodeDir;
if (existsSync(episodeDir) && (lstatSync(episodeDir).isSymbolicLink() || !episodeRealRoot.startsWith(realpathSync(root) + '/episodes/'))) {
  console.error('episode 不得是外部或 symlink 目录');
  process.exit(2);
}
const checker = join(root, 'scripts/check-episode-contract.sh');
const vendorSync = join(root, 'scripts/sync-content-vendors.sh');
const vendorPreflightVerifier = join(root, 'scripts/verify-vendor-preflight.mjs');
const dependencyChecker = join(root, 'scripts/check-production-dependencies.mjs');
const runtimeChecker = join(root, 'scripts/check-workflow-runtime.mjs');
const runtimeLock = join(root, 'workflow-runtime-lock.json');
const skillsRoot = resolve(process.env.LAOHAN_SKILLS_ROOT || join(process.env.HOME, 'Documents/laohan-skills'));
const scriptContractChecker = join(skillsRoot, 'laohan-chuangzuo/scripts/check-script-contract.mjs');
const scriptReviewChecker = join(skillsRoot, 'laohan-shencha/scripts/check-script-review.mjs');
const topicContractChecker = join(skillsRoot, 'laohan-xuanti/scripts/check-topic-contract.mjs');
// 已知校验器通过全部坏档检查、但尚无唯一 AUTO_SELECTED 与最终选题时的固定整行输出。
// 只认校验器 stderr 首行整行相等：BLOCKED 文本、后续行或 stdout 出现该字样（非法字段或任意 reason 冒充）不得取得计划内状态
const AWAITING_TOPIC_SELECTION_LINE = 'AWAITING_TOPIC_SELECTION topic contract: 短名单审查不是正式①完成；必须有唯一AUTO_SELECTED及最终选题';
const awaitingTopicSelection = (contract) => (contract.stderr || '').trim().split('\n')[0] === AWAITING_TOPIC_SELECTION_LINE;
if (!existsSync(checker)) {
  console.error('未找到工作流契约检查器: ' + checker);
  process.exit(2);
}
if (!existsSync(runtimeChecker)) {
  console.error('未找到跨仓运行时检查器: ' + runtimeChecker);
  process.exit(2);
}
const file = (relative) => join(episodeDir, relative);
const exists = (relative) => existsSync(file(relative));
const readJson = (relative) => {
  const target = file(relative);
  if (!existsSync(target) || !realpathSync(target).startsWith(episodeRealRoot + '/')) throw new Error('JSON 不得引用 episode 外部路径: ' + relative);
  return JSON.parse(readFileSync(target, 'utf8'));
};
const scriptHash = () => exists('01-口播稿.md') ? createHash('sha256').update(readFileSync(file('01-口播稿.md'))).digest('hex') : null;
const immutablePrediction = (body) => {
  const beforeRetro = body.split(/^##\s*复盘\s*$/m)[0];
  const marker = beforeRetro.match(/^##\s*预测(?:\s|$).*$/m);
  return marker ? beforeRetro.slice(marker.index) : beforeRetro;
};
const nonEmptyFile = (relative) => {
  const target = file(relative);
  return exists(relative) && statSync(target).isFile() && statSync(target).size > 0 && realpathSync(target).startsWith(episodeRealRoot + '/');
};
const shaPath = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');
const supersessionPath = file('00-编排/supersession-record.json');
if (existsSync(supersessionPath)) {
  const verifier = join(root, 'scripts/verify-episode-supersession.mjs');
  const result = existsSync(verifier) ? spawnSync('node', [verifier, episodeDir], {encoding: 'utf8'}) : {status: 1, stderr: '缺 supersession verifier'};
  if (result.status !== 0) {
    console.error('BLOCKED：supersession record 无效。\n' + (result.stderr || result.stdout || '').trim());
    process.exit(1);
  }
  console.error('SUPERSEDED：本期已在拍摄前作废，禁止继续、迁移或覆盖旧 executor lock；待方法冻结后从0创建新 episode。\n' + (result.stdout || '').trim());
  process.exit(1);
}
const vendorPreflightState = () => safely(() => {
  const relative = '00-编排/vendor-preflight.json';
  if (!nonEmptyFile(relative)) return {done: false, reason: '缺当前 vendor preflight；先运行 bianpai vendors'};
  if (!existsSync(vendorPreflightVerifier)) return {done: false, reason: '缺 vendor preflight verifier'};
  const result = spawnSync('node', [vendorPreflightVerifier, episodeDir], {encoding: 'utf8'});
  if (result.status !== 0) return {done: false, reason: (result.stderr || result.stdout || 'vendor preflight 核验失败').trim()};
  return {done: true, reason: (result.stdout || 'vendor preflight 已绑定当前 runtime lock 与 vendor HEAD').trim()};
}, 'vendor preflight 无法读取');
const conclusionState = (relative, label, statusField, countFields) => safely(() => {
  if (!nonEmptyFile(relative)) return {done: false, reason: '缺非空 ' + relative};
  const content = readFileSync(file(relative), 'utf8');
  const frontmatter = content.match(/^---\n([\s\S]*?)\n---/);
  const field = (name) => frontmatter?.[1].match(new RegExp('^' + name + ':\\s*(.+)\\s*$', 'm'))?.[1]?.trim();
  const reportHash = field('script_hash');
  const status = field(statusField);
  if (!reportHash || reportHash !== scriptHash()) return {done: false, reason: label + ' 必须匹配当前 01-口播稿.md 的 script_hash'};
  if (status !== 'CLEAR') return {done: false, reason: label + ' 的 ' + statusField + ' 必须为 CLEAR'};
  for (const countField of countFields) {
    const value = field(countField);
    if (!/^(0|[1-9]\d*)$/.test(value || '')) return {done: false, reason: label + ' 的 ' + countField + ' 必须是非负整数'};
    if (Number(value) !== 0) return {done: false, reason: label + ' 的 ' + countField + ' 必须为 0'};
  }
  return {done: true, reason: label + ' 已绑定当前稿且结论 CLEAR'};
}, label + ' 无法读取');
const complianceState = () => safely(() => {
  const base = conclusionState('02-违规报告.md', '02-违规报告.md', 'risk_status', ['unresolved_high_risk_count']);
  if (!base.done) return base;
  const config = readJson('episode-config.json');
  if (config.schema_version !== 2) return base;
  const content = readFileSync(file('02-违规报告.md'), 'utf8');
  const frontmatter = content.match(/^---\n([\s\S]*?)\n---/);
  const field = (name) => frontmatter?.[1].match(new RegExp('^' + name + ':\\s*(.+)\\s*$', 'm'))?.[1]?.trim();
  const reviewed = Date.parse(field('ruleset_reviewed_at'));
  const expires = Date.parse(field('ruleset_expires_at'));
  const completed = Date.parse(field('scan_completed_at'));
  if (!field('ruleset_version') || Number.isNaN(reviewed) || Number.isNaN(expires) || Number.isNaN(completed) || completed < reviewed || field('platform_guarantee') !== 'false') return {done: false, reason: 'schema 2 违规报告必须绑定 ruleset_version/reviewed/expires/scan 时间并声明 platform_guarantee: false'};
  if (completed > expires && field('ruleset_warning') !== 'STALE') return {done: false, reason: '过期规则集不自动阻断文案，但报告必须写 ruleset_warning: STALE'};
  if (!exists('02-违规扫描.json')) return {done: false, reason: 'weigui scan 未执行：缺 02-违规扫描.json（跑 node laohan-weigui/scripts/scan.mjs episodes/<slug>）'};
  const scan = readJson('02-违规扫描.json');
  if (scan.script_hash !== scriptHash() || !scan.ruleset_version || !scan.keywords_sha256) return {done: false, reason: '02-违规扫描.json 必须绑定当前稿 script_hash + ruleset_version + keywords_sha256（weigui scan 执行证据）'};
  return {done: true, reason: completed > expires ? '违规报告已绑定当前稿；规则集过期已警告，不因过期压平文案' : '违规报告已绑定当前稿、当前规则集与 weigui scan 执行证据；CLEAR 不代表平台保证'};
}, '02-违规报告.md 无法读取');
const imageDimensions = (path) => {
  const probe = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'json', path], {encoding: 'utf8'});
  if (probe.status !== 0) throw new Error('候选图无法读取');
  const stream = JSON.parse(probe.stdout).streams?.[0];
  const decode = spawnSync('ffmpeg', ['-v', 'error', '-i', path, '-f', 'null', '-'], {encoding: 'utf8'});
  if (decode.status === 0 && Number.isInteger(stream?.width) && stream.width > 0 && Number.isInteger(stream?.height) && stream.height > 0) return {width: stream.width, height: stream.height};
  throw new Error('候选图必须是可读取尺寸的 PNG、JPEG 或 WebP');
};
const gate = (stage) => spawnSync('bash', [checker, episodeDir, stage], {encoding: 'utf8'});
const gateState = (stage, missingReason) => {
  const result = gate(stage);
  return result.status === 0
    ? {done: true, reason: (result.stdout || '').trim()}
    : {done: false, reason: (result.stderr || result.stdout || missingReason).trim()};
};
const safely = (fn, fallback) => {
  try {
    return fn();
  } catch (error) {
    return {done: false, reason: fallback + ': ' + error.message};
  }
};
const userProvidedInputsState = () => safely(() => {
  const config = readJson('episode-config.json');
  const entry = config.episode_entry_contract || {mode: 'STANDARD_PIPELINE'};
  if (entry.mode !== 'USER_PROVIDED_FINAL_SCRIPT_AND_RAW') return {done: false, reason: '标准①—⑦入口'};
  if (entry.record_path !== '00-编排/user-provided-inputs.json' || !/^[a-f0-9]{64}$/.test(entry.record_sha256 || '') || !nonEmptyFile(entry.record_path)) return {done: false, reason: '用户定稿+原片入口缺标准登记记录或SHA'};
  const record = readJson(entry.record_path);
  if (entry.record_sha256 !== shaPath(file(entry.record_path))
    || record.schema_version !== 1
    || record.mode !== 'USER_PROVIDED_FINAL_SCRIPT_AND_RAW'
    || record.episode !== basename(episodeDir)
    || record.authorized_by !== 'Jeffrey'
    || typeof record.authorization_note !== 'string'
    || !record.authorization_note.trim()
    || Number.isNaN(Date.parse(record.registered_at))
    || record.script?.episode_path !== '01-口播稿.md'
    || record.raw?.episode_path !== '06-拍摄素材/raw.mp4'
    || !nonEmptyFile('01-口播稿.md')
    || !nonEmptyFile('06-拍摄素材/raw.mp4')
    || record.script.sha256 !== scriptHash()
    || record.raw.sha256 !== shaPath(file('06-拍摄素材/raw.mp4'))) return {done: false, reason: '用户定稿+原片登记未绑定当前文件'};
  return {done: true, reason: 'USER_PROVIDED_FINAL_SCRIPT_AND_RAW已绑定；①—⑤为用户输入替代态，不伪造审核产物'};
}, '用户定稿+原片入口无法读取');
const FULL_AUTOMATION_SCOPES = ['USE_DEFAULT_QIUZHI_COVER_SET', 'AGENT_PROXY_FINAL_SELECTION', 'FOUR_PLATFORM_AUTO_PUBLISH', 'SCHEDULE_T_PLUS_N_RETRO'];
const LEGACY_FULL_AUTOMATION_SCOPES = ['DEFAULT_COVER_RANK_01', 'AGENT_PROXY_FINAL_SELECTION', 'FOUR_PLATFORM_AUTO_PUBLISH', 'SCHEDULE_T_PLUS_N_RETRO'];
const fullAutomationState = () => safely(() => {
  const inputs = userProvidedInputsState();
  if (!inputs.done) return {done: false, reason: '完整自动化缺当前用户定稿+原片入口'};
  const config = readJson('episode-config.json');
  const entry = config.episode_entry_contract || {};
  const record = readJson(entry.record_path || '');
  const automation = config.automation_contract || {};
  const selection = config.final_selection_contract || {};
  const sameAuthorization = selection.mode === 'AGENT_PROXY'
    && selection.authorized_by === automation.authorized_by
    && selection.authorized_at === automation.authorized_at
    && selection.authorization_note === automation.authorization_note;
  const scopesValid = [FULL_AUTOMATION_SCOPES, LEGACY_FULL_AUTOMATION_SCOPES].some((scopes) => JSON.stringify(automation.scopes) === JSON.stringify(scopes));
  if (config.workflow_mode !== 'AUTONOMOUS_RUN'
    || automation.mode !== 'FULL_PIPELINE_TO_PUBLISH'
    || automation.authorized_by !== 'Jeffrey'
    || Number.isNaN(Date.parse(automation.authorized_at))
    || typeof automation.authorization_note !== 'string'
    || !automation.authorization_note.trim()
    || !sameAuthorization
    || automation.input_record_path !== entry.record_path
    || automation.input_record_sha256 !== entry.record_sha256
    || automation.input_record_sha256 !== shaPath(file(entry.record_path))
    || record.automation?.mode !== automation.mode
    || JSON.stringify(record.automation?.scopes) !== JSON.stringify(automation.scopes)
    || !scopesValid) return {done: false, reason: '完整自动化授权未同时绑定当前输入记录、AGENT_PROXY、默认秋芝封面组和四平台范围'};
  return {done: true, reason: 'FULL_PIPELINE_TO_PUBLISH已绑定当前稿件、原片、AGENT_PROXY与四平台发布'};
}, '完整自动化授权无法读取');
const mediaWindowState = () => safely(() => {
  const sourceRelative = '09-导演/source-manifest.json';
  if (!nonEmptyFile(sourceRelative)) return {done: false, reason: '缺 09-导演/source-manifest.json'};
  const source = readJson(sourceRelative);
  if (!Array.isArray(source.source_entries) || !Array.isArray(source.broll_requests) || !Array.isArray(source.capture_requests)) return {done: false, reason: 'source-manifest 必须包含 source_entries、broll_requests 和 capture_requests'};
  const networkRequests = [
    ...source.broll_requests,
    ...source.source_entries.filter((entry) => ['PROOF_PUBLIC', 'PROOF_USER'].includes(entry?.source_mode)),
  ];
  const captureRequests = source.capture_requests;
  let status = null;
  if (nonEmptyFile('10-素材/real-media-status.json')) {
    status = readJson('10-素材/real-media-status.json');
    if (status.schema_version !== 1 || status.source_manifest_sha256 !== shaPath(file(sourceRelative))) {
      const promptId = networkRequests.length ? '07-network' : captureRequests.length ? '08-local-capture' : '09-candidate';
      return {done: false, promptId, reason: 'real-media-status 未绑定当前 source-manifest'};
    }
  }
  const complete = (group, requests) => requests.length === 0 || status?.[group]?.state === 'COMPLETED';
  if (!complete('network', networkRequests)) return {done: false, promptId: '07-network', reason: `source-manifest 存在未完成网络素材请求（${status?.network?.state || 'WAITING'}）`};
  if (!complete('local_capture', captureRequests)) return {done: false, promptId: '08-local-capture', reason: `source-manifest 存在未完成 LOCAL_CAPTURE 请求（${status?.local_capture?.state || 'WAITING'}）`};
  if (networkRequests.length || captureRequests.length) {
    const materials = materialState();
    if (!materials.done) return {done: false, promptId: networkRequests.length ? '07-network' : '08-local-capture', reason: '真实素材请求尚未逐项完成、复核并交接：' + materials.reason};
  }
  return {done: true, promptId: '09-candidate', reason: '网络素材与本机录屏均为已复核或 NOT_NEEDED'};
}, '素材窗口状态无法读取');
const promptIdFor = (step, mediaWindow) => {
  if (step.promptId) return step.promptId;
  if (mediaWindow?.promptId) return mediaWindow.promptId;
  if (step.id === '①') return '01-topic-creation';
  if (['②', '③', '④', '⑤'].includes(step.id)) return '02-content-review';
  if (step.id === '⑥') return '03-cover';
  if (step.id === 'D1') return '04-director-draft';
  if (step.id === 'D2') return '05-director-final';
  if (['⑧', '⑨'].includes(step.id)) return '06-edit-prep';
  if (step.id === '⑩') return '07-network';
  if (step.id === '⑪') return candidateReviewState().done && !fullAutomationState().done ? '10-finalize' : '09-candidate';
  if (step.id === '⑫') return '11-publish';
  if (['⑬', '⑭'].includes(step.id)) return '12-retro';
  return null;
};
const promptFields = (step, mediaWindow) => {
  const promptId = promptIdFor(step, mediaWindow);
  if (!promptId) return '';
  const promptRoot = join(root, 'docs/固定提示词');
  const manifestPath = join(promptRoot, 'manifest.json');
  if (!existsSync(manifestPath) || lstatSync(manifestPath).isSymbolicLink()) throw new Error('缺固定 Prompt manifest');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  if (manifest.schema_version !== 1 || manifest.executable_prompt_count !== 13 || !Array.isArray(manifest.prompts) || manifest.prompts.length !== 13) throw new Error('固定 Prompt manifest 必须是13项 schema 1目录');
  const prompt = manifest.prompts.find((item) => item?.id === promptId);
  if (!prompt || typeof prompt.file !== 'string' || !['MUST_CREATE', 'CONDITIONAL_CREATE', 'NO_NEW_TASK'].includes(prompt.window_rule)) throw new Error('固定 Prompt manifest 缺路由项: ' + promptId);
  const promptFile = resolve(promptRoot, prompt.file);
  const promptRootReal = realpathSync(promptRoot);
  if (!existsSync(promptFile) || lstatSync(promptFile).isSymbolicLink() || !statSync(promptFile).isFile() || !realpathSync(promptFile).startsWith(promptRootReal + '/')) throw new Error('Prompt 文件不存在或越界: ' + promptId);
  return `prompt_id: ${promptId}\nprompt_file: ${promptFile}\nwindow_rule: ${prompt.window_rule}`;
};
const frozenPendingCandidateDirectorState = () => safely(() => {
  const config = readJson('episode-config.json');
  const migrationContract = config.motion_director_contract?.director_review_migration || {};
  if (migrationContract.mode !== 'FROZEN_PENDING_CANDIDATE_PREDATES_V5_1_STATE_FIELDS' || migrationContract.record_path !== '00-编排/v5-pending-candidate-workflow-migration.json' || !nonEmptyFile(migrationContract.record_path)) return {done: false, reason: '没有V5.1冻结candidate导演兼容记录'};
  const migration = readJson(migrationContract.record_path);
  if (migration.status !== 'MIGRATED_DURING_V5_PENDING_CANDIDATE_WORKFLOW_REVISION'
    || migration.preserved_director_state_sha256 !== shaPath(file('09-导演/director-state.md'))
    || !/^11-动画\/candidates\/remotion-v[1-9][0-9]*\.mp4$/.test(migration.preserved_candidate_path || '')
    || !nonEmptyFile(migration.preserved_candidate_path)
    || migration.preserved_candidate_sha256 !== shaPath(file(migration.preserved_candidate_path))) return {done: false, reason: 'V5.1冻结candidate记录未绑定当前导演稿或candidate'};
  const manifest = readJson('11-动画/render-manifest.json');
  const candidateRelative = migration.preserved_candidate_path.slice('11-动画/'.length);
  const candidate = manifest.candidates?.find((item) => item.path === candidateRelative);
  if (!['PENDING', 'ACCEPTED'].includes(manifest.viewer_verdict) || !candidate || candidate.sha256 !== migration.preserved_candidate_sha256 || candidate.director_state_sha256 !== migration.preserved_director_state_sha256) return {done: false, reason: 'V5.1冻结candidate不再存在于当前manifest'};
  return {done: true, reason: '本期candidate在V5.1字段落盘前已完成实质导演终审；迁移保留原导演稿和candidate SHA'};
}, 'V5.1冻结candidate导演状态无法读取');
const directorDraftState = () => safely(() => {
  const frozen = frozenPendingCandidateDirectorState();
  if (frozen.done) return frozen;
  if (!nonEmptyFile('09-导演/director-state.md')) return {done: false, reason: '缺09-导演/director-state.md'};
  const body = readFileSync(file('09-导演/director-state.md'), 'utf8');
  const reviews = [...body.matchAll(/^director_review:\s*(NOT_STARTED|PENDING|COMPLETED)\s*$/gm)].map((match) => match[1]);
  if (!/^method:\s*V5\s*$/m.test(body) || !/^workflow_revision:\s*V5\.1\s*$/m.test(body) || !/^director_draft:\s*COMPLETED\s*$/m.test(body) || !/^(status:\s*(WAITING_FOR_FOOTAGE|READY_FOR_IMPLEMENTATION))\s*$/m.test(body) || reviews.length < 2 || !reviews.every((value) => ['PENDING', 'COMPLETED'].includes(value))) return {done: false, reason: '导演初稿必须绑定V5.1并写director_draft=COMPLETED、director_review=PENDING'};
  return {done: true, reason: 'V5.1导演初稿已落盘'};
}, '导演初稿状态无法读取');
const directorReviewState = () => safely(() => {
  const frozen = frozenPendingCandidateDirectorState();
  if (frozen.done) return frozen;
  const draft = directorDraftState();
  if (!draft.done) return draft;
  const body = readFileSync(file('09-导演/director-state.md'), 'utf8');
  const reviews = [...body.matchAll(/^director_review:\s*(NOT_STARTED|PENDING|COMPLETED)\s*$/gm)].map((match) => match[1]);
  if (reviews.length < 2 || !reviews.every((value) => value === 'COMPLETED')) return {done: false, reason: 'V5.1最终导演复审尚未完成；制作前必须写director_review: COMPLETED'};
  return {done: true, reason: 'V5.1最终导演复审已完成'};
}, '最终导演复审状态无法读取');
const coverDeferralState = () => safely(() => {
  const schedule = readJson('episode-config.json').cover_schedule || {mode: 'REQUIRED_BEFORE_SHOOTING'};
  if (['AUTO_DEFAULT_QIUZHI_AFTER_CANDIDATE', 'AUTO_DEFAULT_RANK_01_AFTER_CANDIDATE'].includes(schedule.mode)) {
    const automation = fullAutomationState();
    const contract = readJson('episode-config.json').automation_contract || {};
    if (!automation.done || schedule.authorized_by !== contract.authorized_by || schedule.authorized_at !== contract.authorized_at || schedule.authorization_note !== contract.authorization_note) return {done: false, reason: '自动使用默认秋芝封面组未绑定同一份完整自动化授权'};
    return {done: true, reason: '完整自动化已授权候选完成后生成秋芝03KV单方案三尺寸；3张成品生成前⑥仍未PASS'};
  }
  if (schedule.mode !== 'DEFERRED_UNTIL_CANDIDATE_SELECTION') return {done: false, reason: '封面未获本期延后授权'};
  if (schedule.authorized_by !== 'Jeffrey' || Number.isNaN(Date.parse(schedule.authorized_at)) || typeof schedule.authorization_note !== 'string' || !schedule.authorization_note.trim()) return {done: false, reason: '封面延后授权缺 Jeffrey、ISO时间或原话'};
  return {done: true, reason: 'Jeffrey 已授权本期封面延后；秋芝03KV单方案三尺寸尚未齐全时⑥仍未PASS'};
}, 'cover_schedule 无法读取');
const coverState = () => safely(() => {
  if (!nonEmptyFile('05-封面/cover-prompts.md')) return {done: false, reason: '缺非空 05-封面/cover-prompts.md'};
  const config = readJson('episode-config.json');
  const identity = config.cover_identity_contract || {};
  const coverRoot = realpathSync(file('05-封面'));
  const assetRoot = coverRoot + '/';
  const referencePath = resolve(episodeDir, identity.episode_asset || '');
  const projectReferencePath = resolve(root, identity.project_asset || '');
  const validReference = identity.reference_mode === 'REQUIRED'
    && identity.project_asset === 'assets/identity/jeffrey-cover-reference.jpg'
    && identity.episode_asset === '05-封面/reference/jeffrey-reference.jpg'
    && /^[a-f0-9]{64}$/.test(identity.reference_sha256 || '')
    && existsSync(projectReferencePath) && !lstatSync(projectReferencePath).isSymbolicLink() && statSync(projectReferencePath).isFile() && realpathSync(projectReferencePath).startsWith(realpathSync(root) + '/') && shaPath(projectReferencePath) === identity.reference_sha256
    && existsSync(referencePath) && !lstatSync(referencePath).isSymbolicLink() && statSync(referencePath).isFile() && realpathSync(referencePath).startsWith(assetRoot) && shaPath(referencePath) === identity.reference_sha256;
  if (!validReference) return {done: false, reason: '项目 Jeffrey 头像、本期 reference 副本与 cover_identity_contract 必须完全一致'};
  const prompt = readFileSync(file('05-封面/cover-prompts.md'), 'utf8');
  const frontmatter = prompt.match(/^---\n([\s\S]*?)\n---/);
  const field = (name) => frontmatter?.[1].match(new RegExp('^' + name + ':\\s*(.+)\\s*$', 'm'))?.[1]?.trim();
  if (field('script_hash') !== scriptHash() || field('prompt_executor') !== 'cover-prompt-strategy' || !field('image_provider') || field('reference_mode') !== 'REQUIRED' || !['reference/jeffrey-reference.jpg', identity.episode_asset].includes(field('reference_asset')) || field('reference_sha256') !== identity.reference_sha256) {
    return {done: false, reason: 'cover-prompts.md 必须绑定当前稿、cover-prompt-strategy、image_provider 与本期 REQUIRED reference 路径/SHA'};
  }
  const templateFamilies = [...prompt.matchAll(/^- 模板族：\s*(.+?)\s*$/gm)].map((match) => match[1].trim());
  const strategy = field('strategy');
  const singleStyle = strategy === 'QIUZHI_SINGLE_STYLE_THREE_SIZES';
  const legacyRanked = strategy === 'QIUZHI_THREE_RANKED_DIRECT_COVERS';
  if (!singleStyle && !legacyRanked) return {done: false, reason: 'cover-prompts.md 必须声明当前单方案三尺寸策略；旧期只兼容已存在的三候选策略'};
  if (singleStyle) {
    if (field('visual_system') !== 'QIUZHI_03KV' || field('primary_aspect_ratio')?.replace(/^['"]|['"]$/g, '') !== '3:4' || field('required_generated_candidate_count') !== '1' || field('required_physical_cover_count') !== '3' || field('required_logical_cover_usage_count') !== '7' || field('default_publish_candidate') !== 'cover-qiuzhi-3x4') return {done: false, reason: 'cover-prompts.md 必须声明秋芝03KV单方案、3:4主比例、3张真实尺寸和7个逻辑用途'};
    if (templateFamilies.length !== 1) return {done: false, reason: 'cover-prompts.md 必须只记录1个已选模板族'};
  } else {
    const publishPriority = field('publish_priority')?.replace(/^['"]|['"]$/g, '');
    if (field('required_generated_candidate_count') !== '3' || field('required_physical_cover_count') !== '3' || field('required_logical_cover_usage_count') !== '7' || publishPriority !== '01>02>03' || field('default_publish_candidate') !== 'cover-01-qiuzhi-9x16') return {done: false, reason: '旧期三候选封面声明不完整'};
    if (templateFamilies.length !== 3 || new Set(templateFamilies).size !== 3) return {done: false, reason: '旧期cover-prompts.md必须记录3个不同模板族'};
    for (const rank of ['01', '02', '03']) {
      const matches = readdirSync(coverRoot, {withFileTypes: true}).filter((entry) => entry.isFile() && new RegExp(`^cover-${rank}-qiuzhi-9x16\\.(png|jpe?g|webp)$`, 'i').test(entry.name));
      if (matches.length !== 1) return {done: false, reason: `05-封面/ 缺旧期秋芝9:16候选：${rank}`};
      try { const d=imageDimensions(join(coverRoot,matches[0].name)); if(Math.abs(d.width/d.height-9/16)>.002) throw new Error(); } catch { return {done:false,reason:`${matches[0].name}必须是真实可解码9:16图片`}; }
    }
  }
  const prefix = singleStyle ? 'cover-qiuzhi' : 'cover-01-qiuzhi';
  const platformCovers = [
    [`${prefix}-3x4`, 1080, 1440],
    [`${prefix}-4x3`, 1440, 1080],
    [`${prefix}-16x9`, 1920, 1080],
  ];
  const missingPlatformCovers = [];
  for (const [base, width, height] of platformCovers) {
    const matches = readdirSync(coverRoot, {withFileTypes: true}).filter((entry) => entry.isFile() && new RegExp(`^${base}\\.(png|jpe?g|webp)$`, 'i').test(entry.name));
    if (matches.length !== 1) {
      missingPlatformCovers.push(base);
      continue;
    }
    const path = join(coverRoot, matches[0].name);
    try {
      const dimensions = imageDimensions(path);
      if (statSync(path).size === 0 || !realpathSync(path).startsWith(assetRoot) || dimensions.width !== width || dimensions.height !== height) return {done: false, reason: `${matches[0].name}必须是${width}×${height}的真实可解码平台封面`};
    } catch {
      return {done: false, reason: `${matches[0].name}必须是真实可解码且比例正确的平台封面`};
    }
  }
  if (missingPlatformCovers.length) return {done: false, reason: `缺秋芝同方案真实尺寸封面：${missingPlatformCovers.join('、')}`};
  return {done: true, reason: singleStyle ? '封面合同已完成：秋芝03KV同一方案的3张真实尺寸封面齐全，映射7个平台用途' : '旧期封面合同已完成：三候选与默认01的3张共享真实封面齐全'};
}, '封面合同无法读取');
const calibrationState = () => safely(() => {
  if (!exists('03-校准报告.md')) return {done: false, reason: '缺 03-校准报告.md'};
  const report = readFileSync(file('03-校准报告.md'), 'utf8');
  const frontmatter = report.match(/^---\n([\s\S]*?)\n---/);
  if (!frontmatter) return {done: false, reason: '03-校准报告.md 缺可验证 frontmatter'};
  const field = (name) => frontmatter[1].match(new RegExp('^' + name + ':\\s*(.+)\\s*$', 'm'))?.[1]?.trim();
  const engine = field('calibration_engine');
  const contentForm = field('content_form');
  const calibrationRootRef = field('calibration_root');
  const scoreStatus = field('score_status');
  const scoreEvidence = field('score_evidence');
  const predictionStatus = field('prediction_status');
  const prediction = field('prediction_file');
  const predictionScriptHash = field('prediction_script_hash');
  const predictionRevision = field('prediction_revision');
  const reportScriptHash = field('script_hash');
  if (engine !== 'cheat-on-content') return {done: false, reason: '校准必须由 cheat-on-content 记录，不能使用旧 laohan-jiaozhun 公式'};
  if (!['opinion-video', 'tutorial-video'].includes(contentForm)) return {done: false, reason: 'content_form 必须为 opinion-video 或 tutorial-video'};
  const topic = readJson('00-选题.json');
  if (topic.schema_version === 2 && topic.content_form !== contentForm) return {done: false, reason: '④ content_form 必须与①选中候选 lane 一致'};
  if (!calibrationRootRef || !reportScriptHash || reportScriptHash !== scriptHash()) return {done: false, reason: '校准报告必须匹配当前 01-口播稿.md 的 script_hash'};
  if (scoreStatus !== 'COMPLETE') return {done: false, reason: 'score_status 必须为 COMPLETE'};
  if (!['PENDING', 'RECORDED'].includes(predictionStatus)) return {done: false, reason: 'prediction_status 必须为 PENDING 或 RECORDED'};
  const calibrationRoot = resolve(dirname(file('03-校准报告.md')), calibrationRootRef);
  const expectedRoot = resolve(root, 'calibration', contentForm);
  const projectRealRoot = realpathSync(root);
  if (calibrationRoot !== expectedRoot || !existsSync(expectedRoot) || realpathSync(calibrationRoot) !== realpathSync(expectedRoot) || !realpathSync(calibrationRoot).startsWith(projectRealRoot + '/')) return {done: false, reason: 'calibration_root 必须指向项目内真实 ' + contentForm + ' lane'};
  if (!existsSync(join(calibrationRoot, '.cheat-state.json'))) return {done: false, reason: '校准目录缺 .cheat-state.json: ' + calibrationRoot};
  const scoreEvidencePath = resolve(calibrationRoot, scoreEvidence || '');
  if (!scoreEvidence || scoreEvidence.includes('..') || !existsSync(scoreEvidencePath) || !realpathSync(scoreEvidencePath).startsWith(realpathSync(calibrationRoot) + '/')) return {done: false, reason: '校准报告必须引用 lane 内 score_evidence'};
  const scoreProof = JSON.parse(readFileSync(scoreEvidencePath, 'utf8'));
  const scoreOutputPath = resolve(calibrationRoot, scoreProof.score_output || '');
  const scoreStateSnapshot = resolve(calibrationRoot, scoreProof.lane_state_snapshot || '');
  if (scoreProof.episode !== basename(episodeDir) || scoreProof.command !== 'cheat-score' || scoreProof.script_hash !== scriptHash() || !scoreProof.lane_state_snapshot || scoreProof.lane_state_snapshot.includes('..') || !existsSync(scoreStateSnapshot) || !realpathSync(scoreStateSnapshot).startsWith(realpathSync(calibrationRoot) + '/') || createHash('sha256').update(readFileSync(scoreStateSnapshot)).digest('hex') !== scoreProof.lane_state_snapshot_sha256 || !scoreProof.score_output || scoreProof.score_output.includes('..') || !existsSync(scoreOutputPath) || !realpathSync(scoreOutputPath).startsWith(realpathSync(calibrationRoot) + '/') || createHash('sha256').update(readFileSync(scoreOutputPath)).digest('hex') !== scoreProof.score_output_sha256) return {done: false, reason: 'score_evidence 未绑定本期当前稿和 score 时点的 lane 状态快照'};
  const scoreOutput = readFileSync(scoreOutputPath, 'utf8');
  const payloadText = [...scoreOutput.matchAll(/```json\s*([\s\S]*?)```/g)].map((match) => match[1].trim()).find((text) => { try { return JSON.parse(text)?.dimensions; } catch { return false; } });
  const payload = payloadText ? JSON.parse(payloadText) : null;
  const snapshotState = JSON.parse(readFileSync(scoreStateSnapshot, 'utf8'));
  const dimensions = payload?.dimensions && Object.values(payload.dimensions);
  const expectedEvidenceLevel = Number(snapshotState.calibration_samples || 0) === 0 ? 'COLD_START_DIAGNOSTIC' : 'CALIBRATED';
  if (!payloadText || createHash('sha256').update(payloadText).digest('hex') !== scoreProof.score_payload_sha256 || payload.script_hash !== scriptHash() || payload.rubric_version !== snapshotState.rubric_version || !Array.isArray(dimensions) || !dimensions.length || !dimensions.every((item) => Number.isFinite(item?.score) && item.score >= 0 && item.score <= 5 && typeof item.reason === 'string' && item.reason.trim()) || payload.input_status?.any_other_file_read !== false || payload.self_check?.any_contamination_signal !== false || payload.refusal != null || scoreProof.evidence_level !== expectedEvidenceLevel) return {done: false, reason: 'score_evidence 缺合法原始隔离评分 JSON，或存在污染/拒评/冷启动标记错误'};
  const state = JSON.parse(readFileSync(join(calibrationRoot, '.cheat-state.json'), 'utf8'));
  if (state.content_form !== contentForm) return {done: false, reason: 'lane 的 content_form 与报告不一致'};
  if (predictionStatus === 'RECORDED') {
    if (!prediction || prediction === 'null' || prediction.includes('..') || !existsSync(join(calibrationRoot, prediction))) return {done: false, reason: '盲预测已标 RECORDED 但 prediction_file 不存在'};
    if (!exists('03-预测证据.json')) return {done: false, reason: '缺 03-预测证据.json'};
    const proof = readJson('03-预测证据.json');
    const predictionPath = join(calibrationRoot, prediction);
    const laneScriptPath = join(calibrationRoot, proof.lane_script_path || '');
    const sha = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');
    const predictionSectionHash = createHash('sha256').update(immutablePrediction(readFileSync(predictionPath, 'utf8'))).digest('hex');
    if (proof.script_hash !== scriptHash() || proof.prediction_file !== prediction || proof.prediction_section_sha256 !== predictionSectionHash
      || proof.prediction_revision !== predictionRevision || predictionScriptHash !== scriptHash() || !proof.prediction_revision || !existsSync(laneScriptPath) || !realpathSync(predictionPath).startsWith(realpathSync(calibrationRoot) + '/') || !realpathSync(laneScriptPath).startsWith(realpathSync(calibrationRoot) + '/') || sha(laneScriptPath) !== scriptHash()) {
      return {done: false, reason: '预测证据未绑定当前稿、预测文件或 lane 稿件快照'};
    }
    return {done: true, scoreDone: true, predictionStatus, phase: 'COMPLETE', reason: contentForm + ' score 与盲预测已落盘；' + expectedEvidenceLevel};
  }
  return {done: false, scoreDone: true, predictionStatus, phase: 'PARTIAL', reason: contentForm + ' score 已落盘（PARTIAL，' + expectedEvidenceLevel + '），等待⑤后写盲预测'};
}, '03-校准报告.md 无法读取');
const deepScanState = () => safely(() => {
  const review = conclusionState('04-深扫报告.md', '04-深扫报告.md', 'review_status', ['unresolved_issue_count']);
  if (!review.done) return review;
  if (readJson('00-编排/vendor-preflight.json').schema_version !== 5) return {done: false, reason: '历史期仅回读原验收；继续本流程须明确迁移'};
  const scriptReview = spawnSync(process.execPath, [scriptReviewChecker, episodeDir], {encoding: 'utf8'});
  if (scriptReview.status !== 0) return {done: false, reason: (scriptReview.stderr || '自研口播审读校验失败').trim()};
  const facts = conclusionState('04-事实核验.md', '04-事实核验.md', 'fact_check_status', ['contradicted_count', 'unverifiable_count']);
  if (!facts.done) return facts;
  if (!exists('04-事实主张.json')) return {done: false, reason: '缺 04-事实主张.json'};
  const claims = readJson('04-事实主张.json');
  const verdicts = new Set(['SUPPORTED', 'INFERRED', 'CONTRADICTED', 'UNVERIFIABLE', 'OPINION']);
  const ids = Array.isArray(claims.claims) ? claims.claims.map((item) => item?.claim_id) : [];
  const validEvidence = (item) => item && typeof item.id === 'string' && item.id.trim() && ((typeof item.url === 'string' && /^https?:\/\//.test(item.url)) || (typeof item.local_path === 'string' && item.local_path.trim() && /^[a-f0-9]{64}$/.test(item.sha256 || '')));
  const validClaim = (item) => item && typeof item.statement === 'string' && item.statement.trim() && verdicts.has(item.verdict) && Array.isArray(item.evidence) && item.evidence.every(validEvidence) && (['OPINION', 'UNVERIFIABLE'].includes(item.verdict) || item.evidence.length > 0) && (item.verdict !== 'INFERRED' || (typeof item.inference_note === 'string' && item.inference_note.trim()));
  if (claims.schema_version !== 1 || claims.script_sha256 !== scriptHash() || claims.fact_report_sha256 !== shaPath(file('04-事实核验.md')) || ids.length !== new Set(ids).size || ids.some((id) => typeof id !== 'string' || !id.trim()) || !claims.claims.every(validClaim)) return {done: false, reason: '04-事实主张.json 必须绑定当前稿/报告，claim_id 唯一，结论与证据合法；INFERRED 必须写 inference_note'};
  return {done: true, reason: '⑤机械合同通过：报告与事实主张均绑定当前稿；内容判断由专业 skill 负责'};
}, '⑤报告无法读取');
const materialState = () => {
  if (!exists('09-导演/source-manifest.json')) return {done: false, reason: '缺 09-导演/source-manifest.json'};
  return gateState('materials', '素材契约未通过');
};
const topicState = () => safely(() => {
  if (exists('00-选题-candidates.json')) {
    const candidatesPreview = readJson('00-选题-candidates.json');
    if ([3, 4].includes(candidatesPreview.schema_version)) {
      if (!existsSync(topicContractChecker)) return {done: false, reason: '缺 laohan-xuanti topic validator'};
      const contract = spawnSync('node', [topicContractChecker, '--episode', episodeDir], {encoding: 'utf8'});
      const contractMessage = (contract.stderr || contract.stdout || '').trim();
      if (contract.status !== 0) {
        if (contractMessage.includes('TOPIC_RESCAN_REQUIRED')) return {done: false, reason: contractMessage};
        if (awaitingTopicSelection(contract)) return {done: false, awaitingSelection: true, reason: contractMessage};
        return {done: false, reason: `TOPIC_CONTRACT_BLOCKED：${contractMessage || '选题机械合同失败'}`};
      }
    }
  }
  if (!nonEmptyFile('00-选题.md') || !exists('00-选题.json')) return {done: false, reason: '①必须同时有非空 00-选题.md 与 00-选题.json'};
  const topic = readJson('00-选题.json');
  if ([3, 4].includes(topic.schema_version)) {
    if (!existsSync(topicContractChecker)) return {done: false, reason: '缺 laohan-xuanti topic validator'};
    const contract = spawnSync('node', [topicContractChecker, '--episode', episodeDir], {encoding: 'utf8'});
    if (contract.status !== 0) return {done: false, reason: (contract.stderr || contract.stdout || '选题机械合同失败').trim()};
  }
  const experiment = topic.experiment;
  const allowedMetricKeys = new Set(['plays', 'likes', 'comments', 'shares', 'favorites', 'ctr5s', 'avg_duration_sec', 'digg_count', 'comment_count', 'share_count']);
  if (![1, 2, 3, 4].includes(topic.schema_version) || typeof topic.audience !== 'string' || !topic.audience.trim() || typeof topic.thesis !== 'string' || !topic.thesis.trim() || !Array.isArray(topic.evidence) || topic.evidence.length === 0 || !topic.evidence.every((item) => item && typeof item.id === 'string' && item.id.trim() && typeof item.source === 'string' && item.source.trim()) || !experiment || typeof experiment.hypothesis_id !== 'string' || !experiment.hypothesis_id.trim() || typeof experiment.intervention !== 'string' || !experiment.intervention.trim() || typeof experiment.expected_metric !== 'string' || !experiment.expected_metric.trim() || !Array.isArray(experiment.metric_keys) || !experiment.metric_keys.length || new Set(experiment.metric_keys).size !== experiment.metric_keys.length || !experiment.metric_keys.every((key) => typeof key === 'string' && allowedMetricKeys.has(key)) || typeof experiment.observation_window !== 'string' || !/^T\+\d+$/.test(experiment.observation_window) || typeof topic.not_do_reason !== 'string' || !topic.not_do_reason.trim()) return {done: false, reason: '00-选题.json 必须声明受众、论点、证据、实验假设/干预/指标键/T+N 窗口与不做理由'};
  const config = readJson('episode-config.json');
  if (config.schema_version === 2) {
    const types = new Set(['PRIMARY', 'PLATFORM_SIGNAL', 'SECONDARY']);
    const requiredFiles = ['00-选题-signals.json', '00-选题-candidates.json', '00-选题-source-health.json', '00-抖音搜索证据.json', '00-抖音搜索证据.md'];
    if (!requiredFiles.every(nonEmptyFile)) return {done: false, reason: 'schema 2 选题必须有 signals/candidates/source-health/抖音 JSON+Markdown 全部本期产物'};
    const futureLimit = Date.now() + 5 * 60 * 1000;
    const validTime = (value) => !Number.isNaN(Date.parse(value)) && Date.parse(value) <= futureLimit;
    const uniqueNonEmpty = (items) => Array.isArray(items) && items.length > 0 && new Set(items).size === items.length && items.every((item) => typeof item === 'string' && item.trim());
    const validEvidence = (item) => item && typeof item.id === 'string' && item.id.trim() && typeof item.source === 'string' && item.source.trim() && types.has(item.source_type) && typeof item.url === 'string' && /^https?:\/\//.test(item.url) && validTime(item.retrieved_at);
    if (!uniqueNonEmpty(topic.evidence.map((item) => item?.id)) || !topic.evidence.every(validEvidence) || !topic.evidence.some((item) => item.source_type === 'PRIMARY')) return {done: false, reason: 'schema 2 最终 evidence 必须唯一、可访问、时间有效，且至少含 PRIMARY'};

    const signals = readJson('00-选题-signals.json');
    const signalSources = Array.isArray(signals.sources) ? signals.sources : [];
    const signalSourceIds = signalSources.map((item) => item?.source_id);
    const signalIds = signalSources.flatMap((item) => Array.isArray(item?.results) ? item.results.map((result) => result?.id) : []);
    const signalStatuses = new Set(['OK', 'EMPTY', 'FAILED']);
    if (![1, 2, 3].includes(signals.schema_version) || signals.episode !== basename(episodeDir) || !validTime(signals.collected_at) || !uniqueNonEmpty(signalSourceIds) || !signalSources.every((item) => typeof item.command_or_url === 'string' && item.command_or_url.trim() && validTime(item.attempted_at) && signalStatuses.has(item.status) && Number.isInteger(item.result_count) && item.result_count >= 0 && Array.isArray(item.results) && item.results.length === item.result_count && ((item.status === 'OK' && item.result_count > 0) || (item.status !== 'OK' && item.result_count === 0)) && (item.status !== 'FAILED' || (typeof item.error === 'string' && item.error.trim())) && item.record_sha256 === createHash('sha256').update(JSON.stringify(item.results)).digest('hex')) || !uniqueNonEmpty(signalIds)) return {done: false, reason: 'signals 必须绑定本期、route/结果 ID 唯一、状态条数一致且 record SHA 正确'};

    const candidates = readJson('00-选题-candidates.json');
    const candidateItems = Array.isArray(candidates.candidates) ? candidates.candidates : [];
    const candidateIds = candidateItems.map((item) => item?.id);
    const candidateEvidence = Array.isArray(candidates.evidence) ? candidates.evidence : [];
    const candidateEvidenceIds = candidateEvidence.map((item) => item?.id);
    const screening = candidates.screening_summary;
    const longlist = Array.isArray(screening?.longlist) ? screening.longlist : [];
    const signalSourceById = new Map(signalSources.flatMap((source) => (source.results || []).map((result) => [result.id, source.source_id])));
    const validLonglistItem = (item) => item && typeof item.event_cluster_id === 'string' && item.event_cluster_id.trim() && typeof item.working_title === 'string' && item.working_title.trim() && uniqueNonEmpty(item.signal_ids) && item.signal_ids.every((id) => signalIds.includes(id)) && Number.isInteger(item.source_count) && item.source_count === new Set(item.signal_ids.map((id) => signalSourceById.get(id))).size && ['SHORTLISTED', 'REJECTED'].includes(item.disposition) && typeof item.reason === 'string' && item.reason.trim();
    const baseScoreKeys = ['audience_fit', 'evidence_strength', 'platform_relevance', 'differentiation', 'production_feasibility', 'learning_value'];
    const validScorecard = (scorecard) => {
      const scoreKeys = candidates.schema_version >= 2 ? [...baseScoreKeys, 'creator_fit'] : baseScoreKeys;
      return scorecard && scoreKeys.every((key) => Number.isInteger(scorecard[key]) && scorecard[key] >= 1 && scorecard[key] <= 5) && typeof scorecard.rationale === 'string' && scorecard.rationale.trim();
    };
    const nonEmptyStrings = (items) => Array.isArray(items) && items.every((item) => typeof item === 'string' && item.trim()) && new Set(items).size === items.length;
    const validClaimMap = (item) => Array.isArray(item.claim_evidence_map) && item.claim_evidence_map.length > 0 && uniqueNonEmpty(item.claim_evidence_map.map((claim) => claim?.claim_id)) && item.claim_evidence_map.every((claim) => typeof claim.claim === 'string' && claim.claim.trim() && uniqueNonEmpty(claim.evidence_ids) && claim.evidence_ids.every((id) => item.evidence_ids.includes(id)));
    const evidenceTypesFor = (item) => new Set(item.claim_evidence_map.flatMap((claim) => claim.evidence_ids).map((id) => candidateEvidence.find((evidence) => evidence.id === id)?.source_type));
    const validAlignment = (item) => {
      const alignment = item.platform_alignment;
      if (!alignment || !['ALIGNED', 'ADJACENT', 'CONTRADICTED', 'UNRESOLVED', 'UNAVAILABLE'].includes(alignment.status) || typeof alignment.rationale !== 'string' || !alignment.rationale.trim() || !Array.isArray(alignment.evidence_ids)) return false;
      if (alignment.status === 'UNAVAILABLE') return alignment.evidence_ids.length === 0;
      return uniqueNonEmpty(alignment.evidence_ids) && alignment.evidence_ids.every((id) => item.evidence_ids.includes(id) && candidateEvidence.find((evidence) => evidence.id === id)?.source_type === 'PLATFORM_SIGNAL');
    };
    const validContentGap = (item) => {
      const gap = item.content_gap;
      if (!gap || !['CONFIRMED', 'NOT_CONFIRMED', 'UNAVAILABLE'].includes(gap.status) || typeof gap.rationale !== 'string' || !gap.rationale.trim() || !Array.isArray(gap.evidence_ids)) return false;
      if (gap.status === 'UNAVAILABLE') return gap.evidence_ids.length === 0;
      return uniqueNonEmpty(gap.evidence_ids) && gap.evidence_ids.every((id) => item.evidence_ids.includes(id) && candidateEvidence.find((evidence) => evidence.id === id)?.source_type === 'PLATFORM_SIGNAL');
    };
    const validCreatorFit = (item) => {
      const fit = item.creator_fit;
      const bases = new Set(['FIRSTHAND_EXPERIENCE', 'BUILT_OR_TESTED', 'OWNED_EVIDENCE', 'LONG_TERM_PRACTICE', 'RESEARCHED_JUDGMENT', 'NOT_ESTABLISHED']);
      return fit && bases.has(fit.basis) && typeof fit.why_jeffrey === 'string' && fit.why_jeffrey.trim() && typeof fit.distinctive_judgment === 'string' && fit.distinctive_judgment.trim() && (item.disposition !== 'SELECTED' || fit.basis !== 'NOT_ESTABLISHED');
    };
    const validTutorialProof = (item) => {
      if (item.content_form !== 'tutorial-video' || item.disposition !== 'SELECTED') return true;
      const proof = item.tutorial_proof;
      return proof?.status === 'VERIFIED' && typeof proof.evidence_path === 'string' && proof.evidence_path.trim() && !proof.evidence_path.includes('..') && nonEmptyFile(proof.evidence_path) && /^[a-f0-9]{64}$/.test(proof.evidence_sha256 || '') && proof.evidence_sha256 === shaPath(file(proof.evidence_path)) && typeof proof.version_boundary === 'string' && proof.version_boundary.trim() && typeof proof.recovery === 'string' && proof.recovery.trim();
    };
    const validV2Candidate = (item) => {
      if (typeof item.event_cluster_id !== 'string' || !item.event_cluster_id.trim() || typeof item.why_now !== 'string' || !item.why_now.trim() || !['opinion-video', 'tutorial-video'].includes(item.content_form) || !['BEGINNER', 'INTERMEDIATE', 'ADVANCED'].includes(item.audience_level) || typeof item.audience_promise !== 'string' || !item.audience_promise.trim() || !validCreatorFit(item) || !nonEmptyStrings(item.assumed_prerequisites) || !nonEmptyStrings(item.jargon_to_explain) || typeof item.platform_query_intent !== 'string' || !item.platform_query_intent.trim() || !validAlignment(item) || !validContentGap(item) || !validClaimMap(item) || !validTutorialProof(item)) return false;
      const mappedTypes = evidenceTypesFor(item);
      return mappedTypes.has('PRIMARY') && (item.platform_alignment.status === 'UNAVAILABLE' || mappedTypes.has('PLATFORM_SIGNAL')) && (item.disposition !== 'SELECTED' || ['ALIGNED', 'ADJACENT', 'UNAVAILABLE'].includes(item.platform_alignment.status));
    };
    const validBaseCandidate = (item) => typeof item.title === 'string' && item.title.trim() && typeof item.audience_problem === 'string' && item.audience_problem.trim() && typeof item.thesis === 'string' && item.thesis.trim() && uniqueNonEmpty(item.signal_ids) && item.signal_ids.every((id) => signalIds.includes(id)) && uniqueNonEmpty(item.evidence_ids) && item.evidence_ids.every((id) => candidateEvidenceIds.includes(id)) && validScorecard(item.scorecard) && typeof item.rationale === 'string' && item.rationale.trim() && ['SELECTED', 'REJECTED'].includes(item.disposition);
    const minLonglist = Math.min(8, screening?.event_cluster_count || 0);
    const shortlistedClusters = new Set(longlist.filter((item) => item?.disposition === 'SHORTLISTED').map((item) => item.event_cluster_id));
    const candidateClusters = new Set(candidateItems.map((item) => item?.event_cluster_id));
    const validScreening = screening && screening.raw_signal_count === signalIds.length && Number.isInteger(screening.event_cluster_count) && screening.event_cluster_count >= longlist.length && longlist.length >= minLonglist && longlist.length <= 12 && new Set(longlist.map((item) => item?.event_cluster_id)).size === longlist.length && longlist.every(validLonglistItem) && [...candidateClusters].every((id) => shortlistedClusters.has(id)) && [...shortlistedClusters].every((id) => candidateClusters.has(id));
    if (topic.schema_version !== 4 && (![1, 2, 3].includes(candidates.schema_version) || !validTime(candidates.collected_at) || candidateItems.length < 2 || !uniqueNonEmpty(candidateIds) || !uniqueNonEmpty(candidateEvidenceIds) || !candidateEvidence.every(validEvidence) || (candidates.schema_version >= 2 && !validScreening) || !candidateItems.every((item) => validBaseCandidate(item) && (candidates.schema_version === 1 || validV2Candidate(item))) || candidateItems.filter((item) => item.disposition === 'SELECTED').length !== 1)) return {done: false, reason: 'candidates 必须留下 signals→longlist→短名单链路，引用真实 evidence、七维分数完整且只有一个 SELECTED；schema 2/3 同时锁定 Jeffrey 个人依据、独特判断、why-now、lane、小白合同、claim map 与平台语义状态'};
    const selected = candidateItems.find((item) => item.disposition === (topic.schema_version === 4 ? 'AUTO_SELECTED' : 'SELECTED'));
    if (!selected) return {done: false, reason: '最终选题缺匹配所选候选'};
    const rejectedIds = candidateItems.filter((item) => item.disposition === 'REJECTED').map((item) => item.id);
    if (topic.schema_version !== 4 && (topic.selected_candidate_id !== selected.id || !uniqueNonEmpty(topic.rejected_candidate_ids) || !topic.rejected_candidate_ids.every((id) => rejectedIds.includes(id)) || typeof topic.selection_rationale !== 'string' || !topic.selection_rationale.trim() || !topic.evidence.every((item) => selected.evidence_ids.includes(item.id)))) return {done: false, reason: '最终选题必须绑定唯一 SELECTED、非空淘汰项、选择理由及其候选 evidence'};
    if (candidates.schema_version >= 2 && candidates.schema_version <= 3 && (topic.schema_version !== candidates.schema_version || topic.content_form !== selected.content_form || topic.audience_level !== selected.audience_level || topic.audience_promise !== selected.audience_promise || JSON.stringify(topic.creator_fit) !== JSON.stringify(selected.creator_fit) || JSON.stringify(topic.assumed_prerequisites) !== JSON.stringify(selected.assumed_prerequisites) || JSON.stringify(topic.jargon_to_explain) !== JSON.stringify(selected.jargon_to_explain) || topic.platform_query_intent !== selected.platform_query_intent || JSON.stringify(topic.platform_alignment) !== JSON.stringify(selected.platform_alignment) || JSON.stringify(topic.content_gap) !== JSON.stringify(selected.content_gap) || JSON.stringify(topic.claim_evidence_map) !== JSON.stringify(selected.claim_evidence_map))) return {done: false, reason: 'schema 2/3 最终选题必须原样绑定 SELECTED 的 Jeffrey个人依据、lane、小白合同、平台对齐、内容缺口与 claim evidence map'};
    if (selected.platform_alignment.status !== 'UNAVAILABLE' && !topic.evidence.some((item) => item.source_type === 'PLATFORM_SIGNAL')) return {done: false, reason: '平台可用的 schema 2 最终 evidence 必须含 PLATFORM_SIGNAL'};
    if (candidates.schema_version === 1 && topic.schema_version !== 1) return {done: false, reason: '历史 candidates schema 1 必须匹配 topic schema 1'};

    const douyin = readJson('00-抖音搜索证据.json');
    const queryStatuses = new Set(['OK', 'EMPTY_OR_FIELD_UNAVAILABLE', 'FAILED']);
    const queryItems = Array.isArray(douyin.queries) ? douyin.queries : [];
    const validDouyinResult = (item) => {
      if (!item || typeof item.id !== 'string' || !item.id.trim() || !Number.isInteger(item.rank) || item.rank < 1 || typeof item.desc !== 'string' || !item.desc.trim() || typeof item.author !== 'string' || !item.author.trim() || typeof item.url !== 'string' || !/^https?:\/\//.test(item.url)) return false;
      const fields = ['plays', 'likes', 'comments', 'shares'];
      return item.field_availability && fields.every((key) => typeof item.field_availability[key] === 'boolean' && (item.field_availability[key] ? typeof item[key] === 'number' && Number.isFinite(item[key]) : item[key] === null));
    };
    const executorAvailable = douyin.executor?.availability_status === 'AVAILABLE';
    if (douyin.schema_version !== 1 || !validTime(douyin.collected_at) || !douyin.executor || douyin.executor.name !== 'opencli' || typeof douyin.executor.version !== 'string' || !douyin.executor.version.trim() || !['PASS', 'FAILED'].includes(douyin.executor.doctor_status) || !['AVAILABLE', 'UNAVAILABLE'].includes(douyin.executor.availability_status) || typeof douyin.executor.logged_in !== 'boolean' || (executorAvailable && (douyin.executor.doctor_status !== 'PASS' || douyin.executor.logged_in !== true)) || !queryItems.length || !queryItems.every((query) => typeof query.query === 'string' && query.query.trim() && typeof query.command === 'string' && query.command.includes('opencli douyin search') && validTime(query.attempted_at) && queryStatuses.has(query.status) && Number.isInteger(query.result_count) && query.result_count >= 0 && Array.isArray(query.results) && query.results.length === query.result_count && query.results.every(validDouyinResult) && ((query.status === 'OK' && query.result_count > 0) || (query.status !== 'OK' && query.result_count === 0)) && (query.status !== 'FAILED' || (typeof query.error === 'string' && query.error.trim()))) || (queryItems.every((query) => query.status === 'FAILED') && douyin.executor.availability_status !== 'UNAVAILABLE')) return {done: false, reason: '抖音证据必须绑定真实 OpenCLI 预检、合法查询状态/结果，并把不可用与真实 0 分开'};

    const health = readJson('00-选题-source-health.json');
    const statuses = new Set(['OK', 'EMPTY', 'FAILED', 'SKIPPED']);
    const roles = new Set(['DISCOVERY', 'BENCHMARK_CREATOR', 'PERSONAL_EXPRESSION', 'DOUYIN_SEARCH', 'PRIMARY_PROOF']);
    const healthSources = Array.isArray(health.sources) ? health.sources : [];
    const healthIds = healthSources.map((item) => item?.source_id);
    const validResultFile = (item) => {
      if (typeof item.result_file !== 'string' || !item.result_file.trim() || item.result_file.includes('..') || !nonEmptyFile(item.result_file)) return false;
      return /^[a-f0-9]{64}$/.test(item.result_sha256 || '') && item.result_sha256 === shaPath(file(item.result_file));
    };
    if (health.schema_version !== 1 || !validTime(health.collected_at) || !uniqueNonEmpty(healthIds) || !healthSources.every((item) => roles.has(item.source_role) && typeof item.command_or_url === 'string' && item.command_or_url.trim() && validTime(item.attempted_at) && statuses.has(item.status) && Number.isInteger(item.result_count) && item.result_count >= 0 && ((item.status === 'OK' && item.result_count > 0) || (item.status !== 'OK' && item.result_count === 0)) && (item.status !== 'FAILED' || (typeof item.error === 'string' && item.error.trim())) && (item.status !== 'SKIPPED' || (typeof item.reason === 'string' && item.reason.trim())) && validResultFile(item)) || !healthSources.some((item) => item.source_role === 'DISCOVERY' && item.status === 'OK') || !healthSources.some((item) => item.source_role === 'DOUYIN_SEARCH' && ['OK', 'EMPTY', 'FAILED'].includes(item.status)) || !healthSources.some((item) => item.source_role === 'PRIMARY_PROOF' && item.status === 'OK')) return {done: false, reason: 'source health 必须保留所需来源角色、状态/条数一致，并绑定本期真实结果文件 SHA；Douyin FAILED 只表示 UNAVAILABLE'};
    if (candidates.schema_version === 3 && (!healthSources.some((item) => item.source_role === 'BENCHMARK_CREATOR' && ['OK', 'EMPTY'].includes(item.status)) || !healthSources.some((item) => item.source_role === 'PERSONAL_EXPRESSION' && ['OK', 'EMPTY'].includes(item.status)))) return {done: false, reason: 'schema 3 source health必须保留9个对标账号和Jeffrey个人表达池角色'};
    if (!healthSources.filter((item) => item.source_role === 'DISCOVERY').every((item) => signalSourceIds.includes(item.source_id)) || !healthSources.some((item) => item.source_role === 'DOUYIN_SEARCH' && item.result_file === '00-抖音搜索证据.json') || !healthSources.some((item) => item.source_role === 'PRIMARY_PROOF' && topic.evidence.some((evidence) => evidence.source_type === 'PRIMARY' && evidence.url === item.command_or_url))) return {done: false, reason: 'source health 必须绑定 signals route、抖音 JSON 与最终 PRIMARY URL'};

    const targetKeys = Array.isArray(experiment.metric_targets) ? experiment.metric_targets.map((item) => item?.key) : [];
    const directions = new Set(['INCREASE', 'DECREASE', 'MAINTAIN']);
    if (Number(experiment.observation_window.slice(2)) <= 0 || experiment.observation_window_unit !== 'DAY' || !uniqueNonEmpty(targetKeys) || targetKeys.length !== experiment.metric_keys.length || !experiment.metric_keys.every((key) => targetKeys.includes(key)) || !experiment.metric_targets.every((item) => allowedMetricKeys.has(item.key) && directions.has(item.direction) && typeof item.baseline_ref === 'string' && item.baseline_ref.trim() && item.measurement_source === 'douyin_creator_center')) return {done: false, reason: 'schema 2 experiment 必须用正整数 T+N/DAY，并为每个 metric key 预注册方向、基线和抖音创作者中心来源'};
  }
  return {done: true, reason: topic.schema_version >= 4 ? '五步法选题已绑定数据层信号、假阳性过滤、单期/系列判定、冲突角度、收藏价值与AI自主定题理由' : topic.schema_version >= 2 ? '选题决策已绑定唯一内容 lane、小白合同、PRIMARY/平台语义对齐、Jeffrey门槛与可测实验' : '历史选题决策已绑定候选、PRIMARY/平台证据、抖音搜索与可测实验'};
}, '00-选题.json 无法读取');
const scriptState = () => safely(() => {
  const executorLock = readJson('00-编排/executor-lock.json');
  const lockedVersion = executorLock.selected_executors?.find((item) => String(item.node) === '2' && item.id === 'laohan-chuangzuo')?.version;
  const versionMatch = String(lockedVersion || '').match(/^(\d+)\.(\d+)\.(\d+)$/);
  if (!versionMatch) return {done: false, reason: 'executor lock 中 laohan-chuangzuo 版本无效'};
  const [, majorText, minorText] = versionMatch;
  if (!nonEmptyFile('01-口播稿.md') || !exists('02-创作工作稿/创作决策.json')) {
    const topicPreview = safely(() => readJson('00-选题.json'), null);
    const fiveStepContract = topicPreview?.schema_version === 4;
    if (fiveStepContract) return {done: false, reason: '②必须同时有非空 01-口播稿.md 与 02-创作工作稿/创作决策.json（五步法合同：从选题+表达池取材直接写稿，无采访/大纲确认门槛）'};
    if (!exists('02-创作工作稿/反向采访.json')) return {done: false, reason: 'WAITING_FOR_JEFFREY_INTERVIEW：选题已确认，等待AI围绕真实场景、情绪、独特判断和观众行动完成反向采访'};
    const interview = readJson('02-创作工作稿/反向采访.json');
    const exchanges = Array.isArray(interview.exchanges) ? interview.exchanges : [];
    const requiredCoverage = ['TRUE_SCENE', 'EMOTION_TURN', 'DISTINCTIVE_JUDGMENT', 'VIEWER_ACTION'];
    const coverage = new Set(Array.isArray(interview.coverage) ? interview.coverage : []);
    const commonInterviewComplete = interview.status === 'COMPLETED' && exchanges.every((item) => typeof item?.question === 'string' && item.question.trim() && typeof item?.answer === 'string' && item.answer.trim() && typeof item?.follow_up_basis === 'string' && item.follow_up_basis.trim()) && requiredCoverage.every((item) => coverage.has(item));
    const adaptiveInterview = Number(majorText) > 3 || (Number(majorText) === 3 && Number(minorText) >= 1);
    const completionEvidence = interview.completion_evidence || {};
    const adaptiveComplete = exchanges.length >= 4 && requiredCoverage.every((key) => typeof completionEvidence[key]?.summary === 'string' && completionEvidence[key].summary.trim() && Array.isArray(completionEvidence[key]?.exchange_indexes) && completionEvidence[key].exchange_indexes.length > 0 && completionEvidence[key].exchange_indexes.every((index) => Number.isInteger(index) && index >= 1 && index <= exchanges.length)) && Array.isArray(interview.remaining_gaps) && interview.remaining_gaps.length === 0 && typeof interview.completion_reason === 'string' && interview.completion_reason.trim();
    const legacyComplete = exchanges.length >= 6 && exchanges.length <= 12;
    if (!commonInterviewComplete || (adaptiveInterview ? !adaptiveComplete : !legacyComplete)) return {done: false, reason: 'WAITING_FOR_JEFFREY_INTERVIEW：反向采访已开始，但真实场景、情绪转折、独特判断和观众行动尚未全部形成可追溯材料；继续一次只问一个问题'};
    if (nonEmptyFile('02-创作工作稿/大纲.md') && !exists('02-创作工作稿/大纲确认.json')) return {done: false, reason: 'WAITING_FOR_JEFFREY_OUTLINE_APPROVAL：采访已形成大纲，等待Jeffrey确认后才能写全文和设计钩子'};
    return {done: false, reason: '②必须同时有非空 01-口播稿.md 与 02-创作工作稿/创作决策.json'};
  }
  if (!nonEmptyFile('02-创作工作稿/organize.md') && !nonEmptyFile('02-创作工作稿/outline.md') && !nonEmptyFile('02-创作工作稿/大纲.md')) return {done: false, reason: '②必须产出 organize.md、outline.md 或Jeffrey确认的大纲.md作为整理执行证据'};
  const topic = readJson('00-选题.json');
  const decision = readJson('02-创作工作稿/创作决策.json');
  const nonEmptyStrings = (items) => Array.isArray(items) && items.length > 0 && items.every((item) => typeof item === 'string' && item.trim());
  const scriptBody = readFileSync(file('01-口播稿.md'), 'utf8');
  const title = scriptBody.match(/^#\s+(.+)$/m)?.[1]?.trim();
  const steps = decision.execution_steps || {};
  const completedSteps = ['step_minus_1', 'step_0', 'step_2', 'step_3', 'step_4', 'step_5', 'step_6', 'step_7'];
  const skippedOrCompleted = ['pre_a_b', 'step_1', 'step_1_5'];
  const plan = decision.argument_plan || {};
  const checks = decision.quality_checks || {};
  const checkKeys = ['content_floor', 'originality', 'regex', 'style_boundary', 'ai_taste', 'technique_purpose'];
  const validLegacyPlan = ['opening_contract', 'reasoning_path', 'material_tradeoffs', 'shootable_expression', 'originality_and_citations'].every((key) => typeof plan[key] === 'string' && plan[key].trim());
  const validSteps = completedSteps.every((key) => steps[key]?.status === 'COMPLETED') && skippedOrCompleted.every((key) => ['COMPLETED', 'SKIPPED'].includes(steps[key]?.status) && typeof steps[key]?.reason === 'string' && steps[key].reason.trim());
  const commonValid = decision.topic_thesis === topic.thesis && decision.hypothesis_id === topic.experiment?.hypothesis_id && decision.content_form === topic.content_form && decision.audience === topic.audience && decision.script_hash === scriptHash() && decision.script_title === title && !Number.isNaN(Date.parse(decision.completed_at)) && typeof decision.input_mode === 'string' && decision.input_mode.trim() && typeof decision.active_style_file === 'string' && decision.active_style_file.trim() && /^[a-f0-9]{64}$/.test(decision.active_style_sha256 || '') && typeof decision.structure_tool === 'string' && decision.structure_tool.trim() && typeof decision.structure_rationale === 'string' && decision.structure_rationale.trim() && nonEmptyStrings(decision.fact_boundary) && typeof decision.expected_audience_effect === 'string' && decision.expected_audience_effect.trim() && nonEmptyStrings(decision.alternative_structures) && nonEmptyStrings(decision.unproven_assumptions) && validSteps;
  if (Number(majorText) >= 3) {
    if (decision.schema_version !== 4) return {done: false, reason: '标准新期必须使用schema 4创作决策并绑定采访与Jeffrey大纲确认'};
    if (!existsSync(scriptContractChecker)) return {done: false, reason: '缺 laohan-chuangzuo schema 4 validator'};
    const contract = spawnSync('node', [scriptContractChecker, '--episode', episodeDir], {encoding: 'utf8'});
    if (contract.status !== 0) return {done: false, reason: (contract.stderr || contract.stdout || 'schema 4创作机械合同失败').trim()};
    return {done: true, reason: (contract.stdout || 'schema 4创作机械合同通过').trim()};
  }
  const schema3 = Number(majorText) > 1 || (Number(majorText) === 1 && Number(minorText) >= 7);
  if (schema3) {
    if (decision.schema_version !== 3 || !commonValid) return {done: false, reason: 'schema 3 创作决策必须绑定当前稿/①、完整规划与至少两项原创增量'};
    if (!existsSync(scriptContractChecker)) return {done: false, reason: '缺 laohan-chuangzuo schema 3 validator'};
    const contract = spawnSync('node', [scriptContractChecker, '--episode', episodeDir], {encoding: 'utf8'});
    if (contract.status !== 0) return {done: false, reason: (contract.stderr || contract.stdout || 'schema 3创作机械合同失败').trim()};
    return {done: true, reason: (contract.stdout || 'schema 3创作机械合同通过').trim()};
  }
  if (!/^1\.6\.\d+$/.test(lockedVersion)) return {done: false, reason: `不支持的 laohan-chuangzuo 旧版本: ${lockedVersion}`};
  if (decision.schema_version !== 2 || !commonValid || !validLegacyPlan || !nonEmptyStrings(decision.original_contributions) || decision.original_contributions.length < 2 || !Number.isFinite(decision.expected_duration_seconds) || decision.expected_duration_seconds <= 0 || !checkKeys.every((key) => checks[key] === 'PASS') || typeof checks.read_aloud_note !== 'string' || !checks.read_aloud_note.trim()) return {done: false, reason: 'schema 2 创作决策必须绑定当前稿/①，并证明 Step -1—7、论证与拍摄规划、至少两项原创增量、六关检查和试读已完成'};
  return {done: true, reason: 'schema 2 创作执行记录已绑定当前稿与选题合同'};
}, '创作决策无法读取');
const animationState = () => {
  if (!exists('11-动画/render-manifest.json')) return {done: false, reason: '缺 11-动画/render-manifest.json'};
  return gateState('accepted-final', '动画尚未接受为 final');
};
const candidateReviewState = () => safely(() => {
  if (!nonEmptyFile('11-动画/render-manifest.json')) return {done: false, reason: '缺render-manifest'};
  const manifest = readJson('11-动画/render-manifest.json');
  const candidates = Array.isArray(manifest.candidates) ? manifest.candidates : [];
  if (manifest.viewer_verdict !== 'PENDING' || manifest.selected_candidate !== null || !candidates.length) return {done: false, reason: '没有待Jeffrey验收的candidate'};
  for (const candidate of candidates) {
    const relative = '11-动画/' + candidate.path;
    if (!/^11-动画\/candidates\/remotion-v[1-9][0-9]*\.mp4$/.test(relative) || !nonEmptyFile(relative) || candidate.sha256 !== shaPath(file(relative)) || candidate.technical_qa !== 'PASS') return {done: false, reason: 'pending candidate文件、SHA或技术QA无效'};
  }
  const automation = fullAutomationState();
  return automation.done
    ? {done: true, reason: 'candidate技术QA通过；本期AGENT_PROXY授权允许代理完整观看并选择后继续'}
    : {done: true, reason: 'candidate已完成并停在JEFFREY_REVIEW；等待Jeffrey接受或指出肉眼可见问题'};
}, 'candidate验收状态无法读取');
const finalizeHandoffState = () => safely(() => {
  const relative = '00-编排/task-handoffs.jsonl';
  if (!nonEmptyFile(relative)) return {done: false, reason: '缺 10-finalize 的 task-handoffs 终态'};
  const entries = readFileSync(file(relative), 'utf8').split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => JSON.parse(line));
  const fields = promptFields({promptId: '10-finalize'}, null).match(/^prompt_id: 10-finalize\nprompt_file: (.+)\nwindow_rule: .+$/);
  if (!fields) throw new Error('无法解析当前 10-finalize Prompt 路径');
  const currentPromptPath = fields[1];
  const currentPromptSha = shaPath(currentPromptPath);
  const nonEmptyString = (value) => typeof value === 'string' && value.trim();
  const validIso = (value) => nonEmptyString(value) && !Number.isNaN(Date.parse(value));
  const validEvent = (entry, event) => {
    if (entry?.schema_version !== 1 || entry.event !== event || !nonEmptyString(entry.handoff_id)
      || entry.mode !== 'FULL_PIPELINE_TO_PUBLISH' || entry.episode !== basename(episodeDir)
      || entry.from_stage !== '03-cover' || entry.to_stage !== '10-finalize'
      || entry.prompt_id !== '10-finalize' || entry.prompt_path !== currentPromptPath || entry.prompt_sha256 !== currentPromptSha
      || entry.precondition_gate !== 'PASS' || !nonEmptyString(entry.thread_id) || !validIso(entry.created_at)
      || !nonEmptyString(entry.next_decision)) return false;
    if (event === 'CREATED') return entry.completed_at === null && entry.result === 'RUNNING' && entry.artifact_gate === 'PENDING' && entry.next_decision === '10-finalize';
    if (!validIso(entry.completed_at) || !['COMPLETED', 'PARTIAL', 'BLOCKED'].includes(entry.result) || !['PASS', 'FAIL'].includes(entry.artifact_gate)) return false;
    const succeeded = entry.result === 'COMPLETED' && entry.artifact_gate === 'PASS';
    return succeeded ? entry.next_decision === '11-publish' : entry.next_decision !== '11-publish';
  };
  const created = [...entries].reverse().find((entry) => entry?.prompt_id === '10-finalize' && entry.event === 'CREATED');
  if (!created) return {done: false, reason: 'task-handoffs 缺 10-finalize CREATED 记录'};
  if (!validEvent(created, 'CREATED')) return {done: false, reason: '最新 10-finalize CREATED 缺批准的完整交接字段或当前 Prompt 绑定'};
  const terminal = [...entries].reverse().find((entry) => entry?.handoff_id === created.handoff_id && entry.event === 'COMPLETED');
  if (!terminal) return {done: false, reason: '最新 10-finalize handoff 尚无终态'};
  if (!validEvent(terminal, 'COMPLETED')) return {done: false, reason: '最新 10-finalize terminal 缺批准的完整交接字段或当前 Prompt 绑定'};
  for (const key of ['mode', 'episode', 'from_stage', 'to_stage', 'prompt_id', 'prompt_path', 'prompt_sha256', 'precondition_gate', 'thread_id', 'created_at']) {
    if (terminal[key] !== created[key]) return {done: false, reason: '最新 10-finalize terminal 未绑定同一 CREATED handoff'};
  }
  return terminal.result === 'COMPLETED' && terminal.artifact_gate === 'PASS'
    ? {done: true, reason: '最新 10-finalize handoff 已记录 COMPLETED/PASS 终态并绑定当前 Prompt'}
    : {done: false, reason: '最新 10-finalize handoff terminal 不是 COMPLETED/PASS'};
}, '10-finalize task-handoffs 无法读取');
const shootingState = () => safely(() => {
  if (!nonEmptyFile('06-拍摄素材/raw.mp4') || !exists('06-拍摄素材/shooting-record.json')) return {done: false, reason: '缺 raw.mp4 或 shooting-record.json'};
  const record = readJson('06-拍摄素材/shooting-record.json');
  const raw = createHash('sha256').update(readFileSync(file('06-拍摄素材/raw.mp4'))).digest('hex');
  return record.script_sha256 === scriptHash() && record.raw_sha256 === raw
    ? {done: true, reason: '拍摄记录绑定当前稿与 raw'} : {done: false, reason: 'shooting-record 未绑定当前稿或 raw'};
}, 'shooting-record.json 无法读取');
const publishState = () => safely(() => {
  const automationState = fullAutomationState();
  if (automationState.done) {
    if (!nonEmptyFile('07-剪辑/final.mp4') || !gateState('accepted-final', 'final 未接受').done) return {done: false, reason: '四平台发布回执前当前final必须通过accepted-final gate'};
    const finalHash = shaPath(file('07-剪辑/final.mp4'));
    const automation = readJson('episode-config.json').automation_contract;
    const platforms = ['douyin', 'weixin_channels', 'xiaohongshu', 'bilibili'];
    const missing = [];
    for (const platform of platforms) {
      const relative = `12-发布/${platform}-publish-results.jsonl`;
      if (!nonEmptyFile(relative)) { missing.push(platform); continue; }
      const lines = readFileSync(file(relative), 'utf8').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
      let receipts;
      try { receipts = lines.map((line) => JSON.parse(line)); } catch { missing.push(platform); continue; }
      const normalized = (record) => {
        const publishedAt = Date.parse(record?.published_at);
        const recordedAt = Date.parse(record?.recorded_at);
        const authorizedAt = Date.parse(record?.authorized_at);
        const hasReceiptIdentity = (typeof record?.receipt_id === 'string' && record.receipt_id.trim()) || (typeof record?.url === 'string' && record.url.trim());
        return record?.platform === platform
          && record.source === 'ADAPTER_VERIFIED_RECEIPT'
          && record.final_sha256 === finalHash
          && record.publish_result === 'PUBLISHED'
          && record.auto_publish_authorized === true
          && hasReceiptIdentity
          && typeof record.platform_title === 'string' && record.platform_title.trim()
          && !Number.isNaN(publishedAt) && !Number.isNaN(recordedAt) && !Number.isNaN(authorizedAt)
          && publishedAt >= authorizedAt && recordedAt >= publishedAt
          && record.authorized_by === automation.authorized_by
          && record.authorized_at === automation.authorized_at
          && record.authorization_note === automation.authorization_note
          && record.bound_input_record_sha256 === automation.input_record_sha256;
      };
      const receipt = [...receipts].reverse().find(normalized);
      if (!receipt) missing.push(platform);
    }
    return missing.length
      ? {done: false, reason: '完整自动化仍缺当前final的真实发布回执：' + missing.join('、')}
      : {done: true, reason: '四平台自动发布归一化回执均已绑定当前final与本期授权'};
  }
  if (!exists('12-发布/publish-record.json')) return {done: false, reason: '缺 12-发布/publish-record.json'};
  const record = readJson('12-发布/publish-record.json');
  const config = readJson('episode-config.json');
  if (!config.platforms?.includes('douyin')) return {done: false, reason: '手动发布前 episode-config.platforms 必须明确含 douyin'};
  const canonicalManualSource = record.source === 'USER_CONFIRMED_MANUAL';
  const historicalManualSource = record.source === 'user-confirmed' && Number(config.schema_version) < 4;
  if (record.platform !== 'douyin' || record.status !== 'PUBLISHED' || !record.url || !record.aweme_id || !record.platform_title || !record.published_at || (!canonicalManualSource && !historicalManualSource) || !record.url.includes(String(record.aweme_id))) {
    return {done: false, reason: 'publish-record 必须为用户确认且 URL/aweme_id/platform_title 一致的已发布抖音记录'};
  }
  if (Number.isNaN(Date.parse(record.published_at)) || !gateState('accepted-final', 'final 未接受').done) {
    return {done: false, reason: 'publish-record 的发布时间必须有效，且当前 final 必须仍通过 accepted-final gate'};
  }
  if (record.final_path !== '07-剪辑/final.mp4' || !nonEmptyFile('07-剪辑/final.mp4')) {
    return {done: false, reason: 'publish-record 必须引用已存在的 07-剪辑/final.mp4'};
  }
  const finalHash = createHash('sha256').update(readFileSync(file('07-剪辑/final.mp4'))).digest('hex');
  const render = readJson('11-动画/render-manifest.json');
  const selected = render.candidates?.find((candidate) => candidate.path === render.selected_candidate);
  if (record.final_sha256 !== finalHash || !selected || selected.sha256 !== finalHash) {
    return {done: false, reason: 'publish-record 必须绑定当前 final 与选中 candidate 的 SHA-256'};
  }
  if (exists('12-发布/platform-display-evidence.json')) {
    const display = readJson('12-发布/platform-display-evidence.json');
    const cover = readJson('05-封面/selected-cover.json');
    const displayPath = display.evidence_path;
    const hash = (relative) => createHash('sha256').update(readFileSync(file(relative))).digest('hex');
    if (display.schema_version !== 1 || typeof displayPath !== 'string' || !displayPath.startsWith('12-发布/') || displayPath.includes('..') || !nonEmptyFile(displayPath) || display.evidence_sha256 !== hash(displayPath) || String(display.aweme_id) !== String(record.aweme_id) || display.platform_title !== record.platform_title || display.display_title !== record.platform_title || display.cover_asset !== cover.selected_asset || !nonEmptyFile(cover.selected_asset) || display.cover_sha256 !== hash(cover.selected_asset) || display.final_sha256 !== finalHash || !['MATCHED', 'REVISE'].includes(display.title_verdict) || !['MATCHED', 'REVISE'].includes(display.cover_verdict) || !['MATCHED', 'REVISE'].includes(display.video_verdict) || display.title_verdict !== 'MATCHED' || display.cover_verdict !== 'MATCHED' || display.video_verdict !== 'MATCHED' || typeof display.reviewer !== 'string' || !display.reviewer.trim() || Number.isNaN(Date.parse(display.captured_at)) || Number.isNaN(Date.parse(display.reviewed_at))) {
      return {done: false, reason: '可选 platform-display-evidence 存在时必须绑定本期展示证据、标题、封面、final 与 MATCHED 人工核对'};
    }
  }
  if (!exists('12-发布/cheat-publish-evidence.json') || !exists('03-预测证据.json')) return {done: false, reason: '缺 cheat-publish 与本期预测/发布事实绑定证据'};
  const evidence = readJson('12-发布/cheat-publish-evidence.json');
  const proof = readJson('03-预测证据.json');
  const report = readFileSync(file('03-校准报告.md'), 'utf8');
  const form = report.match(/^content_form:\s*(.+)\s*$/m)?.[1]?.trim();
  const lane = resolve(root, 'calibration', form || '');
  const predictionPath = resolve(lane, proof.prediction_file || '');
  if (!existsSync(predictionPath) || !realpathSync(predictionPath).startsWith(realpathSync(lane) + '/')) return {done: false, reason: 'cheat-publish 对应 lane/prediction 不存在'};
  const prediction = readFileSync(predictionPath, 'utf8');
  if (evidence.lane_state_snapshot !== '12-发布/cheat-state-publish-snapshot.json' || !exists(evidence.lane_state_snapshot)) return {done: false, reason: '缺 cheat-publish 时点的 lane state 快照'};
  if (evidence.prediction_snapshot !== '12-发布/prediction-publish-snapshot.md' || !exists(evidence.prediction_snapshot)) return {done: false, reason: '缺 cheat-publish 时点的 prediction 快照'};
  const stateSnapshot = readJson(evidence.lane_state_snapshot);
  const predictionSnapshot = readFileSync(file(evidence.prediction_snapshot), 'utf8');
  const header = (name) => prediction.match(new RegExp(`^\\*\\*${name}\\*\\*:\\s*(.+)\\s*$`, 'mi'))?.[1]?.trim();
  const hash = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');
  const snapshotHeader = (name) => predictionSnapshot.match(new RegExp(`^\\*\\*${name}\\*\\*:\\s*(.+)\\s*$`, 'mi'))?.[1]?.trim();
  if (evidence.episode !== basename(episodeDir) || evidence.prediction_file !== proof.prediction_file || evidence.url !== record.url || String(evidence.aweme_id) !== String(record.aweme_id) || Date.parse(evidence.published_at) !== Date.parse(record.published_at) || evidence.prediction_section_sha256 !== proof.prediction_section_sha256 || createHash('sha256').update(immutablePrediction(prediction)).digest('hex') !== proof.prediction_section_sha256 || evidence.prediction_snapshot_sha256 !== hash(file(evidence.prediction_snapshot)) || createHash('sha256').update(immutablePrediction(predictionSnapshot)).digest('hex') !== proof.prediction_section_sha256 || evidence.lane_state_snapshot_sha256 !== hash(file(evidence.lane_state_snapshot)) || header('Platform') !== 'douyin' || header('URL') !== record.url || header('Aweme ID') !== String(record.aweme_id) || Date.parse(header('Published at')) !== Date.parse(record.published_at) || snapshotHeader('Platform') !== 'douyin' || snapshotHeader('URL') !== record.url || snapshotHeader('Aweme ID') !== String(record.aweme_id) || Date.parse(snapshotHeader('Published at')) !== Date.parse(record.published_at) || stateSnapshot.last_published_file !== proof.prediction_file || String(stateSnapshot.last_published_platform_id) !== String(record.aweme_id) || !stateSnapshot.pending_retros?.includes(proof.prediction_file)) return {done: false, reason: 'cheat-publish evidence/header/state 未绑定当前发布事实'};
  return {done: true, reason: '抖音发布已登记'};
}, 'publish-record.json 无法读取');
const jsonLines = (relative) => {
  if (!nonEmptyFile(relative)) throw new Error('JSONL 不得引用 episode 外部路径: ' + relative);
  const lines = readFileSync(file(relative), 'utf8').split('\n').filter((line) => line.trim());
  if (!lines.length) throw new Error('文件为空');
  return lines.map((line) => JSON.parse(line));
};
const snapshotState = () => safely(() => {
  if (!exists('13-数据/snapshots.jsonl')) return {done: false, reason: '缺 13-数据/snapshots.jsonl'};
  const publish = readJson('12-发布/publish-record.json');
  const topic = readJson('00-选题.json');
  const experiment = topic.experiment || {};
  let hasTarget = false;
  for (const snapshot of jsonLines('13-数据/snapshots.jsonl')) {
    if (snapshot.platform !== 'douyin' || snapshot.aweme_id !== publish.aweme_id || !snapshot.observed_at || !snapshot.source || !snapshot.observation_window || !/^T\+\d+$/.test(snapshot.observation_window) || !['TARGET', 'CONTEXT'].includes(snapshot.measurement_role) || snapshot.metric_dictionary_version !== 1 || !snapshot.metrics || Array.isArray(snapshot.metrics) || Object.keys(snapshot.metrics).length === 0 || Number.isNaN(Date.parse(snapshot.observed_at)) || Date.parse(snapshot.observed_at) < Date.parse(publish.published_at)) return {done: false, reason: '每条数据快照必须归属本作品、声明 TARGET/CONTEXT、窗口、指标字典和来源，且时间不得早于发布'};
    if (!Object.values(snapshot.metrics).every((value) => value === null || (typeof value === 'number' && Number.isFinite(value) && value >= 0))) return {done: false, reason: 'metrics 只能是非负数或 null'};
    if (snapshot.measurement_role === 'TARGET') {
      if (snapshot.observation_window !== experiment.observation_window || typeof snapshot.metrics.plays !== 'number' || !experiment.metric_keys.every((key) => typeof snapshot.metrics[key] === 'number')) return {done: false, reason: 'TARGET 快照必须匹配①的 T+N，并含非空播放和全部预注册指标'};
      hasTarget = true;
    }
  }
  if (!hasTarget) return {done: false, reason: '缺匹配①测量计划的 TARGET 快照；CONTEXT 不能完成⑬'};
  return {done: true, reason: '目标窗口抖音数据快照已登记'};
}, 'snapshots.jsonl 无法读取');
const commentSources = new Set(['tikhub', 'manual', 'douyin-session']);
const commentState = () => safely(() => {
  if (!nonEmptyFile('14-评论/insights.md')) return {done: false, reason: '缺 14-评论/insights.md'};
  const insights = readFileSync(file('14-评论/insights.md'), 'utf8');
  const statuses = [...insights.matchAll(/^评论数据状态:\s*(AVAILABLE|UNAVAILABLE)$/gm)];
  if (statuses.length !== 1) {
    return {done: false, reason: 'insights.md 必须声明评论数据状态 AVAILABLE 或 UNAVAILABLE'};
  }
  if (/^评论数据状态:\s*AVAILABLE$/m.test(insights)) {
    if (!nonEmptyFile('14-评论/comments.jsonl')) return {done: false, reason: '评论可用时缺非空 comments.jsonl'};
    const publish = readJson('12-发布/publish-record.json');
    for (const comment of jsonLines('14-评论/comments.jsonl')) if (comment.platform !== 'douyin' || comment.aweme_id !== publish.aweme_id || !comment.captured_at || Number.isNaN(Date.parse(comment.captured_at)) || !commentSources.has(comment.source) || typeof comment.text !== 'string' || !comment.text.trim()) return {done: false, reason: '每条评论记录必须含本期归属、时间、正文和登记来源（tikhub、manual 或历史 douyin-session）'};
  }
  if (/^评论数据状态:\s*UNAVAILABLE$/m.test(insights) && !/^失败原因:\s*.+$/m.test(insights)) {
    return {done: false, reason: '评论不可用时必须写失败原因'};
  }
  if (!exists('14-评论/retro-handoff.json')) return {done: false, reason: '缺 cheat-retro 交接证据 retro-handoff.json'};
  const retro = readJson('14-评论/retro-handoff.json');
  const proof = readJson('03-预测证据.json');
  const publish = readJson('12-发布/publish-record.json');
  const sha = (relative) => createHash('sha256').update(readFileSync(file(relative))).digest('hex');
  const report = readFileSync(file('03-校准报告.md'), 'utf8');
  const form = report.match(/^content_form:\s*(.+)\s*$/m)?.[1]?.trim();
  const predictionPath = resolve(root, 'calibration', form || '', proof.prediction_file || '');
  const rubricMemoPath = resolve(root, 'calibration', form || '', 'rubric-memo.md');
  const commentsHash = exists('14-评论/comments.jsonl') ? sha('14-评论/comments.jsonl') : null;
  const rubricHash = existsSync(rubricMemoPath) ? createHash('sha256').update(readFileSync(rubricMemoPath)).digest('hex') : null;
  const predictionBody = existsSync(predictionPath) ? readFileSync(predictionPath, 'utf8') : '';
  const [, retroSection = ''] = predictionBody.split(/^##\s*复盘\s*$/m);
  const predictionAfterRetroHash = predictionBody ? createHash('sha256').update(predictionBody).digest('hex') : null;
  const hypotheses = retro.feedback_hypotheses;
  const ids = new Set();
  const validHypotheses = Array.isArray(hypotheses) && hypotheses.length > 0 && hypotheses.every((item) => {
    if (!item || typeof item.hypothesis_id !== 'string' || !item.hypothesis_id.trim() || ids.has(item.hypothesis_id) || typeof item.intervention !== 'string' || !item.intervention.trim() || typeof item.expected_metric !== 'string' || !item.expected_metric.trim() || typeof item.observation_window !== 'string' || !/^T\+\d+$/.test(item.observation_window) || !['OPEN', 'SUPPORTED', 'REJECTED', 'INCONCLUSIVE'].includes(item.status) || !['①', '④'].includes(item.feedback_target)) return false;
    ids.add(item.hypothesis_id);
    return true;
  });
  const upgradeEvidence = retro.conclusion_level !== 'UPGRADE_EVIDENCE' || (Array.isArray(retro.evidence_episode_ids) && new Set(retro.evidence_episode_ids).size >= 2 && retro.evidence_episode_ids.every((id) => typeof id === 'string' && id.trim()) && typeof retro.comparison_note === 'string' && retro.comparison_note.trim());
  if (retro.status !== 'COMPLETE' || !['OBSERVATION', 'HYPOTHESIS', 'UPGRADE_EVIDENCE'].includes(retro.conclusion_level) || !validHypotheses || !upgradeEvidence || retro.episode !== basename(episodeDir) || retro.aweme_id !== publish.aweme_id || retro.prediction_file !== proof.prediction_file || !predictionBody || createHash('sha256').update(immutablePrediction(predictionBody)).digest('hex') !== proof.prediction_section_sha256 || retroSection.trim().length < 20 || /待填|TODO/i.test(retroSection) || retro.prediction_after_retro_sha256 !== predictionAfterRetroHash || !rubricHash || retro.rubric_memo_sha256 !== rubricHash || retro.snapshots_sha256 !== sha('13-数据/snapshots.jsonl') || retro.insights_sha256 !== sha('14-评论/insights.md') || retro.comments_sha256 !== commentsHash || !retro.completed_at || Number.isNaN(Date.parse(retro.completed_at))) return {done: false, reason: 'retro-handoff 必须声明合法结论级别、反馈假设与绑定不可变预测段、真实复盘、rubric-memo、作品、数据和评论证据 SHA'};
  return {done: true, reason: '评论洞察与 cheat-retro 已登记'};
}, '评论洞察无法读取');

let directProduction = false;
try { directProduction = readJson('episode-config.json').renderer_mode === 'CODEX_DIRECT'; } catch {}
const steps = [
  {id: '①', name: '选题决策', skill: 'laohan-xuanti（决策主写）+ laohan-douyinsousuo（平台取证）', done: () => topicState().done, output: '00-选题-signals/source-health/candidates + 00-抖音搜索证据.{json,md} + 00-选题.{json,md}'},
  {id: '②', name: '写稿', skill: 'laohan-chuangzuo', done: () => scriptState().done, output: '反向采访 + Jeffrey大纲确认 + 01-口播稿.md + 当前executor合同创作决策 + 本机TTS + validator PASS'},
  {id: '③', name: '违规', skill: 'laohan-weigui', done: () => complianceState().done, output: '02-违规报告.md（当前稿 hash + CLEAR 风险结论）'},
  {id: '④', name: '校准与盲预测', skill: 'laohan-jiaozhun → cheat-on-content', done: () => calibrationState().done, output: '03-校准报告.md（score、script_hash、lane、盲预测状态）'},
  {id: '⑤', name: '深扫与事实核验', skill: 'laohan-shencha SCRIPT_REVIEW + CONTENT_CLAIMS', done: () => deepScanState().done, output: '04-深扫报告.md + 04-事实核验.md（均含 script_hash）'},
  {id: '⑥', name: '封面成品', skill: 'laohan-fengmianqiuzhi（prompt）+ registered image provider', done: () => coverState().done, output: '05-封面/cover-prompts.md + 秋芝03KV同一方案的3:4/4:3/16:9三张真实尺寸封面（映射7个发布入口）'},
  {id: 'D1', name: 'V5.1导演初稿', skill: 'laohan-daoyan', done: () => directorDraftState().done, output: '09-导演/director-state.md（director_draft=COMPLETED，director_review=PENDING）'},
  {id: 'D2', name: 'V5.1最终导演复审', skill: 'laohan-daoyan', done: () => directorReviewState().done, output: '同一director-state.md（director_review=COMPLETED）'},
  {id: '⑦', name: '拍摄', skill: '人工拍摄', done: () => shootingState().done, output: 'raw.mp4 + shooting-record.json'},
  {id: '⑧', name: 'Codex自动剪辑与实际字幕', skill: directProduction ? 'codex-direct-production' : 'whisper-timestamped + registered edit executor', done: () => gateState('director', '剪辑输入契约未通过').done, output: '07-剪辑/{raw-transcript.json,edit-candidates.json,edit-decision.json,edit-render.json,clean.mp4,clean-transcript.json,subtitles.srt,spoken-script-variance.json,edit-review.json,edit-manifest.json}'},
  {id: '⑨', name: directProduction ? 'Codex Direct导演' : 'METHOD_LAB语义导演', skill: directProduction ? 'codex-direct-production' : 'laohan-daoyan', done: () => gateState('director-output', directProduction ? 'Direct brief 契约未通过' : '导演输出契约未通过').done, output: directProduction ? '09-导演/{direct-brief.json,source-manifest.json}' : '09-导演/{edl.json,source-manifest.json,renderer-brief.md}'},
  {id: '⑩', name: '按需素材', skill: directProduction ? 'codex-direct-production + laohan-sucai（仅有请求时）' : 'laohan-sucai', done: () => materialState().done, output: '10-素材/真实已核验资产，或 not_applicable'},
  {id: '⑪', name: directProduction ? 'Codex Direct成片与选片' : 'METHOD_LAB动画与选片', skill: directProduction ? 'codex-direct-production' : 'laohan-donghua', done: () => animationState().done, output: directProduction ? 'Remotion candidates + 完整观看 QA + accepted final' : 'renderer candidates + QA + accepted final'},
  {id: '⑫', name: '发布登记', skill: 'laohan-yunying', done: () => publishState().done, output: '12-发布/publish-record.json（人工）或四平台 *-publish-results.jsonl（完整自动化）'},
  {id: '⑬', name: '数据快照', skill: 'laohan-yunying', done: () => snapshotState().done, output: '13-数据/snapshots.jsonl'},
  {id: '⑭', name: '评论洞察', skill: 'laohan-yunying', done: () => commentState().done, output: '14-评论/{comments.jsonl,insights.md}'},
];

const configCheck = () => gate('config');
const configResult = configCheck();
let workflowMode = null;
try { workflowMode = readJson('episode-config.json').workflow_mode; } catch {}
if (command === 'vendors') {
  const preflightRelative = '00-编排/vendor-preflight.json';
  const preflightPath = file(preflightRelative);
  const preflightDir = dirname(preflightPath);
  const dirEntry = lstatSync(preflightDir, {throwIfNoEntry: false});
  const original = lstatSync(preflightPath, {throwIfNoEntry: false});
  if ((dirEntry && !dirEntry.isDirectory()) || (original && !original.isFile())) {
    console.error('BLOCKED：本期预检须使用本期实际目录中的普通文件。');
    process.exit(1);
  }
  const originalHash = original ? shaPath(preflightPath) : null;
  let previousRecord = null;
  if (original) {
    try { previousRecord = readJson(preflightRelative); } catch {}
    if (previousRecord?.schema_version !== 5) {
      console.error('BLOCKED：历史或无效的 vendor preflight 只可回读原验收；继续前须明确迁移，不覆盖旧证据。');
      process.exit(1);
    }
  }
  if (configResult.status !== 0) {
    console.error('BLOCKED：episode config/executor lock 未通过，不能刷新 vendor preflight。\n' + (configResult.stderr || configResult.stdout).trim());
    process.exit(1);
  }
  const runtime = spawnSync('node', [runtimeChecker], {encoding: 'utf8'});
  process.stdout.write(runtime.stdout);
  process.stderr.write(runtime.stderr);
  if (runtime.status !== 0) process.exit(runtime.status ?? 1);
  if (!existsSync(vendorSync)) {
    console.error('未找到 vendor 同步器: ' + vendorSync);
    process.exit(2);
  }
  if (syncVendors && exists('01-口播稿.md')) {
    console.error('BLOCKED：当前 episode 已开始。vendor 同步只允许在新 episode 开始前或独立维护窗口执行，避免中途改变诊断/校准规则。');
    process.exit(1);
  }
  let frozenVendor = null;
  if (exists('01-口播稿.md')) {
    if (!nonEmptyFile(preflightRelative)) {
      console.error('BLOCKED：进行中的 episode 缺原 vendor preflight，不能用当前 HEAD 重建历史冻结值。');
      process.exit(1);
    }
    const existing = spawnSync('node', [vendorPreflightVerifier, episodeDir], {encoding: 'utf8'});
    if (existing.status !== 0) {
      console.error('BLOCKED：原 vendor preflight 无效或已漂移，不能刷新。\n' + (existing.stderr || existing.stdout || '').trim());
      process.exit(1);
    }
    frozenVendor = previousRecord;
  }
  // Use the same read-only topology and pinned-revision gate as episode creation.
  const result = spawnSync('bash', [vendorSync, syncVendors ? '--apply' : '--new-episode'], {encoding: 'utf8'});
  process.stdout.write(result.stdout);
  process.stderr.write(result.stderr);
  if (result.status === 0) {
    const vendorInfo = (name) => {
      const rows = result.stdout.split(/\r?\n/).filter(row => row.startsWith(name + '='));
      if (rows.length !== 1) return null;
      const sha = '(?:[a-f0-9]{40}|[a-f0-9]{64})';
      const descriptor = rows[0].slice(name.length + 1);
      const ready = new RegExp('^(UP_TO_DATE|READY_LOCAL_AHEAD) head=(' + sha + ')$').exec(descriptor);
      if (ready) return {state: ready[1], head: ready[2]};
      const pinned = new RegExp('^READY_PINNED_LOCAL head=(' + sha + ') remote=(' + sha + ')$').exec(descriptor);
      if (!pinned || pinned[1].length !== pinned[2].length || pinned[1] === pinned[2]) return null;
      // Only the locked vendor script decides which clean behind/diverged commits are admissible.
      return {state: 'READY_PINNED_LOCAL', head: pinned[1]};
    };
    const laohanSkills = vendorInfo('LAOHAN_SKILLS');
    const cheat = vendorInfo('CHEAT');
    if (!laohanSkills || !cheat) {
      console.error('BLOCKED：vendor 检查未返回可冻结的 laohan-skills/Cheat 状态与完整 HEAD SHA。');
      process.exit(1);
    }
    const dependency = spawnSync(process.execPath, [dependencyChecker, '--json'], {encoding: 'utf8'});
    if (dependency.status !== 0) {
      console.error('BLOCKED：本机生产依赖未通过。\n' + (dependency.stderr || dependency.stdout || '').trim());
      process.exit(1);
    }
    let dependencyPreflight;
    try { dependencyPreflight = JSON.parse(dependency.stdout); }
    catch { console.error('BLOCKED：本机生产依赖未返回合法JSON。'); process.exit(1); }
    if (dependencyPreflight?.status !== 'READY' || !/^[a-f0-9]{64}$/.test(dependencyPreflight?.fingerprint_sha256 || '')) {
      console.error('BLOCKED：必需的本机生产依赖与指纹缺失。');
      process.exit(1);
    }
    const sameInputs = previousRecord
      && previousRecord.laohan_skills_head_sha === laohanSkills.head
      && previousRecord.cheat_head_sha === cheat.head
      && previousRecord.runtime_lock_sha256 === shaPath(runtimeLock)
      && previousRecord.dependency_preflight?.fingerprint_sha256 === dependencyPreflight.fingerprint_sha256;
    if (frozenVendor && !sameInputs) {
      console.error('BLOCKED：VENDOR_OR_DEPENDENCY_DRIFT。进行中的 episode 只能续用原 schema 5 冻结值，不能迁移或猜填。');
      process.exit(1);
    }
    if (sameInputs && !frozenVendor) {
      const verified = spawnSync(process.execPath, [vendorPreflightVerifier, episodeDir], {encoding: 'utf8'});
      if (verified.status !== 0) {
        console.error('BLOCKED：已有预检未通过，保留原记录。\n' + (verified.stderr || verified.stdout || '').trim());
        process.exit(1);
      }
    }
    if (!sameInputs) {
      mkdirSync(preflightDir, {recursive: true});
      const candidate = join(preflightDir, '.vendor-preflight-' + randomUUID() + '.json');
      const record = {
        schema_version: 5, status: 'READY', source_scope: 'FROZEN_ON_RESUME',
        runtime_lock_sha256: shaPath(runtimeLock), checked_at: new Date().toISOString(),
        laohan_skills_state: laohanSkills.state, laohan_skills_head_sha: laohanSkills.head,
        cheat_state: cheat.state, cheat_head_sha: cheat.head, dependency_preflight: dependencyPreflight,
      };
      writeFileSync(candidate, JSON.stringify(record, null, 2) + '\n', {flag: 'wx', mode: 0o600});
      try {
        const verified = spawnSync(process.execPath, [vendorPreflightVerifier, episodeDir, '--candidate', candidate], {encoding: 'utf8'});
        process.stdout.write(verified.stdout ?? '');
        process.stderr.write(verified.stderr ?? '');
        if (verified.status !== 0) throw new Error('候选预检未通过，保留原记录');
        if (original) {
          if (!lstatSync(preflightPath).isFile() || shaPath(preflightPath) !== originalHash) throw new Error('预检在核验期间已更改，保留现有记录');
          renameSync(candidate, preflightPath);
        } else {
          // Publish only if another writer has not created the receipt in the meantime.
          linkSync(candidate, preflightPath);
        }
      } catch (error) {
        console.error('BLOCKED：' + error.message);
        process.exitCode = 1;
      } finally {
        if (existsSync(candidate)) unlinkSync(candidate);
      }
      if (process.exitCode) process.exit(process.exitCode);
    }
    console.log('VENDOR_PREFLIGHT=00-编排/vendor-preflight.json');
  }
  process.exit(result.status ?? 1);
}
const runtime = spawnSync('node', [runtimeChecker], {encoding: 'utf8'});
if (runtime.status !== 0) {
  console.error((runtime.stderr || runtime.stdout).trim());
  process.exit(runtime.status ?? 1);
}
if (command === 'check') {
  if (requiredStage === 'final' || requiredStage === 'production' || requiredStage === 'full') {
    const userProvidedInputs = userProvidedInputsState();
    const coverReadyForProduction = coverState().done || coverDeferralState().done;
    const coverReady = requiredStage === 'production' ? coverReadyForProduction : coverState().done;
    const contentReady = userProvidedInputs.done || (topicState().done && scriptState().done && complianceState().done && calibrationState().done && deepScanState().done);
    const prerequisites = [contentReady, coverReady, directorReviewState().done, shootingState().done];
    if (prerequisites.some((value) => !value)) {
      console.error('FAIL ' + (requiredStage === 'production' ? '生产前必须完成标准①—⑤或有效用户定稿+原片登记、V5.1导演终审、⑦，并完成⑥三张排序封面合同或登记Jeffrey本期封面延后授权' : '发布/闭环前必须完成标准①—⑤或有效用户输入登记、V5.1导演终审、⑦与⑥三张排序封面合同') + '；标准路线最终盲预测必须RECORDED，所有输入必须绑定当前hash');
      process.exit(1);
    }
  }
  const stages = ['config'];
  if (exists('07-剪辑/clean.mp4') && exists('07-剪辑/subtitles.srt')) stages.push('director');
  if ((exists('09-导演/direct-brief.json') || exists('09-导演/edl.json')) && exists('09-导演/source-manifest.json')) stages.push('director-output', 'materials', 'production');
  if (requiredStage === 'production' && !stages.includes('production')) stages.push('production');
  if (exists('11-动画/render-manifest.json')) stages.push('final');
  if (requiredStage === 'final' || requiredStage === 'full') stages.push('accepted-final');
  let exitCode = 0;
  for (const stage of stages) {
    const result = gate(stage);
    process.stdout.write(result.stdout);
    process.stderr.write(result.stderr);
    if (result.status) exitCode = result.status;
  }
  if (exitCode) process.exit(exitCode);
  const checkedStates = steps.map((step) => ({...step, done: step.done()}));
  const importedPrefix = userProvidedInputsState().done;
  const actualIncomplete = checkedStates.filter((step) => !step.done && !(importedPrefix && ['①', '②', '③', '④', '⑤'].includes(step.id)));
  const incomplete = requiredStage === 'full' ? actualIncomplete : actualIncomplete.filter((step) => step.id !== '⑥' || !coverDeferralState().done);
  if (requiredStage === 'full' && actualIncomplete.length) {
    console.error('FAIL full workflow incomplete: ' + actualIncomplete.map((step) => step.id + step.name).join('、'));
    process.exit(1);
  }
  if (incomplete.length) console.log('INCOMPLETE next=' + incomplete[0].id + incomplete[0].name + '；PASS 仅表示当前已具备输入的机械 gate 通过');
  else console.log('PASS full workflow mechanical contracts');
  process.exit(0);
}

if (configResult.status !== 0) {
  console.log('# 编排状态\n\n状态：BLOCKED\n\n- 当前 gate：episode-config.json\n- 原因：' + (configResult.stderr || configResult.stdout).trim());
  process.exit(1);
}
if (['status', 'next'].includes(command)) {
  const preflight = vendorPreflightState();
  if (!preflight.done) {
    console.log('# 编排状态\n\n状态：BLOCKED\n\n- 当前 gate：vendor preflight\n- 原因：' + preflight.reason);
    process.exit(1);
  }
}

const states = steps.map((step) => ({...step, done: step.done()}));
const userProvidedInputs = userProvidedInputsState();
const calibration = calibrationState();
const deepScan = deepScanState();
const coverDeferred = coverDeferralState();
const fullAutomation = fullAutomationState();
const coverMayBeDeferredForRouting = coverDeferred.done && !animationState().done;
const importedContentPrefix = userProvidedInputs.done;
const routeIncomplete = (step) => !step.done && !(importedContentPrefix && ['①', '②', '③', '④', '⑤'].includes(step.id)) && !(step.id === '⑥' && coverMayBeDeferredForRouting);
let next = states.find(routeIncomplete);
const contentPrefixDone = importedContentPrefix || states.slice(0, 3).every((step) => step.done);
if (!importedContentPrefix && contentPrefixDone && calibration.scoreDone && !deepScan.done) next = states[4];
if (!importedContentPrefix && contentPrefixDone && calibration.scoreDone && deepScan.done && calibration.predictionStatus !== 'RECORDED') {
  next = {...states[3], name: '最终盲预测', skill: 'laohan-jiaozhun → cheat-on-content cheat-predict', output: '03-校准报告.md（prediction_status=RECORDED）'};
}
if (!importedContentPrefix && contentPrefixDone && calibration.done && deepScan.done && calibration.predictionStatus === 'RECORDED') {
  next = states.slice(5).find(routeIncomplete);
}
let mediaWindow = null;
if (gateState('director-output', 'Direct brief 契约未通过').done && !exists('11-动画/render-manifest.json')) {
  mediaWindow = mediaWindowState();
  if (mediaWindow.promptId === '07-network' || mediaWindow.promptId === '08-local-capture') next = {...states[10], name: mediaWindow.promptId === '07-network' ? '网络素材窗口' : '本机录屏窗口'};
  else if (mediaWindow.done && mediaWindow.promptId === '09-candidate') next = states[11];
}
if (fullAutomation.done && animationState().done && coverState().done && !finalizeHandoffState().done) {
  next = {id: 'FINALIZE', name: 'candidate验收与本地完结', skill: 'codex-direct-production', output: '10-finalize task-handoff（COMPLETED + artifact_gate=PASS）', promptId: '10-finalize', done: false};
}
const promptRoute = next
  ? safely(() => ({done: true, fields: promptFields(next, mediaWindow)}), '固定 Prompt 路由不合法')
  : {done: true, fields: ''};
const promptContractDrift = () => {
  console.error('PROMPT_SKILL_CONTRACT_DRIFT\n- ' + promptRoute.reason);
  process.exit(1);
};
if (command === 'next') {
  if (!promptRoute.done) promptContractDrift();
  const fields = promptRoute.fields;
  if (!next) console.log('# 下一步\n\n所有 ①—⑭ 标准产物已存在；进入 laohan-jiaozhun 的复盘与方法更新 gate。');
  else if (next.id === '⑪' && candidateReviewState().done && fullAutomation.done) console.log(`# 下一窗口：09-candidate 代理验收\n\nAUTO_CONTINUE_FULL_PIPELINE\nselection_mode: AGENT_PROXY\n${fields}\n\n- 只在09窗口完成candidate的完整观看QA，并用AGENT_PROXY记录接受或定向返工。
- 本窗口到candidate验收为止；封面、finalize与发布由后续独立Prompt路由。`);
  else if (next.id === '⑪' && candidateReviewState().done) console.log(`# 当前阶段：JEFFREY_REVIEW\n\n${fields}\n- ${candidateReviewState().reason}\n- 接受：使用V5.1验收完结提示词。\n- 不接受：直接说时间点或肉眼问题，执行端定向修改并输出下一版candidate；不需要另存修改模板。`);
  else if (fullAutomation.done && next.id === '⑥') console.log(`# 下一步：⑥秋芝03KV单方案三尺寸封面\n\nAUTO_CONTINUE_FULL_PIPELINE\ncover_scope: USE_DEFAULT_QIUZHI_COVER_SET\n${fields}\n\n- 执行者选择唯一语义模板，分别重构3:4、4:3、16:9三张真实成品；不得裁切或补边冒充。\n- 完成后独立路由10-finalize，不等待Jeffrey确认。`);
  else if (fullAutomation.done && next.id === '⑫') console.log(`# 下一步：⑫四平台自动发布\n\nAUTO_CONTINUE_FULL_PIPELINE\npublish_scope: FOUR_PLATFORM_AUTO_PUBLISH\n${fields}\n\n- 创建绑定当前final、输入记录SHA和本期授权的schema 9发布包。\n- 依次启动四个平台的 --auto-publish；热点尝试失败不阻断抖音。\n- 以12-发布四份 *-publish-results.jsonl 的PUBLISHED回执作为完成证据。`);
  else if (fullAutomation.done && next.skill === 'codex-direct-production') console.log(`# 下一步：${next.id}${next.name}\n\nAUTO_CONTINUE_FULL_PIPELINE\nHANDOFF_TO_CODEX\nepisode: ${basename(episodeDir)}\nexecutor: codex-direct-production\n${fields}\n\n- 需要落盘：${next.output}\n- 当前episode已授权AGENT_PROXY、默认秋芝封面组与四平台发布；不得增加Jeffrey确认卡点。`);
  else if (next.skill === 'codex-direct-production') console.log(`# 下一步：${next.id}${next.name}\n\nHANDOFF_TO_CODEX\nepisode: ${basename(episodeDir)}\nexecutor: codex-direct-production\n${fields}\n\n- 需要落盘：${next.output}\n- 前置：⑦真实拍摄及当前稿件合同必须保留；Claude Code不得代写⑧—⑪产物。`);
  else if (next.id === '①' && topicState().reason.includes('TOPIC_RESCAN_REQUIRED')) console.log(`# 当前阶段：TOPIC_RESCAN_REQUIRED\n\nplanned_iteration: true\nblocked: false\n${fields}\n\n- ${topicState().reason}\n- 保留Jeffrey的否决原因和下一轮扫描方向，在同一01任务重新执行三路扫描并生成新候选；不得进入②。`);
  else if (next.id === '①' && topicState().reason.includes('WAITING_FOR_JEFFREY_EMOTION_SELECTION')) console.log(`# 当前阶段：WAITING_FOR_JEFFREY_EMOTION_SELECTION（历史合同）\n\nplanned_manual_gate: true\nblocked: false\n${fields}\n\n- ${topicState().reason}\n- 历史episode情绪筛选合同；新期五步法合同无此门槛。`);
  else if (next.id === '①' && topicState().awaitingSelection) console.log(`# 当前阶段：AWAITING_TOPIC_SELECTION\n\nplanned_iteration: true\nblocked: false\n${fields}\n\n- ${topicState().reason}\n- 合法短名单已通过当前检查，继续在①完成正式选题。在同一01任务完成短名单审查，定出唯一AUTO_SELECTED并落盘最终选题；明确审核选中才写稿，不得进入②。`);
  else if (next.id === '①' && topicState().reason.includes('TOPIC_CONTRACT_BLOCKED')) console.log(`# 当前阶段：TOPIC_CONTRACT_BLOCKED\n\nblocked: true\n${fields}\n\n- ${topicState().reason}\n- 修正候选、筛选回执或最终选题的非法状态后重跑；不得进入②。`);
  else if (next.id === '②' && scriptState().reason.includes('WAITING_FOR_JEFFREY_INTERVIEW')) console.log(`# 当前阶段：WAITING_FOR_JEFFREY_INTERVIEW\n\nplanned_manual_gate: true\nblocked: false\n${fields}\n\n- ${scriptState().reason}\n- 一次只问一个能改变观点或结构的问题；采访完成后先交大纲。`);
  else if (next.id === '②' && scriptState().reason.includes('WAITING_FOR_JEFFREY_OUTLINE_APPROVAL')) console.log(`# 当前阶段：WAITING_FOR_JEFFREY_OUTLINE_APPROVAL\n\nplanned_manual_gate: true\nblocked: false\n${fields}\n\n- ${scriptState().reason}\n- 未确认前不得写全文或锁定前三秒钩子。`);
  else if (workflowMode === 'AUTONOMOUS_RUN' && ['①', '②', '③', '④', '⑤', '⑥'].includes(next.id)) console.log(`# 下一步：${next.id}${next.name}\n\nAUTO_CONTINUE_REQUIRED\nworkflow_mode: AUTONOMOUS_RUN\nstop_condition: ⑦\n${fields}\n\n- 路由：${next.skill}\n- 需要落盘：${next.output}\n- 前置：前一已完成步骤的产物必须保留；三个计划内Jeffrey门槛除外，其余成功后重跑 bianpai 并自动继续。`);
  else if (workflowMode === 'AUTONOMOUS_RUN' && next.id === '⑦') console.log(`# 下一步：⑦拍摄\n\nWAITING_FOR_JEFFREY_SHOOTING\nworkflow_mode: AUTONOMOUS_RUN\nplanned_manual_handoff: true\n\n- 需要落盘：${next.output}\n- 说明：到达计划内唯一拍摄交接；等 Jeffrey 拍摄，这不是 BLOCKED。`);
  else console.log(`# 下一步：${next.id}${next.name}\n\n${fields}\n- 路由：${next.skill}\n- 需要落盘：${next.output}\n- 前置：前一已完成步骤的产物必须保留。`);
  process.exit(0);
}

console.log('# 编排状态\n');
for (const step of states) {
  const detail = importedContentPrefix && ['①', '②', '③', '④', '⑤'].includes(step.id) ? ' · ' + userProvidedInputs.reason : step.id === '①' ? ' · ' + topicState().reason : step.id === '②' ? ' · ' + scriptState().reason : step.id === '③' ? ' · ' + complianceState().reason : step.id === '④' ? ' · ' + calibration.reason : step.id === '⑤' ? ' · ' + deepScan.reason : step.id === '⑥' ? ' · ' + (step.done ? coverState().reason : coverDeferred.done ? coverDeferred.reason : coverState().reason) : step.id === 'D1' ? ' · ' + directorDraftState().reason : step.id === 'D2' ? ' · ' + directorReviewState().reason : step.id === '⑦' ? ' · ' + shootingState().reason : step.id === '⑩' ? ' · ' + materialState().reason : step.id === '⑪' ? ' · ' + (candidateReviewState().done ? candidateReviewState().reason : animationState().reason) : step.id === '⑫' ? ' · ' + publishState().reason : step.id === '⑬' ? ' · ' + snapshotState().reason : step.id === '⑭' ? ' · ' + commentState().reason : '';
  const marker = (importedContentPrefix && ['①', '②', '③', '④', '⑤'].includes(step.id)) || (step.id === '④' && calibration.scoreDone && !calibration.done) || (step.id === '⑥' && !step.done && coverDeferred.done) ? '~' : step.done ? 'x' : ' ';
  console.log(`- [${marker}] ${step.id}${step.name} → ${step.output}${detail}`);
}
if (next) {
  if (!promptRoute.done) promptContractDrift();
  console.log(`\n当前唯一下一步：${next.id}${next.name}（${next.skill}）`);
  if (promptRoute.fields) console.log(promptRoute.fields);
  if (next.id === '⑪' && candidateReviewState().done && fullAutomation.done) console.log('AUTO_CONTINUE_FULL_PIPELINE selection_mode=AGENT_PROXY');
  else if (next.id === '⑪' && candidateReviewState().done) console.log('JEFFREY_REVIEW：接受则完结；不接受只需指出时间点或明显问题，不需要固定修改提示词。');
  else if (fullAutomation.done && ['⑥', '⑫'].includes(next.id)) console.log('AUTO_CONTINUE_FULL_PIPELINE cover_scope=USE_DEFAULT_QIUZHI_COVER_SET publish_scope=FOUR_PLATFORM_AUTO_PUBLISH');
  else if (fullAutomation.done && next.skill === 'codex-direct-production') console.log(`AUTO_CONTINUE_FULL_PIPELINE HANDOFF_TO_CODEX episode=${basename(episodeDir)} executor=codex-direct-production`);
  else if (next.skill === 'codex-direct-production') console.log(`HANDOFF_TO_CODEX episode=${basename(episodeDir)} executor=codex-direct-production`);
  else if (next.id === '①' && topicState().reason.includes('TOPIC_RESCAN_REQUIRED')) console.log('TOPIC_RESCAN_REQUIRED planned_iteration=true blocked=false');
  else if (next.id === '①' && topicState().reason.includes('WAITING_FOR_JEFFREY_EMOTION_SELECTION')) console.log('WAITING_FOR_JEFFREY_EMOTION_SELECTION planned_manual_gate=true blocked=false');
  else if (next.id === '①' && topicState().awaitingSelection) console.log('AWAITING_TOPIC_SELECTION planned_iteration=true blocked=false');
  else if (next.id === '①' && topicState().reason.includes('TOPIC_CONTRACT_BLOCKED')) console.log('TOPIC_CONTRACT_BLOCKED blocked=true');
  else if (next.id === '②' && scriptState().reason.includes('WAITING_FOR_JEFFREY_INTERVIEW')) console.log('WAITING_FOR_JEFFREY_INTERVIEW planned_manual_gate=true blocked=false');
  else if (next.id === '②' && scriptState().reason.includes('WAITING_FOR_JEFFREY_OUTLINE_APPROVAL')) console.log('WAITING_FOR_JEFFREY_OUTLINE_APPROVAL planned_manual_gate=true blocked=false');
  else if (workflowMode === 'AUTONOMOUS_RUN' && ['①', '②', '③', '④', '⑤', '⑥'].includes(next.id)) console.log('AUTO_CONTINUE_REQUIRED workflow_mode=AUTONOMOUS_RUN stop_condition=⑦');
  else if (workflowMode === 'AUTONOMOUS_RUN' && next.id === '⑦') console.log('WAITING_FOR_JEFFREY_SHOOTING planned_manual_handoff=true blocked=false');
}
else console.log('\n全部标准产物已存在；进入复盘与方法更新 gate。');
