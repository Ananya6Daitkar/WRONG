// Plan changes to an organizer-controlled directions page. No admission credentials.
export const allowed = {session:['Morning','Afternoon'],zone:['Amber','Indigo']};
const gates=['North','East'];
const fields=Object.keys(allowed);
const okGate=g=>gates.includes(g);
const hold=(reason,pair=[])=>({kind:'review',reason,pair});
const validValue=(row,f)=>allowed[f].includes(row[f]) && row.stable?.includes(f);

// Each displayed answer must map to exactly one approved gate.
function partition(rows,field) {
 const pairs=new Map(),example=new Map();
 for(const r of rows){
  if(!validValue(r,field))return {error:'Missing or unverified printed field'};
  const v=r[field];
  if(pairs.has(v)&&pairs.get(v)!==r.goal)return {error:'One answer has two gates',pair:[example.get(v),r.id]};
  pairs.set(v,r.goal);example.set(v,r.id);
 }
 return {choices:[...pairs].map(([label,gate])=>({label,gate}))};
}
export function choose(rows,meta){
 if(!rows.length||!meta||!meta.complete||meta.count!==rows.length)return hold('Incomplete link inventory');
 if(!meta.owned||!meta.dynamic)return hold('Fixed or unowned destination. Reissue or notify separately.');
 if(!okGate(meta.current)||rows.some(r=>!okGate(r.goal)))return hold('Missing approved gate');
 if(rows.some(r=>r.printedGate&&r.printedGate!==r.goal))return hold('Stale printed directions require a separate correction');
 const first=rows[0],other=rows.find(r=>r.goal!==first.goal);
 if(!other)return {kind:first.goal===meta.current?'keep':'direct',gate:first.goal};
 const failures=[];
 for(const field of fields){
  const {choices,error,pair}=partition(rows,field);
  if(!error)return {kind:'ask',field,choices,pair:[first.id,other.id]};
  failures.push({field,error,pair});
 }
 return {...hold('No permitted single question separates these tickets',[first.id,other.id]),failures};
}
// The visitor supplies a printed value only. No ticket ID or target is given to this function.
export function resolvePlan(plan,answer){
 if(plan.kind==='keep'||plan.kind==='direct')return okGate(plan.gate)?plan.gate:null;
 if(plan.kind!=='ask'||!allowed[plan.field]?.includes(answer))return null;
 const matches=plan.choices.filter(c=>c.label===answer);
 return matches.length===1&&okGate(matches[0].gate)?matches[0].gate:null;
}
export function replay(rows,plans){
 const result={right:0,wrong:0,held:0,unknown:0,regressions:0,firstError:null};
 for(const r of rows){
  const plan=plans[r.link]||hold('Missing route');
  const gate=resolvePlan(plan,r[plan.field]);
  if(!gate)result.held++;
  else if(!okGate(r.goal))result.unknown++;
  else if(gate===r.goal)result.right++;
  else{result.wrong++;if(r.current===r.goal)result.regressions++;result.firstError??=r.id}
 }
 return result;
}
export function planBatch(batch){
 const {rows,links,ids,rev,approvedRev,inventoryVerified}=batch;
 const groups=new Map(Object.keys(links).map(k=>[k,[]]));
 const needed=new Set(ids), plans=Object.create(null),before=Object.create(null),blanket=Object.create(null);
 let invalid=!inventoryVerified||!rev||rev!==approvedRev||!ids.length||needed.size!==ids.length||rows.length!==ids.length;
 for(const r of rows){
  if(!r.id||!needed.delete(r.id)||!groups.has(r.link)||links[r.link]?.current!==r.current)invalid=true;
  groups.get(r.link)?.push(r);
 }
 if(invalid||needed.size)return {blocked:true,reason:'Unverified version, link or issued ticket inventory. Reconcile the source before proposing a change.'};
 for(const [link,group] of groups){
  const meta=links[link],p=choose(group,meta);
  plans[link]=p;
  const known=group.length&&okGate(meta.current)&&group.every(r=>okGate(r.goal));
  before[link]=known?{kind:'keep',gate:meta.current}:hold('Unknown');
  blanket[link]=known&&meta.owned&&meta.dynamic?{kind:'direct',gate:group.some(r=>r.goal==='East')?'East':meta.current}:before[link];
 }
 const after=replay(rows,plans);
 if(after.wrong||after.unknown)return {blocked:true,reason:'Replay failed. Do not publish.'};
 return {blocked:false,plans,baseline:replay(rows,before),blanket:replay(rows,blanket),after};
}
export function makeBatch(mode='session',scale=1){
 const links={},ids=[],rows=[];
 for(const [key,count] of [['A',40],['B',50],['C',10]]){
  links[key]={count:count*scale,owned:true,dynamic:!(key==='B'&&mode==='static'),current:'North',complete:true};
  for(let j=0;j<count*scale;j++){
   const n=j%count,id=key+'-'+String(j+1).padStart(3,'0');
   const session=n<20?'Morning':'Afternoon',zone=n%2?'Indigo':'Amber';
   let goal=key==='C'?null:key==='A'||n<20?'East':'North';
   if(key==='B'){
    if(mode==='zone')goal=zone==='Amber'?'East':'North';
    if(mode==='ambiguous'&&n===2)goal='North';
    if(mode==='all')goal='East';
   }
   ids.push(id);
   rows.push({id,link:key,current:'North',session,zone,stable:['session','zone'],goal});
  }
 }
 if(mode==='incomplete')rows.pop();
 return {rows,links,ids,rev:'demo-4',approvedRev:'demo-4',inventoryVerified:true};
}
