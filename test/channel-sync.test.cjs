const {test}=require('node:test'),assert=require('node:assert/strict');const {candidate,reconcile,deadline}=require('../src/storage/channel-sync.cjs');
const msg=(id,name,caption)=>({id,message:caption,document:{size:123,attributes:[{fileName:name}]}});
test('recupera documento completo y no duplica rutas',()=>{const m=msg(1,'S01E01.mkv','Monkey Drive / Series / S01E01.mkv / 0');const r=reconcile([{path:'Series',dir:true}],[m,m]);assert.equal(r.added,1);assert.equal(r.nodes[1].parts[0].id,1);});
test('no importa segmentos, rutas ajenas ni pendientes',()=>{const m=msg(1,'S01E01.mkv','Monkey Drive / Series / S01E01.mkv / 0');assert.equal(candidate(msg(2,'segment-0.bin','Monkey Drive / Series / S01E01.mkv / 0')),null);assert.equal(reconcile([],[m],[{path:'Series/S01E01.mkv'}]).added,0);});
test('tiempo de espera acotado',async()=>{await assert.rejects(deadline(new Promise(()=>{}),5),/agotado/);});
