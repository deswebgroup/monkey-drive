'use strict';
const {Api}=require('telegram');
const {valid,protectedRoot}=require('./tree.cjs');
const {overlap}=require('./explorer.cjs');
const {documentOf}=require('./document-check.cjs');
const {floodSeconds}=require('./read-cooldown.cjs');

function selection(s,paths){
 if(!Array.isArray(paths)||!paths.length||paths.length>100)throw Error('DELETE_SELECTION');
 const files=[],parts=new Map();
 for(const path of paths){
  const n=valid(path)&&!protectedRoot(path)&&s.tree.get(path);
  if(!n||n.path!==path||n.dir||!Array.isArray(n.parts)||!n.parts.length)throw Error('DELETE_SELECTION');
  let bytes=0;
  for(const [i,p] of n.parts.entries()){
   if(!Number.isSafeInteger(p.id)||p.id<1||p.id>2147483647||parts.has(p.id)||!Number.isSafeInteger(p.size)||p.size<1)throw Error('DELETE_SELECTION');
   bytes+=p.size;
   parts.set(p.id,{size:p.size,doc:n.documentIds?.[i]??s.channelDocIds?.get(p.id)});
  }
  if(bytes!==n.size||parts.size>100)throw Error('DELETE_SELECTION');
  files.push(n);
 }
 const chosen=new Set(files);
 if(s.tree.nodes.some(n=>!chosen.has(n)&&n.parts?.some(p=>parts.has(p.id))))throw Error('DELETE_SHARED');
 return {files,parts};
}
function assertSafe(s,plan,queued,reading,active){
 const busy=reason=>{throw Error('DELETE_BUSY_'+reason);};
 if(!active())busy('SESSION');
 if(s.readOnly)busy('READONLY');
 if(s.importing)busy('IMPORT');
 if(s.queue.paused)busy('PAUSED');
 if(s.queue.committing)busy('COMMIT');
 // A background scan can only commit against its original tree snapshot.
 if(s.syncState?.state==='sincronizando'&&!s.syncState.background)busy('SYNC');
 if(plan.files.some(n=>s.tree.get(n.path)!==n))throw Error('DELETE_CHANGED');
 const conflict=p=>!p||plan.files.some(n=>overlap(n.path,p));
 if([...reading.keys()].some(conflict))busy('READ');
 if(queued.some(j=>conflict(j.path)))busy('WINDOWS');
 if(s.queue.jobs.some(j=>conflict(j.path)||j.parts?.some(p=>plan.parts.has(p.id))))busy('TRANSFER');
}
function channelFor(s){
 const peer=s.peer;
 if(!['InputPeerChannel','InputChannel'].includes(peer?.className)||!peer.channelId||!peer.accessHash||
    String(peer.channelId)!==String(s.channelId))throw Error('DELETE_CHANNEL');
 return new Api.InputChannel({channelId:peer.channelId,accessHash:peer.accessHash});
}
async function inspect(s,channel,parts){
 const ids=[...parts.keys()];
 const reply=await s.client.invoke(new Api.channels.GetMessages({channel,id:ids.map(id=>new Api.InputMessageID({id}))}));
 const found=new Set(),seen=new Set();
 if(!Array.isArray(reply?.messages)||reply.messages.length!==ids.length)throw Error('DELETE_UNKNOWN');
 for(const m of reply.messages){
  const expected=parts.get(m?.id);
  if(!expected||seen.has(m.id))throw Error('DELETE_UNKNOWN');
  seen.add(m.id);
  if(m.className==='MessageEmpty')continue;
  const doc=documentOf(m);
  if(!doc?.id||String(m.peerId?.channelId)!==String(s.channelId)||Number(doc.size)!==expected.size||
     !expected.doc||String(doc.id)!==String(expected.doc))throw Error('DELETE_CHANGED');
  found.add(m.id);
 }
 return [...found];
}
function invalidate(s,parts){
 for(const id of parts.keys()){
  s.syncInventory.items?.delete(id);
  s.documents.delete(id);
  s.channelDocIds?.delete(id);
 }
 const cache=s.blockCache;
 if(cache)for(const [key,value] of cache.items)if(parts.has(Number(key.split(':')[0]))){
  cache.items.delete(key);cache.bytes-=value.length;
 }
 if(s.inventory&&s.syncInventory.items){
  const docs=[...s.syncInventory.items.values()].filter(m=>m.document);
  s.inventory={documents:docs.length,bytes:docs.reduce((sum,m)=>sum+m.document.size,0),at:Date.now()};
 }
}
// Only a fresh, native confirmation can authorize this invocation. No persistent
// retries, no deletion by filename, and no fallback to messages.DeleteMessages.
async function permanentDelete(s,paths,{confirm,queue,reading,active}){
 const plan=selection(s,paths),channel=channelFor(s);
 const check=async()=>assertSafe(s,plan,await queue(),reading,active);
 await check();
 s.readCooldown.check();
 if(await confirm(plan.files.map(n=>n.path),plan.parts.size)!==true)return {cancelled:true};
 let sent=false;
 try{
  await s.tree.change(async nodes=>{
   await check();
   s.readCooldown.check();
   const ids=await inspect(s,channel,plan.parts);
   if(ids.length){
    await check();
    s.readCooldown.check();
    sent=true;
    await s.client.invoke(new Api.channels.DeleteMessages({channel,id:ids}));
    if((await inspect(s,channel,plan.parts)).length)throw Error('DELETE_UNKNOWN');
   }
   const removed=new Set(plan.files);
   return nodes.filter(n=>!removed.has(n));
  });
  invalidate(s,plan.parts);
  return {deleted:plan.files.length};
 }catch(e){
  if(floodSeconds(e)!==null)s.readCooldown.observe(e,'eliminación');
  if(sent){
   s.syncInventory.lastFull=-Infinity;
   if(floodSeconds(e)===null&&!/DELETE_FORBIDDEN|ADMIN_REQUIRED|CHANNEL_PRIVATE/.test(e.errorMessage||e.message))
    throw Error('DELETE_UNKNOWN',{cause:e});
  }
  throw e;
 }
}
module.exports={permanentDelete};
