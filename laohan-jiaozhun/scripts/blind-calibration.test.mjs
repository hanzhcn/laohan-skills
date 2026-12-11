import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,realpathSync,renameSync,rmSync,symlinkSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {test} from 'node:test';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {digest,json,packet} from './native-review.mjs';

const cli=fileURLToPath(new URL('blind-calibration.mjs',import.meta.url));
const ids=['ER','HP','QL','NA','AB','SR','SAT'];
test('isolated receipt, forecast revisions and observation boundary', () => {
  const temp=realpathSync(mkdtempSync(join(tmpdir(),'blind-calibration-'))), root=join(temp,'project');
  try {
    const home=join(temp,'home'), ep=join(root,'episodes','synthetic'), form='tutorial-video';
    const write=(f,s)=>{mkdirSync(dirname(f),{recursive:true});writeFileSync(f,s);};
    const put=(f,obj)=>write(f,json(obj));
    const archive=join(home,'Documents/laohanvideo归档/episodes');
    const run=(cmd,extra=[],target=ep)=>spawnSync(process.execPath,[cli,cmd,target,...extra],{encoding:'utf8',env:{...process.env,HOME:home,LAOHAN_EPISODE_ARCHIVE_ROOT:archive}});
    const rubric={schema_version:1,version:'fixture',content_form:form,dimensions:ids.map(id=>({id,definition:id,weight:1,applicability:'all'})),formula:'mean*2'};
    put(join(root,'calibration/laohan/rubrics',form,'rubric.json'),rubric);
    put(join(ep,'00-选题.json'),{content_form:form,experiment:{observation_window:'T+1'}});
    put(join(ep,'00-编排/vendor-preflight.json'),{schema_version:6});
    write(join(root,'scripts/check-calibration-phase.mjs'),"import {existsSync} from 'node:fs'; if(process.argv[2].startsWith(process.env.LAOHAN_EPISODE_ARCHIVE_ROOT+'/') && (process.argv[3]!=='input' || process.argv[4]!=='--archive-readonly')) process.exit(1); if(process.argv[3]==='prediction' && !existsSync(process.argv[2]+'/clear')) process.exit(1);");
    const relative='03-盲评/prediction.json';
    function sample(script) {
      write(join(ep,'01-口播稿.md'),script);
      const hash=digest(script), base=join(ep,'03-盲评/inputs',hash), id=randomUUID(), receiptDir=join(home,'.local/state/laohan-jiaozhun/native-v1',id);
      put(join(base,'rubric.json'),rubric);write(join(base,'anonymous.md'),script);
      const binding={episode:'synthetic',project_sha256:digest(root),script_sha256:hash,anonymous_sha256:hash,rubric_sha256:digest(json(rubric)),content_form:form};
      put(join(base,'manifest.json'),{...binding,schema_version:1,rubric_version:rubric.version});
      // This is a controlled local ledger in a disposable HOME, never a provider call or an installed receipt.
      const input=packet(script,rubric,1), answer=JSON.stringify({dimensions:ids.map(id=>({id,score:2,quote:script,reason:'稿中可见'})),forecast:{metric:'plays',unit:'count',evidence_level:'COLD_START',horizon_days:1,rationale:'无基线'}});
      const rec={request_id:id,reviewer_session_id:id,producer_session_id:'different',provider:'zhipu-coding-plan',model:'glm-test',service_message_id:'msg_'+id,
        input,input_sha256:digest(input),answer,response_sha256:digest(answer),binding,outcome:'success',tools:[],completed_at:'2020-01-01T00:00:00.000Z'};
      const ref=join(ep,'03-盲评/reviews',hash+'.json');put(ref,{request_id:id,response_sha256:rec.response_sha256});
      const ledger=join(receiptDir,'receipt.json');
      assert.notEqual(run('check-score').status,0,'episode-only JSON must be rejected');
      put(ledger,rec);
      const transcript=join(receiptDir,'config/projects/synthetic',id+'.jsonl');
      const lines=[{type:'user',sessionId:id,message:{content:input}},{type:'assistant',sessionId:id,message:{id:rec.service_message_id,model:rec.model,content:[{type:'text',text:answer}]}}];
      write(transcript,lines.map(x=>JSON.stringify(x)).join('\n')+'\n');
      return {hash,rec,ledger,transcript,lines};
    }
    const first=sample('先画一格，再查漏。');
    // Exercise the production review entry with a local counting transport. No credentials or provider request.
    const spy = join(temp,'transport-spy'), calls = join(temp,'calls.txt');
    const spyCli = join(spy,'blind-calibration.mjs');
    write(spyCli,readFileSync(cli));
    write(join(spy,'native-review.mjs'),
      "export * from "+JSON.stringify(pathToFileURL(join(dirname(cli),'native-review.mjs')).href)+";\n"+
      "import {appendFileSync} from 'node:fs'; export function runReview(){appendFileSync("+JSON.stringify(calls)+",'call\\n');throw Error('local counting transport');}");
    const ref=join(ep,'03-盲评/reviews',first.hash+'.json'), saved=readFileSync(ref);
    rmSync(ref);write(calls,'');
    const attempt=()=>spawnSync(process.execPath,[spyCli,'review',ep,'--authorize-external'],{encoding:'utf8',env:{...process.env,HOME:home}});
    for (const path of ['06-拍摄素材/raw.mp4','06-拍摄素材/shooting-record.json','07-剪辑/clean.mp4','07-剪辑/final.mp4','11-动画/render-manifest.json','12-发布/publish-record.json','12-发布/new-platform-publish-results.jsonl','14-评论/comments.jsonl']) {
      const artifact=join(ep,path);
      write(artifact,'synthetic');
      const result=attempt();
      assert.equal(result.status,1);
      assert.equal(readFileSync(calls,'utf8'),'','native calls with '+path);
      assert.equal(existsSync(ref),false,'no episode receipt may be minted');
      rmSync(artifact);
    }
    put(join(ep,'episode-config.json'),{shooting_contract:{orientation:'landscape',performer_kind:'human'}});
    assert.match(attempt().stderr,/local counting transport/);
    assert.equal(readFileSync(calls,'utf8'),'call\n','a draft before filming can request one review');
    write(ref,saved);
    {const r=run('check-score');assert.equal(r.status,0,r.stderr);}
    put(first.ledger,{...first.rec,producer_session_id:first.rec.request_id});
    assert.notEqual(run('check-score').status,0);
    put(first.ledger,first.rec);
    const broken=structuredClone(first.lines);broken[1].message.content.push({type:'tool_use'});
    write(first.transcript,broken.map(x=>JSON.stringify(x)).join('\n')+'\n');
    assert.notEqual(run('check-score').status,0);
    write(first.transcript,first.lines.map(x=>JSON.stringify(x)).join('\n')+'\n');
    assert.notEqual(run('freeze').status,0);write(join(ep,'clear'),'true');
    assert.equal(run('freeze').status,0);
    const initial=readFileSync(join(ep,relative),'utf8');
    assert.equal(run('freeze').status,0);assert.equal(readFileSync(join(ep,relative),'utf8'),initial);
    const second=sample('先画两格，分别核对。');
    assert.notEqual(run('check-prediction').status,0);
    assert.equal(run('freeze').status,0);
    assert.equal(readFileSync(join(ep,'03-盲评/predictions',first.hash+'.json'),'utf8'),initial);
    put(join(ep,'12-发布/publish-record.json'),{aweme_id:'demo',published_at:new Date(Date.now()+1000).toISOString()});
    assert.notEqual(run('freeze').status,0,'must not sign after publication');
    assert.equal(run('check-prediction').status,0);
    put(join(ep,'13-数据/snapshots.jsonl'),{aweme_id:'demo',measurement_role:'TARGET',observation_window:'T+1',observed_at:new Date().toISOString(),metrics:{plays:40}});
    assert.notEqual(run('check-reveal').status,0,'cannot reveal early');
    put(join(ep,'00-编排/vendor-preflight.json'),{schema_version:5});
    assert.notEqual(run('check-score').status,0);
    put(join(ep,'00-编排/vendor-preflight.json'),{schema_version:6});
    mkdirSync(archive,{recursive:true});
    const archived=join(archive,'synthetic'), args=['--archive-project',root];
    const frozen=readFileSync(join(ep,relative));
    renameSync(ep,archived);
    for(const cmd of ['check-score','check-prediction']) {
      const result=run(cmd,args,archived);
      assert.equal(result.status,0,result.stderr);
    }
    assert.equal(run('check-prediction',[],archived).status,1);
    for(const cmd of ['review','freeze','check-reveal']) {
      assert.equal(run(cmd,args,archived).status,1);
      assert.equal(run(cmd,[],archived).status,1);
    }
    assert.equal(run('check-prediction',['--archive-project',home],archived).status,1);
    const link=join(archive,'other');symlinkSync(archived,link);
    assert.equal(run('check-prediction',args,link).status,1);
    const elsewhere=join(temp,'elsewhere');renameSync(archived,elsewhere);
    assert.equal(run('check-prediction',args,elsewhere).status,1);
    assert.deepEqual(readFileSync(join(elsewhere,relative)),frozen);
    assert.ok(second.hash!==first.hash);
  } finally {rmSync(temp,{recursive:true,force:true});}
});
