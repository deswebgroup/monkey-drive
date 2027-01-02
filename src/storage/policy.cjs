'use strict';
const fs=require('node:fs/promises');
const GiB=1024**3;
async function diskSpace(dir){const s=await fs.statfs(dir,{bigint:true});return {free:Number(s.bavail*s.bsize),total:Number(s.blocks*s.bsize)};}
function canStage(free,size,reserve=10*GiB){return Number.isSafeInteger(size)&&size>=0&&free>=reserve+size;}
function workersFor(readers,recentRead){return readers>0||recentRead?1:3;}
class BlockCache{
 constructor(max=32*1024*1024){this.max=max;this.bytes=0;this.items=new Map();this.pending=new Map();this.hits=0;}
 async get(key,load){if(this.items.has(key)){const b=this.items.get(key);this.items.delete(key);this.items.set(key,b);this.hits++;return b;}if(this.pending.has(key)){this.hits++;return this.pending.get(key);}
 const p=Promise.resolve().then(load).then(b=>{if(!Buffer.isBuffer(b)||!b.length)throw Error('Bloque inválido');if(b.length<=this.max){while(this.bytes+b.length>this.max&&this.items.size){const k=this.items.keys().next().value;this.bytes-=this.items.get(k).length;this.items.delete(k);}this.items.set(key,b);this.bytes+=b.length;}return b;});this.pending.set(key,p);try{return await p;}finally{if(this.pending.get(key)===p)this.pending.delete(key);}}
}
module.exports={diskSpace,canStage,workersFor,BlockCache,GiB};
