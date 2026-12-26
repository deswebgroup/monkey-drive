const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'../src/desktop'),html=fs.readFileSync(path.join(root,'index.html'),'utf8'),js=fs.readFileSync(path.join(root,'renderer.js'),'utf8');
test('IDs únicos y referencias del renderer existentes',()=>{const ids=[...html.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);assert.equal(ids.length,new Set(ids).size);for(const m of js.matchAll(/\$\('([^']+)'\)/g))assert.ok(ids.includes(m[1]),m[1]);for(const m of html.matchAll(/data-nav="([^"]+)"/g))assert.ok(ids.includes(m[1]));});

test('interfaz de escritorio conserva navegación y acciones principales',()=>{for(const id of ['browserNew','folderDialog','browserBack','browserUp','remoteTree','activeCards','waitingCards','qr','challenge','installUpdate','diagnostics','startup'])assert.ok(html.includes('id="'+id+'"'),id);assert.ok(js.includes("call('createFolder'"));});
