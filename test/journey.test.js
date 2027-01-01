import {test} from 'node:test';
import assert from 'node:assert/strict';
import {handle} from '../server/evidence.js';

async function run(query='',opts={}){
 const trace=[],secret='do-not-display-this-value',requests=[];
 let failures=opts.failures||0;
 const fetcher=async (url,init)=>{
  const {id,method,params}=JSON.parse(init.body);
  requests.push(init.body);
  const reply=result=>Response.json({id,jsonrpc:'2.0',result});
  if(method==='initialize')return reply({protocolVersion:'2025-06-18'});
  if(method==='notifications/initialized')return new Response(null,{status:202});
  if(method==='tools/list')return reply({tools:[{name:'search'},{name:'execute'}]});
  const {code}=params.arguments;
  const routes={'open-meteo-geocoding':'/v1/search',wikipedia:'/page/summary/{title}',graphhopper:'/route'};
  const provider=Object.keys(routes).find(k=>code.includes(k)),path=routes[provider],routeId=provider+':get:'+path;
  trace.push(params.name+' '+provider);
  const wrap=result=>reply({structuredContent:{error:null,result,logs:[]}});
  if(params.name==='search')return wrap({candidates:[{routeId,method:'GET',path,provider,auth_status:opts.denied===provider?'connect_required':'public'}]});
  if(failures-->0)return wrap({status:opts.status,body:{message:secret},headers:{'retry-after':opts.delay||0}});
  let body;
  if(provider==='open-meteo-geocoding')body={results:[{name:'Bengaluru',country_code:'IN',latitude:12.97194,longitude:77.59369}]};
  if(provider==='wikipedia')body={coordinates:{lat:opts.wrongCity?55:12.97888,lon:77.59167}};
  if(provider==='graphhopper'){
   const {query:q}=JSON.parse(code.slice(code.indexOf('call(')+5,-1));
   assert.equal(q.profile,'foot');assert.equal(q.point.length,2);
   body={paths:[{time:347201,distance:457.581,snapped_waypoints:{coordinates:q.point.map(v=>v.split(',').map(Number).reverse())}}]};
   if(opts.badSnap)body.paths[0].snapped_waypoints.coordinates[1]=[0,0];
  }
  return wrap({route_id:routeId,status:200,body,body_truncated:!!opts.truncated});
 };
 const r=await handle(new Request('https://test/api/journey?'+query),{PRODUCK_API_KEY:secret,...opts.env},null,fetcher,!!opts.hosted);
 const data=await r.json();
 assert.ok(!JSON.stringify(data).includes(secret));
 assert.ok(requests.every(b=>!b.includes(secret)&&!b.includes('B-0')&&!b.includes('Morning')));
 return {data,trace,requests};
}
test('Session replay joins live-format sources with synthetic wrong routes only',async()=>{
 const {data,trace}=await run();
 assert.equal(data.status,'Replayed');assert.equal(data.walk.exposed,30);
 assert.equal(data.walk.personMinutes,174);assert.equal(data.walk.metres,458);assert.equal(data.walk.seconds,347);
 assert.deepEqual(trace,['search open-meteo-geocoding','execute open-meteo-geocoding','search wikipedia','execute wikipedia','search graphhopper','execute graphhopper']);
 const flipped=(await run('change=session&flip=B-003')).data;
 assert.equal(flipped.walk.exposed,31);assert.equal(flipped.result.after.held,60);
 assert.equal((await run('change=static')).data.walk.from,'North');
});
test('Unanimous moves skip the walk. Missing tickets or partial issuer configuration make no calls',async()=>{
 const {data,trace}=await run('change=all');assert.equal(data.walk,null);assert.equal(trace.length,4);
 assert.equal((await run('change=incomplete')).requests.length,0);
 assert.equal((await run('',{env:{WG_APPROVAL_PAGE:'partial'}})).requests.length,0);
});
test('Provider permission, off-city, truncated and incorrectly snapped results are withheld',async()=>{
 for(const opt of [{denied:'wikipedia'},{wrongCity:true},{badSnap:true},{truncated:true},{status:401,failures:1},{status:429,delay:9,failures:1}]){
  const {data,trace}=await run('',opt);assert.equal(data.status,'Review');assert.equal(data.result,undefined);assert.equal(data.walk,undefined);
  if(opt.status)assert.equal(trace.length,2);
  if(opt.denied)assert.equal(trace.at(-1),'search wikipedia');
 }
});
test('A temporary upstream status can retry a read without leaking provider content',async()=>{
 const {data,trace}=await run('',{status:503,failures:1});assert.equal(data.status,'Replayed');assert.equal(trace.length,7);
 assert.match(data.events.join(' '),/503 · retry 1/);
});


test('The public site reuses map data but recomputes ticket counts and holds for every change', async()=>{
 const fresh=await run('',{hosted:true,env:{WG_APPROVAL_PAGE:'not-for-visitors'}});
 assert.equal(fresh.data.status,'Replayed');assert.equal(fresh.data.cached,false);
 const changed=await run('change=session&flip=B-003',{hosted:true});
 assert.equal(changed.requests.length,0);assert.equal(changed.data.cached,true);
 assert.equal(changed.data.checkedAt,fresh.data.checkedAt);assert.equal(changed.data.walk.exposed,31);
 assert.equal(changed.data.result.after.held,60);
 const reverse=await run('change=static',{hosted:true});
 assert.equal(reverse.data.cached,false);assert.equal(reverse.data.walk.from,'North');
});
test('Hosted cross-site requests and private issuer requests do not reach Produck',async()=>{
 const env={PRODUCK_API_KEY:'fake',WG_GITHUB_OWNER:'x',WG_GITHUB_REPO:'y',WG_APPROVAL_PAGE:'a'.repeat(32)};
 let calls=0;
 const api=(path,headers={})=>handle(new Request('https://test/api/'+path,{headers}),env,null,()=>{calls++},true);
 assert.equal((await api('journey',{'Sec-Fetch-Site':'cross-site'})).status,403);
 assert.equal((await (await api('rescue')).json()).status,'Review');
 assert.equal(calls,0);
});
