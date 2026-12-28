'use strict';
// Windows startup preference controls launching the application, not mounting.
async function restoreAndMount({restore,interactive,canUseQr,autoMount,onStage=()=>{}}){
 onStage('conectando');
 try{await restore();}catch{
  if(!canUseQr){onStage('sin sesión');return false;}
  onStage('autenticando');
  try{await interactive();}catch{onStage('sin sesión');return false;}
 }
 // A mount error must never cause a second Telegram login.
 return autoMount();
}
async function mountOnLogin({connected,mounted,available,stopping,mount,onStage=()=>{}}){
 if(stopping||!connected)return false;
 if(mounted){onStage('montada');return true;}
 if(!available){onStage('error','No se encontró Rclone. Revisa la instalación.');return false;}
 try{await mount();return true;}catch{ return false; }
}
// Independent mounts, in configured order. A failure on one drive is not fatal to others.
async function mountAllOnLogin({units,canContinue,isMounted,mount,onProgress=()=>{},onFailure=()=>{}}){
 const result={mounted:[],failed:[],skipped:[]},seen=new Set();
 for(const unit of units){
  if(seen.has(unit.id))continue;seen.add(unit.id);
  if(!canContinue()){result.skipped.push(unit.drive);continue;}
  if(isMounted(unit)){result.mounted.push(unit.drive);continue;}
  onProgress(unit,result);
  try{await mount(unit);if(!isMounted(unit))throw Error('MOUNT_NOT_READY');result.mounted.push(unit.drive);}
  catch(e){result.failed.push(unit.drive);onFailure(unit,e);}
 }
 return result;
}
module.exports={restoreAndMount,mountOnLogin,mountAllOnLogin};
