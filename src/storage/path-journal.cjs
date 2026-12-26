'use strict';
const {randomUUID,createHash}=require('node:crypto');
const {valid,managedPath,protectedRoot,canonicalPath,normalizeApp}=require('./tree.cjs');
const prefix='Monkey Drive index v1 ';
const key=p=>p.toLowerCase();
const inside=(p,root)=>key(p)===key(root)||key(p).startsWith(key(root)+'/');
const digest=s=>createHash('sha256').update(s).digest('hex');
function encode(record,id=randomUUID()){
 const payload=Buffer.from(JSON.stringify(record)).toString('base64'),chunks=payload.match(/.{1,3000}/g)||[];
 if(chunks.length>1000)throw Error('Operación demasiado grande');
 return [...chunks.map((data,i)=>prefix+JSON.stringify({id,i,data})),prefix+JSON.stringify({id,n:chunks.length,hash:digest(payload)})];
}
function records(messages){
 const groups=new Map(),out=[];
 for(const msg of messages.slice().sort((a,b)=>a.id-b.id)){
  if(!msg.message?.startsWith(prefix))continue;
  let v;try{v=JSON.parse(msg.message.slice(prefix.length));}catch{continue;}
  if(!/^[a-f0-9-]{36}$/.test(v.id||''))continue;
  if(!groups.has(v.id))groups.set(v.id,new Map());
  const chunks=groups.get(v.id);
  if(Number.isInteger(v.i)&&v.i>=0&&v.i<1000&&typeof v.data==='string'&&v.data.length<=3000){chunks.set(v.i,v.data);continue;}
  if(!Number.isInteger(v.n)||v.n<1||v.n>1000)continue;
  const parts=Array.from({length:v.n},(_,i)=>chunks.get(i));if(parts.some(p=>p===undefined))throw Error('Índice remoto incompleto');
  const payload=parts.join('');if(digest(payload)!==v.hash)throw Error('Índice remoto dañado');
  const r=JSON.parse(Buffer.from(payload,'base64').toString('utf8'));
  if(!['move','mkdir','put','rmdir'].includes(r.op)||!valid(r.to)||!managedPath(r.to)||!Array.isArray(r.nodes)||(r.op==='rmdir'?(r.nodes.length!==0||protectedRoot(r.to)):r.nodes.length===0)||r.op==='move'&&(!valid(r.from)||!managedPath(r.from)||protectedRoot(r.from)||protectedRoot(r.to)))throw Error('Operación de índice inválida');
  for(const n of r.nodes){if(!valid(n.path)||!inside(n.path,r.to)||typeof n.dir!=='boolean'||(!n.dir&&(!Number.isSafeInteger(n.size)||n.size<=0||!Array.isArray(n.parts)||!n.parts.length||n.parts.some(p=>!Number.isSafeInteger(p.id)||p.id<=0||!Number.isSafeInteger(p.size)||p.size<=0)||n.parts.reduce((s,p)=>s+p.size,0)!==n.size)))throw Error('Referencia de índice inválida');}
  out.push({...r,to:canonicalPath(r.to),...(r.from?{from:canonicalPath(r.from)}:{}),nodes:normalizeApp(r.nodes),id:msg.id});groups.delete(v.id);
 }
 return out;
}
function replay(nodes,messages,ops,candidate,documentOf){
 const docs=new Map(messages.filter(m=>documentOf(m)).map(m=>[m.id,Number(documentOf(m).size)]));
 const moved=new Set(),latest=new Map(),dirs=new Map();
 for(const r of ops){
  if(r.op==='move'||r.op==='rmdir'){const root=r.op==='move'?r.from:r.to;for(const [p,n] of dirs)if(inside(n.path,root))dirs.delete(p);}
  for(const n of r.nodes){if(n.dir){dirs.set(key(n.path),n);continue;}for(const part of n.parts)moved.add(part.id);latest.set(n.parts.map(p=>p.id).join(','),n);}
 }
 const next=nodes.filter(n=>n.dir||!n.parts?.some(p=>moved.has(p.id))).filter(n=>!n.dir||!ops.some(r=>r.op==='move'&&inside(n.path,r.from)||r.op==='rmdir'&&inside(n.path,r.to))||nodes.some(x=>!x.dir&&!x.parts?.some(p=>moved.has(p.id))&&inside(x.path,n.path)));
 function insert(n){
  let p='';for(const seg of n.path.split('/').slice(0,-1)){p=p?p+'/'+seg:seg;const existing=next.find(x=>key(x.path)===key(p));if(existing&&!existing.dir)throw Error('Conflicto de ruta remota');if(!existing)next.push({path:p,dir:true});}
  const existing=next.find(x=>key(x.path)===key(n.path));
  if(existing){if(existing.dir&&n.dir)return;throw Error('Conflicto de ruta remota');}next.push(n);
 }
 for(const n of dirs.values())insert(n);
 for(const n of latest.values())if(n.parts.every(p=>docs.get(p.id)===p.size))insert(n);
 const remaining=messages.filter(m=>{if(moved.has(m.id))return false;const n=candidate(m);return !n||!ops.some(r=>r.op==='move'&&m.id<r.id&&inside(n.path,r.from));});
 return {nodes:next,messages:remaining};
}
module.exports={encode,records,replay};
