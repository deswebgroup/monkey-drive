'use strict';
const {MAX_WRITES}=require('../storage/transfer-policy.cjs');
const localReasons=new Set(['METADATA_BUSY','PATH_BUSY','PATH_PENDING','RECEIVE_CAPACITY']);
class VfsRecovery{
 constructor(now=Date.now){this.now=now;this.attempts=new Map();}
 select(items,{jobs=[],writes=new Map(),writing=0,maxWrites=MAX_WRITES,paused=false,heldPaths=new Set(),syncing=false,waitUntil=0,free=0,parentExists=()=>false}={}){
  const now=this.now();const ids=new Set(items.map(x=>x.vfsId));for(const id of this.attempts.keys())if(!ids.has(id))this.attempts.delete(id);
  if(paused||syncing||waitUntil>now)return [];
  const active=items.filter(x=>x.uploading||x.expiry!==null&&x.expiry<=0).length;
  let slots=Math.max(0,Math.min(3,maxWrites-Math.max(writing,active))),available=free;
  const byPath=new Map(jobs.map(j=>[j.path.toLowerCase(),j]));
  const chosen=[];
  for(const item of items.slice().sort((a,b)=>a.expiry-b.expiry)){
   if(!slots)break;
   if(item.uploading||item.vfsId===null||!Number.isSafeInteger(item.vfsId)||!(item.expiry>30)||!(item.tries>0)||!parentExists(item.path))continue;
   const key=item.path.toLowerCase(),j=byPath.get(key),w=writes.get(key),prior=this.attempts.get(item.vfsId);if(heldPaths.has(key))continue;
   if(j&&(['cancelado','completado','error'].includes(j.state)||j.manualHold||j.cleanupBlocked||j.retryAt>now||j.size!==item.size))continue;
   // Only accelerate proven local contention, or one recovery probe for an old
   // queue entry from before the current mount. Never accelerate API errors,
   // disk errors, permanent conflicts or repeated unknown failures.
   const local=w&&localReasons.has(w.reason),legacy=!w&&!prior;
   if(!local&&!legacy||prior&&(prior.count>=2||now-prior.at<30000))continue;
   if(!j&&available<10*1024**3+item.size)continue;
   if(!j)available-=item.size;
   this.attempts.set(item.vfsId,{at:now,count:(prior?.count||0)+1});chosen.push(item);slots--;
  }
  return chosen;
 }
}
module.exports={VfsRecovery};
