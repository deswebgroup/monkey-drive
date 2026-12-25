'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const {randomUUID}=require('node:crypto');
function safeName(s){return typeof s==='string'&&s.length>0&&s.length<=180&&!/[<>:"/\\|?*\x00-\x1f]/.test(s)&&!/[. ]$/.test(s)&&! /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(s);}
function category(s){if(!['Movies','Series'].includes(s))throw Error('Categoría inválida');return s;}
class Catalog{
 constructor(file){this.file=file;this.entries=[];}
 async load(){try{this.entries=JSON.parse(await fs.readFile(this.file,'utf8'));if(!Array.isArray(this.entries))throw Error('Índice inválido');}catch(e){if(e.code!=='ENOENT')throw e;}return this;}
 async add(entry){category(entry.category);if(!safeName(entry.name)||!Number.isSafeInteger(entry.size)||entry.size<=0||!Array.isArray(entry.parts)||!entry.parts.length||entry.parts.some(p=>!Number.isSafeInteger(p.id)||p.id<=0||!Number.isSafeInteger(p.size)||p.size<=0)||entry.parts.reduce((s,p)=>s+p.size,0)!==entry.size)throw Error('Archivo inválido');
 if(this.entries.some(e=>e.category===entry.category&&e.name.toLowerCase()===entry.name.toLowerCase()))throw Error('Archivo duplicado');
 const next=[...this.entries,entry];await fs.mkdir(path.dirname(this.file),{recursive:true});const temp=this.file+'.'+randomUUID()+'.tmp';
 try{await fs.writeFile(temp,JSON.stringify(next),{flag:'wx'});await fs.rename(temp,this.file);this.entries=next;}finally{await fs.rm(temp,{force:true});}}
}
module.exports={Catalog,safeName,category};
