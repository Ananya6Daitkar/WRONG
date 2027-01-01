import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {rescueEvidence,handle} from '../server/evidence.js';
const fixture=readFileSync('data/westbridge.json','utf8');
const page='a'.repeat(32),commit='b'.repeat(40);
const config={PRODUCK_API_KEY:'mock-api-secret',WG_APPROVAL_PAGE:page,WG_GITHUB_OWNER:'demo',WG_GITHUB_REPO:'test'};
const go=async({moves='A-001..A-040,B-001..B-020',stale=false,approved=true,body=fixture,auth=200}={})=>{
 const trace=[];let reads=0;
 const fetcher=async(url,opts)=>{
  assert.equal(url,'https://agentic.tryproduck.com/mcp');
  if(auth!==200)return new Response('hidden',{status:auth});
  const r=JSON.parse(opts.body);let result;
  if(r.method==='initialize')result={protocolVersion:'2025-06-18'};
  else if(r.method==='notifications/initialized')return new Response(null,{status:202});
  else if(r.method==='tools/list')result={tools:[{name:'search'},{name:'execute'}]};
  else{
   const c=r.params.arguments.code;
   const provider=c.includes('notion')?'notion':'github';
   trace.push(r.params.name+' '+provider);
   assert.ok(!c.includes(config.PRODUCK_API_KEY)&&!c.includes('B-001'));
   let data;
   if(r.params.name==='search')data={candidates:[{method:'GET',path:provider==='notion'?'/v1/pages/{page_id}':'/repos/{owner}/{repo}/contents/{path}',routeId:provider,provider}]};
   else if(provider==='notion'){
    assert.ok(c.includes(page));reads++;
    data={id:page,last_edited_time:stale&&reads>1?'version2':'version1',properties:{
     Event:{title:[{plain_text:'westbridge'}]},Approved:{checkbox:approved},Edition:{number:4},Commit:{rich_text:[{plain_text:commit}]},Moves:{rich_text:[{plain_text:moves}]}
    }};
   }else{
    assert.ok(c.includes(commit)&&c.includes('data/westbridge.json'));
    data={type:'file',encoding:'base64',content:btoa(body),path:'data/westbridge.json'};
   }
   result={content:[{type:'text',text:JSON.stringify({result:r.params.name==='search'?data:{status:200,body:data},error:null})}]};
  }
  return Response.json({id:r.id,result,jsonrpc:'2.0'});
 };
 const report=await rescueEvidence(config,fetcher);
 assert.ok(!JSON.stringify(report).includes(config.PRODUCK_API_KEY));
 return {report,trace};
};
test('Mocked hosted workflow binds inventory to approval and checks again',async()=>{
 const {report,trace}=await go();
 assert.deepEqual(trace,['search notion','execute notion','search github','execute github','search notion','execute notion']);
 assert.equal(report.status,'Replayed');assert.equal(report.result.after.right,90);assert.equal(report.result.plans.B.field,'session');
});
test('The second service alone cannot approve a change. The moves actually determine the plan.',async()=>{
 const {report}=await go({moves:'A-001..A-040,B-001..B-050'});
 assert.equal(report.result.plans.B.kind,'direct');
 assert.equal((await go({moves:'B-004'})).report.result.plans.B.kind,'review');
 const denied=await go({approved:false});assert.equal(denied.trace.length,2);assert.equal(denied.report.status,'Review');
});
test('Stale approval, altered inventory, authentication error and invalid ranges are held',async()=>{
 for(const opts of [{body:fixture.replace('B-001','G-888')},{stale:true},{auth:401},{moves:'B-020,B-020'},{moves:'B-001..A-012'},{moves:'A-041'},{moves:'A-002..A-001'}]){
  const {report}=await go(opts);assert.equal(report.status,'Review');assert.ok(!report.result);
 }
});
test('Unconfigured pilot sends nothing. Ambiguous local paths are refused.',async()=>{
 const r=await rescueEvidence({},()=>{throw Error('Unexpected call')});
 assert.equal(r.status,'Review');assert.match(r.message,/Configure/);
 assert.equal((await handle(new Request('https://example.test//file'),{},()=>{throw Error('outside')})).status,400);
});
