'use strict';
const {Api}=require('telegram'), bigInt=require('big-integer');
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {createHash}=require('node:crypto');
const {safeName}=require('./catalog.cjs');
const {segmentLimit,nextSize,copyRange}=require('./segmentation.cjs');
const {randomBytes}=require('node:crypto');
const {sendParts,readAt,concurrency}=require('./adaptive-upload.cjs');
const {ReadPool,orderedRange,BLOCK}=require('./parallel-read.cjs');
const {documentOf,checkedDocument,missingNodes}=require('./document-check.cjs');
const {remoteBlock}=require('./remote-block.cjs');
const {deadline,authoritative}=require('./channel-sync.cjs');
const {BlockCache,diskSpace,canStage}=require('./policy.cjs');
class TelegramStorage{
 constructor(client,peer,catalog){this.client=client;this.peer=peer;this.catalog=catalog;this.busy=false;this.transfer=null;this.downloads=0;this.downBytes=0;this.downSamples=[];this.readPool=new ReadPool(12);this.premium=false;this.limit=segmentLimit(false);this.blockCache=new BlockCache();this.lastRead=0;this.lastError='';this.syncState={state:'pendiente'};this.documents=new Map();this.operations=[];}
 static async create(client){const result=await client.invoke(new Api.channels.CreateChannel({title:'Monkey Drive',about:'Almacenamiento privado de Monkey Drive',broadcast:true}));const channel=result.chats.find(c=>c instanceof Api.Channel);if(!channel)throw Error('No se pudo crear canal');return channel.id.toString();}
 snapshot(){const now=Date.now();this.downSamples=this.downSamples.filter(x=>now-x.t<5000);const transfer=this.transfer?{...this.transfer}:null;if(transfer){transfer.mbps=transfer.state==='subiendo'&&now-transfer.updated<5000?(transfer.instantMbps??transfer.mbps):0;}return {cacheBytes:this.blockCache.bytes,cacheHits:this.blockCache.hits,priority:this.downloads>0||now-this.lastRead<15000,lastError:this.lastError,premium:this.premium,segmentLimit:this.limit,transfer,downloadMbps:this.downSamples.reduce((a,x)=>a+x.n,0)*8/5000000,downloads:this.downloads,readWorkers:this.readPool.active,readWaiting:this.readPool.waiting.length,sync:this.syncState,operations:this.operations.slice(-12)};}
 async syncChannel(){
 if(this.syncState.state==='sincronizando'||this.busy||this.queue.running)return false;
 this.syncState={...this.syncState,state:'sincronizando'};
 try{
 const before=this.tree.nodes;const messages=[];
 for await(const msg of this.client.iterMessages(this.peer,{})){messages.push(msg);}
 if(this.busy||this.queue.running)throw Error('SYNC_BUSY');
 let result;await this.tree.change(nodes=>{if(nodes!==before||this.busy||this.queue.running)throw Error('SYNC_CONCURRENT');result=authoritative(nodes,messages,this.queue.jobs);return result.nodes;});
 this.documents.clear();this.syncState={state:'completado',added:result.added,removed:result.removed,scanned:messages.length,skipped:result.skipped,at:Date.now()};return true;
 }catch{this.syncState={...this.syncState,state:'error'};this.lastError='No se pudo sincronizar el canal; índice local conservado.';return false;}
 }
 async document(p,fresh=false){const cached=this.documents.get(p.id);if(!fresh&&cached&&Date.now()-cached.t<60000)return cached.doc;const [msg]=await deadline(this.client.getMessages(this.peer,{ids:[p.id]}));const doc=checkedDocument(msg,p);this.documents.set(p.id,{t:Date.now(),doc});if(this.documents.size>128)this.documents.delete(this.documents.keys().next().value);return doc;}
 async detectLimit(){this.premium=false;this.limit=segmentLimit(false);try{const me=await this.client.getMe();this.premium=me?.premium===true;let config={};try{const r=await this.client.invoke(new Api.help.GetAppConfig({hash:0}));for(const x of r?.config?.value||[]){if(x.value instanceof Api.JsonNumber)config[x.key]=x.value.value;}}catch{}this.limit=segmentLimit(this.premium,config);}catch{}return this.limit;}
 async uploadFile(filename,group,virtualName,checkpoint={}){
 const name=virtualName||path.basename(filename);if(!safeName(name))throw Error('Nombre inválido');if(this.busy)throw Error('Transferencia en curso');
 this.busy=true;const signal=checkpoint.signal;let source,dir;try{signal?.throwIfAborted();
 await this.detectLimit();signal?.throwIfAborted();source=await fs.open(filename,'r');const stat=await source.stat();if(!stat.isFile()||!Number.isSafeInteger(stat.size))throw Error('Archivo inválido');
 const parts=Array.isArray(checkpoint.parts)?checkpoint.parts.slice():[];let confirmed=parts.reduce((a,p)=>a+p.size,0);
 if(parts.some(p=>!Number.isSafeInteger(p.size)||p.size<=0||!Number.isSafeInteger(p.id)||p.id<=0)||confirmed>stat.size)throw Error('Checkpoint inválido');
 this.transfer={name,path:group,state:'subiendo',size:stat.size,bytes:confirmed,confirmed,segments:parts.length,mbps:0,updated:Date.now()};
 const started=Date.now();const initial=confirmed;const samples=[{t:started,b:confirmed}];
 const update=(bytes)=>{const now=Date.now();this.transfer.bytes=bytes;this.transfer.mbps=Math.max(0,(bytes-initial)*8/Math.max(1000,now-started)/1000);this.transfer.averageMbps=this.transfer.mbps;const cutoff=now-5000; samples.push({t:now,b:bytes});while(samples.length>1&&samples[1].t<cutoff)samples.shift();const first=samples[0];this.transfer.instantMbps=(bytes-first.b)*8/Math.max(1000,now-first.t)/1000;this.transfer.etaSeconds=this.transfer.mbps>0?Math.ceil((stat.size-bytes)*8/(this.transfer.mbps*1e6)):null;this.transfer.updated=now;};
 dir=await fs.mkdtemp(path.join(os.tmpdir(),'monkey-drive-'));const hash=createHash('sha256');
 for(let offset=0;offset<stat.size;){signal?.throwIfAborted();
 const existing=offset<confirmed?parts.find((p,i)=>parts.slice(0,i).reduce((a,x)=>a+x.size,0)===offset):null;
 const size=existing?existing.size:nextSize(stat.size-offset,this.limit);
 if(offset+size>stat.size)throw Error('Checkpoint inválido');
 if(existing){await copyRange(source,null,offset,size,hash,signal);}
 else{const whole=offset===0&&size===stat.size;
 const local=whole?filename:path.join(dir,'segment-'+parts.length+'.bin');
 this.transfer.state='preparando';let target;try{if(!whole){if(!canStage((await diskSpace(dir)).free,size))throw Error('Espacio insuficiente para preparar segmento');target=await fs.open(local,'wx');}await copyRange(source,target,offset,size,hash,signal);}finally{if(target)await target.close();}
 this.transfer.state='subiendo';
 const remoteName=whole?name:'segment-'+parts.length+'.bin';
 let uploaded;const handle=await fs.open(local,'r');try{
 const fileId=bigInt(randomBytes(8).readBigInt64LE().toString()),large=size>10*1024*1024;
 const md5=large?null:createHash('md5');if(md5){for(let at=0;at<size;at+=BLOCK){signal?.throwIfAborted();md5.update(await readAt(handle,at,Math.min(BLOCK,size-at)));}}
 const count=await sendParts({size,signal,read:(at,n)=>readAt(handle,at,n),workers:()=>{const n=concurrency(this.downloads,Date.now()-this.lastRead<15000);this.transfer.workers=n;return n;},send:(index,total,bytes)=>this.client.invoke(large?new Api.upload.SaveBigFilePart({fileId,filePart:index,fileTotalParts:total,bytes}):new Api.upload.SaveFilePart({fileId,filePart:index,bytes})),onProgress:bytes=>{if(!signal?.aborted){this.transfer.state='subiendo';update(confirmed+bytes);}},onWait:until=>{this.transfer.waitUntil=until;this.transfer.state='esperando Telegram';}});
 uploaded=large?new Api.InputFileBig({id:fileId,parts:count,name:remoteName}):new Api.InputFile({id:fileId,parts:count,name:remoteName,md5Checksum:md5.digest('hex')});
 }finally{await handle.close();}signal?.throwIfAborted();
 const msg=await this.client.sendFile(this.peer,{file:uploaded,attributes:[new Api.DocumentAttributeFilename({fileName:remoteName})],forceDocument:true,parseMode:undefined,silent:true,caption:'Monkey Drive / '+group+' / '+name+' / '+parts.length});
 if(!msg.id||Number(documentOf(msg)?.size)!==size)throw Error('Subida no confirmada');
 const part={id:msg.id,size};checkedDocument(msg,part);await deadline(remoteBlock({client:this.client,Api,bigInt,document:async fresh=>fresh?this.document(part,true):checkedDocument(msg,part),offset:0,size,block:BLOCK}));parts.push(part);confirmed+=size;this.transfer.confirmed=confirmed;this.transfer.segments=parts.length;update(confirmed);if(checkpoint.save)await checkpoint.save(parts);signal?.throwIfAborted();if(!whole)await fs.unlink(local);}
 offset+=size;
 }
 const after=await source.stat();if(after.size!==stat.size||after.mtimeMs!==stat.mtimeMs)throw Error('Archivo cambió');
 this.transfer.state='confirmando';return {size:stat.size,sha256:hash.digest('hex'),parts};
 }catch(e){if(this.transfer)this.transfer.state=signal?.aborted?'cancelado':'error';this.lastError='Transferencia no completada; revisar conexión y espacio.';throw e;}finally{if(source)await source.close();if(dir)await fs.rm(dir,{recursive:true,force:true});this.busy=false;}
 }
 async *read(entry,start,end,signal){
 this.downloads++;this.lastRead=Date.now();try{let base=0;for(const p of entry.parts){const last=base+p.size-1;if(last>=start&&base<=end){
 const lo=Math.max(0,start-base),hi=Math.min(p.size-1,end-base);
 yield* orderedRange({lo,hi,size:p.size,signal,width:Math.max(1,Math.floor(12/this.downloads)),load:async pos=>{
 this.lastRead=Date.now();signal?.throwIfAborted();
 return deadline(this.blockCache.get(p.id+':'+p.size+':'+pos,()=>this.readPool.run(async()=>{
 const b=await remoteBlock({client:this.client,Api,bigInt,document:fresh=>this.document(p,fresh),offset:pos,size:p.size,block:BLOCK});this.downSamples.push({t:Date.now(),n:b.length});return b;
 })),15000);}});

 }base+=p.size;if(base>end)break;}}catch(e){this.lastError='Lectura remota fallida: '+(e.message==='Tiempo de espera remoto agotado'?'tiempo agotado':/cast/i.test(e.message||'')?'referencia MTProto inválida':/FILE_REFERENCE/i.test(e.errorMessage||e.message||'')?'referencia vencida':/Bloque incompleto/.test(e.message||'')?'bloque incompleto':'documento o bloque no disponible')+' ['+String(e.errorMessage||(/^(MESSAGE_MISSING|DOCUMENT_MISSING|DOCUMENT_SIZE_MISMATCH|DOCUMENT_LOCATION_MISSING|Bloque incompleto)$/.test(e.message)?e.message:e.name)||'Error').replace(/[^A-Za-z0-9_ -]/g,'').slice(0,80)+']';throw e;}finally{this.downloads--;}
 }
}
module.exports={TelegramStorage};
