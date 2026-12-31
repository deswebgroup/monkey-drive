'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {Api}=require('telegram');
const {permanentDelete}=require('../src/storage/permanent-delete.cjs');
const {TelegramStorage}=require('../src/storage/telegram.cjs');
const {Tree}=require('../src/storage/tree.cjs');
const {startDav}=require('../src/storage/dav.cjs');
const {authoritative}=require('../src/storage/channel-sync.cjs');

async function fixture(t){
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'md-delete-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 const peer=new Api.InputPeerChannel({channelId:71,accessHash:42});
 const docs=new Map([5,8].map(id=>[id,{id,peerId:{channelId:71},message:'',document:{id:100+id,size:8,attributes:[{fileName:'test.mkv'}]}}]));
 const deleted=[];
 const client={async *iterMessages(){yield* [...docs.values()].reverse();},async invoke(r){
  assert.equal(String(r.channel.channelId),'71');
  r.getBytes();
  if(r instanceof Api.channels.GetMessages)return {messages:r.id.map(x=>docs.get(x.id)??new Api.MessageEmpty({id:x.id}))};
  assert.ok(r instanceof Api.channels.DeleteMessages);
  deleted.push([...r.id]);for(const id of r.id)docs.delete(id);
  return {pts:1,ptsCount:1};
 }};
 const s=new TelegramStorage(client,peer,{});
 s.channelId='71';s.tree=await new Tree(path.join(dir,'tree.json')).load();
 s.queue={jobs:[],running:false,committing:false};
 assert.equal(await s.syncChannel(),true);
 const file=s.tree.nodes.find(n=>n.parts?.[0].id===5);
 const opts={confirm:async()=>true,active:()=>true,queue:async()=>[],reading:new Map()};
 const del=()=>permanentDelete(s,[file.path],opts);
 return {s,file,docs,deleted,opts,del};
}
test('Telegram App: borra solo el mensaje seleccionado, confirma y no reaparece por índice incremental',async t=>{
 const {s,file,docs,deleted,del}=await fixture(t);
 assert.equal(file.source,'telegram-direct');
 assert.deepEqual(await del(),{deleted:1});
 assert.deepEqual(deleted,[[5]]);assert.ok(docs.has(8));
 assert.equal(s.inventory.documents,1);
 assert.equal(s.tree.get(file.path),undefined);
 assert.equal(s.syncInventory.items.has(5),false);
 assert.ok(await s.syncChannel({incremental:true}));
 assert.ok(!s.tree.nodes.some(n=>n.parts?.some(p=>p.id===5)));
 assert.equal(authoritative([],[...docs.values()]).nodes.filter(n=>!n.dir).length,1);
});
test('cancelar, sesión de solo lectura, archivos abiertos y pendientes conservan los mensajes',async t=>{
 const {s,file,deleted,opts,del}=await fixture(t);
 opts.confirm=async()=>false;assert.equal((await del()).cancelled,true);
 opts.confirm=async()=>true;
 s.readOnly=true;await assert.rejects(del(),/DELETE_BUSY/);s.readOnly=false;
 opts.reading.set(file.path.toLowerCase(),1);await assert.rejects(del(),/DELETE_BUSY/);opts.reading.clear();
 opts.queue=async()=>[{path:file.path}];await assert.rejects(del(),/DELETE_BUSY/);
 assert.equal(deleted.length,0);
});
test('canal equivocado, documento modificado, IDs compartidos o carpetas nunca se borran',async t=>{
 const {s,file,docs,deleted,opts,del}=await fixture(t);
 s.channelId='72';await assert.rejects(del(),/DELETE_CHANNEL/);s.channelId='71';
 docs.get(5).document.id=555;await assert.rejects(del(),/DELETE_CHANGED/);
 s.tree.nodes.push({...file,path:'other.mkv'});
 await assert.rejects(del(),/DELETE_SHARED/);
 await assert.rejects(permanentDelete(s,['Telegram App'],opts),/DELETE_SELECTION/);
 assert.equal(deleted.length,0);
});
test('42 s de espera, permiso denegado o confirmación incompleta no notifican éxito',async t=>{
 const {s,file,del}=await fixture(t);
 const invoke=s.client.invoke;
 s.client.invoke=async()=>{throw Error('FLOOD_WAIT_42');};
 await assert.rejects(del(),/FLOOD_WAIT/);
 assert.ok(s.readCooldown.until>Date.now()+40000);
 s.readCooldown.until=0;
 s.client.invoke=r=>{if(r instanceof Api.channels.DeleteMessages)throw Error('MESSAGE_DELETE_FORBIDDEN');return invoke(r);};
 await assert.rejects(del(),/MESSAGE_DELETE_FORBIDDEN/);
 s.client.invoke=r=>r instanceof Api.channels.DeleteMessages?{}:invoke(r);
 await assert.rejects(del(),/DELETE_UNKNOWN/);
 assert.equal(s.tree.get(file.path),file);
});
test('Windows WebDAV exige confirmación nativa antes de aceptar DELETE en Telegram App',async t=>{
 const {s,file,deleted,opts}=await fixture(t);
 let accepted=false;
 s.windowsDelete=(p,reading,active)=>permanentDelete(s,[p],{...opts,reading,active,confirm:async()=>accepted});
 const dav=await startDav(s);t.after(()=>dav.stop());
 const remove=()=>fetch(dav.url+'/'+file.path.split('/').map(encodeURIComponent).join('/'),{method:'DELETE',headers:{Authorization:'Basic '+Buffer.from('monkey:'+dav.secret).toString('base64')}});
 assert.equal((await remove()).status,403);assert.equal(deleted.length,0);
 accepted=true;assert.equal((await remove()).status,204);assert.deepEqual(deleted,[[5]]);
});
test('archivo segmentado incluye todas sus partes en una única petición y no toca otros mensajes',async t=>{
 const {s,deleted,opts}=await fixture(t);
 const file={path:'movie.mkv',dir:false,size:16,parts:[{id:5,size:8},{id:8,size:8}],documentIds:['105','108']};
 await s.tree.change(nodes=>nodes.filter(n=>n.dir).concat(file));
 await permanentDelete(s,[file.path],opts);
 assert.deepEqual(deleted,[[5,8]]);
 assert.equal(s.inventory.documents,0);
});
test('si el mensaje ya no existe solo se limpia la referencia y si cambia antes de confirmar se cancela',async t=>{
 const {s,file,docs,opts,deleted,del}=await fixture(t);
 docs.delete(5);
 await del();
 assert.equal(s.tree.get(file.path),undefined);
 const other=s.tree.nodes.find(n=>n.parts?.[0].id===8);
 opts.confirm=async()=>{await s.tree.change(ns=>ns.map(n=>n===other?{...n}:n));return true;};
 await assert.rejects(permanentDelete(s,[other.path],opts),/DELETE_CHANGED/);
 assert.equal(deleted.length,0);
});

