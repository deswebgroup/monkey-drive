'use strict';
const {history:channelHistory}=require('./mount-sync.cjs');
const {Api}=require('telegram'), bigInt=require('big-integer');
const fs=require('node:fs/promises'),path=require('node:path');
const {createHash}=require('node:crypto');
const {safeName}=require('./catalog.cjs');
const {segmentLimit,nextSize,copyRange}=require('./segmentation.cjs');
const {randomBytes}=require('node:crypto');
const {sendParts,nativeUploadPart,readAt}=require('./adaptive-upload.cjs');
const {profileFor,priority,priorityActivity,verificationWidth,AdaptiveUpload,UploadPacer}=require('./performance.cjs');const {compatibleSync,protectedPaths}=require('./sync-guard.cjs');const {transientCode}=require('./transfer-policy.cjs');const {floodSeconds}=require('./read-cooldown.cjs');
const {ReadPool,orderedRange,BLOCK}=require('./parallel-read.cjs');
const {documentOf,checkedDocument,missingNodes}=require('./document-check.cjs');
const {remoteBlock}=require('./remote-block.cjs');
const {deadline,authoritative}=require('./channel-sync.cjs');
const {SyncInventory}=require('./sync-inventory.cjs');
const {encode,records}=require('./path-journal.cjs');
const {publishOrdered}=require('./journal-writer.cjs');
const {findRecovery,recoveryError,validParts,total}=require('./recovery.cjs');
const {setTimeout:wait}=require('node:timers/promises');
const {segmentRanges,errorCode,segmentError,libraryRange,verifyMultipart}=require('./multipart.cjs');
const {ReadCooldown}=require('./read-cooldown.cjs');
const {RAM_CACHE,width:plexWidth,recoverRead,playbackBlock}=require('./plex-engine.cjs');
const {annotate}=require('./diagnostic-log.cjs');
const {encodeCheckpoint,latestCheckpoint}=require('./checkpoint.cjs');
const {BlockCache}=require('./policy.cjs');
// All units of a client publish through the same ordered sendMessage queue.
const journalGates=new WeakMap();
function journalGate(client){
 if(!journalGates.has(client))journalGates.set(client,new ReadCooldown());
 return journalGates.get(client);
}
class TelegramStorage{
 constructor(client,peer,catalog){this.client=client;this.peer=peer;this.catalog=catalog;this.activeUploads=0;this.uploadPool=new ReadPool(12);this.transfers=new Map();this.transfer=null;this.inventory=null;this.checkpointState={state:'pendiente'};this.downloads=0;this.playbacks=0;this.downBytes=0;this.downSamples=[];this.readPool=new ReadPool(12);this.readCooldown=new ReadCooldown();this.journalCooldown=journalGate(client);this.checkpointRetryAt=0;this.checkpointFailures=0;this.uploadCooldown=new ReadCooldown();this.premium=null;this.plexPriority=true;this.limit=segmentLimit(false);this.blockCache=new BlockCache(RAM_CACHE);this.readRecovery={retries:0,recovered:0};this.documentPending=new Map();this.lastRead=0;this.lastError='';this.syncState={state:'pendiente'};this.documents=new Map();this.operations=[];this.syncInventory=new SyncInventory();this.readOnly=false;this.writeBudget={reserved:0};this.performance=profileFor('balanced');this.uploadControl=new AdaptiveUpload(this.performance);this.uploadPacer=new UploadPacer();this.cacheSize='20';}
 get busy(){return this.activeUploads>0;}
 activity(){return this.sharedActivity?this.sharedActivity():{playbacks:this.playbacks,lastRead:this.lastRead,downloads:this.downloads};}
 qosActivity(){return priorityActivity(this.activity(),this.plexPriority);}
 configurePerformance(id,cacheSize,mbps=1000,plexPriority=this.plexPriority){this.plexPriority=plexPriority===true;this.performance=profileFor(id);this.cacheSize=cacheSize;this.uploadControl.profile=this.performance;this.uploadControl.window=Math.min(this.performance.uploadWorkers,Math.max(1,this.uploadControl.window));this.uploadPacer.configure(mbps);if(this.queue)this.queue.configureStages(this.performance);this.applyUploadLimit();this.uploadPool.pump();}
 uploadBudget(){
  const gate=this.uploadCooldown,control=this.uploadControl,activity=this.qosActivity();
  const turbo=this.performance.id==='turbo';
  const start=gate.accepted<8?1:gate.accepted<32?2:gate.accepted<96?4:12;
  const base=Math.min(start,control.limit(activity,gate),turbo?12:control.sequentialLimit(gate));
  const canProbe=turbo&&base===12&&gate.accepted>=192&&!priority(activity)
   &&gate.uploadLimit(24)===24&&!Number.isFinite(gate.rateLimit())&&gate.until<=Date.now();
  const limit=gate.uploadLimit(canProbe?control.turbo.width:base);
  const reason=gate.until>Date.now()?'telegram':gate.uploadLimit(24)<24||Number.isFinite(gate.rateLimit())&&gate.uploadUntil?'recovery':
   priority(activity)?'plex':start<12?'startup':!turbo?'profile':base<12?'adaptive':canProbe?'turbo':'baseline';
  return {limit,reason,canProbe};
 }
 dispatchLimit(){
  const recovery=this.uploadCooldown.rateLimit();
  return this.uploadBudget().canProbe?Math.min(recovery,this.uploadControl.turbo.pacingMbps()):recovery;
 }
 uploadConcurrency(){return this.uploadBudget().limit;}
 applyUploadLimit(readGate){
  const budget=this.uploadBudget(),pool=this.uploadPool;
  const next=readGate?readGate.concurrency(budget.limit):budget.limit;
  if(pool.lastApplied>next){
   const reason=next<budget.limit?'read_wait':budget.reason==='turbo'?
    this.uploadControl.turbo.reductions.at(-1)?.reason||'turbo':budget.reason;
   const history=pool.limitHistory??=[];
   history.push({at:Date.now(),from:pool.lastApplied,to:next,reason});
   if(history.length>16)history.shift();
  }
  pool.lastApplied=pool.max=next;
 }
 uploadWorkers(){
  // Round up locally. The shared FIFO pool enforces the exact global cap.
  const files=Math.max(1,this.queue?.uploadStage?.active||this.activeUploads);
  return Math.ceil(this.uploadConcurrency()/files);
 }
 uploadDiagnostics(){
  const control=this.uploadControl;
  return {...this.uploadBudget(),profile:this.performance.id,activeBlocks:this.uploadPool.active,
   queuedBlocks:this.uploadPool.waiting.length,activeFiles:this.queue?.uploadStage?.active||this.activeUploads,
   latencyMs:control.samples?Math.round(control.mean):null,targetMbps:this.uploadPacer.mbps,dispatchMbps:Math.min(this.uploadPacer.mbps,this.dispatchLimit()),
   recoveryMbps:Number.isFinite(this.uploadCooldown.rateLimit())?this.uploadCooldown.rateLimit():null,
   limitHistory:this.uploadPool.limitHistory?.slice()||[],...control.turbo.diagnostics()};
 }
 verificationConcurrency(){return Math.max(1,Math.min(verificationWidth(this.performance,this.qosActivity(),this.readCooldown),Math.floor(this.readCooldown.concurrency(12)/Math.max(1,this.queue?.verifyStage?.active||1))));}
 playbackBusy(){
  const a=this.activity();
  return a.playbacks>0 || (this.plexPriority && a.lastRead>0 && Date.now()-a.lastRead<60000);
 }
 playbackDiagnostics(){
  const gate=g=>({until:g.until,events:g.events,source:g.source});
  return {priority:this.plexPriority,active:this.activity().playbacks,read:gate(this.readCooldown),
   journal:gate(this.journalCooldown),upload:gate(this.uploadCooldown),checkpointRetryAt:this.checkpointRetryAt,
   activeBlocks:this.readPool.active,queuedBlocks:this.readPool.waiting.length};
 }
 async sendJournal(messages,checkpoint=false){
  const gate=this.journalCooldown;
  gate.check();
  return publishOrdered(this.client,messages,async message=>{
   // Recheck after queueing. Never send another part during a server wait.
   gate.check();
   if(checkpoint && this.playbackBusy())throw Error('CHECKPOINT_DEFERRED');
   try{return await this.client.sendMessage(this.peer,{message,parseMode:undefined,silent:true});}
   catch(e){
    if(gate.observe(e,'messages.sendMessage')!==null)
     this.diagnostics?.record(e,{stage:'publicar índice',method:'messages.sendMessage',operation:checkpoint?'checkpoint':'journal'});
    throw e;
   }
  },{gap:checkpoint?1200:250});
 }
 async publishPath(record){if(this.readOnly)throw Error('READ_ONLY');await this.sendJournal(encode(record));}
 async recoverParts(job,signal){const messages=[];
  // Wait before advancing the iterator (which may fetch another page).
  const waitForPage=async()=>{
   const transfer=this.queue?.active?.get(job.id)?.transfer;
   await this.readCooldown.wait(signal,until=>{
    if(transfer){transfer.state='esperando Telegram';transfer.waitUntil=until;}
   });
   if(transfer){transfer.state='recuperando';delete transfer.waitUntil;}
  };
  try{
   await waitForPage();
   for await(const msg of this.client.iterMessages(this.peer,{})){
    signal?.throwIfAborted();
    if(msg.message?.startsWith('Monkey Drive'))messages.push(msg);
    if(this.readCooldown.until>this.readCooldown.now())await waitForPage();
   }
  }catch(e){if(e.cooldownGate!==this.readCooldown&&this.readCooldown.observe(e,'recuperación')!==null)this.diagnostics?.record(e,{stage:'recuperación',id:job.id,path:job.path});throw e;}return findRecovery(job,messages);}
 async guardedRead(fn,context={stage:'lectura remota'}){this.readCooldown.check();try{return await fn();}catch(e){if(e.cooldownGate!==this.readCooldown&&this.readCooldown.observe(e,context.method||context.stage)!==null){this.diagnostics?.record(e,context);this.readPool.max=this.readCooldown.concurrency(12);this.applyUploadLimit(this.readCooldown);}throw e;}}
 async *libraryRead(part,start,end,signal){this.readCooldown.check();try{yield* libraryRange({client:this.client,Api,bigInt,document:(p,fresh)=>this.document(p,fresh),part,start,end,signal});}catch(e){if(e.cooldownGate!==this.readCooldown&&this.readCooldown.observe(e)!==null)e.cooldownGate=this.readCooldown;throw e;}}
 async checkVerifiedParts(entry,signal){const ids=[];for(const part of entry.parts){signal?.throwIfAborted();await this.readCooldown.wait(signal);const doc=await this.guardedRead(()=>this.document(part,true));ids.push(doc.id.toString());}signal?.throwIfAborted();return ids;}
 async verifyFile(entry,signal,onProgress=()=>{},events={}){await verifyMultipart(entry,{primary:(part,start,end,s)=>this.read({size:part.size,parts:[part]},start,end,s,{verification:true}),alternate:entry.parts?.length>1?(part,start,end,s)=>this.libraryRead(part,start,end,s):undefined,signal,onProgress,cooldown:this.readCooldown,onWait:events.onWait,onResume:events.onResume});}
 static async create(client){const result=await client.invoke(new Api.channels.CreateChannel({title:'Monkey Drive',about:'Almacenamiento privado de Monkey Drive',broadcast:true}));const channel=result.chats.find(c=>c instanceof Api.Channel);if(!channel)throw Error('No se pudo crear canal');return channel.id.toString();}
 snapshot(){const now=Date.now(),gate=this.uploadCooldown.until>this.readCooldown.until?this.uploadCooldown:this.readCooldown;this.downSamples=this.downSamples.filter(x=>now-x.t<5000);const transfer=this.transfer?{...this.transfer}:null;if(transfer){transfer.mbps=transfer.state==='subiendo'&&now-transfer.updated<5000?(transfer.instantMbps??transfer.mbps):0;}const transfers=[...this.transfers.values()].map(t=>({...t,mbps:t.state==='subiendo'&&now-t.updated<5000?(t.instantMbps??t.mbps):0}));return {transfers,readWaitUntil:gate.until,uploadWaitUntil:this.uploadCooldown.until,uploadWaitSeconds:this.uploadCooldown.requestedSeconds,uploadFloods:this.uploadCooldown.events,inventory:this.inventory,checkpoint:this.checkpointState,cacheBytes:this.blockCache.bytes,cacheHits:this.blockCache.hits,readRecovery:{...this.readRecovery},readLimit:this.readCooldown.concurrency(12),priority:priority(this.qosActivity(),now),plexPriority:this.plexPriority,waitKind:gate.kind,waitSource:gate.source,floodEvents:this.readCooldown.events+this.uploadCooldown.events,playbacks:this.playbacks,verificationReaders:this.downloads-this.playbacks,lastError:this.lastError,premium:this.premium,segmentLimit:this.limit,transfer,downloadMbps:this.downSamples.reduce((a,x)=>a+x.n,0)*8/5000000,verificationMbps:this.downSamples.filter(x=>x.verification).reduce((a,x)=>a+x.n,0)*8/5000000,playbackMbps:this.downSamples.filter(x=>!x.verification&&!x.preview).reduce((a,x)=>a+x.n,0)*8/5000000,uploadWorkers:this.uploadConcurrency(),uploadWorkersActive:this.uploadPool.active,uploadTargetMbps:this.uploadPacer.mbps,verifyWidth:this.verificationConcurrency(),downloads:this.downloads,readWorkers:this.readPool.active,readWaiting:this.readPool.waiting.length,sync:this.syncState,operations:this.operations.slice(-12)};}
 async compactIndex(nodes,messages){if(this.readOnly)return;
 const retryAt=Math.max(this.checkpointRetryAt,this.journalCooldown.until);
 if(Date.now()<retryAt || this.playbackBusy()){
  this.checkpointState={state:'diferida',retryAt};return;
 }
 const previous=latestCheckpoint(messages),cutoff=messages.reduce((max,m)=>Math.max(max,m.id||0),0);const count=records(messages.filter(m=>m.id>(previous?.cutoff||0))).length;
 if(count<100||this.queue.jobs.some(j=>!['cancelado','completado'].includes(j.state))||this.busy||this.queue.running)return;
 try{this.checkpointState={state:'creando'};const value={cutoff,nodes};const parts=encodeCheckpoint(value);const ids=await this.sendJournal(parts,true);
 const remote=[];for(let i=0;i<ids.length;i+=100)remote.push(...await this.client.getMessages(this.peer,{ids:ids.slice(i,i+100)}));const verified=latestCheckpoint(remote);if(!verified||verified.cutoff!==cutoff||JSON.stringify(verified.nodes)!==JSON.stringify(nodes))throw Error('Checkpoint no verificado');
 const backup=path.join(path.dirname(this.tree.file),'checkpoint-backup.json'),tmp=backup+'.'+randomBytes(8).toString('hex');try{const f=await fs.open(tmp,'wx');try{await f.writeFile(JSON.stringify(value));await f.sync();}finally{await f.close();}await fs.rename(tmp,backup);}finally{await fs.rm(tmp,{force:true});}this.checkpointFailures=0;this.checkpointRetryAt=0;this.checkpointState={state:'verificado',at:Date.now(),records:count};
 }catch(e){
  if(e.message==='CHECKPOINT_DEFERRED'){this.checkpointState={state:'diferida'};return;}
  // An incomplete checkpoint is never accepted. Leave the last verified one intact.
  const delay=Math.min(6*3600000,1800000*2**Math.min(4,this.checkpointFailures++));
  this.checkpointRetryAt=Math.max(Date.now()+delay,this.journalCooldown.until);
  if(e.cooldownGate!==this.journalCooldown)this.diagnostics?.record(e,{stage:'checkpoint'});
  this.checkpointState={state:'error',retryAt:this.checkpointRetryAt};
 } // Alpha: never delete original journal automatically before cross-device validation.
 }
 async syncChannel({incremental=false,mounting=false,manual=false,onWait,sleep}={}){
 if(this.syncState.state==='sincronizando'||this.importing)return false;
 if(incremental&&!manual&&!mounting&&this.playbackBusy()){
  this.syncState={state:'diferida',reason:'playback',at:this.syncState.at};return false;
 }
 if(this.queue.committing||!incremental&&(this.busy||this.queue.running)){this.syncState={state:'diferida',reason:'writing',at:this.syncState.at};return false;}
 this.syncState={state:'sincronizando',background:incremental&&!manual&&!mounting,at:this.syncState.at,scanned:0,waitSeconds:0};
 try{
 const before=this.tree.nodes;
 // Incremental history cannot detect an older message deleted outside Monkey Drive.
 const playing=!!this.activity().playbacks;
 const reconcile=manual&&!playing&&!this.busy&&!this.queue.running&&!this.writePaths?.size;
 const plan=this.syncInventory.plan(incremental&&!reconcile,{deferFull:playing}),rows=[];
 this.syncState.mode=plan.full?'completa':'incremental';
 for await(const msg of channelHistory(this,plan,{retry:mounting||manual,onWait,sleep})){
 if(this.syncState.background&&this.tree.nodes!==before)throw Error('SYNC_CONCURRENT');
 if((this.syncState.background&&this.playbackBusy())||(incremental&&plan.full&&this.activity().playbacks>0)){this.syncState={...this.syncState,state:'diferida',reason:'playback'};return false;}rows.push(msg);this.syncState.scanned=rows.length;}
 const next=this.syncInventory.prepare(plan,rows),messages=[...next.map.values()];
 let result;await this.tree.change(async nodes=>{if(nodes!==before||this.queue.committing||this.importing)throw Error('SYNC_CONCURRENT');result=authoritative(nodes,messages,this.queue.jobs);if(!compatibleSync(nodes,result.nodes,protectedPaths(this)))throw Error('SYNC_CONCURRENT');if(plan.full&&!this.busy&&!this.queue.running&&!this.writePaths?.size&&!this.activity().playbacks)await this.compactIndex(result.nodes,messages);return result.nodes;});this.syncInventory.commit(next);
 // Keep only document IDs for same-channel identity checks, never access hashes.
 if(plan.full||!this.channelDocIds)this.channelDocIds=new Map();
 for(const row of rows){
  const doc=documentOf(row);
  if(doc?.id)this.channelDocIds.set(row.id,String(doc.id));
  else this.channelDocIds.delete(row.id);
 }
 this.inventory={documents:messages.filter(m=>documentOf(m)).length,bytes:messages.reduce((sum,m)=>sum+(Number(documentOf(m)?.size)||0),0),at:Date.now()};if(plan.full)this.documents.clear();this.syncState={state:'completado',files:result.nodes.filter(n=>!n.dir).length,added:result.added,removed:result.removed,scanned:rows.length,mode:plan.full?'completa':'incremental',skipped:result.skipped,at:Date.now()};return true;
 }catch(e){if(e.message==='SYNC_CONCURRENT'||floodSeconds(e)!==null){if(e.cooldownGate!==this.readCooldown&&this.readCooldown.observe(e,'sincronización')!==null)this.diagnostics?.record(e,{stage:'sincronización'});this.syncState={...this.syncState,state:'diferida',reason:e.message==='SYNC_CONCURRENT'?'writing':'telegram',waitSeconds:0,retryAt:this.readCooldown.until};return false;}this.diagnostics?.record(e,{stage:'sincronización'});this.syncState={...this.syncState,state:'error',waitSeconds:0};this.lastError='No se pudo sincronizar el canal; índice local conservado.';return false;}
 }
 async document(p,fresh=false){const cached=this.documents.get(p.id);if(!fresh&&cached&&cached.size===p.size&&Date.now()-cached.t<60000)return cached.doc;const key=p.id+':'+p.size;if(this.documentPending.has(key))return this.documentPending.get(key);
 const pending=(async()=>{const [msg]=await deadline(this.client.getMessages(this.peer,{ids:[p.id]}));if(msg?.id!==p.id)throw Error('MESSAGE_MISSING');const doc=checkedDocument(msg,p);this.documents.set(p.id,{t:Date.now(),doc,size:p.size});if(this.documents.size>128)this.documents.delete(this.documents.keys().next().value);return doc;})();this.documentPending.set(key,pending);try{return await pending;}finally{this.documentPending.delete(key);}}
 async detectLimit(){if(this.limitUntil>Date.now())return this.limit;if(this.limitTask)return this.limitTask;this.limitTask=this.refreshLimit().finally(()=>{this.limitTask=null;});return this.limitTask;}
 async refreshLimit(){try{const me=await this.client.getMe();if(!me)throw Error("Cuenta no disponible");this.premium=me.premium===true;let config={};try{const r=await this.client.invoke(new Api.help.GetAppConfig({hash:0}));for(const x of r?.config?.value||[]){if(x.value instanceof Api.JsonNumber)config[x.key]=x.value.value;}}catch{}this.limit=segmentLimit(this.premium,config);}catch{}this.limitUntil=Date.now()+5*60*1000;return this.limit;}
 async uploadFile(filename,group,virtualName,checkpoint={}){
 const name=virtualName||path.basename(filename);if(!safeName(name))throw Error('Nombre inválido');if(this.activeUploads>=this.performance.uploads)throw Error('Límite de cargas activas');
 this.activeUploads++;this.sessionMeter?.start();const signal=checkpoint.signal;const transfer=checkpoint.transfer||{};this.transfer=transfer;this.transfers.set(checkpoint.id||filename,transfer);let source,phase='preparación local',segment=1;try{signal?.throwIfAborted();
 await this.readCooldown.wait(signal,until=>{transfer.waitUntil=until;transfer.waitSource=this.readCooldown.source;transfer.state='esperando Telegram';});await this.detectLimit();signal?.throwIfAborted();source=await fs.open(filename,'r');const stat=await source.stat();if(!stat.isFile()||!Number.isSafeInteger(stat.size))throw Error('Archivo inválido');
 const parts=Array.isArray(checkpoint.parts)?checkpoint.parts.slice():[];let confirmed=parts.reduce((a,p)=>a+p.size,0);
 if(parts.some(p=>!Number.isSafeInteger(p.size)||p.size<=0||!Number.isSafeInteger(p.id)||p.id<=0)||confirmed>stat.size)throw Error('Checkpoint inválido');
 Object.assign(transfer,{name,path:group?group+'/'+name:name,state:'subiendo',size:stat.size,bytes:confirmed,confirmed,segments:parts.length,mbps:0,updated:Date.now()});
 const started=Date.now();const initial=confirmed;const samples=[{t:started,b:confirmed}];
 const update=(bytes)=>{const now=Date.now();transfer.bytes=bytes;transfer.mbps=Math.max(0,(bytes-initial)*8/Math.max(1000,now-started)/1000);transfer.averageMbps=transfer.mbps;const cutoff=now-5000; samples.push({t:now,b:bytes});while(samples.length>1&&samples[1].t<cutoff)samples.shift();const first=samples[0];transfer.instantMbps=(bytes-first.b)*8/Math.max(1000,now-first.t)/1000;transfer.etaSeconds=transfer.mbps>0?Math.ceil((stat.size-bytes)*8/(transfer.mbps*1e6)):null;transfer.updated=now;};
 const hash=createHash('sha256');let savedIndex=0;
 for(let offset=0;offset<stat.size;){phase='preparación local';segment=parts.length+1;signal?.throwIfAborted();
 const existing=offset<confirmed?parts[savedIndex++]:null;
 const size=existing?existing.size:nextSize(stat.size-offset,this.limit);
 if(offset+size>stat.size)throw Error('Checkpoint inválido');
 if(existing){await copyRange(source,null,offset,size,hash,signal);}
 else{const whole=offset===0&&size===stat.size;
 phase='subida de bloques';transfer.state='subiendo';
 const remoteName=whole?name:'segment-'+parts.length+'.bin';
 const fileId=bigInt(randomBytes(8).readBigInt64LE().toString()),large=size>10*1024*1024;
 const md5=large?null:createHash('md5');
 // Read from the durable spool in file order. Network sends still overlap.
 // A retry reuses the same buffer and never feeds the digest twice.
 let tail=Promise.resolve();
 const read=(at,n)=>{
  const task=tail.then(async()=>{
   signal?.throwIfAborted();
   const data=await readAt(source,offset+at,n);
   hash.update(data);md5?.update(data);
   return data;
  });
  tail=task.then(()=>undefined,()=>undefined);
  return task;
 };
 const method=large?'upload.saveBigFilePart':'upload.saveFilePart';
 const waiting=until=>{transfer.waitUntil=until;transfer.waitSource=this.uploadCooldown.source;transfer.state='esperando Telegram';transfer.mbps=0;transfer.instantMbps=0;transfer.etaSeconds=null;};
 let measured=0;
 const options={size,signal,cooldown:this.uploadCooldown,read,workers:()=>{const n=this.uploadWorkers();transfer.workers=n;return n;},send:(index,total,bytes)=>{this.applyUploadLimit();return this.uploadPool.run(async()=>{this.uploadCooldown.check();await this.uploadPacer.wait(bytes.length,signal,this.dispatchLimit());this.uploadCooldown.check();const request=large?new Api.upload.SaveBigFilePart({fileId,filePart:index,fileTotalParts:total,bytes}):new Api.upload.SaveFilePart({fileId,filePart:index,bytes});let started;const requesting=Date.now();
 try{const ok=await nativeUploadPart(this.client,request,{signal,beforeSend:()=>{this.uploadCooldown.check();transfer.state='subiendo';delete transfer.waitUntil;delete transfer.waitSource;started=Date.now();}});if(ok===true){this.uploadCooldown.uploadAccepted();const ms=Date.now()-started;
 this.uploadControl.turbo.timing(started-requesting,ms);
 this.uploadControl.success(ms);
 const probe=this.uploadControl.turbo;
 const budget=this.uploadBudget();
 if(budget.canProbe)probe.observe(bytes.length,ms);
 else if(budget.reason==='plex')probe.interrupt('plex');
 else if(probe.width>12||probe.sample)probe.reset(probe.retryAt,budget.reason);}return ok;}catch(e){if(transientCode(e)&&!e.localCooldown)this.uploadControl.failure();if(floodSeconds(e)!==null&&e.cooldownGate!==this.uploadCooldown){this.uploadControl.turbo.reset(0,'telegram');this.uploadCooldown.observeUpload(e,method);}throw e;}finally{this.applyUploadLimit();}},signal);},onProgress:bytes=>{this.sessionMeter?.acknowledge(bytes-measured);measured=bytes;if(!signal?.aborted){update(confirmed+bytes);if(this.uploadCooldown.until>Date.now())waiting(this.uploadCooldown.until);else{transfer.state='subiendo';delete transfer.waitUntil;delete transfer.waitSource;}}},onWait:waiting,onFlood:(e,context)=>this.diagnostics?.record(e,{...context,id:checkpoint.id,path:transfer.path,total:stat.size,bytes:transfer.bytes,confirmed})};

 const count=await sendParts(options);
 const uploaded=large?new Api.InputFileBig({id:fileId,parts:count,name:remoteName}):new Api.InputFile({id:fileId,parts:count,name:remoteName,md5Checksum:md5.digest('hex')});
 const repaired=new Set();
 let confirmationWaits=0;
 let msg;
 for(;;){
  phase='confirmación documento';
  await this.readCooldown.wait(signal,until=>{waiting(until);transfer.waitSource=this.readCooldown.source;});
  signal?.throwIfAborted();
  transfer.state='confirmando documento';delete transfer.waitUntil;delete transfer.waitSource;
  const current=await source.stat();
  if(current.size!==stat.size||current.mtimeMs!==stat.mtimeMs)throw Error('Archivo cambió');
  try{
   msg=await this.guardedRead(async()=>{
    if(checkpoint.beforeCommit)await checkpoint.beforeCommit();
    if(signal?.aborted||this.readCooldown.until>this.readCooldown.now()){
     await checkpoint.rejected?.();
     signal?.throwIfAborted();
     this.readCooldown.check();
    }
    return this.client.sendFile(this.peer,{file:uploaded,attributes:[new Api.DocumentAttributeFilename({fileName:remoteName})],forceDocument:true,parseMode:undefined,silent:true,caption:'Monkey Drive pending / '+group+' / '+name+' / '+parts.length});
   },{stage:'confirmación documento',method:'messages.sendMedia'});
   break;
  }catch(e){
   // Only an explicit MTProto rejection proves the document was not created.
   // Ambiguous transport failures must go through normal channel recovery.
   if(e.localCooldown)continue;
   if(e.code===420&&floodSeconds(e)!==null){
    await checkpoint.rejected?.();
    if(++confirmationWaits>=5)throw e;
    continue;
   }
   const match=/^FILE_PART_(\d+)_MISSING$/.exec(e?.errorMessage||'');
   if(!match||e.code!==400)throw e;
   await checkpoint.rejected?.();
   const index=Number(match[1]);
   if(!Number.isSafeInteger(index)||index>=count||repaired.has(index)||repaired.size>=8)throw e;
   repaired.add(index);
   phase='subida de bloques';
   await sendParts({...options,onlyPart:index,read:(at,n)=>readAt(source,offset+at,n),onProgress:()=>{}});
  }
 }
 if(!msg.id||Number(documentOf(msg)?.size)!==size)throw Error('Subida no confirmada');
 const part={id:msg.id,size};parts.push(part);confirmed+=size;transfer.confirmed=confirmed;transfer.segments=parts.length;update(confirmed);phase='guardar referencias';if(checkpoint.save)await checkpoint.save(parts);signal?.throwIfAborted();}
 offset+=size;
 }
 const after=await source.stat();if(after.size!==stat.size||after.mtimeMs!==stat.mtimeMs)throw Error('Archivo cambió');
 transfer.state='confirmando';return {size:stat.size,sha256:hash.digest('hex'),parts};
 }catch(e){if(transfer)transfer.state=signal?.aborted?'cancelado':'error';this.lastError='Transferencia no completada; consultar diagnóstico.';if(e&&typeof e==='object')e.diagnostic={stage:phase,segment,...(phase==='confirmación documento'?{method:'messages.sendMedia'}:{}),...e.diagnostic};throw e;}finally{try{if(source)await source.close();}finally{this.sessionMeter?.stop();this.activeUploads--;this.transfers.delete(checkpoint.id||filename);}}
 }
 async *read(entry,start,end,signal,{verification=false,preview=false,report=true}={}){
 const reader=new AbortController();
 signal=signal?AbortSignal.any([signal,reader.signal]):reader.signal;
 this.downloads++;if(!verification&&!preview){this.playbacks++;this.lastRead=Date.now();}try{for(const {part:p,index,lo,hi} of segmentRanges(entry.parts,start,end)){
 yield* orderedRange({lo,hi,size:p.size,signal,continuous:verification||!preview,drain:verification,width:preview?1:verification?()=>this.verificationConcurrency():()=>plexWidth(this.activity().downloads||this.downloads,this.readCooldown.concurrency(12)),load:async pos=>{
 if(!verification&&!preview)this.lastRead=Date.now();signal?.throwIfAborted();
 const fetchBlock=readSignal=>{this.readPool.max=this.readCooldown.concurrency(12);this.readPool.backgroundLimit=this.plexPriority?(priority(this.qosActivity())?Math.min(2,this.performance.backgroundReads):this.performance.backgroundReads):12;return this.readPool.run(async()=>{readSignal?.throwIfAborted();
 let b;try{b=await this.guardedRead(()=>remoteBlock({client:this.client,Api,bigInt,document:fresh=>this.document(p,fresh),offset:pos,size:p.size,block:BLOCK}),{stage:verification?'verificación remota':'lectura remota',method:'upload.getFile'});}catch(e){if(entry.parts.length===1||floodSeconds(e)!==null)throw e;const chunks=[];try{for await(const chunk of this.libraryRead(p,pos,Math.min(p.size-1,pos+BLOCK-1),readSignal))chunks.push(chunk);b=Buffer.concat(chunks);}catch(cause){throw segmentError(cause,index,pos,'GramJS');}}this.downSamples.push({t:Date.now(),n:b.length,verification,preview});return b;
 },readSignal,{background:this.plexPriority&&(verification||preview),prefetch:this.plexPriority&&!verification&&!preview&&pos>lo});};if(verification||preview)return fetchBlock(signal);return playbackBlock(this.blockCache,p.id+':'+p.size+':'+pos,async readSignal=>{let retried=false;const b=await recoverRead(()=>fetchBlock(readSignal),this.readCooldown,readSignal,{onRetry:()=>{retried=true;this.readRecovery.retries++;}});if(retried)this.readRecovery.recovered++;return b;},signal);}});

 }}catch(e){if(report&&!verification&&!signal?.aborted)this.diagnostics?.record(e,{stage:'lectura remota',total:entry.size});this.lastError=floodSeconds(e)!==null?'Telegram solicita una pausa temporal.':'Lectura remota fallida: '+(e.message==='Tiempo de espera remoto agotado'?'tiempo agotado':/cast/i.test(e.message||'')?'referencia MTProto inválida':/FILE_REFERENCE/i.test(e.errorMessage||e.message||'')?'referencia vencida':/Bloque incompleto/.test(e.message||'')?'bloque incompleto':'documento o bloque no disponible')+' ['+String(e.errorMessage||(/^(MESSAGE_MISSING|DOCUMENT_MISSING|DOCUMENT_SIZE_MISMATCH|DOCUMENT_LOCATION_MISSING|Bloque incompleto)$/.test(e.message)?e.message:e.name)||'Error').replace(/[^A-Za-z0-9_ -]/g,'').slice(0,80)+']';throw e;}finally{reader.abort();this.downloads--;if(!verification&&!preview){this.playbacks--;this.lastRead=Date.now();}}
 }
}
module.exports={TelegramStorage};
