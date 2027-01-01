import test from 'node:test';
import assert from 'node:assert/strict';
import {audit,repair,benchmark,readPin,csv,parseCSV,fields,ticketFields,meters} from '../app/agent.js';
import {cases,regions,sample} from '../app/examples.js';
import {readFileSync as read} from 'node:fs';
for(const k of Object.keys(cases)){
 test(k+' / independent test files and closed swap',()=>{
  const d=sample(k), f=n=>read('app/examples/'+k+'-'+n+'.csv','utf8');
  const reg=parseCSV(f('register'),fields),input=parseCSV(f('tickets'),ticketFields);
  assert.deepEqual(input,d.input);
  const a=audit(input,reg.reverse(),25,regions[k]);
  assert.equal(a.decision,'Hold');assert.equal(a.hidden,2);assert.equal(a.cycles.length,1);
  assert.equal(audit(repair(a,[0,1]),reg,25,regions[k]).decision,'Aligned');
  assert.equal(audit(repair(a,[0]),reg).counts.Mismatch,1);
  assert.deepEqual(input,d.input);
 });
 test(k+' / all paired permutations',()=>{
   const b=benchmark(cases[k].register);assert.equal(b.length,24);assert.equal(b.filter(x=>x.caught).length,23);assert.equal(b.filter(x=>x.simple).length,0);assert.ok(b.every(x=>x.wrong===x.caught));
 });
}
test('Missing or repeated IDs block repair',()=>{
 const {input,reg}=sample('exam','missing');
 const a=audit(input,reg);assert.equal(a.decision,'Review');assert.equal(a.result[0].ref,null);
 assert.deepEqual(repair(a,[0]),input);
 assert.equal(audit(input,[...reg,reg[0]]).result[1].state,'Review');
 assert.equal(audit([...input,input[1]],reg).result[1].state,'Review');
 assert.equal(audit(input.slice(1,3),reg).decision,'Review')
});
test('Wrong London independently escalates, even with an internally consistent list',()=>{
 const {input,reg}=sample('clinic','city');
 assert.equal(audit(input,reg).decision,'Aligned');
 const a=audit(input,reg,25,regions.clinic);
 assert.equal(a.decision,'Review');assert.equal(a.result[0].distance,0);assert.ok(a.result[0].offset>5000000);
 assert.deepEqual(repair(a,[0]),input);
});
test('Wrong entrance despite a correct pin',()=>{const {input,reg}=sample('campus','gate');const r=audit(input,reg).result[0];assert.equal(r.kind,'Wrong entrance');assert.equal(r.distance,0)});
test('QR swap and invalid QR differ',()=>{for(const m of ['qr','bad']){const {input,reg}=sample('exam',m);const a=audit(input,reg);assert.equal(a.decision,m==='qr'?'Hold':'Review');assert.equal(a.hidden,0)}});
test('Tolerances, approximate campus offset and antimeridian',()=>{
 const {input,reg}=sample('exam','clean');input[0].qr='geo:12.8939,77.563782';
 assert.equal(audit(input,reg,5).decision,'Hold');assert.equal(audit(input,reg,25).decision,'Aligned');
 assert.ok(Math.abs(meters(reg[0],reg[1])-17571)<2);assert.ok(meters({lat:0,lon:179.999},{lat:0,lon:-179.999})<225)
});
test('Unsafe or ambiguous links never become coordinates',()=>{
 for(const p of ['https://maps.google.com.attacker.invalid/?q=1,2','geo:91,2','https://maps.google.com/?q=1,2&q=3,4','file:///etc/passwd','https://www.google.com/maps?query=1,2&destination=3,4','https://maps.app.goo.gl/a','',null])assert.equal(readPin(p),null);
 for(const p of ['geo:1,-2','https://www.google.com/maps/search/?api=1&query=1%2C-2','https://maps.apple.com/?ll=1,-2'])assert.deepEqual(readPin(p),{lat:1,lon:-2});
});
test('CSV commas, Unicode, quotes, formulas and malformed rows',()=>{
 const data=sample('exam').input;
 data[0].venue='शाळा, "A"';assert.deepEqual(parseCSV(csv(data,ticketFields),ticketFields),data);
 data[0].venue='=1+2';assert.throws(()=>parseCSV(csv(data,ticketFields),ticketFields));
 assert.throws(()=>parseCSV('id,venue\nA,B',ticketFields));assert.throws(()=>parseCSV('id,venue\n"A,B',['id','venue']));
});