test('la lectura automática no bloquea el borrado ni restaura un mensaje desde un recorrido obsoleto',async t=>{
 const {s,file,docs,deleted,del}=await fixture(t);
 const entered=Promise.withResolvers(),resume=Promise.withResolvers();
 s.client.iterMessages=async function*(){
  const stale=[...docs.values()].reverse();
  entered.resolve();await resume.promise;yield* stale;
 };
 s.syncInventory.lastFull=-Infinity;
 const scan=s.syncChannel({incremental:true});
 await entered.promise;
 try{assert.deepEqual(await del(),{deleted:1});}finally{resume.resolve();}
 assert.equal(await scan,false);
 assert.equal(s.syncState.reason,'writing');
 assert.equal(s.tree.get(file.path),undefined);
 assert.equal(s.syncInventory.items.has(5),false);
 assert.deepEqual(deleted,[[5]]);
 assert.ok(await s.syncChannel({incremental:true}));
 assert.equal(s.tree.get(file.path),undefined);
});
test('bloqueos identificables antes y después de la confirmación',async t=>{
 const {s,file,opts,deleted,del}=await fixture(t);
 opts.queue=async()=>[{path:file.path}];
 await assert.rejects(del(),/DELETE_BUSY_WINDOWS/);
 opts.queue=async()=>[];
 s.queue.jobs=[{path:'otro.mkv',parts:[{id:5}]}];
 await assert.rejects(del(),/DELETE_BUSY_TRANSFER/);
 s.queue.jobs=[];
 opts.confirm=async()=>{opts.reading.set(file.path,1);return true;};
 await assert.rejects(del(),/DELETE_BUSY_READ/);
 assert.deepEqual(deleted,[]);
});
test('sincronización manual en reposo detecta una eliminación externa aunque el último recorrido sea reciente',async t=>{
 const {s,file,docs,deleted}=await fixture(t);
 docs.delete(5);
 s.client.iterMessages=async function*(peer,options){
  assert.equal(options.minId,undefined);yield* docs.values();
 };
 assert.ok(await s.syncChannel({incremental:true,manual:true}));
 assert.equal(s.syncState.mode,'completa');
 assert.equal(s.tree.get(file.path),undefined);
 assert.deepEqual(deleted,[]);
});
test('una lectura nueva no entra entre la confirmación y el borrado de esa ruta',async t=>{
 const {s,file}=await fixture(t);
 const dav=await startDav(s);t.after(()=>dav.stop());
 const url=dav.url+'/'+file.path.split('/').map(encodeURIComponent).join('/');
 const headers={Authorization:'Basic '+Buffer.from('monkey:'+dav.secret).toString('base64')};
 s.read=async function*(){yield Buffer.alloc(8);};
 await dav.deleteSelected(async()=>{
  assert.equal((await fetch(url,{headers})).status,503);
 },[file.path]);
 assert.equal((await fetch(url,{headers})).status,200);
});
