'use strict';
// One controller per shared upload pool. Compare sustained samples of
// acknowledged traffic, including time spent waiting for the sender.
class TurboWindow {
 constructor(){this.reset();}
 reset(retryAt=0){
  this.last=null;
  this.width=12;
  this.retryAt=retryAt;
  this.previous=null;
  this.sample=null;
  this.mbps=null;
 }
 observe(bytes,latency,now=Date.now()){
  if(this.last!==null&&(now-this.last>5000||now<this.last))this.reset(this.retryAt);
  this.last=now;
  if(now<this.retryAt)return;
  if(this.retryAt)this.reset();
  const s=this.sample;
  if(!s){
   this.sample={start:now,bytes:0,count:0,latency:0};
   return;
  }
  s.bytes+=bytes;
  s.latency+=latency;
  s.count++;
  const elapsed=now-s.start;
  if(elapsed<12000||s.count<48)return;
  const rate=s.bytes*8/elapsed/1000;
  const mean=s.latency/s.count;
  this.mbps=Number(rate.toFixed(2));
  this.sample=null;
  if(this.previous&&(rate<this.previous.rate*1.08||mean>this.previous.mean*1.6)){
   this.width=this.previous.width;
   this.previous=null;
   this.retryAt=now+60000;
   return;
  }
  if(this.width<18){
   this.previous={rate,mean,width:this.width};
   this.width+=3;
  }else{
   // Revalidate the larger window periodically against a fresh baseline.
   this.previous=null;
   this.retryAt=now+60000;
  }
 }
}
module.exports={TurboWindow};
