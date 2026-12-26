const {test}=require('node:test'),assert=require('node:assert/strict');const {authoritative}=require('../src/storage/channel-sync.cjs');
const msg=id=>({id,message:'Monkey Drive / Series / test.mkv / 0',document:{size:123,attributes:[{fileName:'test.mkv'}]}});
test('replaces deleted reference with surviving copy',()=>{const nodes=[{path:'Series',dir:true},{path:'Series/test.mkv',size:123,parts:[{id:1,size:123}]}];const r=authoritative(nodes,[msg(2)]);assert.equal(r.removed,1);assert.equal(r.nodes.find(n=>!n.dir).parts[0].id,2);assert.equal(authoritative(nodes,[]).nodes.filter(n=>n.path!=='Telegram Direct').length,1);});
test('fresh index selects latest recognized duplicate',()=>{const r=authoritative([],[msg(2),msg(3)]);assert.equal(r.nodes.find(n=>!n.dir).parts[0].id,3);});
