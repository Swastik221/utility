// node render.mjs <outdir> [fps | t1,t2,...]
import {createRequire} from 'module';import fs from 'fs';import path from 'path';import {fileURLToPath} from 'url';
const here=path.dirname(fileURLToPath(import.meta.url));const {chromium}=createRequire(path.join(here,'../../../package.json'))('playwright');
const [,,out,arg='12']=process.argv;fs.mkdirSync(out,{recursive:true});const list=arg.includes('.')||arg.includes(',');const ts=list?arg.split(',').map(Number):Array.from({length:15*+arg},(_,i)=>i/+arg);
const b=await chromium.launch({channel:'chrome',headless:true});const N=Math.min(4,ts.length);let next=0;
await Promise.all(Array.from({length:N},async()=>{const p=await b.newPage();p.on('pageerror',e=>console.log('ERR',e.message));for(const f of ['engine.js','people.js','scenes.js'])await p.addScriptTag({path:path.join(here,f)});await p.evaluate(()=>boot());
  while(next<ts.length){const i=next++;const d=await p.evaluate(t=>{draw(t);return CV.toDataURL('image/jpeg',.95)},ts[i]);fs.writeFileSync(path.join(out,(list?'t'+ts[i].toFixed(2):String(i).padStart(4,'0'))+'.jpg'),Buffer.from(d.split(',')[1],'base64'))}}));
await b.close();
