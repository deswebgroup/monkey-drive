'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const path=require('node:path'),os=require('node:os'),fs=require('node:fs/promises');
const {Tree}=require('../src/storage/tree.cjs');
const {startDav}=require('../src/storage/dav.cjs');
const {BIN,planTrash}=require('../src/storage/trash.cjs');
const {encode}=require('../src/storage/path-journal.cjs');
const {authoritative}=require('../src/storage/channel-sync.cjs');

async function setup(t){
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'md-bin-'));
 t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 const tree=await new Tree(path.join(dir,'tree.json')).load();
 const paths=['Series/Test.mkv','Movies/Test.mkv'];
 const docs=paths.map((p,i)=>({id:1+i,message:'Monkey Drive / '+p.split('/')[0]+' / Test.mkv / 0',document:{size:100,attributes:[{fileName:'Test.mkv'}]}}));
 await tree.change(nodes=>authoritative(nodes,docs).nodes);
 let id=3;
 const s={tree,queue:{jobs:[]},async publishPath(r){for(const message of encode(r))docs.push({id:id++,message});}};
 const dav=await startDav(s);t.after(()=>dav.stop());
 return {s,dav,paths,tree,docs};
}
test('papelera compartida conserva segmentos, nombres repetidos y restaura después de una sincronización limpia',async t=>{
 const {s,dav,paths,tree,docs}=await setup(t);
 const plan=planTrash(tree,paths);
 assert.notEqual(plan[0].to,plan[1].to);
 await dav.trashFiles(plan,[]);
 assert.equal(tree.children(BIN).length,2);
 assert.equal(tree.get(paths[0]),undefined);
 await tree.change(()=>authoritative([],docs).nodes);
 assert.equal(tree.get(plan[0].to).parts[0].id,1);
 assert.equal(tree.get(plan[0].to).trashOrigin,paths[0]);
 await dav.trashFiles(planTrash(tree,[plan[0].to],true),[]);
 const restored=authoritative([],docs).nodes;
 assert.ok(restored.some(n=>n.path===paths[0]&&n.parts[0].id===1));
 assert.equal(restored.filter(n=>!n.dir).length,2);
 assert.equal(docs.filter(d=>d.document).length,2);
});
test('rechaza carpetas, rutas inválidas, lecturas, cola, solo lectura e importación',async t=>{
 const {s,dav,paths,tree,docs}=await setup(t);
 for(const list of [[],['Series'],['../Series'],['Telegram App'],[paths[1],paths[1]]])assert.throws(()=>planTrash(tree,list));
 const plan=planTrash(tree,paths);
 await assert.rejects(dav.trashFiles(plan,[{path:paths[1]}]),/BUSY/);
 s.queue.jobs=[{path:paths[0],state:'verificando'}];
 await assert.rejects(dav.trashFiles(plan,[]),/BUSY/);s.queue.jobs=[];
 for(const k of ['readOnly','importing']){
  s[k]=true;await assert.rejects(dav.trashFiles(plan,[]),/BUSY/);s[k]=false;
 }
 await assert.rejects(require('../src/storage/trash.cjs').applyTrash(s,plan,[],new Map([[paths[0],1]])),/BUSY/);
 assert.equal(docs.length,2);
});
test('no altera el árbol ante fallo remoto, selección desactualizada o conflicto de restauración',async t=>{
 const {s,dav,paths,tree}=await setup(t);
 const plan=planTrash(tree,[paths[0]]);
 const publish=s.publishPath;s.publishPath=async()=>{throw Error('FLOOD_WAIT_25');};
 await assert.rejects(dav.trashFiles(plan,[]),/FLOOD_WAIT/);
 assert.equal(tree.get(BIN),undefined);
 s.publishPath=publish;await dav.trashFiles(plan,[]);
 await assert.rejects(dav.trashFiles(plan,[]),/CONFLICT/);
 await tree.mkdir(paths[0]);
 assert.throws(()=>planTrash(tree,[plan[0].to],true),/CONFLICT/);
 assert.ok(tree.get(plan[0].to));
});
