import {makeBatch,planBatch} from '../app/rescue.js';
// Only controlled read routes. Public city checks and a separate synthetic pilot. Never send uploaded files to an API.
const scenarios={exam:['Bengaluru','IN','Bangalore'],clinic:['London','GB','London'],campus:['San Luis Obispo','US','San Luis Obispo, California']};
const endpoint='https://agentic.tryproduck.com/mcp';
const UA='WrongGate/1.0 (educational venue audit; public city checks only)';
class Stop extends Error{}
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function request(fetcher,url,opts,events,tries=2){
 for(let i=0;i<=tries;i++){
  let res;
  try{res=await fetcher(url,{...opts,redirect:'error',signal:AbortSignal.timeout(12000)})}catch{
   if(i===tries)throw new Stop('Connection failed or timed out. Local work is preserved.');
  }
  if(res?.ok)return res;
  if([401,403].includes(res?.status))throw new Stop('Authentication failed. Verify access before retrying.');
  if(res&&res.status!==429&&res.status!==408&&res.status<500)throw new Stop('Provider rejected this operation (HTTP '+res.status+').');
  if(i===tries)throw new Stop('Retry limit reached. No decision was inferred from the outage.');
  const pause=Number(res?.headers?.get('retry-after'))||0;
  if(pause>3)throw new Stop('Rate limited. Wait before rerunning the check.');
  events.push('Transient failure · retry '+(i+1)+' of '+tries);
  await wait(Math.max(220*2**i,pause*1000));
 }
}
async function responseValue(res,id){
 const body=await res.text();
 if(!body)return {};
 if(body.length>1500000)throw new Stop('Provider response exceeded the evidence limit.');
 if(body.trim().startsWith('{'))return JSON.parse(body);
 const data=body.split(/\r?\n/).filter(l=>l.startsWith('data:')).map(l=>{try{return JSON.parse(l.slice(5))}catch{return null}}).find(r=>r?.id===id);
 if(!data)throw new Stop('No matching MCP result was returned.');
 return data;
}
// Decode the MCP tool envelope separately from the upstream HTTP response.
function toolResult(raw){
 let value=raw?.structuredContent??raw?.content?.[0]?.text??raw;
 if(typeof value==='string')value=JSON.parse(value);
 if(!value||value.error)throw new Stop('The router could not run the read. Check the provider connection and try again.');
 return Object.hasOwn(value,'result')?value.result:value;
}
async function connect(key,fetcher,events){
 let id=0;
 const headers={'Authorization':'Bearer '+key,'Content-Type':'application/json','Accept':'application/json, text/event-stream'};
 async function rpc(method,params,notify=false){
  const n=++id;
  const body=JSON.stringify({jsonrpc:'2.0',...(!notify?{id:n}:{}),method,params});
  const res=await request(fetcher,endpoint,{method:'POST',headers:{...headers},body},events,notify?0:2);
  const session=res.headers.get('mcp-session-id');if(session)headers['Mcp-Session-Id']=session;
  if(notify)return;
  const message=await responseValue(res,n);
  if(message.id!==n||message.error||message.result?.isError)throw new Stop('Hosted MCP could not complete '+(params?.name||method)+'. Verify the router schema and account permissions.');
  return message.result;
 }
 const init=await rpc('initialize',{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'WrongGate',version:'1.0.0'}});
 if(!init?.protocolVersion)throw new Stop('Invalid initialization response.');
 headers['MCP-Protocol-Version']=init.protocolVersion;
 await rpc('notifications/initialized',{},true);
 const catalog=await rpc('tools/list',{});
 if(!['search','execute'].every(name=>catalog.tools?.some(t=>t.name===name)))throw new Stop('Required MCP tools missing.');
 events.push('MCP initialized · search and execute available');
 const invoke=async(name,code)=>toolResult(await rpc('tools/call',{name,arguments:{code}}));
 return async(provider,query,paths,queryParams,pathParams={})=>{
  const discover='async () => await produck.search('+JSON.stringify(query)+', '+JSON.stringify({provider,limit:5})+')';
  const result=await invoke('search',discover);
  const routes=Array.isArray(result)?result:result?.candidates||result?.routes||[];
  const r=routes.find(item=>item.method==='GET'&&paths.includes(item.path)&&(!item.provider||item.provider===provider));
  if(!r||typeof r.routeId!=='string'||r.routeId.length>300)throw new Stop('No compatible read-only '+provider+' route. Review the live catalog.');
  events.push('search · '+provider+' · GET '+r.path);
  if(r.auth_status&&!['instant','public','ready'].includes(r.auth_status))throw new Stop('Connect '+provider+' in Produck before running this check.');
  const args=JSON.stringify({route_id:r.routeId,...(Object.keys(queryParams).length?{query:queryParams}:{}),...(Object.keys(pathParams).length?{path_params:pathParams}:{})});
  const code='async () => await produck.call('+args+')';
  for(let attempt=0;attempt<3;attempt++){
   const data=await invoke('execute',code);
   if(data?.route_id&&data.route_id!==r.routeId)throw new Stop('Provider response did not match the requested route.');
   const status=data?.status;
   if(!Number.isInteger(status))throw new Stop('Missing upstream HTTP status for '+provider+'.');
   if([401,403].includes(status))throw new Stop('Access denied by '+provider+'. Check its connection in Produck.');
   if(status===429||status===408||status>=500){
    if(attempt===2)throw new Stop('Retry limit reached for '+provider+'. No decision made.');
    const hint=data.headers?.['retry-after']??data.headers?.['Retry-After']??0;
    const pause=Number.isFinite(+hint)?+hint*1000:Date.parse(hint)-Date.now();
    if(!Number.isFinite(pause)||pause>3000)throw new Stop('Wait before retrying '+provider+'.');
    events.push('execute · '+provider+' · HTTP '+status+' · retry '+(attempt+1)+' of 2');
    await wait(Math.max(250*2**attempt,pause));
    continue;
   }
   if(status<200||status>=300||data.body_truncated||!data.body)throw new Stop('No complete '+provider+' response (HTTP '+status+').');
   events.push('execute · '+provider+' · HTTP '+status);
   return data.body;
  }
 };
}
export async function evidence(url,env={},fetcher=fetch,sharedRoute=null,events=[]){
 const key=url.searchParams.get('case'),mode=url.searchParams.get('mode');
 if(!Object.hasOwn(scenarios,key)||!['live','direct'].includes(mode))return {status:'Review',message:'Select a supported public example.',events};
 if(mode==='live'&&!env.PRODUCK_API_KEY)return {status:'Setup required',message:'Configure the server secret PRODUCK_API_KEY. Local verification is still available.',events};
 const [place,country,title]=scenarios[key];
 try{
  const route=sharedRoute||(mode==='live'?await connect(env.PRODUCK_API_KEY,fetcher,events):null);
  const direct=async u=>(await request(fetcher,u,{headers:{'User-Agent':UA,'Accept':'application/json'}},events)).json();
  const params={name:place,count:8,language:'en',countryCode:country};
  const response=route?await route('open-meteo-geocoding','search city',['/v1/search','/search'],params):await direct('https://geocoding-api.open-meteo.com/v1/search?'+new URLSearchParams(params));
  const hit=response?.results?.find(t=>t.country_code===country&&[title.toLowerCase(),place.toLowerCase()].includes(t.name?.toLowerCase())&&Number.isFinite(t.latitude)&&Number.isFinite(t.longitude)&&Math.abs(t.latitude)<=90&&Math.abs(t.longitude)<=180);
  if(!hit)throw new Stop('The expected city and country could not be resolved.');
  const lat=hit.latitude,lon=hit.longitude;
  events.push('Resolved '+place+' · '+country+' · '+lat.toFixed(3)+', '+lon.toFixed(3));
  const wikiArgs={action:'query',list:'geosearch',gscoord:lat+'|'+lon,gsradius:5000,gslimit:4,format:'json'};
  let wiki;
  if(route){
    const article=hit.name===place?title:hit.name;
    wiki=await route('wikipedia','page summary',['/page/summary/{title}'],{},{title:article.replaceAll(' ','_')});
  }else wiki=await direct('https://en.wikipedia.org/w/api.php?'+new URLSearchParams(wikiArgs));
  const landmarks=(wiki?.query?.geosearch||[]).filter(x=>Number.isFinite(x.dist)&&x.dist<=5000&&typeof x.title==='string').slice(0,4).map(x=>x.title.slice(0,100));
  if(!landmarks.length&&Number.isFinite(wiki?.coordinates?.lat)&&Number.isFinite(wiki?.coordinates?.lon)&&Math.abs(wiki.coordinates.lat-lat)<0.25&&Math.abs(wiki.coordinates.lon-lon)<0.25)landmarks.push(title);
  if(!landmarks.length)throw new Stop('No nearby article positions confirmed the city. Review manually.');
  events.push('Wikipedia · '+landmarks.length+' nearby reference points');
  return {city:place,country,lat,lon,zone:String(hit.timezone||'').slice(0,60),landmarks,status:'City checked',message:'Geocoding and public reference data agree on the region. The register remains authoritative.',events};
 }catch(error){return {status:'Review',message:error instanceof Stop?error.message:'Unexpected provider response. No inference made.',events}}
}
// Synthetic Westbridge pilot only. No raw Notion response or repository text leaves the server.
export async function rescueEvidence(env={},fetcher=fetch){
 const events=[];
 const stop=message=>({status:'Review',message,events});
 const {PRODUCK_API_KEY:key,WG_APPROVAL_PAGE:page,WG_GITHUB_OWNER:owner,WG_GITHUB_REPO:repo}=env;
 if(!key||!page||!owner||!repo)return stop('Configure the server key, approval page and GitHub repository first.');
 if(!/^(?:[a-f0-9]{32}|[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})$/i.test(page)||
  !/^[a-z0-9][a-z0-9-]{0,38}$/i.test(owner)||!/^[a-z0-9][a-z0-9._-]{0,95}$/i.test(repo))return stop('Invalid pilot source configuration.');
 try{
  const route=await connect(key,fetcher,events);
  const readApproval=async()=>{
   const obj=await route('notion','retrieve a page',['/v1/pages/{page_id}','/pages/{page_id}'],{},{page_id:page});
   if(obj?.id?.replaceAll('-','').toLowerCase()!==page.replaceAll('-','').toLowerCase()||obj.archived||obj.in_trash||!obj.last_edited_time)throw new Stop('Approval unavailable or archived.');
   const p=obj.properties;
   const moves=p?.Moves?.rich_text?.map(i=>i.plain_text).join(''),sha=p?.Commit?.rich_text?.map(i=>i.plain_text).join('');
   if(!p?.Approved?.checkbox||p.Approved.checkbox!==true||p?.Event?.title?.[0]?.plain_text!=='westbridge'||p.Event.title.length!==1||p?.Edition?.number!==4||
      !moves||moves.length>1200||!/^[AB0-9,.-]+$/.test(moves)||!/^[a-f0-9]{40}$/.test(sha||''))throw new Stop('Missing approval, revision or routing rule.');
   return {moves,sha,version:obj.last_edited_time};
  };
  const a=await readApproval();
  const file=await route('github','get repository content',['/repos/{owner}/{repo}/contents/{path}'],{ref:a.sha},{owner,repo,path:'data/westbridge.json'});
  if(file?.type!=='file'||file.path!=='data/westbridge.json'||file.encoding!=='base64'||typeof file.content!=='string'||file.content.length>200000)throw new Stop('Unexpected inventory file.');
  const b=JSON.parse(atob(file.content.replace(/\s/g,'')));
  const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  // Permit only the fixed, non-personal print fixture, even if the repository is private.
  const reference=makeBatch();
  if(!eq(b,{event:'westbridge',edition:4,links:reference.links,ids:reference.ids,rows:reference.rows.map(({goal,...r})=>r)}))throw new Stop('The inventory does not match the issued Westbridge fixture.');
  const again=await readApproval();
  if(!eq(a,again))throw new Stop('Approval changed during the run. Start a new review.');
  const moved=new Set();
  for(const part of a.moves.split(',')){
   const m=/^([AB])-([0-9]{3})(?:[.][.]([AB])-([0-9]{3}))?$/.exec(part);
   if(!m||(m[3]&&m[3]!==m[1])||Number(m[4]||m[2])<Number(m[2]))return stop('Invalid move list. Check the approved ranges.');
   for(let i=Number(m[2]);i<=Number(m[4]||m[2]);i++){
    const id=m[1]+'-'+String(i).padStart(3,'0');
    if(!b.ids.includes(id)||moved.has(id))return stop('Unknown or repeated move.');
    moved.add(id);
   }
  }
  const goals=new Map(b.rows.map(r=>[r.id,r.link==='C'?null:moved.has(r.id)?'East':'North']));
  const result=planBatch({rows:b.rows.map(r=>({...r,goal:goals.get(r.id)})),links:b.links,ids:b.ids,inventoryVerified:true,rev:a.sha,approvedRev:again.sha});
  if(result.blocked)return stop(result.reason);
  events.push('Re-read approval and replayed all '+b.ids.length+' issued slips');
  return {status:'Replayed',events,moved:[...moved],revision:a.sha.slice(0,8),result};
 }catch(err){return stop(err instanceof Stop?err.message:'Source response could not be validated. No change proposed.')}
}
// A real walking estimate for two illustrative points. Neither point identifies a real entrance.
const sampleGates={East:[12.97828,77.59649],North:[12.97612,77.59911]};
function metres(a,b){
 const rad=Math.PI/180,dx=(a[1]-b[1])*Math.cos((a[0]+b[0])*rad/2);
 return Math.hypot(a[0]-b[0],dx)*111195;
}
// Store only validated public route evidence. Never cache ticket decisions, credentials or issuer reads.
// A busy Worker must not await a network promise owned by a different request.
const publicChecks=new Map();
const recentChecks=[];
async function publicCheck(key,run){
 const now=Date.now(),prior=publicChecks.get(key);
 if(prior?.expires>now)return {...prior.data,cached:true,events:[...prior.data.events,'Reused recent location data · '+prior.data.checkedAt]};
 while(recentChecks.length&&recentChecks[0]<=now-60000)recentChecks.shift();
 if(prior?.busy||recentChecks.length>=8)return {status:'Review',message:'Public checks are busy. Try again in a minute.',events:[]};
 recentChecks.push(now);
 publicChecks.set(key,{busy:true});
 try{
  const value=await run();
  if(['City checked','Verified'].includes(value.status)){
   const data={...value,checkedAt:new Date().toISOString()};
   publicChecks.set(key,{expires:Date.now()+300000,data});
   return data;
  }
  return value;
 }finally{
  if(publicChecks.get(key)?.busy)publicChecks.delete(key);
 }
}
async function checkRoute(direction,env,fetcher){
 const events=[];
 const stop=message=>({status:'Review',message,events});
 if(!env.PRODUCK_API_KEY)return stop('Set PRODUCK_API_KEY on the server to check this route.');
 try{
  const route=await connect(env.PRODUCK_API_KEY,fetcher,events);
  const region=await evidence(new URL('https://example.invalid/api/evidence?case=exam&mode=live'),env,fetcher,route,events);
  if(region.status!=='City checked')return stop(region.message);
  if(Object.values(sampleGates).some(p=>metres(p,[region.lat,region.lon])>5000))return stop('The sample points fall outside the confirmed area.');
  let walk=null;
  if(direction){
   const from=direction,to=from==='East'?'North':'East';
   const ends=[sampleGates[from],sampleGates[to]];
   const data=await route('graphhopper','route',['/route'],{point:ends.map(p=>p.join(',')),profile:'foot',points_encoded:false,calc_points:true,instructions:false});
   const path=data.paths?.[0],snaps=path?.snapped_waypoints?.coordinates;
   if(!Array.isArray(snaps)||snaps.length!==2||!ends.every((p,i)=>Array.isArray(snaps[i])&&snaps[i].length===2&&snaps[i].every(Number.isFinite)&&metres(p,[snaps[i][1],snaps[i][0]])<100)||
      !Number.isFinite(path.distance)||path.distance<metres(...ends)-200||path.distance>10000||
      !Number.isSafeInteger(path.time)||path.time<=0||path.time>14400000)throw new Stop('No validated walking path between the two sample points.');
   walk={from,to,metres:Math.round(path.distance),seconds:Math.round(path.time/1000),durationMs:path.time};
   events.push('Walking estimate · '+from+' to '+to+' · '+walk.metres+' m per example trip');
  }else events.push('No bulk routing error. Walking lookup skipped.');
  return {status:'Verified',city:region.city,checkedAt:new Date().toISOString(),walk,events};
 }catch(e){return stop(e instanceof Stop?e.message:'Unable to verify the route. No walking estimate issued.')}
}
async function journey(plan,env,fetcher,hosted){
 if(plan.result.blocked)return {status:'Review',message:plan.result.reason,events:[]};
 const count=plan.result.blanket.wrong;
 const direction=count?(plan.mode==='static'?'North':'East'):null;
 const read=()=>checkRoute(direction,env,fetcher);
 const info=hosted?await publicCheck('walk:'+direction,read):await read();
 if(info.status!=='Verified')return info;
 const walk=info.walk?{...info.walk,exposed:count,personMinutes:Math.round(count*info.walk.durationMs/60000)}:null;
 const events=[...info.events,'Replayed '+plan.issued+' synthetic tickets. No published changes.'];
 return {...plan,status:'Replayed',source:'region',city:info.city,checkedAt:info.checkedAt,cached:!!info.cached,walk,events};
}
export async function handle(req,env={},asset,fetcher=fetch,hosted=false){
 const url=new URL(req.url);
 if(req.method!=='GET')return new Response('GET only',{status:405});
 if(hosted){
  env={PRODUCK_API_KEY:env.PRODUCK_API_KEY};
  if(url.pathname.startsWith('/api/')&&req.headers.get('sec-fetch-site')==='cross-site')return new Response('Open the demo to run this check.',{status:403});
 }
 if(url.pathname==='/api/plan'||url.pathname==='/api/journey'){
   const mode=url.searchParams.get('change')||'session',flip=url.searchParams.get('flip');
   const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
   if(!['session','zone','all','static','incomplete','ambiguous'].includes(mode)||url.searchParams.getAll('flip').length>1||url.searchParams.getAll('change').length>1)return reply({error:'Choose a supported gate change.'},400);
   const b=makeBatch(mode);
   if(flip!==null){
    const row=b.rows.find(r=>r.link==='B'&&r.id===flip);
    if(!row)return reply({error:'Choose one of the 50 shared slips.'},400);
    row.goal=row.goal==='East'?'North':'East';
   }
   const result=planBatch(b);
   const examples=b.rows.filter(r=>r.link==='B').map(({id,session,zone,goal})=>({id,session,zone,goal}));
   const plan={source:'simulation',revision:b.rev,mode,flip,issued:b.ids.length,received:b.rows.length,examples,result};
   if(url.pathname==='/api/plan')return reply(plan);
   if(env.WG_APPROVAL_PAGE||env.WG_GITHUB_OWNER||env.WG_GITHUB_REPO)return reply(await rescueEvidence(env,fetcher));
   return reply(await journey(plan,env,fetcher,hosted));
 }
 if(url.pathname==='/api/rescue')return Response.json(await rescueEvidence(env),{headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
 if(url.pathname==='/api/evidence'){
   const name=url.searchParams.get('case'),mode=url.searchParams.get('mode');
   const read=()=>evidence(url,env,fetcher);
   const data=hosted&&Object.hasOwn(scenarios,name)&&['live','direct'].includes(mode)
      ?await publicCheck('city:'+name+':'+mode,read):await read();
   return Response.json(data,{headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
 }
 const path=url.pathname==='/'?'index.html':url.pathname.slice(1);
 if(path.startsWith('/')||path.includes('//')||!/^[a-z0-9._\/-]+$/i.test(path)||path.includes('..'))return new Response('Invalid path',{status:400});
 const bytes=await asset(path);if(bytes===undefined)return new Response('File not found',{status:404});
 const type={js:'text/javascript',mjs:'text/javascript',css:'text/css',html:'text/html',svg:'image/svg+xml',ttf:'font/ttf',woff2:'font/woff2',webp:'image/webp',txt:'text/plain',csv:'text/csv',pdf:'application/pdf'}[path.split('.').pop()]||'text/plain';
 return new Response(bytes,{headers:{'content-type':type,'content-security-policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self' blob: data:; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'; connect-src 'self'",'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Cache-Control':path.startsWith('vendor/')?'private, max-age=3600':'no-cache'}});
}
