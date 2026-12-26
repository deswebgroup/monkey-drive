'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os'),{randomUUID,createHash}=require('node:crypto');
const {StagePool,retryDelay,retryBlock,MAX_JOBS}=require('../src/storage/transfer-policy.cjs');
const {Queue}=require('../src/storage/queue.cjs');
const sha=createHash('sha256').update('hello').digest('hex');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
test('tres envíos y dos verificaciones se solapan, sin confirmar anticipadamente',async t=>{
 const spool=await fs.mkdtemp(path.join(os.tmpdir(),'monkey-pipe-'));t.after(()=>fs.rm(spool,{recursive:true,force:true}));
 let uploads=0,verifications=0,maxUploads=0,maxVerify=0,overlap=false,stored=0;const seen=new Set(),verified=new Set();
 let releaseVerify;const verifyGate=new Promise(r=>releaseVerify=r);
 let reached;const ready=new Promise(r=>reached=r);
 const storage={spool,tree:{get:()=>undefined,put:async(p,e)=>{assert.ok(verified.has(e.parts[0].id));stored++;}},uploadFile:async(_f,_g,_n,c)=>{uploads++;maxUploads=Math.max(maxUploads,uploads);if(verifications)overlap=true;const id=seen.size+1;seen.add(id);await delay(10);await c.save([{id,size:5}]);uploads--;return {size:5,sha256:sha,parts:[{id,size:5}]}},verifyFile:async e=>{verifications++;maxVerify=Math.max(maxVerify,verifications);if(uploads)overlap=true;if(verifications===2)reached();await verifyGate;verified.add(e.parts[0].id);verifications--;},publishPath:async()=>{}};
 const q=await new Queue(storage).load(),jobs=[];
 for(let i=0;i<MAX_JOBS;i++){const j=await q.add(randomUUID(),'Series/a'+i+'.mkv',5);await fs.writeFile(q.file(j),'hello');jobs.push(j);}
 const work=Promise.all(jobs.map(j=>q.run(j)));try{await ready;assert.equal(stored,0);assert.equal(maxUploads,3);assert.equal(maxVerify,2);assert.ok(overlap);assert.equal(await fs.readFile(q.file(jobs[0]),'utf8'),'hello');}finally{releaseVerify();}await work;assert.equal(stored,5);assert.equal(q.jobs.length,0);
});
test('reintento de bloque transitorio conserva operación y no reintenta rechazo permanente',async()=>{let n=0;assert.equal(await retryBlock(async()=>{if(++n<3)throw Object.assign(Error('red'),{code:'ECONNRESET'});return true;},undefined,{sleep:async()=>{}}),true);assert.equal(n,3);assert.equal(retryDelay(Error('FLOOD_WAIT_60'),0),60000);assert.equal(retryDelay(Error('REMOTE_HASH_MISMATCH'),0),null);assert.equal(retryDelay(Error('TIMEOUT'),4),null);});
test('cancelar una posición en espera no ejecuta su tarea',async()=>{const pool=new StagePool(1);let release;const running=pool.run(()=>new Promise(r=>release=r));const c=new AbortController();const queued=pool.run(()=>assert.fail('cancelado'),c.signal);c.abort();await assert.rejects(queued,{name:'AbortError'});release();await running;assert.equal(pool.active,0);});
test('fallo transitorio guarda plazo y no reenvía tras confirmación incierta',async t=>{
 const spool=await fs.mkdtemp(path.join(os.tmpdir(),'monkey-uncertain-'));t.after(()=>fs.rm(spool,{recursive:true,force:true}));let uploads=0;
 const storage={spool,tree:{get:()=>undefined},recoverParts:async()=>null,uploadFile:async(_f,_g,_n,c)=>{uploads++;await c.beforeCommit();throw Object.assign(Error('red'),{code:'ECONNRESET'});}};
 const q=await new Queue(storage).load(),j=await q.add(randomUUID(),'Series/test.mkv',5);await fs.writeFile(q.file(j),'hello');await assert.rejects(q.run(j),/red/);assert.ok(j.retryAt>Date.now());assert.equal(j.uncertain,true);await q.recover({automatic:true});assert.equal(uploads,1);await assert.rejects(q.run(j),/UPLOAD_UNCERTAIN/);assert.equal(uploads,1);assert.equal(await fs.readFile(q.file(j),'utf8'),'hello');
});

test('recuperación de limpieza de trabajo confirmado no exige temporal ni reenvía',async t=>{const spool=await fs.mkdtemp(path.join(os.tmpdir(),'monkey-done-'));t.after(()=>fs.rm(spool,{recursive:true,force:true}));const storage={spool,uploadFile:async()=>assert.fail('no debe subir')};const q=await new Queue(storage).load(),j=await q.add(randomUUID(),'Series/done.mkv',5);j.state='completado';await q.save(j);await q.recover({automatic:true});assert.equal(q.jobs.length,0);assert.equal(q.history[0].state,'completado');});
test('reanudar no adelanta pausa ni abandona errores fuera de las cinco posiciones',async t=>{const spool=await fs.mkdtemp(path.join(os.tmpdir(),'monkey-resume-'));t.after(()=>fs.rm(spool,{recursive:true,force:true}));const q=await new Queue({spool}).load();const future=Date.now()+60000;for(let i=0;i<7;i++){const j=await q.add(randomUUID(),'Series/test'+i+'.mkv',5);j.state='error';if(i===0)j.retryAt=future;await q.save(j);}const selected=[];q.run=async j=>{selected.push(j);};await q.resume();assert.equal(q.jobs[0].retryAt,future);assert.equal(selected.length,5);assert.ok(q.jobs[6].retryAt>0);});
