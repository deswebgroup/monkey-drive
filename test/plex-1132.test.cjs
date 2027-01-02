'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {TelegramStorage}=require('../src/storage/telegram.cjs');
const {startDav}=require('../src/storage/dav.cjs');
const {ReadPool}=require('../src/storage/parallel-read.cjs');
const {playbackBlock}=require('../src/storage/plex-engine.cjs');
const {BlockCache}=require('../src/storage/policy.cjs');
const {encode}=require('../src/storage/path-journal.cjs');
const tick=()=>new Promise(resolve=>setImmediate(resolve));

test('FLOOD_WAIT_293 de checkpoint conserva lecturas WebDAV consecutivas y respeta la espera del índice',async t=>{
 let sent=0,downloads=0;
 const client={
  async sendMessage(){sent++;throw Error('FLOOD_WAIT_293');},
  async getSender(){return {};},
  async invokeWithSender(req){downloads++;return {bytes:Buffer.alloc(16,Number(req.location.id))};}
 };
 const s=new TelegramStorage(client,'test',{});
 s.queue={jobs:[],running:false};
 s.tree={get:p=>({path:p,size:16,parts:[{id:Number(p.match(/E0(\d)/)[1]),size:16}]})};
 s.document=async p=>({id:p.id,accessHash:1,fileReference:Buffer.alloc(1),dcId:1});
 const messages=Array.from({length:100},(_,i)=>{
  const to='Series/test'+i;
  return encode({op:'mkdir',to,nodes:[{path:to,dir:true}]});
 }).flat().map((message,i)=>({id:i+1,message}));
 await s.compactIndex([],messages);
 assert.equal(sent,1);
 assert.ok(s.checkpointRetryAt>Date.now()+1700000);
 assert.equal(s.readCooldown.until,0);
 assert.equal(s.playbackDiagnostics().journal.events,1);
 const other=new TelegramStorage(client,'other',{});
 await assert.rejects(other.sendJournal(['test']),/FLOOD_WAIT/);
 await s.compactIndex([],messages);
 assert.equal(sent,1);
 const dav=await startDav(s);
 t.after(()=>dav.stop());
 const Authorization='Basic '+Buffer.from('monkey:'+dav.secret).toString('base64');
 for(const id of [1,2]){
  const res=await fetch(dav.url+'/Series/E0'+id+'.mkv',{headers:{Authorization,Range:'bytes=1-9'}});
  assert.equal(res.status,206);
  assert.deepEqual(Buffer.from(await res.arrayBuffer()),Buffer.alloc(9,id));
 }
 assert.equal(downloads,2);
 s.readCooldown.observe(Error('FLOOD_WAIT_90'),'upload.getFile');
 const res=await fetch(dav.url+'/Series/E03.mkv',{headers:{Authorization,Range:'bytes=1-9'}});
 // Request an uncached block after a real read restriction.
 assert.equal(res.status,503);
 assert.ok(Number(res.headers.get('retry-after'))>0);
 assert.equal(downloads,2);
});

test('mantenimiento automático aplazado durante reproducción y transición',async()=>{
 const s=new TelegramStorage({},'test',{});
 s.queue={running:false};
 for(const [playbacks,lastRead] of [[1,0],[0,Date.now()-30000]]){
  s.playbacks=playbacks;s.lastRead=lastRead;
  assert.equal(await s.syncChannel({incremental:true}),false);
  assert.equal(s.syncState.reason,'playback');
 }
 s.lastRead=Date.now()-61000;
 assert.equal(s.playbackBusy(),false);
});

test('dos inicios conservan cupos frente a lecturas anticipadas lentas',async()=>{
 const pool=new ReadPool(12);
 let release;
 const hold=new Promise(r=>release=r);
 const reads=Array.from({length:14},()=>pool.run(()=>hold,undefined,{prefetch:true}));
 let started=0;
 reads.push(...[1,2].map(()=>pool.run(()=>{started++;return hold;})));
 await tick();
 try{assert.equal(started,2);assert.equal(pool.active,12);}
 finally{release();await Promise.all(reads);}
});

test('cancelar el último lector retira trabajo en cola y permite volver a abrir',async()=>{
 const pool=new ReadPool(1),cache=new BlockCache(),controller=new AbortController();
 let release;
 const busy=pool.run(()=>new Promise(r=>release=r));
 const queued=playbackBlock(cache,'a',signal=>pool.run(()=>assert.fail(),signal),controller.signal);
 await tick();
 assert.equal(pool.waiting.length,1);
 controller.abort();
 await assert.rejects(queued,{name:'AbortError'});
 assert.equal(pool.waiting.length,0);
 release();await busy;
 assert.equal((await playbackBlock(cache,'a',async()=>Buffer.from('ok'))).toString(),'ok');
});
