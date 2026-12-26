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
module.exports={restoreAndMount,mountOnLogin};
