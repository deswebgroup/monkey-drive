'use strict';
const {thumbnailKey}=require('./thumbnail.cjs');
const {matches:verifiedReceipt}=require('../storage/verified-receipt.cjs');
const fs=require('node:fs/promises'),path=require('node:path'),{randomUUID}=require('node:crypto');
const {channelProfile}=require('../storage/library-tools.cjs');
const {merge}=require('../mount/queue-view.cjs');
const {VfsRecovery}=require('../mount/vfs-recovery.cjs');
const {diskSpace}=require('../storage/policy.cjs');
const MAX_EXTRA=4;
function validTitle(s){return typeof s==='string'&&s.trim()===s&&s.length>0&&s.length<=80&&!/[\x00-\x1f]/.test(s);}
function validateUnits(units,primaryChannel,primaryDrive){
 if(!Array.isArray(units)||units.length>MAX_EXTRA)throw Error('MULTI_CONFIG');
 const channels=new Set([String(primaryChannel)]),letters=new Set([primaryDrive]);
 return units.map(u=>{if(typeof u.id!=='string'||!/^\d+$/.test(u.id)||!validTitle(u.name)||typeof u.drive!=='string'||!/^[D-Z]$/.test(u.drive)||channels.has(u.id)||letters.has(u.drive))throw Error('MULTI_CONFIG');channels.add(u.id);letters.add(u.drive);if(u.readOnly!==undefined&&typeof u.readOnly!=='boolean')throw Error('MULTI_CONFIG');return {id:u.id,name:u.name,drive:u.drive,...(u.readOnly===undefined?{}:{readOnly:u.readOnly})};});
}
function privateChannel(entity){return entity?.className==='Channel'&&entity.broadcast===true&&!entity.username&&!entity.usernames?.some(u=>u.active);}
class MultiDrive{
 constructor({root,account,primary,primaryDrive,client,diagnostics,notify,mount,startDav,makeStorage}){
  this.root=root;this.account=account;this.primary=primary;this.primaryDrive=primaryDrive;this.client=client;this.diagnostics=diagnostics;this.notify=notify;this.mount=mount;this.startDav=startDav;this.makeStorage=makeStorage;
  this.file=path.join(root,'account-'+account,'units-v1.json');this.units=[];this.live=new Map();this.busy=false;
 }
 async load(){try{this.units=validateUnits(JSON.parse(await fs.readFile(this.file,'utf8')),this.primary.channelId,this.primaryDrive());}catch(e){if(e.code!=='ENOENT')throw e;}return this;}
 async persist(next){next=validateUnits(next,this.primary.channelId,this.primaryDrive());await fs.mkdir(path.dirname(this.file),{recursive:true});const tmp=this.file+'.'+randomUUID()+'.tmp';try{const fd=await fs.open(tmp,'wx');try{await fd.writeFile(JSON.stringify(next));await fd.sync();}finally{await fd.close();}await fs.rename(tmp,this.file);this.units=next;}finally{await fs.rm(tmp,{force:true});}}
 hasLetter(d){return this.units.some(u=>u.drive===d);}
 activity(){const sources=[this.primary,...[...this.live.values()].map(x=>x.storage)];return {playbacks:sources.reduce((n,s)=>n+(s.playbacks||0),0),downloads:sources.reduce((n,s)=>n+(s.downloads||0),0),lastRead:Math.max(0,...sources.map(s=>s.lastRead||0))};}
 get mounted(){return this.live.size>0;}
 get downloads(){return [...this.live.values()].some(c=>c.storage.downloads>0);}
 get activeWrites(){return [...this.live.values()].some(c=>c.storage.importing||c.storage.busy||c.storage.queue?.running||c.dav?.writing);}
 get syncing(){return [...this.live.values()].some(c=>c.storage.syncState?.state==='sincronizando');}
 snapshot(){return this.units.map(u=>{const x=this.live.get(u.id),s=x?.storage,ready=!!x?.child,nodes=ready?s.tree.nodes.map(n=>({path:n.path,dir:n.dir,size:n.size||0,thumbnail:thumbnailKey(n),integrity:n.dir?'':verifiedReceipt(n,n)?'verified':n.source==='telegram-direct'?'direct':'unverified'})):null,files=nodes?.filter(n=>!n.dir)||[],m=ready?s.snapshot():null;return {...u,mounted:ready,files:ready?files.length:null,bytes:ready?files.reduce((sum,n)=>sum+n.size,0):null,readOnly:u.readOnly!==false,sync:s?.syncState.state||'desmontada',nodes,manualHold:!!s?.queue?.manualHold,heldCount:s?.queue?.heldCount||0,queuePaused:s?.queue?.paused??true,jobs:ready&&s.queue?merge(s.queue.snapshot(),s.queue.viewVfs(x.rcloneJobs||[]),{nodes:s.tree.nodes,writes:x.dav?.writeResults||new Map(),fresh:x.rcloneQueueState==='disponible'}):[],history:s?.queue?.history||[],queueState:x?.rcloneQueueState||'desmontada',importState:s?.importState||null,metrics:m?{inventory:m.inventory,checkpoint:m.checkpoint,sync:m.sync,premium:m.premium,segmentLimit:m.segmentLimit,downloadMbps:m.downloadMbps,verificationMbps:m.verificationMbps,transfers:m.transfers,downloads:m.downloads}:null};});}
 entryPath(id,p=''){const u=this.units.find(u=>u.id===id),x=this.live.get(id);if(!u||!x?.child||typeof p!=='string'||(p&&(!require('../storage/tree.cjs').valid(p)||!x.storage.tree.get(p))))throw Error('Ruta no disponible');return u.drive+':\\'+p.split('/').join('\\');}
 async candidates(){this.primary.readCooldown.check();const rows=await this.primary.guardedRead(()=>this.client.getDialogs({limit:undefined}));return rows.filter(d=>privateChannel(d.entity)&&d.entity.id.toString()!==this.primary.channelId&&!this.units.some(u=>u.id===d.entity.id.toString())).map(d=>({id:d.entity.id.toString(),name:String(d.entity.title||'Canal privado').slice(0,80)}));}
 async add(id,drive,readOnly=false){if(typeof readOnly!=='boolean')throw Error('MULTI_CONFIG');if(this.units.length>=MAX_EXTRA||this.hasLetter(drive)||drive===this.primaryDrive()||!/^[D-Z]$/.test(drive)||typeof id!=='string'||!/^\d+$/.test(id))throw Error('MULTI_CONFIG');
  const found=(await this.candidates()).find(x=>x.id===id);if(!found)throw Error('MULTI_CHANNEL');
  await this.persist([...this.units,{id,name:found.name,drive,readOnly}]);
 }
 async setMode(id,readOnly){if(typeof readOnly!=='boolean'||this.live.has(id)||!this.units.some(u=>u.id===id))throw Error('MULTI_CONFIG');await this.persist(this.units.map(u=>u.id===id?{...u,readOnly}:u));}
 async remove(id){if(this.live.has(id))throw Error('MULTI_MOUNTED');if(!this.units.some(u=>u.id===id))throw Error('MULTI_CHANNEL');const pending=path.join(channelProfile(this.root,this.account,id),'pending');const names=await fs.readdir(pending).catch(e=>{if(e.code==='ENOENT')return [];throw e;});if(names.some(n=>/^[0-9a-f-]{36}\.(?:json|pending)$/.test(n)))throw Error('MULTI_PENDING');await this.persist(this.units.filter(u=>u.id!==id));}
 async start(id,rclone){
  if(this.busy||this.live.has(id))throw Error('MULTI_MOUNTED');const unit=this.units.find(u=>u.id===id);if(!unit||unit.drive===this.primaryDrive())throw Error('MULTI_CHANNEL');
  this.busy=true;let context;
  try{
   this.primary.readCooldown.check();
   const dialogs=await this.primary.guardedRead(()=>this.client.getDialogs({limit:undefined}));
   const d=dialogs.find(d=>privateChannel(d.entity)&&d.entity.id.toString()===id);if(!d?.inputEntity)throw Error('MULTI_CHANNEL');
   const folder=channelProfile(this.root,this.account,id);await fs.mkdir(folder,{recursive:true});
   const s=await this.makeStorage(d.inputEntity,folder,id);
   s.readOnly=unit.readOnly!==false;s.queue.paused=true;if(this.primary.performance){s.performance=this.primary.performance;s.plexPriority=this.primary.plexPriority;s.premium=this.primary.premium;s.limit=this.primary.limit;s.limitUntil=this.primary.limitUntil;s.uploadControl=this.primary.uploadControl;s.uploadPacer=this.primary.uploadPacer;s.cacheSize=this.primary.cacheSize;}s.queue.remoteStage=this.primary.queue.remoteStage;s.queue.uploadStage=this.primary.queue.uploadStage;s.queue.verifyStage=this.primary.queue.verifyStage;s.writeBudget=this.primary.writeBudget;s.readPool=this.primary.readPool;s.uploadPool=this.primary.uploadPool;s.readCooldown=this.primary.readCooldown;s.uploadCooldown=this.primary.uploadCooldown;s.sharedActivity=()=>this.activity();
   context={storage:s,dav:null,child:null,rcloneJobs:[],rcloneQueueState:'consultando',polling:false,recovery:new VfsRecovery(),timer:null};this.live.set(id,context);
   if(!await s.syncChannel({mounting:true}))throw Error('MULTI_SYNC');
   context.dav=await this.startDav(s);
   context.child=await this.mount({drive:unit.drive,rclone,dav:context.dav,cache:path.join(folder,s.readOnly?'vfs-readonly':'vfs-readwrite'),diagnostics:this.diagnostics,readOnly:s.readOnly,volumeName:'Monkey Drive '+unit.drive,performance:s.performance,cacheSize:s.cacheSize});
   s.queue.paused=s.readOnly;context.timer=setInterval(()=>{void this.poll(context);if(!this.busy&&!s.importing)s.queue.tick();},1000);context.timer.unref?.();void this.poll(context);
   context.child.once('exit',()=>{clearInterval(context.timer);s.queue.pause();context.dav?.stop();if(this.live.get(id)===context)this.live.delete(id);this.notify();});
   this.notify();
  }catch(e){clearInterval(context?.timer);context?.storage.queue.pause();context?.dav?.stop();context?.child?.kill();this.live.delete(id);throw e;}finally{this.busy=false;}
 }
 async poll(c){if(c.polling||!c.child||c.storage.readOnly)return;c.polling=true;try{const items=await c.child.queue();c.rcloneJobs=items;c.rcloneQueueState='disponible';const s=c.storage;if(!this.busy&&!s.importing){const free=(await diskSpace(s.spool)).free;const selected=c.recovery.select(items,{jobs:s.queue.jobs,writes:c.dav.writeResults,writing:c.dav.writing,maxWrites:s.performance?.writes,paused:s.queue.paused||s.queue.manualHold,heldPaths:s.queue.heldPaths,syncing:s.syncState?.state==='sincronizando',waitUntil:s.readCooldown.until,free,parentExists:p=>!!s.tree.parent(p)?.dir});for(const item of selected){if(this.busy||s.queue.paused||s.queue.manualHold||s.readCooldown.until>Date.now())break;await c.child.retryVfs(item.vfsId);}}}catch(e){c.rcloneQueueState='no disponible';this.diagnostics?.record(e,{stage:'Rclone',operation:'extraQueue'});}finally{c.polling=false;}}
 async sync(id){const c=this.live.get(id);if(!c||c.storage.importing||!await c.storage.syncChannel({incremental:true}))throw Error('MULTI_SYNC');}
 async assertSafe(c){if(c.storage.syncState?.state==='sincronizando'||c.storage.downloads||c.storage.importing||c.storage.busy||c.storage.queue.running||c.dav?.writing)throw Error('MULTI_ACTIVE');if(!c.storage.readOnly){const pending=await c.child.queue();if(pending.length)throw Error('MULTI_PENDING');await c.storage.queue.assertPreserved();if(c.storage.syncState?.state==='sincronizando'||c.storage.downloads||c.storage.importing||c.storage.busy||c.storage.queue.running||c.dav?.writing)throw Error('MULTI_ACTIVE');}}
 async assertSafeToStopAll(){for(const c of this.live.values())await this.assertSafe(c);}
 async stop(id){const c=this.live.get(id);if(!c)return;await this.assertSafe(c);clearInterval(c.timer);c.storage.queue.pause();c.dav?.stop();const child=c.child;if(child&&child.exitCode===null){const ended=new Promise(r=>child.once('exit',r));child.kill();let timer;try{await Promise.race([ended,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('MULTI_STOP')),8000);})]);}finally{clearTimeout(timer);}}
  this.live.delete(id);this.notify();
 }
 async stopAll(){await this.assertSafeToStopAll();for(const id of [...this.live.keys()])await this.stop(id);}
 forceStop(){for(const c of this.live.values()){clearInterval(c.timer);c.storage.queue.pause();c.dav?.stop();c.child?.kill();}this.live.clear();}
}
module.exports={MultiDrive,validateUnits,privateChannel,MAX_EXTRA,validTitle};
