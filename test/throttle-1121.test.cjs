'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {randomUUID}=require('node:crypto');
const {ReadCooldown}=require('../src/storage/read-cooldown.cjs');
const {TelegramStorage}=require('../src/storage/telegram.cjs');
const {Queue}=require('../src/storage/queue.cjs');
const {Tree}=require('../src/storage/tree.cjs');
const {startDav}=require('../src/storage/dav.cjs');
async function folder(t){
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'md-throttle-'));
 t.after(()=>fs.rm(root,{recursive:true,force:true}));
 return root;
}
function clock(){
 let now=10000;
 const gate=new ReadCooldown(()=>now),wait=gate.wait.bind(gate);
 gate.wait=(signal,cb)=>wait(signal,cb,async ms=>{now+=ms;});
 return {gate,advance:ms=>{now+=ms;}};
}
test('una oleada de 12 rechazos baja a un bloque y la recuperación es gradual',async()=>{
 const {gate,advance}=clock();
 const reject=n=>gate.observeUpload(Error('FLOOD_WAIT_'+n),'upload.saveBigFilePart');
 for(let i=0;i<12;i++)reject(i%2?14:15);
 assert.equal(gate.until-gate.now(),15000);
 await gate.wait();
 assert.equal(gate.uploadLimit(12),1);
 for(const seconds of [15,14,16,15,15]){
  reject(seconds);
  assert.equal(gate.until-gate.now(),seconds*1000);
  await gate.wait();
 }
 advance(30000);assert.equal(gate.uploadLimit(12),2);
 advance(30000);assert.equal(gate.uploadLimit(12),4);
 advance(60000);assert.equal(gate.uploadLimit(12),12);
 reject(300);assert.ok(gate.until-gate.now()>=300000);
});
test('recuperación conserva la página en curso si otra carga recibe FLOOD_WAIT',async()=>{
 const {gate}=clock();
 const s=new TelegramStorage({async *iterMessages(){
  gate.observeUpload(Error('FLOOD_WAIT_15'),'upload.saveBigFilePart');
  yield {message:'otro'};
  assert.ok(gate.now()>=gate.until);
  yield {id:8,message:'Monkey Drive pending / Movies / a.mkv / 0',document:{size:3,attributes:[{fileName:'a.mkv'}]}};
 }},'peer',{});
 s.readCooldown=gate;
 assert.deepEqual(await s.recoverParts({path:'Movies/a.mkv',size:3,parts:[]}),[{id:8,size:3}]);
});
test('una espera no consume el último reintento y una cola antigua conserva las pausas',async t=>{
 const spool=await folder(t);
 const s={spool,tree:{get:()=>null},recoverParts:async()=>{throw Error('FLOOD_WAIT_15');}};
 const q=await new Queue(s).load();
 const j=await q.add(randomUUID(),'Movies/a.mkv',3);
 await fs.writeFile(q.file(j),'abc');
 Object.assign(j,{state:'error',retryCount:4});
 await assert.rejects(q.run(j),/FLOOD_WAIT/);
 assert.equal(j.retryCount,4);assert.ok(j.retryAt>Date.now());
 assert.equal(q.snapshot()[0].state,'en espera de Telegram');
 delete j.retryAt;j.manualHold=true;await q.save(j);
 const loaded=await new Queue(s).load();
 assert.ok(loaded.jobs[0].retryAt);assert.equal(loaded.snapshot()[0].state,'pausado');
 assert.equal(await fs.readFile(q.file(j),'utf8'),'abc');
});
test('WebDAV permite restaurar carpeta padre sin modificar ni eliminar el hijo pendiente',async t=>{
 const spool=await folder(t);
 const s={spool,tree:await new Tree(path.join(spool,'tree.json')).load([],{legacyRoots:true})};
 s.queue=await new Queue(s).load();
 await s.queue.add(randomUUID(),'Movies/Serie/a.mkv',3);
 const dav=await startDav(s);t.after(()=>dav.stop());
 const req=(method,p)=>fetch(dav.url+'/Movies/'+p,{method,headers:{Authorization:'Basic '+Buffer.from('monkey:'+dav.secret).toString('base64')}});
 assert.equal((await req('MKCOL','Serie')).status,201);
 assert.equal((await req('MKCOL','Serie/a.mkv')).status,409);
 assert.equal((await req('DELETE','Serie')).status,409);
 assert.equal(s.queue.jobs.length,1);
});
test('tres cargas nativas comparten una sola solicitud tras el rechazo y no duplican bloques',async t=>{
 const root=await folder(t),{gate}=clock(),accepted=new Set();
 const size=512*1024*23;
 const file=path.join(root,'video.mkv');
 await fs.writeFile(file,Buffer.alloc(size,17));
 let calls=0,active=0,peak=0,documents=0;
 const s=new TelegramStorage({session:{dcId:2},getSender:async()=>({send:async req=>{
  if(++calls===1)throw Error('FLOOD_WAIT_15');
  assert.ok(gate.now()>=gate.until);
  if(gate.uploadUntil){
   peak=Math.max(peak,++active);
   await new Promise(resolve=>setImmediate(resolve));
   active--;
  }
  const key=req.fileId.toString()+'/'+req.filePart;
  assert.ok(!accepted.has(key));accepted.add(key);
  return true;
 }}),sendFile:async()=>({id:++documents,document:{size}})},'peer',{});
 s.configurePerformance('turbo');s.uploadCooldown=gate;s.detectLimit=async()=>s.limit;s.uploadPacer.wait=async()=>{};
 await Promise.all([1,2,3].map(i=>s.uploadFile(file,'Movies',i+'.mkv',{id:String(i)})));
 assert.equal(peak,1);assert.equal(documents,3);assert.equal(calls,70);assert.equal(accepted.size,69);
});
