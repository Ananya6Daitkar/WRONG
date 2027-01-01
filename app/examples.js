import {ticket} from './agent.js';
const make=(prefix,rows)=>rows.map(([venue,address,gate,lat,lon],i)=>({id:prefix+(101+i),venue,address,gate,lat,lon}));
export const regions={
 exam:{name:'Bengaluru, India',lat:12.97889,lon:77.59167,article:'Bangalore'},
 clinic:{name:'London, UK',lat:51.50722,lon:-0.1275,article:'London'},
 campus:{name:'San Luis Obispo, USA',lat:35.27417,lon:-120.66306,article:'San_Luis_Obispo,_California'}
};
for(const r of Object.values(regions)){r.radius=40000;r.source='Offline city reference · Wikipedia';}
export const cases={
 exam:{name:'Bengaluru',sector:'Exams',title:'Exam admissions',label:'campus',city:'Bengaluru',note:'Synthetic exams and entrances. Campus points are approximate. No real school issued these tickets.',
 register:make('BLR-',[
 ['DPS South','Bikaspura Main Road, Konanakunte','South entrance',12.893769,77.563782],
 ['DPS East','Sulikunte, Dommasandra Post','Main entrance',12.884109,77.725586],
 ['DPS North','Sathnur Village, Bagalur Post','North entrance',13.117757,77.641655],
 ['DPS Electronic City','Bettadasanapura, Begur Hobli','Visitor entrance',12.846870,77.629396]])},
 clinic:{name:'London',sector:'Healthcare',title:'Clinic appointments',label:'hospital',city:'London',note:'Fictional bookings at approximate public hospital locations. All entrances are illustrative.',
 register:make('LON-',[
 ["St Thomas' Hospital",'Westminster Bridge Road','West entrance',51.4982,-0.1187],
 ["Guy's Hospital",'Great Maze Pond','Main reception',51.5033,-0.0866],
 ['University College Hospital','Euston Road','Reception A',51.5246,-0.1351],
 ['Royal London Hospital','Whitechapel Road','Main reception',51.5186,-0.0581]])},
 campus:{name:'California',sector:'Move-in',title:'Campus move-in',label:'entrance',city:'San Luis Obispo',note:'Fictional assignments and illustrative access points in San Luis Obispo. Do not use for navigation.',
 register:make('SLO-',[
 ['University residences','Campus Way','West gate',35.3008,-120.6679],
 ['University residences','Campus Way','East gate',35.3002,-120.6549],
 ['Faculty housing','College Lane','Gate 3',35.2963,-120.6645],
 ['Student village','College Lane','Gate 4',35.2997,-120.6579]])}
};
export function sample(key,mode='shared'){
 const c=cases[key], reg=c.register.map(r=>({...r})), input=reg.map(r=>ticket(r));
 if(mode==='city'){
  reg[0]={...reg[0],venue:'London Clinic Annex',gate:'Front desk',address:'London',lat:42.985,lon:-81.24528};
  input[0]=ticket(reg[0]);
 }
 if(mode==='shared'||mode==='qr'){
   for(const i of [0,1])if(mode==='shared') input[i]=ticket(reg[1-i],reg[i].id);else input[i].qr=ticket(reg[1-i]).qr;
 }
 if(mode==='gate')input[0].gate=reg[1].gate;
 if(mode==='missing')reg.splice(0,1);
 if(mode==='bad')input[0].qr='unverified';
 return {reg,input};
}
