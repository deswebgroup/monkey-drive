'use strict';
const fs=require('node:fs/promises'),path=require('node:path');
const {randomUUID}=require('node:crypto'),{valid}=require('./tree.cjs');
async function atomic(file,data){const tmp=file+'.'+randomUUID()+'.tmp';try{const h=await fs.open(tmp,'wx');try{await h.writeFile(JSON.stringify(data));await h.sync();}finally{await h.close();}await fs.rename(tmp,file);}finally{await fs.rm(tmp,{force:true});}}
class Queue{
 constructor(storage){this.storage=storage;this.jobs=[];this.running=false;}
 async load(){await fs.mkdir(this.storage.spool,{recursive:true});for(const name of await fs.readdir(this.storage.spool)){if(!/^[0-9a-f-]{36}\.json$/.test(name))continue;const j=JSON.parse(await fs.readFile(path.join(this.storage.spool,name),'utf8'));if(j.id+'.json'!==name||!valid(j.path)||!Array.isArray(j.parts))throw Error('Cola inválida');this.jobs.push(j);}return this;}
 file(j){return path.join(this.storage.spool,j.id+'.pending');}
 async save(j){await atomic(path.join(this.storage.spool,j.id+'.json'),j);}
 async add(id,p,size){if(this.jobs.some(j=>j.path.toLowerCase()===p.toLowerCase()))throw Error('Archivo pendiente');const j={id,path:p,size,parts:[],state:'pendiente'};await this.save(j);this.jobs.push(j);return j;}
 async run(j){if(this.running)throw Error('Cola ocupada');this.running=true;try{const stat=await fs.stat(this.file(j));if(stat.size!==j.size)throw Error('Temporal incompleto');j.state='subiendo';await this.save(j);
 const pieces=j.path.split('/');const result=await this.storage.uploadFile(this.file(j),pieces.slice(0,-1).join('/'),pieces.at(-1),{parts:j.parts,save:async parts=>{j.parts=parts.slice();await this.save(j);}});
 await this.storage.tree.put(j.path,result);j.state='completado';await this.save(j);await fs.rm(this.file(j),{force:true});await fs.rm(path.join(this.storage.spool,j.id+'.json'),{force:true});this.jobs=this.jobs.filter(x=>x!==j);if(this.storage.transfer)this.storage.transfer.state='completado';
 }catch(e){j.state='error';await this.save(j);if(this.storage.transfer)this.storage.transfer.state='error';throw e;}finally{this.running=false;}}
 async recover(){for(const j of [...this.jobs]){if(j.state==='completado'){await fs.rm(this.file(j),{force:true});await fs.rm(path.join(this.storage.spool,j.id+'.json'),{force:true});this.jobs=this.jobs.filter(x=>x!==j);continue;}try{await this.run(j);}catch{break;}}}
 snapshot(){return this.jobs.map(j=>({path:j.path,size:j.size,state:j.state,confirmed:j.parts.reduce((a,p)=>a+p.size,0)}));}
}
module.exports={Queue};
