'use strict';
const {Api}=require('telegram'), bigInt=require('big-integer');
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {createHash}=require('node:crypto');
const {safeName}=require('./catalog.cjs');
const PART=128*1024*1024, BLOCK=512*1024;
class TelegramStorage{
 constructor(client,peer,catalog){this.client=client;this.peer=peer;this.catalog=catalog;this.busy=false;this.transfer=null;this.downloads=0;this.downBytes=0;this.downSamples=[];}
 static async create(client){const result=await client.invoke(new Api.channels.CreateChannel({title:'Monkey Drive',about:'Almacenamiento privado de Monkey Drive',broadcast:true}));const channel=result.chats.find(c=>c instanceof Api.Channel);if(!channel)throw Error('No se pudo crear canal');return channel.id.toString();}
 snapshot(){const now=Date.now();this.downSamples=this.downSamples.filter(x=>now-x.t<5000);const transfer=this.transfer?{...this.transfer}:null;if(transfer){transfer.mbps=transfer.state==='subiendo'&&now-transfer.updated<5000?transfer.mbps:0;}return {transfer,downloadMbps:this.downSamples.reduce((a,x)=>a+x.n,0)*8/5000000,downloads:this.downloads};}
 async uploadFile(filename,group,virtualName,checkpoint={}){
 const name=virtualName||path.basename(filename);if(!safeName(name))throw Error('Nombre inválido');if(this.busy)throw Error('Transferencia en curso');
 this.busy=true;let source,dir;try{
 source=await fs.open(filename,'r');const stat=await source.stat();if(!stat.isFile()||!Number.isSafeInteger(stat.size))throw Error('Archivo inválido');
 const parts=Array.isArray(checkpoint.parts)?checkpoint.parts.slice():[];let confirmed=parts.reduce((a,p)=>a+p.size,0);
 if(confirmed>stat.size)throw Error('Checkpoint inválido');
 this.transfer={name,path:group,state:'subiendo',size:stat.size,bytes:confirmed,confirmed,segments:parts.length,mbps:0,updated:Date.now()};
 const started=Date.now();const initial=confirmed;
 const update=(bytes)=>{const now=Date.now();this.transfer.bytes=bytes;this.transfer.mbps=Math.max(0,(bytes-initial)*8/Math.max(1000,now-started)/1000);this.transfer.updated=now;};
 dir=await fs.mkdtemp(path.join(os.tmpdir(),'monkey-drive-'));const hash=createHash('sha256');
 for(let offset=0;offset<stat.size;){
 const existing=offset<confirmed?parts.find((p,i)=>parts.slice(0,i).reduce((a,x)=>a+x.size,0)===offset):null;
 const size=existing?existing.size:Math.min(PART,stat.size-offset),buf=Buffer.alloc(size);let read=0;
 while(read<size){const r=await source.read(buf,read,size-read,offset+read);if(!r.bytesRead)throw Error('Archivo cambió');read+=r.bytesRead;}
 hash.update(buf);
 if(!existing){const local=path.join(dir,'segment-'+parts.length+'.bin');await fs.writeFile(local,buf);
 const msg=await this.client.sendFile(this.peer,{file:local,forceDocument:true,workers:3,parseMode:undefined,silent:true,caption:'Monkey Drive / '+group+' / '+name+' / '+parts.length,progressCallback:v=>{const n=Number(v);if(Number.isFinite(n))update(confirmed+Math.floor(Math.max(0,Math.min(1,n))*size));}});
 if(!msg.id||Number(msg.document?.size)!==size)throw Error('Subida no confirmada');
 parts.push({id:msg.id,size});confirmed+=size;this.transfer.confirmed=confirmed;this.transfer.segments=parts.length;update(confirmed);if(checkpoint.save)await checkpoint.save(parts);await fs.unlink(local);}
 offset+=size;
 }
 const after=await source.stat();if(after.size!==stat.size||after.mtimeMs!==stat.mtimeMs)throw Error('Archivo cambió');
 this.transfer.state='confirmando';return {size:stat.size,sha256:hash.digest('hex'),parts};
 }catch(e){if(this.transfer)this.transfer.state='error';throw e;}finally{if(source)await source.close();if(dir)await fs.rm(dir,{recursive:true,force:true});this.busy=false;}
 }
 async *read(entry,start,end){
 this.downloads++;try{let base=0;for(const p of entry.parts){const last=base+p.size-1;if(last>=start&&base<=end){
 const lo=Math.max(0,start-base),hi=Math.min(p.size-1,end-base);const [msg]=await this.client.getMessages(this.peer,{ids:[p.id]});if(!msg?.document||Number(msg.document.size)!==p.size)throw Error('Segmento no disponible');
 const aligned=Math.floor(lo/BLOCK)*BLOCK;let pos=aligned,remaining=hi-lo+1;
 for await(const raw of this.client.iterDownload({file:msg.document,offset:bigInt(aligned),requestSize:BLOCK,chunkSize:BLOCK,limit:Math.ceil((hi-aligned+1)/BLOCK),fileSize:bigInt(p.size)})){
 const data=Buffer.from(raw);if(!data.length)break;this.downSamples.push({t:Date.now(),n:data.length});const from=Math.max(0,lo-pos),to=Math.min(data.length,hi-pos+1);if(to>from){remaining-=to-from;yield data.subarray(from,to);}pos+=data.length;if(remaining===0)break;}
 if(remaining!==0)throw Error('Rango incompleto');
 }base+=p.size;if(base>end)break;}}finally{this.downloads--;}
 }
}
module.exports={TelegramStorage};
