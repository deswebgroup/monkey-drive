'use strict';
const {setTimeout:wait}=require('node:timers/promises');
function floodSeconds(e){
 const raw=[e?.errorMessage,e?.code,e?.message,e?.segment?.reason].filter(Boolean).join(' ');
 if(!/FLOOD_(?:PREMIUM_)?WAIT/i.test(raw)&&!/FloodWaitError|FloodPremiumWaitError/.test(e?.name||''))return null;
 const embedded=raw.match(/FLOOD_(?:PREMIUM_)?WAIT_(\d+)/i);
 const n=Number(e?.seconds??e?.segment?.seconds??embedded?.[1]);
 return Number.isSafeInteger(n)&&n>=0&&n<=Number.MAX_SAFE_INTEGER/1000?Math.max(1,n):null;
}
function floodKind(e){const raw=[e?.name,e?.errorMessage,e?.code,e?.message,e?.segment?.reason].filter(Boolean).join(' ');return /FLOOD_PREMIUM_WAIT|FloodPremiumWaitError/i.test(raw)?'FLOOD_PREMIUM_WAIT':'FLOOD_WAIT';}
class ReadCooldown{
 constructor(now=Date.now){this.now=now;this.until=0;this.kind='FLOOD_WAIT';this.events=0;this.source='';this.seen=new WeakSet();this.uploadStrikes=0;this.uploadUntil=0;}
 observe(e,source=''){const seconds=floodSeconds(e);if(seconds===null)return null;if(e.cooldownGate===this||this.seen.has(e))return seconds;this.seen.add(e);e.cooldownGate=this;this.events++;const until=this.now()+seconds*1000;if(until>=this.until){this.until=until;this.kind=floodKind(e);this.source=source||'Telegram';}return seconds;}
 // Shared by all drives. Count one rejection per wave, not one per RPC.
 observeUpload(e,method){
  if(e.localCooldown||this.seen.has(e)||floodSeconds(e)===null)return;
  const now=this.now(),previous=this.uploadUntil;
  const seconds=this.observe(e,method);
  if(now>=previous){
   this.uploadStrikes=previous&&now-previous<120000?Math.min(5,this.uploadStrikes+1):1;
   const delay=Math.max(seconds,Math.min(120,10*2**(this.uploadStrikes-1)));
   this.uploadUntil=now+delay*1000+1000;
  }else this.uploadUntil=Math.max(previous,now+seconds*1000+1000);
  if(this.uploadUntil>=this.until){this.until=this.uploadUntil;this.source=method;this.kind=floodKind(e);}
 }
 uploadLimit(max){
  if(!this.uploadUntil)return max;
  const elapsed=this.now()-Math.max(this.until,this.uploadUntil);
  return Math.min(max,elapsed<30000?1:elapsed<60000?2:elapsed<120000?4:max);
 }
 concurrency(max){const elapsed=this.now()-this.until;return this.until>0&&elapsed<10000?Math.min(max,2):this.until>0&&elapsed<20000?Math.min(max,4):max;}
 async interactive(fn,signal,{budget=12000,sleep=ms=>wait(ms,undefined,{signal})}={}){const end=this.now()+budget;for(let attempt=0;;attempt++){signal?.throwIfAborted();try{this.check();return await fn();}catch(e){signal?.throwIfAborted();const seconds=floodSeconds(e);if(seconds===null)throw e;this.observe(e);if(attempt>=3)throw e;while(this.until>this.now()){signal?.throwIfAborted();if(this.until>end)this.check();await sleep(Math.min(this.until-this.now(),1000));}}}}
 check(){const seconds=Math.ceil((this.until-this.now())/1000);if(seconds>0){const e=Error(this.kind+'_'+seconds);e.code=this.kind;e.seconds=seconds;e.cooldownGate=this;e.localCooldown=true;throw e;}}
 async wait(signal,onWait=()=>{},sleep=ms=>wait(ms,undefined,{signal})){while(this.until>this.now()){signal?.throwIfAborted();onWait(this.until);await sleep(Math.min(this.until-this.now(),1000));}signal?.throwIfAborted();}
}
module.exports={floodSeconds,floodKind,ReadCooldown};
