#!/usr/bin/env node
import {existsSync,linkSync,lstatSync,mkdirSync,readdirSync,readFileSync,realpathSync,renameSync,unlinkSync,writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {homedir} from 'node:os';
import {randomUUID} from 'node:crypto';
import {basename,dirname,join,resolve} from 'node:path';
import {digest,json,packet,readReceipt,requireThat as check,runReview} from './native-review.mjs';

const ids=['ER','HP','QL','NA','AB','SR','SAT'];
const read = (base,rel) => {
  const path=join(base,rel);
  check(lstatSync(path).isFile() && realpathSync(path)===path && path.startsWith(base+'/'),'要求普通项目文件 '+rel);
  return readFileSync(path,'utf8');
};
const parse=(base,rel)=>JSON.parse(read(base,rel));
function sealed(path,bytes) {
  mkdirSync(dirname(path),{recursive:true,mode:0o700});
  check(realpathSync(dirname(path))===dirname(path),'证据父目录不得经过链接');
  if (existsSync(path)) {check(read(dirname(path),basename(path))===bytes,'已有不同证据，拒绝覆盖');return;}
  const temp=path+'.'+randomUUID()+'.tmp';
  writeFileSync(temp,bytes,{flag:'wx',mode:0o400});
  try { linkSync(temp,path); } finally { unlinkSync(temp); }
}
function phase(root,episode,stage,flags=[]) {
  const p=join(root,'scripts/check-calibration-phase.mjs');
  read(root,'scripts/check-calibration-phase.mjs');
  const result=spawnSync(process.execPath,[p,episode,stage,...flags],{encoding:'utf8'});
  check(result.status===0, '项目 '+stage+' 门未通过：'+(result.stderr||'未满足时点或检查条件').trim());
}
function context(ep, archiveProject, command) {
  const episode = resolve(ep);
  check(realpathSync(episode) === episode && lstatSync(episode).isDirectory(), '期目录须为真实目录');
  const archive = resolve(process.env.LAOHAN_EPISODE_ARCHIVE_ROOT || join(homedir(),'Documents/laohanvideo归档/episodes'));
  const parent = dirname(episode);
  let root = dirname(parent);
  if (archiveProject) {
    root = resolve(archiveProject);
    check(realpathSync(root) === root && lstatSync(root).isDirectory() &&
      realpathSync(archive) === archive && parent === archive && archive !== root && !archive.startsWith(root + '/') &&
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(basename(episode)), '只读归档须位于配置的仓外归档根下并指定真实原项目');
    // Prove project ownership before calling any code in the supplied checkout.
    const hash = digest(read(episode,'01-口播稿.md'));
    const ref = parse(episode,'03-盲评/reviews/'+hash+'.json');
    const rec = readReceipt(ref.request_id);
    check(rec.binding.project_sha256 === digest(root) && rec.binding.episode === basename(episode) &&
      rec.binding.script_sha256 === hash && ref.response_sha256 === rec.response_sha256, '归档与原项目或独立回执不符');
  } else {
    check(basename(parent) === 'episodes' && episode !== archive && !episode.startsWith(archive+'/'), '归档须用只读命令及 --archive-project 指定原项目');
  }
  if (command === 'review' || command === 'freeze') ensureUnrevealed(episode);
  check(parse(episode,'00-编排/vendor-preflight.json').schema_version===6,'历史期只读，继续须明确迁移');
  phase(root,episode,'input',archiveProject ? ['--archive-readonly'] : []);
  const topic=parse(episode,'00-选题.json'), form=topic.content_form;
  check(['tutorial-video','opinion-video'].includes(form),'当前内容类型无效');
  const horizon=/^T\+([1-9]\d*)$/.exec(topic.experiment?.observation_window);
  check(horizon && Number.isSafeInteger(Number(horizon[1])),'缺①预登记观察窗');
  const script=read(episode,'01-口播稿.md'), hash=digest(script), base='03-盲评/inputs/'+hash+'/';
  const manifest=parse(episode,base+'manifest.json'), anon=read(episode,base+'anonymous.md'), raw=read(episode,base+'rubric.json'), rubric=JSON.parse(raw);
  const binding={episode:basename(episode),project_sha256:digest(root),content_form:form,script_sha256:hash,anonymous_sha256:digest(anon),rubric_sha256:digest(raw)};
  check(manifest.schema_version===1 && ['script_sha256','anonymous_sha256','rubric_sha256','content_form'].every(k=>manifest[k]===binding[k]) &&
    manifest.rubric_version===rubric.version && rubric.content_form===form && read(root,'calibration/laohan/rubrics/'+form+'/rubric.json')===raw,'匿名包未绑定本期稿件及所属准则');
  check(Array.isArray(rubric.dimensions) && rubric.dimensions.length===ids.length && ids.every(id=>rubric.dimensions.some(d=>d.id===id)),'lane 准则必须有七个不同维度');
  check(anon.trim() && !/^(?:作者|发布者|账号|实际播放量|实绩|预测结果|历史评分|author|actual_views|published_at|aweme_id)\s*[:：]/im.test(anon),'匿名稿含作者、预测或实绩标签');
  return {episode,root,binding,hash,anon,rubric,days:Number(horizon[1]),input:packet(anon,rubric,Number(horizon[1]))};
}
function output(text,c) {
  const trimmed=text.trim(), fenced=/^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  const out=JSON.parse(fenced?fenced[1]:trimmed);
  check(Array.isArray(out.dimensions) && out.dimensions.length===7 && ids.every(id=>out.dimensions.some(d=>d.id===id && Number.isInteger(d.score) && d.score>=0 && d.score<=5 && typeof d.reason==='string' && d.reason.trim() && typeof d.quote==='string' && d.quote.trim() && c.anon.includes(d.quote))),'评分缺维度、合法整数、稿内原句或理由');
  const f=out.forecast;
  check(f?.metric==='plays' && f.unit==='count' && f.horizon_days===c.days && typeof f.rationale==='string' && f.rationale.trim(),'指标、单位、时窗或依据不完整');
  check(f.evidence_level==='COLD_START' || (f.evidence_level==='UNCALIBRATED_INTERVAL' && Number.isSafeInteger(f.lower) && Number.isSafeInteger(f.upper) && f.lower>=0 && f.upper>=f.lower),'缺冷启动声明或有效预测范围');
  return out;
}
function ensureUnrevealed(episode) {
  const artifacts = [
    '00-编排/user-provided-inputs.json', '06-拍摄素材/raw.mp4', '06-拍摄素材/shooting-record.json',
    '07-剪辑/clean.mp4', '07-剪辑/final.mp4', '11-动画/render-manifest.json',
    '12-发布/publish-record.json', '13-数据/snapshots.jsonl', '14-评论/comments.jsonl', '14-评论/retro-handoff.json',
    ...['douyin','weixin_channels','xiaohongshu','bilibili'].map(p => '12-发布/'+p+'-publish-results.jsonl'),
  ];
  const started = artifacts.find(path => existsSync(join(episode,path)));
  check(!started, '已有拍摄、制作、发布或实绩证据，禁止补评或重签：'+started);
  const publish = join(episode,'12-发布');
  if (existsSync(publish)) {
    check(realpathSync(publish) === publish, '发布目录不得经过链接');
    const receipt = readdirSync(publish).find(name => name.endsWith('-publish-results.jsonl') && lstatSync(join(publish,name)).size > 0);
    check(!receipt, '已有平台回执，禁止补评或重签');
  }
}
function rawScore(c,ref) {
  const rec=readReceipt(ref.request_id);
  check(Object.keys(c.binding).every(k=>rec.binding[k]===c.binding[k]) && rec.input===c.input && rec.response_sha256===ref.response_sha256,'独立席回执不属于本期、稿件、准则或受保护原始答复');
  const out=output(rec.answer,c);
  return {schema_version:1,content_form:c.binding.content_form,script_sha256:c.hash,rubric_sha256:c.binding.rubric_sha256,
    request_id:rec.request_id,score_sha256:rec.response_sha256,dimensions:out.dimensions,forecast:out.forecast};
}
function score(c) {return rawScore(c,parse(c.episode,'03-盲评/reviews/'+c.hash+'.json'));}
const revision=c=>'03-盲评/predictions/'+c.hash+'.json';
function verifyPrediction(c,current) {
  const rev=revision(c), data=read(c.episode,rev), mirror=read(c.episode,'03-盲评/prediction.json');
  const p=JSON.parse(data);
  check(data===mirror && p.schema_version===1 && p.episode===c.binding.episode && p.script_sha256===c.hash && p.score_sha256===current.score_sha256 &&
    p.request_id===current.request_id && p.rubric_sha256===current.rubric_sha256 && JSON.stringify(p.forecast)===JSON.stringify(current.forecast) && Number.isFinite(Date.parse(p.frozen_at)), '当前预测与冻结版本/盲评不匹配');
  const rec=readReceipt(current.request_id);
  check(Date.parse(p.frozen_at)>=Date.parse(rec.completed_at) && read(dirname(rec.audit_path),'freeze.json')===data,'预测与期外冻结回执不符');
  return {...current,prediction_file:'03-盲评/prediction.json',prediction_revision_file:rev,prediction_sha256:digest(data),frozen_at:p.frozen_at};
}
function run() {
  const [cmd,ep,...flags]=process.argv.slice(2);
  check(ep && ['review','freeze','check-score','check-prediction','check-reveal'].includes(cmd),'用法：blind-calibration.mjs review|freeze|check-score|check-prediction|check-reveal <episode>');
  let archiveProject;
  if (flags.includes('--archive-project')) {
    check(['check-score','check-prediction'].includes(cmd) && flags.length===2 && flags[0]==='--archive-project' && flags[1] && !flags[1].startsWith('--'), '仅 check-score/check-prediction 可使用 --archive-project <原项目>');
    archiveProject = flags[1];
  } else {
    check(!flags.length || (cmd==='review' && flags.length===1 && flags[0]==='--authorize-external'),'未知或不适用的校准参数');
  }
  const c=context(ep,archiveProject,cmd);
  if(cmd==='review') {
    ensureUnrevealed(c.episode);
    const refPath=join(c.episode,'03-盲评/reviews',c.hash+'.json');
    if(existsSync(refPath)) return score(c);
    check(flags.includes('--authorize-external'),'review 需已获准外发匿名稿后显式加 --authorize-external');
    const producer=process.env.CODEX_THREAD_ID || process.env.CLAUDE_CODE_SESSION_ID || process.env.LAOHAN_PRODUCER_SESSION_ID;
    const rec=runReview(c.input,c.binding,producer);
    const ref={request_id:rec.request_id,response_sha256:rec.response_sha256};
    rawScore(c,ref); ensureUnrevealed(c.episode);
    sealed(refPath,json(ref));return score(c);
  }
  const current=score(c);
  if(cmd==='check-score') return current;
  if(cmd==='freeze') {
    phase(c.root,c.episode,'prediction');ensureUnrevealed(c.episode);
    const rec=readReceipt(current.request_id), proofPath=join(dirname(rec.audit_path),'freeze.json');
    const p={schema_version:1,episode:c.binding.episode,script_sha256:c.hash,rubric_sha256:current.rubric_sha256,request_id:current.request_id,
      score_sha256:current.score_sha256,forecast:current.forecast,frozen_at:new Date().toISOString()};
    if(!existsSync(proofPath)) sealed(proofPath,json(p));
    const bytes=read(dirname(proofPath),'freeze.json');
    const dir=join(c.episode,'03-盲评'), ptr=join(dir,'prediction.json');
    sealed(join(c.episode,revision(c)),bytes);
    phase(c.root,c.episode,'prediction'); ensureUnrevealed(c.episode);
    check(digest(read(c.episode,'01-口播稿.md'))===c.hash,'登记期间源稿已变');
    if(!existsSync(ptr) || read(dir,'prediction.json')!==bytes) {
      const temp=join(dir,'.prediction-'+randomUUID()+'.tmp');
      writeFileSync(temp,bytes,{flag:'wx',mode:0o400});renameSync(temp,ptr);
    }
  }
  const p=verifyPrediction(c,current);
  if(cmd!=='check-reveal') return p;
  phase(c.root,c.episode,'reveal');
  const pub=parse(c.episode,'12-发布/publish-record.json'), rows=read(c.episode,'13-数据/snapshots.jsonl').trim().split(/\r?\n/).map(line=>JSON.parse(line));
  const obs=rows.find(row=>row.measurement_role==='TARGET' && row.observation_window==='T+'+c.days && String(row.aweme_id)===String(pub.aweme_id) && Number.isSafeInteger(row.metrics?.plays) && row.metrics.plays>=0);
  check(Date.parse(pub.published_at)>Date.parse(p.frozen_at) && obs && Date.parse(obs.observed_at)<=Date.now() && Date.parse(obs.observed_at)>=Date.parse(pub.published_at)+c.days*86400000,'实绩不属于本期预登记窗口或预测晚于发布');
  return {...p,observed:{metric:'plays',unit:'count',value:obs.metrics.plays,observed_at:obs.observed_at}};
}
try {console.log(JSON.stringify(run()));} catch(e) {console.error('PENDING '+e.message);process.exitCode=1;}
