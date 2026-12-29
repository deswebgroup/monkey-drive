'use strict';
const {performance}=require('node:perf_hooks');

// GramJS 2.26.22 maps both 420 responses to FloodWaitError. Replace only
// those two existing Map values, keeping the library's instanceof semantics.
function installWaitTracking(onWait){
 const {rpcErrorRe,FloodWaitError:Base}=require('telegram/errors');
 if(!(rpcErrorRe instanceof Map))return false;
 const rules=['FLOOD_WAIT','FLOOD_PREMIUM_WAIT'].map(kind=>({
  kind,key:[...rpcErrorRe.keys()].find(re=>re.source===kind+'_(\\d+)')
 }));
 if(rules.some(({key})=>!key||rpcErrorRe.get(key)!==Base))return false;
 for(const {kind,key} of rules){
  rpcErrorRe.set(key,class FloodWaitError extends Base{
   constructor(args){
    super(args);
    this.errorMessage=kind;
    // Never retain a request object, credentials or payload in diagnostics.
    onWait(kind,args.request?.className,this.seconds);
   }
  });
 }
 return true;
}

class TransferSession{
 constructor(now=()=>performance.now()){
  this.now=now;
  this.active=0;this.elapsed=0;this.bytes=0;
  this.standard=0;this.premium=0;this.uploadPremium=0;this.uploadStandard=0;
  this.lastWaitSeconds=0;
  this.recent=[];this.peak5sMbps=null;
 }
 // Windows use the same active clock as effectiveMbps, including waits.
 activeMs(){return this.elapsed+(this.active?this.now()-this.since:0);}
 rate(ms,span){
  if(ms<span)return null;
  let bytes=0;
  for(let i=this.recent.length-1;i>=0&&this.recent[i].at>ms-span;i--)bytes+=this.recent[i].bytes;
  return Number((bytes*8/span/1000).toFixed(2));
 }
 start(){if(this.active++===0)this.since=this.now();}
 stop(){if(this.active>0&&--this.active===0)this.elapsed+=this.now()-this.since;}
 acknowledge(bytes){
  this.bytes+=bytes;
  const at=this.activeMs();
  while(this.recent.length&&this.recent[0].at<=at-60000)this.recent.shift();
  this.recent.push({at,bytes});
  const rate=this.rate(at,5000);
  if(rate!==null)this.peak5sMbps=Math.max(this.peak5sMbps||0,rate);
 }
 restriction(kind,method,seconds){
  const upload=/^upload\.save(?:big)?filepart$/i.test(method||'');
  if(kind==='FLOOD_PREMIUM_WAIT'){this.premium++;if(upload)this.uploadPremium++;}
  else{this.standard++;if(upload)this.uploadStandard++;}
  this.lastWaitSeconds=seconds;
 }
 snapshot(){
  // Count wall time once for concurrent drives, including Telegram waits.
  const ms=this.activeMs(),uploadMs=Math.round(ms);
  return {uploadMs,peak5sMbps:this.peak5sMbps,avg30sMbps:this.rate(ms,30000),avg60sMbps:this.rate(ms,60000),acknowledgedBytes:this.bytes,effectiveMbps:uploadMs?this.bytes*8/uploadMs/1000:0,
   standardWaits:this.standard,premiumWaits:this.premium,uploadPremiumWaits:this.uploadPremium,
   uploadStandardWaits:this.uploadStandard,lastWaitSeconds:this.lastWaitSeconds};
 }
}
module.exports={installWaitTracking,TransferSession};
