'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {Api}=require('telegram');
const {RPCMessageToError,FloodWaitError}=require('telegram/errors');
const {TransferSession,installWaitTracking}=require('../src/storage/transfer-session.cjs');
const {DiagnosticLog,capture}=require('../src/storage/diagnostic-log.cjs');
const {TelegramStorage}=require('../src/storage/telegram.cjs');
const {ReadCooldown}=require('../src/storage/read-cooldown.cjs');
const {BLOCK}=require('../src/storage/adaptive-upload.cjs');
let meter;
const installed=installWaitTracking((...args)=>meter.restriction(...args));
function rpc(message,request){
 return RPCMessageToError({errorCode:420,errorMessage:message},request);
}
async function temp(t){
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'md-session-'));
 t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 return dir;
}
test('GramJS conserva ambos códigos, los segundos y el tipo 420 sin contar duplicados locales',()=>{
 meter=new TransferSession();assert.ok(installed);
 for(const kind of ['FLOOD_WAIT','FLOOD_PREMIUM_WAIT']){
  const e=rpc(kind+'_14',new Api.upload.SaveBigFilePart({bytes:Buffer.from('SECRET')}));
  assert.ok(e instanceof FloodWaitError);
  const gate=new ReadCooldown();gate.observeUpload(e,'upload.saveBigFilePart');
  assert.throws(()=>gate.check(),err=>err.localCooldown&&capture(err).code===kind);
  for(let n=0;n<2;n++){
   const event=capture(e);assert.equal(event.code,kind);
   assert.equal(event.waitSeconds,14);assert.equal(event.rpcStatus,420);
   assert.doesNotMatch(JSON.stringify(event),/SECRET/);
  }
 }
 const snapshot=meter.snapshot();
 assert.equal(snapshot.standardWaits,1);assert.equal(snapshot.premiumWaits,1);
 assert.equal(snapshot.uploadPremiumWaits,1);assert.equal(snapshot.uploadStandardWaits,1);
});
test('una restricción Premium de lectura no equivale a restricción de subida',()=>{
 meter=new TransferSession();rpc('FLOOD_PREMIUM_WAIT_13',new Api.upload.GetFile({}));
 assert.equal(meter.snapshot().premiumWaits,1);assert.equal(meter.snapshot().uploadPremiumWaits,0);
});
test('velocidad efectiva incluye esperas, excluye inactividad y evita duplicar tiempo entre unidades',()=>{
 let now=0;const s=new TransferSession(()=>now);
 s.start();s.acknowledge(1000000);now+=1000;s.start();now+=14000;s.stop();
 s.acknowledge(1000000);now+=1000;s.stop();now+=60000;
 assert.equal(s.snapshot().effectiveMbps,1);assert.equal(s.snapshot().uploadMs,16000);
});
test('el registro separa la sesión actual del historial y de registros sin identificador',async t=>{
 const file=path.join(await temp(t),'events.json');
 await fs.writeFile(file,JSON.stringify([{code:'FLOOD_WAIT',at:1}]));
 const log=await new DiagnosticLog(file).load();
 log.record(Error('FLOOD_PREMIUM_WAIT_15'));await log.tail;
 assert.deepEqual(log.snapshot('current').entries.map(e=>e.code),['FLOOD_PREMIUM_WAIT']);
 assert.deepEqual(log.snapshot('previous').entries.map(e=>e.code),['FLOOD_WAIT']);
 const next=await new DiagnosticLog(file).load();
 assert.equal(next.snapshot('current').entries.length,0);assert.equal(next.snapshot('previous').entries.length,2);
});
test('subida nativa registra Premium una vez, mide la espera y cuenta solo bytes aceptados',async t=>{
 const dir=await temp(t),file=path.join(dir,'video.mkv');
 await fs.writeFile(file,Buffer.alloc(BLOCK*2));
 let now=0,attempts=0;
 meter=new TransferSession(()=>now);
 const s=new TelegramStorage({session:{dcId:1},getSender:async()=>({send:async req=>{
  if(++attempts===2)throw rpc('FLOOD_PREMIUM_WAIT_15',req);
  return true;
 }}),sendFile:async()=>({id:10,document:{size:BLOCK*2}})},'peer',{});
 s.diagnostics=new DiagnosticLog(path.join(dir,'log.json'));s.sessionMeter=meter;
 s.detectLimit=async()=>s.limit;s.uploadPacer.wait=async()=>{};
 const gate=s.uploadCooldown=new ReadCooldown(()=>now),wait=gate.wait.bind(gate);
 gate.wait=(signal,cb)=>wait(signal,cb,async ms=>{now+=ms;});
 await s.uploadFile(file,'Movies','video.mkv');await s.diagnostics.tail;
 assert.equal(s.diagnostics.snapshot('current').entries[0].code,'FLOOD_PREMIUM_WAIT');
 assert.equal(meter.snapshot().uploadPremiumWaits,1);assert.equal(meter.snapshot().uploadMs,15000);
 assert.equal(meter.snapshot().acknowledgedBytes,BLOCK*2);assert.equal(meter.active,0);
});
