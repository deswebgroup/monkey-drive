'use strict';
const fs=require('node:fs/promises'),path=require('node:path');
const {createReadStream}=require('node:fs'),{randomUUID,createHash}=require('node:crypto'),{valid}=require('./tree.cjs');
async function atomic(file,data){const tmp=file+'.'+randomUUID()+'.tmp';try{const h=await fs.open(tmp,'wx');try{await h.writeFile(JSON.stringify(data));await h.sync();}finally{await h.close();}await fs.rename(tmp,file);}finally{await fs.rm(tmp,{force:true});}}
async function fingerprint(file,signal){const h=createHash('sha256');for await(const b of createReadStream(file,{signal}))h.update(b);return h.digest('hex');}
class Queue{
 constructor(storage){this.storage=storage;this.jobs=[];this.active=new Map();this.paused=false;this.history=[];this.historyTail=Promise.resolve();}
 get running(){return this.active.size>0;}
 get committing(){return [...this.active.values()].some(a=>a.committing);}
 async remember(j){const work=this.historyTail.then(async()=>{const next=[...this.history.filter(x=>x.id!==j.id),{id:j.id,path:j.path,size:j.size,state:j.state,at:Date.now()}];await atomic(path.join(this.storage.spool,'history.json'),next);this.history=next;});this.historyTail=work.catch(()=>{});return work;}
 async load(){await fs.mkdir(this.storage.spool,{recursive:true});try{this.history=JSON.parse(await fs.readFile(path.join(this.storage.spool,'history.json'),'utf8'));if(!Array.isArray(this.history))throw Error('Historial inválido');}catch(e){if(e.code!=='ENOENT')throw e;}for(const name of await fs.readdir(this.storage.spool)){if(!/^[0-9a-f-]{36}\.json$/.test(name))continue;const j=JSON.parse(await fs.readFile(path.join(this.storage.spool,name),'utf8'));if(j.id+'.json'!==name||!valid(j.path)||!Array.isArray(j.parts))throw Error('Cola inválida');this.jobs.push(j);}return this;}
 file(j){return path.join(this.storage.spool,j.id+'.pending');}
 async save(j){await atomic(path.join(this.storage.spool,j.id+'.json'),j);}
 blocked(p){return this.jobs.some(j=>j.state==='cancelado'&&j.path.toLowerCase()===p.toLowerCase());}
 async add(id,p,size){if(this.jobs.some(j=>j.path.toLowerCase()===p.toLowerCase()))throw Error('Archivo pendiente o cancelado');const j={id,path:p,size,parts:[],state:'pendiente'};await this.save(j);this.jobs.push(j);return j;}
 async cleanup(j){if(j.state==='completado'||j.state==='cancelado')await this.remember(j);await fs.rm(this.file(j),{force:true});await fs.rm(path.join(this.storage.spool,j.id+'.json'),{force:true});this.jobs=this.jobs.filter(x=>x!==j);}
 async cancel(id){const j=this.jobs.find(x=>x.id===id),a=this.active.get(id);if(!j||j.state==='completado'||j.state==='cancelado'||a?.committing)throw Error('No cancelable');if(a){a.controller.abort();a.transfer.state='cancelando';return;}j.state='cancelado';await this.save(j);await this.remember(j);}
 pause(){this.paused=true;for(const a of this.active.values())if(!a.committing){a.controller.abort();a.transfer.state='pausando';}}
 async resume(){if(this.running)throw Error('Cola ocupada');this.paused=false;await this.recover();}
 async allow(id){const j=this.jobs.find(x=>x.id===id&&x.state==='cancelado');if(!j||this.running)throw Error('No disponible');await this.cleanup(j);}
 async run(j){if(this.paused||this.active.size>=3||this.active.has(j.id)||j.state==='cancelado')throw Error('Cola ocupada o cancelada');const a={controller:new AbortController(),committing:false,transfer:{}};this.active.set(j.id,a);const signal=a.controller.signal;
 const t=this.storage;try{const stat=await fs.stat(this.file(j));if(stat.size!==j.size)throw Error('Temporal incompleto');j.state='verificando';await this.save(j);Object.assign(a.transfer,{name:j.path.split('/').at(-1),path:j.path,state:'verificando',size:j.size,bytes:0,confirmed:0,segments:0,mbps:0,updated:Date.now()});t.transfer=a.transfer;
 const sha=await fingerprint(this.file(j),signal);signal.throwIfAborted();
 const existing=t.tree.get(j.path);let result;
 if(existing&&!existing.dir){if(existing.size!==j.size||existing.sha256!==sha){const err=Error('Archivo existente protegido');err.code='PROTECTED';throw err;}result={size:existing.size,sha256:existing.sha256,parts:existing.parts};}
 else{j.state='subiendo';await this.save(j);signal.throwIfAborted();const pieces=j.path.split('/');result=await t.uploadFile(this.file(j),pieces.slice(0,-1).join('/'),pieces.at(-1),{id:j.id,transfer:a.transfer,signal,parts:j.parts,save:async parts=>{j.parts=parts.slice();await this.save(j);}});if(result.sha256!==sha)throw Error('Contenido cambió');}
 signal.throwIfAborted();j.state='verificando remoto';a.transfer.state=j.state;await this.save(j);if(t.verifyFile)await t.verifyFile(result,signal);signal.throwIfAborted();a.committing=true;j.state='confirmando';if(!existing){if(t.publishPath&&result.parts.length)await t.publishPath({op:'put',to:j.path,nodes:[{...result,path:j.path,dir:false}]});await t.tree.put(j.path,result);}j.state='completado';await this.save(j);await this.cleanup(j);Object.assign(a.transfer,{state:existing?'sin cambios':'completado',bytes:j.size,confirmed:j.size,mbps:0});return true;
 }catch(e){if(signal.aborted||e.code==='PROTECTED'){j.state=signal.aborted&&this.paused?'pausado':'cancelado';await this.save(j);Object.assign(a.transfer,{state:signal.aborted?(this.paused?'pausado':'cancelado'):'archivo protegido',mbps:0});if(j.state==='cancelado')await this.remember(j);return false;}j.state='error';await this.save(j);a.transfer.state='error';throw e;}finally{this.active.delete(j.id);}}
 async recover(){if(this.paused)return;const jobs=[...this.jobs].filter(j=>j.state!=='cancelado');for(let i=0;i<jobs.length&&!this.paused;i+=3){const results=await Promise.allSettled(jobs.slice(i,i+3).map(j=>j.state==='completado'?this.cleanup(j):this.run(j)));if(results.some(r=>r.status==='rejected'))break;}}
 snapshot(){return this.jobs.map(j=>{const a=this.active.get(j.id);return {id:j.id,path:j.path,size:j.size,state:a?.controller.signal.aborted?'cancelando':a?.transfer.state||j.state,confirmed:j.parts.reduce((s,p)=>s+p.size,0),progress:a?.transfer||null,cancelable:!['cancelado','completado'].includes(j.state)&&!a?.committing&&!a?.controller.signal.aborted};});}
}
module.exports={Queue,fingerprint};
