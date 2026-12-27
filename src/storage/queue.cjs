'use strict';
const fs=require('node:fs/promises'),path=require('node:path');
const {createReadStream}=require('node:fs'),{randomUUID,createHash}=require('node:crypto'),{valid}=require('./tree.cjs');
const {total,validParts,describeError,recoveryError}=require('./recovery.cjs');
const {StagePool,UPLOADS,VERIFICATIONS,MAX_JOBS,retryDelay,transientCode}=require('./transfer-policy.cjs');
const {capture,annotate}=require('./diagnostic-log.cjs');
const {receipt,matches,sameIds}=require('./verified-receipt.cjs');
async function atomic(file,data){const tmp=file+'.'+randomUUID()+'.tmp';try{const h=await fs.open(tmp,'wx');try{await h.writeFile(JSON.stringify(data));await h.sync();}finally{await h.close();}await fs.rename(tmp,file);}finally{await fs.rm(tmp,{force:true});}}
async function fingerprint(file,signal){const h=createHash('sha256');for await(const b of createReadStream(file,{signal}))h.update(b);return h.digest('hex');}
class Queue{
 constructor(storage){this.storage=storage;this.jobs=[];this.active=new Map();this.runningPromises=new Map();this.paused=false;this.history=[];this.historyTail=Promise.resolve();this.uploadStage=new StagePool(UPLOADS);this.verifyStage=new StagePool(VERIFICATIONS);this.resuming=false;}
 get maxJobs(){return this.storage.performance?this.storage.performance.uploads+this.storage.performance.verifications:MAX_JOBS;}
 get running(){return this.active.size>0;}
 get committing(){return [...this.active.values()].some(a=>a.committing);}
 async remember(j){const work=this.historyTail.then(async()=>{const next=[...this.history.filter(x=>x.id!==j.id),{id:j.id,path:j.path,size:j.size,state:j.state,at:Date.now(),diagnostic:j.diagnostic||null,failures:j.failures||[]}];await atomic(path.join(this.storage.spool,'history.json'),next);this.history=next;});this.historyTail=work.catch(()=>{});return work;}
 async load(){await fs.mkdir(this.storage.spool,{recursive:true});try{this.history=JSON.parse(await fs.readFile(path.join(this.storage.spool,'history.json'),'utf8'));if(!Array.isArray(this.history))throw Error('Historial inválido');}catch(e){if(e.code!=='ENOENT')throw e;}for(const name of await fs.readdir(this.storage.spool)){if(!/^[0-9a-f-]{36}\.json$/.test(name))continue;const j=JSON.parse(await fs.readFile(path.join(this.storage.spool,name),'utf8'));if(j.id+'.json'!==name||!valid(j.path)||!Array.isArray(j.parts))throw Error('Cola inválida');this.jobs.push(j);}return this;}
 file(j){return path.join(this.storage.spool,j.id+'.pending');}
 async save(j){await atomic(path.join(this.storage.spool,j.id+'.json'),j);}
 blocked(p){return this.jobs.some(j=>j.state==='cancelado'&&j.path.toLowerCase()===p.toLowerCase());}
 async add(id,p,size){if(this.jobs.some(j=>j.path.toLowerCase()===p.toLowerCase()))throw Error('Archivo pendiente o cancelado');const j={id,path:p,size,parts:[],state:'pendiente'};await this.save(j);this.jobs.push(j);return j;}
 async cleanup(j){if(j.state==='completado'||j.state==='cancelado')await this.remember(j);await fs.rm(this.file(j),{force:true});await fs.rm(path.join(this.storage.spool,j.id+'.json'),{force:true});this.jobs=this.jobs.filter(x=>x!==j);}
 async cancel(id){const j=this.jobs.find(x=>x.id===id),a=this.active.get(id);if(!j||j.state==='completado'||j.state==='cancelado'||a?.committing)throw Error('No cancelable');if(a){a.controller.abort();a.transfer.state='cancelando';return;}j.state='cancelado';await this.save(j);await this.remember(j);}
 pause(){this.paused=true;for(const a of this.active.values())if(!a.committing){a.controller.abort();a.transfer.state='pausando';}}
 async resume(){if(this.resuming)return;this.resuming=true;try{this.paused=false;for(const j of this.jobs.filter(j=>j.state==='completado'&&j.cleanupBlocked&&!this.active.has(j.id))){delete j.cleanupBlocked;await this.save(j);}for(const j of this.jobs.filter(j=>j.state==='error'&&!this.active.has(j.id)&&(!j.retryAt||j.retryAt<=Date.now()))){j.retryCount=0;j.retryAt=Date.now();await this.save(j);}}finally{this.resuming=false;}await this.recover({automatic:true});}
 async allow(id){const j=this.jobs.find(x=>x.id===id&&x.state==='cancelado');if(!j||this.running)throw Error('No disponible');await this.cleanup(j);}
 run(j){const current=this.runningPromises.get(j.id);if(current)return current;const task=this.runJob(j).finally(()=>this.runningPromises.delete(j.id));this.runningPromises.set(j.id,task);return task;}
 async runWhenReady(j){for(;;){const current=this.runningPromises.get(j.id);if(current)return current;if(this.paused)return false;if(!this.jobs.includes(j))return j.state==='completado';if(j.state==='cancelado')return false;if(j.state==='error'&&(!j.retryAt||j.retryAt>Date.now()))throw Error('QUEUE_RETRY');if(this.active.size<this.maxJobs)return this.run(j);await new Promise(resolve=>setTimeout(resolve,100));}}
 async runJob(j){if(this.paused||this.active.size>=this.maxJobs||this.active.has(j.id)||j.state==='cancelado')throw Error('Cola ocupada o cancelada');const a={controller:new AbortController(),committing:false,transfer:{},started:Date.now()};this.active.set(j.id,a);const signal=a.controller.signal;
 const t=this.storage;let committed=false;const retry=j.state!=='pendiente'||j.parts.length>0;try{if(j.state==='completado'){committed=true;a.committing=true;await this.cleanup(j);return true;}const stat=await fs.stat(this.file(j));if(stat.size!==j.size)throw recoveryError('TEMP_INCOMPLETE');j.state='verificando';delete j.error;delete j.retryAt;await this.save(j);Object.assign(a.transfer,{name:j.path.split('/').at(-1),path:j.path,state:'verificando',size:j.size,bytes:total(j.parts),confirmed:total(j.parts),segments:0,mbps:0,updated:Date.now()});t.transfer=a.transfer;
 const sha=await fingerprint(this.file(j),signal);signal.throwIfAborted();if(j.sha256&&j.sha256!==sha)throw recoveryError('LOCAL_CHANGED');j.sha256=sha;await this.save(j);if(!validParts(j.parts,j.size))throw recoveryError('RECOVERY_CHECKPOINT');
 const existing=t.tree.get(j.path);let result;
 if(existing){if(existing.dir||existing.size!==j.size||existing.sha256&&existing.sha256!==sha||!existing.sha256&&!t.verifyFile)throw recoveryError('PROTECTED');result={size:existing.size,sha256:sha,parts:existing.parts};}
 else{
  let recovered=null;
  if(j.parts.length&&total(j.parts)===j.size)recovered=j.parts.slice();
  else if(retry&&t.recoverParts){j.state='recuperando';a.transfer.state=j.state;await this.save(j);recovered=await t.recoverParts(j,signal);}
  if(recovered){if(!t.verifyFile||!validParts(recovered,j.size)||total(recovered)!==j.size)throw recoveryError('RECOVERY_CHECKPOINT');result={size:j.size,sha256:sha,parts:recovered};}
  else{if(j.uncertain)throw recoveryError('UPLOAD_UNCERTAIN');j.state='esperando envío';a.transfer.state=j.state;await this.save(j);signal.throwIfAborted();const pieces=j.path.split('/');result=await this.uploadStage.run(async()=>{j.state='subiendo';a.transfer.state=j.state;await this.save(j);return t.uploadFile(this.file(j),pieces.slice(0,-1).join('/'),pieces.at(-1),{id:j.id,transfer:a.transfer,signal,parts:j.parts,beforeCommit:async()=>{j.uncertain=true;await this.save(j);},save:async parts=>{j.parts=parts.slice();delete j.uncertain;await this.save(j);}});},signal);if(result.sha256!==sha)throw recoveryError('LOCAL_CHANGED');}
 }
 signal.throwIfAborted();j.state='en cola de verificación';a.transfer.state=j.state;a.transfer.bytes=j.size;await this.save(j);
 const saved=matches(j.verified,result)?j.verified:matches(existing,result)?existing:null;
 if(t.verifyFile)await this.verifyStage.run(async()=>{
  let ids=null;
  if(t.checkVerifiedParts){j.state='verificando remoto';a.transfer.state='validando referencias';await this.save(j);ids=await t.checkVerifiedParts(result,signal);}
  if(saved&&sameIds(saved.documentIds,ids)){Object.assign(result,receipt(result,ids,saved.verifiedAt));a.transfer.verifyBytes=j.size;}
  else{
   j.state='verificando remoto';a.transfer.state=j.state;await this.save(j);
   await t.verifyFile(result,signal,n=>{a.transfer.verifyBytes=n;a.transfer.updated=Date.now();},{onWait:(until,n)=>{a.transfer.state='esperando verificación';a.transfer.waitUntil=until;a.transfer.verifyBytes=n;a.transfer.updated=Date.now();},onResume:()=>{a.transfer.state='verificando remoto';delete a.transfer.waitUntil;}});
   if(t.checkVerifiedParts){const after=await t.checkVerifiedParts(result,signal);if(!sameIds(ids,after))throw recoveryError('REMOTE_DOCUMENT_CHANGED');Object.assign(result,receipt(result,after));}
  }
  if(result.verifiedAt)j.verified=receipt(result,result.documentIds,result.verifiedAt);
  j.parts=result.parts.slice();delete j.uncertain;await this.save(j);
 },signal);signal.throwIfAborted();
 j.parts=result.parts.slice();delete j.uncertain;await this.save(j);a.committing=true;j.state='confirmando';a.transfer.state='sincronizando índice';await this.save(j);
 if(!existing||!existing.sha256||result.verifiedAt&&(!matches(existing,result)||!sameIds(existing.documentIds,result.documentIds))){if(t.tree.commitUpload){await t.tree.commitUpload(j.path,result,existing,t.publishPath?record=>t.publishPath(record):undefined);}else{if(t.publishPath&&result.parts.length){try{await t.publishPath({op:'put',to:j.path,nodes:[{...result,path:j.path,dir:false}]});}catch(e){throw annotate(e,{stage:'publicar índice',method:'messages.sendMessage'});}}a.transfer.state='guardando índice local';try{await t.tree.put(j.path,result);}catch(e){throw annotate(e,{stage:'guardar árbol'});}}}
 j.state='completado';delete j.retryAt;delete j.retryCount;await this.save(j);committed=true;a.transfer.state='finalizando';await this.cleanup(j);Object.assign(a.transfer,{state:existing?'sin cambios':'completado',bytes:j.size,confirmed:j.size,mbps:0});return true;
 }catch(e){if(!signal.aborted){const ctx={stage:j.state,id:j.id,path:j.path,total:j.size,bytes:a.transfer.verifyBytes??a.transfer.bytes,confirmed:total(j.parts),retry:j.retryCount||0,elapsedMs:Date.now()-a.started};j.diagnostic=t.diagnostics?.record(e,ctx)||capture(e,ctx);j.failures=[...(j.failures||[]),j.diagnostic].slice(-20);}if(committed){j.state='completado';j.cleanupBlocked=true;j.error='Archivo confirmado; limpieza local pendiente.';await this.save(j).catch(()=>{});Object.assign(a.transfer,{state:'completado',bytes:j.size,confirmed:j.size,mbps:0});return true;}if(j.state==='completado')j.state='confirmando';if(signal.aborted||e.code==='PROTECTED'){j.state=signal.aborted&&this.paused?'pausado':'cancelado';await this.save(j);Object.assign(a.transfer,{state:signal.aborted?(this.paused?'pausado':'cancelado'):'archivo protegido',mbps:0});if(j.state==='cancelado')await this.remember(j);return false;}j.error=describeError(e,j.state);const delay=retryDelay(e,j.retryCount||0);j.state='error';if(delay!==null){j.retryCount=(j.retryCount||0)+1;j.retryAt=Date.now()+delay;}else delete j.retryAt;await this.save(j);a.transfer.state='error';throw e;}finally{this.active.delete(j.id);}}
 async assertPreserved(){if(this.running)throw Error('Hay cargas activas.');for(const j of this.jobs.filter(j=>!['cancelado','completado'].includes(j.state))){const saved=JSON.parse(await fs.readFile(path.join(this.storage.spool,j.id+'.json'),'utf8'));const stat=await fs.stat(this.file(j));if(saved.id!==j.id||saved.path!==j.path||saved.size!==j.size||!stat.isFile()||stat.size!==j.size||!validParts(saved.parts,j.size))throw Error('Pendiente no preservado');}}
 async recover({automatic=false}={}){if(this.paused||this.resuming)return;const eligible=j=>!this.active.has(j.id)&&!this.runningPromises.has(j.id)&&j.state!=='cancelado'&&!j.cleanupBlocked&&(!j.retryAt||j.retryAt<=Date.now())&&(!automatic||j.state!=='error'||Number.isSafeInteger(j.retryAt));const jobs=this.jobs.filter(eligible).slice(0,Math.max(0,this.maxJobs-this.active.size));await Promise.allSettled(jobs.map(j=>this.run(j)));}
 tick(){if(!this.paused&&!this.resuming)void this.recover({automatic:true}).catch(()=>{});}
 snapshot(){return this.jobs.map(j=>{const a=this.active.get(j.id);return {id:j.id,path:j.path,size:j.size,state:a?.controller.signal.aborted?'cancelando':a?.transfer.state||(j.state==='error'&&j.retryAt?'reintento programado':j.state),retryAt:j.retryAt||0,retryCount:j.retryCount||0,confirmed:j.parts.reduce((s,p)=>s+p.size,0),verified:!!j.verified,cleanupBlocked:!!j.cleanupBlocked,error:j.error||'',diagnostic:j.diagnostic||null,failures:j.failures||[],progress:a?.transfer||null,cancelable:!['cancelado','completado'].includes(j.state)&&!a?.committing&&!a?.controller.signal.aborted};});}
}
module.exports={Queue,fingerprint};
