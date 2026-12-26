'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),{createHash}=require('node:crypto');
const {valid,managedPath,protectedRoot,canonicalPath}=require('./tree.cjs');
const {validParts,total}=require('./recovery.cjs');
function indexSnapshot(nodes,{account,channel}){
 if(!/^\d+$/.test(account)||!/^\d+$/.test(channel))throw Error('Identidad inválida');
 const paths=new Set();
 const clean=nodes.map(n=>{
  if(!valid(n.path)||(!managedPath(n.path)&&!protectedRoot(n.path))||typeof n.dir!=='boolean'||paths.has(n.path.toLowerCase()))throw Error('Índice inválido');
  paths.add(n.path.toLowerCase());
  if(n.dir)return {path:n.path,dir:true};
  if(!Number.isSafeInteger(n.size)||n.size<=0||!validParts(n.parts,n.size)||!n.parts.length||total(n.parts)!==n.size)throw Error('Referencia inválida');
  const out={path:n.path,dir:false,size:n.size,parts:n.parts.map(p=>({id:p.id,size:p.size}))};
  if(/^[a-f0-9]{64}$/.test(n.sha256||''))out.sha256=n.sha256;
  if(n.source==='telegram-direct')out.source=n.source;
  return out;
 });
 const payload={format:'monkey-drive-index-v1',account,channel,exportedAt:new Date().toISOString(),nodes:clean};
 return {...payload,checksum:createHash('sha256').update(JSON.stringify(payload)).digest('hex')};
}
function libraryStats(nodes){const roots=new Map(),hashes=new Map();let files=0,bytes=0,folders=0,duplicates=0;
 for(const n of nodes){const root=n.path.split('/')[0],r=roots.get(root)||{name:root,files:0,bytes:0};if(n.dir)folders++;else{files++;bytes+=n.size;r.files++;r.bytes+=n.size;if(/^[a-f0-9]{64}$/.test(n.sha256||'')){const k=n.size+':'+n.sha256;if(hashes.has(k))duplicates++;else hashes.set(k,true);}}roots.set(root,r);}
 return {files,bytes,folders,duplicates,roots:[...roots.values()]};}
async function measureDirectory(dir,{limit=50000}={}){let bytes=0,count=0,truncated=false;const stack=[dir];while(stack.length){const d=stack.pop();let entries;try{entries=await fs.readdir(d,{withFileTypes:true});}catch(e){if(e.code==='ENOENT')continue;throw e;}for(const e of entries){if(++count>limit){truncated=true;return {bytes,truncated};}if(e.isSymbolicLink())continue;const p=path.join(d,e.name);if(e.isDirectory())stack.push(p);else if(e.isFile()){try{const s=await fs.lstat(p);if(s.isFile()&&!s.isSymbolicLink())bytes+=s.size;}catch(err){if(err.code!=='ENOENT')throw err;}}}}return {bytes,truncated};}
function directMoves(nodes,sources,destination){if(!Array.isArray(sources)||!sources.length||sources.length>200||typeof destination!=='string'||protectedRoot(destination)||!valid(destination))throw Error('Destino inválido');
 const map=new Map(nodes.map(n=>[n.path.toLowerCase(),n]));if(!map.get(destination.toLowerCase())?.dir)throw Error('Destino inválido');const seen=new Set();
 return sources.map(p=>{if(typeof p!=='string'||!/^Telegram (?:App|Direct)\/[^/]+$/.test(p)||!valid(p)||!map.has(p.toLowerCase())||map.get(p.toLowerCase()).dir)throw Error('Archivo inválido');const target=destination+'/'+p.split('/').at(-1),k=target.toLowerCase();if(map.has(k)||seen.has(k))throw Error('Destino ocupado');seen.add(k);return {from:map.get(p.toLowerCase()).path,to:target};});}
function channelProfile(root,account,channel){if(!/^\d+$/.test(account)||!/^\d+$/.test(channel))throw Error('Identidad inválida');return path.join(root,'account-'+account,'channels','channel-'+channel);}
module.exports={indexSnapshot,libraryStats,measureDirectory,directMoves,channelProfile};
