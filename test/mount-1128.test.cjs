'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {ReadCooldown}=require('../src/storage/read-cooldown.cjs');
const {TelegramStorage}=require('../src/storage/telegram.cjs');
const {history,syncForMount}=require('../src/storage/mount-sync.cjs');
function setup(iterMessages){
 let ms=0,commits=0;
 const s=new TelegramStorage({iterMessages},'test',{});
 s.readCooldown=new ReadCooldown(()=>ms);
 s.tree={nodes:[],async change(fn){this.nodes=await fn(this.nodes);commits++;}};
 s.queue={running:false,jobs:[]};
 const errors=[];
 s.diagnostics={record:e=>errors.push(e.message)};
 return {s,errors,now:()=>ms,commits:()=>commits,sleep:async n=>{ms+=n;}};
}
test('montaje espera 25 y 24 s, continúa por ID y publica el índice completo una sola vez',async()=>{
 const calls=[],ticks=[];
 const {s,errors,now,commits,sleep}=setup(async function*(_,options){
  assert.equal(commits(),0);
  calls.push([options.offsetId,now()]);
  if(!options.offsetId){yield {id:9};throw Error('FLOOD_WAIT_25');}
  if(options.offsetId===9){yield {id:7};throw Error('FLOOD_WAIT_24');}
  yield {id:2};
 });
 assert.equal(await s.syncChannel({mounting:true,sleep,onWait:x=>ticks.push(x)}),true);
 assert.deepEqual(calls,[[undefined,0],[9,25000],[7,49000]]);
 assert.deepEqual([...s.syncInventory.items.keys()],[9,7,2]);
 assert.deepEqual(errors,['FLOOD_WAIT_25','FLOOD_WAIT_24']);
 assert.equal(commits(),1);
 assert.equal(ticks[0],25);assert.equal(ticks.at(-1),0);
});
test('espera compartida previa al montaje y fallo prolongado no reemplazan el índice',async()=>{
 const {s,sleep,commits,now}=setup(async function*(){
  assert.equal(now(),3000);yield {id:7};throw Error('FLOOD_WAIT_200');
 });
 s.readCooldown.observe(Error('FLOOD_WAIT_3'));
 const old=s.tree.nodes=[{path:'Series',dir:true}];
 assert.equal(await s.syncChannel({mounting:true,sleep}),false);
 assert.equal(s.tree.nodes,old);assert.equal(commits(),0);
 assert.equal(s.readCooldown.until,203000);
 assert.equal(s.syncInventory.items,null);
});
test('sincronizar y montar se unen mientras hay una lectura activa',async()=>{
 let calls=0;
 const s={async syncChannel(opts){assert.equal(opts.mounting,true);calls++;return true;}};
 const a=syncForMount(s),b=syncForMount(s);
 assert.equal(a,b);assert.equal(await b,true);assert.equal(calls,1);
 assert.equal(s.mountScan,null);
});
test('no reintenta errores de permisos ni publica un recorrido incompleto',async()=>{
 let calls=0;
 const {s,sleep,commits}=setup(async function*(){calls++;yield {id:5};throw Error('CHANNEL_PRIVATE');});
 assert.equal(await s.syncChannel({mounting:true,sleep}),false);
 assert.equal(calls,1);assert.equal(commits(),0);assert.equal(s.syncState.state,'error');
});
test('sincronización incremental conserva minId y las tareas de fondo se difieren sin espera activa',async()=>{
 const {s}=setup(async function*(_,opts){assert.equal(opts.minId,5);yield {id:6};throw Error('FLOOD_WAIT_24');});
 await assert.rejects(async()=>{for await(const msg of history(s,{full:false,minId:5}))assert.equal(msg.id,6);},/FLOOD_WAIT_24/);
});
