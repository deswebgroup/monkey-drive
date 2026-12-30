'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {TurboWindow}=require('../src/storage/turbo-window.cjs');
const {TelegramStorage}=require('../src/storage/telegram.cjs');
const block=524288;
function interval(controller,start,count,ms=500){
 for(let i=0;i<=count;i++)controller.observe(block,ms,start+12000*i/count);
}
function ready(){
 const s=new TelegramStorage({},'peer',{});
 s.configurePerformance('turbo','20',1000,true);
 for(let i=0;i<192;i++){s.uploadCooldown.uploadAccepted();s.uploadControl.success(100);}
 return s;
}
test('Turbo mide caudal conjunto y solo mantiene mejoras sostenidas',()=>{
 const w=new TurboWindow();
 interval(w,0,60);
 assert.equal(w.width,15);
 interval(w,12100,75);
 assert.equal(w.width,18);
 interval(w,24200,90);
 assert.equal(w.width,21);
 assert.equal(w.mbps,31.46);
 interval(w,36300,105);
 assert.equal(w.width,24);
 interval(w,48400,120);
 assert.equal(w.previous,null);
 for(let i=5;i<13;i++)interval(w,i*12100,120);
 assert.equal(w.width,24);
 assert.equal(w.diagnostics().bestSample.blocks,24);
});
test('Turbo descarta ganancia insuficiente, latencia excesiva y muestras interrumpidas',()=>{
 for(const [count,ms] of [[64,500],[80,900]]){
  const w=new TurboWindow();
  interval(w,0,60);
  interval(w,12100,count,ms);
  assert.equal(w.width,15);
  interval(w,24200,count,ms);
  assert.equal(w.width,12);
  interval(w,36300,90);
  assert.equal(w.width,12);
 }
 const w=new TurboWindow();
 interval(w,0,60);
 w.observe(block,500,18000);
 assert.equal(w.width,12);
});
test('reparto redondea hacia arriba y el presupuesto respeta Plex, fallo y espera',()=>{
 const s=ready();
 s.activeUploads=3;
 s.uploadControl.window=8;
 assert.equal(s.uploadWorkers(),3);
 assert.equal(s.uploadConcurrency(),8);
 s.uploadControl.window=12;
 interval(s.uploadControl.turbo,0,60);
 assert.equal(s.uploadWorkers(),5);
 assert.equal(s.uploadDiagnostics().limit,15);
 s.playbacks=1;
 assert.equal(s.uploadConcurrency(),3);
 assert.equal(s.uploadDiagnostics().reason,'plex');
 s.playbacks=0;
 s.uploadControl.failure();
 assert.equal(s.uploadConcurrency(),6);
 assert.equal(s.uploadControl.turbo.width,12);
 s.uploadCooldown.observeUpload(Object.assign(Error('FLOOD_WAIT_30'),{seconds:30,code:'FLOOD_WAIT'}),'upload.saveBigFilePart');
 assert.equal(s.uploadConcurrency(),1);
 assert.equal(s.uploadDiagnostics().reason,'telegram');
});
test('Turbo vuelve a 15 si el último aumento no ayuda y no crece en perfil conservador',()=>{
 const s=ready();
 const w=s.uploadControl.turbo;
 interval(w,0,60);interval(w,12100,75);interval(w,24200,75);interval(w,36300,75);
 assert.equal(s.uploadConcurrency(),15);
 s.configurePerformance('balanced','20',20,false);
 assert.ok(s.uploadConcurrency()<=6);
 assert.equal(s.uploadDiagnostics().targetMbps,20);
});
for(const target of [18,24])test('tres archivos alcanzan '+target+' bloques globales con transporte simulado y conservan SHA-256',async t=>{
 const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
 const {createHash}=require('node:crypto');
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'turbo-'));
 t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 const s=ready();
 const start=Date.now()-(target===24?48400:24200);
 interval(s.uploadControl.turbo,start,60);
 interval(s.uploadControl.turbo,start+12100,75);
 if(target===24){
  interval(s.uploadControl.turbo,start+24200,90);
  interval(s.uploadControl.turbo,start+36300,105);
 }
 const files=[1,2,3].map(i=>path.join(dir,i+'.mkv'));
 const data=Buffer.alloc(10*block,9);
 await Promise.all(files.map(f=>fs.writeFile(f,data)));
 let peak=0,active=0,id=0,release;
 const barrier=new Promise(resolve=>{release=resolve;});
 const timer=setTimeout(release,3000);
 t.after(()=>clearTimeout(timer));
 s.client={session:{dcId:2},getSender:async()=>({send:async req=>{
  peak=Math.max(peak,++active);
  if(active===target)release();
  await barrier;
  active--;
  assert.ok(req.bytes.equals(data.subarray(0,block)));
  return true;
 }}),sendFile:async()=>({id:++id,document:{size:data.length}})};
 s.detectLimit=async()=>s.limit;
 s.uploadPacer.wait=async()=>{};
 const docs=await Promise.all(files.map(f=>s.uploadFile(f,'Movies',path.basename(f))));
 assert.equal(peak,target);
 assert.equal(s.uploadPool.active,0);
 for(const doc of docs)assert.equal(doc.sha256,createHash('sha256').update(data).digest('hex'));
});
test('una prueba fallida vuelve a 18, espera y vuelve a probar 21 sin reiniciar a 12',()=>{
 const w=new TurboWindow();
 [60,75,90,92,92].forEach((n,i)=>interval(w,i*12100,n));
 assert.equal(w.width,18);
 assert.equal(w.diagnostics().reductions.at(-1).reason,'insufficient_gain');
 for(let i=5;i<10;i++)interval(w,i*12100,90);
 assert.equal(w.width,21);
 w.interrupt('plex');
 assert.equal(w.width,18);
 assert.equal(w.diagnostics().reductions.at(-1).reason,'plex');
});
test('dos muestras débiles reducen un nivel y se conserva el mejor registro',()=>{
 const w=new TurboWindow();
 [60,75,90,105,120,65].forEach((n,i)=>interval(w,i*12100,n));
 assert.equal(w.width,24);
 interval(w,72600,60);
 assert.equal(w.width,21);
 assert.equal(w.diagnostics().bestSample.blocks,24);
 assert.equal(w.diagnostics().reductions.at(-1).reason,'sustained_degradation');
});
test('registra límite aplicado a Plex y recupera los cupos al terminar',()=>{
 const s=ready();
 s.applyUploadLimit();
 s.playbacks=1;s.applyUploadLimit();
 assert.equal(s.uploadPool.max,3);
 assert.equal(s.uploadDiagnostics().limitHistory.at(-1).reason,'plex');
 s.playbacks=0;s.applyUploadLimit();
 assert.equal(s.uploadPool.max,12);
});
test('velocidad sostenida compartida, sin doble conteo y con esperas',()=>{
 const {TransferSession}=require('../src/storage/transfer-session.cjs');
 let now=0;
 const m=new TransferSession(()=>now);
 m.start();m.start();
 assert.equal(m.snapshot().avg30sMbps,null);
 for(let i=1;i<=60;i++){now=i*1000;m.acknowledge(i<=30?12500000:2500000);}
 assert.equal(m.snapshot().peak5sMbps,100);
 assert.equal(m.snapshot().avg30sMbps,20);
 assert.equal(m.snapshot().avg60sMbps,60);
 m.stop();now+=30000;
 assert.equal(m.snapshot().avg30sMbps,0);
 m.stop();now+=60000;
 assert.equal(m.snapshot().avg60sMbps,10);
});
