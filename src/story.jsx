import {createRoot} from 'react-dom/client';
import {useState,useEffect,useRef} from 'react';
import {MotionConfig,motion,AnimatePresence} from 'framer-motion';
import {Story,Ticket} from './opening.jsx';
import {resolvePlan,planBatch,makeBatch} from '../app/rescue.js';

const variants={session:'Morning moves east',zone:'Only Amber moves east',ambiguous:'One ticket breaks the rule',all:'Both sessions move east',static:'The QR holds a fixed pin',incomplete:'One slip is missing'};
function icon(type){
 const shape={check:'M4 12l5 5L20 6',warn:'M12 4v10m0 4v2',download:'M4 16v5h16v-5M12 3v12m-5-5 5 5 5-5',reset:'M4 11a8 8 0 1 1 2 7M4 4v7h7',inspect:'M10 4H4v6m10-6h6v6M4 14v6h6m4 0h6v-6M7 12h10'}[type];
 return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={shape}/></svg>
}
async function loadRun(mode,flip,signal,local){
 if(mode==='live'){
  const params=new URLSearchParams({change:local?.mode||'session'});
  if(local?.flip)params.set('flip',local.flip);
  const r=await fetch('/api/journey?'+params,{signal,cache:'no-store'});
  if(!r.ok)throw Error('Produck could not be reached.');
  const remote=await r.json();if(remote.status!=='Replayed')throw Error(remote.message||'No verified response.');
  if(remote.source==='region'){
   const b=makeBatch(local.mode);
   if(local.flip){
    const t=b.rows.find(x=>x.id===local.flip);
    t.goal=t.goal==='East'?'North':'East';
   }
   if(remote.mode!==local.mode||remote.flip!==local.flip||JSON.stringify(planBatch(b))!==JSON.stringify(remote.result))throw Error('The two replay results disagree. Hold this change.');
   return {...local,events:remote.events,walk:remote.walk,city:remote.city,checkedAt:remote.checkedAt,cached:remote.cached,source:'region'};
  }
  const b=makeBatch(),moves=new Set(remote.moved);
  for(const t of b.rows)if(t.link!=='C')t.goal=moves.has(t.id)?'East':'North';
  if(JSON.stringify(planBatch(b))!==JSON.stringify(remote.result))throw Error('The two replay results disagree. Hold this change.');
  return {source:'produck',mode,revision:remote.revision,examples:b.rows.filter(t=>t.link==='B'),result:remote.result,events:remote.events,received:b.rows.length,issued:b.ids.length};
 }
 const q=new URLSearchParams({change:mode});if(flip)q.set('flip',flip);
 const response=await fetch('/api/plan?'+q,{signal,cache:'no-store'});
 if(!response.ok)throw Error('The simulation server returned an error. Try again.');
 const run=await response.json();
 if(!run.result||run.mode!==mode||run.flip!==flip)throw Error('The server returned an unexpected version. Review the request.');
 return run;
}
function save(run){
 const blob=new Blob([JSON.stringify({...run,notice:'Fictional event. Directions forecast assumes truthful choices. No change published.'},null,2)],{type:'application/json'});
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='WrongGate-'+run.mode+'-report.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2500)
}
const n=(mode,index)=>index===0?'B-001':mode==='zone'?'B-002':mode==='ambiguous'?'B-003':'B-021';
function Visitor({run,repaired,setRepaired}){
 const [id,setId]=useState(run.flip||n(run.mode,1)),[answer,setAnswer]=useState(null);
 const t=run.examples.find(s=>s.id===id),rule=run.result.plans.B;
 const old=run.mode==='static'||!run.examples.some(x=>x.goal==='East')?'North':'East';
 const gate=repaired?resolvePlan(rule,answer):old;
 const correct=gate===t.goal,ask=repaired&&rule.kind==='ask',hold=repaired&&rule.kind==='review';
 function pick(v){setId(v);setAnswer(null)}
 function toggle(v){setAnswer(null);setRepaired(v)}
 return <div className="experiment">
  <div className="ticketSlot">
   <div className="slip-picker flex items-center justify-between gap-3 flex-wrap"><span className="mono">Visitor ticket</span><div className="inline-flex gap-2">{[...new Set([n(run.mode,0),n(run.mode,1),run.flip].filter(Boolean))].map(v=>{return <button key={v} aria-pressed={id===v} onClick={()=>pick(v)}>{v}</button>})}</div></div>
   <AnimatePresence mode="wait" initial={false}><motion.div key={id} initial={{opacity:0,x:-14}} animate={{opacity:1,x:0}} exit={{opacity:0,x:12}} transition={{duration:.16}}><Ticket ticket={t} fixed={run.mode==='static'}/></motion.div></AnimatePresence>
   <div className="ticket-note"><span>Approved entrance</span><b>{t.goal} Gate</b></div>
   <p className="note">{run.mode==='static'?'This printed coordinate cannot be redirected.':'These tickets share a QR. Switch tickets to compare. The code uses a reserved demo address.'}</p>
  </div>
  <div className="decision">
   <div className="compare flex" role="group" aria-label="Preview route"><button aria-pressed={!repaired} onClick={()=>toggle(false)}>Bulk redirect</button><button aria-pressed={repaired} onClick={()=>toggle(true)}>WrongGate</button></div>
   <div className="decision-copy" aria-live="polite">
   <p className="mono">{repaired?'Agent decision':'Before verification'}</p>
   <h3>{ask?'Which '+rule.field+' is on your ticket?':hold?'This route needs review.':gate+' Gate'}</h3>
   {ask&&<div className="answers flex flex-wrap gap-2">{[...rule.choices.map(c=>c.label),'Unsure'].map(label=><button key={label} aria-pressed={answer===label} onClick={()=>setAnswer(label)}>{label}</button>)}</div>}
   {hold&&<p>{rule.reason}. {rule.failures?'The same printed answer can point to different gates.':'Contact the organizer for a corrected slip.'}</p>}
   {!repaired&&<p>{run.mode==='static'?'The original pin stays fixed. A website change cannot repair it.':'A single redirect gives every visitor using link B the same destination.'}</p>}
   {repaired&&!hold&&!ask&&<p>Everyone sharing this link has the same approved gate. No question needed.</p>}
   <motion.div key={String(answer)+id+String(repaired)} initial={{opacity:.25,y:4}} animate={{opacity:1,y:0}} className={'signal '+(gate?correct?'correct':'wrong':'waiting')}>
   {gate?icon(correct?'check':'warn'):icon('inspect')}
   <span>{gate?(ask?gate+' Gate · ':'')+(correct?'Matches the approved gate':'Wrong gate for '+id):hold?'No route issued':answer?'Ask the organizer for help. No gate inferred.':'Choose the value printed on the ticket.'}</span></motion.div>
   </div>
   {!repaired?<button className="black" onClick={()=>toggle(true)}>{icon('inspect')}Test WrongGate</button>:<button className="reset" onClick={()=>toggle(false)}>{icon('reset')}Replay bulk redirect</button>}
  </div>
 </div>
}
function WalkingEvidence({run}){
 const w=run.walk;
 return <div className="walk-data" role="status">
 <div><p className="mono">{run.cached?'Recent Produck check':'Live via Produck'} · {run.city}</p>
 <h3>{w?w.metres+' m between sample gates':'No wrong turns in this bulk replay'}</h3>
 <p>{w?<>{w.from} to {w.to} · {Math.floor(w.seconds/60)} min {w.seconds%60} sec on foot. If all {w.exposed} misdirected visitors walked back, that would be about <strong>{w.personMinutes} person-minutes</strong>.</>:'The agent skipped the walking request.'}</p></div>
 <div><p>Open-Meteo and Wikipedia agree on the city. {w&&'GraphHopper estimated the walk using OpenStreetMap data.'}</p><p>Sample coordinates and synthetic tickets. Only an organizer can confirm an entrance.</p>
 <small>Checked {new Date(run.checkedAt).toLocaleTimeString()} · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a></small></div>
 </div>
}
function Trace({run}){
 const p=run.result;
 return <details className="trace" id="agent-trace">
 <summary>Inspect the agent’s decisions</summary>
 <div className="trace-text">
 <p>{run.source==='region'?'Live Produck location check · simulated inventory':run.source==='produck'?'Verified Produck read':'Local server simulation'} · {run.revision} · {run.received} of {run.issued} slips received.</p>
 {run.events?.map((a,i)=><p key={i}>{a}</p>)}
 {p.blocked?<p>{p.reason}</p>:Object.entries(p.plans).map(([k,d])=><div key={k} className="rule">
 <b>Link {k}</b><span>{d.kind==='ask'?'Ask for '+d.field+' · '+d.choices.map(v=>v.label+' → '+v.gate).join(' / '):d.reason||d.gate+' Gate · direct'}
 {d.pair?.length>0&&<small>Different assignments on one link · {d.pair.join(' and ')}</small>}
 {d.failures?.map(v=><small key={v.field}>{v.field} failed · {v.pair?.join(' and ')} · {v.error}</small>)}</span></div>)}
 <p>Only the printed answer enters the visitor routing rule. The replay checks the output against each approved assignment. This demo cannot change an issued ticket.</p>
 </div></details>
}
function Impact({run}){
 const [base,setBase]=useState('blanket');
 const report=run?.result,ready=report&&!report.blocked;
 const original=ready&&report[base],newPlan=ready&&report.after;
 const legend=['right','wrong','held'];
 return <section className="impact" id="impact"><div className="shell">
 <p className="eyebrow"><span/>Measured impact</p>
 {ready?<><div className="impactHead"><h2>What changed<br/><em>for 100 tickets?</em></h2><div className="bases">
 <p>Compare WrongGate with</p>
 <div className="flex gap-2 flex-wrap">{[['blanket','Bulk redirect'],['baseline','Original links']].map(([v,k])=><button key={v} aria-pressed={base===v} onClick={()=>setBase(v)}>{k}</button>)}</div>
 </div></div>
 <div className="chart">{[[original,base==='blanket'?'Bulk redirect':'Original links'],[newPlan,'WrongGate']].map(([r,name])=>
 <div key={name} className="compare-row">
  <h3>{name}</h3><div className="unitbar" aria-hidden="true">{legend.map(k=><motion.div key={k} className={k} initial={false} animate={{width:r[k]+'%'}} transition={{duration:.45}}/>)}</div>
  <div className="counts flex flex-wrap gap-4">{legend.map(k=><span key={k}><i className={k}/>{r[k]} {k==='right'?'correct':k}</span>)}</div>
 </div>)}</div>
 <div className="finding"><b>{newPlan.held>original.held?newPlan.held+' tickets need review':original.wrong===newPlan.wrong?'No new routing errors':(original.wrong-newPlan.wrong)+' fewer wrong routes'}</b><p>{newPlan.right} verified matches and {newPlan.held} held for review. This simulation assumes visitors choose the value on their slip. It measures routing decisions, not arrivals.</p></div>
 <div className="flex items-center gap-5 flex-wrap"><button className="gold" onClick={()=>save(run)}>{icon('download')}Save run report</button><a href="#demo" className="textlink">Test another change</a></div>
 </>:<><h2>{report?.blocked?'Replay withheld.':'Waiting for a run.'}</h2><p className="narration">An incomplete run cannot produce a verified before-and-after comparison.</p><a className="textlink" href="#demo">Return to the simulation</a></>}
 </div></section>
}
function Console(){
 const [run,setRun]=useState(null),[target,setTarget]=useState('session'),[loading,setLoading]=useState(true),[error,setError]=useState(''),[repaired,setRepaired]=useState(false);
 const req=useRef(null),previous=useRef(null);
 async function start(mode,flip=null){
  req.current?.abort();
  const ctl=new AbortController();req.current=ctl;const timeout=setTimeout(()=>ctl.abort(),mode==='live'?75000:8000);
  setLoading(true);setTarget(mode);setError('');setRun(null);
  try{
   const output=await loadRun(mode,flip,ctl.signal,previous.current);
   if(req.current===ctl){setRun(output);setTarget(output.mode);setRepaired(mode!=='session'||!!flip);if(mode!=='live')previous.current=output}
  }catch(e){
   if(req.current===ctl){
    const msg=e.name==='AbortError'?'The request timed out. No decision was made.':e.message;
    if(mode==='live'&&previous.current){setRun(previous.current);setTarget(previous.current.mode);setError('Produck check stopped. '+msg+' The local simulation remains selected.')}
    else setError(msg)
   }
  }finally{clearTimeout(timeout);if(req.current===ctl)setLoading(false)}
 }
 useEffect(()=>{start('session');return ()=>{req.current?.abort();req.current=null}},[]);
 return <><section id="demo" tabIndex="-1" className="live">
 <div className="shell"><div className="demoHead">
 <div><p className="eyebrow"><span/>Live simulation</p><h2>Try the same QR.</h2></div>
 <label className="selectLabel">Gate change<select value={target} onChange={e=>start(e.target.value)}>{Object.entries(variants).map(([v,k])=><option key={v} value={v}>{k}</option>)}{target==='live'&&<option value="live">Produck check</option>}</select></label>
 </div>
 <div className="live-head flex justify-between items-center flex-wrap gap-3"><span>{run?.source==='region'?(run.cached?'Recent location check · synthetic tickets':'Live location check · synthetic tickets'):run?.source==='produck'?'Produck verified · synthetic inventory':'Westbridge Exams · synthetic tickets'}</span><span>{loading?'Checking sources…':run?run.result.blocked?'Review required':run.received+' tickets checked':'Run unavailable'}</span></div>
 {error&&<div className="error" role="alert">{error} <button onClick={()=>start(target,run?.flip||null)}>Retry simulation</button></div>}
 {loading?<div className="standby" role="status">{target==='live'?'Checking live sources through Produck…':'Reading the assignment list…'} <button onClick={()=>{req.current?.abort();start('session')}}>Reset to sample</button></div>:run&&(!run.result.blocked?<Visitor key={run.mode+run.revision} run={run} repaired={repaired} setRepaired={setRepaired}/>:<div className="standby"><h3>One ticket is missing.</h3><p>The agent stopped. A missing record might share the link you’re about to change.</p><button className="black" onClick={()=>start('session')}>Restore inventory</button></div>)}
 {run&&<>{run.source==='region'&&<WalkingEvidence run={run}/>}<Trace run={run}/><div className="tools flex flex-wrap items-center gap-4 justify-between">
 <button className="tool" onClick={()=>start('live')}>{icon('inspect')}{run.source==='region'?'Recheck with Produck':'Check with Produck'}</button>
 {run.source!=='produck'&&!run.result.blocked&&<label className="override">Change one ticket’s gate<select aria-label="Change one ticket’s gate" value={run.flip||''} onChange={e=>start(run.mode,e.target.value||null)}><option value="">No override</option>{run.examples.map(t=><option key={t.id} value={t.id}>{t.id}{run.flip===t.id?' · reversed':''}</option>)}</select></label>}
 </div></>}
 </div></section>
 <Impact run={run}/>
 </>;
}
function App(){return <MotionConfig reducedMotion="user"><Story/><Console/><footer className="shell flex flex-wrap justify-between items-center gap-5"><a className="brand-foot" href="#top"><img src="/story/logo.svg" width="28" height="28" alt=""/>WrongGate</a><div className="flex items-center flex-wrap gap-5"><a href="https://github.com/Ananya6Daitkar/WRONG" target="_blank" rel="noreferrer">GitHub</a><a href="/audit.html">Ticket audit</a><a href="#demo" onClick={e=>{const panel=document.getElementById('agent-trace');if(panel){e.preventDefault();panel.open=true;panel.querySelector('summary').focus({preventScroll:true});panel.scrollIntoView({block:'center'})}}}>Agent trace</a><a href="#top">Back to top</a></div></footer></MotionConfig>}
createRoot(document.getElementById('experience')).render(<App/>);

