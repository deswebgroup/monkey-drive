'use strict';
const {setTimeout:delay}=require('node:timers/promises');
const {floodSeconds}=require('./read-cooldown.cjs');

// GramJS 2.26.22 passes RequestIter.waitTime to Helpers.sleep in milliseconds.
// Keep the offset local to this scan. Only syncChannel can commit a complete scan.
async function* history(storage,plan,{retry=false,onWait=()=>{},sleep=delay}={}){
 const gate=storage.readCooldown;
 let offsetId=0,retries=0,remaining=120000;
 async function ready(){
  if(!retry){gate.check();return;}
  let waited=false;
  while(gate.until>gate.now()){
   const ms=gate.until-gate.now();
   if(ms>remaining)gate.check();
   const step=Math.min(ms,1000);
   if(step<=0)break;
   onWait(Math.ceil(ms/1000));
   waited=true;
   await sleep(step);
   remaining-=step;
  }
  if(waited)onWait(0);
 }
 for(;;){
  await ready();
  const options={waitTime:1000};
  if(!plan.full)options.minId=plan.minId;
  if(offsetId)options.offsetId=offsetId;
  try{
   for await(const msg of storage.client.iterMessages(storage.peer,options)){
    await ready();
    if(!Number.isSafeInteger(msg?.id)||msg.id<=0)throw Error('SYNC_INVALID_ID');
    if(offsetId&&msg.id>=offsetId)throw Error('SYNC_INVALID_ORDER');
    offsetId=msg.id;
    yield msg;
   }
   return;
  }catch(e){
   if(!retry||e.localCooldown||floodSeconds(e)===null)throw e;
   if(e.cooldownGate!==gate){
    gate.observe(e,'sincronización');
    storage.diagnostics?.record(e,{stage:'sincronización'});
   }
   if(++retries>5)throw e;
  }
 }
}
// Manual sync followed immediately by Mount joins the very same full scan.
function syncForMount(storage,onWait=()=>{}){
 if(storage.mountScan)return storage.mountScan;
 storage.mountScan=Promise.resolve().then(()=>storage.syncChannel({mounting:true,onWait}))
  .finally(()=>{storage.mountScan=null;});
 return storage.mountScan;
}
module.exports={history,syncForMount};
