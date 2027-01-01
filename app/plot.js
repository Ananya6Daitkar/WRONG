export const escapeHTML=v=>String(v??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]));
export const dist=n=>n===null?'Unknown':n>=1000?(n/1000).toFixed(1)+' km':n+' m';
const short=s=>escapeHTML(s.length>22?s.slice(0,19)+'…':s);
let contours='';
for(let i=-12;i<=25;i++){
 let path='';
 for(let x=0;x<680;x+=6){
 const y=i*15+Math.sin(x/77+i*.17)*29+Math.sin(x/49-i*.12)*13+Math.cos(x/125-i*.21)*53;
 path+=(x?'L':'M')+x+' '+Math.round(y);
 }
 contours+='<path d="'+path+'"/>';
}
function marker(x,y,c,label,text,right){
 const w=Math.min(195,Math.max(116,text.length*7.1+28)), l=right?x-w+27:x-23;
 return `<g transform="translate(${x} ${y})"><circle r="39" fill="${c}" opacity=".08"/><circle r="24" fill="${c}" opacity=".16"/><circle r="10" fill="${c}" stroke="#102039" stroke-width="3"/><circle r="3" fill="#102039"/>
 <path d="M0 -15 C-5 -22 -17 -27 -17 -40 a17 17 0 1 1 34 0 C17 -27 5 -22 0 -15" fill="${c}" stroke="#112440" stroke-width="2"/><circle cy="-40" r="6" fill="#102039"/></g>
 <g transform="translate(${l} ${y+19})"><rect width="${w}" height="54" rx="9" fill="#0c1a32" stroke="#3a506e"/><text x="13" y="19" fill="${c}" font-family="monospace" font-size="11.5" letter-spacing="1.3" font-weight="600">${label}</text><text x="13" y="40" fill="white" font-weight="600" font-size="14.5">${short(text)}</text></g>`;
}
export function plot(row){
 let graphic='';
 const regionCheck=row?.offset>40000&&row.ref&&row.pin;
 if(regionCheck)row={...row,pin:row.ref,ref:{...row.region,venue:row.region.name},distance:row.offset,diff:['qr'],destination:{venue:row.cityError?'London, Ontario':'Reference pin'}};
 const mint='#65ebc0',red='#ff9778';
 if(row?.ref&&row.pin&&row.distance>0&&row.diff.includes('qr')){
 const order=row.pin.lon>=row.ref.lon,dy=row.pin.lat>row.ref.lat?-37:37;
 const y1=151-dy,y2=151+dy;
 const printed=row.destination?(row.destination.venue===row.ref.venue?row.destination.gate:row.destination.venue):'Ticket pin';
 const ref=row.destination?.venue===row.ref.venue?row.ref.gate:row.ref.venue;
 graphic=`<path class="flow" d="M${order?145:515} ${y1} L${order?515:145} ${y2}" stroke="#e5ebfa" stroke-width="2" fill="none"/>
 <rect x="274" y="132" width="112" height="38" rx="19" fill="#112640" stroke="#57708f"/><text x="330" y="157" fill="white" text-anchor="middle" font-size="17" font-weight="600">${dist(row.distance)}</text>
 ${marker(order?145:515,y1,mint,regionCheck?'EXPECTED':'APPROVED',ref,!order)}${marker(order?515:145,y2,red,regionCheck?'REGISTER':'QR TARGET',printed,order)}`;
 }else{
 const agree=row?.state==='Matched',c=agree?mint:'#ffcc85';
 graphic=`<g stroke="${c}" fill="none" opacity=".25"><circle cx="330" cy="148" r="90"/><circle cx="330" cy="148" r="114"/><circle cx="330" cy="148" r="139"/></g>
 ${marker(295,145,c,agree?'ALIGNED':'CHECK',row?.ref?.venue||row?.t?.venue||'Reference needed',false)}`;
 }
 return `<div class="plot"><svg viewBox="0 0 660 300" role="img" aria-label="Destination comparison diagram"><defs><pattern id="grid" width="34" height="34" patternUnits="userSpaceOnUse"><path d="M0 34V0H34" fill="none" stroke="#92bce8" opacity=".12"/><circle r="1.1" fill="#a5c9ef" opacity=".35"/></pattern></defs><rect width="660" height="300" fill="url(#grid)"/><g fill="none" stroke="#85bafb" stroke-width=".85" opacity=".18">${contours}</g>${graphic}</svg><span class="legend">Schematic · straight-line distance</span></div>`;
}
