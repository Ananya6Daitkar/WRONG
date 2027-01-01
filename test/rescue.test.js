import test from 'node:test';
import assert from 'node:assert/strict';
import {choose,resolvePlan,replay,planBatch,makeBatch} from '../app/rescue.js';
test('A single redirect would silently break 30 correct routes',()=>{
 const b=makeBatch(),p=planBatch(b);
 assert.deepEqual([p.baseline.wrong,p.blanket.wrong,p.blanket.regressions,p.after.right,p.after.held,p.after.wrong],[60,30,30,90,10,0]);
 assert.equal(p.plans.A.kind,'direct');assert.equal(p.plans.B.field,'session');
 assert.deepEqual(p.plans.B.pair,['B-001','B-021']);assert.equal(p.plans.C.kind,'review');
});
test('Visitor has no ID, no clock and no geolocation',()=>{
 const p=planBatch(makeBatch()).plans.B;
 assert.equal(resolvePlan(p,'Morning'),'East');assert.equal(resolvePlan(p,'Afternoon'),'North');
 for(const s of ['',null,undefined,'morning','B-001','Amber','North'])assert.equal(resolvePlan(p,s),null);
});
test('Direct when unanimous, alternative when zone works, abstain on ambiguity or static pins',()=>{
 for(const [variant,kind,field,held] of [['all','direct',undefined,10],['zone','ask','zone',10],['ambiguous','review',undefined,60],['static','review',undefined,60]]){
  const p=planBatch(makeBatch(variant));
  assert.deepEqual([p.plans.B.kind,p.plans.B.field,p.after.held,p.after.wrong],[kind,field,held,0]);
 }
});
test('No release after a missing, repeated or unexpected ID, version change or unverified inventory',()=>{
 for(const f of [x=>x.rows.pop(),x=>x.rows[0].id=x.rows[1].id,x=>x.rows[0].id='unissued',x=>x.rev='rev5',x=>x.inventoryVerified=false,x=>x.rows[0].link='E',x=>x.rows[0].current='East']){
  const b=makeBatch();f(b);assert.equal(planBatch(b).blocked,true);
 }
});
test('Missing source and stale paper instructions force a hold',()=>{
 for(const f of [x=>x.links.B.owned=false,x=>x.links.B.complete=false,x=>x.links.B.count++,x=>x.rows[40].goal=null,x=>x.rows[40].printedGate='North',x=>x.rows[40].stable=[]]){
  const b=makeBatch();f(b);assert.equal(planBatch(b).plans.B.kind,'review');
 }
});
test('Replay rejects an intentionally reversed route table',()=>{
 const b=makeBatch(),p=planBatch(b);p.plans.B.choices.reverse();
 for(const c of p.plans.B.choices)c.gate=c.gate==='North'?'East':'North';
 const errors=replay(b.rows,p.plans);
 assert.deepEqual([errors.wrong,errors.regressions,errors.firstError],[50,30,'B-001']);
});
test('Independent exhaustive oracle for all 256 two-gate assignments of eight printed slips',()=>{
 // Order has two identical copies for every session and zone combination.
 const rows=makeBatch().rows.filter(r=>r.link==='B'&&(+r.id.slice(2)<=4||(+r.id.slice(2)>=21&&+r.id.slice(2)<=24)));
 const meta={...makeBatch().links.B,count:8};
 const counts={direct:0,ask:0,review:0};
 // bit masks: all one gate, AM/PM split, Amber/Indigo split. All others need more evidence.
 for(let mask=0;mask<256;mask++){
  const group=rows.map((r,i)=>({...r,goal:mask&(1<<i)?'East':'North'}));
  const p=choose(group,meta);const kind=p.kind==='keep'?'direct':p.kind;
  const truth=[0,255].includes(mask)?'direct':[15,240,85,170].includes(mask)?'ask':'review';
  assert.equal(kind,truth);counts[kind]++;
  const s=replay(group,{B:p});assert.equal(s.wrong,0);assert.equal(s.right,truth==='review'?0:8);
 }
 assert.deepEqual(counts,{direct:2,ask:4,review:250});
});
test('All 10,000 structured records are replayed without sampling',()=>{
 const b=makeBatch('session',100),p=planBatch(b);
 assert.deepEqual([p.after.right,p.after.wrong,p.after.held,p.blanket.regressions],[9000,0,1000,3000]);
});
