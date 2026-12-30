'use strict';
const {setTimeout:sleep}=require('node:timers/promises');
const PROFILES=Object.freeze({
 auto:Object.freeze({id:'auto',uploads:1,verifications:1,uploadWorkers:6,playbackUpload:3,verifyWidth:2,verifyPlayback:2,backgroundReads:10,writes:2}),
 balanced:Object.freeze({id:'balanced',uploads:1,verifications:1,uploadWorkers:6,playbackUpload:2,verifyWidth:2,verifyPlayback:1,backgroundReads:8,writes:2}),
 turbo:Object.freeze({id:'turbo',uploads:3,verifications:3,uploadWorkers:12,playbackUpload:3,verifyWidth:6,verifyPlayback:2,backgroundReads:10,writes:4}),
 plex:Object.freeze({id:'plex',uploads:1,verifications:1,uploadWorkers:4,playbackUpload:1,verifyWidth:2,verifyPlayback:1,backgroundReads:2,writes:2})
});
const CACHE_CHOICES=['20','50','100','200','auto'];
function profileFor(id){return Object.hasOwn(PROFILES,id)?PROFILES[id]:PROFILES.balanced;}
function cacheGiB(value,free=0){return value==='auto'?Math.max(20,Math.min(200,Math.floor(Math.max(0,free/1024**3-10)/2))):Number(CACHE_CHOICES.includes(value)?value:'20');}
function priorityActivity(activity,plexPriority){return plexPriority?activity:{...activity,playbacks:0,lastRead:0};}
function priority(activity,now=Date.now()){return (activity.playbacks||0)>0||((activity.lastRead||0)>0&&now-activity.lastRead<15000);}
function verificationWidth(profile,activity,cooldown,now=Date.now()){return Math.max(1,Math.min(priority(activity,now)?profile.verifyPlayback:profile.verifyWidth,cooldown.concurrency(12)));}
const {TurboWindow}=require('./turbo-window.cjs');
class AdaptiveUpload{
 turbo=new TurboWindow();
 constructor(profile){this.profile=profile;this.window=Math.min(12,profile.uploadWorkers);this.samples=0;this.mean=0;this.baseline=Infinity;this.lastFailure=-Infinity;this.sequentialWindow=2;this.sequentialSamples=0;this.sequentialGrowth=0;}
 limit(activity,cooldown,now=Date.now()){return cooldown.concurrency(Math.min(this.window,priority(activity,now)?this.profile.playbackUpload:this.profile.uploadWorkers));}
 sequentialLimit(cooldown,now=Date.now()){return Math.min(this.sequentialWindow,cooldown.until>0&&now-cooldown.until<10000?1:6);}
 sequentialSuccess(now=Date.now()){if(++this.sequentialSamples>=128&&now-this.sequentialGrowth>=30000&&now-this.lastFailure>=60000){this.sequentialWindow=Math.min(6,this.sequentialWindow+1);this.sequentialSamples=0;this.sequentialGrowth=now;}}
 success(ms){this.sequentialSuccess();if(!Number.isFinite(ms)||ms<0)return;this.mean=this.samples?this.mean*.9+ms*.1:ms;if(++this.samples%(this.profile.id==='auto'?64:32))return;
  // TurboWindow owns normal latency decisions. Keep the base ramp after
  // transport failures and profile changes, never cut it for an RTT spike.
  if(this.profile.id==='turbo'){
   this.window=Math.min(this.profile.uploadWorkers,this.window+2);
   return;
  }
  this.baseline=Math.min(this.baseline,Math.max(1,this.mean));if(this.mean>this.baseline*2.5){this.window=Math.max(1,Math.floor(this.window*.75));this.baseline=this.mean;}else this.window=Math.min(this.profile.uploadWorkers,this.window+2);}
 failure(now=Date.now()){this.turbo.reset(now+60000);this.sequentialWindow=1;this.sequentialSamples=0;this.sequentialGrowth=now;if(now-this.lastFailure<1000)return;this.lastFailure=now;this.window=Math.max(1,Math.floor(this.window/2));this.samples=0;this.mean=0;this.baseline=Infinity;}
}
function speedTarget(n){return Number.isInteger(n)&&n>=10&&n<=1000?n:1000;}
class UploadPacer{
 constructor(mbps=1000){this.mbps=speedTarget(mbps);this.next=0;}
 configure(n){this.mbps=speedTarget(n);this.next=0;}
 async wait(bytes,signal,limit=Infinity){signal?.throwIfAborted();const now=Date.now(),at=Math.max(now,this.next);this.next=at+bytes*8/(Math.min(limit,this.mbps)*1000);const delay=Math.max(0,at-now);if(delay>0)await sleep(Math.ceil(delay),undefined,{signal});signal?.throwIfAborted();}
}
module.exports={PROFILES,CACHE_CHOICES,profileFor,cacheGiB,priority,priorityActivity,verificationWidth,AdaptiveUpload,UploadPacer,speedTarget};
