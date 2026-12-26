'use strict';
const {gzipSync,gunzipSync}=require('node:zlib'),{randomUUID,createHash}=require('node:crypto');
const {valid}=require('./tree.cjs');
const prefix='Monkey Drive checkpoint v2 ';
const sha=s=>createHash('sha256').update(s).digest('hex');
function validate(value){
 if(!Number.isSafeInteger(value.cutoff)||value.cutoff<0||!Array.isArray(value.nodes)||value.nodes.length>200000)throw Error('Checkpoint inválido');
 const paths=new Set(),ids=new Set();
 for(const n of value.nodes){const k=n.path?.toLowerCase();if(!valid(n.path)||paths.has(k)||typeof n.dir!=='boolean')throw Error('Ruta de checkpoint inválida');paths.add(k);
 if(!n.dir){if(!Number.isSafeInteger(n.size)||n.size<=0||!Array.isArray(n.parts)||!n.parts.length||n.parts.some(p=>!Number.isSafeInteger(p.id)||p.id<1||p.id>value.cutoff||!Number.isSafeInteger(p.size)||p.size<=0)||n.parts.reduce((s,p)=>s+p.size,0)!==n.size)throw Error('Archivo de checkpoint inválido');for(const p of n.parts){if(ids.has(p.id))throw Error('Documento duplicado');ids.add(p.id);}}}
 for(const n of value.nodes){const parent=n.path.split('/').slice(0,-1).join('/').toLowerCase();if(parent&&!paths.has(parent))throw Error('Carpeta de checkpoint ausente');}
 return value;
}
function encodeCheckpoint(value){validate(value);const data=gzipSync(Buffer.from(JSON.stringify(value))).toString('base64'),chunks=data.match(/.{1,3000}/g)||[],id=randomUUID();if(chunks.length>1000)throw Error('Checkpoint demasiado grande');return [...chunks.map((data,i)=>prefix+JSON.stringify({id,i,data})),prefix+JSON.stringify({id,n:chunks.length,hash:sha(data)})];}
function latestCheckpoint(messages){
 const groups=new Map();let latest=null;
 for(const m of messages.slice().sort((a,b)=>a.id-b.id)){if(!m.message?.startsWith(prefix))continue;let v;try{v=JSON.parse(m.message.slice(prefix.length));}catch{continue;}if(!/^[a-f0-9-]{36}$/.test(v.id||''))continue;if(!groups.has(v.id))groups.set(v.id,new Map());const chunks=groups.get(v.id);
 if(Number.isInteger(v.i)&&v.i>=0&&v.i<1000&&typeof v.data==='string'&&v.data.length<=3000){chunks.set(v.i,v.data);continue;}
 if(!Number.isInteger(v.n)||v.n<1||v.n>1000)continue;
 try{const a=Array.from({length:v.n},(_,i)=>chunks.get(i));if(a.some(x=>x===undefined)||sha(a.join(''))!==v.hash)throw Error('Checkpoint incompleto');const value=validate(JSON.parse(gunzipSync(Buffer.from(a.join(''),'base64'),{maxOutputLength:64*1024*1024}).toString('utf8')));if(value.cutoff>=m.id)throw Error('Corte inválido');latest={...value,id:m.id};}catch{ /* Older checkpoints remain available; original journal is retained. */ }groups.delete(v.id);
 }
 return latest;
}
module.exports={encodeCheckpoint,latestCheckpoint};
