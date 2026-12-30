'use strict';
const {MAX_WORKERS}=require('./adaptive-upload.cjs');
const round=n=>Number(n.toFixed(2));
// Shared by every drive using this sender. Keep measured state in memory only.
class TurboWindow {
 constructor(){
  this.best=null;
  this.levels=new Map();
  this.transport={count:0,senderMs:0,ackMs:0};
  this.reductions=[];
  this.mbps=null;
  this.reset();
 }
 reduce(to,reason,at){
  if(to<this.width){
   this.reductions.push({at,from:this.width,to,reason,mbps:this.mbps});
   if(this.reductions.length>16)this.reductions.shift();
  }
  this.width=to;
 }
 reset(retryAt=0,reason='transient',now=Date.now()){
  this.reduce(12,reason,now);
  this.last=null;
  this.retryAt=retryAt;
  this.previous=null;
  this.stable=null;
  this.sample=null;
  this.slow=0;
 }
 interrupt(reason,now=Date.now()){
  // Do not carry a partial measurement or an unproven increase across a pause.
  if(this.previous)this.reduce(this.previous.width,reason,now);
  this.previous=null;
  this.sample=null;
  this.slow=0;
  this.last=null;
 }
 // A soft dispatch ceiling only under high latency. Never override a
 // stricter user target or the Telegram recovery ramp.
 pacingMbps(){
  if(!this.stable||this.stable.mean<1000)return Infinity;
  return Math.max(250,Math.ceil(this.stable.rate*2));
 }
 timing(senderMs,ackMs){
  const t=this.transport;
  const weight=1/Math.min(++t.count,64);
  t.senderMs+=(Math.max(0,senderMs)-t.senderMs)*weight;
  t.ackMs+=(Math.max(0,ackMs)-t.ackMs)*weight;
 }
 diagnostics(){
  return {byLevel:Array.from(this.levels.values(),v=>({...v})),
   senderMs:round(this.transport.senderMs),ackMs:round(this.transport.ackMs),
   weakIntervals:this.slow,lastSampleMbps:this.mbps,probing:!!this.previous,
   stableBlocks:this.stable?.width??this.width,bestSample:this.best,
   reductions:this.reductions.slice(),retryAt:this.retryAt||null};
 }
 observe(bytes,latency,now=Date.now()){
  if(this.last!==null&&(now-this.last>5000||now<this.last))this.interrupt('gap',now);
  this.last=now;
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
  const rate=s.bytes*8/elapsed/1000,mean=s.latency/s.count;
  this.mbps=round(rate);
  this.sample=null;
  const level=this.levels.get(this.width)??{blocks:this.width,samples:0,elapsedMs:0,bytes:0};
  level.samples++;
  level.elapsedMs+=elapsed;
  level.bytes+=s.bytes;
  level.avgMbps=round(level.bytes*8/level.elapsedMs/1000);
  level.lastMbps=this.mbps;
  level.lastLatencyMs=Math.round(mean);
  this.levels.set(this.width,level);
  const prior=this.previous;
  if(prior&&(rate<prior.rate*1.08||mean>prior.mean*1.6)){
   if(++this.slow<2)return;
   this.slow=0;
   this.reduce(prior.width,mean>prior.mean*1.6?'latency':'insufficient_gain',now);
   this.previous=null;
   this.retryAt=now+60000;
   return;
  }
  // Require two weak intervals before stepping down a validated level.
  const ref=this.stable;
  if(!prior&&ref&&this.width>12&&(rate<ref.rate*.75||mean>ref.mean*1.6)){
   if(++this.slow>=2){
    this.reduce(this.width-3,'sustained_degradation',now);
    this.stable=null;
    this.slow=0;
    this.retryAt=now+60000;
   }
   return;
  }
  this.slow=0;
  this.previous=null;
  this.stable={rate,mean,width:this.width};
  if(!this.best||rate>this.best.mbps)this.best={mbps:this.mbps,blocks:this.width,latencyMs:Math.round(mean)};
  if(this.width<MAX_WORKERS&&now>=this.retryAt){
   this.retryAt=0;
   this.previous=this.stable;
   this.width+=3;
  }
 }
}
module.exports={TurboWindow};
