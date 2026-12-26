'use strict';
const {setTimeout:wait}=require('node:timers/promises');
function floodSeconds(e){
 const raw=[e?.errorMessage,e?.code,e?.message,e?.segment?.reason].filter(Boolean).join(' ');
 if(!/FLOOD_(?:PREMIUM_)?WAIT/i.test(raw)&&!/FloodWaitError|FloodPremiumWaitError/.test(e?.name||''))return null;
 const embedded=raw.match(/FLOOD_(?:PREMIUM_)?WAIT_(\d+)/i);
 const n=Number(e?.seconds??e?.segment?.seconds??embedded?.[1]);
 return Number.isSafeInteger(n)&&n>=0&&n<=Number.MAX_SAFE_INTEGER/1000?Math.max(1,n):null;
}
class ReadCooldown{
 constructor(now=Date.now){this.now=now;this.until=0;}
 observe(e){const seconds=floodSeconds(e);if(seconds!==null)this.until=Math.max(this.until,this.now()+seconds*1000);return seconds;}
 check(){const seconds=Math.ceil((this.until-this.now())/1000);if(seconds>0){const e=Error('FLOOD_WAIT_'+seconds);e.code='FLOOD_WAIT';e.seconds=seconds;e.cooldownGate=this;throw e;}}
 async wait(signal,onWait=()=>{},sleep=ms=>wait(ms,undefined,{signal})){while(this.until>this.now()){signal?.throwIfAborted();onWait(this.until);await sleep(Math.min(this.until-this.now(),1000));}signal?.throwIfAborted();}
}
module.exports={floodSeconds,ReadCooldown};
