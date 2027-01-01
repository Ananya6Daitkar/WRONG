import {audit,repair,ticket,parseCSV,csv,fields,ticketFields,benchmark,meters} from './agent.js';
import {cases,sample,regions} from './examples.js';
import {icons} from './vendor/icons.js';
import {plot,escapeHTML as e,dist} from './plot.js';
import {pdfRows} from './read.js';
const $=s=>document.querySelector(s), panel=$('#panel'), main=$('#content');
const icon=k=>'<svg class="ico" aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9" fill="none">'+(icons[k]||icons.info).map(([tag,attrs])=>'<'+tag+' '+Object.entries(attrs).map(([k,v])=>k+'="'+v+'"').join(' ')+'/>').join('')+'</svg>';
const btn=(a,t,i='',c='',attr='')=>'<button class="'+c+'" data-action="'+a+'" '+attr+'>'+(i?icon(i):'')+t+'</button>';
const badge=s=>'<span class="pill '+({Matched:'ok',Mismatch:'bad',Review:'warn'}[s])+'">'+icon(s==='Matched'?'circle-check':s==='Mismatch'?'circle-alert':'triangle-alert')+s+'</span>';
const label=s=>'<span class="label">'+e(s)+'</span>';
const link=(u,l)=>'<a download href="'+u+'">'+l+'</a>';
const select=(id,options,val,aria)=>'<select id="'+id+'" aria-label="'+aria+'">'+Object.entries(options).map(([k,v])=>'<option value="'+k+'" '+(val===k?'selected':'')+'>'+e(v)+'</option>').join('')+'</select>';
const modes={shared:'Hidden swap',qr:'QR swap',gate:'Wrong entrance',missing:'Missing record',bad:'Broken QR',clean:'Clean batch'};
let key='exam',mode='shared',{reg,input}=sample(key),region=regions.exam,report=audit(input,reg,25,region),view='home',filter='All',old=null,proof=null,history=[],source='Demo batch',running=false,revision=0;
let clock;
function toast(t){clearTimeout(clock);$('#message').textContent=t;$('#message').hidden=false;clock=setTimeout(()=>$('#message').hidden=true,4100)}
function modal(title,html){$('#inside').innerHTML='<div class="row"><h2 id="title">'+e(title)+'</h2>'+btn('close','','x','square','aria-label="Close"')+'</div>'+html;if(!panel.open)panel.showModal();panel.scrollTop=0}
function change(k,m,d=sample(k,m),name='Demo batch',tol=25){
 key=k;mode=m;reg=d.reg;input=d.input;source=name;filter='All';old=null;proof=null;revision++;running=false;history=[];region=key?regions[key]:null;report=audit(input,reg,tol,region);view='home';panel.close();render();
}
function save(name,s,type='text/csv'){
 const url=URL.createObjectURL(new Blob([s],{type}));const a=document.createElement('a');a.download=name;a.href=url;a.click();setTimeout(()=>URL.revokeObjectURL(url),1200);
}
function home(){
 const {counts:c,hidden,cycles,decision,missing}=report, wrong=c.Mismatch,hold=!!wrong,pending=c.Review||missing.length;
 const focus=report.result.find(r=>r.state==='Mismatch')||report.result.find(r=>r.state==='Review')||report.result[0];
 const outlier=report.result.find(r=>r.offset>40000);
 const headline=outlier?(mode==='city'?'Right city name. Wrong continent.':'The approved location needs review.'):hold?(hidden===wrong?wrong+' ticket'+(wrong===1?' points':'s point')+' to the wrong '+(cases[key]?.label||'venue')+'.':wrong+' destination '+(wrong===1?'mismatch':'mismatches')+' detected.'):pending?'The batch needs a closer look.':'All '+input.length+' destinations match.';
 const why=outlier?(mode==='city'?'The ticket, QR and register agree on London, Ontario. This clinic batch was booked for London, UK. The agent blocked an automatic fix.':'The register itself has a pin more than 40 km from the expected city centre. Request an independent check.'):hidden?('The printed details and QR '+(hidden===1?'agree on one ticket':'agree on '+hidden+' tickets')+', but the approved register assigns a different destination.'):hold?'The agent found differences between the printed details, QR pins and approved assignments.':pending?'Some evidence is missing or ambiguous. Resolve it before releasing the batch.':'Every ticket agrees with the supplied register at the selected tolerance. No tickets have been issued.';
 const labels={...Object.fromEntries(Object.entries(cases).map(([k,c])=>[k,c.name+' · '+c.sector])),...(!key?{custom:'Imported batch'}:{})};
 let list=report.result.filter(r=>filter==='All'||r.state===filter);
 return '<div class="row top"><div><h1>Destination audit</h1><p class="sub">Check ticket details and QR pins before release.</p></div><div class="actions">'+btn('export','Export report','download')+btn('import','Import batch','file-up','primary')+'</div></div>'+
 '<div class="tools">'+select('scenario',labels,key||'custom','Scenario')+(key?select('mode',{...modes,...(key==='clinic'?{city:'Wrong London'}:{}),...(mode==='test'?{test:'Lab permutation'}:{})},mode,'Test condition'):'')+btn('tolerance',report.limit+' m tolerance','sliders-horizontal','')+'<span class="note">'+icon('lock-keyhole')+e(source)+' · Local processing</span></div>'+
 (old?'<div class="highlight row"><b>Draft retest · '+old.report.counts.Mismatch+' mismatches before, '+wrong+' now</b><div class="actions">'+btn('undo','Undo','undo-2')+btn('draft','Download draft CSV','download')+'</div></div>':'')+
 '<section class="hero"><div class="copy"><div class="flag label '+(hold?'':pending?'review':'clear')+'">'+icon(hold?'shield-alert':pending?'triangle-alert':'shield-check')+(hold?'Release on hold':pending?'Manual review':'Register aligned')+'</div><h2>'+headline+'</h2><p>'+why+'</p><div class="actions">'+(hold?btn('fix','Review '+wrong+' '+(wrong===1?'fix':'fixes'),'clipboard-check'):pending?btn('detail','Inspect record','scan-eye','','data-i="'+focus.i+'"'):btn('export','View report','file-text'))+btn('trace','Agent trace','activity','secondary')+'</div></div>'+plot({...focus,region,cityError:mode==='city'})+'</section>'+
 '<section class="panel"><div class="row panelhead"><h2>Ticket checks</h2><div class="seg">'+['All','Mismatch','Review','Matched'].map(s=>btn('filter',s+' '+(c[s]??input.length),'',filter===s?'active':'','data-filter="'+s+'" aria-pressed="'+(filter===s)+'"')).join('')+'</div></div>'+
 (list.length?'<div class="list"><table class="table"><thead><tr><th>Ticket ID</th><th>Printed venue</th><th>Approved venue</th><th>Status</th><th>Pin offset</th><th></th></tr></thead><tbody>'+list.map(r=>'<tr data-action="detail" data-i="'+r.i+'"><td class="mono">'+e(r.t.id)+'</td><td data-label="Printed venue"><b>'+e(r.t.venue||'Missing')+'</b><div class="note">'+e(r.t.gate)+'</div></td><td data-label="Approved venue">'+e(r.ref?.venue||'Unconfirmed')+'<div class="note">'+e(r.ref?.gate)+'</div></td><td>'+badge(r.state)+'</td><td class="nowrap '+(r.distance>report.limit?'red':'')+'" data-label="Pin offset">'+dist(r.distance)+'</td><td>'+btn('detail','Inspect','', 'text','data-i="'+r.i+'" aria-label="Inspect '+e(r.t.id)+'"')+'</td></tr>').join('')+'</tbody></table></div>':'<div class="empty">No tickets in this category.</div>')+
 '<div class="panelend row"><div class="summary">'+icon('network')+(cycles.length?cycles.length+' closed swap'+(cycles.length>1?'s':'')+' found · '+e(cycles[0].join(' ↔ ')):missing.length?missing.length+' missing tickets':'Checked '+input.length+' tickets against '+reg.length+' reference rows')+'</div>'+btn('lab','Run stress test','flask-conical','text')+'</div></section>'+
 '<div class="row"><p class="fine">'+e(cases[key]?.note||'Imported records stay in memory. Closing or refreshing the page clears them.')+'</p>'+'<div class="actions">'+btn('london','Try Wrong London','map-pin','text')+(key?btn('sources','Public evidence','globe','text'):'')+'</div></div>';
}
function detail(i){
 const r=report.result[i], t=r.t;
 const entry=(h,v)=>'<div class="box">'+label(h)+(v?'<h3>'+e(v.venue)+'</h3><p>'+e(v.address)+'</p><p>'+e(v.gate)+'</p><small class="mono">'+e(v.qr||('geo:'+v.lat+','+v.lon))+'</small>':'<p>Reference unavailable</p>')+'</div>';
 const cycle=report.cycles.find(c=>c.includes(t.id));
 modal(t.id,'<div class="row spaced">'+badge(r.state)+'<b>'+e(r.kind)+'</b></div><div class="split">'+entry('Printed ticket',t)+entry('Approved record',r.ref)+'</div><p>Pin offset <b>'+dist(r.distance)+'</b> · tolerance '+report.limit+' m</p>'+
 (r.diff.length?'<p>Differences in <b>'+r.diff.map(e).join(', ')+'</b></p>':'')+
 (r.offset>40000?'<div class="soft"><b>Do not reuse this register row.</b><p>The listed pin is '+dist(r.offset)+' from '+e(region.name)+'. Obtain an independently confirmed location from the organizer and reimport. This 40 km boundary is a review heuristic.</p>'+(mode==='city'?'<a href="https://en.wikipedia.org/wiki/London,_Ontario">London, Ontario</a> · <a href="https://en.wikipedia.org/wiki/London">London, UK</a>':'')+'</div>':'')+
 (r.issues.length?'<p class="error">'+e(r.issues.join(' · '))+'</p>':'')+
 (cycle?'<div class="soft">The pin on this ticket matches the assignment for <b>'+e(r.destination.id)+'</b>. The records form a closed loop.<p class="mono">'+e([...cycle,cycle[0]].join(' → '))+'</p>Check the order of the rows in the source export.</div>':'')+
 (r.state==='Review'?'<div class="soft">Request a complete, unique record and reimport the batch. A missing reference cannot be inferred from a map.</div>':'')+
 '<div class="buttons">'+btn('close','Close')+(r.state==='Mismatch'?btn('fix','Review correction','clipboard-check','primary','data-i="'+i+'"'):'')+'</div>');
}
function fix(one){
 const rows=report.result.filter(r=>r.state==='Mismatch'&&(one===undefined||r.i===Number(one)));
 modal('Review proposed fixes','<p>Copy the selected assignments from the independent register into a new draft. Check the register with the organizer first.</p>'+rows.map(r=>'<label class="check box"><input type="checkbox" checked name="fix" value="'+r.i+'"><span><b>'+e(r.t.id)+' · '+e(r.ref.venue)+'</b><br><small>'+e(r.kind)+' · '+e(r.diff.join(', '))+'</small><br>'+r.diff.map(k=>'<small>'+e(k)+' &nbsp; <s>'+e(r.t[k])+'</s> &nbsp; <b>'+e(ticket(r.ref)[k])+'</b></small>').join('<br>')+'</span></label>').join('')+'<div class="soft">Original files remain unchanged. The corrected CSV must be used to regenerate the tickets and check the final print.</div><div class="buttons">'+btn('close','Cancel')+btn('apply','Approve draft & retest','check','primary')+'</div>');
}
function apply(){
 const indices=[...document.querySelectorAll('input[name=fix]:checked')].map(b=>+b.value);
 if(!indices.length)return;
 old=old||{input,report};input=repair(report,indices);
 history.push({tool:'Draft approved locally',detail:indices.length+' selected corrections. The draft was retested.'});
 report=audit(input,reg,report.limit,region);filter='All';panel.close();render();window.scrollTo(0,0);
}
function lab(){
 const results=benchmark(cases.exam.register);
 const failed=results.filter(x=>x.wrong);
 return '<div class="row top"><div><h1>Test lab</h1><p class="sub">What if the printed destination and QR were wrong together?</p></div>'+btn('home','Back to audit','scan-line')+'</div><section class="panel lab"><h2>Four tickets. Every possible pairing.</h2><p class="sub">Move each venue and QR as a pair, keeping the ticket IDs fixed. The independent register stays unchanged.</p><div class="split spaced"><div class="box">'+label('Compare QR with print')+'<b class="metric red">'+failed.filter(x=>x.simple).length+' / '+failed.length+'</b>incorrect batches detected</div><div class="box">'+label('Check against register')+'<b class="metric green">'+failed.filter(x=>x.caught).length+' / '+failed.length+'</b>incorrect batches detected</div></div><div class="soft"><h3>What if the register is wrong too?</h3><p class="spaced">All three fields can agree in the wrong country. Compare an invented booking in London, UK with a pin in London, Ontario.</p>'+btn('london','Try Wrong London','globe','primary')+'</div><h3>Open a pairing to inspect the result</h3><p class="note">Each letter is a campus. S = South, E = East, N = North, C = Electronic City. Ticket order stays 101 through 104.</p><div class="cells">'+results.map((r,i)=>btn('pair',r.order.map(x=>'SENC'[x]).join(' '),r.caught?'circle-alert':'check',r.caught?'bad mono':'ok mono','data-i="'+i+'"')).join('')+'</div><p class="sub">The one correct pairing is the control. This is an exhaustive check of a small synthetic dataset. Direct ID comparison with an accurate independent list also detects these swaps. Field accuracy is unmeasured.</p></section>';
}
function trace(){
 return '<div class="row"><div><h1>Agent trace</h1><p class="sub">Inspect the rules, evidence and decision for this batch.</p></div>'+btn('home','Back to audit','scan-line')+'</div><div class="split"><section class="panel lab"><h2>Local checks</h2><div class="timeline spaced">'+[...report.trace,...history].map(r=>'<div class="event"><b>'+e(r.tool)+'</b><p class="note">'+e(r.detail)+'</p></div>').join('')+'</div>'+btn('export','Export trace','download')+'</section><section class="panel lab"><h2>Public evidence</h2>'+evidence()+'</section></div>';
}
function evidence(){
 if(!key)return '<p class="sub">Public lookups are disabled for imported files. Inspect the local trace and verify the register with its issuer.</p>';
 const city=cases[key].city;
 return '<p class="note spaced">Current check · '+e(region.source)+' · <a href="https://en.wikipedia.org/wiki/'+regions[key].article+'">'+e(region.name)+'</a></p><p class="sub">Check '+e(city)+' against Open-Meteo Geocoding and Wikipedia. Only the public scenario identifier leaves this page. No ticket or personal data is transmitted.</p><div class="soft">City evidence can expose a wrong region. It cannot confirm a specific entrance or override a booking.</div>'+
 '<div class="actions">'+btn('live',running?'Checking…':'Check via Produck','network','primary',running?'disabled':'')+btn('direct','Direct API check','globe','',running?'disabled':'')+'</div>'+
 (proof?'<div class="box source"><b>'+e(proof.mode)+' · '+e(proof.status)+'</b><p>'+e(proof.message)+'</p>'+(proof.events||[]).map(v=>'<p class="note">'+e(v)+'</p>').join('')+(proof.city?'<p class="note">'+e(proof.city)+' · '+e(proof.country)+' · '+e(proof.zone)+'</p><p>'+e(proof.landmarks.join(' · '))+'</p>':'')+'</div>':'<p class="note spaced">No live check has run for this batch.</p>')+
 '<p class="fine">Reference data from <a href="https://open-meteo.com/">Open-Meteo</a> / GeoNames and <a href="https://en.wikipedia.org/">Wikipedia</a>. Live service access depends on connectivity and provider availability.</p>';
}
async function live(route){
 if(!key||running)return;
 const rev=revision;running=true;proof=null;view='trace';panel.close();render();
 const mode=route==='live'?'Produck MCP':'Direct APIs';
 try{
  const resp=await fetch('/api/evidence?case='+key+'&mode='+route,{signal:AbortSignal.timeout(42000)});
  const data=await resp.json();if(rev!==revision)return;
  if(data.city){
   region={lat:data.lat,lon:data.lon,name:data.city+', '+data.country,radius:40000,source:mode};
   report=audit(input,reg,report.limit,region);
   if(old)old.report=audit(old.input,reg,report.limit,region);
   const out=reg.filter(r=>meters(r,data)>40000);
   if(out.length){data.status='Review';data.message+=' '+out.length+' reference pins are over 40 km from this city centre.'}
  }
  proof={...data,mode};
 }catch{if(rev!==revision)return;proof={mode,status:'Unavailable',message:'Connection interrupted. Local checks are preserved. Try again.'}}
 if(rev===revision){running=false;history.push({tool:mode,detail:proof.status+' · '+proof.message});render()}
}
function importBox(){
 modal('Import a batch','<p class="note">Use a separate assignment register and one destination per ticket. Files are processed in this browser and cleared on refresh.</p><form id="imports" class="fields"><label>Approved register · CSV<input required type="file" accept=".csv" name="reg"><span class="fine mono">id, venue, address, gate, lat, lon</span></label><label>Issued tickets · CSV or PDF<input required type="file" accept=".csv,.pdf" name="input"><span class="fine mono">id, venue, address, gate, qr</span></label><p class="fine">CSV limits are 500 rows and 1 MB. For PDF, use one searchable slip per page with ID, Venue, Address and Gate labels, and one QR. Maximum 40 pages and 10 MB. The included layout works without native QR support.</p><div class="soft"><b>Try the Bengaluru files</b><p>'+link('/examples/exam-register.csv','Reference CSV')+' &nbsp; '+link('/examples/exam-tickets.pdf','Ticket PDF')+' &nbsp; '+link('/examples/exam-tickets.csv','Ticket CSV')+'</p></div><div id="feedback" role="status"></div><button class="primary" type="submit">Run verification</button></form>');
 const form=$('#imports');form.onsubmit=async ev=>{
   ev.preventDefault();const notice=$('#feedback'),go=form.querySelector('button');go.disabled=true;
   try{
    const regFile=form.elements.reg.files[0],tFile=form.elements.input.files[0];
    if(regFile.size>1048576||tFile.size>10485760)throw Error('File too large. Split the batch.');
    const reg=parseCSV(await regFile.text(),fields);
    const input=/\.pdf$/i.test(tFile.name)?await pdfRows(new Uint8Array(await tFile.arrayBuffer()),s=>notice.textContent=s):parseCSV(await tFile.text(),ticketFields);
    if(!panel.open||!form.isConnected)return;
    change('','custom',{reg,input},'Imported batch');toast('Checked '+input.length+' tickets.');
   }catch(err){notice.className='error';notice.textContent=err.message||'Cannot read this file. Check the template.'}
   finally{go.disabled=false}
 };
}
function guide(){
 modal('Using WrongGate','<p>Start with <b>Hidden swap</b>. The printed details and QR code agree, but two IDs have traded assignments. Open a ticket to see the loop. Approve the draft and retest it.</p><h3>Bring independent evidence</h3><p>Use an organizer-approved one-to-one register created separately from the ticket export. An incorrect register can produce a false match. Match means consistency with the register, not physical access.</p><h3>File support</h3><p>Use the sample PDF layout or a CSV with one row per ID. QR destinations can be geo coordinates or direct coordinate queries on supported Google and Apple Maps URLs. Short links and unsupported formats require review. Gate names, addresses and venue text are compared after normalizing case and whitespace.</p><h3>Download sample batches</h3>'+Object.entries(cases).map(([k,s])=>'<p><b>'+s.name+'</b> · '+link('/examples/'+k+'-register.csv','Register')+' · '+link('/examples/'+k+'-tickets.pdf','PDF')+' · '+link('/examples/'+k+'-tickets.csv','CSV')+'</p>').join('')+'<p class="note">The rule-based agent has no messaging or assignment permissions. Public checks are optional for examples only. The 40 km city boundary is a review heuristic. City centres use Wikipedia coordinates. Uploaded files stay in memory on this device.</p>');
}
function exportsBox(){
 modal('Export audit report','<div class="soft"><b>'+report.decision+' · '+input.length+' tickets</b><p>'+report.counts.Mismatch+' mismatches · '+report.counts.Review+' for review · '+report.counts.Matched+' matched</p>'+(report.missing.length?'Missing IDs · '+e(report.missing.join(', ')):'')+'</div><p>CSV includes decisions and offsets. JSON adds the trace, swap loops and public evidence. Reports contain ticket IDs. Store them privately.</p><div class="actions">'+btn('csv','Audit CSV','download','primary')+btn('json','Trace JSON','download')+(old?btn('draft','Draft CSV','download'):'')+'</div>');
}
function render(){
 document.querySelectorAll('nav button').forEach(b=>{b.classList.toggle('active',b.dataset.action===view);if(b.dataset.action===view)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});
 main.innerHTML=view==='home'?home():view==='lab'?lab():trace();
}
function summary(){return report.result.map(r=>({id:r.t.id,status:r.state,reason:r.kind,fields:r.diff.join(' '),issues:r.issues.join(' | '),offset_m:r.distance,city_offset_m:r.offset,threshold_m:report.limit,batch:report.decision}))}
const actions={
 london:()=>{change('clinic','city');window.scrollTo(0,0)},close:()=>panel.close(),guide,import:importBox,export:exportsBox,detail:d=>detail(+d.i),fix:d=>fix(d.i),apply,
 filter:d=>{filter=d.filter;render()},sources:()=>modal('Public evidence',evidence()),live:()=>live('live'),direct:()=>live('direct'),
 pair:d=>{const reg=cases.exam.register;change('exam','test',{reg,input:benchmark(reg)[+d.i].rows},'Lab batch');window.scrollTo(0,0)},
 undo:()=>{input=old.input;report=old.report;old=null;history.push({tool:'Undo',detail:'Original batch restored.'});render()},
 draft:()=>{if(old)save('WrongGate-draft.csv',csv(input,ticketFields))},
 csv:()=>{const data=summary();save('WrongGate-audit.csv',csv(data,Object.keys(data[0])))},
 json:()=>save('WrongGate-trace.json',JSON.stringify({exported:new Date().toISOString(),source,scenario:key||'import',decision:report.decision,checks:summary(),previous:old?.report.counts,cycles:report.cycles,missing:report.missing,trace:report.trace,history,proof},null,2),'application/json'),
 tolerance:()=>modal('Pin tolerance','<p>Choose the maximum straight-line distance allowed between an approved pin and a QR pin. Printed entrance labels are always checked separately.</p><div class="actions">'+[5,10,25,50,100].map(n=>btn('set',n+' m','',report.limit===n?'primary':'','data-n="'+n+'"')).join('')+'</div>'),
 set:d=>{report=audit(input,reg,+d.n,region);if(old)old.report=audit(old.input,reg,+d.n,region);history.push({tool:'Tolerance updated',detail:d.n+' metres. All rows rechecked.'});filter='All';panel.close();render()}
};
document.addEventListener('click',ev=>{
 const b=ev.target.closest('[data-action]');if(!b)return;const a=b.dataset.action;
 if(['home','lab','trace'].includes(a)){panel.close();view=a;render();window.scrollTo(0,0)}
 else actions[a]?.(b.dataset);
});
document.addEventListener('change',ev=>{
 if(ev.target.id==='scenario'&&ev.target.value!=='custom')change(ev.target.value,'shared');
 if(ev.target.id==='mode'&&ev.target.value!=='test')change(key,ev.target.value);
});
$('nav button').insertAdjacentHTML('afterbegin',icon('scan-line'));$('nav button:nth-child(2)').insertAdjacentHTML('afterbegin',icon('flask-conical'));$('nav button:last-child').insertAdjacentHTML('afterbegin',icon('activity'));$('.help').insertAdjacentHTML('afterbegin',icon('info'));render();
