'use strict';
const fs=require('node:fs/promises'),path=require('node:path');
const {createReadStream}=require('node:fs'),{randomUUID,createHash}=require('node:crypto'),{valid}=require('./tree.cjs');
async function atomic(file,data){const tmp=file+'.'+randomUUID()+'.tmp';try{const h=await fs.open(tmp,'wx');try{await h.writeFile(JSON.stringify(data));await h.sync();}finally{await h.close();}await fs.rename(tmp,file);}finally{await fs.rm(tmp,{force:true});}}
async function fingerprint(file,signal){const h=createHash('sha256');for await(const b of createReadStream(file,{signal}))h.update(b);return h.digest('hex');}
class Queue{
 constructor(storage){this.storage=storage;this.jobs=[];this.running=false;this.active=null;this.controller=null;this.committing=false;this.paused=false;}
 async load(){await fs.mkdir(this.storage.spool,{recursive:true});for(const name of await fs.readdir(this.storage.spool)){if(!/^[0-9a-f-]{36}\.json$/.test(name))continue;const j=JSON.parse(await fs.readFile(path.join(this.storage.spool,name),'utf8'));if(j.id+'.json'!==name||!valid(j.path)||!Array.isArray(j.parts))throw Error('Cola inválida');this.jobs.push(j);}return this;}
 file(j){return path.join(this.storage.spool,j.id+'.pending');}
 async save(j){await atomic(path.join(this.storage.spool,j.id+'.json'),j);}
 blocked(p){return this.jobs.some(j=>j.state==='cancelado'&&j.path.toLowerCase()===p.toLowerCase());}
 async add(id,p,size){if(this.jobs.some(j=>j.path.toLowerCase()===p.toLowerCase()))throw Error('Archivo pendiente o cancelado');const j={id,path:p,size,parts:[],state:'pendiente'};await this.save(j);this.jobs.push(j);return j;}
 async cleanup(j){await fs.rm(this.file(j),{force:true});await fs.rm(path.join(this.storage.spool,j.id+'.json'),{force:true});this.jobs=this.jobs.filter(x=>x!==j);}
 async cancel(id){const j=this.jobs.find(x=>x.id===id);if(!j||j.state==='completado'||j.state==='cancelado'||(this.active===j&&this.committing))throw Error('No cancelable');if(this.active===j){this.controller.abort();if(this.storage.transfer)this.storage.transfer.state='cancelando';return;}j.state='cancelado';await this.save(j);}
 pause(){this.paused=true;if(this.active&&!this.committing){this.controller.abort();if(this.storage.transfer)this.storage.transfer.state='pausando';}}
 async resume(){if(this.running)throw Error('Cola ocupada');this.paused=false;await this.recover();}
 async allow(id){const j=this.jobs.find(x=>x.id===id&&x.state==='cancelado');if(!j||this.running)throw Error('No disponible');await this.cleanup(j);}
 async run(j){if(this.paused||this.running||j.state==='cancelado')throw Error('Cola ocupada o cancelada');this.running=true;this.active=j;this.controller=new AbortController();const signal=this.controller.signal;this.committing=false;
 const t=this.storage;try{const stat=await fs.stat(this.file(j));if(stat.size!==j.size)throw Error('Temporal incompleto');j.state='verificando';await this.save(j);t.transfer={name:j.path.split('/').at(-1),path:j.path,state:'verificando',size:j.size,bytes:0,confirmed:0,segments:0,mbps:0,updated:Date.now()};
 const sha=await fingerprint(this.file(j),signal);signal.throwIfAborted();
 const existing=t.tree.get(j.path);let result;
 if(existing&&!existing.dir){if(existing.size!==j.size||existing.sha256!==sha){const err=Error('Archivo existente protegido');err.code='PROTECTED';throw err;}result={size:existing.size,sha256:existing.sha256,parts:existing.parts};}
 else{j.state='subiendo';await this.save(j);signal.throwIfAborted();const pieces=j.path.split('/');result=await t.uploadFile(this.file(j),pieces.slice(0,-1).join('/'),pieces.at(-1),{signal,parts:j.parts,save:async parts=>{j.parts=parts.slice();await this.save(j);}});if(result.sha256!==sha)throw Error('Contenido cambió');}
 signal.throwIfAborted();this.committing=true;j.state='confirmando';if(!existing)await t.tree.put(j.path,result);j.state='completado';await this.save(j);await this.cleanup(j);t.transfer={...t.transfer,state:existing?'sin cambios':'completado',bytes:j.size,confirmed:j.size,mbps:0};return true;
 }catch(e){if(signal.aborted||e.code==='PROTECTED'){j.state=signal.aborted&&this.paused?'pausado':'cancelado';await this.save(j);if(t.transfer)t.transfer={...t.transfer,state:signal.aborted?(this.paused?'pausado':'cancelado'):'archivo protegido',mbps:0};return false;}j.state='error';await this.save(j);if(t.transfer)t.transfer.state='error';throw e;}finally{this.running=false;this.active=null;this.controller=null;this.committing=false;}}
 async recover(){if(this.paused)return;for(const j of [...this.jobs]){if(this.paused)break;if(j.state==='cancelado')continue;if(j.state==='completado'){await this.cleanup(j);continue;}try{await this.run(j);}catch{break;}}}
 snapshot(){return this.jobs.map(j=>({id:j.id,path:j.path,size:j.size,state:j===this.active&&this.controller?.signal.aborted?'cancelando':j.state,confirmed:j.parts.reduce((a,p)=>a+p.size,0),cancelable:j.state!=='cancelado'&&j.state!=='completado'&&!(j===this.active&&(this.committing||this.controller?.signal.aborted))}));}
}
module.exports={Queue,fingerprint};
