'use strict';
const fs=require('node:fs/promises'),path=require('node:path');
const {constants}=require('node:fs'),{randomUUID}=require('node:crypto');
const {valid,protectedRoot}=require('./tree.cjs'),{safeName}=require('./catalog.cjs'),{diskSpace,canStage}=require('./policy.cjs');
const media=/\.(?:mkv|mp4|m4v|mov|avi|webm|mpeg|mpg|ts|m2ts|wmv|flv|3gp|ogv|jpe?g|png|webp)$/i;
async function planImport(paths,destination,{folder=false,forbidden=()=>false,limit=5000}={}){
 if(!Array.isArray(paths)||!paths.length||paths.length>limit||typeof destination!=='string'||(destination!==''&&!valid(destination))||protectedRoot(destination))throw Error('IMPORT_INVALID');
 const items=[],seen=new Set();let visited=0;
 async function visit(file,target){
  if(++visited>limit*3)throw Error('IMPORT_LIMIT');
  if(!valid(target)||forbidden(file))throw Error('IMPORT_INVALID');
  const stat=await fs.lstat(file);if(stat.isSymbolicLink())return;
  const actual=await fs.realpath(file);if(forbidden(actual))throw Error('IMPORT_INVALID');
  if(stat.isDirectory()){
   if(!folder)throw Error('IMPORT_INVALID');
   for(const e of await fs.readdir(file,{withFileTypes:true})){if(e.isSymbolicLink())continue;if(!safeName(e.name))throw Error('IMPORT_INVALID');await visit(path.join(file,e.name),target+'/'+e.name);}
  }else if(stat.isFile()){
   if(!Number.isSafeInteger(stat.size)||stat.size<=0||items.length>=limit||seen.has(target.toLowerCase()))throw Error('IMPORT_INVALID');
   seen.add(target.toLowerCase());items.push({file:actual,target,size:stat.size,mtimeMs:stat.mtimeMs});
  }
 }
 for(const file of paths){if(typeof file!=='string'||!path.isAbsolute(file))throw Error('IMPORT_INVALID');await visit(file,destination?destination+'/'+path.basename(file):path.basename(file));}
 if(!items.length)throw Error('IMPORT_EMPTY');return items;
}
function importConflicts(storage,items,windows=[]){
 const existing=new Map(storage.tree.nodes.map(n=>[n.path.toLowerCase(),n])),pending=new Map(storage.queue.jobs.map(j=>[j.path.toLowerCase(),j]));const out=[];
 const overlaps=(a,b)=>a===b||a.startsWith(b+'/')||b.startsWith(a+'/');
 for(const item of items){const k=item.target.toLowerCase();let conflict=null;const job=pending.get(k),node=existing.get(k);
  if(job)conflict={kind:job.state==='cancelado'?'cancelado':'pendiente',path:job.path,jobId:job.id};
  else if(node)conflict={kind:node.dir?'carpeta existente':'archivo registrado',path:node.path};
  else {let p='';for(const seg of item.target.split('/').slice(0,-1)){p=p?p+'/'+seg:seg;const parent=existing.get(p.toLowerCase()),j=pending.get(p.toLowerCase());if(parent&&!parent.dir){conflict={kind:'archivo en carpeta superior',path:parent.path};break;}if(j){conflict={kind:j.state==='cancelado'?'cancelado':'pendiente',path:j.path,jobId:j.id};break;}}
   if(!conflict)for(const j of pending.values()){if(overlaps(k,j.path.toLowerCase())){conflict={kind:j.state==='cancelado'?'cancelado':'pendiente',path:j.path,jobId:j.id};break;}}}
  if(!conflict){const w=windows.find(j=>overlaps(k,j.path.toLowerCase()));if(w)conflict={kind:'escritura Windows',path:w.path};}
  if(conflict)out.push({...conflict,target:item.target});
 }return out;
}
function validateTargets(storage,items){const conflicts=importConflicts(storage,items);if(conflicts.length){const e=Error('IMPORT_CONFLICT');e.conflicts=conflicts;throw e;}}
async function stageMedia(storage,items,{space=diskSpace,onProgress=()=>{}}={}){
 validateTargets(storage,items);
 let staged=0;const budget=storage.writeBudget||{reserved:0};
 for(const item of items){
  let reserved=0;try{
   if(!canStage((await space(storage.spool)).free-budget.reserved,item.size))throw Error('STAGING_SPACE');budget.reserved+=item.size;reserved=item.size;
   validateTargets(storage,[item]);const before=await fs.lstat(item.file);
   if(!before.isFile()||before.isSymbolicLink()||before.size!==item.size||before.mtimeMs!==item.mtimeMs)throw Error('LOCAL_CHANGED');
   const id=randomUUID(),temp=path.join(storage.spool,id+'.pending');
   let owned=false;
   try{
    await fs.copyFile(item.file,temp,constants.COPYFILE_EXCL);const fd=await fs.open(temp,'r+');try{await fd.sync();}finally{await fd.close();}
    const after=await fs.lstat(item.file);if(after.size!==item.size||after.mtimeMs!==item.mtimeMs||(await fs.stat(temp)).size!==item.size)throw Error('LOCAL_CHANGED');
    let p='';for(const seg of item.target.split('/').slice(0,-1)){p=p?p+'/'+seg:seg;if(!storage.tree.get(p))await storage.tree.mkdir(p,r=>storage.publishPath(r));}
    await storage.queue.add(id,item.target,item.size);owned=true;staged++;onProgress(staged,items.length);
   }finally{
    // A manifest may exist if its final persistence was interrupted: never
    // remove a staged file while a manifest or in-memory job might own it.
    if(!owned&&!storage.queue.jobs.some(j=>j.id===id)){let manifest=false;try{await fs.access(path.join(storage.spool,id+'.json'));manifest=true;}catch(e){if(e.code!=='ENOENT')manifest=true;}if(!manifest)await fs.rm(temp,{force:true});}
   }
  }catch(error){return {staged,total:items.length,error};}finally{budget.reserved-=reserved;}
 }
 return {staged,total:items.length};
}
module.exports={planImport,validateTargets,stageMedia,importConflicts};
