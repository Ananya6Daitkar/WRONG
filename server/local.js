import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {parseEnv} from 'node:util';
import {handle} from './evidence.js';
const port=Number(process.env.PORT||4180),root=new URL('../app/',import.meta.url);
createServer(async(req,res)=>{
 try{
   if(!['127.0.0.1:'+port,'localhost:'+port].includes(req.headers.host))return res.writeHead(403).end();
   const env={...process.env,...parseEnv(await readFile(new URL('../.env',import.meta.url),'utf8').catch(()=>''))};
   const reply=await handle(new Request('http://localhost:'+port+req.url,{method:req.method}),env,async file=>readFile(new URL(file,root)).catch(()=>undefined));
   res.writeHead(reply.status,Object.fromEntries(reply.headers));res.end(Buffer.from(await reply.arrayBuffer()));
 }catch{res.writeHead(500);res.end('Request failed.')}
}).listen(port,'127.0.0.1',()=>console.log('WrongGate at http://127.0.0.1:'+port));
