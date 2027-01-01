import test from 'node:test';
import assert from 'node:assert/strict';
import {handle} from '../server/evidence.js';
import {readFile} from 'node:fs/promises';
const get=(path)=>handle(new Request('https://demo.test'+path),{},async f=>readFile(new URL('../app/'+f,import.meta.url)).catch(()=>undefined));
const plan=async suffix=>(await get('/api/plan'+suffix)).json();
test('The opening loads the production client, licensed fonts and compressed photograph',async()=>{
 const home=await (await get('/')).text();
 assert.match(home,/One QR[.]/);assert.match(home,/Try live demo/);
 for(const [file,mime] of [['inter.woff2','font/woff2'],['concourse.webp','image/webp'],['launch.js','text/javascript'],['launch.css','text/css']]){
  const r=await get('/story/'+file);assert.equal(r.status,200);assert.equal(r.headers.get('content-type'),mime);
 }
 assert.ok((await (await get('/story/concourse.webp')).arrayBuffer()).byteLength<250000);
 assert.match(await (await get('/audit.html')).text(),/main.js/);
});
test('Server selects a routing field based on the proposed change',async()=>{
 const s=await plan('?change=session'),z=await plan('?change=zone');
 assert.equal(s.result.plans.B.field,'session');assert.equal(z.result.plans.B.field,'zone');
 assert.equal(s.result.blanket.regressions,30);assert.equal(z.result.blanket.regressions,25);
 assert.equal(s.source,'simulation');assert.equal(s.examples.length,50);
});
test('Reversing each individual shared slip changes a separable batch into a conflict',async()=>{
 const base=await plan('');
 for(const {id,goal} of base.examples){
  const r=await plan('?change=session&flip='+id);
  assert.notEqual(r.examples.find(t=>t.id===id).goal,goal);
  assert.equal(r.result.plans.B.kind,'review');assert.equal(r.result.after.held,60);assert.equal(r.result.after.wrong,0);
 }
 assert.deepEqual(await plan(''),base);
});
test('Static pins do not redirect, unresolved sources never produce forecasts',async()=>{
 assert.equal((await plan('?change=static')).result.plans.B.kind,'review');
 assert.equal((await plan('?change=all')).result.plans.B.kind,'direct');
 assert.equal((await plan('?change=incomplete')).result.blocked,true);
 const missing=await (await get('/api/rescue')).json();assert.equal(missing.status,'Review');assert.ok(!missing.result);
});
test('Only explicit synthetic gate cases and single-ticket reversals are accepted',async()=>{
 for(const params of ['?change=live','?flip=A-000','?change=all&change=zone','?flip=B-001&flip=B-002','?flip=B-051']){
  const res=await get('/api/plan'+params);assert.equal(res.status,400);assert.equal(res.headers.get('cache-control'),'no-store');
 }
});
