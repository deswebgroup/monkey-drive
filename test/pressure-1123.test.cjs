'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {TelegramStorage}=require('../src/storage/telegram.cjs');
const {ReadCooldown}=require('../src/storage/read-cooldown.cjs');
const {Queue}=require('../src/storage/queue.cjs');
const {BLOCK}=require('../src/storage/adaptive-upload.cjs');
const {RPCMessageToError}=require('telegram/errors');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {createHash}=require('node:crypto');
test('perfiles habituales limitan Rclone y arrancan con un único bloque',()=>{
 for(const profile of ['auto','balanced','plex']){
  const s=new TelegramStorage({},'peer',{});s.queue=new Queue(s);s.configurePerformance(profile,'20');
  assert.equal(s.performance.writes,2);assert.equal(s.queue.uploadStage.max,1);
  assert.equal(s.queue.verifyStage.max,1);assert.equal(s.uploadConcurrency(),1);
  for(let i=0;i<8;i++)s.uploadCooldown.uploadAccepted();
  assert.equal(s.uploadConcurrency(),2);
 }
});
test('reproduce 13 rechazos de 13 a 16 s en un bloque, conserva el ID y permite verificar otro archivo',async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'md-wait-'));
 t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const data=Buffer.alloc(BLOCK*22+17,93),file=path.join(root,'video.mkv');
 await fs.writeFile(file,data);
 let clock=10000,deadline=clock,remoteId,reads=0;
 const delays=[15,15,15,14,14,13,15,16,15,15,15,15,16];
 const accepted=new Set(),rates=[];
 const client={session:{dcId:1},getSender:async()=>({send:async req=>{
  remoteId??=req.fileId.toString();
  assert.equal(req.fileId.toString(),remoteId);assert.equal(clock,deadline);
  if(req.filePart===3&&delays.length){
   const seconds=delays.shift();deadline+=seconds*1000;
   throw RPCMessageToError({errorMessage:'FLOOD_WAIT_'+seconds,errorCode:420},{className:'upload.SaveBigFilePart'});
  }
  assert.ok(!accepted.has(req.filePart));accepted.add(req.filePart);return true;
 }}),sendFile:async()=>({id:18,document:{size:data.length}})};
 const s=new TelegramStorage(client,'peer',{});s.detectLimit=async()=>s.limit;
 const gate=s.uploadCooldown=new ReadCooldown(()=>clock);
 const wait=gate.wait.bind(gate);
 gate.wait=(signal,cb)=>wait(signal,cb,async ms=>{
  assert.equal(gate.until,deadline);
  await s.guardedRead(async()=>reads++);
  clock+=ms;
 });
 s.uploadPacer.wait=async(_,signal,limit)=>rates.push(limit);
 const result=await s.uploadFile(file,'Movies','video.mkv');
 assert.equal(result.sha256,createHash('sha256').update(data).digest('hex'));
 assert.equal(accepted.size,23);assert.equal(gate.events,13);assert.equal(delays.length,0);
 assert.ok(reads>0);assert.equal(s.readCooldown.until,0);
 assert.deepEqual(rates.slice(4,8),[4,2,1,0.5]);
});
test('una respuesta de 300 segundos prevalece sobre las posteriores más cortas',()=>{
 let now=1000;
 const gate=new ReadCooldown(()=>now);
 gate.observeUpload(Error('FLOOD_WAIT_300'),'upload.saveBigFilePart');
 now+=1000;gate.observeUpload(Error('FLOOD_WAIT_15'),'upload.saveBigFilePart');
 assert.equal(gate.until,301000);assert.equal(gate.requestedSeconds,300);
});
test('la restauración por carpeta solo incluye canceladas confirmadas de la misma unidad y carpeta',async()=>{
 const vm=require('node:vm');
 const src=await fs.readFile(path.join(__dirname,'../src/desktop/renderer.js'),'utf8');
 const buttons=[],calls=[];
 const ctx={document:{createElement:()=>({dataset:{}})},current:{mounted:true,extraUnits:[{id:'other',mounted:true}]},pending:false,controls(){},toast(){},draw(){},confirm:()=>false,window:{monkey:{call:async(...args)=>{calls.push(args);return {ok:true,data:{}};}}}};
 vm.runInNewContext(src.slice(src.indexOf('function restoreGroups('),src.indexOf('function renderQueue(')),ctx);
 const job={state:'cancelado',restorable:true,unit:'primary',drive:'T',path:'folder/a.mkv',id:'a'};
 ctx.restoreGroups({append:b=>buttons.push(b)},[job,{...job,id:'b',path:'folder/b.mkv'},{...job,id:'c',path:'folder/c.mkv',state:'pendiente'},{...job,id:'d',unit:'other'},{...job,id:'e',path:'another/e.mkv'},{...job,id:'f',restorable:false}]);
 assert.equal(buttons.length,1);
 await buttons[0].onclick();assert.equal(calls.length,0);
 ctx.confirm=()=>true;await buttons[0].onclick();
 assert.deepEqual(calls,[['transferControl','primary','a','restore'],['transferControl','primary','b','restore']]);
});
