'use strict';
const {syncForMount}=require('../storage/mount-sync.cjs');

// Resolve only after the index commit. Keep transfer controls and the
// renderer state poll available while a Telegram page is pending.
async function manualSync(s,{mounted,notify,onMountWait}){
 const waiting=seconds=>{
  s.syncState.waitSeconds=seconds;
  if(!mounted)onMountWait?.(seconds);
  notify();
 };
 const task=mounted?s.syncChannel({incremental:true,manual:true,onWait:waiting}):syncForMount(s,waiting);
 notify();
 const ok=await task;
 const result={...s.syncState};
 if(!ok&&result.state==='completado')result.state='diferida';
 notify();
 return result;
}
module.exports={manualSync};
