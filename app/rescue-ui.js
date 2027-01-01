import {planBatch,makeBatch,resolvePlan} from './rescue.js';
import {matrix} from './rescue-matrix.js';
const $=id=>document.getElementById(id);
const summaries={
 session:'The morning session moved. Both sessions carry the same directions code.',
 zone:'This time only the Amber zone moves. The session alone would mislead visitors.',
 ambiguous:'One morning ticket must stay north. Its public details match another ticket assigned east.',
 all:'Every verified ticket moves east. Does anyone still need to answer a question?',
 static:'Group B carries a fixed map coordinate. The organizer cannot redirect it.',
 incomplete:'One issued slip is missing. The planner must stop before it recommends any change.',
 live:'The read-only pilot loaded the approved move list and the pinned inventory through Produck.'
};
let mode='session',b,p,safe=false,active='B-001',answer=null,live=null,run=0;
function change(m,remote=null){
 mode=m;live=remote;safe=false;active='B-001';answer=null;
 b=makeBatch(remote?'session':mode);
 if(remote){
  const moved=new Set(remote.moved);
  for(const row of b.rows)if(row.link!=='C')row.goal=moved.has(row.id)?'East':'North';
 }
 p=planBatch(b);
 if(remote&&JSON.stringify(p)!==JSON.stringify(remote.result))p={blocked:true,reason:'Inconsistent local replay. Recheck the two sources.'};
 $('badge').textContent=remote?'Hosted read · synthetic':'Synthetic pilot';
 $('context').textContent=summaries[m];
 render();
}
function chart(title,r){
 return '<div class="summary"><span>'+title+'</span><small>'+r.right+' correct · '+r.wrong+' wrong · '+r.held+' held</small></div><div class="bar">'+[r.right,r.wrong,r.held].map(n=>'<i style="width:'+n+'%"'+(n?'':' hidden')+'></i>').join('')+'</div>';
}
function report(){
 if(p.blocked)return '<div class="call"><h3>Stop the batch</h3><p>'+p.reason+' No route is ready.</p></div>';
 const r=safe?p.after:p.blanket;
 $('comparison').innerHTML='<div class="facts">'+[['good',r.right,'Correct'],['bad',r.wrong,'Wrong'],['amber',r.held,'Held']].map(([cls,n,l])=>'<div class="metric"><b class="'+cls+'">'+n+'</b><small>'+l+'</small></div>').join('')+'</div>'+chart('Current links',p.baseline)+chart('Redirect to East',p.blanket)+(safe?chart('WrongGate plan',p.after):'');
 const link=p.plans.B;
 let title,line;
 if(!safe){
  title=r.regressions?r.regressions+' correct slips would break':r.wrong?'A redirect cannot fix this batch':'A single redirect works for known slips';
  line=r.regressions?'The first conflict is '+r.firstError+'. Redirecting every editable link with a move would send this visitor east. Their approved gate is North.':r.wrong?'A fixed map pin stays unchanged, even if the website is updated.':'Test whether a question is necessary. Unverified assignments stay on hold.';
 }else{
  title=link.kind==='ask'?'One question separates group B':link.kind==='review'?'Hold group B for review':'Group B needs no question';
  line=link.kind==='ask'?'The printed '+link.field+' separates all 50 slips. This assumes visitors pick the correct answer. Nobody needs to enter a ticket ID.':link.reason||'Every slip in this group has the same approved destination. A direct link is enough.';
 }
 return '<div class="call '+(safe&&link.kind!=='review'?'ok':'')+'"><h3>'+title+'</h3><p>'+line+'</p></div>';
}
function qr(){
 const d=matrix.B.map((row,y)=>Array.from(row,(v,x)=>v==='1'?'M'+(x+4)+' '+(y+4)+'h1v1h-1z':'').join('')).join('');
 return '<svg aria-label="Identical demonstration QR for both slips" viewBox="0 0 37 37" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h37v37H0z"/><path d="'+d+'"/></svg>';
}
function visitor(){
 if(p.blocked){$('visitor').innerHTML='<p>Visitor preview disabled. A missing slip may share a link with other tickets.</p>';return}
 const plan=p.plans.B;
 const ids=mode==='ambiguous'?['B-001','B-003']:mode==='zone'?['B-001','B-002']:['B-001','B-021'];
 const t=b.rows.find(r=>r.id===active);
 let html='<div class="seg">'+ids.map(id=>'<button data-slip="'+id+'" aria-pressed="'+(id===active)+'">'+id+'</button>').join('')+'</div>';
 html+='<div class="ticket"><div><small>DIRECTIONS · '+t.id+'</small><b>'+t.session+' session</b><span>'+t.zone+' zone</span></div>'+(mode==='static'?'<b>Fixed pin</b>':qr())+'</div><div class="ask">';
 let gate=null;
 if(!safe){
   gate=mode==='static'?'North':b.rows.some(r=>r.link==='B'&&r.goal==='East')?'East':'North';
   html+='<p>Proposed bulk change · '+(mode==='static'?'fixed pin':'same link for both slips')+'</p>';
 }else if(plan.kind==='ask'){
   html+='<p>Which '+plan.field+' is printed on your slip?</p>'+plan.choices.map(c=>'<button data-answer="'+c.label+'">'+c.label+'</button>').join('')+'<button data-answer="unsure">Unsure</button>';
   gate=resolvePlan(plan,answer);
 }else gate=resolvePlan(plan);
 const result=gate?gate+' Gate · '+(gate===t.goal?'matches this slip':'wrong for this slip'):safe&&plan.kind==='ask'&&!answer?'Select an answer to test the route.':'Ask the organizer. No directions issued.';
 $('visitor').innerHTML=html+'<div class="answer '+(gate&&gate===t.goal?'right':'')+'" role="status">'+result+'</div></div>';
}
function render(){
 $('comparison').innerHTML='';$('analysis').innerHTML=report();
 $('switch').disabled=!!p.blocked;$('switch').textContent=safe?'Compare bulk redirect':'Test WrongGate';
 $('ruleCaption').textContent=safe?'Replay · truthful responses assumed':'Current proposal · preview only';
 $('groups').innerHTML=p.blocked?'<p class="fine">No decisions released.</p>':Object.entries(p.plans).map(([key,plan])=>{
  let count=b.links[key].count;
  const rule=!safe?key==='C'?'Review':key==='B'&&mode==='static'?'Fixed pin':b.rows.some(r=>r.link===key&&r.goal==='East')?'East':'North':({ask:'Ask '+plan.field,review:'Review',direct:'Direct',keep:'Keep'})[plan.kind];
  const split=b.rows.filter(r=>r.link===key&&r.goal==='East').length;
  const note=!safe?key==='C'?'10 missing approvals. No automatic route.':split+' approved for East, '+(count-split)+' for North.':plan.reason||(plan.choices?plan.choices.map(x=>x.label+' → '+x.gate).join('  /  '):'All '+count+' approved for '+plan.gate+'.');
  return '<div class="row"><span>'+key+' · '+count+' slips</span><b>'+rule+'</b><div>'+note+'</div></div>';
 }).join('');
 visitor();
}
$('visitor').onclick=e=>{const d=e.target.dataset;if(d.slip){active=d.slip;answer=null;visitor()}else if(d.answer){answer=d.answer;visitor()}};
$('switch').onclick=()=>{if(!p.blocked){safe=!safe;answer=null;render()}};
$('mode').onchange=()=>{run++;$('live').disabled=false;$('apiStatus').textContent='Using the local synthetic example.';change($('mode').value)};
$('export').onclick=()=>{
 const data={scope:'Synthetic rehearsal. No links changed. Truthful printed answers assumed.',scenario:mode,source:live?{revision:live.revision,events:live.events}:'local',report:p};
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));a.download='WrongGate-rehearsal.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500);
};
function showBrief(brief){
 $('labTab').setAttribute('aria-pressed',String(!brief));$('storyTab').setAttribute('aria-pressed',String(brief));
 $('lab').hidden=brief;$('brief').hidden=!brief;window.scrollTo(0,0);
}
$('labTab').onclick=()=>showBrief(false);
$('storyTab').onclick=()=>showBrief(true);
$('live').onclick=async()=>{
 const id=++run;$('live').disabled=true;$('apiStatus').textContent='Reading approval and inventory…';
 try{
  const res=await fetch('/api/rescue',{cache:'no-store',signal:AbortSignal.timeout(35000)});
  if(!res.ok)throw Error('Unable to validate approval.');
  const out=await res.json();if(id!==run)return;
  if(out.status!=='Replayed')throw Error(out.message);
  change('live',out);
  if(p.blocked)throw Error(p.reason);
  $('mode').selectedIndex=-1;
  $('apiStatus').textContent='Commit '+out.revision+' · '+out.events.join(' → ');
 }catch(err){
  if(id!==run)return;
  change('session');$('mode').value='session';
  $('apiStatus').textContent='Review required. '+err.message+' Showing a local example only.';
 }finally{if(id===run)$('live').disabled=false}
};
change('session');
if(location.hash==='#brief')showBrief(true);
