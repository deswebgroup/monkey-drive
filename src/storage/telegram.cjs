'use strict';
const {Api}=require('telegram');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {createHash}=require('node:crypto');
const {safeName,category}=require('./catalog.cjs');
const PART=64*1024*1024;
class TelegramStorage{
 constructor(client,peer,catalog){this.client=client;this.peer=peer;this.catalog=catalog;this.busy=false;}
 static async create(client){const result=await client.invoke(new Api.channels.CreateChannel({title:'Monkey Drive',about:'Almacenamiento privado de Monkey Drive',broadcast:true}));const channel=result.chats.find(c=>c instanceof Api.Channel);if(!channel)throw Error('No se pudo crear canal');return channel.id.toString();}
 async importFile(filename,group){
 category(group);const name=path.basename(filename);if(!safeName(name))throw Error('Nombre inválido');if(this.busy)throw Error('Transferencia en curso');
 if(this.catalog.entries.some(e=>e.category===group&&e.name.toLowerCase()===name.toLowerCase()))throw Error('Duplicado');
 this.busy=true;let source,dir;try{
 source=await fs.open(filename,'r');const stat=await source.stat();if(!stat.isFile()||!stat.size||!Number.isSafeInteger(stat.size))throw Error('Archivo inválido');
 dir=await fs.mkdtemp(path.join(os.tmpdir(),'monkey-drive-'));const hash=createHash('sha256'),parts=[];
 for(let offset=0;offset<stat.size;){
 const size=Math.min(PART,stat.size-offset),buf=Buffer.alloc(size);let read=0;
 while(read<size){const r=await source.read(buf,read,size-read,offset+read);if(!r.bytesRead)throw Error('Archivo cambió');read+=r.bytesRead;}
 hash.update(buf);const local=path.join(dir,'segment-'+parts.length+'.bin');await fs.writeFile(local,buf);
 const msg=await this.client.sendFile(this.peer,{file:local,forceDocument:true,workers:1,caption:'Monkey Drive / '+group+' / '+name+' / '+parts.length});
 if(!msg.id||Number(msg.document?.size)!==size)throw Error('Subida no confirmada');parts.push({id:msg.id,size});await fs.unlink(local);offset+=size;
 }
 const after=await source.stat();if(after.size!==stat.size||after.mtimeMs!==stat.mtimeMs)throw Error('Archivo cambió');
 await this.catalog.add({category:group,name,size:stat.size,sha256:hash.digest('hex'),parts});
 }finally{if(source)await source.close();if(dir)await fs.rm(dir,{recursive:true,force:true});this.busy=false;}
 }
 async *read(entry,start,end){
 let base=0;for(const p of entry.parts){const last=base+p.size-1;if(last>=start&&base<=end){
 const lo=Math.max(0,start-base),hi=Math.min(p.size-1,end-base);const [msg]=await this.client.getMessages(this.peer,{ids:[p.id]});if(!msg?.document||Number(msg.document.size)!==p.size)throw Error('Segmento no disponible');
 const data=await this.client.downloadMedia(msg,{});if(!Buffer.isBuffer(data)||data.length!==p.size)throw Error('Segmento incompleto');yield data.subarray(lo,hi+1);
 }base+=p.size;if(base>end)break;}
 }
}
module.exports={TelegramStorage};
