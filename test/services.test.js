import test from 'node:test';
import assert from 'node:assert/strict';
import {evidence,handle} from '../server/evidence.js';
const url=new URL('https://test/api/evidence?case=clinic&mode=live'), direct=new URL(url.href.replace('live','direct'));
const key={PRODUCK_API_KEY:'synthetic-secret'};
const city={results:[{name:'London',country_code:'GB',latitude:51.507,longitude:-.127,timezone:'Europe/London'}]};
const wiki={query:{geosearch:[{dist:50,title:'Charing Cross'}]}};
test('No credentials or invalid case sends nothing',async()=>{
 let count=0;const f=async()=>{count++};assert.equal((await evidence(url,{},f)).status,'Setup required');
 assert.equal((await evidence(new URL('https://test/api/evidence?case=custom&mode=live'),key,f)).status,'Review');assert.equal(count,0);
});
test('MCP discovery, dependent execution, redaction and mixed JSON/SSE (mock server)',async()=>{
 const calls=[];
 const fetcher=async(u,opts)=>{
  assert.equal(u,'https://agentic.tryproduck.com/mcp');assert.ok(opts.headers.Authorization.endsWith(key.PRODUCK_API_KEY));
  const r=JSON.parse(opts.body);let value;
  calls.push(r.params?.name||r.method);
  if(r.method==='initialize')value={protocolVersion:'2025-06-18'};
  else if(r.method==='notifications/initialized')return new Response(null,{status:202});
  else if(r.method==='tools/list')value={tools:[{name:'search'},{name:'execute'}]};
  else{
   const code=r.params.arguments.code;let data;
   if(r.params.name==='search'){
    assert.match(code,/produck\.search\("[^"]+", \{"provider":/);const geo=code.includes('open-meteo-geocoding');
    data={candidates:[{method:'POST',routeId:'wrong',path:'/search'},{method:'GET',routeId:geo?'geo':'wiki',path:geo?'/v1/search':'/page/summary/{title}',auth_status:'public'}]};
   }else if(code.includes('"geo"')){assert.match(code,/"query":\{"name":"London"/);data=city}
   else{assert.match(code,/"title":"London"/);data={coordinates:{lat:51.50,lon:-.12}}}
   value={structuredContent:{result:r.params.name==='search'?data:{status:200,body:data,body_truncated:false},error:null}};
  }
  const payload=JSON.stringify({jsonrpc:'2.0',id:r.id,result:value});
  return new Response(r.id%2?'data: '+payload+'\n\n':payload);
 };
 const out=await evidence(url,key,fetcher);assert.equal(out.status,'City checked');assert.deepEqual(out.landmarks,['London']);assert.ok(!JSON.stringify(out).includes(key.PRODUCK_API_KEY));assert.deepEqual(calls.slice(-4),['search','execute','search','execute'])
});
test('Unauthorized responses are not retried or echoed',async()=>{
 let n=0;const r=await evidence(url,key,async()=>{n++;return new Response(key.PRODUCK_API_KEY,{status:401})});assert.equal(n,1);assert.equal(r.status,'Review');assert.ok(!JSON.stringify(r).includes(key.PRODUCK_API_KEY))
});
test('A transient rate limit retries before continuing',async()=>{
 let n=0;const data=await evidence(direct,{},async u=>{if(!n++)return new Response('',{status:429});return Response.json(u.includes('wikipedia')?wiki:city)});
 assert.equal(data.status,'City checked');assert.equal(n,3);assert.ok(data.events[0].includes('retry'));
});
test('Failure after partial evidence never confirms the city',async()=>{
 const out=await evidence(direct,{},async u=>Response.json(u.includes('wikipedia')?{}:city));
 assert.equal(out.status,'Review');assert.ok(!out.city)
});
test('Read-only handler and no source leakage',async()=>{
 const answer=await handle(new Request('https://demo.test/api/evidence',{method:'POST'}),{},()=>{});assert.equal(answer.status,405);
 const x=await handle(new Request('https://demo.test/'),{},f=>f==='index.html'?'ok':undefined);assert.equal(await x.text(),'ok')
});
