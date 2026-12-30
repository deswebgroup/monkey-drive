'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {TelegramStorage}=require('../src/storage/telegram.cjs');
const {BLOCK,orderedRange}=require('../src/storage/parallel-read.cjs');
const {encodeCheckpoint,latestCheckpoint}=require('../src/storage/checkpoint.cjs');
const {authoritative}=require('../src/storage/channel-sync.cjs');

function ready(){
 const s=new TelegramStorage({},'peer',{});
 s.configurePerformance('turbo','20',1000,true);
 for(let i=0;i<192;i++){s.uploadCooldown.uploadAccepted();s.uploadControl.success(676);}
 return s;
}
function interval(w,t,n,ms){
 for(let i=0;i<=n;i++)w.observe(BLOCK,ms,t+12000*i/n);
}
test('676 a 2401 ms: 21 no cae a 9, dos muestras débiles regresan a 18',()=>{
 const s=ready(),c=s.uploadControl,w=c.turbo;
 [60,75,90].forEach((n,i)=>interval(w,i*12100,n,676));
 s.applyUploadLimit();
 assert.equal(s.uploadPool.max,21);
 for(let i=0;i<32;i++){
  c.success(2401);
  assert.equal(s.uploadBudget().canProbe,true);
  w.observe(BLOCK,2401,36300+i*100);
  s.applyUploadLimit();
 }
 assert.equal(s.uploadPool.max,21);
 for(let i=32;i<=120;i++)w.observe(BLOCK,2401,36300+i*100);
 assert.equal(s.uploadConcurrency(),21);
 interval(w,48400,75,2401);
 s.applyUploadLimit();
 assert.equal(s.uploadPool.max,18);
 const d=s.uploadDiagnostics();
 assert.deepEqual(d.limitHistory.map(x=>[x.from,x.to,x.reason]),[[21,18,'latency']]);
 assert.equal(d.byLevel.find(x=>x.blocks===21).samples,2);
 assert.equal(d.stableBlocks,18);
 c.failure();
 assert.equal(s.uploadConcurrency(),6);
});
test('Turbo recupera el nivel tras un único intervalo lento y respeta límites',()=>{
 const s=ready(),w=s.uploadControl.turbo;
 interval(w,0,60,1200);
 interval(w,12100,50,2401);
 assert.equal(w.width,15);
 assert.equal(s.dispatchLimit(),250);
 interval(w,24200,78,1200);
 assert.equal(w.width,18);
 assert.equal(w.diagnostics().weakIntervals,0);
 s.uploadPacer.configure(50);
 assert.equal(s.uploadDiagnostics().dispatchMbps,50);
 s.playbacks=1;
 assert.equal(s.uploadConcurrency(),3);
 s.uploadCooldown.observeUpload(Object.assign(Error('FLOOD_WAIT_30'),{code:'FLOOD_WAIT',seconds:30}),'upload.saveBigFilePart');
 assert.equal(s.uploadConcurrency(),1);
 assert.equal(s.dispatchLimit(),4);
});
test('lectura continua repone el siguiente bloque antes de agotar el lote, sin bloquear un salto',async()=>{
 const seen=[];
 let release;
 const hold=new Promise(r=>{release=r;});
 const iter=orderedRange({lo:0,hi:5*BLOCK-1,size:5*BLOCK,width:2,continuous:true,drain:false,
  load:async pos=>{seen.push(pos/BLOCK);if(pos===3*BLOCK)await hold;return Buffer.alloc(BLOCK,pos/BLOCK);}});
 try{
  for(let i=0;i<3;i++)assert.equal((await iter.next()).value[0],i);
  assert.deepEqual(seen,[0,1,2,3]);
  await iter.return();
 }finally{release();}
});
test('reinstalación simulada recupera carpetas desde el punto válido, nunca inventa un segmento',()=>{
 const nodes=[{path:'Series',dir:true},{path:'Series/Prueba',dir:true},
  {path:'Series/Prueba/f.mkv',dir:false,size:80,parts:[{id:1,size:45},{id:2,size:35}]}];
 const messages=encodeCheckpoint({nodes,cutoff:2}).map((message,i)=>({id:3+i,message}));
 const broken=encodeCheckpoint({nodes,cutoff:12}).map((message,i)=>({id:13+i,message})).slice(1);
 const history=[...messages,...broken];
 assert.equal(latestCheckpoint(history).cutoff,2);
 const docs=[{id:1,document:{size:45}},{id:2,document:{size:35}}];
 const restored=authoritative([],docs.concat(history)).nodes;
 assert.ok(restored.some(n=>n.path===nodes[2].path&&n.parts.length===2));
 const missing=authoritative([],[docs[0],...history]).nodes;
 assert.ok(missing.some(n=>n.path==='Series/Prueba'));
 assert.ok(!missing.some(n=>n.path===nodes[2].path));
});
