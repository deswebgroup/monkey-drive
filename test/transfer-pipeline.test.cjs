'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os'),{randomUUID,createHash}=require('node:crypto');
const {StagePool,retryDelay,retryBlock,MAX_JOBS}=require('../src/storage/transfer-policy.cjs');
const {Queue}=require('../src/storage/queue.cjs');
const sha=createHash('sha256').update('hello').digest('hex');
function gate(){let open;const promise=new Promise(resolve=>{open=resolve;});return {promise,open};}
test('envío, verificación y publicación secuenciales entre unidades',{timeout:30000},async t=>{
 const spool=await fs.mkdtemp(path.join(os.tmpdir(),'monkey-seq-'));t.after(()=>fs.rm(spool,{recursive:true,force:true}));
 const entered=gate(),release=gate(),events=[];let sent=0;
 const storage={spool,tree:{get:()=>undefined,put:async(p,e)=>events.push('commit'+e.parts[0].id)},uploadFile:async(_f,_g,_n,c)=>{const id=++sent;events.push('upload'+id);await c.save([{id,size:5}]);return {size:5,sha256:sha,parts:[{id,size:5}]};},verifyFile:async e=>{const id=e.parts[0].id;events.push('verify'+id);if(id===1){entered.open();await release.promise;}},publishPath:async()=>{}};
 const q=await new Queue(storage).load(),other=await new Queue({...storage,spool:path.join(spool,'other')}).load();other.remoteStage=q.remoteStage;other.uploadStage=q.uploadStage;other.verifyStage=q.verifyStage;
 const jobs=[];for(let i=0;i<MAX_JOBS;i++){const owner=i%2?other:q;const j=await owner.add(randomUUID(),'Series/a'+i+'.mkv',5);await fs.writeFile(owner.file(j),'hello');jobs.push([owner,j]);}
 const first=q.run(jobs[0][1]);const rest=[];let timer;
 try{await Promise.race([entered.promise,first.then(()=>{throw Error('verificación no iniciada');}),new Promise((_,reject)=>timer=setTimeout(()=>reject(Error('sin verificación')),5000))]);for(const [owner,j] of jobs.slice(1))rest.push(owner.run(j));assert.deepEqual(events,['upload1','verify1']);assert.equal(await fs.readFile(q.file(jobs[0][1]),'utf8'),'hello');}finally{clearTimeout(timer);release.open();await Promise.allSettled([first,...rest]);}
 assert.deepEqual(await Promise.all([first,...rest]),Array(MAX_JOBS).fill(true));assert.deepEqual(events,Array.from({length:MAX_JOBS},(_,i)=>['upload'+(i+1),'verify'+(i+1),'commit'+(i+1)]).flat());assert.equal(q.jobs.length+other.jobs.length,0);assert.equal(q.remoteStage.active,0);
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
