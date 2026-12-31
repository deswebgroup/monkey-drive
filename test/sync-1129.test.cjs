'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {manualSync}=require('../src/desktop/manual-sync.cjs');
const {TelegramStorage}=require('../src/storage/telegram.cjs');
const {Tree}=require('../src/storage/tree.cjs');
const {ReadCooldown}=require('../src/storage/read-cooldown.cjs');
const {startDav}=require('../src/storage/dav.cjs');
const {restoreAndMount,mountOnLogin}=require('../src/desktop/startup.cjs');
const {syncForMount}=require('../src/storage/mount-sync.cjs');

async function storage(t,client){
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'monkey-sync-'));
 t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const s=new TelegramStorage(client,'peer',{});
 s.tree=await new Tree(path.join(root,'tree.json')).load();
 s.queue={jobs:[],running:false,committing:false};
 let clock=0;
 s.readCooldown=new ReadCooldown(()=>clock);
 const sync=s.syncChannel.bind(s);
 s.syncChannel=options=>sync({...options,sleep:async ms=>{clock+=ms;}});
 return s;
}
test('reinicio simulado con pausas 25 y 24 s, índice persistente y WebDAV local con lectura parcial',async t=>{
 const data=Buffer.from('archivo de prueba');
 const doc={id:7,message:'Monkey Drive / Series / test.mkv / 0',document:{id:7,size:data.length,
  attributes:[{fileName:'test.mkv'}],accessHash:1,fileReference:Buffer.from([1]),dcId:2}};
 const offsets=[];
 const s=await storage(t,{async *iterMessages(peer,o){
  offsets.push(o.offsetId);
  if(!o.offsetId){yield {id:9};throw Error('FLOOD_WAIT_25');}
  if(o.offsetId===9){yield doc;throw Error('FLOOD_WAIT_24');}
  yield {id:5};
 },getMessages:async()=>[doc],getSender:async()=>({}),invokeWithSender:async()=>({bytes:data})});
 let dav;
 const ok=await restoreAndMount({restore:async()=>{},autoMount:()=>mountOnLogin({
  connected:true,available:true,mount:async()=>{
   if(!await syncForMount(s))throw Error('SYNC_REQUIRED');
   dav=await startDav(s);
  }
 })});
 assert.equal(ok,true);
 t.after(()=>dav.stop());
 assert.deepEqual(offsets,[undefined,9,7]);
 assert.equal(s.readCooldown.now(),49000);
 assert.equal((await new Tree(s.tree.file).load()).get('Series/test.mkv').size,data.length);
 const Authorization='Basic '+Buffer.from('monkey:'+dav.secret).toString('base64');
 const dir=await fetch(dav.url+'/Series/',{method:'PROPFIND',headers:{Authorization,Depth:'1'}});
 assert.equal(dir.status,207);assert.match(await dir.text(),/test\.mkv/);
 const response=await fetch(dav.url+'/Series/test.mkv',{headers:{Authorization,Range:'bytes=2-9'}});
 assert.equal(response.status,206);
 assert.deepEqual(Buffer.from(await response.arrayBuffer()),data.subarray(2,10));
});
test('sincronización manual espera a que se guarde el índice y muestra el plazo compartido',async t=>{
 let attempts=0;
 const s=await storage(t,{async *iterMessages(){if(!attempts++)throw Error('FLOOD_WAIT_3');yield {id:10};}});
 const events=[];
 const result=await manualSync(s,{mounted:true,notify:()=>events.push({...s.syncState})});
 assert.equal(events[0].state,'sincronizando');
 assert.deepEqual(events.filter(x=>x.waitSeconds).map(x=>x.waitSeconds),[3,2,1]);
 assert.equal(events.at(-1).state,'completado');
 assert.equal(result.scanned,1);assert.equal(result.files,0);assert.ok(result.at);
});
test('un error, una escritura y una espera larga nunca se anuncian como éxito',async t=>{
 const s=await storage(t,{async *iterMessages(){throw Error('CHANNEL_PRIVATE');}});
 const sync=()=>manualSync(s,{mounted:true,notify:()=>{}});
 assert.equal((await sync()).state,'error');
 s.queue.committing=true;
 assert.equal((await sync()).reason,'writing');
 s.queue.committing=false;
 s.readCooldown.observe(Error('FLOOD_WAIT_200'));
 const x=await sync();
 assert.equal(x.state,'diferida');assert.equal(x.reason,'telegram');
});
test('aviso por unidad distingue espera, aplazamiento y resultado, sin contar mensajes conocidos como fallos',async()=>{
 const source=await fs.readFile(path.join(__dirname,'../src/desktop/renderer.js'),'utf8');
 const label=require('node:vm').runInNewContext('('+source.slice(source.indexOf('function syncLabel('),source.indexOf('function syncProgress('))+')');
 assert.match(label('T',{state:'sincronizando',waitSeconds:24}),/T: .*24 s/);
 assert.match(label('U',{state:'sincronizando',scanned:128}),/U: .*128 mensajes/);
 assert.match(label('U',{state:'completado',mode:'incremental',scanned:0,skipped:300,files:15,at:Date.now()}),/U: .*actualizado.*15 archivos.*Sin mensajes nuevos/);
 for(const state of ['error','diferida','pendiente'])assert.doesNotMatch(label('T',{state}),/actualizado/);
});

test('150 minutos de Telegram no bloquean el proceso ni reinician el plazo',async t=>{
 let attempts=0;
 const s=await storage(t,{async *iterMessages(){if(!attempts++)throw Error('FLOOD_WAIT_9000');yield {id:8};}});
 const sync=()=>manualSync(s,{mounted:true,notify:()=>{}});
 const x=await sync();
 assert.equal(x.state,'diferida');assert.equal(x.retryAt,9000000);
 assert.equal((await sync()).retryAt,x.retryAt);assert.equal(attempts,1);
 const source=await fs.readFile(path.join(__dirname,'../src/desktop/renderer.js'),'utf8');
 const label=require('node:vm').runInNewContext('('+source.slice(source.indexOf('function syncLabel('),source.indexOf('function syncProgress('))+')',{Date:class extends Date{static now(){return 0;}}});
 assert.match(label('T',x),/150 min .*hasta las/);
 s.readCooldown.now=()=>9000001;
 assert.equal((await sync()).state,'completado');
});
