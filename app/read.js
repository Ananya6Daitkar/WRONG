// Strict fallback for the pristine, axis-aligned V3-M symbols in our slip layout.
// Unsupported layouts are held for review. No external QR or document service.
function decodeGrid(m) {
 const patterns=[(x,y)=>(x+y)%2,y=>y%2,(_,x)=>x%3,(x,y)=>(x+y)%3,(y,x)=>(Math.floor(y/2)+Math.floor(x/3))%2,(x,y)=>x*y%2+x*y%3,(x,y)=>(x*y%2+x*y%3)%2,(x,y)=>((x+y)%2+x*y%3)%2];
 const fmt=[0x5412,0x5125,0x5e7c,0x5b4b,0x45f9,0x40ce,0x4f97,0x4aa0];
 let header=0;
 for(let i=0;i<15;i++)header|=m[i<6?i:i<8?i+1:i+14][8]<<i;
 const mask=patterns[fmt.indexOf(header)];
 if(!mask)return '';
 let bits=[],up=true;
 for(let c=28;c>0;c-=2){
  if(c===6)c--;
  for(let j=0;j<29;j++){
   const y=up?28-j:j;
   for(const x of [c,c-1]){
    if((x<=8&&y<=8)||(x>=21&&y<=8)||(x<=8&&y>=21)||x===6||y===6||(x>=20&&x<=24&&y>=20&&y<=24))continue;
    bits.push(m[y][x]^Number(mask(y,x)===0));
   }
  }
  up=!up;
 }
 const at=(i,n)=>parseInt(bits.slice(i,i+n).join(''),2);
 if(at(0,4)!==4||at(4,8)>42)return '';
 // Check all 26 parity symbols. Never guess unreadable bytes.
 const words=Array.from({length:70},(_,i)=>at(8*i,8));
 const mul=(a,b)=>{let v=0;while(b){if(b&1)v^=a;a<<=1;if(a&256)a^=285;b>>=1}return v};
 for(let x=1,i=0;i<26;i++,x=mul(x,2))if(words.reduce((r,w)=>mul(r,x)^w,0))return '';
 return Array.from({length:at(4,8)},(_,i)=>String.fromCharCode(at(12+i*8,8))).join('');
}
export function readGrid(canvas){
 const w=canvas.width,h=canvas.height,p=canvas.getContext('2d').getImageData(0,0,w,h).data;
 if(Math.abs(w/h-1.75)>.01)return '';
 const m=Array.from({length:29},(_,y)=>Array.from({length:29},(_,x)=>{
  const i=(Math.floor((89.5+y*5)*h/320)*w+Math.floor((381.5+x*5)*w/560))*4;
  return Number(p[i]+p[i+1]+p[i+2]<385);
 }));
 return decodeGrid(m);
}
export async function pdfRows(bytes,progress=()=>{},platform={}){
 const pdf=platform.pdf||await import('./vendor/pdf.min.mjs');
 if(!platform.pdf) pdf.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdf.worker.min.mjs',import.meta.url).href;
 const doc=await pdf.getDocument({data:bytes,standardFontDataUrl:platform.fonts||new URL('./vendor/fonts/',import.meta.url).href,isEvalSupported:false,enableXfa:false,useSystemFonts:false,disableAutoFetch:true,disableStream:true,maxImageSize:8000000,stopAtErrors:true}).promise;
 const rows=[];
 try{
  if(doc.numPages>40)throw Error('PDF limit is 40 pages. Split the batch first.');
  let detector;
  if(globalThis.BarcodeDetector)try{detector=new BarcodeDetector({formats:['qr_code']})}catch{}
  for(let j=1;j<=doc.numPages;j++){
   progress('Checking page '+j+' of '+doc.numPages);
   const page=await doc.getPage(j);
   const text=(await page.getTextContent()).items.filter(x=>x.str?.trim()).map(x=>x.str.trim());
   let row={},bad=false;
   for(const key of (platform.directionsSlip?['id','session','zone']:['id','venue','address','gate'])){
    const vals=text.filter(s=>s.toLowerCase().startsWith(key+':'));
    row[key]=vals[0]?.slice(key.length+1).trim()||'';
    if(vals.length!==1||!row[key]||row[key].length>300)bad=true;
   }
   if(!/^[\p{L}\p{N}_][\p{L}\p{N}_.-]{0,39}$/u.test(row.id)){row.id='Page-'+j;bad=true}
   const base=page.getViewport({scale:1});
   const view=page.getViewport({scale:Math.min(3,1900/Math.max(base.width,base.height))});
   const canvas=platform.canvas?platform.canvas(Math.ceil(view.width),Math.ceil(view.height)):document.createElement('canvas');
   canvas.width=Math.ceil(view.width);canvas.height=Math.ceil(view.height);
   await page.render({canvasContext:canvas.getContext('2d'),viewport:view}).promise;
   let hits=[];if(detector)try{hits=await detector.detect(canvas)}catch{}
   row.qr=hits.length===1?hits[0].rawValue:hits.length?'':readGrid(canvas);
   if(bad||hits.length>1)row.error=bad?'Review PDF fields':'Multiple QR codes';
   if(!row.qr)row.error=row.error||'QR could not be decoded';
   rows.push(row);page.cleanup();canvas.width=canvas.height=0;
  }
  return rows;
 }finally{await doc.destroy()}
}
