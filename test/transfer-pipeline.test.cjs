'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os'),{randomUUID,createHash}=require('node:crypto');
const {StagePool,retryDelay,retryBlock,MAX_JOBS}=require('../src/storage/transfer-policy.cjs');
const {Queue}=require('../src/storage/queue.cjs');
const sha=createHash('sha256').update('hello').digest('hex');
function gate(){let open;const promise=new Promise(resolve=>{open=resolve;});return {promise,open};}
test('tres envíos y dos verificaciones se solapan, sin confirmar anticipadamente',async t=>{
 const spool=await fs.mkdtemp(path.join(os.tmpdir(),'monkey-pipe-'));t.after(()=>fs.rm(spool,{recursive:true,force:true}));
 let uploads=0,verifications=0,maxUploads=0,maxVerify=0,stored=0;const seen=new Set(),verified=new Set();
 const firstThree=gate(),releaseFirst=gate(),overlap=gate(),releaseNext=gate(),releaseVerify=gate();
 function observe(){if(uploads===3&&seen.size===3)firstThree.open();if(seen.size===MAX_JOBS&&uploads===2&&verifications===2)overlap.open();}
 const storage={spool,tree:{get:()=>undefined,put:async(p,e)=>{assert.ok(verified.has(e.parts[0].id));stored++;}},
  uploadFile:async(_f,_g,_n,c)=>{const id=seen.size+1;seen.add(id);uploads++;maxUploads=Math.max(maxUploads,uploads);observe();try{await (id<=3?releaseFirst.promise:releaseNext.promise);await c.save([{id,size:5}]);return {size:5,sha256:sha,parts:[{id,size:5}]};}finally{uploads--;observe();}},
  verifyFile:async e=>{verifications++;maxVerify=Math.max(maxVerify,verifications);observe();try{await releaseVerify.promise;verified.add(e.parts[0].id);}finally{verifications--;observe();}},publishPath:async()=>{}};
 const q=await new Queue(storage).load(),jobs=[];
 for(let i=0;i<MAX_JOBS;i++){const j=await q.add(randomUUID(),'Series/a'+i+'.mkv',5);await fs.writeFile(q.file(j),'hello');jobs.push(j);}
 const tasks=jobs.map(j=>q.run(j));const settled=Promise.allSettled(tasks);
 const early=Promise.all(tasks).then(()=>{throw Error('Los trabajos terminaron antes de abrir las barreras');});
 // Explicit barriers, rather than 10 ms sleeps, make the assertions independent of filesystem timing.
 let timer;const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('No se alcanzó la concurrencia esperada')),15000);});
 try{
  await Promise.race([firstThree.promise,early,deadline]);assert.equal(uploads,3);assert.equal(stored,0);
  releaseFirst.open();
  await Promise.race([overlap.promise,early,deadline]);assert.equal(uploads,2);assert.equal(verifications,2);assert.equal(maxUploads,3);assert.equal(maxVerify,2);assert.equal(stored,0);
  assert.equal(await fs.readFile(q.file(jobs[0]),'utf8'),'hello');
 }finally{
  clearTimeout(timer);releaseFirst.open();releaseNext.open();releaseVerify.open();await settled;
 }
 const results=await settled;for(const r of results){if(r.status==='rejected')throw r.reason;assert.equal(r.value,true);}
 assert.equal(stored,MAX_JOBS);assert.equal(q.jobs.length,0);assert.equal(maxUploads,3);assert.equal(maxVerify,2);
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
