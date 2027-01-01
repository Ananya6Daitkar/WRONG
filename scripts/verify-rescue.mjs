// Extra integration test. npm install --no-save @napi-rs/canvas if not provisioned.
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {pdfRows} from '../app/read.js';
import {makeBatch,planBatch} from '../app/rescue.js';
const cn=createRequire(process.env.NM?process.env.NM+'/package.json':import.meta.url)('@napi-rs/canvas');
for(const k of ['Path2D','DOMMatrix','ImageData'])globalThis[k]=cn[k];
const pdf=await import('../app/vendor/pdf.min.mjs');
pdf.GlobalWorkerOptions.workerSrc=pathToFileURL(process.cwd()+'/app/vendor/pdf.worker.min.mjs').href;
const slips=[];
for(const n of [1,2,3]){
 const bytes=new Uint8Array(readFileSync('app/examples/shared-'+n+'.pdf'));
 const block=await pdfRows(bytes,()=>{},{pdf,canvas:cn.createCanvas,fonts:process.cwd()+'/app/vendor/fonts/',directionsSlip:true});
 slips.push(...block);
}
const b=makeBatch(),index=new Map(b.rows.map(r=>[r.id,r]));
assert.equal(slips.length,100);
b.rows=slips.map(s=>{
 const expected=index.get(s.id);assert.ok(expected);
 assert.deepEqual(s,{id:expected.id,session:expected.session,zone:expected.zone,qr:'https://demo.wronggate.invalid/go/'+expected.link});
 const {id,session,zone,qr}=s;
 return {...expected,id,session,zone,link:qr.slice(-1)};
});
const p=planBatch(b);
assert.equal(p.blocked,false);
assert.deepEqual([p.baseline.wrong,p.blanket.regressions,p.after.right,p.after.wrong,p.after.held],[60,30,90,0,10]);
console.log(JSON.stringify({slips:slips.length,uniqueCodes:new Set(slips.map(s=>s.qr)).size,...p},null,2));
