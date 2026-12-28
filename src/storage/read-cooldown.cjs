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
 constructor(now=Date.now){this.now=now;this.until=0;this.kind='FLOOD_WAIT';this.events=0;this.source='';this.seen=new WeakSet();}
 observe(e,source=''){const seconds=floodSeconds(e);if(seconds===null)return null;if(e.cooldownGate===this||this.seen.has(e))return seconds;this.seen.add(e);e.cooldownGate=this;this.events++;const until=this.now()+seconds*1000;if(until>=this.until){this.until=until;this.kind=floodKind(e);this.source=source||'Telegram';}return seconds;}
 concurrency(max){const elapsed=this.now()-this.until;return this.until>0&&elapsed<10000?Math.min(max,2):this.until>0&&elapsed<20000?Math.min(max,4):max;}
 async interactive(fn,signal,{budget=12000,sleep=ms=>wait(ms,undefined,{signal})}={}){const end=this.now()+budget;for(let attempt=0;;attempt++){signal?.throwIfAborted();try{this.check();return await fn();}catch(e){signal?.throwIfAborted();const seconds=floodSeconds(e);if(seconds===null)throw e;this.observe(e);if(attempt>=3)throw e;while(this.until>this.now()){signal?.throwIfAborted();if(this.until>end)this.check();await sleep(Math.min(this.until-this.now(),1000));}}}}
 check(){const seconds=Math.ceil((this.until-this.now())/1000);if(seconds>0){const e=Error(this.kind+'_'+seconds);e.code=this.kind;e.seconds=seconds;e.cooldownGate=this;e.localCooldown=true;throw e;}}
 async wait(signal,onWait=()=>{},sleep=ms=>wait(ms,undefined,{signal})){while(this.until>this.now()){signal?.throwIfAborted();onWait(this.until);await sleep(Math.min(this.until-this.now(),1000));}signal?.throwIfAborted();}
}
module.exports={floodSeconds,floodKind,ReadCooldown};
