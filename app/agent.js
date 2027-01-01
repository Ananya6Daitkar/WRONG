// Local policy agent. It plans the next check from the evidence it has.
export const fields=['id','venue','address','gate','lat','lon'];
export const ticketFields=['id','venue','address','gate','qr'];
export function csv(rows,keys){
 const quote=s=>'"'+String(s??'').replace(/"/g,'""')+'"';
 return [keys,...rows.map(r=>keys.map(k=>r[k]))].map(row=>row.map(quote).join(',')).join('\r\n');
}
export function parseCSV(s,keys){
 if(s.length>1048576) throw Error('CSV limit is 1 MB.');
 const rows=[];let quoted=false,v='',rec=[];
 s=s.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')+'\n';
 for(let i=0;i<s.length;i++){
   const c=s[i];
   if(c==='"'){
     if(quoted&&s[i+1]==='"'){v+='"';i++}else quoted=!quoted;
   }else if(!quoted&&(c===','||c==='\n')){
     rec.push(v.trim());v='';
     if(c==='\n'){if(rec.some(Boolean)) rows.push(rec);rec=[]}
   }else v+=c;
 }
 if(quoted)throw Error('Unclosed quote in CSV.');
 const h=rows.shift()?.map(x=>x.toLowerCase())||[];
 if(new Set(h).size!==h.length||keys.some(k=>!h.includes(k)))throw Error('Required columns: '+keys.join(', '));
 if(!rows.length||rows.length>500)throw Error('Use 1 to 500 rows.');
 return rows.map((r,i)=>{
   if(r.length!==h.length) throw Error('Check column count on row '+(i+2)+'.');
   const obj=Object.fromEntries(keys.map(k=>[k,r[h.indexOf(k)]]));
   if(!/^[\p{L}\p{N}_-][\p{L}\p{N}_.-]{0,39}$/u.test(obj.id)||obj.id[0]==='-') throw Error('Invalid ID on row '+(i+2)+'. Use letters, digits, dots, underscores or hyphens.');
   if(Object.values(obj).some(x=>x.length>300||/^[=+@-]|[\u0000-\u001F]/.test(x)&&!/^[-+]?\d+(\.\d+)?$/.test(x)))throw Error('Invalid or unsafe field on row '+(i+2)+'.');
   return obj;
 });
}
export const norm=x=>String(x??'').normalize('NFKC').trim().toLowerCase().replace(/\s+/gu,' ');
export function point(x,y){
 if(![x,y].every(n=>typeof n==='number'||typeof n==='string'&&/^[+-]?\d+(\.\d+)?$/.test(n.trim()))) return null;
 const lat=+x,lon=+y;
 return Math.abs(lat)<=90&&Math.abs(lon)<=180?{lat,lon}:null;
}
export function readPin(s){
 let raw=String(s||'').trim();
 if(/^https:\/\//i.test(raw)){
   try{
     const u=new URL(raw);
     if(!['www.google.com','maps.google.com','google.com','maps.apple.com'].includes(u.hostname)||u.username||u.password||u.port||u.hash)return null;
     if(!['/maps','/maps/','/maps/search/','/'].includes(u.pathname))return null;
     const keys=[...u.searchParams.keys()];
     if(keys.filter(k=>['q','query','ll'].includes(k)).length!==1||keys.some(k=>!['q','query','ll','api'].includes(k)))return null;
     raw=u.searchParams.get('q')||u.searchParams.get('query')||u.searchParams.get('ll')||'';
   }catch{return null}
 }
 const m=/^(?:geo:)?([+-]?\d+(?:\.\d+)?)\s*,\s*([+-]?\d+(?:\.\d+)?)$/i.exec(raw);
 return m?point(m[1],m[2]):null;
}
export function meters(a,b){
 const r=Math.PI/180;
 return Math.round(12742000*Math.asin(Math.min(1,Math.hypot(Math.sin((b.lat-a.lat)*r/2),Math.sqrt(Math.cos(a.lat*r)*Math.cos(b.lat*r))*Math.sin((b.lon-a.lon)*r/2)))));
}
export const target=r=>'geo:'+Number(r.lat).toFixed(6)+','+Number(r.lon).toFixed(6);
export const ticket=(r,id=r.id)=>({id,venue:r.venue,address:r.address,gate:r.gate,qr:target(r)});
const tally=arr=>{let m=new Map; for(const item of arr)m.set(item.id,(m.get(item.id)||0)+1);return m};
const full=r=>!!(r&&norm(r.venue)&&norm(r.address)&&norm(r.gate)&&point(r.lat,r.lon));
export function audit(input,register,limit=25,region=null){
 if(!input.length)throw Error('No tickets to inspect.');
 if(!Number.isFinite(limit)||limit<1||limit>500) throw Error('Choose a tolerance between 1 and 500 metres.');
 const trace=[], log=(tool,detail)=>trace.push({tool,detail});
 const seen=tally(input), approved=tally(register);
 const index=new Map(register.map(r=>[r.id,r]));
 log('Intake',input.length+' tickets read locally. No ticket data left the browser.');
 log('Reference check',register.length+' reference rows. '+[...approved.values()].filter(v=>v>1).length+' duplicate IDs. Matching is by ID, never row order.');
 const clean=register.filter(r=>approved.get(r.id)===1&&full(r));
 const result=input.map((t,i)=>{
   const ref=index.get(t.id),pin=readPin(t.qr),issues=[],diff=[];
   if(seen.get(t.id)>1)issues.push('Repeated ticket ID');
   if(!ref)issues.push('No approved record');
   else if(approved.get(t.id)>1)issues.push('Ambiguous reference');
   else if(!full(ref))issues.push('Incomplete reference');
   if(t.error)issues.push(t.error);
   if(!pin)issues.push('Unreadable or unsupported QR');
   if(['venue','address','gate'].some(k=>!norm(t[k])))issues.push('Missing printed field');
   const trusted=full(ref)&&approved.get(t.id)===1&&seen.get(t.id)===1;
   const offset=trusted&&region?meters(ref,region):null;
   if(offset!==null&&offset>region.radius)issues.push('Approved pin outside expected region');
   const distance=trusted&&pin?meters(ref,pin):null;
   if(trusted){
    for(const k of ['venue','address','gate'])if(norm(t[k])&&norm(t[k])!==norm(ref[k]))diff.push(k);
    if(distance!==null&&distance>limit)diff.push('qr');
   }
   const matches=pin?clean.filter(v=>meters(pin,v)<=limit):[];
   const sameLabel=r=>['venue','address','gate'].every(k=>norm(r[k])===norm(t[k]));
   const internal=matches.some(sameLabel);
   const destination=matches.length===1?matches[0]:null;
   const state=issues.length?'Review':diff.length?'Mismatch':'Matched';
   const kind=issues[0]||(state==='Matched'?'Matches register':internal&&destination?'Shared source error':diff.length===1&&diff[0]==='qr'?'QR pin mismatch':diff.length===1&&diff[0]==='gate'?'Wrong entrance':diff.includes('qr')?'Destination conflict':'Printed details differ');
   return {i,t,offset,ref:trusted?ref:null,pin,distance,diff,issues,internal,destination,kind,state};
 });
 const next=new Map(result.filter(r=>r.state==='Mismatch'&&r.destination&&r.destination.id!==r.t.id).map(r=>[r.t.id,r.destination.id]));
 const cycles=[],done=new Set;
 for(const start of next.keys()){
   const chain=[];let id=start;
   while(next.has(id)&&!done.has(id)){
     done.add(id);chain.push(id);id=next.get(id);
   }
   if(chain.includes(id))cycles.push(chain.slice(chain.indexOf(id)));
 }
 const counts={Matched:0,Review:0,Mismatch:0};
 result.forEach(r=>counts[r.state]++);
 const hidden=result.filter(r=>r.state==='Mismatch'&&r.internal).length;
 const missing=register.filter(r=>!seen.has(r.id)).map(r=>r.id);
 if(region)log('Independent region check',region.name+' · '+(region.radius/1000)+' km review radius · '+result.filter(r=>r.offset>region.radius).length+' outliers. '+region.source);
 log('Pin reader',result.filter(r=>r.pin).length+' supported destinations. Links are parsed locally and never opened.');
 log('Cross-check',hidden+' internally consistent mismatches. Compared venue, address, entrance and coordinates at '+limit+' m tolerance.');
 if(next.size)log('Swap detection',cycles.length?cycles.map(c=>[...c,c[0]].join(' → ')).join(' · '):'No closed swap. Check individual destination errors.');
 if(missing.length)log('Completeness',missing.length+' reference rows without tickets. Check the intended batch size.');
 const decision=counts.Mismatch?'Hold':counts.Review||missing.length?'Review':'Aligned';
 log('Decision',decision+' · '+counts.Mismatch+' mismatches, '+counts.Review+' unresolved. Nothing sent.');
 return {result,trace,counts,region,cycles,hidden,limit,decision,missing};
}
export function repair(report,indices){
 return report.result.map(r=>indices.includes(r.i)&&r.state==='Mismatch'&&r.ref?ticket(r.ref):{...r.t});
}
export function benchmark(register){
 const reg=register.slice(0,4);
 if(reg.length!==4||new Set(reg.map(r=>r.id)).size!==4||!reg.every(full))throw Error('Four unique reference records are required.');
 const permutations=a=>a.length?a.flatMap((x,i)=>permutations(a.filter((_,n)=>n!==i)).map(b=>[x,...b])):[[]];
 return permutations([0,1,2,3]).map(order=>{
   const rows=order.map((v,i)=>ticket(reg[v],reg[i].id));
   const report=audit(rows,reg);
   return {order,wrong:order.some((v,i)=>v!==i),simple:report.result.some(x=>!x.internal),caught:report.decision==='Hold',rows};
 });
}
