'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {Tree}=require('../src/storage/tree.cjs'),{Queue}=require('../src/storage/queue.cjs'),{planImport,stageMedia}=require('../src/storage/media-import.cjs');
test('importador conserva estructura, incluye audio, no elimina originales y prepara trabajo durable',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'monkey-import-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 const source=path.join(dir,'Temporada');await fs.mkdir(source);await fs.writeFile(path.join(source,'E01.mkv'),'hello');await fs.writeFile(path.join(source,'cover.webp'),'poster');await fs.writeFile(path.join(source,'music.mp3'),'music');
 const tree=await new Tree(path.join(dir,'tree.json')).load([],{legacyRoots:true});const storage={tree,spool:path.join(dir,'spool'),publishPath:async()=>{}};storage.queue=await new Queue(storage).load();
 const items=await planImport([source],'Series',{folder:true});assert.equal(items.length,3);
 const r=await stageMedia(storage,items,{space:async()=>({free:20*1024**3})});assert.equal(r.staged,3);assert.ok(tree.get('Series/Temporada').dir);
 assert.equal(await fs.readFile(path.join(source,'E01.mkv'),'utf8'),'hello');assert.equal((await new Queue(storage).load()).jobs.length,3);await assert.rejects(stageMedia(storage,items),/IMPORT_CONFLICT/);
});
test('no prepara contenido si no hay reserva de espacio',async t=>{const dir=await fs.mkdtemp(path.join(os.tmpdir(),'monkey-import-space-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));const file=path.join(dir,'a.mp4');await fs.writeFile(file,'hello');const storage={tree:await new Tree(path.join(dir,'tree.json')).load([],{legacyRoots:true}),spool:path.join(dir,'spool')};storage.queue=await new Queue(storage).load();const result=await stageMedia(storage,await planImport([file],'Movies'),{space:async()=>({free:0})});assert.equal(result.staged,0);assert.equal(result.error.message,'STAGING_SPACE');assert.equal(storage.queue.jobs.length,0);assert.equal(await fs.readFile(file,'utf8'),'hello');});
