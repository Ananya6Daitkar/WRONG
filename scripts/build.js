import fs from 'node:fs';
import path from 'node:path';
const assets={};
for(const file of fs.readdirSync('app',{recursive:true})){
 const p=path.join('app',file);
 if(fs.lstatSync(p).isFile()&&!file.startsWith('.')&&!file.includes('/.'))assets[file.split(path.sep).join('/')]=fs.readFileSync(p).toString('base64');
}
const source=fs.readFileSync('app/rescue.js','utf8').replace(/^export /gm,'')+'\n'+fs.readFileSync('server/evidence.js','utf8').replace(/^import .*;$/gm,'').replaceAll('export async function','async function');
const worker=source+'\nconst assets='+JSON.stringify(assets)+';\nexport default {fetch(req,env){return handle(req,env,path=>Object.hasOwn(assets,path)?Uint8Array.from(atob(assets[path]),c=>c.charCodeAt(0)):undefined,fetch,true)}};';
fs.mkdirSync('dist/server',{recursive:true});fs.mkdirSync('dist/.openai',{recursive:true});
if(fs.existsSync('.openai/hosting.json'))fs.copyFileSync('.openai/hosting.json','dist/.openai/hosting.json');
else fs.writeFileSync('dist/.openai/hosting.json','{}');
fs.writeFileSync('dist/server/index.js',worker);
console.log('Prepared '+Object.keys(assets).length+' assets, '+worker.length+' bytes.');
