// No imports, build tools or remote scripts required by the portable edition.
import fs from 'node:fs';
const read=p=>fs.readFileSync('app/'+p,'utf8');
const base=p=>fs.readFileSync('app/'+p).toString('base64');
const scripts=['vendor/icons.js','agent.js','examples.js','plot.js','read.js','main.js'].map(p=>read(p).replace(/^import .*;$/gm,'').replace(/^export /gm,'')).join('\n');
const docApi=`
function assetUrl(s,type){return URL.createObjectURL(new Blob([Uint8Array.from(atob(s),c=>c.charCodeAt(0))],{type}))}
const pdfHref=assetUrl("${base('vendor/pdf.min.mjs')}","text/javascript");
const workerHref=assetUrl("${base('vendor/pdf.worker.min.mjs')}","text/javascript");
const samples=${JSON.stringify(Object.fromEntries(fs.readdirSync('app/examples').map(k=>['/examples/'+k,base('examples/'+k)])))};
const localExamples=Object.fromEntries(Object.entries(samples).map(([k,b])=>[k,assetUrl(b,k.endsWith('pdf')?'application/pdf':'text/csv')]));
`;
const body=scripts.replace('const $=s=>document.querySelector(s)','const e=escapeHTML;const $=s=>document.querySelector(s)').replace("import('./vendor/pdf.min.mjs')","import(pdfHref)")
.replace("new URL('./vendor/pdf.worker.min.mjs',import.meta.url).href","workerHref")
.replace("new URL('./vendor/fonts/',import.meta.url).href","undefined")
.replace("useSystemFonts:false","useSystemFonts:true")
.replace("'<a download href=\"'+u", "'<a download=\"'+u.split('/').pop()+'\" href=\"'+localExamples[u]")
.replace(/const resp=await fetch\('\/api\/evidence[^]*?const data=await resp.json\(\);/,'const data=await portableCheck(key,route);')
.replace("Check via Produck","Produck setup");
const wrapper=`
async function portableCheck(key,mode){
 if(mode==='live')return {status:'Server needed',message:'Open the Node edition to use a server-side Produck key. No key belongs in the browser.'};
 return evidence(new URL('https://localhost/api/evidence?case='+key+'&mode=direct'),{},(url,opts)=>{const uri=new URL(url);if(uri.hostname==='en.wikipedia.org')uri.searchParams.set('origin','*');return fetch(uri,{...opts,headers:{Accept:'application/json'}})});
}
`;
const evidence=fs.readFileSync('server/evidence.js','utf8').split('export async function rescueEvidence')[0].replace(/^import .*;$/gm,'').replace(/async function connect[^]*?export async function evidence/,'async function evidence').replace('mode===\'live\'?await connect(env.PRODUCK_API_KEY,fetcher,events):null','null').replaceAll('function evidence(','function browserEvidence(');
const js=docApi+'\n'+evidence+wrapper.replace('return evidence(','return browserEvidence(')+body;
new Function(js);
const html=read('audit.html').replace('<a href="/#demo" class="btn">Live demo</a>','').replaceAll('/story/logo.svg','/mark.svg').replaceAll('/mark.svg','data:image/svg+xml;base64,'+base('mark.svg')).replace('<link rel="stylesheet" href="/styles.css">','<style>'+read('styles.css')+'</style>').replace('<script type="module" src="/main.js"></script>',()=>'<script>\n(()=>{\n'+js+'\n})();\n</script>')+'\n<!--\n'+read('vendor/LICENSE-lucide.txt')+'\n'+read('vendor/LICENSE-pdfjs.txt')+'\n-->';
fs.writeFileSync(process.argv[2]||'WrongGate-Agent.html',html);
console.log('Portable agent ready. '+html.length+' characters.');
